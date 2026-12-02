import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { AtollMaterialLibrary } from '../materials';
import {
  createRng,
  distanceToPond,
  getFootprintGroundBounds,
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
  yOffset: number;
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

  // Winding Windmill Creek corridor (-1.82, -1.25) -> (1.45, 0.80)
  const creekDirX = 1.45 - -1.82;
  const creekDirZ = 0.8 - -1.25;
  const creekLen2 = creekDirX * creekDirX + creekDirZ * creekDirZ;

  // Comprehensive exclusion zones matching all monuments, biome formations, pods, farm plots, and paths
  const exclusionDisks: ReadonlyArray<readonly [number, number, number]> = [
    [-2.75, -2.05, 1.45], // Slot 10 Monument Sanctuary + Temple Aura / Obs Stones
    [-4.65, -0.75, 1.45], // Volcano Cone / Main Sandstone Mesa / Main Toadstool
    [-3.85, -3.55, 0.88], // Secondary Fumarole
    [3.85, -2.55, 0.68], // Eastern Hoodoo
    [4.85, 1.25, 0.58], // SE Hoodoo
    [-4.05, 3.35, 0.65], // SW Hoodoo
    [-0.75, -2.85, 0.96], // Cottage A
    [1.85, -2.35, 0.96], // Cottage B
    [-0.35, 1.85, 0.82], // Campfire A & Benches
    [0.62, -1.35, 0.68], // Campfire B
    [-3.75, 1.55, 0.78], // Hunting Tent A
    [-4.75, 1.15, 0.78], // Hunting Tent B
    [-3.08, 0.98, 0.5], // Hunting Rack
    [3.25, -1.65, 0.92], // Smithy & Anvil
    [4.55, -0.1, 1.12], // Stable & Paddock
    [-1.45, 1.55, 0.62], // Draw-Well
    [-1.78, 0.68, 0.72], // Market Stall
    [-0.95, 3.05, 0.78], // Stilt Hut
    [-2.75, 0.42, 0.65], // Herb Bed 1
    [-2.35, -0.38, 0.65], // Herb Bed 2
    [-2.85, 2.75, 1.02], // Farmland Plot 1
    [0.35, 3.85, 1.02], // Farmland Plot 2
    [0.85, 2.55, 0.78], // Starting Relic Sanctuary
    [0.42, -2.96, 0.72], // Bell Tower
    [-2.15, 3.78, 0.78], // Moss Library
    [2.18, 3.08, 0.78], // Tide Gate / Moon Tidal Pool
  ];

  const isClearMeadow = (x: number, z: number, minPondDist = POND_RADIUS + 0.38): boolean => {
    const r = Math.hypot(x, z);
    const rim = islandRadiusAt(Math.atan2(z, x));
    if (r > rim - 0.64) return false;
    if (distanceToPond(x, z) < minPondDist) return false;

    // Keep clear of SE stream corridor from pond to waterfall cliff
    if (x > POND_CENTER_X && z > POND_CENTER_Z) {
      const proj = ((x - POND_CENTER_X) * streamDirX + (z - POND_CENTER_Z) * streamDirZ) / streamLen2;
      if (proj > 0.12 && proj < 1.05) {
        const px = POND_CENTER_X + streamDirX * proj;
        const pz = POND_CENTER_Z + streamDirZ * proj;
        if (Math.hypot(x - px, z - pz) < 0.72) return false;
      }
    }

    // Keep clear of Windmill Creek & Footbridge corridor
    const cProj = ((x + 1.82) * creekDirX + (z + 1.25) * creekDirZ) / creekLen2;
    if (cProj >= -0.08 && cProj <= 1.02) {
      const cx = -1.82 + creekDirX * cProj;
      const cz = -1.25 + creekDirZ * cProj;
      if (Math.hypot(x - cx, z - cz) < 0.56) return false;
    }

    for (let i = 0; i < exclusionDisks.length; i++) {
      const [bx, bz, br] = exclusionDisks[i];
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
      { x: -1.85, z: -3.55, s: 1.15 },
      { x: 2.85, z: -2.95, s: 0.98 },
      { x: -4.15, z: 2.05, s: 1.12 },
      { x: 1.25, z: 3.15, s: 0.92 },
      { x: -0.25, z: -4.25, s: 1.24 },
      { x: -5.15, z: -2.55, s: 1.32 },
      { x: 4.85, z: -2.35, s: 1.18 },
      { x: 4.25, z: 3.95, s: 1.08 },
      { x: -3.85, z: 4.15, s: 1.22 },
      { x: 1.45, z: -5.15, s: 1.16 },
      { x: 5.55, z: 0.65, s: 1.1 },
      { x: -5.45, z: 0.95, s: 1.05 },
    ];
    placements.forEach((p, i) => {
      const m = new THREE.Mesh(i % 2 === 0 ? cragGeo : rockGeo, mats.rockSecondary);
      const bounds = getFootprintGroundBounds(p.x, p.z, 0.2 * p.s, 0.2 * p.s);
      m.position.set(p.x, bounds.minY + (i % 2 === 0 ? 0.12 : 0.045), p.z);
      m.scale.set(p.s, p.s * 0.82, p.s);
      m.rotation.y = rng() * Math.PI * 2;
      m.castShadow = true;
      m.receiveShadow = true;
      raw.add(m);
    });
    modules['foundation_basalt'] = mergeGroupByMaterial(raw, trackGeo);
  }

  // ============================================================================
  // SLOT 1B: foundation_limestone
  // ============================================================================
  {
    const raw = new THREE.Group();
    const slabGeo = new THREE.CylinderGeometry(0.32, 0.38, 0.14, 7);
    const pebbleGeo = new THREE.DodecahedronGeometry(0.15, 0);
    const placements = [
      { x: -1.9, z: -3.5, s: 1.18 },
      { x: 2.9, z: -2.88, s: 1.04 },
      { x: -4.1, z: 2.08, s: 1.1 },
      { x: 1.35, z: 3.18, s: 0.96 },
      { x: -0.25, z: -4.2, s: 1.2 },
      { x: -5.1, z: -2.5, s: 1.28 },
      { x: 4.8, z: -2.3, s: 1.16 },
      { x: 4.2, z: 3.9, s: 1.08 },
      { x: -3.8, z: 4.1, s: 1.22 },
      { x: 1.48, z: -5.08, s: 1.12 },
      { x: 5.5, z: 0.65, s: 1.06 },
      { x: -5.4, z: 0.95, s: 1.02 },
    ];
    placements.forEach((p, i) => {
      const m = new THREE.Mesh(i % 2 === 0 ? slabGeo : pebbleGeo, i % 2 === 0 ? mats.rockPebble : mats.sandLight);
      const bounds = getFootprintGroundBounds(p.x, p.z, 0.24 * p.s, 0.24 * p.s);
      m.position.set(p.x, bounds.minY + (i % 2 === 0 ? 0.065 : 0.055), p.z);
      m.scale.set(p.s, p.s * 0.68, p.s * 0.92);
      m.rotation.y = rng() * Math.PI * 2;
      m.castShadow = true;
      m.receiveShadow = true;
      raw.add(m);
    });
    modules['foundation_limestone'] = mergeGroupByMaterial(raw, trackGeo);
  }

  // ============================================================================
  // SLOT 1C: foundation_sandstone
  // ============================================================================
  {
    const raw = new THREE.Group();
    const blockGeo = new THREE.CylinderGeometry(0.28, 0.34, 0.22, 5);
    const capGeo = new THREE.BoxGeometry(0.38, 0.12, 0.32);
    const placements = [
      { x: -1.85, z: -3.55, s: 1.15 },
      { x: 2.85, z: -2.95, s: 0.98 },
      { x: -4.15, z: 2.05, s: 1.12 },
      { x: 1.25, z: 3.15, s: 0.92 },
      { x: -0.25, z: -4.25, s: 1.24 },
      { x: -5.15, z: -2.55, s: 1.32 },
      { x: 4.85, z: -2.35, s: 1.18 },
      { x: 4.25, z: 3.95, s: 1.08 },
      { x: -3.85, z: 4.15, s: 1.22 },
      { x: 1.45, z: -5.15, s: 1.16 },
      { x: 5.55, z: 0.65, s: 1.1 },
      { x: -5.45, z: 0.95, s: 1.05 },
    ];
    placements.forEach((p, i) => {
      const m = new THREE.Mesh(i % 2 === 0 ? blockGeo : capGeo, i % 2 === 0 ? mats.sandstoneOchre : mats.rockSecondary);
      const bounds = getFootprintGroundBounds(p.x, p.z, 0.24 * p.s, 0.24 * p.s);
      m.position.set(p.x, bounds.minY + (i % 2 === 0 ? 0.085 : 0.05), p.z);
      m.scale.set(p.s, p.s * 0.85, p.s);
      m.rotation.y = rng() * Math.PI * 2;
      m.castShadow = true;
      m.receiveShadow = true;
      raw.add(m);
    });
    modules['foundation_sandstone'] = mergeGroupByMaterial(raw, trackGeo);
  }

  // ============================================================================
  // SLOT 2: soil_loam
  // ============================================================================
  {
    const raw = new THREE.Group();
    const bladeGeo = new THREE.ConeGeometry(0.055, 0.26, 5);
    bladeGeo.translate(0, 0.11, 0);
    const stemGeo = new THREE.CylinderGeometry(0.016, 0.022, 0.16, 5);
    stemGeo.translate(0, 0.06, 0);
    const leafGeo = new THREE.SphereGeometry(0.055, 6, 4);

    let grassAdded = 0;
    let attempts = 0;
    while (grassAdded < 64 && attempts < 620) {
      attempts++;
      const angle = rng() * Math.PI * 2;
      const rad = Math.sqrt(rng()) * (islandRadiusAt(angle) - 0.68);
      const x = Math.cos(angle) * rad;
      const z = Math.sin(angle) * rad;
      if (!isClearMeadow(x, z)) continue;

      const tuft = new THREE.Group();
      tuft.position.set(x, groundHeightAt(x, z) - 0.018, z);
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
    while (sproutsAdded < 36 && attempts < 480) {
      attempts++;
      const angle = rng() * Math.PI * 2;
      const rad = Math.sqrt(rng()) * (islandRadiusAt(angle) - 0.72);
      const x = Math.cos(angle) * rad;
      const z = Math.sin(angle) * rad;
      if (!isClearMeadow(x, z)) continue;

      const spGroup = new THREE.Group();
      spGroup.position.set(x, groundHeightAt(x, z) - 0.018, z);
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
  // SLOT 2B: soil_peat
  // ============================================================================
  {
    const raw = new THREE.Group();
    const sedgeGeo = new THREE.ConeGeometry(0.045, 0.32, 5);
    sedgeGeo.translate(0, 0.13, 0);
    const cushionGeo = new THREE.SphereGeometry(0.14, 6, 4);

    let cushions = 0;
    let attempts = 0;
    while (cushions < 46 && attempts < 560) {
      attempts++;
      const angle = rng() * Math.PI * 2;
      const rad = Math.sqrt(rng()) * (islandRadiusAt(angle) - 0.68);
      const x = Math.cos(angle) * rad;
      const z = Math.sin(angle) * rad;
      if (!isClearMeadow(x, z)) continue;

      const mound = new THREE.Mesh(cushionGeo, cushions % 2 === 0 ? mats.leafMint : mats.mossIvy);
      mound.position.set(x, groundHeightAt(x, z) - 0.025, z);
      mound.scale.set(1.1 + rng() * 0.5, 0.32 + rng() * 0.16, 1.0 + rng() * 0.45);
      mound.rotation.y = rng() * Math.PI * 2;
      raw.add(mound);
      cushions++;
    }

    let sedges = 0;
    attempts = 0;
    while (sedges < 52 && attempts < 560) {
      attempts++;
      const angle = rng() * Math.PI * 2;
      const rad = Math.sqrt(rng()) * (islandRadiusAt(angle) - 0.68);
      const x = Math.cos(angle) * rad;
      const z = Math.sin(angle) * rad;
      if (!isClearMeadow(x, z)) continue;

      const tuft = new THREE.Group();
      tuft.position.set(x, groundHeightAt(x, z) - 0.018, z);
      const count = 3 + (sedges % 2);
      for (let b = 0; b < count; b++) {
        const blade = new THREE.Mesh(sedgeGeo, b % 2 === 0 ? mats.sprout : mats.grass);
        blade.rotation.y = (b / count) * Math.PI * 2 + rng() * 0.35;
        blade.rotation.z = 0.09 + rng() * 0.18;
        blade.scale.setScalar(0.85 + rng() * 0.5);
        tuft.add(blade);
      }
      raw.add(tuft);
      sedges++;
    }

    modules['soil_peat'] = mergeGroupByMaterial(raw, trackGeo, {
      castShadow: false,
      receiveShadow: true,
    });
  }

  // ============================================================================
  // SLOT 2C: soil_mineral_ash
  // ============================================================================
  {
    const raw = new THREE.Group();
    const spikeGeo = new THREE.ConeGeometry(0.048, 0.24, 4);
    spikeGeo.translate(0, 0.1, 0);
    const gritGeo = new THREE.DodecahedronGeometry(0.085, 0);

    let clumps = 0;
    let attempts = 0;
    while (clumps < 48 && attempts < 560) {
      attempts++;
      const angle = rng() * Math.PI * 2;
      const rad = Math.sqrt(rng()) * (islandRadiusAt(angle) - 0.68);
      const x = Math.cos(angle) * rad;
      const z = Math.sin(angle) * rad;
      if (!isClearMeadow(x, z)) continue;

      const stone = new THREE.Mesh(gritGeo, clumps % 2 === 0 ? mats.rockPebble : mats.steppeGold);
      stone.position.set(x, groundHeightAt(x, z) - 0.015, z);
      stone.scale.set(1.15, 0.38, 0.95);
      stone.rotation.y = rng() * Math.PI * 2;
      raw.add(stone);
      clumps++;
    }

    let shoots = 0;
    attempts = 0;
    while (shoots < 54 && attempts < 560) {
      attempts++;
      const angle = rng() * Math.PI * 2;
      const rad = Math.sqrt(rng()) * (islandRadiusAt(angle) - 0.68);
      const x = Math.cos(angle) * rad;
      const z = Math.sin(angle) * rad;
      if (!isClearMeadow(x, z)) continue;

      const tuft = new THREE.Group();
      tuft.position.set(x, groundHeightAt(x, z) - 0.016, z);
      for (let b = 0; b < 3; b++) {
        const sp = new THREE.Mesh(spikeGeo, b === 0 ? mats.steppeGold : mats.sprout);
        sp.rotation.y = (b / 3) * Math.PI * 2 + rng() * 0.4;
        sp.rotation.z = 0.14 + rng() * 0.22;
        sp.scale.setScalar(0.78 + rng() * 0.45);
        tuft.add(sp);
      }
      raw.add(tuft);
      shoots++;
    }

    modules['soil_mineral_ash'] = mergeGroupByMaterial(raw, trackGeo, {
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
    for (let i = 0; i < 18; i++) {
      const a = (i / 18) * Math.PI * 2;
      if (Math.abs(a - 0.72) < 0.25) continue;
      const rx = POND_CENTER_X + Math.cos(a) * (POND_RADIUS + 0.06);
      const rz = POND_CENTER_Z + Math.sin(a) * (POND_RADIUS + 0.06);
      const stone = new THREE.Mesh(stoneGeo, i % 2 === 0 ? mats.rockPebble : mats.rockSecondary);
      stone.position.set(rx, groundHeightAt(rx, rz) + 0.014, rz);
      stone.scale.set(1.1 + rng() * 0.45, 0.48 + rng() * 0.2, 0.9 + rng() * 0.35);
      stone.rotation.y = a + rng() * 0.5;
      stone.receiveShadow = true;
      staticRim.add(stone);
    }

    const basin = new THREE.Mesh(
      new THREE.CylinderGeometry(POND_RADIUS, POND_RADIUS * 0.88, 0.08, 24),
      mats.rockSecondary,
    );
    basin.position.set(POND_CENTER_X, pondY - 0.02, POND_CENTER_Z);
    basin.receiveShadow = true;
    staticRim.add(basin);

    // Mossy stepping boulders flanking the extended SE stream toward the cliff notch
    const streamSegCount = 6;
    for (let s = 1; s < streamSegCount; s++) {
      const frac = 0.22 + (s / streamSegCount) * 0.74;
      const bx = THREE.MathUtils.lerp(POND_CENTER_X, WATERFALL_EDGE_X, frac);
      const bz = THREE.MathUtils.lerp(POND_CENTER_Z, WATERFALL_EDGE_Z, frac);
      const side = s % 2 === 0 ? 1 : -1;
      const perpX = -Math.sin(WATERFALL_CLIFF_ANGLE) * 0.3 * side;
      const perpZ = Math.cos(WATERFALL_CLIFF_ANGLE) * 0.3 * side;
      const rx = bx + perpX;
      const rz = bz + perpZ;
      const st = new THREE.Mesh(stoneGeo, s % 2 === 0 ? mats.rockPebble : mats.rockSecondary);
      st.position.set(rx, groundHeightAt(rx, rz) + 0.015, rz);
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
      { x: POND_CENTER_X - 0.42, z: POND_CENTER_Z + 0.26 },
      { x: POND_CENTER_X + 0.34, z: POND_CENTER_Z - 0.42 },
      { x: POND_CENTER_X - 0.2, z: POND_CENTER_Z - 0.46 },
    ].forEach((lp) => {
      const pad = new THREE.Mesh(lilyGeo, mats.leafMint);
      pad.position.set(lp.x, pondY + 0.088, lp.z);
      g.add(pad);
      lilypads.push({ mesh: pad, baseX: lp.x, baseZ: lp.z, baseY: pondY + 0.088 });
    });

    const streamSegGeo = trackGeo(new THREE.BoxGeometry(0.38, 0.075, 0.94));
    const streamSegs: THREE.Mesh[] = [];
    const streamRotY = Math.atan2(WATERFALL_EDGE_X - POND_CENTER_X, WATERFALL_EDGE_Z - POND_CENTER_Z);
    for (let s = 0; s < streamSegCount; s++) {
      const frac0 = 0.2 + (s / streamSegCount) * 0.78;
      const frac1 = 0.2 + ((s + 1) / streamSegCount) * 0.78;
      const x0 = THREE.MathUtils.lerp(POND_CENTER_X, WATERFALL_EDGE_X, frac0);
      const z0 = THREE.MathUtils.lerp(POND_CENTER_Z, WATERFALL_EDGE_Z, frac0);
      const x1 = THREE.MathUtils.lerp(POND_CENTER_X, WATERFALL_EDGE_X, frac1);
      const z1 = THREE.MathUtils.lerp(POND_CENTER_Z, WATERFALL_EDGE_Z, frac1);
      const y0 = groundHeightAt(x0, z0);
      const y1 = groundHeightAt(x1, z1);
      const mx = (x0 + x1) * 0.5;
      const mz = (z0 + z1) * 0.5;
      const horizLen = Math.hypot(x1 - x0, z1 - z0);
      const seg = new THREE.Mesh(streamSegGeo, mats.water);
      seg.position.set(mx, (y0 + y1) * 0.5 + 0.018, mz);
      seg.rotation.order = 'YXZ';
      seg.rotation.y = streamRotY;
      seg.rotation.x = -Math.atan2(y1 - y0, Math.max(0.01, horizLen));
      g.add(seg);
      streamSegs.push(seg);
    }

    const lipY = groundHeightAt(WATERFALL_EDGE_X, WATERFALL_EDGE_Z);
    const waterfallMesh = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(0.38, 2.86, 0.12)),
      mats.water,
    );
    waterfallMesh.position.set(WATERFALL_EDGE_X * 1.01, lipY - 1.38, WATERFALL_EDGE_Z * 1.01);
    waterfallMesh.rotation.y = streamRotY;
    g.add(waterfallMesh);

    const splashFoam = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(0.42, 0.48, 0.08, 12)),
      mats.waterFoam,
    );
    splashFoam.position.set(WATERFALL_EDGE_X * 0.98, lipY - 2.38, WATERFALL_EDGE_Z * 0.98);
    g.add(splashFoam);

    const mistGeo = trackGeo(new THREE.SphereGeometry(0.085, 6, 5));
    const mistDroplets: WaterFeatureAnim['mistDroplets'] = [];
    for (let i = 0; i < 8; i++) {
      const mist = new THREE.Mesh(mistGeo, mats.waterFoam);
      g.add(mist);
      mistDroplets.push({
        mesh: mist,
        phase: (i / 8) * Math.PI * 2,
        offsetX: (rng() - 0.5) * 0.3,
        offsetZ: (rng() - 0.5) * 0.3,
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
      new THREE.CylinderGeometry(POND_RADIUS + 0.72, POND_RADIUS + 0.82, 0.11, 24),
      mats.sandLight,
    );
    sandApron.position.set(POND_CENTER_X, pondY - 0.025, POND_CENTER_Z);
    sandApron.receiveShadow = true;
    staticGroup.add(sandApron);

    const barGeo = new THREE.CylinderGeometry(0.88, 0.98, 0.12, 14);
    [
      { x: 3.15, z: 2.35, sx: 1.35, sz: 0.85 },
      { x: 0.32, z: 2.45, sx: 1.05, sz: 0.72 },
      { x: 3.75, z: -0.35, sx: 0.95, sz: 0.68 },
    ].forEach((b) => {
      const bounds = getFootprintGroundBounds(b.x, b.z, 0.85 * b.sx, 0.85 * b.sz);
      const bar = new THREE.Mesh(barGeo, mats.sandLight);
      bar.position.set(b.x, (bounds.minY + bounds.centerY) * 0.5 - 0.02, b.z);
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

    const driftGeo = new THREE.CylinderGeometry(0.065, 0.085, 0.92, 6);
    const driftBounds = getFootprintGroundBounds(0.45, 1.85, 0.4, 0.12, 0.55);
    const drift = new THREE.Mesh(driftGeo, mats.palmTrunk);
    drift.position.set(0.45, driftBounds.minY + 0.045, 1.85);
    drift.rotation.z = Math.PI / 2 - 0.05;
    drift.rotation.y = 0.55;
    drift.castShadow = true;
    staticGroup.add(drift);

    const boulderGeo = new THREE.SphereGeometry(0.2, 6, 5);
    [
      { x: 2.85, z: 0.35, s: 1.1 },
      { x: 0.72, z: -0.2, s: 0.85 },
      { x: 2.55, z: 1.85, s: 0.95 },
      { x: 3.95, z: 2.85, s: 1.15 },
    ].forEach((rb) => {
      const st = new THREE.Mesh(boulderGeo, mats.rockPebble);
      st.position.set(rb.x, groundHeightAt(rb.x, rb.z) + 0.015, rb.z);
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

    // Volcanic cinder cone on western highland (clear of NW Monument Sanctuary)
    const coneX = -4.65;
    const coneZ = -0.75;
    const coneBounds = getFootprintGroundBounds(coneX, coneZ, 0.92, 0.92);
    const coneTopY = coneBounds.maxY + 0.86;
    const coneHeight = coneTopY - (coneBounds.minY - 0.14);
    const volcano = new THREE.Mesh(
      new THREE.ConeGeometry(1.16, coneHeight, 9, 1, true),
      mats.ashDark,
    );
    volcano.position.set(coneX, coneBounds.minY - 0.14 + coneHeight * 0.5, coneZ);
    volcano.castShadow = true;
    volcano.receiveShadow = true;
    staticGroup.add(volcano);

    // Secondary outer ridge fumarole vent
    const ventX = -3.85;
    const ventZ = -3.55;
    const ventBounds = getFootprintGroundBounds(ventX, ventZ, 0.5, 0.5);
    const ventHeight = 0.64 + (ventBounds.maxY - ventBounds.minY);
    const ventCone = new THREE.Mesh(new THREE.ConeGeometry(0.66, ventHeight, 7, 1, true), mats.ashDark);
    ventCone.position.set(ventX, ventBounds.minY - 0.1 + ventHeight * 0.5, ventZ);
    ventCone.castShadow = true;
    staticGroup.add(ventCone);

    // Basalt spires across clear outer ashland ridges
    const spireGeo = new THREE.ConeGeometry(0.26, 0.68, 6);
    [
      { x: -2.25, z: -4.15, s: 1.0 },
      { x: 0.65, z: -3.85, s: 0.92 },
      { x: 3.55, z: -2.75, s: 1.08 },
      { x: -4.95, z: 2.15, s: 0.96 },
      { x: 4.85, z: 1.15, s: 0.94 },
    ].forEach((sp) => {
      const m = new THREE.Mesh(spireGeo, mats.slateStone);
      m.position.set(sp.x, groundHeightAt(sp.x, sp.z) + 0.2 * sp.s, sp.z);
      m.scale.setScalar(sp.s);
      m.castShadow = true;
      staticGroup.add(m);
    });

    // Dark mineral rim & steaming teal-green thermal spring
    const rimGeo = new THREE.SphereGeometry(0.18, 6, 5);
    for (let i = 0; i < 14; i++) {
      const a = (i / 14) * Math.PI * 2;
      const rx = POND_CENTER_X + Math.cos(a) * (POND_RADIUS * 0.92);
      const rz = POND_CENTER_Z + Math.sin(a) * (POND_RADIUS * 0.92);
      const stone = new THREE.Mesh(rimGeo, mats.ashDark);
      stone.position.set(rx, groundHeightAt(rx, rz) + 0.018, rz);
      stone.scale.set(1.1, 0.55, 0.9);
      staticGroup.add(stone);
    }
    g.add(mergeGroupByMaterial(staticGroup, trackGeo));

    // Separate animated glowing caldera cores
    const caldera = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(0.36, 0.24, 0.08, 8)),
      mats.cinderGlow,
    );
    caldera.position.set(coneX, coneTopY - 0.14, coneZ);
    g.add(caldera);

    const ventGlow = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(0.2, 0.14, 0.06, 7)),
      mats.cinderGlow,
    );
    ventGlow.position.set(ventX, ventBounds.maxY + 0.4, ventZ);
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
        originY: useMain ? coneTopY - 0.06 : ventBounds.maxY + 0.45,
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

    const mx = -4.65;
    const mz = -0.72;
    const mesaBounds = getFootprintGroundBounds(mx, mz, 1.15, 1.15);
    const mesa1TopY = mesaBounds.maxY + 0.22;
    const mesa1H = mesa1TopY - (mesaBounds.minY - 0.12);
    const mesa1 = new THREE.Mesh(
      new THREE.CylinderGeometry(1.24, 1.44, mesa1H, 8),
      mats.sandstoneOchre,
    );
    mesa1.position.set(mx, mesaBounds.minY - 0.12 + mesa1H * 0.5, mz);
    mesa1.castShadow = true;
    mesa1.receiveShadow = true;
    staticGroup.add(mesa1);

    const mesa2 = new THREE.Mesh(
      new THREE.CylinderGeometry(0.76, 0.88, 0.28, 7),
      mats.sandstoneOchre,
    );
    mesa2.position.set(mx - 0.14, mesa1TopY + 0.12, mz - 0.12);
    mesa2.castShadow = true;
    mesa2.receiveShadow = true;
    staticGroup.add(mesa2);

    const sandstoneCap = new THREE.Mesh(
      new THREE.CylinderGeometry(0.74, 0.76, 0.05, 7),
      mats.sandLight,
    );
    sandstoneCap.position.set(mx - 0.14, mesa1TopY + 0.27, mz - 0.12);
    staticGroup.add(sandstoneCap);

    // Wind-carved hoodoo rock formations in clear outer meadow
    const hoodooGeo = new THREE.CylinderGeometry(0.28, 0.38, 0.68, 7);
    const hoodooCapGeo = new THREE.CylinderGeometry(0.42, 0.3, 0.14, 7);
    [
      { x: 3.85, z: -2.55, s: 1.05 },
      { x: 4.85, z: 1.25, s: 0.88 },
      { x: -4.05, z: 3.35, s: 0.94 },
    ].forEach((hp) => {
      const hg = new THREE.Group();
      const hb = getFootprintGroundBounds(hp.x, hp.z, 0.32 * hp.s, 0.32 * hp.s);
      hg.position.set(hp.x, hb.minY - 0.06, hp.z);
      hg.scale.setScalar(hp.s);
      const col = new THREE.Mesh(hoodooGeo, mats.sandstoneOchre);
      col.position.y = 0.32;
      col.castShadow = true;
      hg.add(col);
      const top = new THREE.Mesh(hoodooCapGeo, mats.sandLight);
      top.position.y = 0.69;
      top.castShadow = true;
      hg.add(top);
      staticGroup.add(hg);
    });

    // Sunken desert oasis pool rim
    const oasisRim = new THREE.Mesh(
      new THREE.CylinderGeometry(POND_RADIUS * 0.95, POND_RADIUS * 1.06, 0.08, 18),
      mats.sandstoneOchre,
    );
    oasisRim.position.set(POND_CENTER_X, pondY - 0.018, POND_CENTER_Z);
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
      const b = getFootprintGroundBounds(x, z, capR * 0.3, capR * 0.3);
      mg.position.set(x, b.minY - 0.05, z);
      const stem = new THREE.Mesh(
        new THREE.CylinderGeometry(capR * 0.22, capR * 0.3, h + 0.06, 7),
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

    staticGroup.add(buildGiantMushroom(-4.65, -0.75, 0.94, 0.48, mats.fungalCapLavender));
    staticGroup.add(buildGiantMushroom(-4.95, -0.15, 0.62, 0.34, mats.fungalCapCoral));
    staticGroup.add(buildGiantMushroom(2.95, -2.65, 0.76, 0.38, mats.fungalCapLavender));
    staticGroup.add(buildGiantMushroom(-1.25, 3.85, 0.6, 0.31, mats.fungalCapCoral));
    staticGroup.add(buildGiantMushroom(-4.25, 2.45, 0.84, 0.42, mats.fungalCapLavender));
    staticGroup.add(buildGiantMushroom(4.25, -1.65, 0.74, 0.38, mats.fungalCapCoral));
    staticGroup.add(buildGiantMushroom(-0.45, -4.35, 0.8, 0.4, mats.fungalCapLavender));

    const mossRimGeo = new THREE.SphereGeometry(0.18, 6, 5);
    for (let i = 0; i < 14; i++) {
      const a = (i / 14) * Math.PI * 2;
      const rx = POND_CENTER_X + Math.cos(a) * (POND_RADIUS * 0.96);
      const rz = POND_CENTER_Z + Math.sin(a) * (POND_RADIUS * 0.96);
      const moss = new THREE.Mesh(mossRimGeo, mats.leafCypress);
      moss.position.set(rx, groundHeightAt(rx, rz) + 0.015, rz);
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
      { x: -4.65, z: -0.75 },
      { x: 2.95, z: -2.65 },
      { x: -4.25, z: 2.45 },
      { x: POND_CENTER_X - 0.38, z: POND_CENTER_Z + 0.28 },
      { x: POND_CENTER_X + 0.44, z: POND_CENTER_Z - 0.24 },
      { x: -0.45, z: -4.35 },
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
    const fStemGeo = new THREE.CylinderGeometry(0.015, 0.02, 0.18, 5);
    fStemGeo.translate(0, 0.075, 0);
    const petalGeo = new THREE.SphereGeometry(0.042, 6, 4);
    const centerGeo = new THREE.SphereGeometry(0.032, 6, 4);

    let added = 0;
    let attempts = 0;
    while (added < 56 && attempts < 600) {
      attempts++;
      const angle = rng() * Math.PI * 2;
      const rad = Math.sqrt(rng()) * (islandRadiusAt(angle) - 0.66);
      const x = Math.cos(angle) * rad;
      const z = Math.sin(angle) * rad;
      if (!isClearMeadow(x, z, POND_RADIUS + 0.25)) continue;

      const flower = new THREE.Group();
      flower.position.set(x, groundHeightAt(x, z) - 0.018, z);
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
    const stalkGeo = new THREE.CylinderGeometry(0.014, 0.018, 0.44, 5);
    stalkGeo.translate(0, 0.2, 0);
    const headGeo = new THREE.CylinderGeometry(0.03, 0.03, 0.11, 6);
    const bladeGeo = new THREE.ConeGeometry(0.035, 0.34, 4);
    bladeGeo.translate(0, 0.15, 0);

    for (let i = 0; i < 28; i++) {
      let x: number;
      let z: number;
      if (i < 18) {
        const a = (i / 18) * Math.PI * 2 + rng() * 0.25;
        const dist = POND_RADIUS + 0.18 + rng() * 0.7;
        x = POND_CENTER_X + Math.cos(a) * dist;
        z = POND_CENTER_Z + Math.sin(a) * dist;
      } else {
        const frac = 0.32 + ((i - 18) / 10) * 0.62;
        const side = i % 2 === 0 ? 1 : -1;
        x = THREE.MathUtils.lerp(POND_CENTER_X, WATERFALL_EDGE_X, frac) - Math.sin(WATERFALL_CLIFF_ANGLE) * 0.44 * side;
        z = THREE.MathUtils.lerp(POND_CENTER_Z, WATERFALL_EDGE_Z, frac) + Math.cos(WATERFALL_CLIFF_ANGLE) * 0.44 * side;
      }
      if (Math.hypot(x, z) > islandRadiusAt(Math.atan2(z, x)) - 0.48) continue;

      const clump = new THREE.Group();
      clump.position.set(x, groundHeightAt(x, z) - 0.018, z);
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
      if (i % 5 === 0) {
        const pad = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.085, 0.014, 7), mats.leafMint);
        pad.position.set(0.11, 0.024, 0.08);
        clump.add(pad);
        const lotus = new THREE.Mesh(new THREE.SphereGeometry(0.036, 5, 4), mats.flowerColors[0]);
        lotus.position.set(0.11, 0.052, 0.08);
        lotus.scale.set(1.0, 0.8, 1.0);
        clump.add(lotus);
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
    const frondGeo = new THREE.ConeGeometry(0.08, 0.36, 4);
    frondGeo.translate(0, 0.16, 0);
    const mossGeo = new THREE.SphereGeometry(0.16, 7, 5);

    let added = 0;
    let attempts = 0;
    while (added < 42 && attempts < 520) {
      attempts++;
      const angle = rng() * Math.PI * 2;
      const rad = Math.sqrt(rng()) * (islandRadiusAt(angle) - 0.68);
      const x = Math.cos(angle) * rad;
      const z = Math.sin(angle) * rad;
      if (!isClearMeadow(x, z)) continue;

      const fern = new THREE.Group();
      fern.position.set(x, groundHeightAt(x, z) - 0.018, z);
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
      if (added % 2 === 0) {
        const bud = new THREE.Mesh(new THREE.SphereGeometry(0.03, 5, 4), mats.sporeGlow);
        bud.position.set(0, 0.14, 0);
        fern.add(bud);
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
    const spireGeo = new THREE.ConeGeometry(0.04, 0.25, 5);
    spireGeo.translate(0, 0.11, 0);

    let added = 0;
    let attempts = 0;
    while (added < 44 && attempts < 540) {
      attempts++;
      const angle = rng() * Math.PI * 2;
      const rad = Math.sqrt(rng()) * (islandRadiusAt(angle) - 0.68);
      const x = Math.cos(angle) * rad;
      const z = Math.sin(angle) * rad;
      if (!isClearMeadow(x, z)) continue;

      const clump = new THREE.Group();
      clump.position.set(x, groundHeightAt(x, z) - 0.018, z);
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
    const bladeGeo = new THREE.ConeGeometry(0.045, 0.38, 4);
    bladeGeo.translate(0, 0.17, 0);
    const sageGeo = new THREE.SphereGeometry(0.11, 6, 5);

    let added = 0;
    let attempts = 0;
    while (added < 48 && attempts < 560) {
      attempts++;
      const angle = rng() * Math.PI * 2;
      const rad = Math.sqrt(rng()) * (islandRadiusAt(angle) - 0.68);
      const x = Math.cos(angle) * rad;
      const z = Math.sin(angle) * rad;
      if (!isClearMeadow(x, z)) continue;

      const tussock = new THREE.Group();
      tussock.position.set(x, groundHeightAt(x, z) - 0.018, z);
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
    const stemGeo = new THREE.CylinderGeometry(0.025, 0.032, 0.14, 6);
    stemGeo.translate(0, 0.055, 0);
    const capGeo = new THREE.SphereGeometry(0.095, 7, 5, 0, Math.PI * 2, 0, Math.PI * 0.55);
    const puffGeo = new THREE.SphereGeometry(0.065, 6, 5);

    let added = 0;
    let attempts = 0;
    while (added < 44 && attempts < 540) {
      attempts++;
      const angle = rng() * Math.PI * 2;
      const rad = Math.sqrt(rng()) * (islandRadiusAt(angle) - 0.68);
      const x = Math.cos(angle) * rad;
      const z = Math.sin(angle) * rad;
      if (!isClearMeadow(x, z)) continue;

      const cluster = new THREE.Group();
      cluster.position.set(x, groundHeightAt(x, z) - 0.018, z);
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
        orbitRadius: 0.24 + i * 0.12,
        speed: 0.9 - i * 0.08,
        phase: i * 1.15,
        baseY: pondBaseY,
        yOffset: 0.045,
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
        centerX: POND_CENTER_X + (i - 1) * 0.24,
        centerZ: POND_CENTER_Z + (i % 2 === 0 ? 0.18 : -0.2),
        orbitRadius: 0.18 + i * 0.06,
        speed: 2.1 + i * 0.3,
        phase: i * 2.1,
        baseY: pondBaseY + 0.042,
        yOffset: 0.087,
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
      { cx: 2.75, cz: 1.95, r: 0.22, s: 1.0 },
      { cx: 0.52, cz: 2.1, r: 0.2, s: 0.9 },
      { cx: 2.85, cz: 0.38, r: 0.18, s: 1.05 },
      { cx: 3.45, cz: 2.45, r: 0.24, s: 0.95 },
      { cx: 1.35, cz: 2.35, r: 0.2, s: 0.78 },
      { cx: 3.72, cz: -0.22, r: 0.19, s: 0.85 },
      { cx: 0.42, cz: 1.48, r: 0.16, s: 0.72 },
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
        baseY: groundHeightAt(cs.cx, cs.cz) + 0.028 * cs.s,
        yOffset: 0.028 * cs.s,
      });
    });

    const staticStars = new THREE.Group();
    const armGeo = new THREE.ConeGeometry(0.026, 0.09, 4);
    armGeo.rotateX(Math.PI / 2);
    armGeo.translate(0, 0, 0.045);
    [
      { x: 1.95, z: 1.05 },
      { x: 1.28, z: 1.38 },
      { x: 2.12, z: 0.48 },
      { x: 3.15, z: 2.25 },
      { x: 0.62, z: 2.32 },
    ].forEach((sf, i) => {
      const star = new THREE.Group();
      star.position.set(sf.x, groundHeightAt(sf.x, sf.z) + 0.012, sf.z);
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
      { cx: 0.68, cz: 0.25, r: 0.25 },
      { cx: 2.35, cz: 1.55, r: 0.2 },
      { cx: 0.95, cz: 1.75, r: 0.22 },
      { cx: -2.85, cz: 3.55, r: 0.28 },
      { cx: 3.05, cz: 0.2, r: 0.24 },
      { cx: -0.95, cz: 4.15, r: 0.22 },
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
        baseY: groundHeightAt(sp.cx, sp.cz) + 0.026,
        yOffset: 0.026,
      });
    });

    const frogGeo = trackGeo(new THREE.SphereGeometry(0.046, 6, 5));
    [
      { cx: 0.58, cz: 1.15, r: 0.14 },
      { cx: 2.68, cz: 1.12, r: 0.15 },
      { cx: 1.75, cz: -0.28, r: 0.14 },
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
        baseY: groundHeightAt(fp.cx, fp.cz) + 0.026,
        yOffset: 0.026,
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
      { cx: -3.65, cz: -0.45, r: 0.24 },
      { cx: 0.45, cz: -0.5, r: 0.28 },
      { cx: -0.45, cz: 1.15, r: 0.22 },
      { cx: 3.15, cz: -2.95, r: 0.28 },
      { cx: -3.95, cz: -2.45, r: 0.24 },
      { cx: -4.25, cz: 2.25, r: 0.25 },
      { cx: 1.35, cz: -3.75, r: 0.26 },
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
        baseY: groundHeightAt(sp.cx, sp.cz) + 0.024,
        yOffset: 0.024,
      });
    });
    modules['small_ash_beetles'] = g;
  }

  // 5E. small_steppe_skinks (7 collared skinks sunning on warm rocks & ridges)
  {
    const g = new THREE.Group();
    const lBodyGeo = trackGeo(new THREE.CylinderGeometry(0.028, 0.034, 0.14, 6));
    lBodyGeo.rotateX(Math.PI / 2);
    const lTailGeo = trackGeo(new THREE.ConeGeometry(0.022, 0.12, 5));
    lTailGeo.rotateX(-Math.PI / 2);

    [
      { cx: -3.55, cz: -1.15, r: 0.25 },
      { cx: -3.95, cz: -2.35, r: 0.2 },
      { cx: 0.45, cz: -0.65, r: 0.26 },
      { cx: 3.65, cz: -2.15, r: 0.28 },
      { cx: 4.15, cz: 0.95, r: 0.24 },
      { cx: -3.45, cz: 3.45, r: 0.24 },
      { cx: 0.45, cz: 2.75, r: 0.25 },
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
        baseY: groundHeightAt(sp.cx, sp.cz) + 0.026,
        yOffset: 0.026,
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
    const bodyParts: THREE.BufferGeometry[] = [];
    const abdomen = new THREE.IcosahedronGeometry(0.0115, 0);
    abdomen.scale(0.9, 0.85, 2.35);
    abdomen.translate(0, 0, -0.018);
    bodyParts.push(abdomen);
    const thorax = new THREE.OctahedronGeometry(0.011, 0);
    thorax.scale(0.95, 0.95, 1.25);
    thorax.translate(0, 0.001, 0.014);
    bodyParts.push(thorax);
    const head = new THREE.IcosahedronGeometry(0.0078, 0);
    head.translate(0, 0.002, 0.032);
    bodyParts.push(head);
    const bodyGeo = trackGeo(
      mergeGeometries(bodyParts, false) ?? new THREE.CylinderGeometry(0.012, 0.012, 0.085, 5),
    );
    for (let i = 0; i < bodyParts.length; i++) bodyParts[i].dispose();

    const makeWingGeo = (side: 1 | -1) => {
      const wParts: THREE.BufferGeometry[] = [];
      const fore = new THREE.CylinderGeometry(0.003, 0.003, 0.0055, 6);
      fore.scale(config.wingW * 165, 1, config.wingD * 105);
      fore.rotateY(side * -0.18);
      fore.translate(side * config.wingW * 0.48, 0, config.wingD * 0.16);
      wParts.push(fore);

      const hind = new THREE.CylinderGeometry(0.0028, 0.0028, 0.005, 5);
      hind.scale(config.wingW * 120, 1, config.wingD * 92);
      hind.rotateY(side * 0.24);
      hind.translate(side * config.wingW * 0.34, -0.001, -config.wingD * 0.26);
      wParts.push(hind);

      const merged = mergeGeometries(wParts, false);
      for (let i = 0; i < wParts.length; i++) wParts[i].dispose();
      if (merged) return trackGeo(merged);
      const fallback = new THREE.BoxGeometry(config.wingW, 0.008, config.wingD);
      fallback.translate(side * config.wingW * 0.5, 0, 0);
      return trackGeo(fallback);
    };
    const wingGeoL = makeWingGeo(1);
    const wingGeoR = makeWingGeo(-1);
    const glowGeo = trackGeo(new THREE.SphereGeometry(0.028, 6, 5));

    const zones = [
      { cx: 1.5, cz: 0.75 },
      { cx: -1.1, cz: 0.25 },
      { cx: 0.3, cz: -1.4 },
      { cx: 3.1, cz: -1.1 },
      { cx: -3.2, cz: 2.5 },
      { cx: -0.5, cz: 3.1 },
      { cx: 0.4, cz: -3.9 },
      { cx: -3.9, cz: -0.5 },
      { cx: 3.4, cz: 2.4 },
      { cx: -2.6, cz: -2.6 },
      { cx: 4.3, cz: -0.3 },
      { cx: -1.8, cz: 4.1 },
    ];

    for (let idx = 0; idx < count; idx++) {
      const bz = zones[idx % zones.length];
      const actor = new THREE.Group();
      const body = new THREE.Mesh(bodyGeo, mats.deerDark);
      body.scale.z = config.bodyScaleZ;
      actor.add(body);

      const wMat = wingColors[idx % wingColors.length];
      const wingL = new THREE.Mesh(wingGeoL, wMat);
      wingL.position.x = 0.006;
      actor.add(wingL);

      const wingR = new THREE.Mesh(wingGeoR, wMat);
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
