import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { BiomeId, ConditionSnapshot, LayerSlot } from '../../types/world';
import {
  _colorA,
  _mat4A,
  _quatA,
  _vec3A,
  _vec3B,
  createRng,
  groundHeightAt,
} from '../mathUtils';

export const MICRO_COLONY_X = -0.18;
export const MICRO_COLONY_Z = 0.64;
export const MICRO_CUTAWAY_RADIUS = 0.52;

const MAX_SURFACE_ANTS = 14;
const MAX_UNDERGROUND_ANTS = 9;
const MAX_MICRO_BUGS = 10;
const TRAIL_STIPPLE_COUNTS = [12, 13, 13] as const; // Total 38 gentle earth stipples across 3 curves
const TOTAL_TRAIL_STIPPLES = 38;
const UP_AXIS = new THREE.Vector3(0, 1, 0);

export interface MicroBiomePalette {
  antBodyHex: string;
  antNurseHex: string;
  trailLoamHex: string;
  rimMossHex: string;
  upperStrataHex: string;
  midStrataHex: string;
  deepStrataHex: string;
  broodPearlHex: string;
  pollenCrumbHex: string;
  microBugHexes: readonly [string, string, string];
}

const MICRO_BIOME_PALETTES: Record<BiomeId, MicroBiomePalette> = {
  temperate_grove: {
    antBodyHex: '#87604c',
    antNurseHex: '#b38368',
    trailLoamHex: '#9d7e64',
    rimMossHex: '#7eb88c',
    upperStrataHex: '#b69072',
    midStrataHex: '#9b765b',
    deepStrataHex: '#7c6252',
    broodPearlHex: '#f6df9d',
    pollenCrumbHex: '#f5cd73',
    microBugHexes: ['#95cfa5', '#e9a6b0', '#f3d484'],
  },
  coastal_marsh: {
    antBodyHex: '#96765d',
    antNurseHex: '#c29b7a',
    trailLoamHex: '#b8aa8f',
    rimMossHex: '#8bc7a8',
    upperStrataHex: '#c4b192',
    midStrataHex: '#a3957f',
    deepStrataHex: '#7d8078',
    broodPearlHex: '#f5e7b5',
    pollenCrumbHex: '#b8ebd4',
    microBugHexes: ['#90d7d6', '#e9bba2', '#c8e49c'],
  },
  volcanic_ashland: {
    antBodyHex: '#9c6858',
    antNurseHex: '#c98874',
    trailLoamHex: '#7c7172',
    rimMossHex: '#899a8e',
    upperStrataHex: '#877675',
    midStrataHex: '#6c5f63',
    deepStrataHex: '#554d54',
    broodPearlHex: '#f5be8e',
    pollenCrumbHex: '#f2a27c',
    microBugHexes: ['#eb9e7d', '#a6aeb8', '#e6c18a'],
  },
  dry_steppe: {
    antBodyHex: '#a87549',
    antNurseHex: '#d19d6b',
    trailLoamHex: '#c9ab7f',
    rimMossHex: '#a8b578',
    upperStrataHex: '#d1b082',
    midStrataHex: '#b88e5f',
    deepStrataHex: '#926f4c',
    broodPearlHex: '#faebc2',
    pollenCrumbHex: '#f5d678',
    microBugHexes: ['#e5c57c', '#9eb88c', '#e6a87c'],
  },
  fungal_hollow: {
    antBodyHex: '#8a6f8e',
    antNurseHex: '#b494b8',
    trailLoamHex: '#8d8d9e',
    rimMossHex: '#7cc7ae',
    upperStrataHex: '#9a8ba6',
    midStrataHex: '#7e718c',
    deepStrataHex: '#625973',
    broodPearlHex: '#c9f5dd',
    pollenCrumbHex: '#b8f0d4',
    microBugHexes: ['#c3adf2', '#8ce3c5', '#f0a8c0'],
  },
};

export interface MicroEcologyInput {
  unlockedLayer: number;
  selectedOptions: Partial<Record<LayerSlot, string>>;
  biomeId: BiomeId | null;
  conditions?: ConditionSnapshot;
  rainFactor: number;
  droughtFactor: number;
}

export interface MicroEcologyState {
  colonyUnlocked: boolean;
  activeTrailCount: number;
  surfaceAntCount: number;
  undergroundAntCount: number;
  microBugCount: number;
  broodVisibleCount: number;
  cadenceScale: number;
  hasFungalSymbiosis: boolean;
  palette: MicroBiomePalette;
}

/**
 * Pure deterministic ecology calculation for Micro zoom life.
 * Density and behavior calmly mirror biome, moisture, fertility, and chosen layers.
 */
export function computeMicroEcologyState(input: MicroEcologyInput): MicroEcologyState {
  const activeBiome: BiomeId = input.biomeId ?? 'temperate_grove';
  const palette = MICRO_BIOME_PALETTES[activeBiome];

  if (input.unlockedLayer < 2) {
    return {
      colonyUnlocked: false,
      activeTrailCount: 0,
      surfaceAntCount: 0,
      undergroundAntCount: 0,
      microBugCount: 0,
      broodVisibleCount: 0,
      cadenceScale: 0.7,
      hasFungalSymbiosis: false,
      palette,
    };
  }

  const moisture = THREE.MathUtils.clamp((input.conditions?.moisture ?? 65) / 100, 0, 1);
  const fertility = THREE.MathUtils.clamp((input.conditions?.fertility ?? 65) / 100, 0, 1);
  const rain = THREE.MathUtils.clamp(input.rainFactor, 0, 1);
  const drought = THREE.MathUtils.clamp(input.droughtFactor, 0, 1);

  const layer2Opt = input.selectedOptions[2];
  const layer4Opt = input.selectedOptions[4];
  const layer6Opt = input.selectedOptions[6];
  const hasFungalSymbiosis =
    activeBiome === 'fungal_hollow' || layer4Opt === 'plant_spore_caps' || layer4Opt === 'plant_glow_ferns';

  const layerProgress = THREE.MathUtils.clamp((input.unlockedLayer - 2) / 5, 0, 1);
  const activeTrailCount = input.unlockedLayer >= 4 ? 3 : 1;

  // Sparse & calm: 3 pioneer scouts at Layer 2 up to at most 14 unhurried surface workers
  const soilBonus = layer2Opt === 'soil_mineral_ash' ? 0.6 : layer2Opt === 'soil_peat' ? 0.3 : 0;
  const baseSurface = 3 + layerProgress * 7.5 + fertility * 3.0 + soilBonus + (layer6Opt ? 1.0 : 0);
  const weatherSurfaceFactor = (1 - rain * 0.62) * (1 - drought * 0.42);
  const surfaceAntCount = THREE.MathUtils.clamp(
    Math.round(baseSurface * weatherSurfaceFactor),
    2,
    MAX_SURFACE_ANTS,
  );

  // Rain gently tucks surface ants below into the brood chambers
  const rainShelterBonus = rain > 0.2 ? Math.round(rain * 3) : 0;
  const baseUnderground = 3 + Math.round(layerProgress * 3 + fertility * 2) + rainShelterBonus;
  const undergroundAntCount = THREE.MathUtils.clamp(baseUnderground, 3, MAX_UNDERGROUND_ANTS);

  // Sparse close-up pastel beetles / springtails (Layer 3+): max 10 across entire central meadow
  const bugLayerScale = input.unlockedLayer >= 3 ? THREE.MathUtils.clamp((input.unlockedLayer - 2) / 4, 0.35, 1) : 0;
  const rawBugs = bugLayerScale * (4 + fertility * 3 + moisture * 2.5) * (1 - drought * 0.4) * (1 - rain * 0.3);
  const microBugCount =
    input.unlockedLayer < 3 ? 0 : THREE.MathUtils.clamp(Math.round(rawBugs), 3, MAX_MICRO_BUGS);

  const broodVisibleCount = THREE.MathUtils.clamp(
    Math.round(4 + fertility * 4 + layerProgress * 2),
    4,
    10,
  );

  const cadenceScale = THREE.MathUtils.clamp(
    0.72 + moisture * 0.22 + fertility * 0.16 - drought * 0.25 - rain * 0.15,
    0.52,
    1.15,
  );

  return {
    colonyUnlocked: true,
    activeTrailCount,
    surfaceAntCount,
    undergroundAntCount,
    microBugCount,
    broodVisibleCount,
    cadenceScale,
    hasFungalSymbiosis,
    palette,
  };
}

function createSculptedAntGeometry(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];

  // Ovoid gaster (rear abdomen)
  const gaster = new THREE.IcosahedronGeometry(0.0082, 0);
  gaster.scale(0.86, 0.78, 1.32);
  gaster.translate(0, 0.0072, -0.0115);
  parts.push(gaster.index ? gaster.toNonIndexed() : gaster);

  // Narrow waist thorax
  const thorax = new THREE.OctahedronGeometry(0.0052, 0);
  thorax.scale(0.75, 0.78, 1.25);
  thorax.translate(0, 0.0068, 0.0005);
  parts.push(thorax.index ? thorax.toNonIndexed() : thorax);

  // Rounded head
  const head = new THREE.IcosahedronGeometry(0.0056, 0);
  head.scale(0.92, 0.82, 0.96);
  head.translate(0, 0.0075, 0.0102);
  parts.push(head.index ? head.toNonIndexed() : head);

  // Subtle V antennae nubs
  for (const side of [-1, 1]) {
    const rawFeeler = new THREE.BoxGeometry(0.0014, 0.0014, 0.0058);
    rawFeeler.rotateX(-0.35);
    rawFeeler.rotateY(side * 0.42);
    rawFeeler.translate(side * 0.0028, 0.0092, 0.0148);
    const feeler = rawFeeler.toNonIndexed();
    rawFeeler.dispose();
    parts.push(feeler);
  }

  const merged = mergeGeometries(parts, false);
  for (let i = 0; i < parts.length; i++) parts[i].dispose();
  if (!merged) {
    throw new Error('Failed to merge sculpted ant geometry');
  }
  return merged;
}

function createSculptedPillBugGeometry(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];

  const shell = new THREE.IcosahedronGeometry(0.015, 0);
  shell.scale(0.85, 0.56, 1.28);
  shell.translate(0, 0.008, 0);
  parts.push(shell.index ? shell.toNonIndexed() : shell);

  const rawHead = new THREE.BoxGeometry(0.011, 0.0065, 0.008);
  rawHead.translate(0, 0.006, 0.017);
  const head = rawHead.toNonIndexed();
  rawHead.dispose();
  parts.push(head);

  const merged = mergeGeometries(parts, false);
  for (let i = 0; i < parts.length; i++) parts[i].dispose();
  if (!merged) {
    throw new Error('Failed to merge sculpted pill-bug geometry');
  }
  return merged;
}

export interface MicroLifeController {
  update: (params: {
    unlockedLayer: number;
    selectedOptions: Partial<Record<LayerSlot, string>>;
    biomeId: BiomeId | null;
    conditions?: ConditionSnapshot;
    elapsed: number;
    rainFactor: number;
    droughtFactor: number;
    reducedMotion: boolean;
    microFade: number;
    microCutawayFade: number;
  }) => void;
  dispose: () => void;
}

interface SurfaceTrailCurve {
  points: ReadonlyArray<readonly [number, number]>;
}

const SURFACE_TRAILS: readonly SurfaceTrailCurve[] = [
  // Trail A (Layer 2+): gentle arc east-northeast across open central meadow
  {
    points: [
      [0.05, -0.02],
      [0.24, -0.06],
      [0.44, -0.13],
      [0.64, -0.17],
      [0.78, -0.11],
    ],
  },
  // Trail B (Layer 4+): curving southwest toward wildflowers/ferns
  {
    points: [
      [-0.05, 0.04],
      [-0.22, 0.19],
      [-0.41, 0.36],
      [-0.58, 0.48],
      [-0.72, 0.54],
    ],
  },
  // Trail C (Layer 4+): curving southeast toward meadow fringe
  {
    points: [
      [0.04, 0.06],
      [0.19, 0.24],
      [0.37, 0.43],
      [0.54, 0.56],
      [0.66, 0.62],
    ],
  },
];

function sampleTrailXZ(
  trailIdx: number,
  u: number,
  out: [number, number],
): void {
  const pts = SURFACE_TRAILS[trailIdx].points;
  const clamped = THREE.MathUtils.clamp(u, 0, 1) * (pts.length - 1);
  const i0 = Math.min(pts.length - 2, Math.floor(clamped));
  const f = clamped - i0;
  const p0 = pts[i0];
  const p1 = pts[i0 + 1];
  out[0] = MICRO_COLONY_X + THREE.MathUtils.lerp(p0[0], p1[0], f);
  out[1] = MICRO_COLONY_Z + THREE.MathUtils.lerp(p0[1], p1[1], f);
}

/**
 * Evaluates a point along the 360°-readable terraced underground gallery path
 * inside the cutaway well (local coordinates relative to colony center).
 */
function sampleGalleryPoint(u: number, out: THREE.Vector3): void {
  const t = THREE.MathUtils.clamp(u, 0, 1);
  // Sweeps smoothly from upper north atrium (-0.28, -0.05, -0.14) around east rim to lower nursery (-0.08, -0.30, 0.06)
  const angle = THREE.MathUtils.lerp(-Math.PI * 0.72, Math.PI * 0.85, t);
  const rad = THREE.MathUtils.lerp(0.32, 0.14, t);
  const y = THREE.MathUtils.lerp(-0.07, -0.295, t);
  out.set(Math.cos(angle) * rad, y, Math.sin(angle) * rad);
}

export function createMicroLifeSystem(
  islandGroup: THREE.Group,
  trackGeo: <T extends THREE.BufferGeometry>(g: T) => T,
): MicroLifeController {
  const localMaterials: THREE.Material[] = [];
  const trackMat = <T extends THREE.Material>(m: T): T => {
    localMaterials.push(m);
    return m;
  };

  const colonySurfaceY = groundHeightAt(MICRO_COLONY_X, MICRO_COLONY_Z);

  const rootGroup = new THREE.Group();
  rootGroup.name = 'micro-life-root';
  islandGroup.add(rootGroup);

  // =========================================================================
  // 1. SURFACE MOUND + TRAIL STIPPLES + SURFACE WORKER ANTS (Layer 2+)
  // =========================================================================
  const surfaceGroup = new THREE.Group();
  surfaceGroup.name = 'micro-surface-colony';
  rootGroup.add(surfaceGroup);

  const moundMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: '#9d7e64',
      roughness: 0.94,
      metalness: 0.0,
      flatShading: true,
    }),
  );
  const hollowMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: '#4e3c32',
      roughness: 0.98,
      metalness: 0.0,
      flatShading: true,
    }),
  );

  // Subtle miniature ant-mound crater anchored at colony center
  const moundRingGeo = trackGeo(new THREE.CylinderGeometry(0.042, 0.095, 0.028, 9, 1, true));
  const moundMesh = new THREE.Mesh(moundRingGeo, moundMat);
  moundMesh.position.set(MICRO_COLONY_X, colonySurfaceY + 0.008, MICRO_COLONY_Z);
  moundMesh.receiveShadow = true;
  surfaceGroup.add(moundMesh);

  const entranceGeo = trackGeo(new THREE.CylinderGeometry(0.032, 0.022, 0.018, 8));
  const entranceMesh = new THREE.Mesh(entranceGeo, hollowMat);
  entranceMesh.position.set(MICRO_COLONY_X, colonySurfaceY + 0.003, MICRO_COLONY_Z);
  surfaceGroup.add(entranceMesh);

  // Visible surface trails: single InstancedMesh of flattened warm earth grains
  const stippleGeo = trackGeo(new THREE.CylinderGeometry(0.022, 0.026, 0.006, 6));
  const stippleMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: '#9d7e64',
      roughness: 0.95,
      metalness: 0.0,
      flatShading: true,
      transparent: true,
      opacity: 0.85,
    }),
  );
  const trailStipples = new THREE.InstancedMesh(stippleGeo, stippleMat, TOTAL_TRAIL_STIPPLES);
  trailStipples.frustumCulled = false;
  trailStipples.receiveShadow = true;
  surfaceGroup.add(trailStipples);

  // Precompute fixed world matrices for all 38 trail stipples along the 3 curves
  const stippleRng = createRng(8842);
  const stippleMatrices: THREE.Matrix4[] = [];
  const trailPosTmp: [number, number] = [0, 0];
  const trailNextTmp: [number, number] = [0, 0];
  let stippleIdx = 0;
  for (let tIdx = 0; tIdx < SURFACE_TRAILS.length; tIdx++) {
    const count = TRAIL_STIPPLE_COUNTS[tIdx];
    for (let s = 0; s < count; s++) {
      const u = 0.08 + (s / Math.max(1, count - 1)) * 0.9;
      sampleTrailXZ(tIdx, u, trailPosTmp);
      sampleTrailXZ(tIdx, Math.min(1, u + 0.04), trailNextTmp);
      const jitterX = (stippleRng() - 0.5) * 0.022;
      const jitterZ = (stippleRng() - 0.5) * 0.022;
      const sx = trailPosTmp[0] + jitterX;
      const sz = trailPosTmp[1] + jitterZ;
      const sy = groundHeightAt(sx, sz) + 0.003;
      const heading = Math.atan2(trailNextTmp[0] - trailPosTmp[0], trailNextTmp[1] - trailPosTmp[1]);
      _quatA.setFromAxisAngle(UP_AXIS, heading + (stippleRng() - 0.5) * 0.45);
      _vec3A.set(sx, sy, sz);
      const wScale = 0.72 + stippleRng() * 0.55;
      _vec3B.set(wScale, 1, wScale * (1.15 + stippleRng() * 0.4));
      const m = new THREE.Matrix4().compose(_vec3A, _quatA, _vec3B);
      stippleMatrices.push(m);
      trailStipples.setMatrixAt(stippleIdx++, m);
    }
  }
  trailStipples.instanceMatrix.needsUpdate = true;

  // Surface Worker Ants (1 InstancedMesh) + Carried Pollen/Seed Specks (1 InstancedMesh)
  const antGeo = trackGeo(createSculptedAntGeometry());
  const surfaceAntMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: '#87604c',
      roughness: 0.68,
      metalness: 0.06,
      flatShading: true,
    }),
  );
  const surfaceAnts = new THREE.InstancedMesh(antGeo, surfaceAntMat, MAX_SURFACE_ANTS);
  surfaceAnts.frustumCulled = false;
  surfaceGroup.add(surfaceAnts);

  const crumbGeo = trackGeo(new THREE.OctahedronGeometry(0.0052, 0));
  const crumbMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: '#f5cd73',
      roughness: 0.7,
      metalness: 0.02,
      flatShading: true,
    }),
  );
  const surfaceCrumbs = new THREE.InstancedMesh(crumbGeo, crumbMat, MAX_SURFACE_ANTS);
  surfaceCrumbs.frustumCulled = false;
  surfaceGroup.add(surfaceCrumbs);

  const antRng = createRng(9127);
  const surfaceAntSpecs = Array.from({ length: MAX_SURFACE_ANTS }, (_, idx) => ({
    trailIdx: idx === 0 ? 0 : idx % 3,
    speed: 0.055 + antRng() * 0.042,
    phase: (idx / MAX_SURFACE_ANTS) + antRng() * 0.25,
    lateralAmp: 0.008 + antRng() * 0.01,
    scale: 0.88 + antRng() * 0.34,
  }));

  // =========================================================================
  // 2. SOFT STYLIZED UNDERGROUND CUTAWAY DIORAMA (revealed < distance ~1.12)
  // =========================================================================
  const cutawayGroup = new THREE.Group();
  cutawayGroup.name = 'micro-underground-cutaway';
  cutawayGroup.position.set(MICRO_COLONY_X, colonySurfaceY, MICRO_COLONY_Z);
  cutawayGroup.visible = false;
  rootGroup.add(cutawayGroup);

  const rimMossMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: '#7eb88c',
      roughness: 0.88,
      metalness: 0.0,
      flatShading: true,
      transparent: true,
      opacity: 0,
    }),
  );
  const upperStrataMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: '#b69072',
      emissive: new THREE.Color('#6b4f3a'),
      emissiveIntensity: 0.18,
      roughness: 0.92,
      metalness: 0.0,
      flatShading: true,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0,
    }),
  );
  const midStrataMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: '#9b765b',
      emissive: new THREE.Color('#5a4030'),
      emissiveIntensity: 0.2,
      roughness: 0.94,
      metalness: 0.0,
      flatShading: true,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0,
    }),
  );
  const deepStrataMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: '#7c6252',
      emissive: new THREE.Color('#47372e'),
      emissiveIntensity: 0.22,
      roughness: 0.95,
      metalness: 0.0,
      flatShading: true,
      transparent: true,
      opacity: 0,
    }),
  );
  const galleryLedgeMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: '#c9a987',
      emissive: new THREE.Color('#735942'),
      emissiveIntensity: 0.16,
      roughness: 0.9,
      metalness: 0.0,
      flatShading: true,
      transparent: true,
      opacity: 0,
    }),
  );
  const broodPearlMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: '#f6df9d',
      emissive: new THREE.Color('#f0c86e'),
      emissiveIntensity: 0.32,
      roughness: 0.55,
      metalness: 0.04,
      flatShading: true,
      transparent: true,
      opacity: 0,
    }),
  );

  // Mossy soil collar ring wrapping the cutaway aperture flush at ground level
  const rimCollarGeo = trackGeo(new THREE.TorusGeometry(MICRO_CUTAWAY_RADIUS + 0.015, 0.036, 7, 28));
  rimCollarGeo.rotateX(Math.PI / 2);
  const rimCollarMesh = new THREE.Mesh(rimCollarGeo, rimMossMat);
  rimCollarMesh.position.y = 0.004;
  cutawayGroup.add(rimCollarMesh);

  // Three stratified earthen cylinder wall bands descending 0.36m deep
  const upperWallGeo = trackGeo(
    new THREE.CylinderGeometry(MICRO_CUTAWAY_RADIUS, MICRO_CUTAWAY_RADIUS - 0.02, 0.11, 24, 1, true),
  );
  const upperWall = new THREE.Mesh(upperWallGeo, upperStrataMat);
  upperWall.position.y = -0.055;
  cutawayGroup.add(upperWall);

  const midWallGeo = trackGeo(
    new THREE.CylinderGeometry(
      MICRO_CUTAWAY_RADIUS - 0.02,
      MICRO_CUTAWAY_RADIUS - 0.06,
      0.13,
      24,
      1,
      true,
    ),
  );
  const midWall = new THREE.Mesh(midWallGeo, midStrataMat);
  midWall.position.y = -0.175;
  cutawayGroup.add(midWall);

  const deepWallGeo = trackGeo(
    new THREE.CylinderGeometry(
      MICRO_CUTAWAY_RADIUS - 0.06,
      MICRO_CUTAWAY_RADIUS - 0.14,
      0.12,
      24,
      1,
      true,
    ),
  );
  const deepWall = new THREE.Mesh(deepWallGeo, deepStrataMat);
  deepWall.position.y = -0.298;
  cutawayGroup.add(deepWall);

  // Bottom earthen nursery chamber floor
  const floorDiscGeo = trackGeo(new THREE.CircleGeometry(MICRO_CUTAWAY_RADIUS - 0.13, 22));
  floorDiscGeo.rotateX(-Math.PI / 2);
  const floorDisc = new THREE.Mesh(floorDiscGeo, deepStrataMat);
  floorDisc.position.y = -0.352;
  cutawayGroup.add(floorDisc);

  // Terraced 360°-readable gallery steps descending from upper entry atrium to lower nursery
  const stepGeo = trackGeo(new THREE.CylinderGeometry(0.11, 0.125, 0.036, 9));
  const stepPositions: ReadonlyArray<readonly [number, number]> = [
    [0.08, 1.05],
    [0.24, 1.0],
    [0.42, 0.96],
    [0.62, 1.04],
    [0.82, 1.12],
  ];
  const stepPt = new THREE.Vector3();
  for (let i = 0; i < stepPositions.length; i++) {
    sampleGalleryPoint(stepPositions[i][0], stepPt);
    const step = new THREE.Mesh(stepGeo, galleryLedgeMat);
    step.position.set(stepPt.x, stepPt.y - 0.02, stepPt.z);
    step.scale.set(stepPositions[i][1], 1, stepPositions[i][1]);
    cutawayGroup.add(step);
  }

  // Sculpted tunnel arch alcoves recessed against the chamber perimeter
  const archGeo = trackGeo(new THREE.TorusGeometry(0.075, 0.024, 6, 12, Math.PI));
  const archSpecs: ReadonlyArray<readonly [number, number, number, number]> = [
    [-0.25, -0.095, -0.24, 0.72], // Upper entrance atrium alcove
    [0.34, -0.185, 0.06, -1.45], // Mid gallery pantry alcove
    [-0.06, -0.305, 0.14, 2.75], // Lower brood nursery alcove
  ];
  for (let i = 0; i < archSpecs.length; i++) {
    const [ax, ay, az, rotY] = archSpecs[i];
    const arch = new THREE.Mesh(archGeo, upperStrataMat);
    arch.position.set(ax, ay, az);
    arch.rotation.y = rotY;
    cutawayGroup.add(arch);
  }

  // Tiny soft golden brood & seed pearls resting in the lower nursery + mid pantry
  const pearlGeo = trackGeo(new THREE.IcosahedronGeometry(0.016, 0));
  const broodPearls: THREE.Mesh[] = [];
  const pearlOffsets: ReadonlyArray<readonly [number, number, number, number]> = [
    [-0.08, -0.334, 0.08, 1.05],
    [-0.12, -0.336, 0.04, 0.88],
    [-0.04, -0.335, 0.11, 0.94],
    [-0.09, -0.337, 0.13, 0.82],
    [-0.03, -0.338, 0.05, 0.78],
    [0.24, -0.175, 0.02, 0.84],
    [0.21, -0.176, 0.05, 0.76],
    [0.27, -0.174, -0.01, 0.9],
    [-0.21, -0.086, -0.17, 0.8],
    [-0.18, -0.085, -0.14, 0.74],
  ];
  for (let i = 0; i < pearlOffsets.length; i++) {
    const [px, py, pz, ps] = pearlOffsets[i];
    const pMesh = new THREE.Mesh(pearlGeo, broodPearlMat);
    pMesh.position.set(px, py, pz);
    pMesh.scale.set(ps, ps * 0.78, ps * 1.15);
    cutawayGroup.add(pMesh);
    broodPearls.push(pMesh);
  }

  // Subterranean Nurse & Worker Ants inside the cutaway chambers
  const undergroundAntMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: '#b38368',
      emissive: new THREE.Color('#7a513c'),
      emissiveIntensity: 0.24,
      roughness: 0.65,
      metalness: 0.04,
      flatShading: true,
      transparent: true,
      opacity: 0,
    }),
  );
  const undergroundAnts = new THREE.InstancedMesh(antGeo, undergroundAntMat, MAX_UNDERGROUND_ANTS);
  undergroundAnts.frustumCulled = false;
  cutawayGroup.add(undergroundAnts);

  const undergroundSpecs = Array.from({ length: MAX_UNDERGROUND_ANTS }, (_, idx) => ({
    isNurse: idx < 3,
    speed: 0.048 + (idx % 4) * 0.014,
    phase: idx * 0.27,
    nurseryAngle: (idx / 3) * Math.PI * 2,
    scale: 0.95 + (idx % 3) * 0.12,
  }));

  // =========================================================================
  // 3. SPARSE CLOSE-UP PASTEL SURFACE MICRO-BUGS (culled when far)
  // =========================================================================
  const microBugGeo = trackGeo(createSculptedPillBugGeometry());
  const microBugMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: '#ffffff',
      roughness: 0.58,
      metalness: 0.06,
      flatShading: true,
      transparent: true,
      opacity: 0,
    }),
  );
  const microBugs = new THREE.InstancedMesh(microBugGeo, microBugMat, MAX_MICRO_BUGS);
  microBugs.frustumCulled = false;
  microBugs.visible = false;
  rootGroup.add(microBugs);

  const bugRng = createRng(6311);
  const microBugSpecs = Array.from({ length: MAX_MICRO_BUGS }, (_, idx) => {
    const ang = (idx / MAX_MICRO_BUGS) * Math.PI * 2 + bugRng() * 0.5;
    const rad = 0.45 + bugRng() * 1.45;
    return {
      cx: MICRO_COLONY_X + Math.cos(ang) * rad,
      cz: MICRO_COLONY_Z + Math.sin(ang) * rad,
      rx: 0.09 + bugRng() * 0.14,
      rz: 0.08 + bugRng() * 0.14,
      speed: 0.24 + bugRng() * 0.22,
      phase: bugRng() * Math.PI * 2,
      isHopper: idx % 3 === 2,
      scale: 0.72 + bugRng() * 0.38,
    };
  });

  let cachedBiomePaletteKey = '';
  const galleryPosA = new THREE.Vector3();
  const galleryPosB = new THREE.Vector3();
  const _crumbPos = new THREE.Vector3();
  const _crumbScale = new THREE.Vector3();

  const update: MicroLifeController['update'] = ({
    unlockedLayer,
    selectedOptions,
    biomeId,
    conditions,
    elapsed,
    rainFactor,
    droughtFactor,
    reducedMotion,
    microFade,
    microCutawayFade,
  }) => {
    const eco = computeMicroEcologyState({
      unlockedLayer,
      selectedOptions,
      biomeId,
      conditions,
      rainFactor,
      droughtFactor,
    });

    if (!eco.colonyUnlocked) {
      rootGroup.visible = false;
      return;
    }
    rootGroup.visible = true;

    const paletteKey = `${biomeId ?? 'temperate_grove'}|${eco.hasFungalSymbiosis ? 1 : 0}`;
    if (paletteKey !== cachedBiomePaletteKey) {
      cachedBiomePaletteKey = paletteKey;
      const p = eco.palette;
      moundMat.color.set(p.trailLoamHex);
      stippleMat.color.set(p.trailLoamHex);
      surfaceAntMat.color.set(p.antBodyHex);
      crumbMat.color.set(p.pollenCrumbHex);
      rimMossMat.color.set(p.rimMossHex);
      upperStrataMat.color.set(p.upperStrataHex);
      midStrataMat.color.set(p.midStrataHex);
      deepStrataMat.color.set(p.deepStrataHex);
      galleryLedgeMat.color.set(p.upperStrataHex).lerp(_colorA.set('#f2e2ce'), 0.24);
      broodPearlMat.color.set(p.broodPearlHex);
      undergroundAntMat.color.set(p.antNurseHex);

      for (let i = 0; i < MAX_MICRO_BUGS; i++) {
        _colorA.set(p.microBugHexes[i % p.microBugHexes.length]);
        microBugs.setColorAt(i, _colorA);
      }
      if (microBugs.instanceColor) microBugs.instanceColor.needsUpdate = true;
    }

    const animAmp = reducedMotion ? 0 : eco.cadenceScale;

    // A. Surface trail stipples (1 trail at Layer 2-3, all 3 trails at Layer 4+)
    const visibleStipples =
      eco.activeTrailCount <= 1 ? TRAIL_STIPPLE_COUNTS[0] : TOTAL_TRAIL_STIPPLES;
    trailStipples.count = visibleStipples;

    // B. Surface Worker Ants + Carried Crumbs
    surfaceAnts.count = eco.surfaceAntCount;
    surfaceCrumbs.count = eco.surfaceAntCount;
    for (let i = 0; i < eco.surfaceAntCount; i++) {
      const sp = surfaceAntSpecs[i];
      const trailIdx = eco.activeTrailCount <= 1 ? 0 : sp.trailIdx;
      const rawPhase = ((elapsed * sp.speed * animAmp + sp.phase) % 2 + 2) % 2;
      const returning = rawPhase >= 1.0;
      const u = returning ? 2.0 - rawPhase : rawPhase;

      // Serene periodic micro-pause near trail ends
      sampleTrailXZ(trailIdx, u, trailPosTmp);
      const stepDelta = returning ? -0.025 : 0.025;
      sampleTrailXZ(trailIdx, THREE.MathUtils.clamp(u + stepDelta, 0, 1), trailNextTmp);

      const dx = trailNextTmp[0] - trailPosTmp[0];
      const dz = trailNextTmp[1] - trailPosTmp[1];
      const segLen = Math.max(0.0001, Math.hypot(dx, dz));
      const perpX = -dz / segLen;
      const perpZ = dx / segLen;
      const weave = Math.sin(u * Math.PI * 3.0 + i) * sp.lateralAmp * Math.sin(u * Math.PI);

      const wx = trailPosTmp[0] + perpX * weave;
      const wz = trailPosTmp[1] + perpZ * weave;
      const wy = groundHeightAt(wx, wz) + 0.003;
      const heading = Math.atan2(dx, dz);

      _quatA.setFromAxisAngle(UP_AXIS, heading);
      _vec3A.set(wx, wy, wz);
      _vec3B.set(sp.scale, sp.scale, sp.scale);
      _mat4A.compose(_vec3A, _quatA, _vec3B);
      surfaceAnts.setMatrixAt(i, _mat4A);

      // Show carried pollen/seed crumb cleanly on returning workers
      if (returning && u > 0.06) {
        const fwdX = dx / segLen;
        const fwdZ = dz / segLen;
        _crumbPos.set(
          wx + fwdX * 0.014 * sp.scale,
          wy + 0.011 * sp.scale,
          wz + fwdZ * 0.014 * sp.scale,
        );
        _crumbScale.setScalar(sp.scale * 0.92);
        _mat4A.compose(_crumbPos, _quatA, _crumbScale);
      } else {
        _crumbPos.set(wx, wy - 0.1, wz);
        _crumbScale.setScalar(0.0001);
        _mat4A.compose(_crumbPos, _quatA, _crumbScale);
      }
      surfaceCrumbs.setMatrixAt(i, _mat4A);
    }
    surfaceAnts.instanceMatrix.needsUpdate = true;
    surfaceCrumbs.instanceMatrix.needsUpdate = true;

    // C. Soft Stylized Underground Cutaway (only visible when extremely close < 1.12)
    const cutawayActive = microCutawayFade > 0.015;
    cutawayGroup.visible = cutawayActive;
    if (cutawayActive) {
      const ease = microCutawayFade * microCutawayFade * (3 - 2 * microCutawayFade);
      cutawayGroup.position.set(MICRO_COLONY_X, colonySurfaceY - (1 - ease) * 0.055, MICRO_COLONY_Z);
      cutawayGroup.scale.setScalar(0.84 + 0.16 * ease);

      rimMossMat.opacity = ease * 0.94;
      upperStrataMat.opacity = ease;
      midStrataMat.opacity = ease;
      deepStrataMat.opacity = ease;
      galleryLedgeMat.opacity = ease;
      broodPearlMat.opacity = ease;
      undergroundAntMat.opacity = ease;

      for (let b = 0; b < broodPearls.length; b++) {
        broodPearls[b].visible = b < eco.broodVisibleCount;
      }

      undergroundAnts.count = eco.undergroundAntCount;
      for (let i = 0; i < eco.undergroundAntCount; i++) {
        const sp = undergroundSpecs[i];
        let heading = 0;
        if (sp.isNurse) {
          const nAng = sp.nurseryAngle + elapsed * 0.42 * animAmp;
          const nr = 0.085;
          galleryPosA.set(-0.075 + Math.cos(nAng) * nr, -0.348, 0.085 + Math.sin(nAng) * nr);
          heading = Math.atan2(-Math.sin(nAng), Math.cos(nAng));
        } else {
          const cycle = ((elapsed * sp.speed * animAmp + sp.phase) % 2 + 2) % 2;
          const returning = cycle >= 1.0;
          const u = returning ? 2.0 - cycle : cycle;
          sampleGalleryPoint(u, galleryPosA);
          sampleGalleryPoint(
            THREE.MathUtils.clamp(u + (returning ? -0.04 : 0.04), 0, 1),
            galleryPosB,
          );
          heading = Math.atan2(galleryPosB.x - galleryPosA.x, galleryPosB.z - galleryPosA.z);
        }

        _quatA.setFromAxisAngle(UP_AXIS, heading);
        _vec3B.setScalar(sp.scale);
        _mat4A.compose(galleryPosA, _quatA, _vec3B);
        undergroundAnts.setMatrixAt(i, _mat4A);
      }
      undergroundAnts.instanceMatrix.needsUpdate = true;
    }

    // D. Sparse Close-Up Pastel Micro-Bugs (culled above ~2.15)
    const showBugs = microFade > 0.02 && eco.microBugCount > 0;
    microBugs.visible = showBugs;
    if (showBugs) {
      microBugMat.opacity = microFade * 0.95;
      microBugs.count = eco.microBugCount;
      for (let i = 0; i < eco.microBugCount; i++) {
        const bg = microBugSpecs[i];
        const t = elapsed * bg.speed * animAmp + bg.phase;
        const bx = bg.cx + Math.cos(t) * bg.rx;
        const bz = bg.cz + Math.sin(t * 1.15) * bg.rz;
        const dx = -Math.sin(t) * bg.rx * bg.speed;
        const dz = Math.cos(t * 1.15) * 1.15 * bg.rz * bg.speed;
        const hop = bg.isHopper
          ? Math.pow(Math.max(0, Math.sin(elapsed * 1.9 * animAmp + bg.phase)), 6) * 0.028
          : 0;
        const by = groundHeightAt(bx, bz) + 0.002 + hop;
        const heading = Math.atan2(dx, dz);

        _quatA.setFromAxisAngle(UP_AXIS, heading);
        _vec3A.set(bx, by, bz);
        _vec3B.setScalar(bg.scale * (0.75 + 0.25 * microFade));
        _mat4A.compose(_vec3A, _quatA, _vec3B);
        microBugs.setMatrixAt(i, _mat4A);
      }
      microBugs.instanceMatrix.needsUpdate = true;
    }
  };

  const dispose = () => {
    islandGroup.remove(rootGroup);
    for (let i = 0; i < localMaterials.length; i++) {
      localMaterials[i].dispose();
    }
  };

  return { update, dispose };
}
