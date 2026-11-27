import * as THREE from 'three';
import {
  AtollMaterialLibrary,
  CLOUD_DAY_COLOR,
  CLOUD_DROUGHT_COLOR,
  CLOUD_RAIN_COLOR,
} from './materials';
import { _colorA, _colorB, createRng, groundHeightAt, ISLAND_RADIUS } from './mathUtils';

export interface IslandBase {
  islandGroup: THREE.Group;
  cloudsGroup: THREE.Group;
  update: (
    elapsed: number,
    delta: number,
    reducedMotion: boolean,
    rainFactor: number,
    droughtFactor: number,
  ) => void;
  dispose: () => void;
}

interface CloudActor {
  group: THREE.Group;
  speed: number;
  baseY: number;
  bobPhase: number;
  orbitLimit: number;
}

interface FloatingPebble {
  mesh: THREE.Mesh;
  baseY: number;
  phase: number;
}

export function createIslandBase(
  scene: THREE.Scene,
  mats: AtollMaterialLibrary,
): IslandBase {
  const geometries: THREE.BufferGeometry[] = [];
  const islandGroup = new THREE.Group();
  const cloudsGroup = new THREE.Group();

  // 1. Top Soil Cap (Cylinder primitive sculpted along top vertices to match groundHeightAt)
  const capGeo = new THREE.CylinderGeometry(ISLAND_RADIUS, ISLAND_RADIUS * 0.95, 0.48, 28, 1);
  const posAttr = capGeo.attributes.position;
  for (let i = 0; i < posAttr.count; i++) {
    const x = posAttr.getX(i);
    const y = posAttr.getY(i);
    const z = posAttr.getZ(i);
    if (y > 0) {
      posAttr.setY(i, groundHeightAt(x, z));
    } else {
      posAttr.setY(i, -0.18);
    }
  }
  capGeo.computeVertexNormals();
  geometries.push(capGeo);

  const soilCap = new THREE.Mesh(capGeo, mats.soil);
  soilCap.receiveShadow = true;
  soilCap.castShadow = true;
  islandGroup.add(soilCap);

  // 2. Rocky Underside (inverted faceted Cone & Cylinder primitives)
  const mainConeGeo = new THREE.ConeGeometry(ISLAND_RADIUS * 0.94, 3.25, 11);
  geometries.push(mainConeGeo);
  const mainCone = new THREE.Mesh(mainConeGeo, mats.rockPrimary);
  mainCone.rotation.x = Math.PI;
  mainCone.position.y = -1.78;
  mainCone.receiveShadow = true;
  mainCone.castShadow = true;
  islandGroup.add(mainCone);

  const rng = createRng(3071);
  const strataSpecs = [
    { x: -1.45, z: 0.95, r: 1.55, h: 2.35, rotY: 0.4, mat: mats.rockSecondary },
    { x: 1.65, z: -0.75, r: 1.45, h: 2.15, rotY: 1.2, mat: mats.rockSecondary },
    { x: -0.35, z: -1.65, r: 1.65, h: 2.5, rotY: 2.1, mat: mats.rockPrimary },
    { x: 0.85, z: 1.45, r: 1.35, h: 2.0, rotY: 0.8, mat: mats.rockPrimary },
    { x: -2.25, z: -0.85, r: 1.05, h: 1.6, rotY: 1.7, mat: mats.rockSecondary },
    { x: 2.2, z: 0.65, r: 0.98, h: 1.5, rotY: 2.6, mat: mats.rockPebble },
  ];

  strataSpecs.forEach((s) => {
    const g = new THREE.ConeGeometry(s.r, s.h, 7);
    geometries.push(g);
    const m = new THREE.Mesh(g, s.mat);
    m.rotation.x = Math.PI + (rng() - 0.5) * 0.14;
    m.rotation.z = (rng() - 0.5) * 0.14;
    m.rotation.y = s.rotY;
    m.position.set(s.x, -0.18 - s.h * 0.46, s.z);
    m.castShadow = true;
    m.receiveShadow = true;
    islandGroup.add(m);
  });

  // Rocky cliff rim boulders around the island edge
  const rimGeo = new THREE.SphereGeometry(0.45, 7, 5);
  geometries.push(rimGeo);
  for (let i = 0; i < 14; i++) {
    const angle = (i / 14) * Math.PI * 2 + (rng() - 0.5) * 0.2;
    const dist = ISLAND_RADIUS * (0.9 + rng() * 0.08);
    const rx = Math.cos(angle) * dist;
    const rz = Math.sin(angle) * dist;
    if (Math.abs(angle - 0.68) < 0.34) continue;

    const boulder = new THREE.Mesh(rimGeo, i % 2 === 0 ? mats.rockSecondary : mats.rockPebble);
    const sx = 0.7 + rng() * 0.75;
    const sy = 0.45 + rng() * 0.4;
    const sz = 0.65 + rng() * 0.7;
    boulder.scale.set(sx, sy, sz);
    boulder.position.set(rx, groundHeightAt(rx, rz) - 0.12, rz);
    boulder.rotation.set(rng() * 0.4, rng() * Math.PI, rng() * 0.4);
    boulder.castShadow = true;
    boulder.receiveShadow = true;
    islandGroup.add(boulder);
  }

  // Hovering satellite pebbles beneath the island tip
  const pebbleGeo = new THREE.SphereGeometry(0.22, 6, 5);
  geometries.push(pebbleGeo);
  const floatingPebbles: FloatingPebble[] = [];
  const pebbleCoords = [
    { x: -0.9, y: -3.55, z: 0.75, s: 1.0 },
    { x: 0.85, y: -3.75, z: -0.5, s: 0.85 },
    { x: 0.1, y: -4.1, z: 0.15, s: 0.7 },
    { x: -1.75, y: -2.6, z: -1.2, s: 1.1 },
  ];
  pebbleCoords.forEach((p, idx) => {
    const mesh = new THREE.Mesh(pebbleGeo, idx % 2 === 0 ? mats.rockSecondary : mats.rockPebble);
    mesh.position.set(p.x, p.y, p.z);
    mesh.scale.set(p.s * 1.1, p.s * 0.78, p.s);
    mesh.rotation.set(rng(), rng(), rng());
    islandGroup.add(mesh);
    floatingPebbles.push({ mesh, baseY: p.y, phase: idx * 1.4 });
  });

  // 3. Drifting Low-Poly Clouds
  const cloudPuffGeo = new THREE.SphereGeometry(0.65, 8, 6);
  geometries.push(cloudPuffGeo);
  const clouds: CloudActor[] = [];

  const cloudDefs = [
    { x: -8.5, y: 4.8, z: -6.0, scale: 1.1, speed: 0.24 },
    { x: 4.5, y: 5.9, z: -9.5, scale: 1.35, speed: 0.18 },
    { x: -3.2, y: 3.9, z: 7.8, scale: 0.92, speed: 0.28 },
    { x: 9.2, y: 4.6, z: 3.5, scale: 1.05, speed: 0.21 },
    { x: -11.5, y: 6.4, z: 1.2, scale: 1.22, speed: 0.16 },
  ];

  cloudDefs.forEach((def, idx) => {
    const cGroup = new THREE.Group();
    const puffOffsets = [
      { x: 0, y: 0.12, z: 0, s: 1.0 },
      { x: -0.68, y: -0.04, z: 0.12, s: 0.78 },
      { x: 0.72, y: -0.02, z: -0.08, s: 0.82 },
      { x: 0.18, y: 0.28, z: 0.18, s: 0.74 },
      { x: -0.25, y: 0.05, z: -0.35, s: 0.65 },
    ];
    puffOffsets.forEach((p) => {
      const puff = new THREE.Mesh(cloudPuffGeo, mats.cloud);
      puff.position.set(p.x, p.y, p.z);
      puff.scale.set(p.s * 1.25, p.s * 0.72, p.s * 0.95);
      cGroup.add(puff);
    });
    cGroup.position.set(def.x, def.y, def.z);
    cGroup.scale.setScalar(def.scale);
    cGroup.rotation.y = (idx * Math.PI) / 4;
    cloudsGroup.add(cGroup);
    clouds.push({
      group: cGroup,
      speed: def.speed,
      baseY: def.y,
      bobPhase: idx * 1.3,
      orbitLimit: 16,
    });
  });

  scene.add(islandGroup);
  scene.add(cloudsGroup);

  const update = (
    elapsed: number,
    delta: number,
    reducedMotion: boolean,
    rainFactor: number,
    droughtFactor: number,
  ) => {
    const amp = reducedMotion ? 0.2 : 1.0;
    const windBoost = 1 + rainFactor * 1.05;

    _colorA.copy(CLOUD_DAY_COLOR).lerp(CLOUD_DROUGHT_COLOR, droughtFactor);
    _colorB.copy(_colorA).lerp(CLOUD_RAIN_COLOR, rainFactor);
    mats.cloud.color.copy(_colorB);
    mats.cloud.opacity = THREE.MathUtils.lerp(0.9, 0.55, droughtFactor * 0.7);

    islandGroup.position.y = Math.sin(elapsed * 0.85) * 0.13 * amp;
    islandGroup.rotation.z = Math.sin(elapsed * 0.42) * 0.012 * amp;

    // Subtle secondary float on satellite pebbles
    for (let i = 0; i < floatingPebbles.length; i++) {
      const fp = floatingPebbles[i];
      fp.mesh.position.y = fp.baseY + Math.sin(elapsed * 1.15 + fp.phase) * 0.1 * amp;
      fp.mesh.rotation.y += delta * 0.12 * amp;
    }

    // Drifting clouds
    for (let i = 0; i < clouds.length; i++) {
      const c = clouds[i];
      c.group.position.x += c.speed * windBoost * delta * amp;
      c.group.position.y = c.baseY + Math.sin(elapsed * 0.55 + c.bobPhase) * 0.12 * amp;
      if (c.group.position.x > c.orbitLimit) {
        c.group.position.x = -c.orbitLimit;
      }
    }
  };

  const dispose = () => {
    geometries.forEach((g) => g.dispose());
    scene.remove(islandGroup);
    scene.remove(cloudsGroup);
  };

  return { islandGroup, cloudsGroup, update, dispose };
}
