import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import {
  BIOME_DEFS,
  getBiomeDroughtThreshold,
  getMoonTideInfo,
  getOptionById,
  isSpeciesActiveOnIsland,
  SPECIES_CATALOG,
} from '../../game/layerCatalog';
import { CameraLodState } from '../cameraFoundation';
import {
  BiomeId,
  ConditionSnapshot,
  LayerSlot,
  PrimaryPivotId,
  TendAction,
  VillageBuildId,
} from '../../types/world';
import {
  ASHLAND_CLIFF_PRIMARY,
  ASHLAND_CLIFF_SECONDARY,
  ASHLAND_FOAM_COLOR,
  ASHLAND_GRASS_COLOR,
  ASHLAND_LEAF_BLOSSOM_COLOR,
  ASHLAND_LEAF_MINT_COLOR,
  ASHLAND_LEAF_SAGE_COLOR,
  ASHLAND_ROCK_PEBBLE,
  ASHLAND_ROCK_PRIMARY,
  ASHLAND_ROCK_SECONDARY,
  ASHLAND_SOIL_COLOR,
  ASHLAND_SPROUT_COLOR,
  AtollMaterialLibrary,
  BARE_SOIL_COLOR,
  BIOME_PALETTES,
  DROUGHT_GRASS_COLOR,
  DROUGHT_LEAF_BLOSSOM_COLOR,
  DROUGHT_LEAF_MINT_COLOR,
  DROUGHT_LEAF_SAGE_COLOR,
  DROUGHT_SOIL_COLOR,
  DROUGHT_SPROUT_COLOR,
  DROUGHT_WATER_COLOR,
  FUNGAL_CLIFF_PRIMARY,
  FUNGAL_CLIFF_SECONDARY,
  FUNGAL_FOAM_COLOR,
  FUNGAL_GRASS_COLOR,
  FUNGAL_LEAF_BLOSSOM_COLOR,
  FUNGAL_LEAF_MINT_COLOR,
  FUNGAL_LEAF_SAGE_COLOR,
  FUNGAL_ROCK_PEBBLE,
  FUNGAL_ROCK_PRIMARY,
  FUNGAL_ROCK_SECONDARY,
  FUNGAL_SOIL_COLOR,
  FUNGAL_SPROUT_COLOR,
  FOUNDATION_BASALT_CLIFF,
  FOUNDATION_LIMESTONE_CLIFF,
  FOUNDATION_SANDSTONE_CLIFF,
  HEALTHY_GRASS_COLOR,
  HEALTHY_LEAF_BLOSSOM_COLOR,
  HEALTHY_LEAF_MINT_COLOR,
  HEALTHY_LEAF_SAGE_COLOR,
  HEALTHY_SPROUT_COLOR,
  MARSH_CLIFF_PRIMARY,
  MARSH_CLIFF_SECONDARY,
  MARSH_GRASS_COLOR,
  MARSH_LEAF_MINT_COLOR,
  MARSH_LEAF_SAGE_COLOR,
  MARSH_ROCK_PEBBLE,
  MARSH_ROCK_PRIMARY,
  MARSH_ROCK_SECONDARY,
  MARSH_SOIL_COLOR,
  MARSH_SPROUT_COLOR,
  SOIL_LOAM_TINT,
  SOIL_MINERAL_ASH_TINT,
  SOIL_PEAT_TINT,
  STEPPE_CLIFF_PRIMARY,
  STEPPE_CLIFF_SECONDARY,
  STEPPE_GRASS_COLOR,
  STEPPE_LEAF_MINT_COLOR,
  STEPPE_LEAF_SAGE_COLOR,
  STEPPE_ROCK_PEBBLE,
  STEPPE_ROCK_PRIMARY,
  STEPPE_ROCK_SECONDARY,
  STEPPE_SOIL_COLOR,
  STEPPE_SPROUT_COLOR,
  STEPPE_WATER_COLOR,
  TEMPERATE_CLIFF_PRIMARY,
  TEMPERATE_CLIFF_SECONDARY,
  TEMPERATE_FOAM_COLOR,
  TEMPERATE_ROCK_PEBBLE,
  TEMPERATE_ROCK_PRIMARY,
  TEMPERATE_ROCK_SECONDARY,
  TEMPERATE_SOIL_COLOR,
  TEMPERATE_WATER_COLOR,
  TEND_MOISTURE_WATER_TINT,
  TEND_SOIL_WARMTH_TINT,
  VILLAGE_PLOWED_ASH,
  VILLAGE_PLOWED_LOAM,
  VILLAGE_PLOWED_PEAT,
  VILLAGE_SLATE_BASE,
  VILLAGE_STONE_BASALT,
  VILLAGE_STONE_LIMESTONE,
  VILLAGE_STONE_SANDSTONE,
  VILLAGE_TENT_CREAM_BASE,
  VILLAGE_THATCH_ASH,
  VILLAGE_THATCH_PEAT,
  VILLAGE_TIMBER_DARK_BASE,
  VILLAGE_WOOD_ASH,
  VILLAGE_WOOD_PEAT,
} from '../materials';
import {
  _colorA,
  _colorB,
  _mat4A,
  _quatA,
  _vec3A,
  _vec3B,
  createRng,
  distanceToPond,
  easeOutBack,
  easeOutCubic,
  groundHeightAt,
  ISLAND_RADIUS,
  islandRadiusAt,
  POND_CENTER_X,
  POND_CENTER_Z,
  POND_RADIUS,
  WATERFALL_EDGE_X,
  WATERFALL_EDGE_Z,
} from '../mathUtils';
import { buildEcologyModules } from './ecologyBuilders';
import {
  buildFaunaSettlementModules,
  WorldTouchKind,
  WorldTouchMeta,
} from './faunaSettlementBuilders';
import { createMicroLifeSystem, MICRO_CUTAWAY_RADIUS } from './microLife';

export type { WorldTouchKind, WorldTouchMeta };

export interface TerrariumFeedbackCue {
  kind: 'emerge' | 'biome' | 'tend' | 'steer' | 'milestone';
  slot?: LayerSlot;
  action?: TendAction;
  biomeId?: BiomeId | null;
}

export interface LayersController {
  slotGroups: THREE.Group[];
  layerProgress: number[];
  getObservatoryTapTarget: () => THREE.Mesh | null;
  getObservatorySatelliteTargets: () => THREE.Mesh[];
  getSpeciesTouchTargets: () => THREE.Mesh[];
  triggerSpeciesSpotCue: (speciesId: string) => void;
  getWorldTouchTargets: () => THREE.Mesh[];
  triggerWorldTouch: (meta: WorldTouchMeta) => void;
  triggerFeedback: (cue: TerrariumFeedbackCue) => void;
  triggerBellChime: () => void;
  update: (
    targetLayer: number,
    selectedOptions: Partial<Record<LayerSlot, string>>,
    villageBuilds: readonly VillageBuildId[],
    biomeId: BiomeId | null,
    elapsed: number,
    delta: number,
    nightAmount: number,
    rainFactor: number,
    breezeFactor: number,
    droughtFactor: number,
    reducedMotion: boolean,
    vitalityFactor?: number,
    starryNightFactor?: number,
    lodState?: CameraLodState,
    nowMs?: number,
    overrideHours?: number | null,
    conditions?: ConditionSnapshot,
    revealedExcavationIds?: readonly string[],
    primaryPivotId?: PrimaryPivotId,
    growthPct?: number,
    primalSettlementActive?: boolean,
  ) => void;
  dispose: () => void;
}

const MODULE_SLOTS: Record<string, LayerSlot> = {
  foundation_basalt: 1,
  foundation_limestone: 1,
  foundation_sandstone: 1,
  soil_loam: 2,
  soil_peat: 2,
  soil_mineral_ash: 2,
  biome_temperate_grove: 3,
  biome_coastal_marsh: 3,
  biome_volcanic_ashland: 3,
  biome_dry_steppe: 3,
  biome_fungal_hollow: 3,
  plant_wildflowers: 4,
  plant_water_reeds: 4,
  plant_glow_ferns: 4,
  plant_cinder_scrub: 4,
  plant_steppe_grass: 4,
  plant_spore_caps: 4,
  small_pond_koi: 5,
  small_marsh_crabs: 5,
  small_moss_newts: 5,
  small_ash_beetles: 5,
  small_steppe_skinks: 5,
  poll_butterflies: 6,
  poll_dragonflies: 6,
  poll_glow_moths: 6,
  poll_mason_bees: 6,
  poll_wind_midges: 6,
  tree_grove_songbirds: 7,
  tree_willow_herons: 7,
  tree_lantern_boughs: 7,
  tree_charred_pines: 7,
  tree_palm_gulls: 7,
  creature_meadow_deer: 8,
  creature_marsh_turtles: 8,
  creature_steppe_ibex: 8,
  creature_woodland_fox: 8,
  settle_garden_hall: 9,
  settle_marsh_docks: 9,
  settle_palisade_camp: 9,
  settle_stone_bastion: 9,
  settle_hunter_outpost: 9,
  settle_smithy_hamlet: 9,
  legacy_windmill_festival: 10,
  legacy_stone_observatory: 10,
  legacy_temple: 10,
  legacy_excavation: 10,
  legacy_bell_tower: 10,
  legacy_tide_gate: 10,
};

function getAnchorForCue(
  cue: TerrariumFeedbackCue,
  outPos: THREE.Vector3,
): { radius: number; colorHex: string; priority: number } {
  if (cue.kind === 'milestone') {
    outPos.set(0, groundHeightAt(0, 0) + 0.14, 0);
    return { radius: 5.25, colorHex: '#f5c451', priority: 4 };
  }
  if (cue.kind === 'biome') {
    const bHex = cue.biomeId ? BIOME_DEFS[cue.biomeId].accentHex : '#7edbb0';
    outPos.set(0.3, groundHeightAt(0.3, 0.3) + 0.08, 0.3);
    return { radius: 4.85, colorHex: bHex, priority: 4 };
  }

  if (cue.kind === 'tend') {
    if (cue.action === 'moisture') {
      const mx = POND_CENTER_X * 0.75;
      const mz = POND_CENTER_Z * 0.75;
      outPos.set(mx, groundHeightAt(mx, mz) + 0.08, mz);
      return { radius: 3.1, colorHex: '#8fd3f4', priority: 1 };
    }
    if (cue.action === 'shelter') {
      outPos.set(-0.6, groundHeightAt(-0.6, -0.35) + 0.14, -0.35);
      return { radius: 3.65, colorHex: '#f5cb86', priority: 1 };
    }
    if (cue.action === 'soil') {
      outPos.set(-0.3, groundHeightAt(-0.3, 0.3) + 0.08, 0.3);
      return { radius: 3.35, colorHex: '#8ed6b5', priority: 1 };
    }
    // 'nurture' targets the currently developing slot area
    const targetSlot = cue.slot ?? 2;
    return getAnchorForSlot(targetSlot, outPos, '#7edbb0', 1);
  }

  const slot = cue.slot ?? 2;
  const color = cue.kind === 'steer' ? '#9fd9c4' : '#a3e8b5';
  const priority = cue.kind === 'emerge' ? 3 : 2;
  return getAnchorForSlot(slot, outPos, color, priority);
}

function getAnchorForSlot(
  slot: LayerSlot,
  outPos: THREE.Vector3,
  colorHex: string,
  priority: number,
): { radius: number; colorHex: string; priority: number } {
  switch (slot) {
    case 1:
    case 2:
      outPos.set(0, groundHeightAt(0, 0) + 0.07, 0);
      return { radius: 3.65, colorHex, priority };
    case 3:
      outPos.set(0.55, groundHeightAt(0.55, 0.35) + 0.07, 0.35);
      return { radius: 4.3, colorHex, priority };
    case 4:
      outPos.set(-0.35, groundHeightAt(-0.35, 0.35) + 0.08, 0.35);
      return { radius: 3.35, colorHex, priority };
    case 5:
      outPos.set(POND_CENTER_X, groundHeightAt(POND_CENTER_X, POND_CENTER_Z) + 0.09, POND_CENTER_Z);
      return { radius: 2.05, colorHex, priority };
    case 6:
      outPos.set(0.15, groundHeightAt(0.15, 0.15) + 0.42, 0.15);
      return { radius: 3.35, colorHex, priority };
    case 7:
      outPos.set(-0.4, groundHeightAt(-0.4, -0.3) + 0.35, -0.3);
      return { radius: 4.65, colorHex, priority };
    case 8:
      outPos.set(2.35, groundHeightAt(2.35, -0.85) + 0.12, -0.85);
      return { radius: 2.4, colorHex, priority };
    case 9:
      outPos.set(-0.6, groundHeightAt(-0.6, -0.4) + 0.12, -0.4);
      return { radius: 3.5, colorHex, priority };
    case 10:
    default:
      outPos.set(-2.75, groundHeightAt(-2.75, -2.05) + 0.2, -2.05);
      return { radius: 3.0, colorHex, priority };
  }
}

export function buildWorldLayers(
  islandGroup: THREE.Group,
  mats: AtollMaterialLibrary,
  initialLayer = 1,
  onFeedbackImpulse?: (strength: number, tiltX?: number, tiltZ?: number) => void,
): LayersController {
  const geometries: THREE.BufferGeometry[] = [];
  const localMaterials: THREE.Material[] = [];
  const trackGeo = <T extends THREE.BufferGeometry>(g: T): T => {
    geometries.push(g);
    return g;
  };

  const slotGroups: THREE.Group[] = Array.from({ length: 10 }, (_, idx) => {
    const g = new THREE.Group();
    g.name = `terrarium-slot-${idx + 1}`;
    g.visible = idx + 1 <= initialLayer;
    islandGroup.add(g);
    return g;
  });

  const layerProgress: number[] = Array.from({ length: 10 }, (_, i) =>
    i + 1 <= initialLayer ? 1 : 0,
  );

  const eco = buildEcologyModules(mats, trackGeo);
  const fauna = buildFaunaSettlementModules(mats, trackGeo);
  localMaterials.push(...fauna.localMaterials);
  fauna.primalCampGroup.visible = false;
  islandGroup.add(fauna.primalCampGroup);
  slotGroups[8].add(fauna.villageCommonsGroup);

  // Unmerged transparent 3D species observation spheres (never passed to mergeGroupByMaterial)
  const speciesTouchGroup = new THREE.Group();
  speciesTouchGroup.name = 'species-observation-targets';
  islandGroup.add(speciesTouchGroup);
  const speciesHitMat = new THREE.MeshBasicMaterial({
    transparent: true,
    opacity: 0,
    depthWrite: false,
    colorWrite: false,
  });
  localMaterials.push(speciesHitMat);
  const speciesHitEntries = SPECIES_CATALOG.map((sp) => {
    const rad = Math.max(0.42, (sp.worldAnchor.radius ?? 0.9) * 0.56);
    const mesh = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(rad, 6, 5)), speciesHitMat);
    const wy = groundHeightAt(sp.worldAnchor.x, sp.worldAnchor.z) + sp.worldAnchor.yOffset;
    mesh.position.set(sp.worldAnchor.x, wy, sp.worldAnchor.z);
    mesh.userData.speciesId = sp.id;
    speciesTouchGroup.add(mesh);
    return { def: sp, mesh, x: sp.worldAnchor.x, y: wy, z: sp.worldAnchor.z, radius: sp.worldAnchor.radius ?? 0.9 };
  });

  const allModules: Record<string, THREE.Group> = {
    ...eco.modules,
    ...fauna.modules,
  };

  // Pre-indexed parallel arrays for zero-allocation iteration in hot update()
  const moduleKeys: string[] = [];
  const moduleGroups: THREE.Group[] = [];
  for (const key in allModules) {
    const slot = MODULE_SLOTS[key];
    if (!slot) continue;
    const grp = allModules[key];
    grp.name = `module-${key}`;
    grp.visible = key === 'foundation_basalt';
    slotGroups[slot - 1].add(grp);
    moduleKeys.push(key);
    moduleGroups.push(grp);
  }

  // Two pooled PointLights shared across all settlements & landmarks (cuts shader light count from 8 -> 2)
  const pooledFireLight = new THREE.PointLight('#ff9f4d', 0, 6.5, 2);
  islandGroup.add(pooledFireLight);
  const pooledLanternLight = new THREE.PointLight('#ffbe70', 0, 6.4, 2);
  islandGroup.add(pooledLanternLight);

  // Pre-allocated Focal Highlight Rings & Pooled Motes (zero runtime allocation)
  const focalGroup = new THREE.Group();
  focalGroup.visible = false;
  islandGroup.add(focalGroup);

  const outerRingGeo = trackGeo(new THREE.RingGeometry(0.78, 0.94, 30));
  outerRingGeo.rotateX(-Math.PI / 2);
  const outerRingMat = new THREE.MeshBasicMaterial({
    color: '#7edbb0',
    transparent: true,
    opacity: 0,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  localMaterials.push(outerRingMat);
  const outerRingMesh = new THREE.Mesh(outerRingGeo, outerRingMat);
  focalGroup.add(outerRingMesh);

  const innerRingGeo = trackGeo(new THREE.RingGeometry(0.46, 0.55, 26));
  innerRingGeo.rotateX(-Math.PI / 2);
  const innerRingMat = new THREE.MeshBasicMaterial({
    color: '#ffffff',
    transparent: true,
    opacity: 0,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  localMaterials.push(innerRingMat);
  const innerRingMesh = new THREE.Mesh(innerRingGeo, innerRingMat);
  innerRingMesh.position.y = 0.015;
  focalGroup.add(innerRingMesh);

  const MOTE_POOL_COUNT = 16;
  const moteGeo = trackGeo(new THREE.SphereGeometry(0.036, 5, 4));
  const moteMat = new THREE.MeshBasicMaterial({
    color: '#9ee8c4',
    transparent: true,
    opacity: 0,
    depthWrite: false,
  });
  localMaterials.push(moteMat);
  const focalMotes = new THREE.InstancedMesh(moteGeo, moteMat, MOTE_POOL_COUNT);
  focalMotes.frustumCulled = false;
  focalMotes.visible = false;
  focalGroup.add(focalMotes);

  const moteSpecs = Array.from({ length: MOTE_POOL_COUNT }, (_, i) => {
    const angle = (i / MOTE_POOL_COUNT) * Math.PI * 2 + (i % 3) * 0.22;
    const radialFactor = 0.35 + ((i * 37) % 10) / 14;
    const speed = 0.65 + ((i * 19) % 7) * 0.09;
    return { angle, radialFactor, speed, phase: i * 0.42 };
  });
  _quatA.identity();

  let activeCuePriority = 0;
  let activeCueKind: TerrariumFeedbackCue['kind'] = 'tend';
  let activeCueAction: TendAction | undefined;
  let activeCueSlot: LayerSlot = 2;
  let cueRemaining = 0;
  let cueDuration = 1.15;
  let cueRadius = 2.0;
  const cueOrigin = new THREE.Vector3();

  // Distinct per-action transient surface pulses (decay smoothly to 0 in update)
  let tendMoisturePulse = 0;
  let tendShelterPulse = 0;
  let tendSoilPulse = 0;
  let tendNurturePulse = 0;

  const triggerFeedback = (cue: TerrariumFeedbackCue) => {
    if (onFeedbackImpulse) {
      if (cue.kind === 'biome') onFeedbackImpulse(0.55, 0.08, -0.05);
      else if (cue.kind === 'milestone') onFeedbackImpulse(0.42);
      else if (cue.kind === 'emerge') onFeedbackImpulse(0.35);
      else if (cue.kind === 'tend') {
        if (cue.action === 'moisture') {
          onFeedbackImpulse(0.16, -0.025, -0.04);
        } else if (cue.action === 'shelter') {
          onFeedbackImpulse(0.14, 0.045, 0.015);
        } else if (cue.action === 'soil') {
          onFeedbackImpulse(0.2, 0.02, -0.02);
        } else {
          onFeedbackImpulse(-0.22); // Gentle buoyant lift on Nurture
        }
      } else {
        onFeedbackImpulse(0.12);
      }
    }

    if (cue.kind === 'tend') {
      if (cue.action === 'moisture') tendMoisturePulse = 1.0;
      else if (cue.action === 'shelter') tendShelterPulse = 1.0;
      else if (cue.action === 'soil') tendSoilPulse = 1.0;
      else tendNurturePulse = 1.0;
    }

    const meta = getAnchorForCue(cue, _vec3B);
    // Avoid overlapping or downgrading a stronger emergence/biome ring in the same moment
    if (cueRemaining > 0.75 && meta.priority < activeCuePriority) {
      return;
    }
    activeCuePriority = meta.priority;
    activeCueKind = cue.kind;
    activeCueAction = cue.action;
    activeCueSlot = cue.slot ?? 2;
    cueOrigin.copy(_vec3B);
    cueRadius = meta.radius;
    cueDuration =
      cue.kind === 'biome'
        ? 1.45
        : cue.kind === 'emerge'
          ? 1.25
          : cue.kind === 'tend'
            ? 1.2
            : 0.95;
    cueRemaining = cueDuration;

    outerRingMat.color.set(meta.colorHex);
    if (cue.kind === 'tend' && cue.action === 'nurture') {
      moteMat.color.set('#f5de8e');
    } else if (cue.kind === 'tend' && cue.action === 'soil') {
      moteMat.color.set('#b8e69a');
    } else {
      moteMat.color.set(meta.colorHex);
    }
    focalGroup.position.copy(cueOrigin);
  };

  // Pooled Pond Rain Ripples (1 InstancedMesh draw call active during rain when Slot 3 water is visible)
  const RAIN_RIPPLE_COUNT = 4;
  const rainRippleGeo = trackGeo(new THREE.RingGeometry(0.14, 0.175, 18));
  rainRippleGeo.rotateX(-Math.PI / 2);
  const rainRippleMat = new THREE.MeshBasicMaterial({
    color: '#eef9ff',
    transparent: true,
    opacity: 0,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  localMaterials.push(rainRippleMat);
  const rainRipples = new THREE.InstancedMesh(rainRippleGeo, rainRippleMat, RAIN_RIPPLE_COUNT);
  rainRipples.frustumCulled = false;
  rainRipples.visible = false;
  slotGroups[2].add(rainRipples);
  const rainRippleSpecs = [
    { dx: -0.26, dz: 0.18, phase: 0.0 },
    { dx: 0.24, dz: -0.22, phase: 0.27 },
    { dx: -0.1, dz: -0.32, phase: 0.54 },
    { dx: 0.28, dz: 0.24, phase: 0.79 },
  ];
  const pondBaseRippleY = groundHeightAt(POND_CENTER_X, POND_CENTER_Z) + 0.088;
  const pondTapGeo = trackGeo(new THREE.CylinderGeometry(1.18, 1.18, 0.24, 14));
  const pondTapMat = new THREE.MeshBasicMaterial({
    transparent: true,
    opacity: 0,
    depthWrite: false,
  });
  localMaterials.push(pondTapMat);
  const pondTapMesh = new THREE.Mesh(pondTapGeo, pondTapMat);
  pondTapMesh.name = 'touch-pond-surface';
  pondTapMesh.position.set(POND_CENTER_X, pondBaseRippleY + 0.02, POND_CENTER_Z);
  pondTapMesh.userData.worldTouch = {
    id: 'slot-pond-surface',
    kind: 'water',
    moduleKey: 'slot_pond',
    label: 'Spring Pond',
    worldX: POND_CENTER_X,
    worldY: pondBaseRippleY + 0.02,
    worldZ: POND_CENTER_Z,
  } satisfies WorldTouchMeta;
  slotGroups[2].add(pondTapMesh);
  let lastPondScale = 1;

  // High-density Instanced Ambient Micro-Life (104 animated tiny bugs/fireflies in 2 draw calls)
  const microRng = createRng(5591);
  const SKIMMER_COUNT = 48;
  const UP_AXIS = new THREE.Vector3(0, 1, 0);
  const createSculptedSkimmerGeometry = (): THREE.BufferGeometry => {
    const parts: THREE.BufferGeometry[] = [];
    const carapace = new THREE.IcosahedronGeometry(0.017, 0);
    carapace.scale(0.92, 0.66, 1.32);
    carapace.translate(0, 0.008, -0.004);
    parts.push(carapace);

    const pronotum = new THREE.OctahedronGeometry(0.0105, 0);
    pronotum.scale(0.9, 0.7, 0.9);
    pronotum.translate(0, 0.0075, 0.014);
    parts.push(pronotum);

    const head = new THREE.IcosahedronGeometry(0.0068, 0);
    head.translate(0, 0.0065, 0.023);
    parts.push(head);

    const merged = mergeGeometries(parts, false);
    for (let i = 0; i < parts.length; i++) parts[i].dispose();
    return merged ?? new THREE.SphereGeometry(0.02, 5, 4);
  };
  const skimmerGeo = trackGeo(createSculptedSkimmerGeometry());
  const skimmerMat = new THREE.MeshStandardMaterial({
    color: '#ffffff',
    roughness: 0.62,
    metalness: 0.06,
    flatShading: true,
  });
  localMaterials.push(skimmerMat);
  const ambientSkimmers = new THREE.InstancedMesh(skimmerGeo, skimmerMat, SKIMMER_COUNT);
  ambientSkimmers.frustumCulled = false;
  ambientSkimmers.visible = initialLayer >= 4;
  slotGroups[3].add(ambientSkimmers);

  const skimmerSpecs: Array<{
    cx: number;
    cz: number;
    rx: number;
    rz: number;
    speed: number;
    phase: number;
    scale: number;
  }> = [];
  for (let i = 0; i < SKIMMER_COUNT; i++) {
    let sx = 0;
    let sz = 0;
    for (let a = 0; a < 20; a++) {
      const ang = microRng() * Math.PI * 2;
      const rad = Math.sqrt(microRng()) * (islandRadiusAt(ang) - 0.72);
      const tx = Math.cos(ang) * rad;
      const tz = Math.sin(ang) * rad;
      if (distanceToPond(tx, tz) > POND_RADIUS + 0.28) {
        sx = tx;
        sz = tz;
        break;
      }
    }
    skimmerSpecs.push({
      cx: sx,
      cz: sz,
      rx: 0.14 + microRng() * 0.26,
      rz: 0.14 + microRng() * 0.24,
      speed: 0.85 + microRng() * 1.15,
      phase: microRng() * Math.PI * 2,
      scale: 0.75 + microRng() * 0.6,
    });
  }

  const SWARMER_COUNT = 56;
  const swarmerGeo = trackGeo(new THREE.OctahedronGeometry(0.02, 0));
  const swarmerMat = new THREE.MeshBasicMaterial({
    color: '#ffffff',
    transparent: true,
    opacity: 0.85,
    depthWrite: false,
  });
  localMaterials.push(swarmerMat);
  const ambientSwarmers = new THREE.InstancedMesh(swarmerGeo, swarmerMat, SWARMER_COUNT);
  ambientSwarmers.frustumCulled = false;
  ambientSwarmers.visible = initialLayer >= 5;
  slotGroups[4].add(ambientSwarmers);

  const swarmerSpecs: Array<{
    cx: number;
    cz: number;
    baseH: number;
    rx: number;
    rz: number;
    speed: number;
    phase: number;
    scale: number;
  }> = [];
  for (let i = 0; i < SWARMER_COUNT; i++) {
    const ang = microRng() * Math.PI * 2;
    const rad = Math.sqrt(microRng()) * (islandRadiusAt(ang) - 0.65);
    const cx = Math.cos(ang) * rad;
    const cz = Math.sin(ang) * rad;
    swarmerSpecs.push({
      cx,
      cz,
      baseH: groundHeightAt(cx, cz) + 0.28 + microRng() * 1.15,
      rx: 0.22 + microRng() * 0.42,
      rz: 0.22 + microRng() * 0.42,
      speed: 1.05 + microRng() * 1.15,
      phase: microRng() * Math.PI * 2,
      scale: 0.65 + microRng() * 0.65,
    });
  }

  let cachedMicroPaletteKey = '';
  const SKIMMER_PALETTES: Record<BiomeId, [string, string, string]> = {
    temperate_grove: ['#e6726e', '#f5cb5c', '#53685c'],
    coastal_marsh: ['#e8c49a', '#6bc2c9', '#f08b78'],
    volcanic_ashland: ['#ff7d47', '#4f4a52', '#d9915b'],
    dry_steppe: ['#c79b52', '#708a62', '#d97e48'],
    fungal_hollow: ['#b39cf2', '#7ce6c8', '#f09cb4'],
  };
  const SWARMER_PALETTES_DAY: Record<BiomeId, [string, string]> = {
    temperate_grove: ['#fff09c', '#ffffff'],
    coastal_marsh: ['#d8f7ff', '#e8f5c8'],
    volcanic_ashland: ['#ffa96b', '#e8d7d0'],
    dry_steppe: ['#ffdf8e', '#f5e8c6'],
    fungal_hollow: ['#b5ffe0', '#e3c4ff'],
  };
  const SWARMER_PALETTES_NIGHT: Record<BiomeId, [string, string]> = {
    temperate_grove: ['#ffe875', '#b9ff9c'],
    coastal_marsh: ['#9ff7eb', '#d8f59c'],
    volcanic_ashland: ['#ff7a42', '#ffd185'],
    dry_steppe: ['#ffd67a', '#ffad70'],
    fungal_hollow: ['#85ffd6', '#d89eff'],
  };

  // Cached per-slot selection strings & village pod list to skip visibility traversal on unchanged frames
  const prevSelectedBySlot: Array<string | undefined> = new Array(10).fill(undefined);
  const activeVisualSet = new Set<string>();
  let prevVillageBuilds: VillageBuildId[] | null = null;
  const activePodSet = new Set<VillageBuildId>();
  const allPodKeys = Object.keys(fauna.villageBuildPods) as VillageBuildId[];
  const allBiomeDecorKeys = Object.keys(fauna.biomeVillageDecor) as BiomeId[];
  const podProgress: Record<VillageBuildId, number> = {
    cottages: 0,
    campfire: 0,
    hunting_tents: 0,
    anvil: 0,
    stable: 0,
    market_stall: 0,
    reed_docks: 0,
    herb_gardens: 0,
    bell_tower: 0,
    moss_library: 0,
    tide_gate: 0,
  };
  const prevTargetFlags = Array.from({ length: 10 }, (_, i) => i + 1 <= initialLayer);
  const pulseRemaining = new Array<number>(10).fill(0);
  let bellChimeImpulse = 0;
  let lastTintKey = '';
  const tintTmp = new THREE.Color();

  const WM_SOIL_BY_BIOME: Record<BiomeId, THREE.Color> = {
    temperate_grove: new THREE.Color('#7d624d'),
    coastal_marsh: new THREE.Color('#8e8c74'),
    volcanic_ashland: new THREE.Color('#63585c'),
    dry_steppe: new THREE.Color('#b38b5f'),
    fungal_hollow: new THREE.Color('#5d7d74'),
  };
  const WM_CROP_A_BY_BIOME: Record<BiomeId, THREE.Color> = {
    temperate_grove: new THREE.Color('#e8c468'),
    coastal_marsh: new THREE.Color('#9ed9b6'),
    volcanic_ashland: new THREE.Color('#e09b6c'),
    dry_steppe: new THREE.Color('#ebd28a'),
    fungal_hollow: new THREE.Color('#a8decb'),
  };
  const WM_CROP_B_BY_BIOME: Record<BiomeId, THREE.Color> = {
    temperate_grove: new THREE.Color('#94d4a2'),
    coastal_marsh: new THREE.Color('#e6b8c4'),
    volcanic_ashland: new THREE.Color('#88a391'),
    dry_steppe: new THREE.Color('#a8b578'),
    fungal_hollow: new THREE.Color('#c3b1e8'),
  };
  const WM_BED_BY_BIOME: Record<BiomeId, THREE.Color> = {
    temperate_grove: new THREE.Color('#7d9692'),
    coastal_marsh: new THREE.Color('#aebcb8'),
    volcanic_ashland: new THREE.Color('#5c5963'),
    dry_steppe: new THREE.Color('#c2986e'),
    fungal_hollow: new THREE.Color('#6c788a'),
  };
  const WM_WATER_BY_BIOME: Record<BiomeId, THREE.Color> = {
    temperate_grove: new THREE.Color('#7cd4dc'),
    coastal_marsh: new THREE.Color('#74dcd6'),
    volcanic_ashland: new THREE.Color('#7ac7bc'),
    dry_steppe: new THREE.Color('#76d8d4'),
    fungal_hollow: new THREE.Color('#86cfd9'),
  };

  const triggerBellChime = () => {
    bellChimeImpulse = 1.0;
  };

  // Light Touch World Interaction State (zero per-frame GC, pooled InstancedMesh chimney smoke)
  const tentFlutterTimers = new Float32Array(fauna.tentActors.length);
  const villagerReactTimers = new Float32Array(fauna.villagers.length);
  const buildingBounceTimers = new Float32Array(fauna.buildingActors.length);
  let fireStokeImpulse = 0;
  let windmillGustImpulse = 0;
  let observatorySpinImpulse = 0;
  let templePulseImpulse = 0;
  let excavationPulseImpulse = 0;
  let waterRippleImpulse = 0;

  const TAP_SMOKE_POOL = 42;
  const tapSmokeGeo = new THREE.IcosahedronGeometry(0.088, 0);
  geometries.push(tapSmokeGeo);
  const tapSmokeMesh = new THREE.InstancedMesh(tapSmokeGeo, mats.smoke, TAP_SMOKE_POOL);
  tapSmokeMesh.frustumCulled = false;
  tapSmokeMesh.count = 0;
  tapSmokeMesh.visible = false;
  islandGroup.add(tapSmokeMesh);

  interface TapSmokeParticle {
    active: boolean;
    x: number;
    y: number;
    z: number;
    vx: number;
    vy: number;
    vz: number;
    age: number;
    life: number;
    scale: number;
  }
  const tapSmokePool: TapSmokeParticle[] = Array.from({ length: TAP_SMOKE_POOL }, () => ({
    active: false,
    x: 0,
    y: 0,
    z: 0,
    vx: 0,
    vy: 0,
    vz: 0,
    age: 0,
    life: 1.8,
    scale: 1,
  }));
  let tapSmokeCursor = 0;

  const spawnTapSmokeBurst = (
    wx: number,
    wy: number,
    wz: number,
    count: number,
    baseScale = 1.0,
    riseSpeed = 0.62,
  ) => {
    for (let i = 0; i < count; i++) {
      const p = tapSmokePool[tapSmokeCursor];
      tapSmokeCursor = (tapSmokeCursor + 1) % TAP_SMOKE_POOL;
      const spreadAng = (i / Math.max(1, count)) * Math.PI * 2 + Math.random() * 0.6;
      const spreadR = 0.02 + Math.random() * 0.05;
      p.active = true;
      p.x = wx + Math.cos(spreadAng) * spreadR;
      p.y = wy + i * 0.055;
      p.z = wz + Math.sin(spreadAng) * spreadR;
      p.vx = Math.cos(spreadAng) * 0.085;
      p.vy = riseSpeed * (0.85 + Math.random() * 0.35);
      p.vz = Math.sin(spreadAng) * 0.085;
      p.age = -i * 0.055;
      p.life = 1.45 + Math.random() * 0.45;
      p.scale = baseScale * (0.85 + Math.random() * 0.35);
    }
  };

  let lastSpeciesPivotId: PrimaryPivotId = 'temperate_grove';
  let lastSpeciesLayer: LayerSlot = initialLayer as LayerSlot;
  let lastSpeciesGrowthPct = 0;
  const activeSpeciesTouchTargets: THREE.Mesh[] = [];
  const getSpeciesTouchTargets = (): THREE.Mesh[] => {
    activeSpeciesTouchTargets.length = 0;
    for (let i = 0; i < speciesHitEntries.length; i++) {
      const entry = speciesHitEntries[i];
      if (
        isSpeciesActiveOnIsland(
          entry.def,
          lastSpeciesPivotId,
          lastSpeciesLayer,
          lastSpeciesGrowthPct,
        )
      ) {
        activeSpeciesTouchTargets.push(entry.mesh);
      }
    }
    return activeSpeciesTouchTargets;
  };

  const triggerSpeciesSpotCue = (speciesId: string) => {
    for (let i = 0; i < speciesHitEntries.length; i++) {
      const entry = speciesHitEntries[i];
      if (entry.def.id !== speciesId) continue;
      cueOrigin.set(entry.x, entry.y, entry.z);
      cueDuration = 1.45;
      cueRemaining = 1.45;
      activeCuePriority = 3;
      activeCueKind = 'milestone';
      activeCueAction = undefined;
      cueRadius = Math.max(0.75, entry.radius * 0.95);
      outerRingMat.color.set('#f5cb5c');
      innerRingMat.color.set('#ffffff');
      moteMat.color.set('#f5cb5c');
      focalGroup.position.copy(cueOrigin);
      focalGroup.visible = true;
      outerRingMesh.scale.setScalar(cueRadius);
      innerRingMesh.scale.setScalar(cueRadius * 0.56);
      onFeedbackImpulse?.(0.14);
      break;
    }
  };

  const activeWorldTouchTargets: THREE.Mesh[] = [];
  const getWorldTouchTargets = (): THREE.Mesh[] => {
    activeWorldTouchTargets.length = 0;
    if (slotGroups[2].visible && layerProgress[2] >= 0.35 && lastPondScale > 0.32) {
      activeWorldTouchTargets.push(pondTapMesh);
    }
    const entries = fauna.worldTouchTargets;
    for (let i = 0; i < entries.length; i++) {
      const entry = entries[i];
      const modKey = entry.meta.moduleKey;
      if (modKey === 'primal_camp') {
        if (!fauna.primalCampGroup.visible) continue;
        activeWorldTouchTargets.push(entry.mesh);
        continue;
      }
      const slotIdx = modKey === 'village_commons' ? 8 : (MODULE_SLOTS[modKey] ?? 9) - 1;
      if (!slotGroups[slotIdx] || !slotGroups[slotIdx].visible || layerProgress[slotIdx] < 0.35) {
        continue;
      }
      if (modKey === 'village_commons') {
        if (!fauna.villageCommonsGroup.visible) continue;
        if (entry.meta.podId && (!fauna.villageBuildPods[entry.meta.podId].visible || podProgress[entry.meta.podId] < 0.35)) {
          continue;
        }
      } else {
        const mod = allModules[modKey];
        if (!mod || !mod.visible) continue;
      }
      activeWorldTouchTargets.push(entry.mesh);
    }
    return activeWorldTouchTargets;
  };

  const triggerWorldTouch = (meta: WorldTouchMeta) => {
    if (meta.tentIndex !== undefined && meta.tentIndex >= 0 && meta.tentIndex < tentFlutterTimers.length) {
      tentFlutterTimers[meta.tentIndex] = 1.0;
    }
    if (meta.villagerIndex !== undefined && meta.villagerIndex >= 0 && meta.villagerIndex < villagerReactTimers.length) {
      villagerReactTimers[meta.villagerIndex] = 1.35;
    }
    if (meta.buildingIndex !== undefined && meta.buildingIndex >= 0 && meta.buildingIndex < buildingBounceTimers.length) {
      buildingBounceTimers[meta.buildingIndex] = 1.0;
    }

    if (meta.kind === 'chimney') {
      spawnTapSmokeBurst(meta.worldX, meta.worldY, meta.worldZ, 8, 1.08, 0.68);
    } else if (meta.kind === 'anvil') {
      fireStokeImpulse = 1.0;
      spawnTapSmokeBurst(meta.worldX, meta.worldY, meta.worldZ, 7, 0.98, 0.72);
    } else if (meta.kind === 'campfire') {
      fireStokeImpulse = 1.0;
      spawnTapSmokeBurst(meta.worldX, meta.worldY + 0.12, meta.worldZ, 6, 0.92, 0.78);
    } else if (meta.kind === 'building') {
      if (meta.podId === 'reed_docks') {
        spawnTapSmokeBurst(meta.worldX, meta.worldY + 0.42, meta.worldZ, 5, 0.85, 0.56);
      }
    } else if (meta.kind === 'bell') {
      bellChimeImpulse = 1.0;
    } else if (meta.kind === 'windmill') {
      windmillGustImpulse = 1.0;
    } else if (meta.kind === 'temple') {
      templePulseImpulse = 1.0;
    } else if (meta.kind === 'monolith') {
      excavationPulseImpulse = 1.0;
    } else if (meta.kind === 'water') {
      waterRippleImpulse = 1.0;
    } else if (meta.kind === 'observatory') {
      observatorySpinImpulse = 1.0;
    }
  };

  const getObservatoryTapTarget = (): THREE.Mesh | null => {
    if (
      fauna.observatoryTapTarget &&
      slotGroups[9].visible &&
      allModules['legacy_stone_observatory']?.visible
    ) {
      return fauna.observatoryTapTarget;
    }
    return null;
  };

  const microLife = createMicroLifeSystem(islandGroup, trackGeo);

  const update = (
    targetLayer: number,
    selectedOptions: Partial<Record<LayerSlot, string>>,
    villageBuilds: readonly VillageBuildId[],
    biomeId: BiomeId | null,
    elapsed: number,
    delta: number,
    nightAmount: number,
    rainFactor: number,
    breezeFactor: number,
    droughtFactor: number,
    reducedMotion: boolean,
    vitalityFactor = 1.0,
    starryNightFactor = 0,
    lodState?: CameraLodState,
    nowMs: number = Date.now(),
    overrideHours: number | null = null,
    conditions?: ConditionSnapshot,
    revealedExcavationIds: readonly string[] = [],
    primaryPivotId?: PrimaryPivotId,
    growthPct?: number,
    primalSettlementActive?: boolean,
  ) => {
    lastSpeciesPivotId = primaryPivotId ?? biomeId ?? 'temperate_grove';
    lastSpeciesLayer = Math.max(1, Math.min(10, Math.round(targetLayer))) as LayerSlot;
    lastSpeciesGrowthPct =
      typeof growthPct === 'number'
        ? growthPct
        : targetLayer >= 10
          ? 100
          : targetLayer >= 9
            ? 80
            : targetLayer >= 7
              ? 55
              : targetLayer * 5;
    fauna.primalCampGroup.visible =
      Boolean(primalSettlementActive) && targetLayer >= 7 && targetLayer < 9 && layerProgress[6] > 0.25;
    fauna.roofFinchesGroup.visible =
      slotGroups[8].visible && lastSpeciesGrowthPct >= 78;
    const dt = Math.min(delta, 0.08);
    const animAmp = reducedMotion ? 0 : 1.0;
    const particleDensity = lodState ? lodState.particleDensity : 1.0;
    const insectDensity = lodState ? lodState.insectDensity : 1.0;
    const microFade = lodState ? lodState.microFade : 0;
    const microCutawayFade = lodState ? lodState.microCutawayFade : 0;
    const creatureAmp = reducedMotion ? 0 : (lodState ? lodState.creatureMotionScale : 1.0);
    const clampedVitality = THREE.MathUtils.clamp(vitalityFactor, 0.28, 1.0);
    if (bellChimeImpulse > 0) {
      bellChimeImpulse = Math.max(0, bellChimeImpulse - dt * 0.24);
    }
    if (fireStokeImpulse > 0) fireStokeImpulse = Math.max(0, fireStokeImpulse - dt * 0.55);
    if (windmillGustImpulse > 0) windmillGustImpulse = Math.max(0, windmillGustImpulse - dt * 0.38);
    if (observatorySpinImpulse > 0) observatorySpinImpulse = Math.max(0, observatorySpinImpulse - dt * 0.42);
    if (templePulseImpulse > 0) templePulseImpulse = Math.max(0, templePulseImpulse - dt * 0.48);
    if (excavationPulseImpulse > 0) excavationPulseImpulse = Math.max(0, excavationPulseImpulse - dt * 0.46);
    if (waterRippleImpulse > 0) waterRippleImpulse = Math.max(0, waterRippleImpulse - dt * 0.52);

    if (tendMoisturePulse > 0) tendMoisturePulse = Math.max(0, tendMoisturePulse - dt * 0.72);
    if (tendShelterPulse > 0) tendShelterPulse = Math.max(0, tendShelterPulse - dt * 0.68);
    if (tendSoilPulse > 0) tendSoilPulse = Math.max(0, tendSoilPulse - dt * 0.72);
    if (tendNurturePulse > 0) tendNurturePulse = Math.max(0, tendNurturePulse - dt * 0.76);

    // 1. Dirty-checked module visibility toggle (zero allocations when selectedOptions unchanged)
    let optionsChanged = false;
    for (let s = 1; s <= 10; s++) {
      const slot = s as LayerSlot;
      const nextId = selectedOptions[slot];
      if (prevSelectedBySlot[s - 1] !== nextId) {
        prevSelectedBySlot[s - 1] = nextId;
        optionsChanged = true;
      }
    }
    if (optionsChanged) {
      activeVisualSet.clear();
      const foundationOpt = getOptionById(prevSelectedBySlot[0]);
      activeVisualSet.add(foundationOpt ? foundationOpt.visualModuleId : 'foundation_basalt');
      for (let s = 2; s <= 10; s++) {
        const opt = getOptionById(prevSelectedBySlot[s - 1]);
        if (opt) {
          activeVisualSet.add(opt.visualModuleId);
        }
      }
      for (let i = 0; i < moduleKeys.length; i++) {
        moduleGroups[i].visible = activeVisualSet.has(moduleKeys[i]);
      }
    }

    // 1a. Dirty-checked modular village build pods + smooth emergence/retraction
    let buildsChanged = prevVillageBuilds === null || prevVillageBuilds.length !== villageBuilds.length;
    if (!buildsChanged && prevVillageBuilds !== null) {
      for (let i = 0; i < villageBuilds.length; i++) {
        if (prevVillageBuilds[i] !== villageBuilds[i]) {
          buildsChanged = true;
          break;
        }
      }
    }
    if (buildsChanged) {
      const isInitialBuildSync = prevVillageBuilds === null;
      prevVillageBuilds = villageBuilds.slice();
      activePodSet.clear();
      for (let i = 0; i < villageBuilds.length; i++) {
        activePodSet.add(villageBuilds[i]);
      }
      if (isInitialBuildSync) {
        for (let i = 0; i < allPodKeys.length; i++) {
          const podKey = allPodKeys[i];
          const isActive = activePodSet.has(podKey);
          podProgress[podKey] = isActive ? 1 : 0;
          fauna.villageBuildPods[podKey].visible = isActive;
          fauna.villageBuildPods[podKey].scale.setScalar(1);
          fauna.villageBuildPods[podKey].position.y = 0;
        }
      }
    }

    if (slotGroups[8].visible) {
      for (let i = 0; i < allPodKeys.length; i++) {
        const podKey = allPodKeys[i];
        const target = activePodSet.has(podKey) ? 1 : 0;
        const cur = podProgress[podKey];
        if (Math.abs(cur - target) > 0.002) {
          const next = reducedMotion ? target : THREE.MathUtils.damp(cur, target, 7.5, dt);
          podProgress[podKey] = Math.abs(next - target) < 0.004 ? target : next;
          const p = podProgress[podKey];
          const grp = fauna.villageBuildPods[podKey];
          grp.visible = p > 0.008;
          if (grp.visible) {
            const sc = target === 1 ? easeOutBack(p) : easeOutCubic(p);
            grp.scale.setScalar(Math.max(0.001, sc));
            grp.position.y = (1 - easeOutCubic(p)) * -0.14;
          }
        }
      }
    }

    const moistVal = conditions?.moisture ?? 65;
    const fertVal = conditions?.fertility ?? 65;
    const droughtThresh = getBiomeDroughtThreshold(biomeId);
    const visualDroughtFactor = THREE.MathUtils.clamp(
      droughtFactor *
        (biomeId === 'dry_steppe'
          ? 0.58
          : biomeId === 'volcanic_ashland'
            ? 0.72
            : biomeId === 'coastal_marsh'
              ? 1.15
              : 1.0),
      0,
      1,
    );
    const moistComfort = THREE.MathUtils.clamp((moistVal - droughtThresh) / 48, -0.35, 1);
    const floraLushY =
      THREE.MathUtils.clamp(
        0.96 + moistComfort * 0.055 + ((fertVal - 50) / 100) * 0.05 - visualDroughtFactor * 0.08,
        0.88,
        1.07,
      );

    // Smooth per-slot emergence & pulse
    let highestNewSlot: LayerSlot | null = null;
    for (let i = 0; i < 10; i++) {
      const active = i + 1 <= targetLayer;
      if (active && !prevTargetFlags[i]) {
        pulseRemaining[i] = 1.65;
        highestNewSlot = (i + 1) as LayerSlot;
      }
      prevTargetFlags[i] = active;
      if (pulseRemaining[i] > 0) {
        pulseRemaining[i] = Math.max(0, pulseRemaining[i] - dt);
      }

      const target = active ? 1 : 0;
      layerProgress[i] = THREE.MathUtils.damp(layerProgress[i], target, 5.2, dt);
      const p = layerProgress[i];

      const grp = slotGroups[i];
      if (i > 0) {
        grp.visible = p > 0.004;
        if (grp.visible) {
          const baseScale = target === 1 ? easeOutBack(p) : easeOutCubic(p);
          const pulseBump =
            pulseRemaining[i] > 0 && !reducedMotion
              ? Math.sin((1 - pulseRemaining[i] / 1.65) * Math.PI) * 0.05
              : 0;
          const nurtureSwell =
            tendNurturePulse > 0 && !reducedMotion && i + 1 === Math.max(1, Math.min(targetLayer, activeCueSlot))
              ? Math.sin(tendNurturePulse * Math.PI) * 0.028
              : 0;
          const sc = Math.max(0.001, baseScale + pulseBump + nurtureSwell);
          if (i === 3) {
            grp.scale.set(sc, sc * floraLushY, sc);
          } else {
            grp.scale.setScalar(sc);
          }
          grp.position.y = (1 - easeOutCubic(p)) * -0.22;
        }
      }
    }

    if (slotGroups[8].visible) {
      const biomeVis = biomeId !== null && layerProgress[2] > 0.28;
      for (let i = 0; i < allBiomeDecorKeys.length; i++) {
        const bid = allBiomeDecorKeys[i];
        fauna.biomeVillageDecor[bid].visible = biomeVis && bid === biomeId;
      }
    }

    if (highestNewSlot !== null) {
      if (highestNewSlot === 3) {
        triggerFeedback({ kind: 'biome', slot: 3, biomeId });
      } else {
        triggerFeedback({ kind: 'emerge', slot: highestNewSlot });
      }
    }

    // 1b. Update pooled Focal Highlight Rings & Action-Specific Motes
    if (cueRemaining > 0) {
      cueRemaining = Math.max(0, cueRemaining - dt);
      const t = 1 - cueRemaining / Math.max(0.01, cueDuration);
      const fadeEnvelope = Math.sin(t * Math.PI);

      focalGroup.visible = cueRemaining > 0.001;
      if (reducedMotion) {
        outerRingMesh.scale.setScalar(cueRadius);
        outerRingMat.opacity = fadeEnvelope * 0.42;
        innerRingMesh.visible = false;
        focalMotes.visible = false;
      } else if (activeCueKind === 'tend' && activeCueAction === 'moisture') {
        // Mist: expanding water ripple rings + falling dewy droplets
        const ringExpand = 0.38 + easeOutCubic(t) * 0.85;
        outerRingMesh.scale.setScalar(cueRadius * ringExpand);
        outerRingMat.opacity = fadeEnvelope * 0.56;

        innerRingMesh.visible = true;
        const innerT = Math.max(0, (t - 0.16) / 0.84);
        innerRingMesh.scale.setScalar(cueRadius * (0.28 + easeOutCubic(innerT) * 0.72));
        innerRingMesh.position.y = 0.02;
        innerRingMat.opacity = Math.sin(innerT * Math.PI) * 0.44;

        focalMotes.visible = true;
        moteMat.opacity = fadeEnvelope * 0.82;
        for (let m = 0; m < MOTE_POOL_COUNT; m++) {
          const spec = moteSpecs[m];
          const fallProg = (t * (0.85 + spec.speed * 0.25) + spec.phase * 0.12) % 1;
          const rad = cueRadius * spec.radialFactor * 0.88;
          const angle = spec.angle;
          const dropY = (1 - fallProg) * 1.42 + 0.03;
          const s = Math.max(0.05, fadeEnvelope * (0.85 + 0.2 * Math.sin(spec.phase)));
          _vec3A.set(Math.cos(angle) * rad, dropY, Math.sin(angle) * rad);
          _vec3B.set(s * 0.58, s * 1.85, s * 0.58);
          _mat4A.compose(_vec3A, _quatA, _vec3B);
          focalMotes.setMatrixAt(m, _mat4A);
        }
        focalMotes.instanceMatrix.needsUpdate = true;
      } else if (activeCueKind === 'tend' && activeCueAction === 'shelter') {
        // Shelter: calm settling canopy windbreak halo + golden motes drifting gently inward
        const settleScale = 1.08 - easeOutCubic(t) * 0.22;
        outerRingMesh.scale.setScalar(cueRadius * settleScale);
        outerRingMat.opacity = fadeEnvelope * 0.48;

        innerRingMesh.visible = true;
        innerRingMesh.scale.setScalar(cueRadius * (0.82 - easeOutCubic(t) * 0.24));
        innerRingMesh.position.y = 0.48 - easeOutCubic(t) * 0.34;
        innerRingMat.opacity = fadeEnvelope * 0.36;

        focalMotes.visible = true;
        moteMat.opacity = fadeEnvelope * 0.74;
        for (let m = 0; m < MOTE_POOL_COUNT; m++) {
          const spec = moteSpecs[m];
          const rad = cueRadius * spec.radialFactor * (1.05 - easeOutCubic(t) * 0.45);
          const angle = spec.angle + t * 0.65;
          const hoverY = 0.38 - easeOutCubic(t) * 0.22 + Math.sin(elapsed * 2.2 + spec.phase) * 0.04;
          const s = Math.max(0.05, fadeEnvelope * 0.92);
          _vec3A.set(Math.cos(angle) * rad, hoverY, Math.sin(angle) * rad);
          _vec3B.set(s * 1.15, s * 0.78, s * 1.15);
          _mat4A.compose(_vec3A, _quatA, _vec3B);
          focalMotes.setMatrixAt(m, _mat4A);
        }
        focalMotes.instanceMatrix.needsUpdate = true;
      } else if (activeCueKind === 'tend' && activeCueAction === 'soil') {
        // Soil: gentle earth bloom + rising humus & moss-gold granules
        const bloom = 0.48 + easeOutCubic(t) * 0.62;
        outerRingMesh.scale.setScalar(cueRadius * bloom);
        outerRingMat.opacity = fadeEnvelope * 0.5;

        innerRingMesh.visible = true;
        innerRingMesh.scale.setScalar(cueRadius * (0.35 + easeOutCubic(t) * 0.5));
        innerRingMesh.position.y = 0.015;
        innerRingMat.opacity = fadeEnvelope * 0.34;

        focalMotes.visible = true;
        moteMat.opacity = fadeEnvelope * 0.85;
        for (let m = 0; m < MOTE_POOL_COUNT; m++) {
          const spec = moteSpecs[m];
          const rad = cueRadius * spec.radialFactor * (0.65 + t * 0.24);
          const angle = spec.angle + t * 0.18;
          const sproutArc = Math.sin(t * Math.PI) * (0.32 + spec.speed * 0.28);
          const s = Math.max(0.06, fadeEnvelope * (0.9 + 0.25 * Math.sin(spec.phase)));
          _vec3A.set(Math.cos(angle) * rad, Math.max(0.02, sproutArc), Math.sin(angle) * rad);
          _vec3B.set(s * 1.1, s * 1.1, s * 1.1);
          _mat4A.compose(_vec3A, _quatA, _vec3B);
          focalMotes.setMatrixAt(m, _mat4A);
        }
        focalMotes.instanceMatrix.needsUpdate = true;
      } else if (activeCueKind === 'tend' && activeCueAction === 'nurture') {
        // Nurture: luminous helical ascension centered on developing layer slot
        const ringExpand = 0.45 + easeOutCubic(t) * 0.68;
        outerRingMesh.scale.setScalar(cueRadius * ringExpand);
        outerRingMat.opacity = fadeEnvelope * 0.54;

        innerRingMesh.visible = true;
        innerRingMesh.scale.setScalar(cueRadius * (0.42 + t * 0.48));
        innerRingMesh.position.y = 0.04 + t * 0.32;
        innerRingMat.opacity = fadeEnvelope * 0.42;

        focalMotes.visible = true;
        moteMat.opacity = fadeEnvelope * 0.88;
        for (let m = 0; m < MOTE_POOL_COUNT; m++) {
          const spec = moteSpecs[m];
          const helixR = cueRadius * (0.38 + spec.radialFactor * 0.48) * (1 - t * 0.32);
          const angle = spec.angle + t * 2.15;
          const rise = 0.06 + easeOutCubic(t) * (0.9 + spec.speed * 0.42);
          const s = Math.max(0.05, fadeEnvelope * (0.95 + 0.3 * Math.sin(elapsed * 5 + spec.phase)));
          _vec3A.set(Math.cos(angle) * helixR, rise, Math.sin(angle) * helixR);
          _vec3B.set(s, s, s);
          _mat4A.compose(_vec3A, _quatA, _vec3B);
          focalMotes.setMatrixAt(m, _mat4A);
        }
        focalMotes.instanceMatrix.needsUpdate = true;
      } else {
        const ringExpand = 0.55 + easeOutCubic(t) * 0.65;
        outerRingMesh.scale.setScalar(cueRadius * ringExpand);
        outerRingMat.opacity = fadeEnvelope * 0.52;

        innerRingMesh.visible = true;
        innerRingMesh.scale.setScalar(cueRadius * (0.45 + t * 0.55));
        innerRingMesh.position.y = 0.02 + t * 0.18;
        innerRingMat.opacity = fadeEnvelope * 0.38;

        focalMotes.visible = true;
        moteMat.opacity = fadeEnvelope * 0.78;
        for (let m = 0; m < MOTE_POOL_COUNT; m++) {
          const spec = moteSpecs[m];
          const rad = cueRadius * spec.radialFactor * (0.75 + t * 0.32);
          const angle = spec.angle + t * 0.45;
          const rise = t * (0.7 + spec.speed * 0.45);
          const mx = Math.cos(angle) * rad;
          const mz = Math.sin(angle) * rad;
          const s = Math.max(0.05, fadeEnvelope * (0.85 + 0.25 * Math.sin(elapsed * 4 + spec.phase)));
          _vec3A.set(mx, rise, mz);
          _vec3B.set(s, s, s);
          _mat4A.compose(_vec3A, _quatA, _vec3B);
          focalMotes.setMatrixAt(m, _mat4A);
        }
        focalMotes.instanceMatrix.needsUpdate = true;
      }
    } else if (focalGroup.visible) {
      focalGroup.visible = false;
      focalMotes.visible = false;
      activeCuePriority = 0;
    }

    // 2. Dirty-checked soil, cliff & foliage palette transitions across Layer 1-2 + 5 Biomes + Drought + Tend Pulses
    const greenFactor = THREE.MathUtils.clamp(layerProgress[1], 0, 1);
    const biomeFactor = THREE.MathUtils.clamp(layerProgress[2], 0, 1);
    const foundationChoice = selectedOptions[1] ?? 'foundation_basalt';
    const soilChoice = selectedOptions[2] ?? 'soil_loam';
    const mPulseQ = tendMoisturePulse > 0.005 ? Math.round(tendMoisturePulse * 90) : 0;
    const sPulseQ = tendShelterPulse > 0.005 ? Math.round(tendShelterPulse * 90) : 0;
    const fPulseQ = tendSoilPulse > 0.005 ? Math.round(tendSoilPulse * 90) : 0;
    const tintKey = `${foundationChoice}|${soilChoice}|${biomeId ?? 'none'}|${Math.round(greenFactor * 240)}|${Math.round(biomeFactor * 240)}|${Math.round(visualDroughtFactor * 240)}|${mPulseQ}|${sPulseQ}|${fPulseQ}`;
    if (tintKey !== lastTintKey) {
      lastTintKey = tintKey;
      const basePal = BIOME_PALETTES.temperate_grove;
      const targetPal = BIOME_PALETTES[biomeId ?? 'temperate_grove'];

      const earlySoilTarget =
        soilChoice === 'soil_peat'
          ? SOIL_PEAT_TINT
          : soilChoice === 'soil_mineral_ash'
            ? SOIL_MINERAL_ASH_TINT
            : SOIL_LOAM_TINT;
      _colorB.copy(earlySoilTarget);
      if (biomeId === 'temperate_grove') _colorB.lerp(TEMPERATE_SOIL_COLOR, biomeFactor);
      else if (biomeId === 'coastal_marsh') _colorB.lerp(MARSH_SOIL_COLOR, biomeFactor);
      else if (biomeId === 'volcanic_ashland') _colorB.lerp(ASHLAND_SOIL_COLOR, biomeFactor);
      else if (biomeId === 'dry_steppe') _colorB.lerp(STEPPE_SOIL_COLOR, biomeFactor);
      else if (biomeId === 'fungal_hollow') _colorB.lerp(FUNGAL_SOIL_COLOR, biomeFactor);
      _colorA.copy(BARE_SOIL_COLOR).lerp(_colorB, greenFactor);
      _colorA.lerp(DROUGHT_SOIL_COLOR, visualDroughtFactor * greenFactor);
      if (fPulseQ > 0) {
        _colorA.lerp(TEND_SOIL_WARMTH_TINT, (fPulseQ / 90) * 0.28);
      }
      mats.soil.color.copy(_colorA);

      const foundationTint =
        foundationChoice === 'foundation_limestone'
          ? FOUNDATION_LIMESTONE_CLIFF
          : foundationChoice === 'foundation_sandstone'
            ? FOUNDATION_SANDSTONE_CLIFF
            : FOUNDATION_BASALT_CLIFF;
      const foundationBlend = 1 - biomeFactor * 0.72;
      _colorA.copy(TEMPERATE_CLIFF_PRIMARY).lerp(foundationTint, foundationBlend * 0.52);
      _colorB.copy(TEMPERATE_CLIFF_SECONDARY).lerp(foundationTint, foundationBlend * 0.42);
      if (biomeId === 'coastal_marsh') {
        _colorA.lerp(MARSH_CLIFF_PRIMARY, biomeFactor);
        _colorB.lerp(MARSH_CLIFF_SECONDARY, biomeFactor);
      } else if (biomeId === 'volcanic_ashland') {
        _colorA.lerp(ASHLAND_CLIFF_PRIMARY, biomeFactor);
        _colorB.lerp(ASHLAND_CLIFF_SECONDARY, biomeFactor);
      } else if (biomeId === 'dry_steppe') {
        _colorA.lerp(STEPPE_CLIFF_PRIMARY, biomeFactor);
        _colorB.lerp(STEPPE_CLIFF_SECONDARY, biomeFactor);
      } else if (biomeId === 'fungal_hollow') {
        _colorA.lerp(FUNGAL_CLIFF_PRIMARY, biomeFactor);
        _colorB.lerp(FUNGAL_CLIFF_SECONDARY, biomeFactor);
      }
      mats.cliffPrimary.color.copy(_colorA);
      mats.cliffSecondary.color.copy(_colorB);

      const bRockPrimary =
        biomeId === 'coastal_marsh'
          ? MARSH_ROCK_PRIMARY
          : biomeId === 'volcanic_ashland'
            ? ASHLAND_ROCK_PRIMARY
            : biomeId === 'dry_steppe'
              ? STEPPE_ROCK_PRIMARY
              : biomeId === 'fungal_hollow'
                ? FUNGAL_ROCK_PRIMARY
                : TEMPERATE_ROCK_PRIMARY;
      const bRockSecondary =
        biomeId === 'coastal_marsh'
          ? MARSH_ROCK_SECONDARY
          : biomeId === 'volcanic_ashland'
            ? ASHLAND_ROCK_SECONDARY
            : biomeId === 'dry_steppe'
              ? STEPPE_ROCK_SECONDARY
              : biomeId === 'fungal_hollow'
                ? FUNGAL_ROCK_SECONDARY
                : TEMPERATE_ROCK_SECONDARY;
      const bRockPebble =
        biomeId === 'coastal_marsh'
          ? MARSH_ROCK_PEBBLE
          : biomeId === 'volcanic_ashland'
            ? ASHLAND_ROCK_PEBBLE
            : biomeId === 'dry_steppe'
              ? STEPPE_ROCK_PEBBLE
              : biomeId === 'fungal_hollow'
                ? FUNGAL_ROCK_PEBBLE
                : TEMPERATE_ROCK_PEBBLE;
      mats.rockPrimary.color.copy(TEMPERATE_ROCK_PRIMARY).lerp(bRockPrimary, biomeFactor);
      mats.rockSecondary.color.copy(TEMPERATE_ROCK_SECONDARY).lerp(bRockSecondary, biomeFactor);
      mats.rockPebble.color.copy(TEMPERATE_ROCK_PEBBLE).lerp(bRockPebble, biomeFactor);

      const bWater = biomeId === 'dry_steppe' ? STEPPE_WATER_COLOR : targetPal.water;
      tintTmp.copy(TEMPERATE_WATER_COLOR).lerp(bWater, biomeFactor);
      mats.water.color.copy(tintTmp).lerp(DROUGHT_WATER_COLOR, visualDroughtFactor * 0.65);
      if (mPulseQ > 0) {
        mats.water.color.lerp(TEND_MOISTURE_WATER_TINT, (mPulseQ / 90) * 0.35);
      }
      mats.waterLagoon.color
        .copy(basePal.waterLagoon)
        .lerp(targetPal.waterLagoon, biomeFactor)
        .lerp(DROUGHT_WATER_COLOR, visualDroughtFactor * 0.42);
      mats.waterThermal.color.copy(basePal.waterThermal).lerp(targetPal.waterThermal, biomeFactor);

      const bFoam =
        biomeId === 'volcanic_ashland'
          ? ASHLAND_FOAM_COLOR
          : biomeId === 'fungal_hollow'
            ? FUNGAL_FOAM_COLOR
            : TEMPERATE_FOAM_COLOR;
      mats.waterFoam.color.copy(TEMPERATE_FOAM_COLOR).lerp(bFoam, biomeFactor);

      const bGrass =
        biomeId === 'coastal_marsh'
          ? MARSH_GRASS_COLOR
          : biomeId === 'volcanic_ashland'
            ? ASHLAND_GRASS_COLOR
            : biomeId === 'dry_steppe'
              ? STEPPE_GRASS_COLOR
              : biomeId === 'fungal_hollow'
                ? FUNGAL_GRASS_COLOR
                : HEALTHY_GRASS_COLOR;
      tintTmp.copy(HEALTHY_GRASS_COLOR).lerp(bGrass, biomeFactor);
      mats.grass.color.copy(tintTmp).lerp(DROUGHT_GRASS_COLOR, visualDroughtFactor);
      if (sPulseQ > 0) {
        mats.grass.color.lerp(STEPPE_SPROUT_COLOR, (sPulseQ / 90) * 0.22);
      }

      const bSprout =
        biomeId === 'coastal_marsh'
          ? MARSH_SPROUT_COLOR
          : biomeId === 'volcanic_ashland'
            ? ASHLAND_SPROUT_COLOR
            : biomeId === 'dry_steppe'
              ? STEPPE_SPROUT_COLOR
              : biomeId === 'fungal_hollow'
                ? FUNGAL_SPROUT_COLOR
                : HEALTHY_SPROUT_COLOR;
      tintTmp.copy(HEALTHY_SPROUT_COLOR).lerp(bSprout, biomeFactor);
      mats.sprout.color.copy(tintTmp).lerp(DROUGHT_SPROUT_COLOR, visualDroughtFactor);
      if (fPulseQ > 0) {
        mats.sprout.color.lerp(TEND_SOIL_WARMTH_TINT, (fPulseQ / 90) * 0.25);
      }

      const bMint =
        biomeId === 'coastal_marsh'
          ? MARSH_LEAF_MINT_COLOR
          : biomeId === 'volcanic_ashland'
            ? ASHLAND_LEAF_MINT_COLOR
            : biomeId === 'dry_steppe'
              ? STEPPE_LEAF_MINT_COLOR
              : biomeId === 'fungal_hollow'
                ? FUNGAL_LEAF_MINT_COLOR
                : HEALTHY_LEAF_MINT_COLOR;
      tintTmp.copy(HEALTHY_LEAF_MINT_COLOR).lerp(bMint, biomeFactor);
      mats.leafMint.color.copy(tintTmp).lerp(DROUGHT_LEAF_MINT_COLOR, visualDroughtFactor);

      const bSage =
        biomeId === 'coastal_marsh'
          ? MARSH_LEAF_SAGE_COLOR
          : biomeId === 'volcanic_ashland'
            ? ASHLAND_LEAF_SAGE_COLOR
            : biomeId === 'dry_steppe'
              ? STEPPE_LEAF_SAGE_COLOR
              : biomeId === 'fungal_hollow'
                ? FUNGAL_LEAF_SAGE_COLOR
                : HEALTHY_LEAF_SAGE_COLOR;
      tintTmp.copy(HEALTHY_LEAF_SAGE_COLOR).lerp(bSage, biomeFactor);
      mats.leafSage.color.copy(tintTmp).lerp(DROUGHT_LEAF_SAGE_COLOR, visualDroughtFactor);
      if (sPulseQ > 0) {
        mats.leafSage.color.lerp(STEPPE_SPROUT_COLOR, (sPulseQ / 90) * 0.24);
      }

      const bBlossom =
        biomeId === 'volcanic_ashland'
          ? ASHLAND_LEAF_BLOSSOM_COLOR
          : biomeId === 'fungal_hollow'
            ? FUNGAL_LEAF_BLOSSOM_COLOR
            : HEALTHY_LEAF_BLOSSOM_COLOR;
      tintTmp.copy(HEALTHY_LEAF_BLOSSOM_COLOR).lerp(bBlossom, biomeFactor);
      mats.leafBlossom.color.copy(tintTmp).lerp(DROUGHT_LEAF_BLOSSOM_COLOR, visualDroughtFactor);

      // Biome differentiation for Slots 4–9 flora, bark, fauna & village architecture
      for (let f = 0; f < mats.flowerColors.length && f < targetPal.flowers.length; f++) {
        mats.flowerColors[f].color
          .copy(basePal.flowers[f])
          .lerp(targetPal.flowers[f], biomeFactor)
          .lerp(DROUGHT_LEAF_BLOSSOM_COLOR, visualDroughtFactor * 0.38);
      }
      mats.heatherBloom.color
        .copy(basePal.heatherBloom)
        .lerp(targetPal.heatherBloom, biomeFactor)
        .lerp(DROUGHT_LEAF_BLOSSOM_COLOR, visualDroughtFactor * 0.28);
      mats.steppeGold.color
        .copy(basePal.steppeGold)
        .lerp(targetPal.steppeGold, biomeFactor)
        .lerp(DROUGHT_SPROUT_COLOR, visualDroughtFactor * 0.25);
      mats.reedBrown.color.copy(basePal.reedBrown).lerp(targetPal.reedBrown, biomeFactor);
      mats.trunk.color.copy(basePal.trunk).lerp(targetPal.trunk, biomeFactor);
      mats.palmTrunk.color.copy(basePal.palmTrunk).lerp(targetPal.palmTrunk, biomeFactor);

      for (let b = 0; b < mats.birdBodies.length && b < targetPal.birds.length; b++) {
        mats.birdBodies[b].color.copy(basePal.birds[b]).lerp(targetPal.birds[b], biomeFactor);
      }
      for (let b = 0; b < mats.butterflyColors.length && b < targetPal.butterflies.length; b++) {
        mats.butterflyColors[b].color
          .copy(basePal.butterflies[b])
          .lerp(targetPal.butterflies[b], biomeFactor);
      }
      for (let d = 0; d < mats.dragonflyColors.length && d < targetPal.dragonflies.length; d++) {
        mats.dragonflyColors[d].color
          .copy(basePal.dragonflies[d])
          .lerp(targetPal.dragonflies[d], biomeFactor);
      }
      mats.deerBody.color.copy(basePal.deerBody).lerp(targetPal.deerBody, biomeFactor);
      mats.foxCoat.color.copy(basePal.foxCoat).lerp(targetPal.foxCoat, biomeFactor);

      const villageStoneTint =
        foundationChoice === 'foundation_limestone'
          ? VILLAGE_STONE_LIMESTONE
          : foundationChoice === 'foundation_sandstone'
            ? VILLAGE_STONE_SANDSTONE
            : VILLAGE_STONE_BASALT;
      mats.pathStone.color
        .copy(basePal.pathStone)
        .lerp(targetPal.pathStone, biomeFactor)
        .lerp(villageStoneTint, 0.34);
      mats.slateStone.color
        .copy(VILLAGE_SLATE_BASE)
        .lerp(bRockPrimary, biomeFactor * 0.42)
        .lerp(villageStoneTint, 0.36);

      mats.cottageWallCream.color
        .copy(basePal.cottageWallCream)
        .lerp(targetPal.cottageWallCream, biomeFactor)
        .lerp(villageStoneTint, 0.14);
      mats.cottageWallBlush.color
        .copy(basePal.cottageWallBlush)
        .lerp(targetPal.cottageWallBlush, biomeFactor)
        .lerp(villageStoneTint, 0.12);
      mats.roofTerracotta.color
        .copy(basePal.roofTerracotta)
        .lerp(targetPal.roofTerracotta, biomeFactor)
        .lerp(villageStoneTint, foundationChoice === 'foundation_sandstone' ? 0.16 : 0.06);
      mats.roofLavender.color
        .copy(basePal.roofLavender)
        .lerp(targetPal.roofLavender, biomeFactor)
        .lerp(villageStoneTint, foundationChoice === 'foundation_basalt' ? 0.14 : 0.06);

      mats.roofThatch.color.copy(basePal.roofThatch).lerp(targetPal.roofThatch, biomeFactor);
      if (soilChoice === 'soil_peat') {
        mats.roofThatch.color.lerp(VILLAGE_THATCH_PEAT, 0.24);
      } else if (soilChoice === 'soil_mineral_ash') {
        mats.roofThatch.color.lerp(VILLAGE_THATCH_ASH, 0.22);
      }

      mats.tentPeach.color.copy(basePal.tentPeach).lerp(targetPal.tentPeach, biomeFactor);
      mats.tentCream.color
        .copy(VILLAGE_TENT_CREAM_BASE)
        .lerp(mats.cottageWallCream.color, 0.32);

      mats.wood.color.copy(basePal.wood).lerp(targetPal.wood, biomeFactor);
      if (soilChoice === 'soil_peat') {
        mats.wood.color.lerp(VILLAGE_WOOD_PEAT, 0.25);
      } else if (soilChoice === 'soil_mineral_ash') {
        mats.wood.color.lerp(VILLAGE_WOOD_ASH, 0.2);
      }
      mats.timberDark.color
        .copy(VILLAGE_TIMBER_DARK_BASE)
        .lerp(mats.wood.color, 0.34);

      const earlyPlowed =
        soilChoice === 'soil_peat'
          ? VILLAGE_PLOWED_PEAT
          : soilChoice === 'soil_mineral_ash'
            ? VILLAGE_PLOWED_ASH
            : VILLAGE_PLOWED_LOAM;
      _colorB.copy(earlyPlowed);
      if (biomeId && WM_SOIL_BY_BIOME[biomeId]) {
        _colorB.lerp(WM_SOIL_BY_BIOME[biomeId], biomeFactor * 0.45);
      }
      mats.plowedSoil.color
        .copy(_colorB)
        .lerp(DROUGHT_SOIL_COLOR, visualDroughtFactor * 0.35);

      if (fauna.windmillBiomeRefs) {
        const wb = fauna.windmillBiomeRefs;
        const bId = biomeId ?? 'temperate_grove';

        tintTmp.copy(WM_SOIL_BY_BIOME.temperate_grove).lerp(WM_SOIL_BY_BIOME[bId], biomeFactor);
        wb.soilMat.color.copy(tintTmp).lerp(DROUGHT_SOIL_COLOR, visualDroughtFactor * 0.45);

        tintTmp.copy(WM_CROP_A_BY_BIOME.temperate_grove).lerp(WM_CROP_A_BY_BIOME[bId], biomeFactor);
        wb.cropPrimaryMat.color.copy(tintTmp).lerp(DROUGHT_SPROUT_COLOR, visualDroughtFactor * 0.42);

        tintTmp.copy(WM_CROP_B_BY_BIOME.temperate_grove).lerp(WM_CROP_B_BY_BIOME[bId], biomeFactor);
        wb.cropSecondaryMat.color.copy(tintTmp).lerp(DROUGHT_LEAF_SAGE_COLOR, visualDroughtFactor * 0.42);

        tintTmp.copy(WM_BED_BY_BIOME.temperate_grove).lerp(WM_BED_BY_BIOME[bId], biomeFactor);
        wb.creekBedMat.color.copy(tintTmp);

        tintTmp.copy(WM_WATER_BY_BIOME.temperate_grove).lerp(WM_WATER_BY_BIOME[bId], biomeFactor);
        wb.creekWaterMat.color.copy(tintTmp).lerp(DROUGHT_WATER_COLOR, visualDroughtFactor * 0.35);
      }

      if (fauna.excavationAnim) {
        _colorB.copy(TEMPERATE_SOIL_COLOR);
        if (biomeId === 'coastal_marsh') _colorB.lerp(MARSH_SOIL_COLOR, biomeFactor);
        else if (biomeId === 'volcanic_ashland') _colorB.lerp(ASHLAND_SOIL_COLOR, biomeFactor);
        else if (biomeId === 'dry_steppe') _colorB.lerp(STEPPE_SOIL_COLOR, biomeFactor);
        else if (biomeId === 'fungal_hollow') _colorB.lerp(FUNGAL_SOIL_COLOR, biomeFactor);
        fauna.excavationAnim.moundMat.color
          .copy(_colorB)
          .lerp(DROUGHT_SOIL_COLOR, visualDroughtFactor * 0.55);
      }

      if (fauna.moonPoolAnim) {
        tintTmp.copy(HEALTHY_GRASS_COLOR).lerp(bGrass, biomeFactor);
        fauna.moonPoolAnim.bankTrimMat.color
          .copy(tintTmp)
          .lerp(DROUGHT_GRASS_COLOR, visualDroughtFactor * 0.5);
      }
    }

    // 3. Water & biome animations (Slot 3)
    const pondScale = THREE.MathUtils.lerp(1.0, 0.52, droughtFactor);
    const streamScale = THREE.MathUtils.lerp(
      1.0,
      0.001,
      THREE.MathUtils.clamp(droughtFactor * 1.4, 0, 1),
    );
    if (slotGroups[2].visible) {
      lastPondScale = pondScale;
      mats.cinderGlow.emissiveIntensity =
        (0.85 + Math.sin(elapsed * 2.6 * animAmp) * 0.25) * (1 + nightAmount * 0.45);
      const pondTapLift = Math.sin(waterRippleImpulse * Math.PI) * 0.016 * animAmp;
      for (let i = 0; i < eco.waterFeatures.length; i++) {
        const wf = eco.waterFeatures[i];
        const mod = allModules[wf.moduleKey];
        if (!mod || !mod.visible) continue;

        wf.surfaceMesh.position.y =
          wf.baseY -
          droughtFactor * 0.022 +
          pondTapLift +
          Math.sin(elapsed * 1.8) * 0.006 * animAmp * (1 - droughtFactor * 0.8);
        wf.surfaceMesh.scale.set(pondScale, 1, pondScale);

        for (let l = 0; l < wf.lilypads.length; l++) {
          const lp = wf.lilypads[l];
          lp.mesh.position.set(
            THREE.MathUtils.lerp(POND_CENTER_X, lp.baseX, pondScale),
            lp.baseY - droughtFactor * 0.022 + pondTapLift * 1.15,
            THREE.MathUtils.lerp(POND_CENTER_Z, lp.baseZ, pondScale),
          );
          lp.mesh.scale.setScalar(THREE.MathUtils.lerp(1.0, 0.72, droughtFactor));
        }

        for (let s = 0; s < wf.streamSegs.length; s++) {
          wf.streamSegs[s].visible = streamScale > 0.05;
          wf.streamSegs[s].scale.set(streamScale, 1, 1);
        }
        if (wf.waterfallMesh) {
          wf.waterfallMesh.visible = streamScale > 0.05;
          wf.waterfallMesh.scale.set(streamScale, 1, 1);
        }
        const mistLimit = Math.max(1, Math.round(wf.mistDroplets.length * particleDensity));
        for (let m = 0; m < wf.mistDroplets.length; m++) {
          const md = wf.mistDroplets[m];
          md.mesh.visible = streamScale > 0.1 && m < mistLimit;
          if (!md.mesh.visible) continue;
          const t = ((elapsed * 0.75 * animAmp + md.phase / (Math.PI * 2)) % 1 + 1) % 1;
          md.mesh.position.set(
            WATERFALL_EDGE_X + md.offsetX,
            groundHeightAt(WATERFALL_EDGE_X, WATERFALL_EDGE_Z) - 0.1 - t * 2.55,
            WATERFALL_EDGE_Z + md.offsetZ,
          );
          md.mesh.scale.setScalar(Math.max(0.05, Math.sin(t * Math.PI) * 1.1 * streamScale));
        }
        for (let f = 0; f < wf.foamRings.length; f++) {
          const fr = wf.foamRings[f];
          const pulse =
            1 +
            (Math.sin(elapsed * 1.9 * animAmp + f) * 0.03 + waterRippleImpulse * 0.065) *
              animAmp;
          fr.scale.set(pondScale * pulse, 1, pondScale * pulse);
        }
        for (let p = 0; p < wf.steamPuffs.length; p++) {
          const sp = wf.steamPuffs[p];
          if (sp.hoverOnly) {
            const bob = Math.sin(elapsed * sp.speed * animAmp + sp.phase);
            sp.mesh.position.set(
              sp.originX + Math.cos(elapsed * 0.9 * animAmp + sp.phase) * 0.14 * animAmp,
              sp.originY + bob * sp.maxRise,
              sp.originZ + Math.sin(elapsed * 0.8 * animAmp + sp.phase) * 0.14 * animAmp,
            );
            sp.mesh.scale.setScalar(0.75 + 0.3 * Math.sin(elapsed * 2.2 * animAmp + sp.phase));
          } else {
            const t = ((elapsed * sp.speed * animAmp + sp.phase) % 1 + 1) % 1;
            const driftWind = (breezeFactor * 0.45 + rainFactor * 0.25) * t;
            sp.mesh.position.set(
              sp.originX + Math.sin(elapsed * 1.5 * animAmp + p) * 0.09 * t + driftWind,
              sp.originY + t * sp.maxRise,
              sp.originZ + Math.cos(elapsed * 1.2 * animAmp + p) * 0.07 * t,
            );
            sp.mesh.scale.setScalar(Math.max(0.06, Math.sin(t * Math.PI) * (0.75 + t * 0.75)));
          }
        }
        for (let c = 0; c < wf.calderaGlows.length; c++) {
          const cg = wf.calderaGlows[c];
          const pulse = 0.94 + Math.sin(elapsed * 2.8 * animAmp + c * 1.3) * 0.08;
          cg.scale.set(pulse, 1, pulse);
        }
        for (let tw = 0; tw < wf.tidalWaves.length; tw++) {
          const wave = wf.tidalWaves[tw];
          const t = ((elapsed * 0.42 * animAmp + tw * 0.5) % 1 + 1) % 1;
          const expand = pondScale * (0.72 + t * 0.68);
          wave.scale.set(expand, 1, expand);
          wave.visible = pondScale > 0.45 && t < 0.92;
        }
      }

      const tapRippling = waterRippleImpulse > 0.02;
      rainRipples.visible =
        pondScale > 0.42 &&
        particleDensity > 0.22 &&
        ((rainFactor > 0.16 && !reducedMotion) || tapRippling);
      if (rainRipples.visible) {
        rainRipples.count = Math.max(1, Math.round(RAIN_RIPPLE_COUNT * particleDensity));
        const rainAlpha = !reducedMotion ? Math.max(0, (rainFactor - 0.16) * 0.58) : 0;
        const tapAlpha = waterRippleImpulse * 0.62;
        rainRippleMat.opacity = THREE.MathUtils.clamp(Math.max(rainAlpha, tapAlpha), 0, 0.58);
        _quatA.identity();
        const tapWave = 1 - waterRippleImpulse;
        for (let i = 0; i < rainRipples.count; i++) {
          const rp = rainRippleSpecs[i];
          const t = tapRippling && rainAlpha < 0.05
            ? ((tapWave * 1.4 + rp.phase) % 1 + 1) % 1
            : ((elapsed * 0.95 * animAmp + rp.phase) % 1 + 1) % 1;
          const sc = (0.42 + t * (1.45 + waterRippleImpulse * 0.7)) * (1 - t * 0.15);
          _vec3A.set(
            POND_CENTER_X + rp.dx * pondScale * (tapRippling && rainAlpha < 0.05 ? 0.55 : 1),
            pondBaseRippleY - droughtFactor * 0.022 + pondTapLift,
            POND_CENTER_Z + rp.dz * pondScale * (tapRippling && rainAlpha < 0.05 ? 0.55 : 1),
          );
          _vec3B.set(sc, 1, sc);
          _mat4A.compose(_vec3A, _quatA, _vec3B);
          rainRipples.setMatrixAt(i, _mat4A);
        }
        rainRipples.instanceMatrix.needsUpdate = true;
      }
    } else if (rainRipples.visible) {
      rainRipples.visible = false;
    }

    // 4. Instanced Ambient Micro-Life Palette Update + Crawling Skimmers (Slot 4+) & Air Swarmers (Slot 5+)
    const activeBiome: BiomeId = biomeId ?? 'temperate_grove';
    const isNightMicro = nightAmount > 0.35;
    const microKey = `${activeBiome}|${isNightMicro ? 'n' : 'd'}`;
    if (microKey !== cachedMicroPaletteKey) {
      cachedMicroPaletteKey = microKey;
      const skCols = SKIMMER_PALETTES[activeBiome];
      for (let i = 0; i < SKIMMER_COUNT; i++) {
        _colorA.set(skCols[i % skCols.length]);
        ambientSkimmers.setColorAt(i, _colorA);
      }
      if (ambientSkimmers.instanceColor) ambientSkimmers.instanceColor.needsUpdate = true;

      const swCols = isNightMicro ? SWARMER_PALETTES_NIGHT[activeBiome] : SWARMER_PALETTES_DAY[activeBiome];
      for (let i = 0; i < SWARMER_COUNT; i++) {
        _colorA.set(swCols[i % swCols.length]);
        ambientSwarmers.setColorAt(i, _colorA);
      }
      if (ambientSwarmers.instanceColor) ambientSwarmers.instanceColor.needsUpdate = true;
    }

    ambientSkimmers.visible = slotGroups[3].visible && insectDensity > 0.1;
    if (ambientSkimmers.visible) {
      const moistureScale = 0.85 + THREE.MathUtils.clamp((conditions?.moisture ?? 65) / 100, 0, 1) * 0.25;
      const fertilityScale = 0.82 + THREE.MathUtils.clamp((conditions?.fertility ?? 65) / 100, 0, 1) * 0.28;
      const activeSkimmerCount = THREE.MathUtils.clamp(
        Math.round(SKIMMER_COUNT * clampedVitality * insectDensity * fertilityScale),
        4,
        SKIMMER_COUNT,
      );
      ambientSkimmers.count = activeSkimmerCount;
      const rainShrink = 1 - rainFactor * 0.45;
      const vitScale = 0.85 + clampedVitality * 0.25;
      for (let i = 0; i < activeSkimmerCount; i++) {
        const sp = skimmerSpecs[i];
        const speedMod = sp.speed * (0.78 + clampedVitality * 0.26) * moistureScale;
        const baseT = elapsed * speedMod * creatureAmp + sp.phase;
        // Gentle foraging cadence: slows smoothly along petals/loam
        const t = baseT + Math.sin(baseT * 0.7) * 0.28;
        const sx = sp.cx + Math.cos(t) * sp.rx;
        const sz = sp.cz + Math.sin(t * 1.3) * sp.rz;
        const dx = -Math.sin(t) * sp.rx;
        const dz = Math.cos(t * 1.3) * 1.3 * sp.rz;
        const sy = groundHeightAt(sx, sz) + 0.004;
        const s = sp.scale * rainShrink * vitScale;
        const heading = Math.atan2(dx, dz);
        _quatA.setFromAxisAngle(UP_AXIS, heading);
        _vec3A.set(sx, sy, sz);
        _vec3B.set(s, s, s);
        _mat4A.compose(_vec3A, _quatA, _vec3B);
        ambientSkimmers.setMatrixAt(i, _mat4A);
      }
      ambientSkimmers.instanceMatrix.needsUpdate = true;
    }

    // 4b. Dedicated Micro Zoom Layer (visible surface ant trails + cutaway nest + close-up pastel bugs)
    mats.updateMicroCutawayUniforms(microCutawayFade, MICRO_CUTAWAY_RADIUS);
    microLife.update({
      unlockedLayer: targetLayer,
      selectedOptions,
      biomeId,
      conditions,
      elapsed,
      rainFactor,
      droughtFactor,
      reducedMotion,
      microFade,
      microCutawayFade,
    });

    ambientSwarmers.visible =
      slotGroups[4].visible && rainFactor < 0.72 && particleDensity > 0.12;
    if (ambientSwarmers.visible) {
      const activeSwarmerCount = Math.max(
        6,
        Math.round(SWARMER_COUNT * clampedVitality * particleDensity),
      );
      ambientSwarmers.count = activeSwarmerCount;
      const nightBoost = isNightMicro ? 1.25 : 0.92;
      swarmerMat.opacity =
        (isNightMicro ? 0.9 : 0.68) * (0.6 + clampedVitality * 0.4) * (1 - rainFactor * 0.85);
      _quatA.identity();
      for (let i = 0; i < activeSwarmerCount; i++) {
        const sw = swarmerSpecs[i];
        const t = elapsed * sw.speed * (1 + breezeFactor * 0.45) * creatureAmp + sw.phase;
        const x =
          sw.cx +
          Math.sin(t) * sw.rx +
          breezeFactor * Math.sin(elapsed * 0.6 * animAmp + i) * 0.25 * animAmp;
        const z = sw.cz + Math.cos(t * 1.15) * sw.rz;
        const y = sw.baseH + Math.sin(t * 1.9) * 0.16;
        const twinkle =
          sw.scale *
          nightBoost *
          (0.65 + 0.45 * Math.sin(elapsed * 3.4 * animAmp + sw.phase));
        _vec3A.set(x, y, z);
        _vec3B.set(twinkle, twinkle, twinkle);
        _mat4A.compose(_vec3A, _quatA, _vec3B);
        ambientSwarmers.setMatrixAt(i, _mat4A);
      }
      ambientSwarmers.instanceMatrix.needsUpdate = true;
    }

    // 5. Small Life animations (Slot 5)
    if (slotGroups[4].visible) {
      const moistCalm = 0.88 + THREE.MathUtils.clamp(moistVal / 100, 0, 1) * 0.24;
      for (let i = 0; i < eco.smallCreatures.length; i++) {
        const sc = eco.smallCreatures[i];
        const mod = allModules[sc.moduleKey];
        if (!mod || !mod.visible) continue;
        const speedBias =
          sc.kind === 'frog' || sc.kind === 'crab'
            ? moistCalm * (1 + rainFactor * 0.16)
            : sc.kind === 'fish' || sc.kind === 'strider'
              ? 1 - visualDroughtFactor * 0.22
              : 1 - rainFactor * 0.2;
        const t = elapsed * sc.speed * speedBias * creatureAmp + sc.phase;
        if (sc.kind === 'fish') {
          const r = sc.orbitRadius * pondScale;
          const fx = sc.centerX + Math.cos(t) * r;
          const fz = sc.centerZ + Math.sin(t) * r;
          sc.group.position.set(fx, sc.baseY - droughtFactor * 0.02, fz);
          sc.group.rotation.y = Math.atan2(-Math.sin(t), Math.cos(t));
          if (sc.limbA) sc.limbA.rotation.y = Math.sin(elapsed * 9 * speedBias * creatureAmp + sc.phase) * 0.42;
        } else if (sc.kind === 'strider') {
          const r = sc.orbitRadius * pondScale;
          const sx = sc.centerX + Math.sin(t) * r;
          const sz = sc.centerZ + Math.sin(t * 2) * r * 0.6;
          sc.group.position.set(sx, sc.baseY - droughtFactor * 0.022, sz);
          sc.group.rotation.y = Math.atan2(Math.cos(t), Math.cos(t * 2) * 1.2);
          sc.group.visible = pondScale > 0.55;
        } else if (sc.kind === 'frog') {
          const hx = sc.centerX + Math.cos(t * 0.65) * sc.orbitRadius;
          const hz = sc.centerZ + Math.sin(t * 0.65) * sc.orbitRadius;
          const hopAmp = 0.072 * (1 + rainFactor * 0.22);
          const hop = Math.pow(Math.max(0, Math.sin(elapsed * 2.4 * speedBias * creatureAmp + sc.phase)), 4) * hopAmp;
          sc.group.position.set(hx, groundHeightAt(hx, hz) + sc.yOffset + hop, hz);
          sc.group.rotation.y = Math.atan2(-Math.sin(t * 0.65), Math.cos(t * 0.65));
        } else if (sc.kind === 'crab') {
          const cx = sc.centerX + Math.sin(t) * sc.orbitRadius;
          const cz = sc.centerZ + Math.cos(t * 0.7) * sc.orbitRadius * 0.5;
          sc.group.position.set(cx, groundHeightAt(cx, cz) + sc.yOffset, cz);
          sc.group.rotation.y = Math.sin(t * 0.5) * 0.6;
        } else {
          const nx = sc.centerX + Math.cos(t) * sc.orbitRadius;
          const nz = sc.centerZ + Math.sin(t) * sc.orbitRadius * 0.8;
          sc.group.position.set(nx, groundHeightAt(nx, nz) + sc.yOffset, nz);
          sc.group.rotation.y = Math.atan2(-Math.sin(t), Math.cos(t) * 0.8);
          if (sc.limbA) sc.limbA.rotation.y = Math.sin(elapsed * 7 * speedBias * creatureAmp + sc.phase) * 0.35;
        }
      }
    }

    // 6. Pollinators (Slot 6)
    if (slotGroups[5].visible) {
      const fungalGlowBoost = biomeId === 'fungal_hollow' ? 0.38 * (0.4 + nightAmount * 0.6) : 0;
      mats.fireflyGlow.emissiveIntensity = THREE.MathUtils.lerp(0.6, 2.35, nightAmount) + fungalGlowBoost;
      for (let i = 0; i < eco.wingedPollinators.length; i++) {
        const p = eco.wingedPollinators[i];
        const mod = allModules[p.moduleKey];
        if (!mod || !mod.visible) continue;
        if (insectDensity <= 0.02) {
          if (p.group.visible) p.group.visible = false;
          continue;
        }
        // Rain tucks away pollinators; nocturnal moths thrive dusk->night; butterflies taper slightly at midnight
        const visibleByTime = p.nocturnal ? true : nightAmount < 0.88;
        const lodCull = insectDensity < 0.5 && i % 2 === 1;
        p.group.visible = rainFactor < 0.65 && visibleByTime && !lodCull;
        if (!p.group.visible) continue;
        const windBoost = 1 + breezeFactor * 0.32;
        const t = elapsed * p.speed * windBoost * creatureAmp + p.phase;
        const isDryResilient = p.moduleKey === 'poll_mason_bees' || p.moduleKey === 'poll_wind_midges';
        const radContract = 1 - visualDroughtFactor * (isDryResilient ? 0.12 : 0.25);
        const targetCx = THREE.MathUtils.lerp(p.centerX, POND_CENTER_X, visualDroughtFactor * 0.32);
        const targetCz = THREE.MathUtils.lerp(p.centerZ, POND_CENTER_Z, visualDroughtFactor * 0.32);
        const nx = targetCx + Math.sin(t) * p.radiusX * radContract;
        const nz = targetCz + Math.sin(t * 2) * p.radiusZ * 0.6 * radContract;
        const ny = p.baseY + Math.sin(t * 2.4) * 0.14;
        const dx = Math.cos(t) * p.radiusX * p.speed;
        const dz = Math.cos(t * 2) * p.radiusZ * 1.2 * p.speed;

        p.group.position.set(nx, ny, nz);
        p.group.rotation.y = Math.atan2(dx, dz);
        const flap = Math.sin(elapsed * p.flapSpeed * creatureAmp + p.phase) * 0.68;
        p.wingL.rotation.z = flap;
        p.wingR.rotation.z = -flap;
        if (p.glowMesh) {
          const glowPulse =
            (0.55 + 0.55 * nightAmount) *
            (0.8 + 0.25 * Math.sin(elapsed * 4.5 * animAmp + p.phase));
          p.glowMesh.scale.setScalar(glowPulse);
        }
      }
    }

    // 7. Trees & Birds (Slot 7)
    if (slotGroups[6].visible) {
      const totalWind = Math.min(1.2, rainFactor * 0.9 + breezeFactor * 0.72);
      for (let i = 0; i < fauna.trees.length; i++) {
        const tr = fauna.trees[i];
        const mod = allModules[tr.moduleKey];
        if (!mod || !mod.visible) continue;
        const isHardyTree =
          tr.moduleKey === 'tree_charred_pines' || tr.moduleKey === 'tree_palm_gulls';
        const treeDroop = visualDroughtFactor * (isHardyTree ? 0.45 : 1.0);
        const swayAmp = tr.moduleKey === 'tree_willow_herons' ? 1.18 : isHardyTree ? 0.82 : 1.0;
        const windSway =
          Math.sin(elapsed * (1.85 + totalWind * 2.4) * animAmp + tr.phase) *
          (0.014 + totalWind * 0.062) *
          swayAmp *
          animAmp;
        tr.group.rotation.z = windSway + treeDroop * 0.045 + breezeFactor * 0.028 * swayAmp;
        tr.group.rotation.x = treeDroop * 0.036;
        tr.crown.position.y = tr.baseCrownY - treeDroop * 0.038;
        tr.crown.rotation.x = treeDroop * 0.2;
        tr.crown.scale.set(
          1 - treeDroop * 0.075,
          1 - treeDroop * 0.11,
          1 - treeDroop * 0.075,
        );
      }

      for (let i = 0; i < fauna.birds.length; i++) {
        const bird = fauna.birds[i];
        const mod = allModules[bird.moduleKey];
        if (!mod || !mod.visible) continue;
        if (bird.isWading && bird.neckGroup) {
          const dip = Math.pow(
            Math.max(0, Math.sin(elapsed * bird.speed * creatureAmp + bird.phase)),
            3,
          );
          bird.neckGroup.rotation.x = dip * 0.55;
          continue;
        }
        if (bird.isPerched) {
          bird.group.rotation.z = Math.sin(elapsed * 2.1 * creatureAmp + bird.phase) * 0.06 * creatureAmp;
          continue;
        }
        const t = elapsed * bird.speed * (1 + breezeFactor * 0.25) * creatureAmp + bird.phase;
        const bx = Math.cos(t) * bird.orbitRadius;
        const bz = Math.sin(t) * bird.orbitRadius * 0.85;
        const by = bird.baseY + Math.sin(t * 2.0) * 0.22;
        bird.group.position.set(bx, by, bz);
        bird.group.rotation.y = Math.atan2(-Math.sin(t), Math.cos(t) * 0.85);
        const flap = Math.sin(elapsed * 11 * creatureAmp + bird.phase) * 0.58;
        bird.wingL.rotation.z = flap;
        bird.wingR.rotation.z = -flap;
      }
    }

    // 7. Larger Creatures (Slot 8)
    if (slotGroups[7].visible) {
      for (let i = 0; i < fauna.largeCreatures.length; i++) {
        const lc = fauna.largeCreatures[i];
        const mod = allModules[lc.moduleKey];
        if (!mod || !mod.visible) continue;
        if (lc.kind === 'deer' && lc.headGroup) {
          const graze = Math.sin(elapsed * 0.9 * creatureAmp);
          lc.headGroup.rotation.x = 0.25 + Math.max(0, graze) * 0.38;
          lc.headGroup.rotation.y = Math.sin(elapsed * 0.45 * creatureAmp) * 0.18;
        } else if (lc.kind === 'fox') {
          const t = elapsed * 0.45 * creatureAmp + lc.phase;
          const fx = lc.centerX + Math.cos(t) * lc.radius;
          const fz = lc.centerZ + Math.sin(t) * lc.radius;
          lc.group.position.set(fx, groundHeightAt(fx, fz) - 0.008, fz);
          lc.group.rotation.y = Math.atan2(-Math.sin(t), Math.cos(t));
        } else if (lc.kind === 'turtle') {
          lc.group.rotation.z = Math.sin(elapsed * 1.1 * creatureAmp + lc.phase) * 0.04;
        } else if (lc.kind === 'ibex' && lc.headGroup) {
          lc.headGroup.rotation.y = Math.sin(elapsed * 0.6 * creatureAmp) * 0.32;
        }
      }
    }

    // 8. Settlements & Medieval Legacies (Slots 9 & 10) + Pooled Lights
    mats.windowLit.emissiveIntensity = THREE.MathUtils.lerp(0.05, 1.65, nightAmount);
    mats.lanternGlow.emissiveIntensity = THREE.MathUtils.lerp(0.25, 1.55, nightAmount);
    mats.sporeGlow.emissiveIntensity = THREE.MathUtils.lerp(0.55, 1.85, nightAmount);
    mats.bellBronzeGlow.emissiveIntensity =
      (0.24 + nightAmount * 0.48 + bellChimeImpulse * 0.72) *
      (0.92 + 0.08 * Math.sin(elapsed * 1.4 * animAmp));

    // 8a. Bell Tower gentle chime swing & glow
    if (
      fauna.bellTowerAnim &&
      slotGroups[8].visible &&
      fauna.villageBuildPods.bell_tower.visible
    ) {
      const bt = fauna.bellTowerAnim;
      const swingAmp = (0.04 + breezeFactor * 0.035 + bellChimeImpulse * 0.28) * animAmp;
      for (let i = 0; i < bt.bells.length; i++) {
        const b = bt.bells[i];
        b.pivot.rotation.z = Math.sin(elapsed * (3.6 + bellChimeImpulse * 2.2) + b.phase) * swingAmp;
      }
      bt.glowMat.opacity =
        (0.18 + nightAmount * 0.24 + bellChimeImpulse * 0.36) *
        (0.9 + 0.1 * Math.sin(elapsed * 1.7 * animAmp));
      bt.glowSprite.scale.setScalar(1.0 + nightAmount * 0.18 + bellChimeImpulse * 0.45);
    }

    // 8b. Tide Gate / Moon Tidal Pool water rise/ebb + night bioluminescence
    if (
      fauna.tideGateAnim &&
      slotGroups[8].visible &&
      fauna.villageBuildPods.tide_gate.visible
    ) {
      const tg = fauna.tideGateAnim;
      const tide = getMoonTideInfo(nowMs, overrideHours);
      const waterY = THREE.MathUtils.lerp(tg.waterMinY, tg.waterMaxY, tide.tideLevel);
      tg.waterMesh.position.y = waterY;
      const tideRipple = (0.84 + waterRippleImpulse * 0.28) + (0.18 + waterRippleImpulse * 0.14) * Math.sin(elapsed * (1.4 + waterRippleImpulse * 2.4) * animAmp);
      tg.rippleMesh.position.y = waterY + 0.024;
      tg.rippleMesh.scale.setScalar(tideRipple);
      tg.rippleMat.opacity = (0.16 + tide.tideLevel * 0.24 + nightAmount * 0.16 + waterRippleImpulse * 0.34) * (reducedMotion ? 0.8 : 1);

      const nightGlow = Math.max(THREE.MathUtils.smoothstep(nightAmount, 0.18, 0.85), waterRippleImpulse * 0.65);
      const activeMotes = Math.max(
        4,
        Math.round(tg.moteSpecs.length * particleDensity),
      );
      tg.motes.visible = nightGlow > 0.03 && particleDensity > 0.15;
      if (tg.motes.visible) {
        tg.motes.count = activeMotes;
        tg.moteMat.opacity = nightGlow * (0.48 + tide.tideLevel * 0.36);
        _quatA.identity();
        for (let i = 0; i < activeMotes; i++) {
          const ms = tg.moteSpecs[i];
          const ang = ms.angle + elapsed * ms.speed * animAmp;
          const mx = Math.cos(ang) * ms.radius;
          const mz = Math.sin(ang) * ms.radius;
          const bob = Math.sin(elapsed * 1.8 * animAmp + ms.angle * 2) * 0.045 * animAmp;
          const my = waterY + 0.06 + ms.baseY + bob;
          const s = 0.72 + 0.32 * Math.sin(elapsed * 3.1 * animAmp + ms.angle);
          _vec3A.set(mx, my, mz);
          _vec3B.set(s, s, s);
          _mat4A.compose(_vec3A, _quatA, _vec3B);
          tg.motes.setMatrixAt(i, _mat4A);
        }
        tg.motes.instanceMatrix.needsUpdate = true;
      }
    }

    let lanternLightActive = false;
    if (slotGroups[9].visible) {
      for (let i = 0; i < fauna.lanternLightTargets.length; i++) {
        const lt = fauna.lanternLightTargets[i];
        const mod = allModules[lt.moduleKey];
        if (mod && mod.visible) {
          pooledLanternLight.position.copy(lt.position);
          pooledLanternLight.color.setHex(lt.color ?? 0xffbe70);
          pooledLanternLight.intensity =
            layerProgress[9] * THREE.MathUtils.lerp(0.15, 1.55, nightAmount);
          lanternLightActive = true;
          break;
        }
      }
    }
    if (!lanternLightActive) {
      pooledLanternLight.intensity = 0;
    }

    let fireLightActive = false;
    for (let i = 0; i < fauna.flames.length; i++) {
      const fl = fauna.flames[i];
      const isCommons = fl.moduleKey === 'village_commons';
      const slotIdx = isCommons ? 8 : (MODULE_SLOTS[fl.moduleKey] ?? 9) - 1;
      const mod = isCommons ? fauna.villageCommonsGroup : allModules[fl.moduleKey];
      const active = isCommons
        ? Boolean(slotGroups[8].visible && (!fl.podId || fauna.villageBuildPods[fl.podId].visible))
        : Boolean(slotGroups[slotIdx].visible && mod && mod.visible);
      if (!active) continue;

      const fireScale = (1 - rainFactor * 0.45) * (1 + fireStokeImpulse * 0.32);
      const flicker =
        1 + Math.sin(elapsed * 11 * animAmp) * 0.14 + Math.cos(elapsed * 17 * animAmp) * 0.08 * animAmp;
      fl.outer.scale.set(fireScale, flicker * fireScale, fireScale);
      fl.inner.scale.set(fireScale, (0.95 + (flicker - 1) * 1.2) * fireScale, fireScale);
      if (fl.glowMat && fl.glowSprite) {
        fl.glowMat.opacity =
          (0.18 + nightAmount * 0.34 + fireStokeImpulse * 0.25) * fireScale * (0.86 + (flicker - 1) * 0.6);
        fl.glowSprite.scale.setScalar((0.92 + flicker * 0.14 + fireStokeImpulse * 0.22) * fireScale);
      }

      // Prefer the tall beacon light if both hearth and beacon are active
      if (!fireLightActive || fl.isBeacon) {
        pooledFireLight.position.copy(fl.lightPos);
        pooledFireLight.color.setHex(fl.lightColor);
        pooledFireLight.distance = fl.lightDistance;
        pooledFireLight.intensity =
          layerProgress[slotIdx] * THREE.MathUtils.lerp(0.6, 2.1, nightAmount) * flicker * fireScale;
        fireLightActive = true;
      }

      const smokeLimit = Math.max(1, Math.round(fl.smokePuffs.length * particleDensity));
      for (let s = 0; s < fl.smokePuffs.length; s++) {
        const sp = fl.smokePuffs[s];
        sp.mesh.visible = s < smokeLimit;
        if (!sp.mesh.visible) continue;
        const t = ((elapsed * 0.28 * animAmp + sp.phase) % 1 + 1) % 1;
        sp.mesh.position.set(
          sp.offsetX + Math.sin(elapsed * 1.3 * animAmp + s) * 0.09 * t - rainFactor * 0.25 * t,
          0.32 + t * 1.45,
          sp.offsetZ + Math.cos(elapsed * 1.1 * animAmp + s) * 0.07 * t,
        );
        sp.mesh.scale.setScalar((0.45 + t * 1.15) * (1 - t * 0.35));
      }
    }
    if (!fireLightActive) {
      pooledFireLight.intensity = 0;
    }

    if (slotGroups[9].visible) {
      if (allModules['legacy_windmill_festival']?.visible) {
        const flowSpeed = (0.95 + rainFactor * 1.2 + breezeFactor * 1.5 + windmillGustImpulse * 2.8) * (1 - droughtFactor * 0.45);
        for (let i = 0; i < fauna.windmillRotors.length; i++) {
          fauna.windmillRotors[i].rotation.z -=
            dt * (0.95 + rainFactor * 1.2 + breezeFactor * 1.5 + windmillGustImpulse * 3.1) * animAmp;
        }
        if (fauna.windmillBiomeRefs?.waterwheelPivot) {
          fauna.windmillBiomeRefs.waterwheelPivot.rotation.z -=
            dt * flowSpeed * 1.15 * animAmp;
        }
        if (fauna.windmillBiomeRefs) {
          const wb = fauna.windmillBiomeRefs;
          wb.creekWaterMat.opacity =
            0.78 - droughtFactor * 0.14 + Math.sin(elapsed * 1.8 * animAmp) * 0.025;
          if (wb.wheelRipple && wb.inletRipple && wb.rippleMat) {
            const rippleVis = droughtFactor < 0.78;
            wb.wheelRipple.visible = rippleVis;
            wb.inletRipple.visible = rippleVis;
            if (rippleVis) {
              const pA = ((elapsed * 0.68 * animAmp) % 1 + 1) % 1;
              const pB = ((elapsed * 0.54 * animAmp + 0.45) % 1 + 1) % 1;
              wb.wheelRipple.scale.setScalar(0.75 + pA * 0.65);
              wb.inletRipple.scale.setScalar(0.75 + pB * 0.75);
              wb.rippleMat.opacity =
                (0.28 + rainFactor * 0.14) * (1 - droughtFactor) * Math.sin(pA * Math.PI);
            }
          }
        }
      }

      if (allModules['legacy_stone_observatory']?.visible) {
        for (let i = 0; i < fauna.armillaryRings.length; i++) {
          fauna.armillaryRings[i].rotation.y += dt * (0.45 + observatorySpinImpulse * 2.2) * animAmp;
          fauna.armillaryRings[i].rotation.x = Math.sin(elapsed * 0.35) * 0.22 + observatorySpinImpulse * 0.25;
        }
        if (fauna.observatoryGlowMat && fauna.observatoryGlowSprite) {
          const obsPulse = 0.88 + 0.12 * Math.sin(elapsed * 1.8 * animAmp);
          fauna.observatoryGlowMat.opacity =
            (0.14 + nightAmount * 0.26 + starryNightFactor * 0.42 + observatorySpinImpulse * 0.28) * obsPulse;
          fauna.observatoryGlowSprite.scale.setScalar(
            1.15 + nightAmount * 0.2 + starryNightFactor * 0.55 + observatorySpinImpulse * 0.4 + Math.sin(elapsed * 1.8 * animAmp) * 0.06,
          );
        }
        if (fauna.observatoryMotes) {
          const om = fauna.observatoryMotes;
          const celestialMix =
            Math.max(nightAmount * 0.78, starryNightFactor) * (1 - rainFactor * 0.75);
          const obsMoteCount = Math.max(4, Math.round(om.moteSpecs.length * particleDensity));
          om.motes.visible = celestialMix > 0.04 && particleDensity > 0.15;
          if (om.motes.visible) {
            om.motes.count = obsMoteCount;
            om.moteMat.opacity = THREE.MathUtils.clamp(celestialMix * 0.82, 0, 0.88);
            _quatA.identity();
            for (let i = 0; i < obsMoteCount; i++) {
              const sp = om.moteSpecs[i];
              const ang = sp.angle + elapsed * sp.speed * animAmp;
              const mx = Math.cos(ang) * sp.radius;
              const mz = Math.sin(ang) * sp.radius;
              const my = sp.baseY + Math.sin(elapsed * sp.bobSpeed * animAmp + sp.phase) * 0.14;
              const twinkle =
                sp.scale *
                (0.65 + 0.45 * Math.sin(elapsed * 2.4 * animAmp + sp.phase)) *
                (0.6 + 0.4 * celestialMix);
              _vec3A.set(mx, my, mz);
              _vec3B.set(twinkle, twinkle, twinkle);
              _mat4A.compose(_vec3A, _quatA, _vec3B);
              om.motes.setMatrixAt(i, _mat4A);
            }
            om.motes.instanceMatrix.needsUpdate = true;
          }
        }
        const archBoost = lodState?.archipelagoFade ?? 0;
        const cosmicBoost = lodState?.cosmicFade ?? 0;
        const satHaloScale = 2.1 + archBoost * 1.35 + cosmicBoost * 1.75 + starryNightFactor * 0.45;
        const satHaloOpacity =
          (0.14 + nightAmount * 0.18 + archBoost * 0.24 + cosmicBoost * 0.22 + starryNightFactor * 0.16) *
          (0.88 + 0.12 * Math.sin(elapsed * 1.9 * animAmp));
        for (let i = 0; i < fauna.observatoryIslets.length; i++) {
          const isl = fauna.observatoryIslets[i];
          const ang = isl.baseAngle + elapsed * isl.orbitSpeed * animAmp;
          const bob = Math.sin(elapsed * isl.bobSpeed * animAmp + isl.phase) * 0.14;
          isl.group.position.set(
            Math.cos(ang) * isl.orbitRadius,
            isl.baseY + bob,
            Math.sin(ang) * isl.orbitRadius,
          );
          isl.group.rotation.y = -ang + Math.sin(elapsed * 0.25 + isl.phase) * 0.08;
          isl.beaconMat.opacity = Math.min(0.82, satHaloOpacity);
          isl.beaconSprite.scale.setScalar(satHaloScale);
        }
      }

      if (fauna.templeAura && allModules['legacy_temple']?.visible) {
        const ta = fauna.templeAura;
        const pulse = 0.5 + 0.5 * Math.sin(elapsed * 2.0 * animAmp);
        const duskMix = THREE.MathUtils.smoothstep(nightAmount, 0.06, 0.78);
        const duskNightBoost = (1 + duskMix * 0.85) * (1 + templePulseImpulse * 0.75);
        ta.haloRing.scale.setScalar(0.96 + pulse * 0.12 + templePulseImpulse * 0.18);
        ta.haloRing.rotation.z = elapsed * (0.22 + templePulseImpulse * 0.55) * animAmp;
        ta.haloMat.opacity = (0.26 + pulse * 0.2) * duskNightBoost;
        ta.auraMat.opacity = (0.075 + pulse * 0.075) * duskNightBoost;
        ta.auraDome.rotation.y = elapsed * (0.16 + templePulseImpulse * 0.45) * animAmp;
        ta.altarOrb.rotation.y = elapsed * (1.05 + templePulseImpulse * 2.1) * animAmp;
        ta.altarOrb.position.y = 0.62 + Math.sin(elapsed * 2.2 * animAmp) * 0.045 + templePulseImpulse * 0.12;
        ta.glowSprite.position.y = ta.altarOrb.position.y + 0.08;
        ta.glowSprite.scale.setScalar(1.38 + pulse * 0.22 + duskMix * 0.28 + templePulseImpulse * 0.48);
        ta.glowMat.opacity = (0.22 + pulse * 0.18) * duskNightBoost;

        const motesLimit = Math.max(4, Math.round(ta.moteSpecs.length * particleDensity));
        ta.motes.count = motesLimit;
        _quatA.identity();
        for (let m = 0; m < motesLimit; m++) {
          const ms = ta.moteSpecs[m];
          const cycle =
            ((elapsed * ms.speed * animAmp * 0.35 + ms.phase / (Math.PI * 2)) % 1 + 1) % 1;
          const ang = ms.phase + elapsed * ms.speed * animAmp;
          const mx = Math.cos(ang) * ms.radius;
          const mz = Math.sin(ang) * ms.radius;
          const my = ms.baseY + cycle * 1.45;
          const s = Math.max(0.05, Math.sin(cycle * Math.PI) * (0.76 + nightAmount * 0.5 + templePulseImpulse * 0.4));
          _vec3A.set(mx, my, mz);
          _vec3B.set(s, s, s);
          _mat4A.compose(_vec3A, _quatA, _vec3B);
          ta.motes.setMatrixAt(m, _mat4A);
        }
        ta.motes.instanceMatrix.needsUpdate = true;
      }

      if (fauna.excavationAnim && allModules['legacy_excavation']?.visible) {
        const ea = fauna.excavationAnim;
        ea.inlayMat.emissiveIntensity =
          (0.35 + nightAmount * 0.72 + excavationPulseImpulse * 0.95) * (0.9 + 0.1 * Math.sin(elapsed * 1.4 * animAmp));

        const exMoteLimit = Math.max(3, Math.round(ea.moteSpecs.length * particleDensity));
        ea.motes.visible = particleDensity > 0.12 && rainFactor < 0.75;
        if (ea.motes.visible) {
          ea.motes.count = exMoteLimit;
          ea.moteMat.opacity = Math.min(0.95, (0.28 + nightAmount * 0.36 + excavationPulseImpulse * 0.42) * (1 - rainFactor * 0.6));
          _quatA.identity();
          for (let i = 0; i < exMoteLimit; i++) {
            const ms = ea.moteSpecs[i];
            const ang = ms.angle + elapsed * ms.speed * (1 + excavationPulseImpulse * 1.8) * animAmp;
            const mx = Math.cos(ang) * ms.radius;
            const mz = Math.sin(ang) * ms.radius;
            const my = ms.baseY + Math.sin(elapsed * 1.35 * animAmp + ms.phase) * 0.12;
            const s = (0.7 + excavationPulseImpulse * 0.45) + 0.3 * Math.sin(elapsed * 2.1 * animAmp + ms.phase);
            _vec3A.set(mx, my, mz);
            _vec3B.set(s, s, s);
            _mat4A.compose(_vec3A, _quatA, _vec3B);
            ea.motes.setMatrixAt(i, _mat4A);
          }
          ea.motes.instanceMatrix.needsUpdate = true;
        }

        for (let t = 0; t < ea.treasures.length; t++) {
          const tr = ea.treasures[t];
          let isRevealed = false;
          for (let r = 0; r < revealedExcavationIds.length; r++) {
            if (revealedExcavationIds[r] === tr.id) {
              isRevealed = true;
              break;
            }
          }
          const targetY = isRevealed ? tr.revealedY : tr.concealedY;
          tr.objectPivot.position.y = reducedMotion
            ? targetY
            : THREE.MathUtils.damp(tr.objectPivot.position.y, targetY, 4.2, dt);
          const glintPulse = 0.65 + 0.35 * Math.sin(elapsed * 2.2 * animAmp + tr.sparklePhase);
          const glintOpacity = isRevealed ? (0.22 + nightAmount * 0.32 + excavationPulseImpulse * 0.28) * glintPulse : 0;
          tr.sparkleMat.opacity = glintOpacity;
          tr.sparkleSprite.visible = glintOpacity > 0.02;
          if (tr.sparkleSprite.visible) {
            tr.sparkleSprite.scale.setScalar(0.36 + 0.12 * glintPulse + excavationPulseImpulse * 0.18);
          }
        }
      }

      if (fauna.carillonAnim && allModules['legacy_bell_tower']?.visible) {
        const ca = fauna.carillonAnim;
        const swingAmp = (0.045 + breezeFactor * 0.04 + bellChimeImpulse * 0.26) * animAmp;
        for (let i = 0; i < ca.bells.length; i++) {
          const b = ca.bells[i];
          b.pivot.rotation.z =
            Math.sin(elapsed * (3.2 + bellChimeImpulse * 2.0) + b.phase) *
            swingAmp *
            b.swayWeight;
        }
        ca.glowMat.opacity =
          (0.14 + nightAmount * 0.3 + bellChimeImpulse * 0.35) *
          (0.9 + 0.1 * Math.sin(elapsed * 1.6 * animAmp));
        ca.glowSprite.scale.setScalar(1.25 + nightAmount * 0.24 + bellChimeImpulse * 0.42);
      }

      if (fauna.moonPoolAnim && allModules['legacy_tide_gate']?.visible) {
        const mp = fauna.moonPoolAnim;
        const tide = getMoonTideInfo(nowMs, overrideHours);
        const waterY = THREE.MathUtils.lerp(mp.waterMinY, mp.waterMaxY, tide.tideLevel);
        mp.waterMesh.position.y = waterY;
        mp.rippleMesh.position.y = waterY + 0.024;
        const mpRippleScale = (0.88 + waterRippleImpulse * 0.25) + (0.16 + waterRippleImpulse * 0.12) * Math.sin(elapsed * (1.35 + waterRippleImpulse * 2.2) * animAmp);
        mp.rippleMesh.scale.setScalar(mpRippleScale);
        mp.rippleMat.opacity =
          (0.18 + tide.tideLevel * 0.24 + nightAmount * 0.18 + waterRippleImpulse * 0.36) * (reducedMotion ? 0.8 : 1);

        const marshBoost = biomeId === 'coastal_marsh' ? 1.25 : 1.0;
        const nightGlow = Math.max(THREE.MathUtils.smoothstep(nightAmount, 0.16, 0.85), waterRippleImpulse * 0.72);
        mp.runeGlowMat.emissiveIntensity =
          (0.18 + nightGlow * (0.78 + tide.tideLevel * 0.55) * marshBoost + waterRippleImpulse * 0.65) *
          (0.9 + 0.1 * Math.sin(elapsed * 1.8 * animAmp));
        mp.glowMat.opacity =
          (0.08 + nightGlow * (0.28 + tide.tideLevel * 0.2) * marshBoost + waterRippleImpulse * 0.25) *
          (0.92 + 0.08 * Math.sin(elapsed * 1.5 * animAmp));
        mp.glowSprite.scale.setScalar(1.6 + nightGlow * 0.5 + tide.tideLevel * 0.28 + waterRippleImpulse * 0.45);

        const mpActive = Math.max(4, Math.round(mp.moteSpecs.length * particleDensity));
        mp.motes.visible = nightGlow > 0.03 && particleDensity > 0.15;
        if (mp.motes.visible) {
          mp.motes.count = mpActive;
          mp.moteMat.opacity = Math.min(
            0.92,
            nightGlow * (0.45 + tide.tideLevel * 0.4) * marshBoost,
          );
          _quatA.identity();
          for (let i = 0; i < mpActive; i++) {
            const ms = mp.moteSpecs[i];
            const ang = ms.angle + elapsed * ms.speed * animAmp;
            const mx = Math.cos(ang) * ms.radius;
            const mz = Math.sin(ang) * ms.radius;
            const bob = Math.sin(elapsed * 1.8 * animAmp + ms.angle * 2) * 0.045 * animAmp;
            const my = waterY + 0.06 + ms.baseY + bob;
            const s = 0.72 + 0.32 * Math.sin(elapsed * 3.1 * animAmp + ms.angle);
            _vec3A.set(mx, my, mz);
            _vec3B.set(s, s, s);
            _mat4A.compose(_vec3A, _quatA, _vec3B);
            mp.motes.setMatrixAt(i, _mat4A);
          }
          mp.motes.instanceMatrix.needsUpdate = true;
        }
      }
    }

    // Tent & awning cloth flutter physics
    for (let i = 0; i < fauna.tentActors.length; i++) {
      const ft = tentFlutterTimers[i];
      if (ft <= 0) continue;
      const nextFt = Math.max(0, ft - dt * 0.72);
      tentFlutterTimers[i] = nextFt;
      const tActor = fauna.tentActors[i];
      if (nextFt <= 0.002 || reducedMotion) {
        tActor.pivot.rotation.x = tActor.baseRotX;
        tActor.pivot.rotation.z = tActor.baseRotZ;
        tActor.pivot.scale.set(1, 1, 1);
      } else {
        const decay = nextFt * nextFt;
        const flutterA = Math.sin((1 - nextFt) * Math.PI * 6.5) * decay;
        const flutterB = Math.cos((1 - nextFt) * Math.PI * 9.0) * decay;
        tActor.pivot.rotation.z = tActor.baseRotZ + flutterA * 0.14;
        tActor.pivot.rotation.x = tActor.baseRotX + flutterB * 0.1;
        tActor.pivot.scale.set(
          1 + flutterA * 0.055,
          1 - Math.abs(flutterA) * 0.035,
          1 - flutterB * 0.045,
        );
      }
    }

    // Building squash-stretch tap bounce
    for (let i = 0; i < fauna.buildingActors.length; i++) {
      const bt = buildingBounceTimers[i];
      if (bt <= 0) continue;
      const nextBt = Math.max(0, bt - dt * 1.45);
      buildingBounceTimers[i] = nextBt;
      const bActor = fauna.buildingActors[i];
      if (nextBt <= 0.002 || reducedMotion) {
        bActor.pivot.scale.set(1, bActor.baseScaleY, 1);
      } else {
        const env = Math.sin((1 - nextBt) * Math.PI) * nextBt;
        const wave = Math.sin((1 - nextBt) * Math.PI * 2.5) * env;
        bActor.pivot.scale.set(
          1 - wave * 0.045,
          bActor.baseScaleY + wave * 0.075,
          1 - wave * 0.045,
        );
      }
    }

    // Pooled Chimney & Hearth World-Tap Smoke Plumes
    let activeSmokeCount = 0;
    _quatA.identity();
    for (let i = 0; i < TAP_SMOKE_POOL; i++) {
      const p = tapSmokePool[i];
      if (!p.active) continue;
      p.age += dt;
      if (p.age >= p.life) {
        p.active = false;
        continue;
      }
      if (p.age < 0) continue;
      const u = p.age / p.life;
      p.x += (p.vx + breezeFactor * 0.24 - rainFactor * 0.12) * dt;
      p.y += p.vy * (1 - u * 0.25) * dt;
      p.z += p.vz * dt;
      const puffScale =
        p.scale * (0.45 + u * 1.35) * Math.sin(u * Math.PI);
      if (puffScale <= 0.01) continue;
      _vec3A.set(p.x, p.y, p.z);
      _vec3B.set(puffScale, puffScale * 0.88, puffScale);
      _mat4A.compose(_vec3A, _quatA, _vec3B);
      tapSmokeMesh.setMatrixAt(activeSmokeCount, _mat4A);
      activeSmokeCount++;
    }
    tapSmokeMesh.visible = activeSmokeCount > 0;
    if (tapSmokeMesh.visible) {
      tapSmokeMesh.count = activeSmokeCount;
      tapSmokeMesh.instanceMatrix.needsUpdate = true;
    }

    for (let i = 0; i < fauna.floatingBoats.length; i++) {
      const fb = fauna.floatingBoats[i];
      if (fb.podId && (!slotGroups[8].visible || !fauna.villageBuildPods[fb.podId].visible)) {
        continue;
      }
      if (fb.orbit) {
        const t = elapsed * 0.24 * animAmp + fb.phase;
        const r = ISLAND_RADIUS + 1.45;
        fb.mesh.position.set(
          Math.cos(t) * r,
          fb.baseY + Math.sin(elapsed * 1.6 * animAmp) * 0.06,
          Math.sin(t) * r,
        );
        fb.mesh.rotation.y = Math.atan2(-Math.sin(t), Math.cos(t));
      } else {
        const rockBoost = waterRippleImpulse * 0.085 * animAmp;
        fb.mesh.position.y = fb.baseY + Math.sin(elapsed * 1.8 * animAmp + fb.phase) * (0.025 + waterRippleImpulse * 0.02);
        fb.mesh.rotation.z = Math.sin(elapsed * (1.3 + waterRippleImpulse * 2.5) * animAmp) * (0.04 + rockBoost);
      }
    }

    if (slotGroups[8].visible) {
      for (let i = 0; i < fauna.plazaBees.length; i++) {
        const pb = fauna.plazaBees[i];
        const bt = elapsed * pb.speed * creatureAmp + pb.phase;
        pb.group.position.set(
          pb.centerX + Math.cos(bt) * pb.radius,
          pb.baseY + Math.sin(bt * 2.4) * 0.045,
          pb.centerZ + Math.sin(bt * 1.15) * pb.radius,
        );
        pb.group.rotation.y = Math.atan2(-Math.sin(bt), Math.cos(bt * 1.15) * 1.15);
      }
      if (fauna.roofFinchesGroup.visible) {
        fauna.roofFinchesGroup.position.y =
          Math.max(0, Math.sin(elapsed * 2.8 * creatureAmp)) * 0.018;
      }
    }

    for (let i = 0; i < fauna.villagers.length; i++) {
      const item = fauna.villagers[i];
      if (item.moduleKey === 'primal_camp') {
        if (!fauna.primalCampGroup.visible) continue;
      } else {
        const isCommons = item.moduleKey === 'village_commons';
        const slotIdx = isCommons ? 8 : (MODULE_SLOTS[item.moduleKey] ?? 9) - 1;
        const mod = isCommons ? fauna.villageCommonsGroup : allModules[item.moduleKey];
        if (!slotGroups[slotIdx].visible || !mod || !mod.visible) continue;
        if (item.podId && !fauna.villageBuildPods[item.podId].visible) continue;
      }

      const v = item.actor;
      const reactT = villagerReactTimers[i];
      if (reactT > 0) {
        villagerReactTimers[i] = Math.max(0, reactT - dt);
      }
      const isReacting = reactT > 0 && !reducedMotion;

      if (v.mode === 'walk') {
        const t = elapsed * v.speed * creatureAmp + v.phase;
        const vx = v.centerX + Math.cos(t) * v.radiusX;
        const vz = v.centerZ + Math.sin(t) * v.radiusZ;
        const dx = -Math.sin(t) * v.radiusX;
        const dz = Math.cos(t) * v.radiusZ;
        const stride = Math.sin(elapsed * 6.5 * creatureAmp + v.phase);
        const reactP = isReacting ? 1 - reactT / 1.35 : 0;
        const reactHop = isReacting
          ? Math.abs(Math.sin(reactP * Math.PI * 2)) * 0.14 * Math.sin(reactP * Math.PI)
          : 0;
        const bounce = Math.abs(stride) * 0.025 + reactHop;

        _vec3A.set(vx, groundHeightAt(vx, vz) + bounce, vz);
        v.group.position.copy(_vec3A);
        v.group.rotation.y =
          Math.atan2(dx, dz) +
          (isReacting ? Math.sin(reactP * Math.PI * 2) * 0.42 : 0);
        v.legL.rotation.x = stride * 0.55;
        v.legR.rotation.x = -stride * 0.55;
        if (isReacting) {
          v.armL.rotation.x = -2.1 + Math.sin(elapsed * 13) * 0.32;
          v.armR.rotation.x = -2.35 + Math.cos(elapsed * 14) * 0.35;
        } else {
          v.armL.rotation.x = -stride * 0.45;
          v.armR.rotation.x = stride * 0.45;
        }
      } else if (v.mode === 'work') {
        const workWave = Math.sin(elapsed * v.speed * creatureAmp + v.phase);
        const reactP = isReacting ? 1 - reactT / 1.35 : 0;
        const reactHop = isReacting
          ? Math.abs(Math.sin(reactP * Math.PI * 2)) * 0.12 * Math.sin(reactP * Math.PI)
          : 0;
        v.group.position.set(v.centerX, groundHeightAt(v.centerX, v.centerZ) + reactHop, v.centerZ);
        v.group.rotation.y =
          v.baseRotY + workWave * 0.22 + (isReacting ? Math.sin(reactP * Math.PI * 2) * 0.52 : 0);
        v.legL.rotation.x = 0;
        v.legR.rotation.x = 0;
        if (isReacting) {
          v.armL.rotation.x = -2.0 + Math.sin(elapsed * 12) * 0.3;
          v.armR.rotation.x = -2.4 + Math.cos(elapsed * 14) * 0.35;
        } else {
          v.armL.rotation.x = -0.35 + workWave * 0.22;
          v.armR.rotation.x = -0.62 - workWave * 0.42;
        }
      } else {
        const sway = Math.sin(elapsed * v.speed * creatureAmp + v.phase);
        const reactP = isReacting ? 1 - reactT / 1.35 : 0;
        const reactHop = isReacting
          ? Math.abs(Math.sin(reactP * Math.PI * 2)) * 0.12 * Math.sin(reactP * Math.PI)
          : 0;
        const hop = Math.max(0, Math.sin(elapsed * v.speed * 1.5 * creatureAmp + v.phase)) * 0.06 + reactHop;
        v.group.position.y = groundHeightAt(v.centerX, v.centerZ) + hop;
        v.group.rotation.y = v.baseRotY + sway * 0.28 + (isReacting ? Math.sin(reactP * Math.PI * 2) * 0.55 : 0);
        if (isReacting) {
          v.armL.rotation.x = -2.25 + Math.sin(elapsed * 14) * 0.35;
          v.armR.rotation.x = -2.25 - Math.sin(elapsed * 14) * 0.35;
        } else {
          v.armL.rotation.x = -1.2 + sway * 0.45;
          v.armR.rotation.x = -1.2 - sway * 0.45;
        }
      }
    }
  };

  const dispose = () => {
    microLife.dispose();
    for (let i = 0; i < geometries.length; i++) geometries[i].dispose();
    for (let i = 0; i < localMaterials.length; i++) localMaterials[i].dispose();
    for (let i = 0; i < slotGroups.length; i++) islandGroup.remove(slotGroups[i]);
    islandGroup.remove(fauna.primalCampGroup);
    islandGroup.remove(speciesTouchGroup);
    islandGroup.remove(tapSmokeMesh);
    islandGroup.remove(pooledFireLight);
    islandGroup.remove(pooledLanternLight);
    islandGroup.remove(focalGroup);
  };

  return {
    slotGroups,
    layerProgress,
    getObservatoryTapTarget,
    getObservatorySatelliteTargets: () =>
      slotGroups[9].visible && allModules['legacy_stone_observatory']?.visible
        ? fauna.observatorySatelliteTargets
        : [],
    getSpeciesTouchTargets,
    triggerSpeciesSpotCue,
    getWorldTouchTargets,
    triggerWorldTouch,
    triggerFeedback,
    triggerBellChime,
    update,
    dispose,
  };
}
