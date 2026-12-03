import * as THREE from 'three';
import { BiomeId } from '../types/world';
import {
  AtollMaterialLibrary,
  CLOUD_ASHLAND_COLOR,
  CLOUD_DAY_COLOR,
  CLOUD_DROUGHT_COLOR,
  CLOUD_FUNGAL_COLOR,
  CLOUD_MARSH_COLOR,
  CLOUD_RAIN_COLOR,
  CLOUD_STEPPE_COLOR,
} from './materials';
import { CameraLodState } from './cameraFoundation';
import {
  _colorA,
  _colorB,
  _mat4A,
  _quatA,
  _vec3A,
  _vec3B,
  createRng,
  distanceToPond,
  groundHeightAt,
  ISLAND_RADIUS,
  islandRadiusAt,
  mergeGroupByMaterial,
  POND_RADIUS,
  WATERFALL_CLIFF_ANGLE,
  WATERFALL_EDGE_X,
  WATERFALL_EDGE_Z,
} from './mathUtils';

export interface IslandBase {
  islandGroup: THREE.Group;
  cloudsGroup: THREE.Group;
  getSurfaceMesh: () => THREE.Mesh;
  triggerImpulse: (strength: number, tiltX?: number, tiltZ?: number) => void;
  update: (
    elapsed: number,
    delta: number,
    reducedMotion: boolean,
    rainFactor: number,
    breezeFactor: number,
    droughtFactor: number,
    biomeId: BiomeId | null,
    lodState?: CameraLodState,
    camera?: THREE.Camera,
  ) => void;
  dispose: () => void;
}

interface CloudActor {
  mesh: THREE.Object3D;
  speed: number;
  baseY: number;
  bobPhase: number;
  orbitLimit: number;
}

interface FloatingPebble {
  mesh: THREE.LOD;
  baseY: number;
  phase: number;
  spinSpeed: number;
}

function buildSculptedSoilCapGeometry(): THREE.BufferGeometry {
  const angularSegs = 56;
  const radialRings = 16;

  const positions: number[] = [];
  const colors: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  const pushVert = (x: number, y: number, z: number, r: number, g: number, b: number) => {
    positions.push(x, y, z);
    colors.push(r, g, b);
    uvs.push(x / (ISLAND_RADIUS * 2) + 0.5, z / (ISLAND_RADIUS * 2) + 0.5);
  };

  // Center vertex (index 0)
  const centerY = groundHeightAt(0, 0);
  pushVert(0, centerY, 0, 1.0, 1.01, 0.99);

  // Concentric organic rings (rings 1..radialRings)
  for (let ring = 1; ring <= radialRings; ring++) {
    const t = ring / radialRings;
    // Slight quadratic bias puts extra triangle detail near outer rim & slope transitions
    const radialFrac = Math.pow(t, 0.92);
    for (let seg = 0; seg <= angularSegs; seg++) {
      const a = (seg / angularSegs) * Math.PI * 2;
      const rimR = islandRadiusAt(a);
      const rad = rimR * radialFrac;
      const x = Math.cos(a) * rad;
      const z = Math.sin(a) * rad;
      const y = groundHeightAt(x, z);

      // Subtle elevation & pond-moisture tinting (multiplied against mats.soil.color)
      const elevTint = THREE.MathUtils.clamp((y - 0.36) * 0.22, -0.04, 0.06);
      const pondDist = distanceToPond(x, z);
      const pondDamp =
        pondDist < POND_RADIUS * 1.45
          ? 1 - THREE.MathUtils.smoothstep(pondDist, POND_RADIUS * 0.65, POND_RADIUS * 1.45)
          : 0;
      const rimShade = t > 0.85 ? (t - 0.85) / 0.15 : 0;

      const cr = 1.0 + elevTint - pondDamp * 0.1 - rimShade * 0.09;
      const cg = 1.0 + elevTint * 0.9 - pondDamp * 0.03 - rimShade * 0.11;
      const cb = 0.99 + elevTint * 0.4 + pondDamp * 0.04 - rimShade * 0.13;
      pushVert(x, y, z, cr, cg, cb);
    }
  }

  // Center fan triangles (CCW from top -> +Y normals)
  const stride = angularSegs + 1;
  for (let seg = 0; seg < angularSegs; seg++) {
    const v1 = 1 + seg;
    const v2 = 1 + seg + 1;
    indices.push(0, v2, v1);
  }

  // Ring quad strips
  for (let ring = 1; ring < radialRings; ring++) {
    const row0 = 1 + (ring - 1) * stride;
    const row1 = 1 + ring * stride;
    for (let seg = 0; seg < angularSegs; seg++) {
      const v00 = row0 + seg;
      const v01 = row0 + seg + 1;
      const v10 = row1 + seg;
      const v11 = row1 + seg + 1;
      indices.push(v00, v01, v10);
      indices.push(v10, v01, v11);
    }
  }

  // Short beveled turf-overhang skirt lip connecting cleanly into cliff rock collar
  const skirtStartIdx = positions.length / 3;
  const outerRowStart = 1 + (radialRings - 1) * stride;
  for (let seg = 0; seg <= angularSegs; seg++) {
    const ox = positions[(outerRowStart + seg) * 3];
    const oy = positions[(outerRowStart + seg) * 3 + 1];
    const oz = positions[(outerRowStart + seg) * 3 + 2];
    const a = (seg / angularSegs) * Math.PI * 2;
    const lipJitter = 0.975 + 0.014 * Math.sin(a * 7 + 0.4);
    pushVert(ox * lipJitter, oy - 0.18, oz * lipJitter, 0.78, 0.75, 0.72);
  }
  for (let seg = 0; seg < angularSegs; seg++) {
    const t0 = outerRowStart + seg;
    const t1 = outerRowStart + seg + 1;
    const b0 = skirtStartIdx + seg;
    const b1 = skirtStartIdx + seg + 1;
    indices.push(t0, t1, b0);
    indices.push(t1, b1, b0);
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

function buildStratifiedCliffGeometry(): THREE.BufferGeometry {
  const angularSegs = 34;
  const tiers = [
    { radScale: 0.99, yOffset: -0.08, tint: [1.04, 1.03, 1.02], jitter: 0.04 },
    { radScale: 0.95, yOffset: -0.58, tint: [0.97, 0.96, 0.98], jitter: 0.06 },
    { radScale: 0.84, yOffset: -1.34, tint: [0.89, 0.88, 0.93], jitter: 0.08 },
    { radScale: 0.68, yOffset: -2.32, tint: [0.8, 0.79, 0.87], jitter: 0.09 },
    { radScale: 0.45, yOffset: -3.44, tint: [0.7, 0.7, 0.8], jitter: 0.08 },
    { radScale: 0.21, yOffset: -4.48, tint: [0.6, 0.61, 0.73], jitter: 0.06 },
  ];

  const positions: number[] = [];
  const colors: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  const pushVert = (x: number, y: number, z: number, r: number, g: number, b: number, u: number, v: number) => {
    positions.push(x, y, z);
    colors.push(r, g, b);
    uvs.push(u, v);
  };

  const stride = angularSegs + 1;
  tiers.forEach((tier, tIdx) => {
    for (let seg = 0; seg <= angularSegs; seg++) {
      const a = (seg / angularSegs) * Math.PI * 2;
      const baseR = islandRadiusAt(a) * tier.radScale;
      const facetNoise =
        Math.sin(a * 9 + tIdx * 1.7) * 0.55 + Math.cos(a * 13 - tIdx * 2.1) * 0.45;
      const r = baseR * (1 + facetNoise * tier.jitter);
      const x = Math.cos(a) * r;
      const z = Math.sin(a) * r;
      const topY = tIdx === 0 ? groundHeightAt(x, z) - 0.07 : tier.yOffset + facetNoise * 0.12;
      const shadeMod = 1 + facetNoise * 0.05;
      pushVert(
        x,
        topY,
        z,
        tier.tint[0] * shadeMod,
        tier.tint[1] * shadeMod,
        tier.tint[2] * shadeMod,
        (seg / angularSegs) * 4,
        tIdx / tiers.length,
      );
    }
  });

  // Connect strata rings (outward normals)
  for (let t = 0; t < tiers.length - 1; t++) {
    const row0 = t * stride;
    const row1 = (t + 1) * stride;
    for (let seg = 0; seg < angularSegs; seg++) {
      const t0 = row0 + seg;
      const t1 = row0 + seg + 1;
      const b0 = row1 + seg;
      const b1 = row1 + seg + 1;
      indices.push(t0, t1, b0);
      indices.push(t1, b1, b0);
    }
  }

  // Bottom spire tip apex
  const apexIdx = positions.length / 3;
  pushVert(-0.18, -5.22, 0.12, 0.52, 0.54, 0.66, 0.5, 1.0);
  const lastRow = (tiers.length - 1) * stride;
  for (let seg = 0; seg < angularSegs; seg++) {
    indices.push(lastRow + seg, lastRow + seg + 1, apexIdx);
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

export function createIslandBase(
  scene: THREE.Scene,
  mats: AtollMaterialLibrary,
): IslandBase {
  const geometries: THREE.BufferGeometry[] = [];
  const trackGeo = <T extends THREE.BufferGeometry>(g: T): T => {
    geometries.push(g);
    return g;
  };
  const islandGroup = new THREE.Group();
  const cloudsGroup = new THREE.Group();

  // 1. Sculpted Organic Multi-Ring Top Soil Cap
  const capGeo = trackGeo(buildSculptedSoilCapGeometry());
  const soilCap = new THREE.Mesh(capGeo, mats.soil);
  soilCap.receiveShadow = true;
  soilCap.castShadow = true;
  islandGroup.add(soilCap);

  // 2. Sculpted Stratified Cliff Underside
  const cliffGeo = trackGeo(buildStratifiedCliffGeometry());
  const cliffMesh = new THREE.Mesh(cliffGeo, mats.cliffPrimary);
  cliffMesh.receiveShadow = true;
  cliffMesh.castShadow = true;
  islandGroup.add(cliffMesh);

  // Merge all static underside buttresses, waterfall shelf, and rim boulders by material
  const rockRaw = new THREE.Group();
  const rng = createRng(3071);
  const strataSpecs = [
    { x: -2.65, z: 1.85, r: 2.28, h: 3.35, rotY: 0.4, mat: mats.rockSecondary },
    { x: 2.9, z: -1.35, r: 2.15, h: 3.15, rotY: 1.2, mat: mats.rockSecondary },
    { x: -0.65, z: -3.05, r: 2.5, h: 3.55, rotY: 2.1, mat: mats.rockPrimary },
    { x: 1.6, z: 2.75, r: 2.05, h: 2.95, rotY: 0.8, mat: mats.rockPrimary },
    { x: -4.1, z: -1.6, r: 1.72, h: 2.55, rotY: 1.7, mat: mats.rockSecondary },
    { x: 4.15, z: 1.15, r: 1.58, h: 2.35, rotY: 2.6, mat: mats.rockPebble },
    { x: -2.25, z: -3.65, r: 1.82, h: 2.75, rotY: 0.9, mat: mats.rockPrimary },
    { x: 0.55, z: 4.1, r: 1.68, h: 2.45, rotY: 1.9, mat: mats.rockSecondary },
  ];

  strataSpecs.forEach((s) => {
    const g = new THREE.ConeGeometry(s.r, s.h, 7);
    const m = new THREE.Mesh(g, s.mat);
    m.rotation.x = Math.PI + (rng() - 0.5) * 0.16;
    m.rotation.z = (rng() - 0.5) * 0.16;
    m.rotation.y = s.rotY;
    m.position.set(s.x, -0.34 - s.h * 0.45, s.z);
    m.castShadow = true;
    m.receiveShadow = true;
    rockRaw.add(m);
  });

  // Waterfall Plunge Shelf jutting out beneath the SE waterfall notch
  const ledgeGeo = new THREE.CylinderGeometry(0.76, 0.48, 0.6, 7);
  const waterfallShelf = new THREE.Mesh(ledgeGeo, mats.rockSecondary);
  waterfallShelf.position.set(
    WATERFALL_EDGE_X * 0.96,
    groundHeightAt(WATERFALL_EDGE_X, WATERFALL_EDGE_Z) - 2.68,
    WATERFALL_EDGE_Z * 0.96,
  );
  waterfallShelf.scale.set(1.2, 1.0, 0.94);
  waterfallShelf.rotation.y = WATERFALL_CLIFF_ANGLE;
  waterfallShelf.castShadow = true;
  waterfallShelf.receiveShadow = true;
  rockRaw.add(waterfallShelf);

  // Rocky cliff rim boulders following the organic perimeter
  const rimGeo = new THREE.SphereGeometry(0.48, 7, 5);
  for (let i = 0; i < 24; i++) {
    const angle = (i / 24) * Math.PI * 2 + (rng() - 0.5) * 0.14;
    let aDiff = Math.abs((angle - WATERFALL_CLIFF_ANGLE) % (Math.PI * 2));
    if (aDiff > Math.PI) aDiff = Math.PI * 2 - aDiff;
    if (aDiff < 0.25) continue;

    const rimR = islandRadiusAt(angle);
    const dist = rimR * (0.935 + rng() * 0.055);
    const rx = Math.cos(angle) * dist;
    const rz = Math.sin(angle) * dist;

    const boulder = new THREE.Mesh(rimGeo, i % 2 === 0 ? mats.rockSecondary : mats.rockPebble);
    const sx = 0.75 + rng() * 0.85;
    const sy = 0.46 + rng() * 0.44;
    const sz = 0.68 + rng() * 0.75;
    boulder.scale.set(sx, sy, sz);
    boulder.position.set(rx, groundHeightAt(rx, rz) - 0.16, rz);
    boulder.rotation.set(rng() * 0.4, rng() * Math.PI, rng() * 0.4);
    boulder.castShadow = true;
    boulder.receiveShadow = true;
    rockRaw.add(boulder);
  }
  islandGroup.add(mergeGroupByMaterial(rockRaw, trackGeo));

  // Hovering satellite rock islets & tumbling pebbles around the expanded island (wrapped in THREE.LOD)
  const floatingPebbles: FloatingPebble[] = [];
  const isletBaseGeo = trackGeo(new THREE.ConeGeometry(0.62, 0.92, 7));
  const isletCapGeo = trackGeo(new THREE.CylinderGeometry(0.64, 0.58, 0.16, 7));
  const isletLowGeo = trackGeo(new THREE.OctahedronGeometry(0.56, 0));

  const isletSpecs = [
    { x: -8.15, y: -0.68, z: 3.35, s: 1.05, spin: 0.03 },
    { x: 7.95, y: -0.98, z: -3.05, s: 0.88, spin: -0.025 },
    { x: -2.85, y: -1.6, z: -7.95, s: 0.76, spin: 0.02 },
  ];
  isletSpecs.forEach((islet, idx) => {
    const lod = new THREE.LOD();

    // High detail tier (Terrain & Island views)
    const highGrp = new THREE.Group();
    const rock = new THREE.Mesh(isletBaseGeo, mats.rockPrimary);
    rock.rotation.x = Math.PI;
    rock.position.y = -0.46;
    rock.receiveShadow = true;
    highGrp.add(rock);

    const cap = new THREE.Mesh(isletCapGeo, mats.grass);
    cap.position.y = 0.04;
    cap.receiveShadow = true;
    highGrp.add(cap);

    // Simplified silhouette tier (Macro edge)
    const lowRock = new THREE.Mesh(isletLowGeo, mats.rockPrimary);
    lowRock.position.y = -0.18;
    lowRock.scale.set(1.05, 0.75, 1.05);

    // Far horizon cull tier
    const cullEmpty = new THREE.Group();

    lod.addLevel(highGrp, 0);
    lod.addLevel(lowRock, 23);
    lod.addLevel(cullEmpty, 37);

    lod.position.set(islet.x, islet.y, islet.z);
    lod.scale.setScalar(islet.s);
    lod.rotation.y = idx * 1.3;
    islandGroup.add(lod);
    floatingPebbles.push({
      mesh: lod,
      baseY: islet.y,
      phase: idx * 1.9,
      spinSpeed: islet.spin,
    });
  });

  const pebbleGeo = trackGeo(new THREE.SphereGeometry(0.24, 6, 5));
  const pebbleCoords = [
    { x: -1.65, y: -4.65, z: 1.25, s: 1.15 },
    { x: 1.5, y: -4.95, z: -0.9, s: 0.95 },
    { x: 0.2, y: -5.45, z: 0.25, s: 0.82 },
    { x: -3.15, y: -3.6, z: -1.95, s: 1.2 },
    { x: 3.35, y: -3.35, z: 1.75, s: 1.0 },
    { x: -0.65, y: -4.15, z: 2.85, s: 0.88 },
  ];
  const pebbleInstances = new THREE.InstancedMesh(
    pebbleGeo,
    mats.rockSecondary,
    pebbleCoords.length,
  );
  pebbleInstances.frustumCulled = false;
  islandGroup.add(pebbleInstances);

  const pebbleSpecs = pebbleCoords.map((p, idx) => ({
    x: p.x,
    baseY: p.y,
    z: p.z,
    sx: p.s * 1.12,
    sy: p.s * 0.78,
    sz: p.s,
    phase: idx * 1.4,
    rotX: rng(),
    rotY: rng(),
    rotZ: rng(),
  }));
  const pebbleEuler = new THREE.Euler();

  // 3. Drifting Low-Poly Cloud Banks (merged per cloud: 35 puffs -> 7 draw calls)
  const clouds: CloudActor[] = [];
  const cloudDefs = [
    { x: -12.5, y: 5.5, z: -9.0, scale: 1.22, speed: 0.24 },
    { x: 6.5, y: 6.8, z: -13.2, scale: 1.48, speed: 0.18 },
    { x: -5.0, y: 4.6, z: 11.4, scale: 1.05, speed: 0.28 },
    { x: 13.0, y: 5.4, z: 5.2, scale: 1.16, speed: 0.21 },
    { x: -15.2, y: 7.2, z: 2.2, scale: 1.34, speed: 0.16 },
    { x: 15.8, y: -1.5, z: -7.8, scale: 1.28, speed: 0.14 },
    { x: -14.6, y: -1.9, z: 7.4, scale: 1.18, speed: 0.15 },
  ];

  const puffOffsets = [
    { x: 0, y: 0.12, z: 0, s: 1.0 },
    { x: -0.72, y: -0.04, z: 0.12, s: 0.78 },
    { x: 0.76, y: -0.02, z: -0.08, s: 0.84 },
    { x: 0.2, y: 0.28, z: 0.18, s: 0.74 },
    { x: -0.25, y: 0.05, z: -0.35, s: 0.65 },
  ];

  cloudDefs.forEach((def, idx) => {
    const cGroup = new THREE.Group();
    const localPuffGeo = new THREE.SphereGeometry(0.72, 8, 6);
    puffOffsets.forEach((p) => {
      const puff = new THREE.Mesh(localPuffGeo, mats.cloud);
      puff.position.set(p.x, p.y, p.z);
      puff.scale.set(p.s * 1.28, p.s * 0.7, p.s * 0.95);
      cGroup.add(puff);
    });
    const mergedCloud = mergeGroupByMaterial(cGroup, trackGeo, {
      castShadow: false,
      receiveShadow: false,
    });
    mergedCloud.position.set(def.x, def.y, def.z);
    mergedCloud.scale.setScalar(def.scale);
    mergedCloud.rotation.y = (idx * Math.PI) / 4;
    cloudsGroup.add(mergedCloud);
    clouds.push({
      mesh: mergedCloud,
      speed: def.speed,
      baseY: def.y,
      bobPhase: idx * 1.3,
      orbitLimit: 24.0,
    });
  });

  scene.add(islandGroup);
  scene.add(cloudsGroup);

  // Subtle buoyant spring state for tactile tending / emergence / monument settle
  let springY = 0;
  let springVelY = 0;
  let tiltX = 0;
  let tiltVelX = 0;
  let tiltZ = 0;
  let tiltVelZ = 0;
  let lastPebbleStatic = false;
  let lastPebbleCount = -1;

  const triggerImpulse = (strength: number, pushTiltX = 0, pushTiltZ = 0) => {
    const clampedStrength = THREE.MathUtils.clamp(strength, -1.2, 1.2);
    springVelY = THREE.MathUtils.clamp(springVelY - clampedStrength * 0.68, -0.85, 0.85);
    tiltVelX = THREE.MathUtils.clamp(tiltVelX + pushTiltX * 0.09, -0.14, 0.14);
    tiltVelZ = THREE.MathUtils.clamp(tiltVelZ + pushTiltZ * 0.09, -0.14, 0.14);
  };

  const update = (
    elapsed: number,
    delta: number,
    reducedMotion: boolean,
    rainFactor: number,
    breezeFactor: number,
    droughtFactor: number,
    biomeId: BiomeId | null,
    lodState?: CameraLodState,
    camera?: THREE.Camera,
  ) => {
    const dt = Math.min(delta, 0.05);
    const amp = reducedMotion ? 0 : 1.0;
    const windBoost = 1 + rainFactor * 1.05 + breezeFactor * 1.35;

    if (reducedMotion) {
      springY = 0;
      springVelY = 0;
      tiltX = 0;
      tiltVelX = 0;
      tiltZ = 0;
      tiltVelZ = 0;
    } else if (
      Math.abs(springY) > 0.0001 ||
      Math.abs(springVelY) > 0.0001 ||
      Math.abs(tiltX) > 0.0001 ||
      Math.abs(tiltVelX) > 0.0001 ||
      Math.abs(tiltZ) > 0.0001 ||
      Math.abs(tiltVelZ) > 0.0001
    ) {
      const stiffness = 36;
      const damping = 7.4;
      springVelY += (-stiffness * springY - damping * springVelY) * dt;
      springY = THREE.MathUtils.clamp(springY + springVelY * dt, -0.22, 0.22);

      tiltVelX += (-stiffness * tiltX - damping * tiltVelX) * dt;
      tiltX = THREE.MathUtils.clamp(tiltX + tiltVelX * dt, -0.028, 0.028);

      tiltVelZ += (-stiffness * tiltZ - damping * tiltVelZ) * dt;
      tiltZ = THREE.MathUtils.clamp(tiltZ + tiltVelZ * dt, -0.028, 0.028);
    }

    _colorA.copy(CLOUD_DAY_COLOR);
    if (biomeId === 'volcanic_ashland') _colorA.lerp(CLOUD_ASHLAND_COLOR, 0.55);
    else if (biomeId === 'fungal_hollow') _colorA.lerp(CLOUD_FUNGAL_COLOR, 0.52);
    else if (biomeId === 'coastal_marsh') _colorA.lerp(CLOUD_MARSH_COLOR, 0.52);
    else if (biomeId === 'dry_steppe') _colorA.lerp(CLOUD_STEPPE_COLOR, 0.55);

    const cloudCosmicAlpha =
      1 - THREE.MathUtils.smoothstep(lodState?.cosmicFade ?? 0, 0.08, 0.48);
    cloudsGroup.visible = cloudCosmicAlpha > 0.02;

    _colorB.copy(_colorA).lerp(CLOUD_DROUGHT_COLOR, droughtFactor);
    _colorB.lerp(CLOUD_RAIN_COLOR, rainFactor);
    mats.cloud.color.copy(_colorB);
    mats.cloud.opacity = THREE.MathUtils.lerp(0.9, 0.55, droughtFactor * 0.7) * cloudCosmicAlpha;

    islandGroup.position.y = reducedMotion ? 0 : Math.sin(elapsed * 0.82) * 0.12 + springY;
    islandGroup.rotation.x = tiltX;
    islandGroup.rotation.z = reducedMotion ? 0 : Math.sin(elapsed * 0.4) * 0.01 + tiltZ;

    // Secondary float & THREE.LOD tiering on satellite mini-islets
    for (let i = 0; i < floatingPebbles.length; i++) {
      const fp = floatingPebbles[i];
      fp.mesh.position.y = fp.baseY + (reducedMotion ? 0 : Math.sin(elapsed * 1.1 + fp.phase) * 0.11);
      fp.mesh.rotation.y += delta * fp.spinSpeed * amp;
      if (camera) {
        fp.mesh.update(camera);
      }
    }

    // Batched floating underside pebbles (1 InstancedMesh draw call, density-scaled by camera LOD)
    const activePebbleCount = lodState
      ? Math.max(2, Math.round(pebbleSpecs.length * lodState.particleDensity))
      : pebbleSpecs.length;
    pebbleInstances.count = activePebbleCount;
    if (!reducedMotion || !lastPebbleStatic || activePebbleCount !== lastPebbleCount) {
      for (let i = 0; i < activePebbleCount; i++) {
        const ps = pebbleSpecs[i];
        const py = ps.baseY + (reducedMotion ? 0 : Math.sin(elapsed * 1.1 + ps.phase) * 0.11);
        pebbleEuler.set(ps.rotX, ps.rotY + elapsed * 0.12 * amp, ps.rotZ);
        _quatA.setFromEuler(pebbleEuler);
        _vec3A.set(ps.x, py, ps.z);
        _vec3B.set(ps.sx, ps.sy, ps.sz);
        _mat4A.compose(_vec3A, _quatA, _vec3B);
        pebbleInstances.setMatrixAt(i, _mat4A);
      }
      pebbleInstances.instanceMatrix.needsUpdate = true;
      lastPebbleStatic = reducedMotion;
      lastPebbleCount = activePebbleCount;
    }

    // Drifting clouds (skip drift when faded in cosmic scale)
    if (cloudsGroup.visible) {
      for (let i = 0; i < clouds.length; i++) {
        const c = clouds[i];
        c.mesh.position.x += c.speed * windBoost * delta * amp;
        c.mesh.position.y = c.baseY + (reducedMotion ? 0 : Math.sin(elapsed * 0.55 + c.bobPhase) * 0.14);
        if (c.mesh.position.x > c.orbitLimit) {
          c.mesh.position.x = -c.orbitLimit;
        }
      }
    }
  };

  const dispose = () => {
    geometries.forEach((g) => g.dispose());
    scene.remove(islandGroup);
    scene.remove(cloudsGroup);
  };

  return {
    islandGroup,
    cloudsGroup,
    getSurfaceMesh: () => soilCap,
    triggerImpulse,
    update,
    dispose,
  };
}
