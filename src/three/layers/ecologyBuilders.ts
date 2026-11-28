import * as THREE from 'three';
import { AtollMaterialLibrary } from '../materials';
import {
  createRng,
  distanceToPond,
  groundHeightAt,
  islandRadiusAt,
  mergeGroupByMaterial,
  POND_CENTER_X,
  POND_CENTER_Z,
  POND_RADIUS,
  WATERFALL_CLIFF_ANGLE,
  WATERFALL_EDGE_X,
  WATERFALL_EDGE_Z,
} from '../mathUtils';

export interface BiomePuffAnim {
  mesh: THREE.Mesh;
  originX: number;
  originY: number;
  originZ: number;
  phase: number;
  speed: number;
  maxRise: number;
  hoverOnly?: boolean;
}

export interface WaterFeatureAnim {
  moduleKey: string;
  surfaceMesh: THREE.Mesh;
  baseY: number;
  lilypads: Array<{ mesh: THREE.Mesh; baseX: number; baseZ: number; baseY: number }>;
  streamSegs: THREE.Mesh[];
  waterfallMesh: THREE.Mesh | null;
  mistDroplets: Array<{ mesh: THREE.Mesh; phase: number; offsetX: number; offsetZ: number }>;
  foamRings: THREE.Mesh[];
  steamPuffs: BiomePuffAnim[];
  calderaGlows: THREE.Mesh[];
  tidalWaves: THREE.Mesh[];
}

export interface WingedActor {
  moduleKey: string;
  group: THREE.Group;
  wingL: THREE.Mesh;
  wingR: THREE.Mesh;
  glowMesh?: THREE.Mesh;
  centerX: number;
  centerZ: number;
  baseY: number;
  radiusX: number;
  radiusZ: number;
  speed: number;
  phase: number;
  flapSpeed: number;
  nocturnal: boolean;
}

export interface SmallCreatureActor {
  moduleKey: string;
  kind: 'fish' | 'crab' | 'newt' | 'lizard' | 'beetle' | 'strider' | 'frog';
  group: THREE.Group;
  limbA?: THREE.Mesh;
  centerX: number;
  centerZ: number;
  orbitRadius: number;
  speed: number;
  phase: number;
  baseY: number;
}

export interface EcologyBuildResult {
  modules: Record<string, THREE.Group>;
  waterFeatures: WaterFeatureAnim[];
  wingedPollinators: WingedActor[];
  smallCreatures: SmallCreatureActor[];
}

export function buildEcologyModules(
  mats: AtollMaterialLibrary,
  trackGeo: <T extends THREE.BufferGeometry>(g: T) => T,
): EcologyBuildResult {
  const modules: Record<string, THREE.Group> = {};
  const waterFeatures: WaterFeatureAnim[] = [];
  const wingedPollinators: WingedActor[] = [];
  const smallCreatures: SmallCreatureActor[] = [];
  const rng = createRng(7419);

  const streamDirX = WATERFALL_EDGE_X - POND_CENTER_X;
  const streamDirZ = WATERFALL_EDGE_Z - POND_CENTER_Z;
  const streamLen2 = streamDirX * streamDirX + streamDirZ * streamDirZ;

  const isClearMeadow = (x: number, z: number, minPondDist = POND_RADIUS + 0.35): boolean => {
    const r = Math.hypot(x, z);
    const rim = islandRadiusAt(Math.atan2(z, x));
    if (r > rim - 0.58) return false;
    if (distanceToPond(x, z) < minPondDist) return false;

    // Keep clear of SE stream corridor from pond to waterfall cliff
    if (x > POND_CENTER_X && z > POND_CENTER_Z) {
      const proj = ((x - POND_CENTER_X) * streamDirX + (z - POND_CENTER_Z) * streamDirZ) / streamLen2;
      if (proj > 0.15 && proj < 1.05) {
        const px = POND_CENTER_X + streamDirX * proj;
        const pz = POND_CENTER_Z + streamDirZ * proj;
        if (Math.hypot(x - px, z - pz) < 0.62) return false;
      }
    }

    if (Math.hypot(x + 0.25, z - 1.35) < 0.72) return false;
    const buildings = [
      [-2.15, 0.95, 0.8],
      [-2.55, -0.45, 0.8],
      [-0.85, -1.95, 1.0],
      [1.35, -1.75, 1.0],
      [-2.25, -1.75, 0.95],
    ];
    for (const [bx, bz, br] of buildings) {
      if (Math.hypot(x - bx, z - bz) < br) return false;
    }
    return true;
  };

  // ============================================================================
  // SLOT 1: foundation_basalt
  // ============================================================================
  {
    const raw = new THREE.Group();
    const rockGeo = new THREE.SphereGeometry(0.2, 6, 5);
    const cragGeo = new THREE.ConeGeometry(0.24, 0.42, 6);
    const placements = [
      { x: -1.8, z: -2.4, s: 1.1 },
      { x: 2.4, z: -1.5, s: 0.92 },
      { x: -2.9, z: 1.4, s: 1.08 },
      { x: 0.55, z: 2.7, s: 0.88 },
      { x: -0.4, z: -3.1, s: 1.22 },
      { x: -3.95, z: -2.15, s: 1.28 },
      { x: 4.15, z: -1.85, s: 1.15 },
      { x: 3.4, z: 3.65, s: 1.05 },
      { x: -3.25, z: 3.35, s: 1.18 },
      { x: 1.1, z: -4.2, s: 1.12 },
    ];
    placements.forEach((p, i) => {
      const m = new THREE.Mesh(i % 2 === 0 ? cragGeo : rockGeo, mats.rockSecondary);
      const y = groundHeightAt(p.x, p.z);
      m.position.set(p.x, y + (i % 2 === 0 ? 0.14 : 0.06), p.z);
      m.scale.set(p.s, p.s * 0.8, p.s);
      m.rotation.y = rng() * Math.PI * 2;
      m.castShadow = true;
      m.receiveShadow = true;
      raw.add(m);
    });
    modules['foundation_basalt'] = mergeGroupByMaterial(raw, trackGeo);
  }

  // ============================================================================
  // SLOT 2: soil_loam
  // ============================================================================
  {
    const raw = new THREE.Group();
    const bladeGeo = new THREE.ConeGeometry(0.055, 0.24, 5);
    bladeGeo.translate(0, 0.12, 0);
    const stemGeo = new THREE.CylinderGeometry(0.016, 0.022, 0.14, 5);
    stemGeo.translate(0, 0.07, 0);
    const leafGeo = new THREE.SphereGeometry(0.055, 6, 4);

    let grassAdded = 0;
    let attempts = 0;
    while (grassAdded < 48 && attempts < 420) {
      attempts++;
      const angle = rng() * Math.PI * 2;
      const rad = Math.sqrt(rng()) * (islandRadiusAt(angle) - 0.65);
      const x = Math.cos(angle) * rad;
      const z = Math.sin(angle) * rad;
      if (!isClearMeadow(x, z)) continue;

      const tuft = new THREE.Group();
      tuft.position.set(x, groundHeightAt(x, z) - 0.01, z);
      const bladeCount = 3 + Math.floor(rng() * 2);
      for (let b = 0; b < bladeCount; b++) {
        const blade = new THREE.Mesh(bladeGeo, b % 2 === 0 ? mats.grass : mats.sprout);
        blade.rotation.y = (b / bladeCount) * Math.PI * 2 + rng() * 0.4;
        blade.rotation.z = 0.12 + rng() * 0.22;
        blade.scale.setScalar(0.8 + rng() * 0.55);
        tuft.add(blade);
      }
      raw.add(tuft);
      grassAdded++;
    }

    let sproutsAdded = 0;
    attempts = 0;
    while (sproutsAdded < 28 && attempts < 340) {
      attempts++;
      const angle = rng() * Math.PI * 2;
      const rad = Math.sqrt(rng()) * (islandRadiusAt(angle) - 0.7);
      const x = Math.cos(angle) * rad;
      const z = Math.sin(angle) * rad;
      if (!isClearMeadow(x, z)) continue;

      const spGroup = new THREE.Group();
      spGroup.position.set(x, groundHeightAt(x, z) - 0.01, z);
      spGroup.rotation.y = rng() * Math.PI * 2;
      spGroup.add(new THREE.Mesh(stemGeo, mats.sprout));

      const leafL = new THREE.Mesh(leafGeo, mats.sprout);
      leafL.scale.set(1.2, 0.35, 0.75);
      leafL.position.set(-0.045, 0.14, 0);
      leafL.rotation.z = 0.4;
      spGroup.add(leafL);

      const leafR = new THREE.Mesh(leafGeo, mats.leafMint);
      leafR.scale.set(1.2, 0.35, 0.75);
      leafR.position.set(0.045, 0.14, 0);
      leafR.rotation.z = -0.4;
      spGroup.add(leafR);

      raw.add(spGroup);
      sproutsAdded++;
    }
    modules['soil_loam'] = mergeGroupByMaterial(raw, trackGeo, {
      castShadow: false,
      receiveShadow: true,
    });
  }

  // ============================================================================
  // SLOT 3: 5 PROVISIONAL BIOME FORKS
  // ============================================================================
  // 3A. biome_temperate_grove: Spring pond + lilypads + extended SE stream + waterfall + plunge pool
  {
    const g = new THREE.Group();
    const staticRim = new THREE.Group();
    const pondY = groundHeightAt(POND_CENTER_X, POND_CENTER_Z);
    const stoneGeo = new THREE.SphereGeometry(0.18, 6, 5);
    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * Math.PI * 2;
      if (Math.abs(a - 0.72) < 0.25) continue;
      const rx = POND_CENTER_X + Math.cos(a) * (POND_RADIUS + 0.06);
      const rz = POND_CENTER_Z + Math.sin(a) * (POND_RADIUS + 0.06);
      const stone = new THREE.Mesh(stoneGeo, i % 2 === 0 ? mats.rockPebble : mats.rockSecondary);
      stone.position.set(rx, groundHeightAt(rx, rz) + 0.03, rz);
      stone.scale.set(1.1 + rng() * 0.45, 0.48 + rng() * 0.2, 0.9 + rng() * 0.35);
      stone.rotation.y = a + rng() * 0.5;
      stone.receiveShadow = true;
      staticRim.add(stone);
    }

    const basin = new THREE.Mesh(
      new THREE.CylinderGeometry(POND_RADIUS, POND_RADIUS * 0.88, 0.04, 22),
      mats.rockSecondary,
    );
    basin.position.set(POND_CENTER_X, pondY - 0.01, POND_CENTER_Z);
    basin.receiveShadow = true;
    staticRim.add(basin);

    // Mossy stepping boulders flanking the extended SE stream toward the cliff notch
    const streamSegCount = 5;
    for (let s = 1; s < streamSegCount; s++) {
      const frac = 0.24 + (s / streamSegCount) * 0.72;
      const bx = THREE.MathUtils.lerp(POND_CENTER_X, WATERFALL_EDGE_X, frac);
      const bz = THREE.MathUtils.lerp(POND_CENTER_Z, WATERFALL_EDGE_Z, frac);
      const side = s % 2 === 0 ? 1 : -1;
      const perpX = -Math.sin(WATERFALL_CLIFF_ANGLE) * 0.28 * side;
      const perpZ = Math.cos(WATERFALL_CLIFF_ANGLE) * 0.28 * side;
      const rx = bx + perpX;
      const rz = bz + perpZ;
      const st = new THREE.Mesh(stoneGeo, s % 2 === 0 ? mats.rockPebble : mats.rockSecondary);
      st.position.set(rx, groundHeightAt(rx, rz) + 0.035, rz);
      st.scale.set(0.95, 0.46, 0.85);
      staticRim.add(st);
    }
    g.add(mergeGroupByMaterial(staticRim, trackGeo));

    const surfaceMesh = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(POND_RADIUS, POND_RADIUS * 0.95, 0.06, 26, 1)),
      mats.water,
    );
    surfaceMesh.position.set(POND_CENTER_X, pondY + 0.055, POND_CENTER_Z);
    surfaceMesh.receiveShadow = true;
    g.add(surfaceMesh);

    const lilyGeo = trackGeo(new THREE.CylinderGeometry(0.14, 0.14, 0.018, 8));
    const lilypads: WaterFeatureAnim['lilypads'] = [];
    [
      { x: POND_CENTER_X - 0.38, z: POND_CENTER_Z + 0.22 },
      { x: POND_CENTER_X + 0.28, z: POND_CENTER_Z - 0.38 },
      { x: POND_CENTER_X - 0.18, z: POND_CENTER_Z - 0.42 },
    ].forEach((lp) => {
      const pad = new THREE.Mesh(lilyGeo, mats.leafMint);
      pad.position.set(lp.x, pondY + 0.088, lp.z);
      g.add(pad);
      lilypads.push({ mesh: pad, baseX: lp.x, baseZ: lp.z, baseY: pondY + 0.088 });
    });

    const streamSegGeo = trackGeo(new THREE.BoxGeometry(0.36, 0.05, 0.84));
    const streamSegs: THREE.Mesh[] = [];
    const streamRotY = Math.atan2(WATERFALL_EDGE_X - POND_CENTER_X, WATERFALL_EDGE_Z - POND_CENTER_Z);
    for (let s = 0; s < streamSegCount; s++) {
      const frac = 0.26 + (s / (streamSegCount - 1)) * 0.72;
      const sx = THREE.MathUtils.lerp(POND_CENTER_X, WATERFALL_EDGE_X, frac);
      const sz = THREE.MathUtils.lerp(POND_CENTER_Z, WATERFALL_EDGE_Z, frac);
      const seg = new THREE.Mesh(streamSegGeo, mats.water);
      seg.position.set(sx, groundHeightAt(sx, sz) + 0.032, sz);
      seg.rotation.y = streamRotY;
      g.add(seg);
      streamSegs.push(seg);
    }

    const lipY = groundHeightAt(WATERFALL_EDGE_X, WATERFALL_EDGE_Z);
    const waterfallMesh = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(0.36, 2.55, 0.1)),
      mats.water,
    );
    waterfallMesh.position.set(WATERFALL_EDGE_X * 1.01, lipY - 1.24, WATERFALL_EDGE_Z * 1.01);
    waterfallMesh.rotation.y = streamRotY;
    g.add(waterfallMesh);

    const splashFoam = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(0.38, 0.44, 0.06, 12)),
      mats.waterFoam,
    );
    splashFoam.position.set(WATERFALL_EDGE_X * 0.99, lipY - 2.1, WATERFALL_EDGE_Z * 0.99);
    g.add(splashFoam);

    const mistGeo = trackGeo(new THREE.SphereGeometry(0.085, 6, 5));
    const mistDroplets: WaterFeatureAnim['mistDroplets'] = [];
    for (let i = 0; i < 8; i++) {
      const mist = new THREE.Mesh(mistGeo, mats.waterFoam);
      g.add(mist);
      mistDroplets.push({
        mesh: mist,
        phase: (i / 8) * Math.PI * 2,
        offsetX: (rng() - 0.5) * 0.28,
        offsetZ: (rng() - 0.5) * 0.28,
      });
    }

    waterFeatures.push({
      moduleKey: 'biome_temperate_grove',
      surfaceMesh,
      baseY: pondY + 0.055,
      lilypads,
      streamSegs,
      waterfallMesh,
      mistDroplets,
      foamRings: [splashFoam],
      steamPuffs: [],
      calderaGlows: [],
      tidalWaves: [],
    });
    modules['biome_temperate_grove'] = g;
  }

  // 3B. biome_coastal_marsh: Pale sandy shore crescent, turquoise lagoon, animated tidal ripples, driftwood
  {
    const g = new THREE.Group();
    const staticGroup = new THREE.Group();
    const pondY = groundHeightAt(POND_CENTER_X, POND_CENTER_Z);

    const sandApron = new THREE.Mesh(
      new THREE.CylinderGeometry(POND_RADIUS + 0.65, POND_RADIUS + 0.72, 0.05, 22),
      mats.sandLight,
    );
    sandApron.position.set(POND_CENTER_X, pondY - 0.005, POND_CENTER_Z);
    sandApron.receiveShadow = true;
    staticGroup.add(sandApron);

    const barGeo = new THREE.CylinderGeometry(0.85, 0.96, 0.04, 14);
    [
      { x: 2.65, z: 2.1, sx: 1.35, sz: 0.85 },
      { x: 0.3, z: 2.25, sx: 1.05, sz: 0.72 },
      { x: 3.35, z: -0.25, sx: 0.95, sz: 0.68 },
    ].forEach((b) => {
      const bar = new THREE.Mesh(barGeo, mats.sandLight);
      bar.position.set(b.x, groundHeightAt(b.x, b.z) + 0.01, b.z);
      bar.scale.set(b.sx, 1, b.sz);
      bar.receiveShadow = true;
      staticGroup.add(bar);
    });

    const surfaceMesh = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(POND_RADIUS + 0.24, POND_RADIUS + 0.16, 0.06, 26)),
      mats.waterLagoon,
    );
    surfaceMesh.position.set(POND_CENTER_X, pondY + 0.055, POND_CENTER_Z);
    surfaceMesh.receiveShadow = true;
    g.add(surfaceMesh);

    const foamRings: THREE.Mesh[] = [];
    const ringGeo = trackGeo(new THREE.CylinderGeometry(POND_RADIUS + 0.27, POND_RADIUS + 0.31, 0.018, 24, 1, true));
    const ring = new THREE.Mesh(ringGeo, mats.waterFoam);
    ring.position.set(POND_CENTER_X, pondY + 0.075, POND_CENTER_Z);
    g.add(ring);
    foamRings.push(ring);

    const tidalWaves: THREE.Mesh[] = [];
    const tideGeo = trackGeo(new THREE.RingGeometry(POND_RADIUS * 0.62, POND_RADIUS * 0.68, 22));
    tideGeo.rotateX(-Math.PI / 2);
    for (let i = 0; i < 2; i++) {
      const tw = new THREE.Mesh(tideGeo, mats.waterFoam);
      tw.position.set(POND_CENTER_X, pondY + 0.082, POND_CENTER_Z);
      g.add(tw);
      tidalWaves.push(tw);
    }

    const driftGeo = new THREE.CylinderGeometry(0.065, 0.085, 0.9, 6);
    const drift = new THREE.Mesh(driftGeo, mats.palmTrunk);
    drift.position.set(0.35, groundHeightAt(0.35, 1.55) + 0.07, 1.55);
    drift.rotation.z = Math.PI / 2 - 0.06;
    drift.rotation.y = 0.55;
    drift.castShadow = true;
    staticGroup.add(drift);

    const boulderGeo = new THREE.SphereGeometry(0.2, 6, 5);
    [
      { x: 2.45, z: 0.25, s: 1.1 },
      { x: 0.68, z: -0.25, s: 0.85 },
      { x: 2.15, z: 1.55, s: 0.95 },
      { x: 3.45, z: 2.6, s: 1.15 },
    ].forEach((rb) => {
      const st = new THREE.Mesh(boulderGeo, mats.rockPebble);
      st.position.set(rb.x, groundHeightAt(rb.x, rb.z) + 0.05, rb.z);
      st.scale.set(rb.s * 1.2, rb.s * 0.55, rb.s);
      st.castShadow = true;
      staticGroup.add(st);
    });
    g.add(mergeGroupByMaterial(staticGroup, trackGeo));

    waterFeatures.push({
      moduleKey: 'biome_coastal_marsh',
      surfaceMesh,
      baseY: pondY + 0.055,
      lilypads: [],
      streamSegs: [],
      waterfallMesh: null,
      mistDroplets: [],
      foamRings,
      steamPuffs: [],
      calderaGlows: [],
      tidalWaves,
    });
    modules['biome_coastal_marsh'] = g;
  }

  // 3C. biome_volcanic_ashland: Cinder cone vent, secondary fumarole, pulsing caldera glow, rising steam puffs, thermal spring
  {
    const g = new THREE.Group();
    const staticGroup = new THREE.Group();
    const pondY = groundHeightAt(POND_CENTER_X, POND_CENTER_Z);

    // Volcanic cinder cone on NW rise
    const coneX = -1.55;
    const coneZ = -1.25;
    const coneBaseY = groundHeightAt(coneX, coneZ);
    const volcano = new THREE.Mesh(
      new THREE.ConeGeometry(1.24, 0.98, 9, 1, true),
      mats.ashDark,
    );
    volcano.position.set(coneX, coneBaseY + 0.45, coneZ);
    volcano.castShadow = true;
    volcano.receiveShadow = true;
    staticGroup.add(volcano);

    // Secondary outer ridge fumarole vent
    const ventX = -3.45;
    const ventZ = -1.95;
    const ventBaseY = groundHeightAt(ventX, ventZ);
    const ventCone = new THREE.Mesh(new THREE.ConeGeometry(0.68, 0.56, 7, 1, true), mats.ashDark);
    ventCone.position.set(ventX, ventBaseY + 0.24, ventZ);
    ventCone.castShadow = true;
    staticGroup.add(ventCone);

    // Basalt spires across the wider northern & western ashland ridge
    const spireGeo = new THREE.ConeGeometry(0.26, 0.62, 6);
    [
      { x: -2.4, z: -0.5, s: 1.0 },
      { x: -0.75, z: -2.15, s: 0.85 },
      { x: 0.25, z: -3.25, s: 0.92 },
      { x: 3.15, z: -2.35, s: 1.08 },
      { x: -3.65, z: 0.95, s: 0.96 },
    ].forEach((sp) => {
      const m = new THREE.Mesh(spireGeo, mats.slateStone);
      m.position.set(sp.x, groundHeightAt(sp.x, sp.z) + 0.24, sp.z);
      m.scale.setScalar(sp.s);
      m.castShadow = true;
      staticGroup.add(m);
    });

    // Dark mineral rim & steaming teal-green thermal spring
    const rimGeo = new THREE.SphereGeometry(0.18, 6, 5);
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2;
      const rx = POND_CENTER_X + Math.cos(a) * (POND_RADIUS * 0.92);
      const rz = POND_CENTER_Z + Math.sin(a) * (POND_RADIUS * 0.92);
      const stone = new THREE.Mesh(rimGeo, mats.ashDark);
      stone.position.set(rx, groundHeightAt(rx, rz) + 0.04, rz);
      stone.scale.set(1.1, 0.55, 0.9);
      staticGroup.add(stone);
    }
    g.add(mergeGroupByMaterial(staticGroup, trackGeo));

    // Separate animated glowing caldera cores
    const caldera = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(0.38, 0.26, 0.08, 8)),
      mats.cinderGlow,
    );
    caldera.position.set(coneX, coneBaseY + 0.77, coneZ);
    g.add(caldera);

    const ventGlow = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(0.2, 0.14, 0.06, 7)),
      mats.cinderGlow,
    );
    ventGlow.position.set(ventX, ventBaseY + 0.44, ventZ);
    g.add(ventGlow);

    // Rising fumarole & caldera steam wisps
    const steamGeo = trackGeo(new THREE.SphereGeometry(0.12, 6, 5));
    const steamPuffs: BiomePuffAnim[] = [];
    for (let i = 0; i < 6; i++) {
      const useMain = i < 4;
      const puff = new THREE.Mesh(steamGeo, mats.smoke);
      g.add(puff);
      steamPuffs.push({
        mesh: puff,
        originX: (useMain ? coneX : ventX) + (rng() - 0.5) * 0.18,
        originY: useMain ? coneBaseY + 0.85 : ventBaseY + 0.5,
        originZ: (useMain ? coneZ : ventZ) + (rng() - 0.5) * 0.18,
        phase: i / 6,
        speed: 0.34,
        maxRise: useMain ? 1.25 : 0.85,
      });
    }

    const surfaceMesh = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(POND_RADIUS * 0.86, POND_RADIUS * 0.8, 0.06, 20)),
      mats.waterThermal,
    );
    surfaceMesh.position.set(POND_CENTER_X, pondY + 0.052, POND_CENTER_Z);
    surfaceMesh.receiveShadow = true;
    g.add(surfaceMesh);

    waterFeatures.push({
      moduleKey: 'biome_volcanic_ashland',
      surfaceMesh,
      baseY: pondY + 0.052,
      lilypads: [],
      streamSegs: [],
      waterfallMesh: null,
      mistDroplets: [],
      foamRings: [],
      steamPuffs,
      calderaGlows: [caldera, ventGlow],
      tidalWaves: [],
    });
    modules['biome_volcanic_ashland'] = g;
  }

  // 3D. biome_dry_steppe: Stepped ochre sandstone mesas + merged eastern hoodoo outcrops + sunken desert oasis
  {
    const g = new THREE.Group();
    const staticGroup = new THREE.Group();
    const pondY = groundHeightAt(POND_CENTER_X, POND_CENTER_Z);

    const mesa1 = new THREE.Mesh(
      new THREE.CylinderGeometry(1.65, 1.88, 0.26, 8),
      mats.sandstoneOchre,
    );
    mesa1.position.set(-1.35, groundHeightAt(-1.35, -1.05) + 0.08, -1.05);
    mesa1.castShadow = true;
    mesa1.receiveShadow = true;
    staticGroup.add(mesa1);

    const mesa2 = new THREE.Mesh(
      new THREE.CylinderGeometry(0.92, 1.06, 0.26, 7),
      mats.sandstoneOchre,
    );
    mesa2.position.set(-1.62, groundHeightAt(-1.62, -1.35) + 0.3, -1.35);
    mesa2.castShadow = true;
    mesa2.receiveShadow = true;
    staticGroup.add(mesa2);

    const sandstoneCap = new THREE.Mesh(
      new THREE.CylinderGeometry(0.9, 0.92, 0.05, 7),
      mats.sandLight,
    );
    sandstoneCap.position.set(-1.62, groundHeightAt(-1.62, -1.35) + 0.44, -1.35);
    staticGroup.add(sandstoneCap);

    // Eastern wind-carved hoodoo rock formations (batched into staticGroup)
    const hoodooGeo = new THREE.CylinderGeometry(0.28, 0.38, 0.62, 7);
    const hoodooCapGeo = new THREE.CylinderGeometry(0.42, 0.3, 0.14, 7);
    [
      { x: 3.45, z: -1.85, s: 1.05 },
      { x: 4.1, z: 0.45, s: 0.85 },
      { x: -3.25, z: 2.35, s: 0.92 },
    ].forEach((hp) => {
      const hg = new THREE.Group();
      hg.position.set(hp.x, groundHeightAt(hp.x, hp.z) - 0.02, hp.z);
      hg.scale.setScalar(hp.s);
      const col = new THREE.Mesh(hoodooGeo, mats.sandstoneOchre);
      col.position.y = 0.3;
      col.castShadow = true;
      hg.add(col);
      const top = new THREE.Mesh(hoodooCapGeo, mats.sandLight);
      top.position.y = 0.65;
      top.castShadow = true;
      hg.add(top);
      staticGroup.add(hg);
    });

    // Sunken desert oasis pool rim
    const oasisRim = new THREE.Mesh(
      new THREE.CylinderGeometry(POND_RADIUS * 0.95, POND_RADIUS * 1.05, 0.04, 18),
      mats.sandstoneOchre,
    );
    oasisRim.position.set(POND_CENTER_X, pondY - 0.005, POND_CENTER_Z);
    staticGroup.add(oasisRim);
    g.add(mergeGroupByMaterial(staticGroup, trackGeo));

    const surfaceMesh = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(POND_RADIUS * 0.72, POND_RADIUS * 0.66, 0.06, 18)),
      mats.water,
    );
    surfaceMesh.position.set(POND_CENTER_X, pondY + 0.05, POND_CENTER_Z);
    surfaceMesh.receiveShadow = true;
    g.add(surfaceMesh);

    const oasisWaveGeo = trackGeo(new THREE.RingGeometry(POND_RADIUS * 0.42, POND_RADIUS * 0.47, 18));
    oasisWaveGeo.rotateX(-Math.PI / 2);
    const oasisWave = new THREE.Mesh(oasisWaveGeo, mats.waterFoam);
    oasisWave.position.set(POND_CENTER_X, pondY + 0.082, POND_CENTER_Z);
    g.add(oasisWave);

    waterFeatures.push({
      moduleKey: 'biome_dry_steppe',
      surfaceMesh,
      baseY: pondY + 0.05,
      lilypads: [],
      streamSegs: [],
      waterfallMesh: null,
      mistDroplets: [],
      foamRings: [],
      steamPuffs: [],
      calderaGlows: [],
      tidalWaves: [oasisWave],
    });
    modules['biome_dry_steppe'] = g;
  }

  // 3E. biome_fungal_hollow: Giant pastel toadstools + sunken moss-rimmed tarn + hovering spore glow puffs
  {
    const g = new THREE.Group();
    const staticGroup = new THREE.Group();
    const pondY = groundHeightAt(POND_CENTER_X, POND_CENTER_Z);

    const buildGiantMushroom = (x: number, z: number, h: number, capR: number, capMat: THREE.Material) => {
      const mg = new THREE.Group();
      mg.position.set(x, groundHeightAt(x, z) - 0.02, z);
      const stem = new THREE.Mesh(
        new THREE.CylinderGeometry(capR * 0.22, capR * 0.3, h, 7),
        mats.fungalStem,
      );
      stem.position.y = h * 0.5;
      stem.castShadow = true;
      mg.add(stem);

      const cap = new THREE.Mesh(
        new THREE.SphereGeometry(capR, 9, 6, 0, Math.PI * 2, 0, Math.PI * 0.55),
        capMat,
      );
      cap.position.y = h * 0.92;
      cap.scale.y = 0.65;
      cap.castShadow = true;
      mg.add(cap);

      const glowUnder = new THREE.Mesh(
        new THREE.CylinderGeometry(capR * 0.78, capR * 0.78, 0.03, 9),
        mats.sporeGlow,
      );
      glowUnder.position.y = h * 0.9;
      mg.add(glowUnder);
      return mg;
    };

    staticGroup.add(buildGiantMushroom(-1.55, -1.25, 0.9, 0.48, mats.fungalCapLavender));
    staticGroup.add(buildGiantMushroom(-2.05, -0.75, 0.6, 0.34, mats.fungalCapCoral));
    staticGroup.add(buildGiantMushroom(2.45, -1.15, 0.72, 0.38, mats.fungalCapLavender));
    staticGroup.add(buildGiantMushroom(-0.95, 2.05, 0.56, 0.3, mats.fungalCapCoral));
    staticGroup.add(buildGiantMushroom(-3.55, 1.95, 0.82, 0.42, mats.fungalCapLavender));
    staticGroup.add(buildGiantMushroom(3.45, -1.95, 0.74, 0.38, mats.fungalCapCoral));
    staticGroup.add(buildGiantMushroom(-0.35, -3.75, 0.78, 0.4, mats.fungalCapLavender));

    const mossRimGeo = new THREE.SphereGeometry(0.18, 6, 5);
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2;
      const rx = POND_CENTER_X + Math.cos(a) * (POND_RADIUS * 0.96);
      const rz = POND_CENTER_Z + Math.sin(a) * (POND_RADIUS * 0.96);
      const moss = new THREE.Mesh(mossRimGeo, mats.leafCypress);
      moss.position.set(rx, groundHeightAt(rx, rz) + 0.03, rz);
      moss.scale.set(1.15, 0.48, 1.0);
      staticGroup.add(moss);
    }
    g.add(mergeGroupByMaterial(staticGroup, trackGeo));

    const surfaceMesh = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(POND_RADIUS * 0.9, POND_RADIUS * 0.84, 0.06, 20)),
      mats.waterThermal,
    );
    surfaceMesh.position.set(POND_CENTER_X, pondY + 0.055, POND_CENTER_Z);
    surfaceMesh.receiveShadow = true;
    g.add(surfaceMesh);

    const sporePuffGeo = trackGeo(new THREE.SphereGeometry(0.055, 5, 4));
    const steamPuffs: BiomePuffAnim[] = [];
    [
      { x: -1.55, z: -1.25 },
      { x: 2.45, z: -1.15 },
      { x: -3.55, z: 1.95 },
      { x: POND_CENTER_X - 0.35, z: POND_CENTER_Z + 0.25 },
      { x: POND_CENTER_X + 0.42, z: POND_CENTER_Z - 0.22 },
      { x: -0.35, z: -3.75 },
    ].forEach((sp, idx) => {
      const spMesh = new THREE.Mesh(sporePuffGeo, mats.sporeGlow);
      g.add(spMesh);
      steamPuffs.push({
        mesh: spMesh,
        originX: sp.x,
        originY: groundHeightAt(sp.x, sp.z) + 0.42 + (idx % 2) * 0.25,
        originZ: sp.z,
        phase: idx * 1.15,
        speed: 1.35,
        maxRise: 0.26,
        hoverOnly: true,
      });
    });

    waterFeatures.push({
      moduleKey: 'biome_fungal_hollow',
      surfaceMesh,
      baseY: pondY + 0.055,
      lilypads: [],
      streamSegs: [],
      waterfallMesh: null,
      mistDroplets: [],
      foamRings: [],
      steamPuffs,
      calderaGlows: [],
      tidalWaves: [],
    });
    modules['biome_fungal_hollow'] = g;
  }

  // ============================================================================
  // SLOT 4: PLANT (6 distinct modules, merged statically by material for mobile FPS)
  // ============================================================================
  // 4A. plant_wildflowers
  {
    const raw = new THREE.Group();
    const fStemGeo = new THREE.CylinderGeometry(0.015, 0.02, 0.16, 5);
    fStemGeo.translate(0, 0.08, 0);
    const petalGeo = new THREE.SphereGeometry(0.042, 6, 4);
    const centerGeo = new THREE.SphereGeometry(0.032, 6, 4);

    let added = 0;
    let attempts = 0;
    while (added < 42 && attempts < 420) {
      attempts++;
      const angle = rng() * Math.PI * 2;
      const rad = Math.sqrt(rng()) * (islandRadiusAt(angle) - 0.62);
      const x = Math.cos(angle) * rad;
      const z = Math.sin(angle) * rad;
      if (!isClearMeadow(x, z, POND_RADIUS + 0.22)) continue;

      const flower = new THREE.Group();
      flower.position.set(x, groundHeightAt(x, z) - 0.01, z);
      flower.scale.setScalar(0.85 + rng() * 0.45);
      flower.add(new THREE.Mesh(fStemGeo, mats.grass));

      const head = new THREE.Group();
      head.position.y = 0.17;
      head.rotation.x = (rng() - 0.5) * 0.28;
      head.rotation.z = (rng() - 0.5) * 0.28;
      const pMat = mats.flowerColors[added % mats.flowerColors.length];
      for (let p = 0; p < 5; p++) {
        const a = (p / 5) * Math.PI * 2;
        const petal = new THREE.Mesh(petalGeo, pMat);
        petal.position.set(Math.cos(a) * 0.05, 0, Math.sin(a) * 0.05);
        petal.scale.set(1.0, 0.45, 0.85);
        head.add(petal);
      }
      const center = new THREE.Mesh(centerGeo, mats.flowerCenter);
      center.position.y = 0.012;
      center.scale.set(1, 0.6, 1);
      head.add(center);
      flower.add(head);
      raw.add(flower);
      added++;
    }
    modules['plant_wildflowers'] = mergeGroupByMaterial(raw, trackGeo, {
      castShadow: false,
      receiveShadow: true,
    });
  }

  // 4B. plant_water_reeds
  {
    const raw = new THREE.Group();
    const stalkGeo = new THREE.CylinderGeometry(0.014, 0.018, 0.42, 5);
    stalkGeo.translate(0, 0.21, 0);
    const headGeo = new THREE.CylinderGeometry(0.03, 0.03, 0.11, 6);
    const bladeGeo = new THREE.ConeGeometry(0.035, 0.32, 4);
    bladeGeo.translate(0, 0.16, 0);

    for (let i = 0; i < 24; i++) {
      let x: number;
      let z: number;
      if (i < 16) {
        const a = (i / 16) * Math.PI * 2 + rng() * 0.25;
        const dist = POND_RADIUS + 0.18 + rng() * 0.65;
        x = POND_CENTER_X + Math.cos(a) * dist;
        z = POND_CENTER_Z + Math.sin(a) * dist;
      } else {
        const frac = 0.32 + ((i - 16) / 8) * 0.62;
        const side = i % 2 === 0 ? 1 : -1;
        x = THREE.MathUtils.lerp(POND_CENTER_X, WATERFALL_EDGE_X, frac) - Math.sin(WATERFALL_CLIFF_ANGLE) * 0.42 * side;
        z = THREE.MathUtils.lerp(POND_CENTER_Z, WATERFALL_EDGE_Z, frac) + Math.cos(WATERFALL_CLIFF_ANGLE) * 0.42 * side;
      }
      if (Math.hypot(x, z) > islandRadiusAt(Math.atan2(z, x)) - 0.45) continue;

      const clump = new THREE.Group();
      clump.position.set(x, groundHeightAt(x, z) - 0.01, z);
      for (let k = 0; k < 2; k++) {
        const stalk = new THREE.Mesh(stalkGeo, mats.grass);
        stalk.position.set((k - 0.5) * 0.06, 0, (rng() - 0.5) * 0.06);
        stalk.rotation.z = (rng() - 0.5) * 0.18;
        clump.add(stalk);

        const cattail = new THREE.Mesh(headGeo, mats.reedBrown);
        cattail.position.set(stalk.position.x, 0.33, stalk.position.z);
        clump.add(cattail);
      }
      for (let b = 0; b < 3; b++) {
        const bl = new THREE.Mesh(bladeGeo, mats.sprout);
        bl.rotation.y = b * 2.1;
        bl.rotation.z = 0.28 + rng() * 0.2;
        clump.add(bl);
      }
      raw.add(clump);
    }
    modules['plant_water_reeds'] = mergeGroupByMaterial(raw, trackGeo, {
      castShadow: false,
      receiveShadow: true,
    });
  }

  // 4C. plant_glow_ferns
  {
    const raw = new THREE.Group();
    const frondGeo = new THREE.ConeGeometry(0.08, 0.34, 4);
    frondGeo.translate(0, 0.17, 0);
    const mossGeo = new THREE.SphereGeometry(0.16, 7, 5);

    let added = 0;
    let attempts = 0;
    while (added < 32 && attempts < 360) {
      attempts++;
      const angle = rng() * Math.PI * 2;
      const rad = Math.sqrt(rng()) * (islandRadiusAt(angle) - 0.65);
      const x = Math.cos(angle) * rad;
      const z = Math.sin(angle) * rad;
      if (!isClearMeadow(x, z)) continue;

      const fern = new THREE.Group();
      fern.position.set(x, groundHeightAt(x, z) - 0.01, z);
      fern.scale.setScalar(0.85 + rng() * 0.45);

      const moss = new THREE.Mesh(mossGeo, mats.leafSage);
      moss.scale.set(1.1, 0.35, 1.0);
      fern.add(moss);

      for (let f = 0; f < 5; f++) {
        const frond = new THREE.Mesh(frondGeo, f % 2 === 0 ? mats.leafSage : mats.leafMint);
        frond.rotation.y = (f / 5) * Math.PI * 2 + rng() * 0.3;
        frond.rotation.z = 0.88;
        frond.scale.set(0.75, 1, 0.35);
        fern.add(frond);
      }
      raw.add(fern);
      added++;
    }
    modules['plant_glow_ferns'] = mergeGroupByMaterial(raw, trackGeo, {
      castShadow: false,
      receiveShadow: true,
    });
  }

  // 4D. plant_cinder_scrub
  {
    const raw = new THREE.Group();
    const cushionGeo = new THREE.SphereGeometry(0.14, 7, 5);
    const spireGeo = new THREE.ConeGeometry(0.04, 0.24, 5);
    spireGeo.translate(0, 0.12, 0);

    let added = 0;
    let attempts = 0;
    while (added < 34 && attempts < 380) {
      attempts++;
      const angle = rng() * Math.PI * 2;
      const rad = Math.sqrt(rng()) * (islandRadiusAt(angle) - 0.65);
      const x = Math.cos(angle) * rad;
      const z = Math.sin(angle) * rad;
      if (!isClearMeadow(x, z)) continue;

      const clump = new THREE.Group();
      clump.position.set(x, groundHeightAt(x, z) - 0.01, z);
      const bush = new THREE.Mesh(cushionGeo, mats.leafCypress);
      bush.scale.set(1.0, 0.55, 0.9);
      clump.add(bush);

      for (let s = 0; s < 4; s++) {
        const spire = new THREE.Mesh(spireGeo, mats.heatherBloom);
        spire.position.set((rng() - 0.5) * 0.14, 0.04, (rng() - 0.5) * 0.14);
        spire.rotation.z = (rng() - 0.5) * 0.3;
        clump.add(spire);
      }
      raw.add(clump);
      added++;
    }
    modules['plant_cinder_scrub'] = mergeGroupByMaterial(raw, trackGeo, {
      castShadow: false,
      receiveShadow: true,
    });
  }

  // 4E. plant_steppe_grass
  {
    const raw = new THREE.Group();
    const bladeGeo = new THREE.ConeGeometry(0.045, 0.36, 4);
    bladeGeo.translate(0, 0.18, 0);
    const sageGeo = new THREE.SphereGeometry(0.11, 6, 5);

    let added = 0;
    let attempts = 0;
    while (added < 38 && attempts < 400) {
      attempts++;
      const angle = rng() * Math.PI * 2;
      const rad = Math.sqrt(rng()) * (islandRadiusAt(angle) - 0.65);
      const x = Math.cos(angle) * rad;
      const z = Math.sin(angle) * rad;
      if (!isClearMeadow(x, z)) continue;

      const tussock = new THREE.Group();
      tussock.position.set(x, groundHeightAt(x, z) - 0.01, z);
      if (added % 3 === 0) {
        const sage = new THREE.Mesh(sageGeo, mats.leafSage);
        sage.scale.set(1.1, 0.55, 1.0);
        tussock.add(sage);
      }
      for (let b = 0; b < 5; b++) {
        const blade = new THREE.Mesh(bladeGeo, mats.steppeGold);
        blade.rotation.y = (b / 5) * Math.PI * 2 + rng() * 0.3;
        blade.rotation.z = 0.25 + rng() * 0.25;
        tussock.add(blade);
      }
      raw.add(tussock);
      added++;
    }
    modules['plant_steppe_grass'] = mergeGroupByMaterial(raw, trackGeo, {
      castShadow: false,
      receiveShadow: true,
    });
  }

  // 4F. plant_spore_caps
  {
    const raw = new THREE.Group();
    const stemGeo = new THREE.CylinderGeometry(0.025, 0.032, 0.12, 6);
    stemGeo.translate(0, 0.06, 0);
    const capGeo = new THREE.SphereGeometry(0.095, 7, 5, 0, Math.PI * 2, 0, Math.PI * 0.55);
    const puffGeo = new THREE.SphereGeometry(0.065, 6, 5);

    let added = 0;
    let attempts = 0;
    while (added < 34 && attempts < 380) {
      attempts++;
      const angle = rng() * Math.PI * 2;
      const rad = Math.sqrt(rng()) * (islandRadiusAt(angle) - 0.65);
      const x = Math.cos(angle) * rad;
      const z = Math.sin(angle) * rad;
      if (!isClearMeadow(x, z)) continue;

      const cluster = new THREE.Group();
      cluster.position.set(x, groundHeightAt(x, z) - 0.01, z);
      for (let m = 0; m < 3; m++) {
        const shroom = new THREE.Group();
        shroom.position.set((rng() - 0.5) * 0.14, 0, (rng() - 0.5) * 0.14);
        shroom.scale.setScalar(0.65 + rng() * 0.55);
        shroom.add(new THREE.Mesh(stemGeo, mats.fungalStem));
        const cap = new THREE.Mesh(
          capGeo,
          (added + m) % 2 === 0 ? mats.fungalCapLavender : mats.fungalCapCoral,
        );
        cap.position.y = 0.11;
        shroom.add(cap);
        cluster.add(shroom);
      }
      if (added % 2 === 0) {
        const puff = new THREE.Mesh(puffGeo, mats.sporeGlow);
        puff.position.set(0.08, 0.04, -0.06);
        cluster.add(puff);
      }
      raw.add(cluster);
      added++;
    }
    modules['plant_spore_caps'] = mergeGroupByMaterial(raw, trackGeo, {
      castShadow: false,
      receiveShadow: true,
    });
  }

  // ============================================================================
  // SLOT 5: SMALL LIFE (5 distinct modules)
  // ============================================================================
  // 5A. small_pond_koi (6 swimming koi + 3 surface water-striders)
  {
    const g = new THREE.Group();
    const fishBodyGeo = trackGeo(new THREE.SphereGeometry(0.052, 6, 5));
    const fishTailGeo = trackGeo(new THREE.ConeGeometry(0.038, 0.075, 4));
    fishTailGeo.rotateX(-Math.PI / 2);
    fishTailGeo.translate(0, 0, -0.04);

    const pondBaseY = groundHeightAt(POND_CENTER_X, POND_CENTER_Z) + 0.045;
    for (let i = 0; i < 6; i++) {
      const fg = new THREE.Group();
      const fMat = mats.fishColors[i % mats.fishColors.length];
      const body = new THREE.Mesh(fishBodyGeo, fMat);
      body.scale.set(0.65, 0.72, 1.55);
      fg.add(body);
      const tail = new THREE.Mesh(fishTailGeo, fMat);
      tail.position.set(0, 0, -0.07);
      fg.add(tail);
      fg.scale.setScalar(i < 4 ? 1.0 : 0.78);
      g.add(fg);
      smallCreatures.push({
        moduleKey: 'small_pond_koi',
        kind: 'fish',
        group: fg,
        limbA: tail,
        centerX: POND_CENTER_X,
        centerZ: POND_CENTER_Z,
        orbitRadius: 0.22 + i * 0.11,
        speed: 0.9 - i * 0.08,
        phase: i * 1.15,
        baseY: pondBaseY,
      });
    }

    // Pond water striders skimming atop the water (merged single-mesh template)
    const striderRaw = new THREE.Group();
    const striderBodyGeo = new THREE.CylinderGeometry(0.01, 0.012, 0.06, 4);
    striderBodyGeo.rotateX(Math.PI / 2);
    const striderLegGeo = new THREE.BoxGeometry(0.09, 0.006, 0.01);
    striderRaw.add(new THREE.Mesh(striderBodyGeo, mats.deerDark));
    const sLegsA = new THREE.Mesh(striderLegGeo, mats.deerDark);
    sLegsA.rotation.y = 0.4;
    striderRaw.add(sLegsA);
    const sLegsB = new THREE.Mesh(striderLegGeo, mats.deerDark);
    sLegsB.rotation.y = -0.4;
    striderRaw.add(sLegsB);
    const mergedStriderUnit = mergeGroupByMaterial(striderRaw, trackGeo);
    const striderTemplateMesh = mergedStriderUnit.children[0] as THREE.Mesh;

    for (let i = 0; i < 3; i++) {
      const sg = new THREE.Group();
      sg.add(new THREE.Mesh(striderTemplateMesh.geometry, mats.deerDark));
      g.add(sg);
      smallCreatures.push({
        moduleKey: 'small_pond_koi',
        kind: 'strider',
        group: sg,
        centerX: POND_CENTER_X + (i - 1) * 0.22,
        centerZ: POND_CENTER_Z + (i % 2 === 0 ? 0.16 : -0.18),
        orbitRadius: 0.16 + i * 0.06,
        speed: 2.1 + i * 0.3,
        phase: i * 2.1,
        baseY: pondBaseY + 0.042,
      });
    }
    modules['small_pond_koi'] = g;
  }

  // 5B. small_marsh_crabs (7 shore crabs + 5 starfish, batched from 74 -> 9 draw calls)
  {
    const g = new THREE.Group();
    const crabRaw = new THREE.Group();
    const shellGeo = new THREE.SphereGeometry(0.068, 7, 5);
    const clawGeo = new THREE.SphereGeometry(0.032, 5, 4);
    const legGeo = new THREE.CylinderGeometry(0.008, 0.008, 0.075, 4);

    const shellMesh = new THREE.Mesh(shellGeo, mats.crabCoral);
    shellMesh.scale.set(1.25, 0.55, 0.95);
    crabRaw.add(shellMesh);

    [-1, 1].forEach((side) => {
      const claw = new THREE.Mesh(clawGeo, mats.crabCoral);
      claw.position.set(side * 0.09, 0.015, 0.06);
      crabRaw.add(claw);
      for (let l = 0; l < 2; l++) {
        const leg = new THREE.Mesh(legGeo, mats.crabCoral);
        leg.position.set(side * 0.085, -0.01, -0.02 + l * 0.04);
        leg.rotation.z = side * 1.1;
        crabRaw.add(leg);
      }
    });
    const mergedCrabUnit = mergeGroupByMaterial(crabRaw, trackGeo);
    const crabUnitGeo = (mergedCrabUnit.children[0] as THREE.Mesh).geometry;

    [
      { cx: 2.25, cz: 1.65, r: 0.22, s: 1.0 },
      { cx: 0.48, cz: 1.85, r: 0.2, s: 0.9 },
      { cx: 2.38, cz: 0.35, r: 0.18, s: 1.05 },
      { cx: 3.1, cz: 2.25, r: 0.25, s: 0.95 },
      { cx: 1.15, cz: 2.15, r: 0.2, s: 0.78 },
      { cx: 3.38, cz: -0.15, r: 0.19, s: 0.85 },
      { cx: 0.35, cz: 1.35, r: 0.16, s: 0.72 },
    ].forEach((cs, i) => {
      const cg = new THREE.Group();
      cg.scale.setScalar(cs.s);
      cg.add(new THREE.Mesh(crabUnitGeo, mats.crabCoral));
      g.add(cg);
      smallCreatures.push({
        moduleKey: 'small_marsh_crabs',
        kind: 'crab',
        group: cg,
        centerX: cs.cx,
        centerZ: cs.cz,
        orbitRadius: cs.r,
        speed: 1.15 + i * 0.16,
        phase: i * 1.6,
        baseY: groundHeightAt(cs.cx, cs.cz) + 0.055,
      });
    });

    const staticStars = new THREE.Group();
    const armGeo = new THREE.ConeGeometry(0.026, 0.09, 4);
    armGeo.rotateX(Math.PI / 2);
    armGeo.translate(0, 0, 0.045);
    [
      { x: 1.65, z: 0.92 },
      { x: 1.05, z: 1.18 },
      { x: 1.82, z: 0.42 },
      { x: 2.75, z: 2.05 },
      { x: 0.52, z: 2.08 },
    ].forEach((sf, i) => {
      const star = new THREE.Group();
      star.position.set(sf.x, groundHeightAt(sf.x, sf.z) + 0.022, sf.z);
      const sMat = mats.starfishColors[i % mats.starfishColors.length];
      for (let a = 0; a < 5; a++) {
        const arm = new THREE.Mesh(armGeo, sMat);
        arm.rotation.y = (a / 5) * Math.PI * 2;
        star.add(arm);
      }
      staticStars.add(star);
    });
    g.add(mergeGroupByMaterial(staticStars, trackGeo, { castShadow: false, receiveShadow: true }));
    modules['small_marsh_crabs'] = g;
  }

  // 5C. small_moss_newts (6 moss newts + 3 hopping pond frogs)
  {
    const g = new THREE.Group();
    const bodyGeo = trackGeo(new THREE.CylinderGeometry(0.032, 0.038, 0.16, 6));
    bodyGeo.rotateX(Math.PI / 2);
    const tailGeo = trackGeo(new THREE.ConeGeometry(0.026, 0.12, 5));
    tailGeo.rotateX(-Math.PI / 2);

    [
      { cx: 0.55, cz: 0.3, r: 0.25 },
      { cx: 1.9, cz: 1.35, r: 0.2 },
      { cx: 0.9, cz: 1.45, r: 0.22 },
      { cx: -2.4, cz: 2.15, r: 0.28 },
      { cx: 2.65, cz: 0.15, r: 0.24 },
      { cx: -0.85, cz: 2.45, r: 0.22 },
    ].forEach((sp, i) => {
      const ng = new THREE.Group();
      const body = new THREE.Mesh(bodyGeo, i % 2 === 0 ? mats.foxCoat : mats.leafSage);
      ng.add(body);
      const tail = new THREE.Mesh(tailGeo, mats.foxCoat);
      tail.position.set(0, 0, -0.11);
      ng.add(tail);
      g.add(ng);
      smallCreatures.push({
        moduleKey: 'small_moss_newts',
        kind: 'newt',
        group: ng,
        limbA: tail,
        centerX: sp.cx,
        centerZ: sp.cz,
        orbitRadius: sp.r,
        speed: 0.75 + i * 0.12,
        phase: i * 1.7,
        baseY: groundHeightAt(sp.cx, sp.cz) + 0.04,
      });
    });

    const frogGeo = trackGeo(new THREE.SphereGeometry(0.046, 6, 5));
    [
      { cx: 0.42, cz: 0.95, r: 0.14 },
      { cx: 2.28, cz: 0.98, r: 0.15 },
      { cx: 1.45, cz: -0.25, r: 0.14 },
    ].forEach((fp, i) => {
      const fg = new THREE.Group();
      const fBody = new THREE.Mesh(frogGeo, mats.leafMint);
      fBody.scale.set(1.1, 0.72, 1.2);
      fg.add(fBody);
      g.add(fg);
      smallCreatures.push({
        moduleKey: 'small_moss_newts',
        kind: 'frog',
        group: fg,
        centerX: fp.cx,
        centerZ: fp.cz,
        orbitRadius: fp.r,
        speed: 1.45 + i * 0.25,
        phase: i * 2.1,
        baseY: groundHeightAt(fp.cx, fp.cz) + 0.036,
      });
    });
    modules['small_moss_newts'] = g;
  }

  // 5D. small_ash_beetles (7 beetles patrolling crater & ridges)
  {
    const g = new THREE.Group();
    const shellGeo = trackGeo(new THREE.SphereGeometry(0.056, 7, 5));
    const headGeo = trackGeo(new THREE.SphereGeometry(0.03, 6, 4));
    [
      { cx: -0.95, cz: -0.85, r: 0.24 },
      { cx: 0.35, cz: -0.4, r: 0.28 },
      { cx: -0.4, cz: 1.15, r: 0.22 },
      { cx: 2.85, cz: -1.65, r: 0.28 },
      { cx: -2.45, cz: -0.65, r: 0.24 },
      { cx: -3.15, cz: 1.15, r: 0.25 },
      { cx: 1.55, cz: -2.35, r: 0.26 },
    ].forEach((sp, i) => {
      const bg = new THREE.Group();
      const shell = new THREE.Mesh(shellGeo, i % 3 === 1 ? mats.cinderGlow : mats.ashDark);
      shell.scale.set(0.85, 0.55, 1.25);
      bg.add(shell);
      const head = new THREE.Mesh(headGeo, mats.lanternTrim);
      head.position.set(0, -0.005, 0.07);
      bg.add(head);
      g.add(bg);
      smallCreatures.push({
        moduleKey: 'small_ash_beetles',
        kind: 'beetle',
        group: bg,
        centerX: sp.cx,
        centerZ: sp.cz,
        orbitRadius: sp.r,
        speed: 1.05 + i * 0.14,
        phase: i * 1.5,
        baseY: groundHeightAt(sp.cx, sp.cz) + 0.038,
      });
    });
    modules['small_ash_beetles'] = g;
  }

  // 5E. small_steppe_skinks (7 collared skinks across mesas & warm rocks)
  {
    const g = new THREE.Group();
    const lBodyGeo = trackGeo(new THREE.CylinderGeometry(0.028, 0.034, 0.14, 6));
    lBodyGeo.rotateX(Math.PI / 2);
    const lTailGeo = trackGeo(new THREE.ConeGeometry(0.022, 0.12, 5));
    lTailGeo.rotateX(-Math.PI / 2);

    [
      { cx: -1.1, cz: -0.95, r: 0.25, yOff: 0.34 },
      { cx: -1.5, cz: -1.25, r: 0.18, yOff: 0.34 },
      { cx: 0.35, cz: -0.45, r: 0.26, yOff: 0.04 },
      { cx: 3.15, cz: -1.15, r: 0.28, yOff: 0.04 },
      { cx: 3.65, cz: 0.25, r: 0.24, yOff: 0.04 },
      { cx: -2.85, cz: 2.15, r: 0.24, yOff: 0.04 },
      { cx: 0.25, cz: 2.15, r: 0.25, yOff: 0.04 },
    ].forEach((sp, i) => {
      const lg = new THREE.Group();
      lg.add(new THREE.Mesh(lBodyGeo, mats.sandstoneOchre));
      const tail = new THREE.Mesh(lTailGeo, i % 2 === 0 ? mats.leafSage : mats.steppeGold);
      tail.position.set(0, 0, -0.1);
      lg.add(tail);
      g.add(lg);
      smallCreatures.push({
        moduleKey: 'small_steppe_skinks',
        kind: 'lizard',
        group: lg,
        limbA: tail,
        centerX: sp.cx,
        centerZ: sp.cz,
        orbitRadius: sp.r,
        speed: 0.95 + i * 0.15,
        phase: i * 1.35,
        baseY: groundHeightAt(sp.cx, sp.cz) + sp.yOff,
      });
    });
    modules['small_steppe_skinks'] = g;
  }

  // ============================================================================
  // SLOT 6: POLLINATOR (5 distinct modules, expanded winged bug density)
  // ============================================================================
  const buildWingedGroup = (
    moduleKey: string,
    count: number,
    wingColors: THREE.MeshStandardMaterial[],
    config: {
      bodyScaleZ: number;
      wingW: number;
      wingD: number;
      flapSpeed: number;
      speedBase: number;
      nocturnal: boolean;
    },
  ) => {
    const g = new THREE.Group();
    const bodyGeo = trackGeo(new THREE.CylinderGeometry(0.012, 0.012, 0.085, 5));
    bodyGeo.rotateX(Math.PI / 2);
    const wingGeo = trackGeo(new THREE.BoxGeometry(config.wingW, 0.008, config.wingD));
    wingGeo.translate(config.wingW * 0.5, 0, 0);
    const glowGeo = trackGeo(new THREE.SphereGeometry(0.028, 6, 5));

    const zones = [
      { cx: 1.2, cz: 0.6 },
      { cx: -0.9, cz: 0.2 },
      { cx: 0.2, cz: -1.1 },
      { cx: 2.6, cz: -0.9 },
      { cx: -2.6, cz: 2.1 },
      { cx: -0.4, cz: 2.5 },
      { cx: 0.3, cz: -3.2 },
      { cx: -3.2, cz: -0.4 },
      { cx: 2.9, cz: 2.1 },
      { cx: -2.2, cz: -2.1 },
      { cx: 3.6, cz: -0.2 },
      { cx: -1.5, cz: 3.3 },
    ];

    for (let idx = 0; idx < count; idx++) {
      const bz = zones[idx % zones.length];
      const actor = new THREE.Group();
      const body = new THREE.Mesh(bodyGeo, mats.deerDark);
      body.scale.z = config.bodyScaleZ;
      actor.add(body);

      const wMat = wingColors[idx % wingColors.length];
      const wingL = new THREE.Mesh(wingGeo, wMat);
      wingL.position.x = 0.006;
      actor.add(wingL);

      const wingR = new THREE.Mesh(wingGeo, wMat);
      wingR.scale.x = -1;
      wingR.position.x = -0.006;
      actor.add(wingR);

      let glowMesh: THREE.Mesh | undefined;
      if (config.nocturnal) {
        glowMesh = new THREE.Mesh(glowGeo, mats.fireflyGlow);
        glowMesh.position.set(0, -0.01, -0.04);
        actor.add(glowMesh);
      }

      g.add(actor);
      wingedPollinators.push({
        moduleKey,
        group: actor,
        wingL,
        wingR,
        glowMesh,
        centerX: bz.cx,
        centerZ: bz.cz,
        baseY: groundHeightAt(bz.cx, bz.cz) + 0.48 + (idx % 5) * 0.1,
        radiusX: 0.52 + rng() * 0.4,
        radiusZ: 0.45 + rng() * 0.38,
        speed: config.speedBase + rng() * 0.55,
        phase: idx * 1.15,
        flapSpeed: config.flapSpeed,
        nocturnal: config.nocturnal,
      });
    }
    modules[moduleKey] = g;
  };

  buildWingedGroup('poll_butterflies', 14, mats.butterflyColors, {
    bodyScaleZ: 1.0,
    wingW: 0.075,
    wingD: 0.055,
    flapSpeed: 15,
    speedBase: 1.3,
    nocturnal: false,
  });

  buildWingedGroup('poll_dragonflies', 13, mats.dragonflyColors, {
    bodyScaleZ: 1.9,
    wingW: 0.095,
    wingD: 0.022,
    flapSpeed: 22,
    speedBase: 1.75,
    nocturnal: false,
  });

  buildWingedGroup('poll_glow_moths', 14, [mats.tentCream, mats.heatherBloom], {
    bodyScaleZ: 1.05,
    wingW: 0.068,
    wingD: 0.052,
    flapSpeed: 13,
    speedBase: 1.0,
    nocturnal: true,
  });

  buildWingedGroup('poll_mason_bees', 13, [mats.flowerCenter, mats.tentCream], {
    bodyScaleZ: 0.85,
    wingW: 0.05,
    wingD: 0.032,
    flapSpeed: 26,
    speedBase: 1.45,
    nocturnal: false,
  });

  buildWingedGroup('poll_wind_midges', 14, [mats.sporeGlow, mats.tentCream], {
    bodyScaleZ: 0.75,
    wingW: 0.044,
    wingD: 0.028,
    flapSpeed: 28,
    speedBase: 1.85,
    nocturnal: true,
  });

  return { modules, waterFeatures, wingedPollinators, smallCreatures };
}
