import * as THREE from 'three';
import { BIOME_DEFS, getStartingRelicDef } from '../game/layerCatalog';
import { BiomeId, LayerSlot, StackId, StartingRelicId } from '../types/world';
import { AtollMaterialLibrary } from './materials';
import { createRng } from './mathUtils';

export interface CosmicIslandSummary {
  islandId: string;
  islandName: string;
  seed: number;
  stackId: StackId;
  biomeId: BiomeId | null;
  effectiveBiomeId: BiomeId;
  unlockedLayer: LayerSlot;
  startingRelic: StartingRelicId;
  healthLabel: string;
}

export interface CosmicOrbProjection {
  islandId: string;
  islandName: string;
  subtitle: string;
  accentHex: string;
  x: number;
  y: number;
  visible: boolean;
  hovered: boolean;
}

export interface CosmicUpdateParams {
  islands: readonly CosmicIslandSummary[];
  activeIslandId: string;
  archipelagoFade: number;
  cosmicFade: number;
  observatoryActive: boolean;
  starryNightFactor: number;
  elapsed: number;
  delta: number;
  nightAmount: number;
  reducedMotion: boolean;
}

export interface CosmicSystemController {
  rootGroup: THREE.Group;
  getInteractiveTargets: () => THREE.Object3D[];
  getOrbWorldPosition: (islandId: string, out: THREE.Vector3) => boolean;
  setHoveredIsland: (islandId: string | null) => void;
  projectOrbLabels: (
    camera: THREE.Camera,
    width: number,
    height: number,
  ) => readonly CosmicOrbProjection[];
  update: (params: CosmicUpdateParams) => void;
  dispose: () => void;
}

export const MAX_COSMIC_SIBLING_ORBS = 5;
const ORBIT_RADII = [24.0, 33.5, 43.0, 52.5, 62.0] as const;
const ORBIT_HEIGHTS = [0.6, -0.8, 1.3, -1.1, 0.9] as const;
const STAR_ISLAND_COUNT = 110;
const STARDUST_COUNT = 120;

const BIOME_ORB_COLORS: Record<BiomeId, { core: string; atmo: string; accent: string }> = {
  temperate_grove: { core: '#86d4a4', atmo: '#c8f0d8', accent: '#6ec492' },
  coastal_marsh: { core: '#7acbe0', atmo: '#c4edf7', accent: '#5db9d4' },
  volcanic_ashland: { core: '#e59d84', atmo: '#f8cfbe', accent: '#e48868' },
  dry_steppe: { core: '#e9c88c', atmo: '#f9e6be', accent: '#ddb56a' },
  fungal_hollow: { core: '#b6a3e6', atmo: '#dfd4fa', accent: '#a78fe0' },
};

const RELIC_MOON_COLORS: Record<StartingRelicId, string> = {
  golden_crescent: '#ffd87a',
  crystal_geode: '#d4b4ff',
  copper_monolith: '#e8a27a',
};

interface OrbPoolSlot {
  group: THREE.Group;
  coreMesh: THREE.Mesh;
  coreMat: THREE.MeshStandardMaterial;
  atmoMesh: THREE.Mesh;
  atmoMat: THREE.MeshBasicMaterial;
  progressRing: THREE.Mesh;
  ringMat: THREE.MeshBasicMaterial;
  relicMoonlet: THREE.Mesh;
  moonMat: THREE.MeshStandardMaterial;
  glowSprite: THREE.Sprite;
  glowMat: THREE.SpriteMaterial;
  tapTarget: THREE.Mesh;
  orbitRing: THREE.Mesh;
  orbitRingMat: THREE.MeshBasicMaterial;
  hoverAmount: number;
  assignedIslandId: string | null;
  assignedName: string;
  assignedSubtitle: string;
  assignedAccent: string;
  orbitRadius: number;
  orbitHeight: number;
  baseAngle: number;
  orbitSpeed: number;
}

const _tmpVecA = new THREE.Vector3();
const _tmpVecB = new THREE.Vector3();
const _tmpQuat = new THREE.Quaternion();
const _tmpMat4 = new THREE.Matrix4();
const _tmpEuler = new THREE.Euler();
const _tmpColor = new THREE.Color();

export function createCosmicSystem(
  scene: THREE.Scene,
  mats: AtollMaterialLibrary,
  isSoftwareGl: boolean,
): CosmicSystemController {
  const rootGroup = new THREE.Group();
  rootGroup.name = 'cosmic-system-root';
  const geometries: THREE.BufferGeometry[] = [];
  const materials: THREE.Material[] = [];

  const trackGeo = <T extends THREE.BufferGeometry>(g: T): T => {
    geometries.push(g);
    return g;
  };
  const trackMat = <T extends THREE.Material>(m: T): T => {
    materials.push(m);
    return m;
  };

  // 1. Observatory inner orbital guide (r = 9.4) & companion sub-islands track (r = 12.45)
  const obsTrackGeo = trackGeo(new THREE.RingGeometry(9.35, 9.48, 72));
  obsTrackGeo.rotateX(-Math.PI / 2);
  const obsTrackMat = trackMat(
    new THREE.MeshBasicMaterial({
      color: '#b8d4ff',
      transparent: true,
      opacity: 0,
      side: THREE.DoubleSide,
      depthWrite: false,
      fog: false,
    }),
  );
  const obsTrackRing = new THREE.Mesh(obsTrackGeo, obsTrackMat);
  obsTrackRing.position.y = 0.24;
  obsTrackRing.visible = false;
  rootGroup.add(obsTrackRing);

  const subTrackGeo = trackGeo(new THREE.RingGeometry(12.38, 12.5, 72));
  subTrackGeo.rotateX(-Math.PI / 2);
  const subTrackMat = trackMat(
    new THREE.MeshBasicMaterial({
      color: '#a8e6dc',
      transparent: true,
      opacity: 0,
      side: THREE.DoubleSide,
      depthWrite: false,
      fog: false,
    }),
  );
  const subTrackRing = new THREE.Mesh(subTrackGeo, subTrackMat);
  subTrackRing.position.y = 0.22;
  subTrackRing.visible = false;
  rootGroup.add(subTrackRing);

  // 2. Active Island Sanctuary Cradle Halo & Tap Collider at (0,0,0) in Cosmic mode
  const cradleGeo = trackGeo(new THREE.RingGeometry(6.9, 7.22, 72));
  cradleGeo.rotateX(-Math.PI / 2);
  const cradleMat = trackMat(
    new THREE.MeshBasicMaterial({
      color: '#f9e3ad',
      transparent: true,
      opacity: 0,
      side: THREE.DoubleSide,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      fog: false,
    }),
  );
  const cradleRing = new THREE.Mesh(cradleGeo, cradleMat);
  cradleRing.position.y = 0.12;
  cradleRing.visible = false;
  rootGroup.add(cradleRing);

  const invisibleTapMat = trackMat(
    new THREE.MeshBasicMaterial({
      transparent: true,
      opacity: 0,
      depthWrite: false,
      colorWrite: false,
    }),
  );
  const activeTapGeo = trackGeo(new THREE.SphereGeometry(5.6, 12, 8));
  const activeTapTarget = new THREE.Mesh(activeTapGeo, invisibleTapMat);
  activeTapTarget.name = 'cosmic-active-island-target';
  activeTapTarget.userData = { cosmicActiveIsland: true };
  activeTapTarget.visible = false;
  rootGroup.add(activeTapTarget);

  // 3. Pool of 5 Real Sibling Island Composite Orbs
  const sharedCoreGeo = trackGeo(new THREE.IcosahedronGeometry(1.18, 1));
  const sharedAtmoGeo = trackGeo(new THREE.IcosahedronGeometry(1.48, 1));
  const sharedProgRingGeo = trackGeo(new THREE.TorusGeometry(1.9, 0.055, 6, 40));
  const sharedMoonGeo = trackGeo(new THREE.OctahedronGeometry(0.28, 0));
  const sharedTapGeo = trackGeo(new THREE.SphereGeometry(2.85, 10, 8));

  const orbPool: OrbPoolSlot[] = [];
  for (let i = 0; i < MAX_COSMIC_SIBLING_ORBS; i++) {
    const orbitRadius = ORBIT_RADII[i];
    const orbitHeight = ORBIT_HEIGHTS[i];

    const orbitGeo = trackGeo(
      new THREE.RingGeometry(orbitRadius - 0.065, orbitRadius + 0.065, 96),
    );
    orbitGeo.rotateX(-Math.PI / 2);
    const orbitRingMat = trackMat(
      new THREE.MeshBasicMaterial({
        color: '#d8cef2',
        transparent: true,
        opacity: 0,
        side: THREE.DoubleSide,
        depthWrite: false,
        fog: false,
      }),
    );
    const orbitRing = new THREE.Mesh(orbitGeo, orbitRingMat);
    orbitRing.position.y = orbitHeight;
    orbitRing.visible = false;
    rootGroup.add(orbitRing);

    const group = new THREE.Group();
    group.visible = false;

    const coreMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: '#86d4a4',
        emissive: '#385e4b',
        emissiveIntensity: 0.35,
        roughness: 0.68,
        metalness: 0.04,
        flatShading: true,
        transparent: true,
        opacity: 0,
        fog: false,
      }),
    );
    const coreMesh = new THREE.Mesh(sharedCoreGeo, coreMat);
    group.add(coreMesh);

    const atmoMat = trackMat(
      new THREE.MeshBasicMaterial({
        color: '#c8f0d8',
        transparent: true,
        opacity: 0,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        fog: false,
      }),
    );
    const atmoMesh = new THREE.Mesh(sharedAtmoGeo, atmoMat);
    group.add(atmoMesh);

    const ringMat = trackMat(
      new THREE.MeshBasicMaterial({
        color: '#f8e0a2',
        transparent: true,
        opacity: 0,
        depthWrite: false,
        fog: false,
      }),
    );
    const progressRing = new THREE.Mesh(sharedProgRingGeo, ringMat);
    progressRing.rotation.x = Math.PI * 0.42;
    progressRing.rotation.y = (i % 2 === 0 ? 1 : -1) * 0.22;
    group.add(progressRing);

    const moonMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: '#ffd87a',
        emissive: '#ffd87a',
        emissiveIntensity: 0.55,
        roughness: 0.42,
        metalness: 0.18,
        flatShading: true,
        transparent: true,
        opacity: 0,
        fog: false,
      }),
    );
    const relicMoonlet = new THREE.Mesh(sharedMoonGeo, moonMat);
    group.add(relicMoonlet);

    const glowMat = trackMat(
      new THREE.SpriteMaterial({
        map: mats.glowHaloTexture,
        color: '#d8f4e4',
        transparent: true,
        opacity: 0,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        fog: false,
      }),
    );
    const glowSprite = new THREE.Sprite(glowMat);
    glowSprite.scale.setScalar(6.4);
    group.add(glowSprite);

    const tapTarget = new THREE.Mesh(sharedTapGeo, invisibleTapMat);
    tapTarget.userData = { cosmicIslandId: '' };
    group.add(tapTarget);

    rootGroup.add(group);
    orbPool.push({
      group,
      coreMesh,
      coreMat,
      atmoMesh,
      atmoMat,
      progressRing,
      ringMat,
      relicMoonlet,
      moonMat,
      glowSprite,
      glowMat,
      tapTarget,
      orbitRing,
      orbitRingMat,
      hoverAmount: 0,
      assignedIslandId: null,
      assignedName: '',
      assignedSubtitle: '',
      assignedAccent: '#86d4a4',
      orbitRadius,
      orbitHeight,
      baseAngle: i * 1.38 + 0.55,
      orbitSpeed: (i % 2 === 0 ? 1 : -1) * (0.022 - i * 0.0022),
    });
  }

  // 4. Pooled Observatory Constellation Sightlines connecting (0,0.25,0) to sibling orbs
  const linePositions = new Float32Array(MAX_COSMIC_SIBLING_ORBS * 2 * 3);
  const lineGeo = trackGeo(new THREE.BufferGeometry());
  const lineAttr = new THREE.BufferAttribute(linePositions, 3);
  lineAttr.setUsage(THREE.DynamicDrawUsage);
  lineGeo.setAttribute('position', lineAttr);
  lineGeo.setDrawRange(0, 0);
  const sightlineMat = trackMat(
    new THREE.LineBasicMaterial({
      color: '#bcd8ff',
      transparent: true,
      opacity: 0,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      fog: false,
    }),
  );
  const sightlines = new THREE.LineSegments(lineGeo, sightlineMat);
  sightlines.frustumCulled = false;
  sightlines.visible = false;
  rootGroup.add(sightlines);

  // 5. Ultra-cheap atmospheric distant star-islands (1 InstancedMesh draw call)
  const rng = createRng(9413);
  const starIslandGeo = trackGeo(new THREE.IcosahedronGeometry(0.68, 0));
  const starIslandMat = trackMat(
    new THREE.MeshBasicMaterial({
      color: '#ffffff',
      transparent: true,
      opacity: 0,
      depthWrite: false,
      fog: false,
    }),
  );
  const activeStarIslandsCount = isSoftwareGl ? 68 : STAR_ISLAND_COUNT;
  const starIslandsMesh = new THREE.InstancedMesh(
    starIslandGeo,
    starIslandMat,
    activeStarIslandsCount,
  );
  starIslandsMesh.frustumCulled = false;
  starIslandsMesh.visible = false;
  const pastelNebulaHexes = [
    '#f4d6e8',
    '#cfe4fb',
    '#d9f2e1',
    '#fbe8c6',
    '#e0d4fb',
    '#f7dcd0',
  ];
  for (let i = 0; i < activeStarIslandsCount; i++) {
    const a = rng() * Math.PI * 2;
    const rad = 68 + rng() * 98;
    const elev = (rng() - 0.5) * 62;
    const scale = 0.55 + rng() * 1.45;
    _tmpVecA.set(Math.cos(a) * rad, elev, Math.sin(a) * rad);
    _tmpEuler.set(rng() * Math.PI, rng() * Math.PI, rng() * Math.PI);
    _tmpQuat.setFromEuler(_tmpEuler);
    _tmpVecB.set(scale * 1.25, scale * 0.72, scale);
    _tmpMat4.compose(_tmpVecA, _tmpQuat, _tmpVecB);
    starIslandsMesh.setMatrixAt(i, _tmpMat4);
    _tmpColor.set(pastelNebulaHexes[i % pastelNebulaHexes.length]);
    starIslandsMesh.setColorAt(i, _tmpColor);
  }
  starIslandsMesh.instanceMatrix.needsUpdate = true;
  if (starIslandsMesh.instanceColor) starIslandsMesh.instanceColor.needsUpdate = true;
  rootGroup.add(starIslandsMesh);

  // 6. Atmospheric pastel stardust motes (1 InstancedMesh draw call)
  const dustGeo = trackGeo(new THREE.OctahedronGeometry(0.24, 0));
  const dustMat = trackMat(
    new THREE.MeshBasicMaterial({
      color: '#ffffff',
      transparent: true,
      opacity: 0,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      fog: false,
    }),
  );
  const activeDustCount = isSoftwareGl ? 64 : STARDUST_COUNT;
  const stardustMesh = new THREE.InstancedMesh(dustGeo, dustMat, activeDustCount);
  stardustMesh.frustumCulled = false;
  stardustMesh.visible = false;
  for (let i = 0; i < activeDustCount; i++) {
    const a = rng() * Math.PI * 2;
    const rad = 36 + rng() * 112;
    const elev = (rng() - 0.5) * 44;
    const s = 0.45 + rng() * 1.1;
    _tmpVecA.set(Math.cos(a) * rad, elev, Math.sin(a) * rad);
    _tmpQuat.identity();
    _tmpVecB.set(s, s, s);
    _tmpMat4.compose(_tmpVecA, _tmpQuat, _tmpVecB);
    stardustMesh.setMatrixAt(i, _tmpMat4);
    _tmpColor.set(pastelNebulaHexes[(i + 2) % pastelNebulaHexes.length]);
    stardustMesh.setColorAt(i, _tmpColor);
  }
  stardustMesh.instanceMatrix.needsUpdate = true;
  if (stardustMesh.instanceColor) stardustMesh.instanceColor.needsUpdate = true;
  rootGroup.add(stardustMesh);

  scene.add(rootGroup);

  let hoveredIslandId: string | null = null;
  let lastCosmicFade = 0;
  let activeOrbCount = 0;
  const interactiveTargets: THREE.Object3D[] = [];
  const labelProjections: CosmicOrbProjection[] = Array.from(
    { length: MAX_COSMIC_SIBLING_ORBS },
    () => ({
      islandId: '',
      islandName: '',
      subtitle: '',
      accentHex: '#86d4a4',
      x: 0,
      y: 0,
      visible: false,
      hovered: false,
    }),
  );

  const update = ({
    islands,
    activeIslandId,
    archipelagoFade,
    cosmicFade,
    observatoryActive,
    starryNightFactor,
    elapsed,
    delta,
    nightAmount,
    reducedMotion,
  }: CosmicUpdateParams) => {
    lastCosmicFade = cosmicFade;
    const amp = reducedMotion ? 0 : 1;
    const dt = Math.min(0.08, Math.max(0.001, delta));

    // Observatory & sub-island orbital guides become softly luminous at Archipelago/Cosmic range
    const obsRingAlpha =
      observatoryActive
        ? THREE.MathUtils.clamp(
            archipelagoFade * 0.28 + cosmicFade * 0.24 + starryNightFactor * 0.14,
            0,
            0.52,
          )
        : 0;
    obsTrackRing.visible = obsRingAlpha > 0.015;
    obsTrackMat.opacity = obsRingAlpha;

    const subRingAlpha = THREE.MathUtils.clamp(archipelagoFade * 0.16 + cosmicFade * 0.12, 0, 0.28);
    subTrackRing.visible = subRingAlpha > 0.015;
    subTrackMat.opacity = subRingAlpha;

    // Active sanctuary cradle halo in Cosmic view
    const cradleAlpha = cosmicFade * (0.24 + 0.06 * Math.sin(elapsed * 1.4 * amp));
    cradleRing.visible = cosmicFade > 0.05;
    cradleMat.opacity = cradleAlpha;
    activeTapTarget.visible = cosmicFade > 0.14;

    // Distant atmospheric cosmos
    const cosmosEnvAlpha = cosmicFade;
    starIslandsMesh.visible = cosmosEnvAlpha > 0.02;
    starIslandMat.opacity = cosmosEnvAlpha * (0.58 + nightAmount * 0.16);
    stardustMesh.visible = cosmosEnvAlpha > 0.02;
    dustMat.opacity = cosmosEnvAlpha * (0.42 + nightAmount * 0.22);
    if (!reducedMotion && cosmosEnvAlpha > 0.02) {
      starIslandsMesh.rotation.y = elapsed * 0.0045;
      stardustMesh.rotation.y = -elapsed * 0.007;
    }

    // Sibling saved real islands (excluding currently loaded hero island at origin)
    interactiveTargets.length = 0;
    if (cosmicFade > 0.14) {
      interactiveTargets.push(activeTapTarget);
    }

    let slotIdx = 0;
    let sightVertIdx = 0;
    for (let i = 0; i < islands.length && slotIdx < MAX_COSMIC_SIBLING_ORBS; i++) {
      const isle = islands[i];
      if (isle.islandId === activeIslandId) continue;

      const slot = orbPool[slotIdx];
      slotIdx += 1;

      slot.assignedIslandId = isle.islandId;
      slot.assignedName = isle.islandName;
      const biomeDef = BIOME_DEFS[isle.effectiveBiomeId];
      const relicDef = getStartingRelicDef(isle.startingRelic);
      slot.assignedSubtitle = `${isle.biomeId ? biomeDef.name : relicDef.shortName} · L${isle.unlockedLayer}/10`;
      const palette = BIOME_ORB_COLORS[isle.effectiveBiomeId];
      slot.assignedAccent = palette.accent;
      slot.tapTarget.userData.cosmicIslandId = isle.islandId;

      const showOrb = cosmicFade > 0.02;
      slot.group.visible = showOrb;
      slot.orbitRing.visible = cosmicFade > 0.04;
      slot.orbitRingMat.color.set(palette.atmo);
      slot.orbitRingMat.opacity = cosmicFade * 0.19;

      if (showOrb) {
        const isHovered = hoveredIslandId === isle.islandId;
        slot.hoverAmount = reducedMotion
          ? isHovered
            ? 1
            : 0
          : THREE.MathUtils.lerp(slot.hoverAmount, isHovered ? 1 : 0, 1 - Math.exp(-9 * dt));

        const seedPhase = ((isle.seed % 360) / 360) * Math.PI * 2;
        const angle = slot.baseAngle + seedPhase * 0.45 + elapsed * slot.orbitSpeed * amp;
        const ox = Math.cos(angle) * slot.orbitRadius;
        const oz = Math.sin(angle) * slot.orbitRadius;
        const oy = slot.orbitHeight + Math.sin(elapsed * 0.7 * amp + slotIdx) * 0.28 * amp;

        slot.group.position.set(ox, oy, oz);
        const popScale = (0.76 + cosmicFade * 0.24) * (1 + slot.hoverAmount * 0.18);
        slot.group.scale.setScalar(popScale);

        slot.coreMat.color.set(palette.core);
        slot.coreMat.emissive.set(palette.core);
        slot.coreMat.emissiveIntensity = 0.28 + slot.hoverAmount * 0.42 + nightAmount * 0.22;
        slot.coreMat.opacity = cosmicFade;

        slot.atmoMat.color.set(palette.atmo);
        slot.atmoMat.opacity = cosmicFade * (0.24 + slot.hoverAmount * 0.2);

        const layerFrac = isle.unlockedLayer / 10;
        slot.ringMat.color.set(palette.accent);
        slot.ringMat.opacity = cosmicFade * (0.34 + layerFrac * 0.46 + slot.hoverAmount * 0.18);
        slot.progressRing.scale.setScalar(0.86 + layerFrac * 0.22);
        slot.progressRing.rotation.z = elapsed * 0.2 * amp;

        const moonHex = RELIC_MOON_COLORS[isle.startingRelic];
        slot.moonMat.color.set(moonHex);
        slot.moonMat.emissive.set(moonHex);
        slot.moonMat.opacity = cosmicFade;
        const moonAng = elapsed * 0.78 * amp + slotIdx * 1.4;
        slot.relicMoonlet.position.set(
          Math.cos(moonAng) * 2.15,
          Math.sin(moonAng * 1.3) * 0.36,
          Math.sin(moonAng) * 2.15,
        );
        slot.relicMoonlet.rotation.y = elapsed * 0.9 * amp;

        slot.glowMat.color.set(palette.atmo);
        slot.glowMat.opacity =
          cosmicFade * (0.38 + slot.hoverAmount * 0.32 + nightAmount * 0.14);
        slot.glowSprite.scale.setScalar(6.2 + slot.hoverAmount * 1.9);

        if (cosmicFade > 0.14) {
          interactiveTargets.push(slot.tapTarget);
        }

        if (observatoryActive && cosmicFade > 0.08) {
          linePositions[sightVertIdx++] = 0;
          linePositions[sightVertIdx++] = 0.25;
          linePositions[sightVertIdx++] = 0;
          linePositions[sightVertIdx++] = ox;
          linePositions[sightVertIdx++] = oy;
          linePositions[sightVertIdx++] = oz;
        }
      }
    }

    activeOrbCount = slotIdx;

    for (let j = slotIdx; j < MAX_COSMIC_SIBLING_ORBS; j++) {
      const slot = orbPool[j];
      slot.assignedIslandId = null;
      slot.group.visible = false;
      slot.orbitRing.visible = false;
    }

    // Update Observatory constellation sightlines
    if (observatoryActive && sightVertIdx > 0 && cosmicFade > 0.08) {
      sightlines.visible = true;
      sightlineMat.opacity = THREE.MathUtils.clamp(
        cosmicFade * (0.24 + starryNightFactor * 0.22),
        0,
        0.52,
      );
      lineAttr.needsUpdate = true;
      lineGeo.setDrawRange(0, sightVertIdx / 3);
    } else {
      sightlines.visible = false;
    }
  };

  const getOrbWorldPosition: CosmicSystemController['getOrbWorldPosition'] = (islandId, out) => {
    for (let i = 0; i < activeOrbCount; i++) {
      const slot = orbPool[i];
      if (slot.assignedIslandId === islandId && slot.group.visible) {
        out.copy(slot.group.position);
        return true;
      }
    }
    return false;
  };

  const projectOrbLabels: CosmicSystemController['projectOrbLabels'] = (camera, width, height) => {
    const show = lastCosmicFade > 0.28;
    for (let i = 0; i < MAX_COSMIC_SIBLING_ORBS; i++) {
      const out = labelProjections[i];
      if (!show || i >= activeOrbCount) {
        out.visible = false;
        out.islandId = '';
        continue;
      }
      const slot = orbPool[i];
      if (!slot.assignedIslandId || !slot.group.visible) {
        out.visible = false;
        out.islandId = '';
        continue;
      }
      _tmpVecA.copy(slot.group.position);
      _tmpVecA.y += 2.45;
      _tmpVecA.project(camera);
      const inFrustum =
        _tmpVecA.z > -1 &&
        _tmpVecA.z < 1 &&
        _tmpVecA.x > -1.08 &&
        _tmpVecA.x < 1.08 &&
        _tmpVecA.y > -1.08 &&
        _tmpVecA.y < 1.08;
      out.islandId = slot.assignedIslandId;
      out.islandName = slot.assignedName;
      out.subtitle = slot.assignedSubtitle;
      out.accentHex = slot.assignedAccent;
      out.x = (_tmpVecA.x * 0.5 + 0.5) * width;
      out.y = (-_tmpVecA.y * 0.5 + 0.5) * height;
      out.visible = inFrustum;
      out.hovered = hoveredIslandId === slot.assignedIslandId;
    }
    return labelProjections;
  };

  const dispose = () => {
    geometries.forEach((g) => g.dispose());
    materials.forEach((m) => m.dispose());
    scene.remove(rootGroup);
  };

  return {
    rootGroup,
    getInteractiveTargets: () => interactiveTargets,
    getOrbWorldPosition,
    setHoveredIsland: (islandId: string | null) => {
      hoveredIslandId = islandId;
    },
    projectOrbLabels,
    update,
    dispose,
  };
}
