import * as THREE from 'three';
import { BIOME_DEFS, getOptionById } from '../../game/layerCatalog';
import { BiomeId, LayerSlot, TendAction } from '../../types/world';
import {
  ASHLAND_SOIL_COLOR,
  AtollMaterialLibrary,
  BARE_SOIL_COLOR,
  DROUGHT_GRASS_COLOR,
  DROUGHT_LEAF_BLOSSOM_COLOR,
  DROUGHT_LEAF_MINT_COLOR,
  DROUGHT_LEAF_SAGE_COLOR,
  DROUGHT_SOIL_COLOR,
  DROUGHT_SPROUT_COLOR,
  FUNGAL_SOIL_COLOR,
  HEALTHY_GRASS_COLOR,
  HEALTHY_LEAF_BLOSSOM_COLOR,
  HEALTHY_LEAF_MINT_COLOR,
  HEALTHY_LEAF_SAGE_COLOR,
  HEALTHY_SPROUT_COLOR,
  MARSH_SOIL_COLOR,
  STEPPE_SOIL_COLOR,
  TEMPERATE_SOIL_COLOR,
} from '../materials';
import {
  _colorA,
  _colorB,
  _mat4A,
  _quatA,
  _vec3A,
  _vec3B,
  easeOutBack,
  easeOutCubic,
  groundHeightAt,
  POND_CENTER_X,
  POND_CENTER_Z,
} from '../mathUtils';
import { buildEcologyModules } from './ecologyBuilders';
import { buildFaunaSettlementModules } from './faunaSettlementBuilders';

export interface TerrariumFeedbackCue {
  kind: 'emerge' | 'biome' | 'tend' | 'steer';
  slot?: LayerSlot;
  action?: TendAction;
  biomeId?: BiomeId | null;
}

export interface LayersController {
  slotGroups: THREE.Group[];
  layerProgress: number[];
  triggerFeedback: (cue: TerrariumFeedbackCue) => void;
  update: (
    targetLayer: number,
    selectedOptions: Partial<Record<LayerSlot, string>>,
    biomeId: BiomeId | null,
    elapsed: number,
    delta: number,
    nightAmount: number,
    rainFactor: number,
    droughtFactor: number,
    reducedMotion: boolean,
  ) => void;
  dispose: () => void;
}

const MODULE_SLOTS: Record<string, LayerSlot> = {
  foundation_basalt: 1,
  soil_loam: 2,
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
  legacy_windmill_festival: 10,
  legacy_sky_shrine: 10,
  legacy_fire_beacon: 10,
  legacy_stone_observatory: 10,
};

function getAnchorForCue(
  cue: TerrariumFeedbackCue,
  outPos: THREE.Vector3,
): { radius: number; colorHex: string; priority: number } {
  if (cue.kind === 'biome') {
    const bHex = cue.biomeId ? BIOME_DEFS[cue.biomeId].accentHex : '#7edbb0';
    outPos.set(0.25, groundHeightAt(0.25, 0.25) + 0.08, 0.25);
    return { radius: 3.15, colorHex: bHex, priority: 4 };
  }

  if (cue.kind === 'tend') {
    if (cue.action === 'moisture') {
      outPos.set(POND_CENTER_X * 0.7, groundHeightAt(0.9, 0.5) + 0.08, 0.5);
      return { radius: 2.3, colorHex: '#8fd3f4', priority: 1 };
    }
    if (cue.action === 'shelter') {
      outPos.set(-0.6, groundHeightAt(-0.6, -0.4) + 0.14, -0.4);
      return { radius: 2.45, colorHex: '#f5cb86', priority: 1 };
    }
    if (cue.action === 'soil') {
      outPos.set(-0.3, groundHeightAt(-0.3, 0.3) + 0.08, 0.3);
      return { radius: 2.2, colorHex: '#8ed6b5', priority: 1 };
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
      return { radius: 2.4, colorHex, priority };
    case 3:
      outPos.set(0.5, groundHeightAt(0.5, 0.3) + 0.07, 0.3);
      return { radius: 2.7, colorHex, priority };
    case 4:
      outPos.set(-0.35, groundHeightAt(-0.35, 0.35) + 0.08, 0.35);
      return { radius: 2.1, colorHex, priority };
    case 5:
      outPos.set(POND_CENTER_X, groundHeightAt(POND_CENTER_X, POND_CENTER_Z) + 0.09, POND_CENTER_Z);
      return { radius: 1.5, colorHex, priority };
    case 6:
      outPos.set(0.15, groundHeightAt(0.15, 0.15) + 0.42, 0.15);
      return { radius: 2.1, colorHex, priority };
    case 7:
      outPos.set(-0.4, groundHeightAt(-0.4, -0.3) + 0.35, -0.3);
      return { radius: 2.85, colorHex, priority };
    case 8:
      outPos.set(1.55, groundHeightAt(1.55, -0.9) + 0.12, -0.9);
      return { radius: 1.45, colorHex, priority };
    case 9:
      outPos.set(-0.6, groundHeightAt(-0.6, -0.4) + 0.12, -0.4);
      return { radius: 2.35, colorHex, priority };
    case 10:
    default:
      outPos.set(-1.65, groundHeightAt(-1.65, -1.1) + 0.2, -1.1);
      return { radius: 2.1, colorHex, priority };
  }
}

export function buildWorldLayers(
  islandGroup: THREE.Group,
  mats: AtollMaterialLibrary,
  initialLayer = 1,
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
  let cueRemaining = 0;
  let cueDuration = 1.15;
  let cueRadius = 2.0;
  const cueOrigin = new THREE.Vector3();

  const triggerFeedback = (cue: TerrariumFeedbackCue) => {
    const meta = getAnchorForCue(cue, _vec3B);
    // Avoid overlapping or downgrading a stronger emergence/biome ring in the same moment
    if (cueRemaining > 0.75 && meta.priority < activeCuePriority) {
      return;
    }
    activeCuePriority = meta.priority;
    cueOrigin.copy(_vec3B);
    cueRadius = meta.radius;
    cueDuration = cue.kind === 'biome' ? 1.45 : cue.kind === 'emerge' ? 1.25 : 0.95;
    cueRemaining = cueDuration;

    outerRingMat.color.set(meta.colorHex);
    moteMat.color.set(meta.colorHex);
    focalGroup.position.copy(cueOrigin);
  };

  // Cached per-slot selection strings to skip module visibility traversal on unchanged frames
  const prevSelectedBySlot: Array<string | undefined> = new Array(10).fill(undefined);
  const activeVisualSet = new Set<string>();
  const prevTargetFlags = Array.from({ length: 10 }, (_, i) => i + 1 <= initialLayer);
  const pulseRemaining = new Array<number>(10).fill(0);

  const update = (
    targetLayer: number,
    selectedOptions: Partial<Record<LayerSlot, string>>,
    biomeId: BiomeId | null,
    elapsed: number,
    delta: number,
    nightAmount: number,
    rainFactor: number,
    droughtFactor: number,
    reducedMotion: boolean,
  ) => {
    const dt = Math.min(delta, 0.08);
    const animAmp = reducedMotion ? 0.15 : 1.0;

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
      activeVisualSet.add('foundation_basalt');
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
          grp.scale.setScalar(Math.max(0.001, baseScale + pulseBump));
          grp.position.y = (1 - easeOutCubic(p)) * -0.22;
        }
      }
    }

    if (highestNewSlot !== null) {
      if (highestNewSlot === 3) {
        triggerFeedback({ kind: 'biome', slot: 3, biomeId });
      } else {
        triggerFeedback({ kind: 'emerge', slot: highestNewSlot });
      }
    }

    // 1b. Update pooled Focal Highlight Ring & Rising Motes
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

    // 2. Soil & foliage color transitions across Layer 2 living soil + 5 Layer 3 biomes + Drought
    const greenFactor = THREE.MathUtils.clamp(layerProgress[1], 0, 1);
    const biomeFactor = THREE.MathUtils.clamp(layerProgress[2], 0, 1);

    _colorB.copy(TEMPERATE_SOIL_COLOR);
    if (biomeId === 'coastal_marsh') {
      _colorB.lerp(MARSH_SOIL_COLOR, biomeFactor);
    } else if (biomeId === 'volcanic_ashland') {
      _colorB.lerp(ASHLAND_SOIL_COLOR, biomeFactor);
    } else if (biomeId === 'dry_steppe') {
      _colorB.lerp(STEPPE_SOIL_COLOR, biomeFactor);
    } else if (biomeId === 'fungal_hollow') {
      _colorB.lerp(FUNGAL_SOIL_COLOR, biomeFactor);
    }
    _colorA.copy(BARE_SOIL_COLOR).lerp(_colorB, greenFactor);
    _colorA.lerp(DROUGHT_SOIL_COLOR, droughtFactor * greenFactor);
    mats.soil.color.copy(_colorA);

    mats.grass.color.copy(HEALTHY_GRASS_COLOR).lerp(DROUGHT_GRASS_COLOR, droughtFactor);
    mats.sprout.color.copy(HEALTHY_SPROUT_COLOR).lerp(DROUGHT_SPROUT_COLOR, droughtFactor);
    mats.leafMint.color.copy(HEALTHY_LEAF_MINT_COLOR).lerp(DROUGHT_LEAF_MINT_COLOR, droughtFactor);
    mats.leafSage.color.copy(HEALTHY_LEAF_SAGE_COLOR).lerp(DROUGHT_LEAF_SAGE_COLOR, droughtFactor);
    mats.leafBlossom.color
      .copy(HEALTHY_LEAF_BLOSSOM_COLOR)
      .lerp(DROUGHT_LEAF_BLOSSOM_COLOR, droughtFactor);

    // 3. Water biome animations (Slot 3)
    const pondScale = THREE.MathUtils.lerp(1.0, 0.52, droughtFactor);
    const streamScale = THREE.MathUtils.lerp(
      1.0,
      0.001,
      THREE.MathUtils.clamp(droughtFactor * 1.4, 0, 1),
    );
    if (slotGroups[2].visible) {
      for (let i = 0; i < eco.waterFeatures.length; i++) {
        const wf = eco.waterFeatures[i];
        const mod = allModules[wf.moduleKey];
        if (!mod || !mod.visible) continue;

        wf.surfaceMesh.position.y =
          wf.baseY -
          droughtFactor * 0.022 +
          Math.sin(elapsed * 1.8) * 0.006 * animAmp * (1 - droughtFactor * 0.8);
        wf.surfaceMesh.scale.set(pondScale, 1, pondScale);

        for (let l = 0; l < wf.lilypads.length; l++) {
          const lp = wf.lilypads[l];
          lp.mesh.position.set(
            THREE.MathUtils.lerp(POND_CENTER_X, lp.baseX, pondScale),
            lp.baseY - droughtFactor * 0.022,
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
        for (let m = 0; m < wf.mistDroplets.length; m++) {
          const md = wf.mistDroplets[m];
          md.mesh.visible = streamScale > 0.1;
          if (!md.mesh.visible) continue;
          const t = ((elapsed * 0.75 + md.phase / (Math.PI * 2)) % 1 + 1) % 1;
          md.mesh.position.set(
            3.04 + md.offsetX,
            groundHeightAt(2.95, 2.45) - 0.1 - t * 2.05,
            2.52 + md.offsetZ,
          );
          md.mesh.scale.setScalar(Math.max(0.05, Math.sin(t * Math.PI) * 1.1 * streamScale));
        }
        for (let f = 0; f < wf.foamRings.length; f++) {
          const fr = wf.foamRings[f];
          const pulse = 1 + Math.sin(elapsed * 1.9 + f) * 0.03 * animAmp;
          fr.scale.set(pondScale * pulse, 1, pondScale * pulse);
        }
      }
    }

    // 4. Small Life animations (Slot 5)
    if (slotGroups[4].visible) {
      for (let i = 0; i < eco.smallCreatures.length; i++) {
        const sc = eco.smallCreatures[i];
        const mod = allModules[sc.moduleKey];
        if (!mod || !mod.visible) continue;
        const t = elapsed * sc.speed * animAmp + sc.phase;
        if (sc.kind === 'fish') {
          const r = sc.orbitRadius * pondScale;
          const fx = sc.centerX + Math.cos(t) * r;
          const fz = sc.centerZ + Math.sin(t) * r;
          sc.group.position.set(fx, sc.baseY - droughtFactor * 0.02, fz);
          sc.group.rotation.y = Math.atan2(-Math.sin(t), Math.cos(t));
          if (sc.limbA) sc.limbA.rotation.y = Math.sin(elapsed * 9 * animAmp + sc.phase) * 0.42;
        } else if (sc.kind === 'crab') {
          const cx = sc.centerX + Math.sin(t) * sc.orbitRadius;
          const cz = sc.centerZ + Math.cos(t * 0.7) * sc.orbitRadius * 0.5;
          sc.group.position.set(cx, groundHeightAt(cx, cz) + 0.055, cz);
          sc.group.rotation.y = Math.sin(t * 0.5) * 0.6;
        } else {
          const nx = sc.centerX + Math.cos(t) * sc.orbitRadius;
          const nz = sc.centerZ + Math.sin(t) * sc.orbitRadius * 0.8;
          sc.group.position.set(nx, sc.baseY, nz);
          sc.group.rotation.y = Math.atan2(-Math.sin(t), Math.cos(t) * 0.8);
          if (sc.limbA) sc.limbA.rotation.y = Math.sin(elapsed * 7 * animAmp + sc.phase) * 0.35;
        }
      }
    }

    // 5. Pollinators (Slot 6)
    if (slotGroups[5].visible) {
      mats.fireflyGlow.emissiveIntensity = THREE.MathUtils.lerp(0.6, 2.2, nightAmount);
      for (let i = 0; i < eco.wingedPollinators.length; i++) {
        const p = eco.wingedPollinators[i];
        const mod = allModules[p.moduleKey];
        if (!mod || !mod.visible) continue;
        p.group.visible = rainFactor < 0.65;
        if (!p.group.visible) continue;
        const t = elapsed * p.speed * animAmp + p.phase;
        const nx = p.centerX + Math.sin(t) * p.radiusX;
        const nz = p.centerZ + Math.sin(t * 2) * p.radiusZ * 0.6;
        const ny = p.baseY + Math.sin(t * 2.4) * 0.14;
        const dx = Math.cos(t) * p.radiusX * p.speed;
        const dz = Math.cos(t * 2) * p.radiusZ * 1.2 * p.speed;

        p.group.position.set(nx, ny, nz);
        p.group.rotation.y = Math.atan2(dx, dz);
        const flap = Math.sin(elapsed * p.flapSpeed * animAmp + p.phase) * 0.68;
        p.wingL.rotation.z = flap;
        p.wingR.rotation.z = -flap;
      }
    }

    // 6. Trees & Birds (Slot 7)
    if (slotGroups[6].visible) {
      for (let i = 0; i < fauna.trees.length; i++) {
        const tr = fauna.trees[i];
        const mod = allModules[tr.moduleKey];
        if (!mod || !mod.visible) continue;
        const windSway =
          Math.sin(elapsed * (2.0 + rainFactor * 2.5) + tr.phase) *
          (0.015 + rainFactor * 0.065) *
          animAmp;
        tr.group.rotation.z = windSway + droughtFactor * 0.05;
        tr.group.rotation.x = droughtFactor * 0.04;
        tr.crown.position.y = tr.baseCrownY - droughtFactor * 0.12;
        tr.crown.rotation.x = droughtFactor * 0.22;
        tr.crown.scale.set(
          1 - droughtFactor * 0.08,
          1 - droughtFactor * 0.12,
          1 - droughtFactor * 0.08,
        );
      }

      for (let i = 0; i < fauna.birds.length; i++) {
        const bird = fauna.birds[i];
        const mod = allModules[bird.moduleKey];
        if (!mod || !mod.visible) continue;
        if (bird.isPerched) {
          bird.group.rotation.z = Math.sin(elapsed * 2.1 + bird.phase) * 0.06 * animAmp;
          continue;
        }
        const t = elapsed * bird.speed * animAmp + bird.phase;
        const bx = Math.cos(t) * bird.orbitRadius;
        const bz = Math.sin(t) * bird.orbitRadius * 0.85;
        const by = bird.baseY + Math.sin(t * 2.0) * 0.22;
        bird.group.position.set(bx, by, bz);
        bird.group.rotation.y = Math.atan2(-Math.sin(t), Math.cos(t) * 0.85);
        const flap = Math.sin(elapsed * 11 * animAmp + bird.phase) * 0.58;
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
          const graze = Math.sin(elapsed * 0.9 * animAmp);
          lc.headGroup.rotation.x = 0.25 + Math.max(0, graze) * 0.38;
          lc.headGroup.rotation.y = Math.sin(elapsed * 0.45 * animAmp) * 0.18;
        } else if (lc.kind === 'fox') {
          const t = elapsed * 0.45 * animAmp + lc.phase;
          const fx = lc.centerX + Math.cos(t) * lc.radius;
          const fz = lc.centerZ + Math.sin(t) * lc.radius;
          lc.group.position.set(fx, groundHeightAt(fx, fz), fz);
          lc.group.rotation.y = Math.atan2(-Math.sin(t), Math.cos(t));
        } else if (lc.kind === 'turtle') {
          lc.group.rotation.z = Math.sin(elapsed * 1.1 * animAmp + lc.phase) * 0.04;
        } else if (lc.kind === 'ibex' && lc.headGroup) {
          lc.headGroup.rotation.y = Math.sin(elapsed * 0.6 * animAmp) * 0.32;
        }
      }
    }

    // 8. Settlements & Medieval Legacies (Slots 9 & 10) + Pooled Lights
    mats.windowLit.emissiveIntensity = THREE.MathUtils.lerp(0.05, 1.65, nightAmount);
    mats.lanternGlow.emissiveIntensity = THREE.MathUtils.lerp(0.25, 1.55, nightAmount);
    mats.sporeGlow.emissiveIntensity = THREE.MathUtils.lerp(0.55, 1.85, nightAmount);

    let lanternLightActive = false;
    if (slotGroups[9].visible) {
      for (let i = 0; i < fauna.lanternLightTargets.length; i++) {
        const lt = fauna.lanternLightTargets[i];
        const mod = allModules[lt.moduleKey];
        if (mod && mod.visible) {
          pooledLanternLight.position.copy(lt.position);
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
      const mod = allModules[fl.moduleKey];
      const slotIdx = (MODULE_SLOTS[fl.moduleKey] ?? 9) - 1;
      const active = Boolean(slotGroups[slotIdx].visible && mod && mod.visible);
      if (!active) continue;

      const fireScale = 1 - rainFactor * 0.45;
      const flicker =
        1 + Math.sin(elapsed * 11 * animAmp) * 0.14 + Math.cos(elapsed * 17) * 0.08;
      fl.outer.scale.set(fireScale, flicker * fireScale, fireScale);
      fl.inner.scale.set(fireScale, (0.95 + (flicker - 1) * 1.2) * fireScale, fireScale);

      // Prefer the tall beacon light if both hearth and beacon are active
      if (!fireLightActive || fl.isBeacon) {
        pooledFireLight.position.copy(fl.lightPos);
        pooledFireLight.color.setHex(fl.lightColor);
        pooledFireLight.distance = fl.lightDistance;
        pooledFireLight.intensity =
          layerProgress[slotIdx] * THREE.MathUtils.lerp(0.6, 2.1, nightAmount) * flicker * fireScale;
        fireLightActive = true;
      }

      for (let s = 0; s < fl.smokePuffs.length; s++) {
        const sp = fl.smokePuffs[s];
        const t = ((elapsed * 0.28 * animAmp + sp.phase) % 1 + 1) % 1;
        sp.mesh.position.set(
          sp.offsetX + Math.sin(elapsed * 1.3 + s) * 0.09 * t - rainFactor * 0.25 * t,
          0.32 + t * 1.45,
          sp.offsetZ + Math.cos(elapsed * 1.1 + s) * 0.07 * t,
        );
        sp.mesh.scale.setScalar((0.45 + t * 1.15) * (1 - t * 0.35));
      }
    }
    if (!fireLightActive) {
      pooledFireLight.intensity = 0;
    }

    if (slotGroups[9].visible) {
      for (let i = 0; i < fauna.windmillRotors.length; i++) {
        fauna.windmillRotors[i].rotation.z -= dt * (0.95 + rainFactor * 1.2) * animAmp;
      }
      for (let i = 0; i < fauna.armillaryRings.length; i++) {
        fauna.armillaryRings[i].rotation.y += dt * 0.45 * animAmp;
        fauna.armillaryRings[i].rotation.x = Math.sin(elapsed * 0.35) * 0.22;
      }
    }

    for (let i = 0; i < fauna.floatingBoats.length; i++) {
      const fb = fauna.floatingBoats[i];
      if (fb.orbit) {
        const t = elapsed * 0.28 * animAmp + fb.phase;
        const r = 5.15;
        fb.mesh.position.set(
          Math.cos(t) * r,
          fb.baseY + Math.sin(elapsed * 1.6) * 0.06,
          Math.sin(t) * r,
        );
        fb.mesh.rotation.y = Math.atan2(-Math.sin(t), Math.cos(t));
      } else {
        fb.mesh.position.y = fb.baseY + Math.sin(elapsed * 1.8 * animAmp + fb.phase) * 0.025;
        fb.mesh.rotation.z = Math.sin(elapsed * 1.3 * animAmp) * 0.04;
      }
    }

    for (let i = 0; i < fauna.villagers.length; i++) {
      const item = fauna.villagers[i];
      const mod = allModules[item.moduleKey];
      const slotIdx = (MODULE_SLOTS[item.moduleKey] ?? 9) - 1;
      if (!slotGroups[slotIdx].visible || !mod || !mod.visible) continue;

      const v = item.actor;
      if (v.mode === 'walk') {
        const t = elapsed * v.speed * animAmp + v.phase;
        const vx = v.centerX + Math.cos(t) * v.radiusX;
        const vz = v.centerZ + Math.sin(t) * v.radiusZ;
        const dx = -Math.sin(t) * v.radiusX;
        const dz = Math.cos(t) * v.radiusZ;
        const stride = Math.sin(elapsed * 6.5 * animAmp + v.phase);
        const bounce = Math.abs(stride) * 0.025;

        _vec3A.set(vx, groundHeightAt(vx, vz) + bounce, vz);
        v.group.position.copy(_vec3A);
        v.group.rotation.y = Math.atan2(dx, dz);
        v.legL.rotation.x = stride * 0.55;
        v.legR.rotation.x = -stride * 0.55;
        v.armL.rotation.x = -stride * 0.45;
        v.armR.rotation.x = stride * 0.45;
      } else {
        const sway = Math.sin(elapsed * v.speed * animAmp + v.phase);
        const hop = Math.max(0, Math.sin(elapsed * v.speed * 1.5 * animAmp + v.phase)) * 0.06;
        v.group.position.y = groundHeightAt(v.centerX, v.centerZ) + hop;
        v.group.rotation.y = v.baseRotY + sway * 0.28;
        v.armL.rotation.x = -1.2 + sway * 0.45;
        v.armR.rotation.x = -1.2 - sway * 0.45;
      }
    }
  };

  const dispose = () => {
    for (let i = 0; i < geometries.length; i++) geometries[i].dispose();
    for (let i = 0; i < localMaterials.length; i++) localMaterials[i].dispose();
    for (let i = 0; i < slotGroups.length; i++) islandGroup.remove(slotGroups[i]);
    islandGroup.remove(pooledFireLight);
    islandGroup.remove(pooledLanternLight);
    islandGroup.remove(focalGroup);
  };

  return { slotGroups, layerProgress, triggerFeedback, update, dispose };
}
