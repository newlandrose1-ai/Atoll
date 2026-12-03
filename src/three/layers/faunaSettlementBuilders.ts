import * as THREE from 'three';
import { EXCAVATION_TREASURE_CATALOG } from '../../game/layerCatalog';
import { BiomeId, VillageBuildId } from '../../types/world';
import { AtollMaterialLibrary } from '../materials';
import {
  createRng,
  distanceToPond,
  getFootprintGroundBounds,
  groundHeightAt,
  mergeGroupByMaterial,
  POND_CENTER_X,
  POND_CENTER_Z,
  POND_RADIUS,
} from '../mathUtils';

export interface TreeSwayActor {
  moduleKey: string;
  group: THREE.Group;
  crown: THREE.Group;
  baseCrownY: number;
  phase: number;
}

export interface BirdActor {
  moduleKey: string;
  group: THREE.Group;
  wingL: THREE.Mesh;
  wingR: THREE.Mesh;
  neckGroup?: THREE.Group;
  orbitRadius: number;
  baseY: number;
  speed: number;
  phase: number;
  isPerched: boolean;
  isWading?: boolean;
}

export interface LargeCreatureAnim {
  moduleKey: string;
  kind: 'deer' | 'fox' | 'turtle' | 'ibex';
  group: THREE.Group;
  headGroup?: THREE.Group;
  centerX: number;
  centerZ: number;
  radius: number;
  phase: number;
}

export interface VillagerActor {
  group: THREE.Group;
  armL: THREE.Mesh;
  armR: THREE.Mesh;
  legL: THREE.Mesh;
  legR: THREE.Mesh;
  mode: 'walk' | 'festival' | 'work';
  centerX: number;
  centerZ: number;
  radiusX: number;
  radiusZ: number;
  speed: number;
  phase: number;
  baseRotY: number;
}

export interface FlameAnim {
  outer: THREE.Mesh;
  inner: THREE.Mesh;
  glowSprite?: THREE.Sprite;
  glowMat?: THREE.SpriteMaterial;
  lightPos: THREE.Vector3;
  lightColor: number;
  lightDistance: number;
  isBeacon: boolean;
  smokePuffs: Array<{ mesh: THREE.Mesh; phase: number; offsetX: number; offsetZ: number }>;
  moduleKey: string;
  podId?: VillageBuildId;
}

export interface ObservatoryIsletAnim {
  group: THREE.Group;
  beaconSprite: THREE.Sprite;
  beaconMat: THREE.SpriteMaterial;
  tapTarget: THREE.Mesh;
  label: string;
  baseAngle: number;
  orbitRadius: number;
  baseY: number;
  bobSpeed: number;
  orbitSpeed: number;
  phase: number;
}

export interface TempleAuraAnim {
  haloRing: THREE.Mesh;
  auraDome: THREE.Mesh;
  haloMat: THREE.MeshBasicMaterial;
  auraMat: THREE.MeshBasicMaterial;
  glowSprite: THREE.Sprite;
  glowMat: THREE.SpriteMaterial;
  motes: THREE.InstancedMesh;
  moteSpecs: Array<{ radius: number; speed: number; phase: number; baseY: number }>;
  altarOrb: THREE.Mesh;
}

export interface ObservatoryMotesAnim {
  motes: THREE.InstancedMesh;
  moteMat: THREE.MeshBasicMaterial;
  moteSpecs: Array<{
    angle: number;
    radius: number;
    baseY: number;
    speed: number;
    bobSpeed: number;
    phase: number;
    scale: number;
  }>;
}

export interface WindmillBiomeRefs {
  soilMat: THREE.MeshStandardMaterial;
  cropPrimaryMat: THREE.MeshStandardMaterial;
  cropSecondaryMat: THREE.MeshStandardMaterial;
  creekBedMat: THREE.MeshStandardMaterial;
  creekWaterMat: THREE.MeshPhysicalMaterial;
  waterwheelPivot: THREE.Group | null;
  wheelRipple: THREE.Mesh | null;
  inletRipple: THREE.Mesh | null;
  rippleMat: THREE.MeshBasicMaterial | null;
}

export interface BellTowerAnim {
  bells: Array<{ pivot: THREE.Group; phase: number }>;
  glowSprite: THREE.Sprite;
  glowMat: THREE.SpriteMaterial;
}

export interface TideGateAnim {
  waterMesh: THREE.Mesh;
  waterMinY: number;
  waterMaxY: number;
  rippleMesh: THREE.Mesh;
  rippleMat: THREE.MeshBasicMaterial;
  motes: THREE.InstancedMesh;
  moteMat: THREE.MeshBasicMaterial;
  moteSpecs: Array<{ radius: number; angle: number; speed: number; baseY: number }>;
}

export interface ExcavationAnim {
  moundMat: THREE.MeshStandardMaterial;
  inlayMat: THREE.MeshStandardMaterial;
  motes: THREE.InstancedMesh;
  moteMat: THREE.MeshBasicMaterial;
  moteSpecs: Array<{ angle: number; radius: number; baseY: number; speed: number; phase: number }>;
  treasures: Array<{
    id: string;
    group: THREE.Group;
    objectPivot: THREE.Group;
    concealedY: number;
    revealedY: number;
    sparkleSprite: THREE.Sprite;
    sparkleMat: THREE.SpriteMaterial;
    sparklePhase: number;
  }>;
}

export interface CarillonAnim {
  bells: Array<{ pivot: THREE.Group; phase: number; swayWeight: number }>;
  glowSprite: THREE.Sprite;
  glowMat: THREE.SpriteMaterial;
}

export interface MoonPoolAnim {
  waterMesh: THREE.Mesh;
  waterMinY: number;
  waterMaxY: number;
  rippleMesh: THREE.Mesh;
  rippleMat: THREE.MeshBasicMaterial;
  runeGlowMat: THREE.MeshStandardMaterial;
  bankTrimMat: THREE.MeshStandardMaterial;
  glowSprite: THREE.Sprite;
  glowMat: THREE.SpriteMaterial;
  motes: THREE.InstancedMesh;
  moteMat: THREE.MeshBasicMaterial;
  moteSpecs: Array<{ radius: number; angle: number; speed: number; baseY: number }>;
}

export type WorldTouchKind =
  | 'tent'
  | 'person'
  | 'chimney'
  | 'campfire'
  | 'anvil'
  | 'building'
  | 'windmill'
  | 'bell'
  | 'water'
  | 'monolith'
  | 'temple'
  | 'observatory';

export interface WorldTouchMeta {
  id: string;
  kind: WorldTouchKind;
  label: string;
  worldX: number;
  worldY: number;
  worldZ: number;
  moduleKey: string;
  podId?: VillageBuildId;
  villagerIndex?: number;
  tentIndex?: number;
  buildingIndex?: number;
  bellKind?: 'pod' | 'carillon';
}

export interface WorldTouchTargetEntry {
  mesh: THREE.Mesh;
  meta: WorldTouchMeta;
}

export interface TentFlutterActor {
  pivot: THREE.Group;
  baseRotX: number;
  baseRotZ: number;
}

export interface BuildingTapActor {
  pivot: THREE.Group;
  baseScaleY: number;
}

export interface PlazaBeeActor {
  group: THREE.Group;
  centerX: number;
  baseY: number;
  centerZ: number;
  radius: number;
  speed: number;
  phase: number;
}

export interface FaunaSettlementResult {
  modules: Record<string, THREE.Group>;
  primalCampGroup: THREE.Group;
  villageCommonsGroup: THREE.Group;
  roofFinchesGroup: THREE.Group;
  plazaBees: PlazaBeeActor[];
  villageBuildPods: Record<VillageBuildId, THREE.Group>;
  biomeVillageDecor: Record<BiomeId, THREE.Group>;
  trees: TreeSwayActor[];
  birds: BirdActor[];
  largeCreatures: LargeCreatureAnim[];
  villagers: Array<{ moduleKey: string; podId?: VillageBuildId; actor: VillagerActor }>;
  flames: FlameAnim[];
  windmillRotors: THREE.Group[];
  armillaryRings: THREE.Group[];
  floatingBoats: Array<{
    mesh: THREE.Group;
    baseY: number;
    orbit: boolean;
    phase: number;
    podId?: VillageBuildId;
  }>;
  lanternLightTargets: Array<{ moduleKey: string; position: THREE.Vector3; color?: number }>;
  observatoryTapTarget: THREE.Mesh | null;
  observatoryGlowSprite: THREE.Sprite | null;
  observatoryGlowMat: THREE.SpriteMaterial | null;
  observatoryIslets: ObservatoryIsletAnim[];
  observatorySatelliteTargets: THREE.Mesh[];
  observatoryMotes: ObservatoryMotesAnim | null;
  windmillBiomeRefs: WindmillBiomeRefs | null;
  templeAura: TempleAuraAnim | null;
  bellTowerAnim: BellTowerAnim | null;
  tideGateAnim: TideGateAnim | null;
  excavationAnim: ExcavationAnim | null;
  carillonAnim: CarillonAnim | null;
  moonPoolAnim: MoonPoolAnim | null;
  tentActors: TentFlutterActor[];
  buildingActors: BuildingTapActor[];
  worldTouchTargets: WorldTouchTargetEntry[];
  localMaterials: THREE.Material[];
}

export function buildFaunaSettlementModules(
  mats: AtollMaterialLibrary,
  trackGeo: <T extends THREE.BufferGeometry>(g: T) => T,
): FaunaSettlementResult {
  const modules: Record<string, THREE.Group> = {};
  const trees: TreeSwayActor[] = [];
  const birds: BirdActor[] = [];
  const largeCreatures: LargeCreatureAnim[] = [];
  const villagers: Array<{ moduleKey: string; podId?: VillageBuildId; actor: VillagerActor }> = [];
  const flames: FlameAnim[] = [];
  const windmillRotors: THREE.Group[] = [];
  const armillaryRings: THREE.Group[] = [];
  const floatingBoats: FaunaSettlementResult['floatingBoats'] = [];
  const lanternLightTargets: FaunaSettlementResult['lanternLightTargets'] = [];
  const observatoryIslets: ObservatoryIsletAnim[] = [];
  const observatorySatelliteTargets: THREE.Mesh[] = [];
  const tentActors: TentFlutterActor[] = [];
  const buildingActors: BuildingTapActor[] = [];
  const worldTouchTargets: WorldTouchTargetEntry[] = [];
  const localMaterials: THREE.Material[] = [];
  const tapTargetMat = new THREE.MeshBasicMaterial({
    transparent: true,
    opacity: 0,
    depthWrite: false,
    colorWrite: false,
  });
  localMaterials.push(tapTargetMat);
  const villagerHitGeo = trackGeo(new THREE.CylinderGeometry(0.24, 0.24, 0.72, 6));
  const registerWorldTouch = (mesh: THREE.Mesh, meta: WorldTouchMeta) => {
    mesh.userData = { ...mesh.userData, worldTouch: meta };
    worldTouchTargets.push({ mesh, meta });
  };
  let observatoryTapTarget: THREE.Mesh | null = null;
  let observatoryGlowSprite: THREE.Sprite | null = null;
  let observatoryGlowMat: THREE.SpriteMaterial | null = null;
  let observatoryMotes: ObservatoryMotesAnim | null = null;
  let windmillBiomeRefs: WindmillBiomeRefs | null = null;
  let templeAura: TempleAuraAnim | null = null;
  let bellTowerAnim: BellTowerAnim | null = null;
  let tideGateAnim: TideGateAnim | null = null;
  let excavationAnim: ExcavationAnim | null = null;
  let carillonAnim: CarillonAnim | null = null;
  let moonPoolAnim: MoonPoolAnim | null = null;
  const rng = createRng(8291);

  const createVillager = (tunicMat: THREE.MeshStandardMaterial) => {
    const v = new THREE.Group();
    const bodyGeo = trackGeo(new THREE.CylinderGeometry(0.065, 0.088, 0.22, 7));
    bodyGeo.translate(0, 0.19, 0);
    const body = new THREE.Mesh(bodyGeo, tunicMat);
    body.castShadow = true;
    v.add(body);

    const head = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.068, 7, 6)), mats.villagerSkin);
    head.position.y = 0.36;
    head.castShadow = true;
    v.add(head);

    const hair = new THREE.Mesh(
      trackGeo(new THREE.SphereGeometry(0.072, 7, 5, 0, Math.PI * 2, 0, Math.PI * 0.58)),
      mats.villagerHair,
    );
    hair.position.y = 0.37;
    v.add(hair);

    const armGeo = trackGeo(new THREE.CylinderGeometry(0.018, 0.016, 0.13, 5));
    armGeo.translate(0, -0.065, 0);
    const armL = new THREE.Mesh(armGeo, tunicMat);
    armL.position.set(-0.088, 0.28, 0);
    v.add(armL);

    const armR = new THREE.Mesh(armGeo, tunicMat);
    armR.position.set(0.088, 0.28, 0);
    v.add(armR);

    const legGeo = trackGeo(new THREE.CylinderGeometry(0.022, 0.018, 0.1, 5));
    legGeo.translate(0, -0.05, 0);
    const legL = new THREE.Mesh(legGeo, mats.deerDark);
    legL.position.set(-0.032, 0.1, 0);
    v.add(legL);

    const legR = new THREE.Mesh(legGeo, mats.deerDark);
    legR.position.set(0.032, 0.1, 0);
    v.add(legR);

    const hitMesh = new THREE.Mesh(villagerHitGeo, tapTargetMat);
    hitMesh.position.y = 0.28;
    v.add(hitMesh);

    return { group: v, armL, armR, legL, legR, hitMesh };
  };

  const pushInteractiveVillager = (
    rig: {
      group: THREE.Group;
      armL: THREE.Mesh;
      armR: THREE.Mesh;
      legL: THREE.Mesh;
      legR: THREE.Mesh;
      hitMesh: THREE.Mesh;
    },
    actor: VillagerActor,
    moduleKey: string,
    label: string,
    podId?: VillageBuildId,
  ) => {
    const villagerIndex = villagers.length;
    villagers.push({ moduleKey, podId, actor });
    registerWorldTouch(rig.hitMesh, {
      id: `person-${villagerIndex}`,
      kind: 'person',
      label,
      worldX: actor.centerX,
      worldY: groundHeightAt(actor.centerX, actor.centerZ) + 0.3,
      worldZ: actor.centerZ,
      moduleKey,
      podId,
      villagerIndex,
    });
  };

  const addHearth = (
    parent: THREE.Group,
    moduleKey: string,
    x: number,
    z: number,
    withSmoke: boolean,
    podId?: VillageBuildId,
    scale = 1.0,
  ) => {
    const bounds = getFootprintGroundBounds(x, z, 0.3 * scale, 0.3 * scale);
    const fireBaseY = bounds.maxY + 0.012;
    const padDepth = bounds.maxY - bounds.minY + 0.07;
    const campGroup = new THREE.Group();
    campGroup.position.set(x, fireBaseY, z);
    campGroup.scale.setScalar(scale);

    const staticHearth = new THREE.Group();
    const hearthPad = new THREE.Mesh(
      new THREE.CylinderGeometry(0.32, 0.36, padDepth, 8),
      mats.rockSecondary,
    );
    hearthPad.position.y = -padDepth * 0.5 + 0.008;
    hearthPad.receiveShadow = true;
    staticHearth.add(hearthPad);

    const ringStoneGeo = new THREE.SphereGeometry(0.085, 6, 5);
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      const sx = Math.cos(a) * 0.26;
      const sz = Math.sin(a) * 0.26;
      const st = new THREE.Mesh(ringStoneGeo, mats.rockSecondary);
      st.position.set(sx, 0.025, sz);
      st.scale.set(1.1, 0.65, 0.9);
      st.castShadow = true;
      staticHearth.add(st);
    }

    const logGeo = new THREE.CylinderGeometry(0.034, 0.038, 0.34, 6);
    for (let i = 0; i < 3; i++) {
      const log = new THREE.Mesh(logGeo, mats.wood);
      log.rotation.z = Math.PI / 2 - 0.18;
      log.rotation.y = (i / 3) * Math.PI;
      log.position.y = 0.04;
      log.castShadow = true;
      staticHearth.add(log);
    }

    const ember = new THREE.Mesh(new THREE.SphereGeometry(0.11, 7, 5), mats.ember);
    ember.scale.set(1.2, 0.45, 1.2);
    ember.position.y = 0.035;
    staticHearth.add(ember);
    campGroup.add(mergeGroupByMaterial(staticHearth, trackGeo));

    const fOuterGeo = trackGeo(new THREE.ConeGeometry(0.11, 0.32, 6));
    fOuterGeo.translate(0, 0.16, 0);
    const outer = new THREE.Mesh(fOuterGeo, mats.flameOuter);
    outer.position.y = 0.055;
    campGroup.add(outer);

    const fInnerGeo = trackGeo(new THREE.ConeGeometry(0.065, 0.2, 6));
    fInnerGeo.translate(0, 0.1, 0);
    const inner = new THREE.Mesh(fInnerGeo, mats.flameInner);
    inner.position.y = 0.065;
    campGroup.add(inner);

    const smokePuffs: FlameAnim['smokePuffs'] = [];
    if (withSmoke) {
      const smokeGeo = trackGeo(new THREE.SphereGeometry(0.09, 6, 5));
      for (let i = 0; i < 6; i++) {
        const sm = new THREE.Mesh(smokeGeo, mats.smoke);
        campGroup.add(sm);
        smokePuffs.push({
          mesh: sm,
          phase: i / 6,
          offsetX: (rng() - 0.5) * 0.08,
          offsetZ: (rng() - 0.5) * 0.08,
        });
      }
    }

    const glowMat = new THREE.SpriteMaterial({
      map: mats.glowHaloTexture,
      color: 0xffa654,
      transparent: true,
      opacity: 0.32,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    localMaterials.push(glowMat);
    const glowSprite = new THREE.Sprite(glowMat);
    glowSprite.position.set(0, 0.24, 0);
    glowSprite.scale.setScalar(1.05);
    campGroup.add(glowSprite);

    parent.add(campGroup);
    const hearthHit = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(0.46, 0.46, 0.56, 8)),
      tapTargetMat,
    );
    hearthHit.position.set(0, 0.25, 0);
    campGroup.add(hearthHit);
    registerWorldTouch(hearthHit, {
      id: `hearth-${x.toFixed(1)}-${z.toFixed(1)}`,
      kind: 'campfire',
      label: 'Campfire Hearth',
      worldX: x,
      worldY: fireBaseY + 0.24,
      worldZ: z,
      moduleKey,
      podId,
    });

    flames.push({
      outer,
      inner,
      glowSprite,
      glowMat,
      lightPos: new THREE.Vector3(x, fireBaseY + 0.45, z),
      lightColor: 0xff9f4d,
      lightDistance: 5.5,
      isBeacon: false,
      smokePuffs,
      moduleKey,
      podId,
    });
  };

  // ============================================================================
  // SLOT 7: BIRD & TREE-LIFE (5 distinct modules, merged trunks & crowns)
  // ============================================================================
  const birdBodyGeo = trackGeo(new THREE.SphereGeometry(0.068, 7, 5));
  const birdWingGeo = trackGeo(new THREE.BoxGeometry(0.14, 0.012, 0.06));
  birdWingGeo.translate(0.07, 0, 0);
  const beakGeo = trackGeo(new THREE.ConeGeometry(0.018, 0.05, 5));
  beakGeo.rotateX(Math.PI / 2);

  const addBirdsTo = (
    moduleKey: string,
    parent: THREE.Group,
    birdMats: THREE.MeshStandardMaterial[],
    count: number,
    perchCoords?: Array<{ x: number; z: number; yOffset: number; ry?: number }>,
  ) => {
    const perches = perchCoords ?? [];
    const flyingCount = Math.max(1, count - perches.length);
    for (let i = 0; i < count; i++) {
      const bGroup = new THREE.Group();
      const bMat = birdMats[i % birdMats.length];
      const body = new THREE.Mesh(birdBodyGeo, bMat);
      body.scale.set(0.85, 0.85, 1.35);
      bGroup.add(body);
      const beak = new THREE.Mesh(beakGeo, mats.flowerCenter);
      beak.position.set(0, 0.01, 0.1);
      bGroup.add(beak);
      const wingL = new THREE.Mesh(birdWingGeo, bMat);
      wingL.position.set(0.03, 0.01, 0);
      bGroup.add(wingL);
      const wingR = new THREE.Mesh(birdWingGeo, bMat);
      wingR.scale.x = -1;
      wingR.position.set(-0.03, 0.01, 0);
      bGroup.add(wingR);

      const perchIdx = i - flyingCount;
      const isPerched = perchIdx >= 0 && perchIdx < perches.length;
      if (isPerched) {
        const pc = perches[perchIdx];
        bGroup.position.set(
          pc.x,
          groundHeightAt(pc.x, pc.z) + pc.yOffset,
          pc.z,
        );
        bGroup.rotation.y = pc.ry ?? 0.8 + perchIdx * 1.4;
      }
      parent.add(bGroup);
      birds.push({
        moduleKey,
        group: bGroup,
        wingL,
        wingR,
        orbitRadius: 3.25 + (i % 6) * 0.64,
        baseY: 2.6 + (i % 5) * 0.38,
        speed: 0.58 + (i % 4) * 0.11,
        phase: i * 1.35,
        isPerched,
      });
    }
  };

  // 7A. tree_grove_songbirds
  {
    const g = new THREE.Group();
    const trunkRaw = new THREE.Group();
    const localRootGeo = new THREE.CylinderGeometry(0.11, 0.24, 0.24, 7);
    localRootGeo.translate(0, 0.06, 0);
    const localTrunkGeo = new THREE.CylinderGeometry(0.08, 0.15, 0.84, 7);
    localTrunkGeo.translate(0, 0.36, 0);
    const localConeGeo = new THREE.ConeGeometry(0.46, 0.78, 7);
    const localPuffGeo = new THREE.SphereGeometry(0.42, 7, 6);

    const specs = [
      { x: 0.75, z: -3.95, type: 'pine', scale: 1.08 },
      { x: -2.15, z: -4.45, type: 'round', scale: 1.04 },
      { x: 3.45, z: -3.45, type: 'blossom', scale: 0.98 },
      { x: 5.15, z: -1.75, type: 'pine', scale: 1.14 },
      { x: 5.35, z: 2.15, type: 'round', scale: 1.05 },
      { x: 2.25, z: 4.35, type: 'pine', scale: 1.12 },
      { x: -1.65, z: 4.75, type: 'blossom', scale: 1.02 },
      { x: -4.85, z: 2.95, type: 'round', scale: 1.08 },
      { x: -5.55, z: 0.45, type: 'pine', scale: 1.16 },
      { x: 1.85, z: -4.75, type: 'blossom', scale: 1.04 },
    ];
    specs.forEach((ts, idx) => {
      const bounds = getFootprintGroundBounds(ts.x, ts.z, 0.2 * ts.scale, 0.2 * ts.scale);
      const baseY = bounds.minY - 0.04;
      const tHolder = new THREE.Group();
      tHolder.position.set(ts.x, baseY, ts.z);
      tHolder.scale.setScalar(ts.scale);
      const flare = new THREE.Mesh(localRootGeo, mats.trunk);
      flare.receiveShadow = true;
      tHolder.add(flare);
      const trunk = new THREE.Mesh(localTrunkGeo, mats.trunk);
      trunk.castShadow = true;
      tHolder.add(trunk);
      trunkRaw.add(tHolder);

      const crownPivot = new THREE.Group();
      crownPivot.position.set(ts.x, baseY + 0.72 * ts.scale, ts.z);
      crownPivot.scale.setScalar(ts.scale);

      const crownRaw = new THREE.Group();
      if (ts.type === 'pine') {
        [mats.leafSage, mats.leafMint, mats.leafSage].forEach((m, t) => {
          const cone = new THREE.Mesh(localConeGeo, m);
          cone.position.y = 0.06 + t * 0.36;
          cone.scale.setScalar(1.05 - t * 0.24);
          cone.castShadow = true;
          crownRaw.add(cone);
        });
      } else {
        const canopyMat = ts.type === 'blossom' ? mats.leafBlossom : mats.leafMint;
        const altMat = ts.type === 'blossom' ? mats.leafMint : mats.leafSage;
        [
          { x: 0, y: 0.23, z: 0, s: 1.05, m: canopyMat },
          { x: -0.24, y: 0.08, z: 0.16, s: 0.74, m: altMat },
          { x: 0.25, y: 0.12, z: -0.12, s: 0.78, m: canopyMat },
          { x: 0.04, y: 0.46, z: -0.05, s: 0.68, m: canopyMat },
        ].forEach((c) => {
          const puff = new THREE.Mesh(localPuffGeo, c.m);
          puff.position.set(c.x, c.y, c.z);
          puff.scale.set(c.s, c.s * 0.86, c.s);
          puff.castShadow = true;
          crownRaw.add(puff);
        });
      }
      const crown = mergeGroupByMaterial(crownRaw, trackGeo);
      crownPivot.add(crown);
      g.add(crownPivot);
      trees.push({ moduleKey: 'tree_grove_songbirds', group: crownPivot, crown, baseCrownY: 0, phase: idx * 1.3 });
    });
    g.add(mergeGroupByMaterial(trunkRaw, trackGeo));
    addBirdsTo('tree_grove_songbirds', g, mats.birdBodies, 9, [
      { x: 3.45, z: -3.45, yOffset: 1.35, ry: 0.6 },
      { x: -1.65, z: 4.75, yOffset: 1.38, ry: -1.2 },
      { x: 0.75, z: -3.95, yOffset: 1.72, ry: 2.1 },
    ]);
    modules['tree_grove_songbirds'] = g;
  }

  // 7B. tree_willow_herons
  {
    const g = new THREE.Group();
    const trunkRaw = new THREE.Group();
    const localRootGeo = new THREE.CylinderGeometry(0.11, 0.24, 0.24, 7);
    localRootGeo.translate(0, 0.06, 0);
    const localTrunkGeo = new THREE.CylinderGeometry(0.08, 0.15, 0.84, 7);
    localTrunkGeo.translate(0, 0.36, 0);
    const localConeGeo = new THREE.ConeGeometry(0.46, 0.78, 7);

    const pineSpecs = [
      { x: 0.75, z: -3.95, s: 1.14 },
      { x: -2.15, z: -4.45, s: 1.05 },
      { x: 3.45, z: -3.45, s: 1.18 },
      { x: 5.15, z: -1.75, s: 1.02 },
      { x: 5.35, z: 2.15, s: 1.08 },
      { x: 2.25, z: 4.35, s: 1.18 },
      { x: -1.65, z: 4.75, s: 1.06 },
      { x: -4.85, z: 2.95, s: 1.12 },
      { x: -5.55, z: 0.45, s: 1.08 },
      { x: 1.85, z: -4.75, s: 1.1 },
    ];
    pineSpecs.forEach((ts, idx) => {
      const bounds = getFootprintGroundBounds(ts.x, ts.z, 0.2 * ts.s, 0.2 * ts.s);
      const baseY = bounds.minY - 0.04;
      const tHolder = new THREE.Group();
      tHolder.position.set(ts.x, baseY, ts.z);
      tHolder.scale.setScalar(ts.s);
      tHolder.add(new THREE.Mesh(localRootGeo, mats.timberDark));
      const trunk = new THREE.Mesh(localTrunkGeo, mats.timberDark);
      trunk.castShadow = true;
      tHolder.add(trunk);
      trunkRaw.add(tHolder);

      const crownPivot = new THREE.Group();
      crownPivot.position.set(ts.x, baseY + 0.68 * ts.s, ts.z);
      crownPivot.scale.setScalar(ts.s);

      const crownRaw = new THREE.Group();
      for (let t = 0; t < 4; t++) {
        const cone = new THREE.Mesh(localConeGeo, t % 2 === 0 ? mats.leafCypress : mats.leafSage);
        cone.position.y = t * 0.32;
        cone.scale.setScalar(1.08 - t * 0.22);
        cone.castShadow = true;
        crownRaw.add(cone);
      }
      const crown = mergeGroupByMaterial(crownRaw, trackGeo);
      crownPivot.add(crown);
      g.add(crownPivot);
      trees.push({ moduleKey: 'tree_willow_herons', group: crownPivot, crown, baseCrownY: 0, phase: idx * 1.1 });
    });
    g.add(mergeGroupByMaterial(trunkRaw, trackGeo));

    const hLegGeo = trackGeo(new THREE.CylinderGeometry(0.012, 0.012, 0.26, 5));
    [
      { x: 0.72, z: 1.15, ry: 1.1 },
      { x: 2.35, z: 0.25, ry: -2.0 },
      { x: 1.55, z: 1.85, ry: 2.4 },
    ].forEach((hp, hIdx) => {
      const heron = new THREE.Group();
      heron.position.set(hp.x, groundHeightAt(hp.x, hp.z) - 0.005, hp.z);
      heron.rotation.y = hp.ry;
      const leg1 = new THREE.Mesh(hLegGeo, mats.deerDark);
      leg1.position.set(-0.025, 0.13, 0);
      heron.add(leg1);
      const leg2 = new THREE.Mesh(hLegGeo, mats.deerDark);
      leg2.position.set(0.025, 0.13, 0);
      heron.add(leg2);
      const hBody = new THREE.Mesh(birdBodyGeo, mats.gullWhite);
      hBody.position.y = 0.28;
      hBody.scale.set(1.1, 1.0, 1.7);
      heron.add(hBody);

      const neckGroup = new THREE.Group();
      neckGroup.position.set(0, 0.31, 0.08);
      const hNeck = new THREE.Mesh(hLegGeo, mats.gullWhite);
      hNeck.position.set(0, 0.08, 0.02);
      hNeck.rotation.x = 0.3;
      hNeck.scale.set(1.4, 0.75, 1.4);
      neckGroup.add(hNeck);
      const hBeak = new THREE.Mesh(beakGeo, mats.flowerCenter);
      hBeak.position.set(0, 0.16, 0.1);
      hBeak.scale.set(1.2, 1.2, 1.7);
      neckGroup.add(hBeak);
      heron.add(neckGroup);
      g.add(heron);

      birds.push({
        moduleKey: 'tree_willow_herons',
        group: heron,
        wingL: hBody,
        wingR: hBody,
        neckGroup,
        orbitRadius: 0,
        baseY: heron.position.y,
        speed: 0.9,
        phase: hIdx * 2.1,
        isPerched: true,
        isWading: true,
      });
    });
    addBirdsTo('tree_willow_herons', g, [mats.gullWhite, mats.birdBodies[0]], 8, [
      { x: 0.75, z: -3.95, yOffset: 1.85, ry: 0.4 },
      { x: 3.45, z: -3.45, yOffset: 1.9, ry: -1.6 },
    ]);
    modules['tree_willow_herons'] = g;
  }

  // 7C. tree_lantern_boughs: Moss cypress spires with hanging glow orbs + barn owls
  {
    const g = new THREE.Group();
    const trunkRaw = new THREE.Group();
    const cypressTrunk = new THREE.CylinderGeometry(0.055, 0.11, 0.48, 6);
    cypressTrunk.translate(0, 0.16, 0);
    const spireGeo = trackGeo(new THREE.ConeGeometry(0.24, 1.35, 7));
    spireGeo.translate(0, 0.675, 0);
    const glowOrbGeo = trackGeo(new THREE.SphereGeometry(0.045, 6, 5));

    [
      { x: 0.75, z: -3.95, s: 1.1 },
      { x: -2.15, z: -4.45, s: 1.0 },
      { x: 3.45, z: -3.45, s: 1.12 },
      { x: 5.15, z: -1.75, s: 1.04 },
      { x: 5.35, z: 2.15, s: 1.02 },
      { x: 2.25, z: 4.35, s: 1.16 },
      { x: -1.65, z: 4.75, s: 1.06 },
      { x: -4.85, z: 2.95, s: 1.08 },
      { x: -5.55, z: 0.45, s: 1.12 },
      { x: 1.85, z: -4.75, s: 1.04 },
    ].forEach((cs, idx) => {
      const bounds = getFootprintGroundBounds(cs.x, cs.z, 0.16 * cs.s, 0.16 * cs.s);
      const baseY = bounds.minY - 0.04;
      const tMesh = new THREE.Mesh(cypressTrunk, mats.timberDark);
      tMesh.position.set(cs.x, baseY, cs.z);
      tMesh.scale.setScalar(cs.s);
      tMesh.castShadow = true;
      trunkRaw.add(tMesh);

      const crownPivot = new THREE.Group();
      crownPivot.position.set(cs.x, baseY + 0.28 * cs.s, cs.z);
      crownPivot.scale.setScalar(cs.s);

      const crown = new THREE.Group();
      const spire = new THREE.Mesh(spireGeo, idx % 2 === 0 ? mats.leafCypress : mats.leafSage);
      spire.castShadow = true;
      crown.add(spire);

      const orb = new THREE.Mesh(glowOrbGeo, mats.sporeGlow);
      orb.position.set(0.2, 0.35, 0);
      crown.add(orb);

      crownPivot.add(crown);
      g.add(crownPivot);
      trees.push({ moduleKey: 'tree_lantern_boughs', group: crownPivot, crown, baseCrownY: 0, phase: idx * 1.2 });
    });
    g.add(mergeGroupByMaterial(trunkRaw, trackGeo));

    addBirdsTo('tree_lantern_boughs', g, [mats.owlCream, mats.deerBody], 8, [
      { x: -2.15, z: -4.45, yOffset: 1.62, ry: 0.9 },
      { x: 5.15, z: -1.75, yOffset: 1.65, ry: -0.8 },
    ]);
    modules['tree_lantern_boughs'] = g;
  }

  // 7D. tree_charred_pines: Thick-barked fire-resilient pines + circling ridge falcons
  {
    const g = new THREE.Group();
    const trunkRaw = new THREE.Group();
    const localRootGeo = new THREE.CylinderGeometry(0.11, 0.24, 0.24, 7);
    localRootGeo.translate(0, 0.06, 0);
    const localTrunkGeo = new THREE.CylinderGeometry(0.08, 0.15, 0.84, 7);
    localTrunkGeo.translate(0, 0.36, 0);
    const localConeGeo = new THREE.ConeGeometry(0.46, 0.78, 7);

    const specs = [
      { x: 0.75, z: -3.95, s: 1.1 },
      { x: -2.15, z: -4.45, s: 1.0 },
      { x: 3.45, z: -3.45, s: 1.15 },
      { x: 5.15, z: -1.75, s: 1.02 },
      { x: 5.35, z: 2.15, s: 1.06 },
      { x: 2.25, z: 4.35, s: 1.18 },
      { x: -1.65, z: 4.75, s: 1.04 },
      { x: -4.85, z: 2.95, s: 1.1 },
      { x: -5.55, z: 0.45, s: 1.12 },
      { x: 1.85, z: -4.75, s: 1.05 },
    ];
    specs.forEach((ts, idx) => {
      const bounds = getFootprintGroundBounds(ts.x, ts.z, 0.2 * ts.s, 0.2 * ts.s);
      const baseY = bounds.minY - 0.04;
      const tHolder = new THREE.Group();
      tHolder.position.set(ts.x, baseY, ts.z);
      tHolder.scale.setScalar(ts.s);
      tHolder.add(new THREE.Mesh(localRootGeo, mats.charredBark));
      const trunk = new THREE.Mesh(localTrunkGeo, mats.charredBark);
      trunk.castShadow = true;
      tHolder.add(trunk);
      trunkRaw.add(tHolder);

      const crownPivot = new THREE.Group();
      crownPivot.position.set(ts.x, baseY + 0.74 * ts.s, ts.z);
      crownPivot.scale.setScalar(ts.s);

      const crownRaw = new THREE.Group();
      for (let t = 0; t < 3; t++) {
        const cone = new THREE.Mesh(localConeGeo, t === 2 ? mats.leafSage : mats.leafCypress);
        cone.position.y = t * 0.34;
        cone.scale.setScalar(0.95 - t * 0.2);
        cone.castShadow = true;
        crownRaw.add(cone);
      }
      const crown = mergeGroupByMaterial(crownRaw, trackGeo);
      crownPivot.add(crown);
      g.add(crownPivot);
      trees.push({ moduleKey: 'tree_charred_pines', group: crownPivot, crown, baseCrownY: 0, phase: idx * 1.1 });
    });
    g.add(mergeGroupByMaterial(trunkRaw, trackGeo));

    addBirdsTo('tree_charred_pines', g, [mats.foxCoat, mats.deerDark], 8, [
      { x: 0.75, z: -3.95, yOffset: 1.82, ry: -0.4 },
      { x: -5.55, z: 0.45, yOffset: 1.84, ry: 1.5 },
    ]);
    modules['tree_charred_pines'] = g;
  }

  // 7E. tree_palm_gulls
  {
    const g = new THREE.Group();
    const trunkRaw = new THREE.Group();
    const baseFlareGeo = new THREE.CylinderGeometry(0.085, 0.14, 0.18, 6);
    baseFlareGeo.translate(0, 0.04, 0);
    const segGeo = new THREE.CylinderGeometry(0.065, 0.085, 0.26, 6);
    const frondGeo = new THREE.ConeGeometry(0.11, 0.62, 4);
    frondGeo.rotateX(Math.PI / 2);
    frondGeo.translate(0, 0, 0.31);

    const palmCoords = [
      { x: 0.75, z: -3.95, lean: 0.14, ry: 0.5 },
      { x: -2.15, z: -4.45, lean: 0.12, ry: 2.1 },
      { x: 3.45, z: -3.45, lean: 0.15, ry: -0.8 },
      { x: 5.15, z: -1.75, lean: 0.16, ry: 1.4 },
      { x: 5.35, z: 2.15, lean: 0.12, ry: -2.4 },
      { x: 2.25, z: 4.35, lean: 0.14, ry: 1.2 },
      { x: -1.65, z: 4.75, lean: 0.15, ry: -1.6 },
      { x: -4.85, z: 2.95, lean: 0.13, ry: 0.3 },
      { x: -5.55, z: 0.45, lean: 0.15, ry: 2.7 },
      { x: 1.85, z: -4.75, lean: 0.13, ry: -1.1 },
    ];
    palmCoords.forEach((pc, idx) => {
      const bounds = getFootprintGroundBounds(pc.x, pc.z, 0.14, 0.14);
      const baseY = bounds.minY - 0.04;
      const palmBase = new THREE.Group();
      palmBase.position.set(pc.x, baseY, pc.z);
      palmBase.rotation.y = pc.ry;
      palmBase.add(new THREE.Mesh(baseFlareGeo, mats.palmTrunk));

      let cy = 0;
      let cz = 0;
      for (let s = 0; s < 5; s++) {
        const seg = new THREE.Mesh(segGeo, mats.palmTrunk);
        seg.position.set(0, cy + 0.12, cz);
        seg.rotation.x = s * pc.lean * 0.45;
        seg.scale.setScalar(1 - s * 0.07);
        seg.castShadow = true;
        palmBase.add(seg);
        cy += 0.23;
        cz += Math.sin(s * pc.lean * 0.45) * 0.18;
      }
      trunkRaw.add(palmBase);

      const crownPivot = new THREE.Group();
      crownPivot.position.set(
        pc.x + Math.sin(pc.ry) * cz,
        baseY + cy,
        pc.z + Math.cos(pc.ry) * cz,
      );
      crownPivot.rotation.y = pc.ry;

      const crownRaw = new THREE.Group();
      for (let f = 0; f < 6; f++) {
        const frond = new THREE.Mesh(frondGeo, f % 2 === 0 ? mats.leafMint : mats.leafSage);
        frond.rotation.y = (f / 6) * Math.PI * 2;
        frond.rotation.x = 0.36;
        frond.scale.set(1.0, 0.35, 1.0);
        frond.castShadow = true;
        crownRaw.add(frond);
      }
      const crown = mergeGroupByMaterial(crownRaw, trackGeo);
      crownPivot.add(crown);
      g.add(crownPivot);
      trees.push({ moduleKey: 'tree_palm_gulls', group: crownPivot, crown, baseCrownY: 0, phase: idx * 1.4 });
    });
    g.add(mergeGroupByMaterial(trunkRaw, trackGeo));

    addBirdsTo('tree_palm_gulls', g, [mats.gullWhite], 9, [
      { x: 5.15, z: -1.75, yOffset: 1.25, ry: -1.1 },
      { x: -1.65, z: 4.75, yOffset: 1.25, ry: 0.8 },
      { x: 2.25, z: 4.35, yOffset: 1.25, ry: 2.3 },
    ]);
    modules['tree_palm_gulls'] = g;
  }

  // ============================================================================
  // SLOT 8: LARGER CREATURE (4 distinct modules, merged static skeletons)
  // ============================================================================
  // 8A. creature_meadow_deer
  {
    const g = new THREE.Group();
    const deerX = 2.35;
    const deerZ = -0.85;
    const deerBounds = getFootprintGroundBounds(deerX, deerZ, 0.14, 0.18, -0.65);
    const deerGroup = new THREE.Group();
    deerGroup.position.set(deerX, deerBounds.minY - 0.01, deerZ);
    deerGroup.rotation.y = -0.65;

    const bodyRaw = new THREE.Group();
    const torso = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.2, 0.42), mats.deerBody);
    torso.position.y = 0.34;
    torso.castShadow = true;
    bodyRaw.add(torso);

    const tail = new THREE.Mesh(new THREE.SphereGeometry(0.08, 6, 5), mats.deerCream);
    tail.position.set(0, 0.39, -0.22);
    tail.scale.set(0.65, 0.75, 1.0);
    bodyRaw.add(tail);

    const legGeo = new THREE.CylinderGeometry(0.024, 0.018, 0.28, 6);
    legGeo.translate(0, 0.12, 0);
    [
      [-0.08, 0.14],
      [0.08, 0.14],
      [-0.08, -0.14],
      [0.08, -0.14],
    ].forEach(([lx, lz]) => {
      const leg = new THREE.Mesh(legGeo, mats.deerBody);
      leg.position.set(lx, 0, lz);
      leg.castShadow = true;
      bodyRaw.add(leg);
    });
    deerGroup.add(mergeGroupByMaterial(bodyRaw, trackGeo));

    const headGroup = new THREE.Group();
    headGroup.position.set(0, 0.4, 0.16);
    const headRaw = new THREE.Group();
    const neckGeo = new THREE.CylinderGeometry(0.055, 0.075, 0.22, 6);
    neckGeo.translate(0, 0.11, 0);
    const neck = new THREE.Mesh(neckGeo, mats.deerBody);
    neck.rotation.x = 0.35;
    headRaw.add(neck);

    const head = new THREE.Mesh(new THREE.BoxGeometry(0.13, 0.12, 0.18), mats.deerBody);
    head.position.set(0, 0.22, 0.09);
    headRaw.add(head);

    const snoutGeo = new THREE.ConeGeometry(0.048, 0.1, 6);
    snoutGeo.rotateX(Math.PI / 2);
    const snout = new THREE.Mesh(snoutGeo, mats.deerCream);
    snout.position.set(0, 0.2, 0.2);
    headRaw.add(snout);

    const antGeo = new THREE.CylinderGeometry(0.01, 0.014, 0.14, 5);
    antGeo.translate(0, 0.07, 0);
    [-1, 1].forEach((side) => {
      const ant = new THREE.Mesh(antGeo, mats.deerCream);
      ant.position.set(side * 0.04, 0.28, 0.05);
      ant.rotation.z = -side * 0.28;
      headRaw.add(ant);
    });
    const mergedHead = mergeGroupByMaterial(headRaw, trackGeo);
    headGroup.add(mergedHead);

    deerGroup.add(headGroup);
    g.add(deerGroup);
    largeCreatures.push({
      moduleKey: 'creature_meadow_deer',
      kind: 'deer',
      group: deerGroup,
      headGroup,
      centerX: deerX,
      centerZ: deerZ,
      radius: 0,
      phase: 0,
    });

    // Companion doe grazing across the eastern meadow glade
    const doeX = 3.55;
    const doeZ = 1.05;
    const doeBounds = getFootprintGroundBounds(doeX, doeZ, 0.12, 0.16, 1.9);
    const doe = deerGroup.clone();
    doe.position.set(doeX, doeBounds.minY - 0.01, doeZ);
    doe.rotation.y = 1.9;
    doe.scale.setScalar(0.84);
    g.add(doe);
    largeCreatures.push({
      moduleKey: 'creature_meadow_deer',
      kind: 'deer',
      group: doe,
      centerX: doeX,
      centerZ: doeZ,
      radius: 0,
      phase: 1.4,
    });
    modules['creature_meadow_deer'] = g;
  }

  // 8B. creature_marsh_turtles
  {
    const g = new THREE.Group();
    [
      { x: 2.85, z: 1.35, ry: -0.9, s: 1.0 },
      { x: 0.65, z: 1.55, ry: 0.7, s: 0.82 },
      { x: 2.25, z: -0.35, ry: 2.1, s: 0.92 },
    ].forEach((tp, idx) => {
      const tRaw = new THREE.Group();
      const shell = new THREE.Mesh(new THREE.SphereGeometry(0.16, 7, 5), mats.turtleShell);
      shell.scale.set(0.95, 0.55, 1.25);
      shell.position.y = 0.06;
      shell.castShadow = true;
      tRaw.add(shell);

      const head = new THREE.Mesh(new THREE.SphereGeometry(0.055, 6, 5), mats.leafSage);
      head.position.set(0, 0.06, 0.21);
      tRaw.add(head);

      const flipperGeo = new THREE.BoxGeometry(0.12, 0.02, 0.06);
      [
        [-0.14, 0.08, 0.3],
        [0.14, 0.08, -0.3],
        [-0.12, -0.1, -0.3],
        [0.12, -0.1, 0.3],
      ].forEach(([fx, fz, rz]) => {
        const fl = new THREE.Mesh(flipperGeo, mats.leafSage);
        fl.position.set(fx, 0.02, fz);
        fl.rotation.y = rz;
        tRaw.add(fl);
      });

      const tg = mergeGroupByMaterial(tRaw, trackGeo);
      const tBounds = getFootprintGroundBounds(tp.x, tp.z, 0.16 * tp.s, 0.18 * tp.s, tp.ry);
      tg.position.set(tp.x, tBounds.minY - 0.005, tp.z);
      tg.rotation.y = tp.ry;
      tg.scale.setScalar(tp.s);
      g.add(tg);
      largeCreatures.push({
        moduleKey: 'creature_marsh_turtles',
        kind: 'turtle',
        group: tg,
        centerX: tp.x,
        centerZ: tp.z,
        radius: 0,
        phase: idx * 2.1,
      });
    });
    modules['creature_marsh_turtles'] = g;
  }

  // 8C. creature_steppe_ibex
  {
    const g = new THREE.Group();
    const ix = -4.95;
    const iz = -2.15;
    const cairnBounds = getFootprintGroundBounds(ix, iz, 0.34, 0.34);
    const cairnH = cairnBounds.maxY - cairnBounds.minY + 0.24;
    const cairnTop = cairnBounds.maxY + 0.18;
    const cairn = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(0.28, 0.4, cairnH, 7)),
      mats.rockPrimary,
    );
    cairn.position.set(ix, cairnTop - cairnH * 0.5, iz);
    cairn.castShadow = true;
    cairn.receiveShadow = true;
    g.add(cairn);

    const ibex = new THREE.Group();
    ibex.position.set(ix, cairnTop - 0.008, iz);
    ibex.rotation.y = 0.8;

    const bodyRaw = new THREE.Group();
    const body = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.19, 0.36), mats.ibexCoat);
    body.position.y = 0.28;
    body.castShadow = true;
    bodyRaw.add(body);

    const legGeo = new THREE.CylinderGeometry(0.022, 0.018, 0.24, 5);
    legGeo.translate(0, 0.1, 0);
    [
      [-0.07, 0.12],
      [0.07, 0.12],
      [-0.07, -0.12],
      [0.07, -0.12],
    ].forEach(([lx, lz]) => {
      const leg = new THREE.Mesh(legGeo, mats.ibexCoat);
      leg.position.set(lx, 0, lz);
      bodyRaw.add(leg);
    });
    ibex.add(mergeGroupByMaterial(bodyRaw, trackGeo));

    const headGroup = new THREE.Group();
    headGroup.position.set(0, 0.38, 0.18);
    const headRaw = new THREE.Group();
    headRaw.add(new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.12, 0.16), mats.ibexCoat));
    const hornGeo = new THREE.CylinderGeometry(0.012, 0.022, 0.2, 5);
    [-1, 1].forEach((side) => {
      const horn = new THREE.Mesh(hornGeo, mats.deerDark);
      horn.position.set(side * 0.04, 0.11, -0.06);
      horn.rotation.x = -0.85;
      horn.rotation.z = -side * 0.15;
      headRaw.add(horn);
    });
    headGroup.add(mergeGroupByMaterial(headRaw, trackGeo));
    ibex.add(headGroup);
    g.add(ibex);

    largeCreatures.push({
      moduleKey: 'creature_steppe_ibex',
      kind: 'ibex',
      group: ibex,
      headGroup,
      centerX: ix,
      centerZ: iz,
      radius: 0,
      phase: 0,
    });

    const rx2 = 3.95;
    const rz2 = -1.95;
    const ridgeBounds = getFootprintGroundBounds(rx2, rz2, 0.12, 0.16, -1.6);
    const ridgeIbex = ibex.clone();
    ridgeIbex.position.set(rx2, ridgeBounds.minY - 0.01, rz2);
    ridgeIbex.rotation.y = -1.6;
    ridgeIbex.scale.setScalar(0.86);
    g.add(ridgeIbex);
    largeCreatures.push({
      moduleKey: 'creature_steppe_ibex',
      kind: 'ibex',
      group: ridgeIbex,
      centerX: rx2,
      centerZ: rz2,
      radius: 0,
      phase: 1.5,
    });
    modules['creature_steppe_ibex'] = g;
  }

  // 8D. creature_woodland_fox
  {
    const g = new THREE.Group();
    const fox = new THREE.Group();
    const fx = 2.55;
    const fz = -0.62;

    const bodyRaw = new THREE.Group();
    const body = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.14, 0.3), mats.foxCoat);
    body.position.y = 0.2;
    body.castShadow = true;
    bodyRaw.add(body);

    const tail = new THREE.Mesh(new THREE.ConeGeometry(0.055, 0.24, 6), mats.foxCoat);
    tail.rotation.x = -Math.PI / 2 + 0.35;
    tail.position.set(0, 0.22, -0.22);
    bodyRaw.add(tail);

    const tailTip = new THREE.Mesh(new THREE.SphereGeometry(0.045, 5, 4), mats.deerCream);
    tailTip.position.set(0, 0.25, -0.32);
    bodyRaw.add(tailTip);

    const legGeo = new THREE.CylinderGeometry(0.018, 0.014, 0.18, 5);
    legGeo.translate(0, 0.07, 0);
    [
      [-0.05, 0.1],
      [0.05, 0.1],
      [-0.05, -0.1],
      [0.05, -0.1],
    ].forEach(([lx, lz]) => {
      const leg = new THREE.Mesh(legGeo, mats.deerDark);
      leg.position.set(lx, 0, lz);
      bodyRaw.add(leg);
    });
    fox.add(mergeGroupByMaterial(bodyRaw, trackGeo));

    const headGroup = new THREE.Group();
    headGroup.position.set(0, 0.26, 0.16);
    const headRaw = new THREE.Group();
    headRaw.add(new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.1, 0.14), mats.foxCoat));
    const snoutGeo = new THREE.ConeGeometry(0.04, 0.09, 5);
    snoutGeo.rotateX(Math.PI / 2);
    const snout = new THREE.Mesh(snoutGeo, mats.deerCream);
    snout.position.set(0, -0.01, 0.1);
    headRaw.add(snout);
    const earGeo = new THREE.ConeGeometry(0.025, 0.07, 4);
    [-1, 1].forEach((side) => {
      const ear = new THREE.Mesh(earGeo, mats.foxCoat);
      ear.position.set(side * 0.04, 0.07, -0.02);
      headRaw.add(ear);
    });
    headGroup.add(mergeGroupByMaterial(headRaw, trackGeo));
    fox.add(headGroup);
    g.add(fox);

    largeCreatures.push({
      moduleKey: 'creature_woodland_fox',
      kind: 'fox',
      group: fox,
      headGroup,
      centerX: fx,
      centerZ: fz,
      radius: 0.48,
      phase: 0.6,
    });
    modules['creature_woodland_fox'] = g;
  }

  // ============================================================================
  // SLOT 9: SETTLEMENT (Modular Build-Limit Pod System + 6 Settlement Presets)
  // ============================================================================
  const addFootpath = (
    parent: THREE.Group,
    waypoints: Array<[number, number]>,
    stoneMat: THREE.Material = mats.pathStone,
  ) => {
    const paverGeo = new THREE.CylinderGeometry(0.14, 0.16, 0.032, 6);
    for (let s = 0; s < waypoints.length - 1; s++) {
      const [x0, z0] = waypoints[s];
      const [x1, z1] = waypoints[s + 1];
      const dist = Math.hypot(x1 - x0, z1 - z0);
      const steps = Math.max(2, Math.round(dist / 0.36));
      for (let i = 0; i <= steps; i++) {
        const t = i / steps;
        const jitterX = (rng() - 0.5) * 0.06;
        const jitterZ = (rng() - 0.5) * 0.06;
        const px = THREE.MathUtils.lerp(x0, x1, t) + jitterX;
        const pz = THREE.MathUtils.lerp(z0, z1, t) + jitterZ;
        const st = new THREE.Mesh(paverGeo, stoneMat);
        st.position.set(px, groundHeightAt(px, pz) + 0.008, pz);
        st.scale.set(0.85 + rng() * 0.4, 1, 0.78 + rng() * 0.35);
        st.rotation.y = rng() * Math.PI;
        st.receiveShadow = true;
        st.castShadow = false;
        parent.add(st);
      }
    }
  };

  const buildCottage = (
    x: number,
    z: number,
    rotY: number,
    wallMat: THREE.MeshStandardMaterial,
    roofMat: THREE.MeshStandardMaterial,
    yOffset = 0,
  ) => {
    const bounds = getFootprintGroundBounds(x, z, 0.48, 0.46, rotY);
    const floorTopY = bounds.maxY + 0.04;
    const baseDepth = bounds.maxY - bounds.minY + 0.16;
    const stepDepth = bounds.maxY - bounds.minY + 0.14;
    const cottage = new THREE.Group();
    // Build locally at (0,0,0) when merged separately or positioned at world coords by caller
    const cosR = Math.cos(rotY);
    const sinR = Math.sin(rotY);
    const chimneyWorld = {
      x: x + 0.24 * cosR + -0.14 * sinR,
      y: floorTopY + yOffset + 1.03,
      z: z - 0.24 * sinR + -0.14 * cosR,
    };

    const base = new THREE.Mesh(new THREE.BoxGeometry(0.96, baseDepth, 0.86), mats.pathStone);
    base.position.y = -baseDepth * 0.5;
    base.receiveShadow = true;
    cottage.add(base);

    const step = new THREE.Mesh(new THREE.BoxGeometry(0.34, stepDepth, 0.2), mats.pathStone);
    step.position.set(0, -stepDepth * 0.5 - 0.01, 0.49);
    step.receiveShadow = true;
    cottage.add(step);

    const walls = new THREE.Mesh(new THREE.BoxGeometry(0.84, 0.54, 0.74), wallMat);
    walls.position.y = 0.27;
    walls.castShadow = true;
    walls.receiveShadow = true;
    cottage.add(walls);

    // Timber corner & eave beams tying walls to the roof
    const beamFront = new THREE.Mesh(new THREE.BoxGeometry(0.88, 0.045, 0.05), mats.timberDark);
    beamFront.position.set(0, 0.53, 0.37);
    cottage.add(beamFront);
    const beamBack = new THREE.Mesh(new THREE.BoxGeometry(0.88, 0.045, 0.05), mats.timberDark);
    beamBack.position.set(0, 0.53, -0.37);
    cottage.add(beamBack);

    const roofGeo = new THREE.ConeGeometry(0.68, 0.5, 4);
    roofGeo.rotateY(Math.PI / 4);
    const roof = new THREE.Mesh(roofGeo, roofMat);
    roof.position.y = 0.79;
    roof.scale.set(1.06, 1.0, 0.96);
    roof.castShadow = true;
    cottage.add(roof);

    const chim = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.34, 0.14), mats.rockSecondary);
    chim.position.set(0.24, 0.83, -0.14);
    chim.castShadow = true;
    cottage.add(chim);

    const door = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.3, 0.05), mats.wood);
    door.position.set(0, 0.14, 0.36);
    cottage.add(door);

    // Small timber porch awning & posts over front door
    const porchHood = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.035, 0.18), mats.timberDark);
    porchHood.position.set(0, 0.35, 0.44);
    porchHood.rotation.x = 0.22;
    porchHood.castShadow = true;
    cottage.add(porchHood);
    [-0.13, 0.13].forEach((px) => {
      const pPost = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.018, 0.34, 5), mats.timberDark);
      pPost.position.set(px, 0.17, 0.48);
      cottage.add(pPost);
    });

    const winGeo = new THREE.BoxGeometry(0.15, 0.15, 0.05);
    [
      { x: -0.24, y: 0.3, z: 0.36, ry: 0 },
      { x: 0.24, y: 0.3, z: 0.36, ry: 0 },
      { x: 0.41, y: 0.3, z: 0, ry: Math.PI / 2 },
      { x: -0.41, y: 0.3, z: 0, ry: Math.PI / 2 },
    ].forEach((wp) => {
      const win = new THREE.Mesh(winGeo, mats.windowLit);
      win.position.set(wp.x, wp.y, wp.z);
      win.rotation.y = wp.ry;
      cottage.add(win);
    });

    // Window flower-boxes beneath the two front windows
    [-0.24, 0.24].forEach((wx, fIdx) => {
      const box = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.05, 0.07), mats.wood);
      box.position.set(wx, 0.19, 0.4);
      cottage.add(box);
      const leaf = new THREE.Mesh(new THREE.SphereGeometry(0.042, 5, 4), mats.leafMint);
      leaf.scale.set(1.5, 0.65, 0.8);
      leaf.position.set(wx, 0.22, 0.41);
      cottage.add(leaf);
      const bloom = new THREE.Mesh(
        new THREE.SphereGeometry(0.022, 5, 4),
        mats.flowerColors[fIdx % mats.flowerColors.length],
      );
      bloom.position.set(wx + (fIdx === 0 ? -0.02 : 0.02), 0.24, 0.42);
      cottage.add(bloom);
    });

    // Neat stacked firewood tucked along the side stone plinth
    const woodLogGeo = new THREE.CylinderGeometry(0.024, 0.024, 0.2, 5);
    woodLogGeo.rotateX(Math.PI / 2);
    [
      [0.46, 0.024, -0.18],
      [0.46, 0.024, -0.12],
      [0.46, 0.06, -0.15],
    ].forEach(([lx, ly, lz]) => {
      const wLog = new THREE.Mesh(woodLogGeo, mats.wood);
      wLog.position.set(lx, ly, lz);
      cottage.add(wLog);
    });

    return {
      raw: cottage,
      floorTopY: floorTopY + yOffset,
      rotY,
      x,
      z,
      chimneyWorld,
    };
  };

  // Shared Slot 9 Commons Group (villagers + plaza footpaths + 8 toggleable pods)
  const villageCommonsGroup = new THREE.Group();
  villageCommonsGroup.name = 'village-commons';
  const commonsRaw = new THREE.Group();
  addFootpath(commonsRaw, [
    [-0.75, -2.25],
    [-0.4, -0.14],
    [-0.45, 1.15],
    [-0.35, 1.5],
  ]);
  addFootpath(commonsRaw, [
    [1.85, -1.8],
    [0.55, -0.65],
    [-0.4, -0.14],
  ]);
  addFootpath(commonsRaw, [
    [-0.45, 1.15],
    [-1.42, 0.72],
  ]);
  // Central commons stone crossroads hearthstone & welcoming village lantern post
  const plazaBounds = getFootprintGroundBounds(-0.4, -0.14, 0.38, 0.38);
  const plazaDepth = plazaBounds.maxY - plazaBounds.minY + 0.06;
  const plazaStone = new THREE.Mesh(
    new THREE.CylinderGeometry(0.36, 0.41, plazaDepth, 8),
    mats.pathStone,
  );
  plazaStone.position.set(-0.4, plazaBounds.maxY + 0.015 - plazaDepth * 0.5, -0.14);
  plazaStone.receiveShadow = true;
  commonsRaw.add(plazaStone);

  const cLanternX = -0.06;
  const cLanternZ = -0.26;
  const cLanternY = groundHeightAt(cLanternX, cLanternZ) - 0.01;
  const cPost = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.026, 0.62, 5), mats.timberDark);
  cPost.position.set(cLanternX, cLanternY + 0.31, cLanternZ);
  cPost.castShadow = true;
  commonsRaw.add(cPost);
  const cArm = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.026, 0.026), mats.timberDark);
  cArm.position.set(cLanternX - 0.05, cLanternY + 0.59, cLanternZ);
  commonsRaw.add(cArm);
  const cCap = new THREE.Mesh(new THREE.ConeGeometry(0.055, 0.05, 5), mats.lanternTrim);
  cCap.position.set(cLanternX - 0.1, cLanternY + 0.55, cLanternZ);
  commonsRaw.add(cCap);
  const cGlobe = new THREE.Mesh(new THREE.SphereGeometry(0.042, 6, 5), mats.lanternGlow);
  cGlobe.position.set(cLanternX - 0.1, cLanternY + 0.49, cLanternZ);
  commonsRaw.add(cGlobe);

  // Tier 3 Hearth Thyme herb planters flanking the crossroads stone (always visible at Layer 9+)
  [
    { x: -0.92, z: -0.35, ry: 0.25 },
    { x: 0.14, z: 0.08, ry: -0.4 },
  ].forEach((hb, hIdx) => {
    const hy = groundHeightAt(hb.x, hb.z);
    const box = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.09, 0.18), mats.wood);
    box.position.set(hb.x, hy + 0.035, hb.z);
    box.rotation.y = hb.ry;
    box.castShadow = true;
    commonsRaw.add(box);
    for (let t = -1; t <= 1; t++) {
      const lx = hb.x + Math.cos(hb.ry) * t * 0.085;
      const lz = hb.z - Math.sin(hb.ry) * t * 0.085;
      const sprig = new THREE.Mesh(
        new THREE.SphereGeometry(0.046, 5, 4),
        (t + hIdx) % 2 === 0 ? mats.leafMint : mats.leafSage,
      );
      sprig.scale.set(1.15, 0.9, 1.0);
      sprig.position.set(lx, hy + 0.105, lz);
      commonsRaw.add(sprig);
      if (t === 0) {
        const thymeFlower = new THREE.Mesh(new THREE.SphereGeometry(0.022, 5, 4), mats.heatherBloom);
        thymeFlower.position.set(lx, hy + 0.155, lz);
        commonsRaw.add(thymeFlower);
      }
    }
  });

  villageCommonsGroup.add(mergeGroupByMaterial(commonsRaw, trackGeo));

  // Tier 3 Orchard Honeybees hovering above the commons planter & lantern
  const plazaBees: PlazaBeeActor[] = [];
  const beeBodyGeo = trackGeo(new THREE.SphereGeometry(0.024, 5, 4));
  const beeWingGeo = trackGeo(new THREE.BoxGeometry(0.04, 0.006, 0.02));
  [
    { cx: -0.06, cz: -0.26, yOff: 0.56, radius: 0.18, speed: 1.75, phase: 0.3 },
    { cx: -0.92, cz: -0.35, yOff: 0.28, radius: 0.16, speed: 1.95, phase: 2.6 },
  ].forEach((spec) => {
    const bg = new THREE.Group();
    const bBody = new THREE.Mesh(beeBodyGeo, mats.flowerColors[0]);
    bBody.scale.set(0.9, 0.9, 1.35);
    bg.add(bBody);
    const bWings = new THREE.Mesh(beeWingGeo, mats.tentCream);
    bWings.position.y = 0.02;
    bg.add(bWings);
    const baseY = groundHeightAt(spec.cx, spec.cz) + spec.yOff;
    bg.position.set(spec.cx, baseY, spec.cz);
    villageCommonsGroup.add(bg);
    plazaBees.push({
      group: bg,
      centerX: spec.cx,
      baseY,
      centerZ: spec.cz,
      radius: spec.radius,
      speed: spec.speed,
      phase: spec.phase,
    });
  });

  // Tier 3 Lantern Finches (appear at Layer 9B / 78%+)
  const roofFinchesGroup = new THREE.Group();
  roofFinchesGroup.name = 'village-lantern-finches';
  const finchRaw = new THREE.Group();
  const finchSpots = [
    { x: cLanternX - 0.1, y: cLanternY + 0.61, z: cLanternZ, ry: 0.7 },
    { x: -0.52, y: groundHeightAt(-0.52, -0.36) + 0.09, z: -0.36, ry: -0.9 },
  ];
  finchSpots.forEach((fp, idx) => {
    const fg = new THREE.Group();
    fg.position.set(fp.x, fp.y, fp.z);
    fg.rotation.y = fp.ry;
    const fBody = new THREE.Mesh(
      new THREE.SphereGeometry(0.036, 5, 4),
      mats.birdBodies[idx % mats.birdBodies.length],
    );
    fBody.scale.set(0.9, 0.95, 1.35);
    fg.add(fBody);
    const fHead = new THREE.Mesh(
      new THREE.SphereGeometry(0.024, 5, 4),
      mats.birdBodies[(idx + 1) % mats.birdBodies.length],
    );
    fHead.position.set(0, 0.032, 0.032);
    fg.add(fHead);
    const fBeak = new THREE.Mesh(new THREE.ConeGeometry(0.009, 0.022, 4), mats.flowerCenter);
    fBeak.rotation.x = Math.PI / 2;
    fBeak.position.set(0, 0.032, 0.06);
    fg.add(fBeak);
    finchRaw.add(fg);
  });
  roofFinchesGroup.add(mergeGroupByMaterial(finchRaw, trackGeo));
  villageCommonsGroup.add(roofFinchesGroup);

  // Tier 2 Primal Foraging Camp (appears at 54% before buildings unlock at 66%)
  const primalCampGroup = new THREE.Group();
  primalCampGroup.name = 'primal-settlement-camp';
  const primalRaw = new THREE.Group();
  const ringStones = [
    { x: -0.45, z: -0.1, r: 0.09 },
    { x: -0.62, z: 0.06, r: 0.075 },
    { x: -0.24, z: 0.04, r: 0.07 },
    { x: -0.42, z: -0.26, r: 0.068 },
  ];
  ringStones.forEach((st) => {
    const sy = groundHeightAt(st.x, st.z);
    const rock = new THREE.Mesh(new THREE.DodecahedronGeometry(st.r, 0), mats.pathStone);
    rock.scale.set(1.2, 0.45, 1.0);
    rock.position.set(st.x, sy + 0.018, st.z);
    rock.receiveShadow = true;
    primalRaw.add(rock);
  });
  // Two woven gathering baskets & bundle of kindling (non-architectural signs of early life)
  [
    { x: -0.78, z: 0.28, ry: 0.4 },
    { x: -0.18, z: -0.3, ry: -0.3 },
  ].forEach((bk) => {
    const by = groundHeightAt(bk.x, bk.z);
    const basket = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.062, 0.11, 7), mats.roofThatch);
    basket.position.set(bk.x, by + 0.055, bk.z);
    basket.rotation.y = bk.ry;
    basket.castShadow = true;
    primalRaw.add(basket);
    const forage = new THREE.Mesh(new THREE.SphereGeometry(0.055, 5, 4), mats.leafMint);
    forage.position.set(bk.x, by + 0.115, bk.z);
    primalRaw.add(forage);
  });
  primalCampGroup.add(mergeGroupByMaterial(primalRaw, trackGeo));

  [
    { cx: -0.5, cz: 0.35, rx: 0.44, rz: 0.32, speed: 0.56, phase: 0.5 },
    { cx: -0.95, cz: -0.1, rx: 0.36, rz: 0.3, speed: 0.61, phase: 2.2 },
    { cx: 0.12, cz: -0.28, rx: 0.34, rz: 0.28, speed: 0.52, phase: 4.1 },
  ].forEach((pf, idx) => {
    const rig = createVillager(mats.villagerTunics[(idx + 2) % mats.villagerTunics.length]);
    primalCampGroup.add(rig.group);
    pushInteractiveVillager(
      rig,
      {
        ...rig,
        mode: 'walk',
        centerX: pf.cx,
        centerZ: pf.cz,
        radiusX: pf.rx,
        radiusZ: pf.rz,
        speed: pf.speed,
        phase: pf.phase,
        baseRotY: 0,
      },
      'primal_camp',
      'Island Forager',
    );
  });

  [
    { cx: -0.45, cz: 0.95, rx: 0.58, rz: 0.42, speed: 0.62, phase: 0.4 },
    { cx: -0.95, cz: 1.08, rx: 0.42, rz: 0.34, speed: 0.68, phase: 2.3 },
    { cx: 0.55, cz: -1.95, rx: 0.62, rz: 0.38, speed: 0.55, phase: 4.1 },
    { cx: -1.85, cz: 2.25, rx: 0.52, rz: 0.36, speed: 0.6, phase: 5.2 },
  ].forEach((wp, idx) => {
    const rig = createVillager(mats.villagerTunics[idx % mats.villagerTunics.length]);
    villageCommonsGroup.add(rig.group);
    pushInteractiveVillager(
      rig,
      {
        ...rig,
        mode: 'walk',
        centerX: wp.cx,
        centerZ: wp.cz,
        radiusX: wp.rx,
        radiusZ: wp.rz,
        speed: wp.speed,
        phase: wp.phase,
        baseRotY: 0,
      },
      'village_commons',
      'Villager',
    );
  });

  const villageBuildPods: Record<VillageBuildId, THREE.Group> = {
    cottages: new THREE.Group(),
    campfire: new THREE.Group(),
    hunting_tents: new THREE.Group(),
    anvil: new THREE.Group(),
    stable: new THREE.Group(),
    market_stall: new THREE.Group(),
    reed_docks: new THREE.Group(),
    herb_gardens: new THREE.Group(),
    bell_tower: new THREE.Group(),
    moss_library: new THREE.Group(),
    tide_gate: new THREE.Group(),
  };

  // Pod 1: Cottages (enriched homes + garden bench + lane lantern + stepping spur + interactive chimney smoke)
  {
    [
      {
        id: 'cottage-west',
        label: 'Thatch Cottage',
        x: -0.75,
        z: -2.85,
        ry: 0.28,
        wall: mats.cottageWallCream,
        roof: mats.roofThatch,
      },
      {
        id: 'cottage-east',
        label: 'Terracotta Cottage',
        x: 1.85,
        z: -2.35,
        ry: -0.42,
        wall: mats.cottageWallBlush,
        roof: mats.roofTerracotta,
      },
    ].forEach((cfg) => {
      const built = buildCottage(cfg.x, cfg.z, cfg.ry, cfg.wall, cfg.roof);
      const merged = mergeGroupByMaterial(built.raw, trackGeo);
      merged.position.set(built.x, built.floorTopY, built.z);
      merged.rotation.y = built.rotY;
      villageBuildPods.cottages.add(merged);

      const buildingIndex = buildingActors.length;
      buildingActors.push({ pivot: merged, baseScaleY: 1 });

      const cHit = new THREE.Mesh(
        trackGeo(new THREE.BoxGeometry(1.06, 1.15, 0.96)),
        tapTargetMat,
      );
      cHit.position.set(0, 0.5, 0);
      merged.add(cHit);
      registerWorldTouch(cHit, {
        id: cfg.id,
        kind: 'chimney',
        label: cfg.label,
        worldX: built.chimneyWorld.x,
        worldY: built.chimneyWorld.y,
        worldZ: built.chimneyWorld.z,
        moduleKey: 'village_commons',
        podId: 'cottages',
        buildingIndex,
      });
    });

    const raw = new THREE.Group();
    addFootpath(raw, [
      [-0.75, -2.38],
      [-0.75, -2.18],
    ]);
    addFootpath(raw, [
      [1.85, -1.92],
      [1.85, -1.78],
    ]);

    const benchX = -0.18;
    const benchZ = -2.42;
    const by = groundHeightAt(benchX, benchZ) - 0.008;
    const gardenBench = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.08, 0.14), mats.wood);
    gardenBench.position.set(benchX, by + 0.04, benchZ);
    gardenBench.rotation.y = 0.24;
    gardenBench.castShadow = true;
    raw.add(gardenBench);

    const postX = 1.32;
    const postZ = -2.06;
    const py = groundHeightAt(postX, postZ) - 0.01;
    const lanePost = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.022, 0.48, 5), mats.timberDark);
    lanePost.position.set(postX, py + 0.24, postZ);
    raw.add(lanePost);
    const laneOrb = new THREE.Mesh(new THREE.SphereGeometry(0.04, 6, 5), mats.lanternGlow);
    laneOrb.position.set(postX, py + 0.5, postZ);
    raw.add(laneOrb);

    villageBuildPods.cottages.add(mergeGroupByMaterial(raw, trackGeo));
  }

  // Pod 2: Commons Campfires (animated hearths + cooking tripod cauldron + log seats + spur + seated tender)
  {
    addHearth(villageBuildPods.campfire, 'village_commons', -0.35, 1.85, true, 'campfire', 1.0);
    addHearth(villageBuildPods.campfire, 'village_commons', 0.62, -1.35, false, 'campfire', 0.82);

    const benchRaw = new THREE.Group();
    const benchGeo = new THREE.CylinderGeometry(0.05, 0.055, 0.46, 6);
    benchGeo.rotateZ(Math.PI / 2);
    [
      { x: -0.78, z: 2.04, ry: 0.8 },
      { x: 0.1, z: 1.98, ry: -0.7 },
    ].forEach((b) => {
      const bBounds = getFootprintGroundBounds(b.x, b.z, 0.22, 0.06, b.ry);
      const m = new THREE.Mesh(benchGeo, mats.timberDark);
      m.position.set(b.x, bBounds.minY + 0.036, b.z);
      m.rotation.y = b.ry;
      m.castShadow = true;
      benchRaw.add(m);
    });

    // Cooking tripod & suspended iron cauldron over the main hearth
    const mainFireY = getFootprintGroundBounds(-0.35, 1.85, 0.3, 0.3).maxY + 0.012;
    const tripodPoleGeo = new THREE.CylinderGeometry(0.014, 0.018, 0.62, 5);
    for (let p = 0; p < 3; p++) {
      const ang = (p / 3) * Math.PI * 2 + 0.35;
      const pole = new THREE.Mesh(tripodPoleGeo, mats.timberDark);
      pole.position.set(
        -0.35 + Math.cos(ang) * 0.14,
        mainFireY + 0.25,
        1.85 + Math.sin(ang) * 0.14,
      );
      pole.rotation.y = -ang;
      pole.rotation.z = 0.42;
      pole.castShadow = true;
      benchRaw.add(pole);
    }
    const kettle = new THREE.Mesh(new THREE.SphereGeometry(0.075, 7, 5), mats.ironDark);
    kettle.scale.set(1.0, 0.84, 1.0);
    kettle.position.set(-0.35, mainFireY + 0.24, 1.85);
    kettle.castShadow = true;
    benchRaw.add(kettle);

    // Extra round log stool + stacked firewood near the commons circle
    const stoolY = groundHeightAt(-0.52, 1.48);
    const stool = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.085, 0.11, 6), mats.wood);
    stool.position.set(-0.52, stoolY + 0.04, 1.48);
    stool.castShadow = true;
    benchRaw.add(stool);

    const stackLogGeo = new THREE.CylinderGeometry(0.025, 0.025, 0.22, 5);
    stackLogGeo.rotateZ(Math.PI / 2);
    [0, 1, 2].forEach((k) => {
      const sLog = new THREE.Mesh(stackLogGeo, mats.wood);
      sLog.position.set(
        0.24,
        groundHeightAt(0.24, 1.66) + 0.024 + (k === 2 ? 0.038 : 0),
        1.64 + (k === 1 ? 0.055 : k === 2 ? 0.028 : 0),
      );
      sLog.rotation.y = 0.4;
      benchRaw.add(sLog);
    });

    // Stepping spur tying upper ridge fire cleanly into the east commons lane
    addFootpath(benchRaw, [
      [0.62, -1.06],
      [0.55, -0.65],
    ]);
    villageBuildPods.campfire.add(mergeGroupByMaterial(benchRaw, trackGeo));

    const hearthTender = createVillager(mats.villagerTunics[3]);
    hearthTender.group.position.set(-0.76, groundHeightAt(-0.76, 1.94), 1.94);
    villageBuildPods.campfire.add(hearthTender.group);
    pushInteractiveVillager(
      hearthTender,
      {
        ...hearthTender,
        mode: 'work',
        centerX: -0.76,
        centerZ: 1.94,
        radiusX: 0,
        radiusZ: 0,
        speed: 1.35,
        phase: 0.7,
        baseRotY: 1.05,
      },
      'village_commons',
      'Hearth Tender',
      'campfire',
    );
  }

  // Pod 3: Hunting Tents & Palisade Windbreak (with flutter-pivoted canvas tents, camp lantern, supplies, spur & scout)
  {
    const raw = new THREE.Group();
    const buildTent = (
      id: string,
      label: string,
      x: number,
      z: number,
      rotY: number,
      canvasMat: THREE.MeshStandardMaterial,
    ) => {
      const bounds = getFootprintGroundBounds(x, z, 0.44, 0.44, rotY);
      const baseY = bounds.minY - 0.04;

      // Ground pole stays anchored cleanly in static merged group
      const anchorGroup = new THREE.Group();
      anchorGroup.position.set(x, baseY, z);
      anchorGroup.rotation.y = rotY;
      const poleGeo = new THREE.CylinderGeometry(0.018, 0.02, 0.74, 5);
      poleGeo.translate(0, 0.37, 0);
      anchorGroup.add(new THREE.Mesh(poleGeo, mats.wood));
      raw.add(anchorGroup);

      // Canvas canopy stays in an unmerged pivot so tapping makes it flutter softly
      const tentPivot = new THREE.Group();
      tentPivot.position.set(x, baseY, z);
      tentPivot.rotation.y = rotY;
      const coneGeo = trackGeo(new THREE.ConeGeometry(0.5, 0.66, 6));
      coneGeo.translate(0, 0.31, 0);
      const body = new THREE.Mesh(coneGeo, canvasMat);
      body.castShadow = true;
      tentPivot.add(body);
      const rimTrim = new THREE.Mesh(
        trackGeo(new THREE.TorusGeometry(0.45, 0.022, 5, 6)),
        mats.tentCream,
      );
      rimTrim.rotation.x = Math.PI / 2;
      rimTrim.position.y = 0.045;
      tentPivot.add(rimTrim);
      const door = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.16, 0.24, 0.08)), mats.deerDark);
      door.position.set(0, 0.16, 0.36);
      door.rotation.x = -0.35;
      tentPivot.add(door);

      const tentIndex = tentActors.length;
      tentActors.push({ pivot: tentPivot, baseRotX: 0, baseRotZ: 0 });
      const tentHit = new THREE.Mesh(
        trackGeo(new THREE.CylinderGeometry(0.56, 0.62, 0.85, 7)),
        tapTargetMat,
      );
      tentHit.position.y = 0.38;
      tentPivot.add(tentHit);
      registerWorldTouch(tentHit, {
        id,
        kind: 'tent',
        label,
        worldX: x,
        worldY: baseY + 0.35,
        worldZ: z,
        moduleKey: 'village_commons',
        podId: 'hunting_tents',
        tentIndex,
      });

      villageBuildPods.hunting_tents.add(tentPivot);
    };
    buildTent('tent-peach', 'Scout Tent', -3.75, 1.55, 0.85, mats.tentPeach);
    buildTent('tent-cream', 'Canvas Pavilion', -4.75, 1.15, 1.25, mats.tentCream);

    // Hunting bow/drying rack + supply crate & lantern post
    const rx = -3.08;
    const rz = 0.98;
    const rackBounds = getFootprintGroundBounds(rx, rz, 0.2, 0.08, 0.6);
    const rack = new THREE.Group();
    rack.position.set(rx, rackBounds.minY - 0.02, rz);
    rack.rotation.y = 0.6;
    const postGeo = new THREE.CylinderGeometry(0.02, 0.024, 0.46, 5);
    [-0.18, 0.18].forEach((px) => {
      const p = new THREE.Mesh(postGeo, mats.wood);
      p.position.set(px, 0.21, 0);
      rack.add(p);
    });
    const bar = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.028, 0.028), mats.timberDark);
    bar.position.y = 0.38;
    rack.add(bar);
    const pelt = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.22, 0.03), mats.foxCoat);
    pelt.position.set(-0.04, 0.26, 0);
    rack.add(pelt);
    const quiver = new THREE.Mesh(new THREE.CylinderGeometry(0.034, 0.028, 0.19, 6), mats.deerDark);
    quiver.position.set(0.13, 0.22, 0.02);
    quiver.rotation.z = -0.22;
    rack.add(quiver);
    raw.add(rack);

    // Camp supply crate & warm path lantern post tying camp toward market square
    const supX = -4.18;
    const supZ = 1.38;
    const supY = groundHeightAt(supX, supZ) - 0.01;
    const campCrate = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.14, 0.16), mats.wood);
    campCrate.position.set(supX, supY + 0.07, supZ);
    campCrate.rotation.y = 0.4;
    campCrate.castShadow = true;
    raw.add(campCrate);

    const clx = -3.45;
    const clz = 1.18;
    const cly = groundHeightAt(clx, clz) - 0.01;
    const campLPost = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.022, 0.48, 5), mats.timberDark);
    campLPost.position.set(clx, cly + 0.24, clz);
    raw.add(campLPost);
    const campLOrb = new THREE.Mesh(new THREE.SphereGeometry(0.04, 6, 5), mats.lanternGlow);
    campLOrb.position.set(clx, cly + 0.5, clz);
    raw.add(campLOrb);

    // Log stake windbreak arc behind hunting camp
    const stakeGeo = new THREE.ConeGeometry(0.055, 0.48, 5);
    stakeGeo.translate(0, 0.18, 0);
    for (let i = 0; i < 12; i++) {
      const a = 2.68 + i * 0.026;
      const sx = Math.cos(a) * 5.22;
      const sz = Math.sin(a) * 5.22;
      const stake = new THREE.Mesh(stakeGeo, i % 2 === 0 ? mats.wood : mats.timberDark);
      stake.position.set(sx, groundHeightAt(sx, sz) - 0.03, sz);
      stake.castShadow = true;
      raw.add(stake);
    }

    // Spur path linking camp directly to western commons/market square
    addFootpath(raw, [
      [-3.52, 1.38],
      [-2.62, 1.05],
      [-1.78, 0.72],
    ]);

    villageBuildPods.hunting_tents.add(mergeGroupByMaterial(raw, trackGeo));

    const scout = createVillager(mats.villagerTunics[1]);
    villageBuildPods.hunting_tents.add(scout.group);
    pushInteractiveVillager(
      scout,
      {
        ...scout,
        mode: 'walk',
        centerX: -3.32,
        centerZ: 1.28,
        radiusX: 0.34,
        radiusZ: 0.22,
        speed: 0.58,
        phase: 1.8,
        baseRotY: 0,
      },
      'village_commons',
      'Island Scout',
      'hunting_tents',
    );
  }

  // Pod 4: Smithy & Anvil Yard (with chimney flue, bellows, ingot stack, smithy lantern, spur & blacksmith)
  {
    const ax = 3.25;
    const az = -1.65;
    const smithyRotY = -0.35;
    const bounds = getFootprintGroundBounds(ax, az, 0.48, 0.38, smithyRotY);
    const padTopY = bounds.maxY + 0.03;
    const padDepth = bounds.maxY - bounds.minY + 0.14;
    const raw = new THREE.Group();
    const smithy = new THREE.Group();
    smithy.position.set(ax, padTopY, az);
    smithy.rotation.y = smithyRotY;

    // Stone floor pad extending deep below minY so no downhill corner floats
    const pad = new THREE.Mesh(new THREE.BoxGeometry(0.94, padDepth, 0.74), mats.slateStone);
    pad.position.y = -padDepth * 0.5;
    pad.receiveShadow = true;
    smithy.add(pad);

    // Lean-to canopy posts & slate awning roof
    const sPostGeo = new THREE.CylinderGeometry(0.024, 0.028, 0.56, 5);
    [
      [-0.36, -0.26],
      [0.36, -0.26],
      [-0.36, 0.26],
      [0.36, 0.26],
    ].forEach(([px, pz]) => {
      const p = new THREE.Mesh(sPostGeo, mats.timberDark);
      p.position.set(px, 0.27, pz);
      p.castShadow = true;
      smithy.add(p);
    });
    const awning = new THREE.Mesh(new THREE.BoxGeometry(0.94, 0.05, 0.7), mats.roofLavender);
    awning.position.y = 0.55;
    awning.rotation.x = 0.12;
    awning.castShadow = true;
    smithy.add(awning);

    // Heavy wood stump + sculpted iron Anvil + heated bar on top
    const stump = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.13, 0.2, 7), mats.trunk);
    stump.position.set(-0.14, 0.11, 0.08);
    stump.castShadow = true;
    smithy.add(stump);

    const anvilFoot = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.05, 0.12), mats.ironDark);
    anvilFoot.position.set(-0.14, 0.23, 0.08);
    smithy.add(anvilFoot);
    const anvilWaist = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.07, 0.08), mats.ironDark);
    anvilWaist.position.set(-0.14, 0.29, 0.08);
    smithy.add(anvilWaist);
    const anvilTop = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.06, 0.11), mats.ironDark);
    anvilTop.position.set(-0.14, 0.34, 0.08);
    anvilTop.castShadow = true;
    smithy.add(anvilTop);
    const anvilHorn = new THREE.Mesh(new THREE.ConeGeometry(0.04, 0.12, 5), mats.ironDark);
    anvilHorn.rotation.z = Math.PI / 2;
    anvilHorn.position.set(-0.29, 0.34, 0.08);
    smithy.add(anvilHorn);
    const hotBar = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.02, 0.032), mats.ember);
    hotBar.position.set(-0.13, 0.38, 0.08);
    hotBar.rotation.y = 0.25;
    smithy.add(hotBar);

    // Stone coal forge hearth, glowing coals, tapered stone chimney hood & bellows
    const forgeBox = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.24, 0.28), mats.slateStone);
    forgeBox.position.set(0.22, 0.13, -0.08);
    forgeBox.castShadow = true;
    smithy.add(forgeBox);
    const chimneyHood = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.16, 0.42, 4), mats.slateStone);
    chimneyHood.rotation.y = Math.PI / 4;
    chimneyHood.position.set(0.22, 0.62, -0.1);
    chimneyHood.castShadow = true;
    smithy.add(chimneyHood);
    const bellows = new THREE.Mesh(new THREE.BoxGeometry(0.13, 0.07, 0.12), mats.wood);
    bellows.position.set(0.22, 0.12, 0.14);
    bellows.rotation.x = 0.22;
    smithy.add(bellows);
    const coalGlow = new THREE.Mesh(new THREE.SphereGeometry(0.09, 6, 5), mats.ember);
    coalGlow.scale.set(1.2, 0.45, 1.1);
    coalGlow.position.set(0.22, 0.25, -0.08);
    smithy.add(coalGlow);

    // Stacked brass & iron ingots + leaning tongs
    [0, 1].forEach((k) => {
      const ingot = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.035, 0.045), mats.brassMetal);
      ingot.position.set(0.04 + k * 0.06, 0.025, 0.24);
      smithy.add(ingot);
    });
    const smithLantern = new THREE.Mesh(new THREE.SphereGeometry(0.036, 6, 5), mats.lanternGlow);
    smithLantern.position.set(-0.36, 0.44, 0.29);
    smithy.add(smithLantern);

    // Quench bucket
    const bucket = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.06, 0.14, 7), mats.wood);
    bucket.position.set(-0.32, 0.08, -0.14);
    smithy.add(bucket);
    const qWater = new THREE.Mesh(new THREE.CylinderGeometry(0.058, 0.058, 0.02, 7), mats.water);
    qWater.position.set(-0.32, 0.145, -0.14);
    smithy.add(qWater);

    raw.add(smithy);
    const smithyBuilding = mergeGroupByMaterial(raw, trackGeo);
    villageBuildPods.anvil.add(smithyBuilding);
    const smithyBuildingIndex = buildingActors.length;
    buildingActors.push({ pivot: smithyBuilding, baseScaleY: 1 });

    // Connecting stone footpath spur back to the east village lane
    const smithPathRaw = new THREE.Group();
    addFootpath(smithPathRaw, [
      [2.82, -1.72],
      [2.32, -1.78],
      [1.85, -1.8],
    ]);
    villageBuildPods.anvil.add(mergeGroupByMaterial(smithPathRaw, trackGeo));

    // Forge flicker flame & chimney flue smoke coords positioned precisely over rotated smithy
    const cosS = Math.cos(smithyRotY);
    const sinS = Math.sin(smithyRotY);
    const flameWorldX = ax + 0.22 * cosS + -0.08 * sinS;
    const flameWorldZ = az - 0.22 * sinS + -0.08 * cosS;
    const flueWorldX = ax + 0.22 * cosS + -0.1 * sinS;
    const flueWorldZ = az - 0.22 * sinS + -0.1 * cosS;

    const smithyHit = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(1.08, 0.92, 0.88)),
      tapTargetMat,
    );
    smithyHit.position.set(ax, padTopY + 0.35, az);
    smithyHit.rotation.y = smithyRotY;
    villageBuildPods.anvil.add(smithyHit);
    registerWorldTouch(smithyHit, {
      id: 'smithy-anvil',
      kind: 'anvil',
      label: 'Smithy & Forge',
      worldX: flueWorldX,
      worldY: padTopY + 0.86,
      worldZ: flueWorldZ,
      moduleKey: 'village_commons',
      podId: 'anvil',
      buildingIndex: smithyBuildingIndex,
    });

    const forgeFlameOuter = new THREE.Mesh(
      trackGeo(new THREE.ConeGeometry(0.065, 0.18, 6)),
      mats.flameOuter,
    );
    forgeFlameOuter.position.set(flameWorldX, padTopY + 0.33, flameWorldZ);
    villageBuildPods.anvil.add(forgeFlameOuter);
    const forgeFlameInner = new THREE.Mesh(
      trackGeo(new THREE.ConeGeometry(0.036, 0.11, 6)),
      mats.flameInner,
    );
    forgeFlameInner.position.set(flameWorldX, padTopY + 0.31, flameWorldZ);
    villageBuildPods.anvil.add(forgeFlameInner);
    const forgeGlowMat = new THREE.SpriteMaterial({
      map: mats.glowHaloTexture,
      color: 0xff9248,
      transparent: true,
      opacity: 0.28,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    localMaterials.push(forgeGlowMat);
    const forgeGlowSprite = new THREE.Sprite(forgeGlowMat);
    forgeGlowSprite.position.set(flameWorldX, padTopY + 0.41, flameWorldZ);
    forgeGlowSprite.scale.setScalar(0.8);
    villageBuildPods.anvil.add(forgeGlowSprite);

    flames.push({
      outer: forgeFlameOuter,
      inner: forgeFlameInner,
      glowSprite: forgeGlowSprite,
      glowMat: forgeGlowMat,
      lightPos: new THREE.Vector3(flameWorldX, padTopY + 0.45, flameWorldZ),
      lightColor: 0xff8b45,
      lightDistance: 4.5,
      isBeacon: false,
      smokePuffs: [],
      moduleKey: 'village_commons',
      podId: 'anvil',
    });

    const smith = createVillager(mats.villagerTunics[4]);
    smith.group.position.set(2.94, groundHeightAt(2.94, -1.42), -1.42);
    villageBuildPods.anvil.add(smith.group);
    pushInteractiveVillager(
      smith,
      {
        ...smith,
        mode: 'work',
        centerX: 2.94,
        centerZ: -1.42,
        radiusX: 0,
        radiusZ: 0,
        speed: 2.35,
        phase: 0.4,
        baseRotY: 1.9,
      },
      'village_commons',
      'Blacksmith',
      'anvil',
    );
  }

  // Pod 5: Timber Stable & Paddock (with enclosed side rails, hitching lantern, saddle drape, spur & stablehand)
  {
    const sx = 4.55;
    const sz = -0.1;
    const sRotY = -0.72;
    const bounds = getFootprintGroundBounds(sx, sz, 0.58, 0.56, sRotY);
    const padTopY = bounds.maxY + 0.03;
    const padDepth = bounds.maxY - bounds.minY + 0.16;
    const raw = new THREE.Group();
    const stable = new THREE.Group();
    stable.position.set(sx, padTopY, sz);
    stable.rotation.y = sRotY;

    const sBase = new THREE.Mesh(new THREE.BoxGeometry(1.08, padDepth, 0.8), mats.pathStone);
    sBase.position.y = -padDepth * 0.5;
    sBase.receiveShadow = true;
    stable.add(sBase);

    const backWall = new THREE.Mesh(new THREE.BoxGeometry(0.96, 0.48, 0.08), mats.wood);
    backWall.position.set(0, 0.24, -0.32);
    backWall.castShadow = true;
    stable.add(backWall);

    const sideWallGeo = new THREE.BoxGeometry(0.08, 0.46, 0.68);
    [-0.44, 0.44].forEach((wx) => {
      const sw = new THREE.Mesh(sideWallGeo, mats.wood);
      sw.position.set(wx, 0.23, 0);
      sw.castShadow = true;
      stable.add(sw);
    });
    const centerPost = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.48, 0.07), mats.timberDark);
    centerPost.position.set(0, 0.24, 0.31);
    stable.add(centerPost);

    // Timber crossbeam & loft hatch trim
    const loftBeam = new THREE.Mesh(new THREE.BoxGeometry(0.98, 0.05, 0.06), mats.timberDark);
    loftBeam.position.set(0, 0.47, 0.33);
    stable.add(loftBeam);
    const loftWindow = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.14, 0.05), mats.deerDark);
    loftWindow.position.set(0, 0.56, 0.22);
    stable.add(loftWindow);

    // Pitched barn roof
    const rLeft = new THREE.Mesh(new THREE.BoxGeometry(1.12, 0.06, 0.54), mats.roofTerracotta);
    rLeft.position.set(0, 0.58, -0.18);
    rLeft.rotation.x = -0.45;
    rLeft.castShadow = true;
    stable.add(rLeft);
    const rRight = new THREE.Mesh(new THREE.BoxGeometry(1.12, 0.06, 0.54), mats.roofTerracotta);
    rRight.position.set(0, 0.58, 0.18);
    rRight.rotation.x = 0.45;
    rRight.castShadow = true;
    stable.add(rRight);

    // Golden hay bales + water trough + feed barrel inside paddock
    const hayGeo = new THREE.BoxGeometry(0.24, 0.16, 0.18);
    [
      [-0.22, 0.08, 0.02],
      [0.2, 0.08, -0.05],
      [0.24, 0.22, -0.08],
    ].forEach(([hx, hy, hz]) => {
      const h = new THREE.Mesh(hayGeo, mats.wheatGold);
      h.position.set(hx, hy, hz);
      h.castShadow = true;
      stable.add(h);
    });

    const troughDepth = padDepth;
    const trough = new THREE.Mesh(new THREE.BoxGeometry(0.32, troughDepth, 0.14), mats.timberDark);
    trough.position.set(-0.24, 0.1 - troughDepth * 0.5, 0.48);
    stable.add(trough);
    const troughWater = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.02, 0.09), mats.water);
    troughWater.position.set(-0.24, 0.105, 0.48);
    stable.add(troughWater);

    const oatBarrel = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.072, 0.16, 7), mats.palmTrunk);
    oatBarrel.position.set(0.3, 0.08, 0.42);
    oatBarrel.castShadow = true;
    stable.add(oatBarrel);

    // Paddock fence rails out front + side enclosure rails + hitching lantern
    const fPostH = 0.24 + padDepth;
    const fPostGeo = new THREE.CylinderGeometry(0.02, 0.024, fPostH, 5);
    [
      [-0.46, 0.65],
      [0.0, 0.72],
      [0.46, 0.65],
    ].forEach(([fx, fz]) => {
      const fp = new THREE.Mesh(fPostGeo, mats.wood);
      fp.position.set(fx, 0.24 - fPostH * 0.5, fz);
      stable.add(fp);
    });
    const railL = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.025, 0.025), mats.wood);
    railL.position.set(-0.23, 0.18, 0.685);
    railL.rotation.y = -0.15;
    stable.add(railL);
    const railR = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.025, 0.025), mats.wood);
    railR.position.set(0.23, 0.18, 0.685);
    railR.rotation.y = 0.15;
    stable.add(railR);

    [-0.46, 0.46].forEach((sideX) => {
      const sideRail = new THREE.Mesh(new THREE.BoxGeometry(0.025, 0.025, 0.36), mats.wood);
      sideRail.position.set(sideX, 0.18, 0.48);
      stable.add(sideRail);
    });
    const saddleBlanket = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.06, 0.05), mats.roofTerracotta);
    saddleBlanket.position.set(0.22, 0.18, 0.685);
    saddleBlanket.rotation.y = 0.15;
    stable.add(saddleBlanket);

    const stableLantern = new THREE.Mesh(new THREE.SphereGeometry(0.038, 6, 5), mats.lanternGlow);
    stableLantern.position.set(0.47, 0.46, 0.32);
    stable.add(stableLantern);

    stable.position.set(0, 0, 0);
    stable.rotation.y = 0;
    const stableBuilding = mergeGroupByMaterial(stable, trackGeo);
    stableBuilding.position.set(sx, padTopY, sz);
    stableBuilding.rotation.y = sRotY;
    villageBuildPods.stable.add(stableBuilding);
    const stableBuildingIndex = buildingActors.length;
    buildingActors.push({ pivot: stableBuilding, baseScaleY: 1 });

    const stableHit = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(1.22, 0.92, 1.08)),
      tapTargetMat,
    );
    stableHit.position.set(0, 0.34, 0.12);
    stableBuilding.add(stableHit);
    registerWorldTouch(stableHit, {
      id: 'timber-stable',
      kind: 'building',
      label: 'Timber Stable',
      worldX: sx,
      worldY: padTopY + 0.45,
      worldZ: sz,
      moduleKey: 'village_commons',
      podId: 'stable',
      buildingIndex: stableBuildingIndex,
    });

    // Connecting spur trail back toward smithy & east cottage lane
    addFootpath(raw, [
      [4.05, 0.22],
      [3.78, -0.78],
      [3.38, -1.35],
    ]);
    villageBuildPods.stable.add(mergeGroupByMaterial(raw, trackGeo));

    const groom = createVillager(mats.villagerTunics[0]);
    villageBuildPods.stable.add(groom.group);
    pushInteractiveVillager(
      groom,
      {
        ...groom,
        mode: 'walk',
        centerX: 3.96,
        centerZ: 0.34,
        radiusX: 0.28,
        radiusZ: 0.24,
        speed: 0.56,
        phase: 2.7,
        baseRotY: 0,
      },
      'village_commons',
      'Stablehand',
      'stable',
    );
  }

  // Pod 6: Market Stall & Stone Draw-Well (with well winch & bucket, striped stall wares, lantern, apron & merchant)
  {
    const raw = new THREE.Group();
    const wx = -1.45;
    const wz = 1.55;
    const wBounds = getFootprintGroundBounds(wx, wz, 0.3, 0.3);
    const wellTopY = wBounds.maxY + 0.02;
    const wellH = wBounds.maxY - wBounds.minY + 0.34;
    const well = new THREE.Group();
    well.position.set(wx, wellTopY, wz);
    const wellBase = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.31, wellH, 9), mats.slateStone);
    wellBase.position.y = 0.26 - wellH * 0.5;
    wellBase.castShadow = true;
    well.add(wellBase);
    const wellWater = new THREE.Mesh(new THREE.CylinderGeometry(0.21, 0.21, 0.04, 9), mats.water);
    wellWater.position.y = 0.22;
    well.add(wellWater);
    const postGeo = new THREE.CylinderGeometry(0.022, 0.024, 0.42, 5);
    [-0.22, 0.22].forEach((px) => {
      const p = new THREE.Mesh(postGeo, mats.wood);
      p.position.set(px, 0.42, 0);
      well.add(p);
    });
    // Wooden winch crossbar, rope & suspended oak bucket
    const winchBar = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.46, 6), mats.timberDark);
    winchBar.rotation.z = Math.PI / 2;
    winchBar.position.y = 0.52;
    well.add(winchBar);
    const wellRope = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, 0.2, 5), mats.roofThatch);
    wellRope.position.y = 0.42;
    well.add(wellRope);
    const wellBucket = new THREE.Mesh(new THREE.CylinderGeometry(0.042, 0.036, 0.075, 6), mats.wood);
    wellBucket.position.y = 0.32;
    well.add(wellBucket);
    const wellRoof = new THREE.Mesh(new THREE.ConeGeometry(0.36, 0.24, 4), mats.roofThatch);
    wellRoof.position.y = 0.7;
    wellRoof.rotation.y = Math.PI / 4;
    wellRoof.castShadow = true;
    well.add(wellRoof);
    raw.add(well);

    const stX = -1.78;
    const stZ = 0.68;
    const stRot = 0.28;
    const stBounds = getFootprintGroundBounds(stX, stZ, 0.36, 0.22, stRot);
    const stTopY = stBounds.maxY + 0.02;
    const stPadH = stBounds.maxY - stBounds.minY + 0.1;
    const stall = new THREE.Group();
    stall.position.set(stX, stTopY, stZ);
    stall.rotation.y = stRot;
    const stPlinth = new THREE.Mesh(new THREE.BoxGeometry(0.76, stPadH, 0.44), mats.pathStone);
    stPlinth.position.y = -stPadH * 0.5;
    stPlinth.receiveShadow = true;
    stall.add(stPlinth);
    const counter = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.22, 0.34), mats.wood);
    counter.position.y = 0.11;
    stall.add(counter);
    const sPostGeo = new THREE.CylinderGeometry(0.018, 0.02, 0.5, 5);
    [
      [-0.27, -0.14],
      [0.27, -0.14],
      [-0.27, 0.14],
      [0.27, 0.14],
    ].forEach(([px, pz]) => {
      const p = new THREE.Mesh(sPostGeo, mats.wood);
      p.position.set(px, 0.25, pz);
      stall.add(p);
    });
    const awning = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(0.72, 0.04, 0.46)),
      mats.tentPeach,
    );
    awning.castShadow = true;

    const awningPivot = new THREE.Group();
    awningPivot.position.set(0, 0.5, 0);
    awningPivot.rotation.x = 0.14;
    awningPivot.add(awning);
    const stripeGeo = trackGeo(new THREE.BoxGeometry(0.08, 0.044, 0.465));
    [-0.2, 0, 0.2].forEach((axStripe) => {
      const stripe = new THREE.Mesh(stripeGeo, mats.tentCream);
      stripe.position.set(axStripe, 0.002, 0);
      awningPivot.add(stripe);
    });
    const awningAnchor = new THREE.Group();
    awningAnchor.position.set(stX, stTopY, stZ);
    awningAnchor.rotation.y = stRot;
    awningAnchor.add(awningPivot);
    villageBuildPods.market_stall.add(awningAnchor);

    const stallTentIndex = tentActors.length;
    tentActors.push({ pivot: awningPivot, baseRotX: 0.14, baseRotZ: 0 });
    const stallAwningHit = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(0.88, 0.65, 0.62)),
      tapTargetMat,
    );
    stallAwningHit.position.set(0, -0.14, 0);
    awningPivot.add(stallAwningHit);
    registerWorldTouch(stallAwningHit, {
      id: 'market-awning',
      kind: 'tent',
      label: 'Market Awning',
      worldX: stX,
      worldY: stTopY + 0.52,
      worldZ: stZ,
      moduleKey: 'village_commons',
      podId: 'market_stall',
      tentIndex: stallTentIndex,
    });

    const basketA = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.052, 0.06, 6), mats.reedBrown);
    basketA.position.set(-0.18, 0.24, 0.04);
    stall.add(basketA);
    const produceA = new THREE.Mesh(new THREE.SphereGeometry(0.036, 5, 4), mats.flowerColors[0]);
    produceA.position.set(-0.18, 0.275, 0.04);
    stall.add(produceA);
    const basketB = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.052, 0.06, 6), mats.reedBrown);
    basketB.position.set(0.0, 0.24, 0.05);
    stall.add(basketB);
    const produceB = new THREE.Mesh(new THREE.SphereGeometry(0.038, 5, 4), mats.wheatGold);
    produceB.position.set(0.0, 0.275, 0.05);
    stall.add(produceB);
    const spiceJar = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.04, 0.085, 6), mats.roofLavender);
    spiceJar.position.set(0.18, 0.26, 0.02);
    stall.add(spiceJar);

    const stallLantern = new THREE.Mesh(new THREE.SphereGeometry(0.036, 6, 5), mats.lanternGlow);
    stallLantern.position.set(0.28, 0.44, 0.18);
    stall.add(stallLantern);

    const crate = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.14, 0.16), mats.palmTrunk);
    crate.position.set(0.36, 0.07 - stPadH * 0.15, 0.05);
    stall.add(crate);
    raw.add(stall);

    // Connecting market square pavers between stall and draw-well
    addFootpath(raw, [
      [-1.72, 0.92],
      [-1.56, 1.24],
      [-1.45, 1.32],
    ]);
    villageBuildPods.market_stall.add(mergeGroupByMaterial(raw, trackGeo));

    const wellHit = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(0.4, 0.42, 0.85, 8)),
      tapTargetMat,
    );
    wellHit.position.set(wx, wellTopY + 0.36, wz);
    villageBuildPods.market_stall.add(wellHit);
    registerWorldTouch(wellHit, {
      id: 'stone-well',
      kind: 'water',
      label: 'Draw-Well',
      worldX: wx,
      worldY: wellTopY + 0.32,
      worldZ: wz,
      moduleKey: 'village_commons',
      podId: 'market_stall',
    });

    const vendor = createVillager(mats.villagerTunics[2]);
    vendor.group.position.set(-1.66, groundHeightAt(-1.66, 0.96), 0.96);
    villageBuildPods.market_stall.add(vendor.group);
    pushInteractiveVillager(
      vendor,
      {
        ...vendor,
        mode: 'work',
        centerX: -1.66,
        centerZ: 0.96,
        radiusX: 0,
        radiusZ: 0,
        speed: 1.55,
        phase: 1.1,
        baseRotY: 0.35,
      },
      'village_commons',
      'Market Merchant',
      'market_stall',
    );
  }

  // Pod 7: Reed Pier, Moored Boat & Stilt Hut (with mooring bollards, harbor lantern, access steps, drying rack, spurs & fisher)
  {
    const raw = new THREE.Group();
    const lagoonY = groundHeightAt(1.65, 0.85) + 0.07;

    const pier = new THREE.Group();
    pier.position.set(1.05, lagoonY + 0.06, 0.72);
    pier.rotation.y = 1.25;
    const deck = new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.05, 1.35), mats.wood);
    deck.position.z = 0.52;
    deck.castShadow = true;
    pier.add(deck);
    const pilingGeo = new THREE.CylinderGeometry(0.032, 0.036, 0.54, 6);
    [-0.18, 0.18].forEach((px) => {
      [0.1, 0.6, 1.1].forEach((pz) => {
        const pil = new THREE.Mesh(pilingGeo, mats.timberDark);
        pil.position.set(px, -0.15, pz);
        pier.add(pil);
      });
    });
    // Coiled mooring rope & harbor lantern post at pier end
    const ropeCoil = new THREE.Mesh(new THREE.TorusGeometry(0.044, 0.014, 5, 8), mats.roofThatch);
    ropeCoil.rotation.x = Math.PI / 2;
    ropeCoil.position.set(-0.18, 0.04, 1.1);
    pier.add(ropeCoil);
    const pierLPost = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.022, 0.44, 5), mats.timberDark);
    pierLPost.position.set(0.18, 0.24, 1.1);
    pier.add(pierLPost);
    const pierLOrb = new THREE.Mesh(new THREE.SphereGeometry(0.038, 6, 5), mats.lanternGlow);
    pierLOrb.position.set(0.18, 0.48, 1.1);
    pier.add(pierLOrb);
    const fishCreel = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.055, 0.11, 7), mats.reedBrown);
    fishCreel.position.set(-0.08, 0.08, 0.36);
    pier.add(fishCreel);
    raw.add(pier);

    const hx = -0.95;
    const hz = 3.05;
    const hRot = 0.85;
    const hBounds = getFootprintGroundBounds(hx, hz, 0.38, 0.34, hRot);
    const stiltBottomY = hBounds.minY - 0.1;
    const floorY = hBounds.maxY + 0.2;
    const stiltLen = floorY - stiltBottomY;
    const hut = new THREE.Group();
    hut.position.set(hx, floorY, hz);
    hut.rotation.y = hRot;
    const stiltGeo = new THREE.CylinderGeometry(0.028, 0.032, stiltLen, 5);
    [
      [-0.28, -0.25],
      [0.28, -0.25],
      [-0.28, 0.25],
      [0.28, 0.25],
    ].forEach(([sx, sz]) => {
      const st = new THREE.Mesh(stiltGeo, mats.timberDark);
      st.position.set(sx, -stiltLen * 0.5, sz);
      hut.add(st);
    });
    const floor = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.05, 0.68), mats.wood);
    floor.position.y = 0;
    hut.add(floor);
    // Wooden entry steps down from stilt porch
    const stepA = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.04, 0.12), mats.palmTrunk);
    stepA.position.set(0, -0.09, 0.4);
    hut.add(stepA);
    const stepB = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.04, 0.12), mats.palmTrunk);
    stepB.position.set(0, -0.18, 0.49);
    hut.add(stepB);

    const walls = new THREE.Mesh(new THREE.BoxGeometry(0.64, 0.42, 0.56), mats.cottageWallCream);
    walls.position.y = 0.23;
    walls.castShadow = true;
    hut.add(walls);
    const roof = new THREE.Mesh(new THREE.ConeGeometry(0.56, 0.42, 4), mats.roofThatch);
    roof.position.y = 0.64;
    roof.rotation.y = Math.PI / 4;
    roof.castShadow = true;
    hut.add(roof);
    const win = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.14, 0.05), mats.windowLit);
    win.position.set(0, 0.25, 0.28);
    hut.add(win);
    const oar = new THREE.Mesh(new THREE.BoxGeometry(0.035, 0.46, 0.02), mats.palmTrunk);
    oar.position.set(0.35, 0.2, 0.24);
    oar.rotation.z = -0.18;
    hut.add(oar);
    hut.position.set(0, 0, 0);
    hut.rotation.y = 0;
    const stiltHut = mergeGroupByMaterial(hut, trackGeo);
    stiltHut.position.set(hx, floorY, hz);
    stiltHut.rotation.y = hRot;
    villageBuildPods.reed_docks.add(stiltHut);
    const hutBuildingIndex = buildingActors.length;
    buildingActors.push({ pivot: stiltHut, baseScaleY: 1 });

    const stiltHit = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(0.9, 1.05, 0.85)),
      tapTargetMat,
    );
    stiltHit.position.set(0, 0.32, 0);
    stiltHut.add(stiltHit);
    registerWorldTouch(stiltHit, {
      id: 'stilt-hut',
      kind: 'building',
      label: 'Lagoon Stilt Hut',
      worldX: hx,
      worldY: floorY + 0.45,
      worldZ: hz,
      moduleKey: 'village_commons',
      podId: 'reed_docks',
      buildingIndex: hutBuildingIndex,
    });

    // Stepping spurs linking pier & stilt hut cleanly back to the commons hearth
    addFootpath(raw, [
      [0.42, 0.98],
      [-0.02, 1.3],
      [-0.35, 1.5],
    ]);
    addFootpath(raw, [
      [-0.78, 2.52],
      [-0.55, 2.15],
      [-0.35, 1.85],
    ]);
    villageBuildPods.reed_docks.add(mergeGroupByMaterial(raw, trackGeo));

    const boat = new THREE.Group();
    boat.position.set(1.92, lagoonY + 0.02, 1.32);
    boat.rotation.y = 1.1;
    const hull = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.24, 0.09, 0.56)), mats.wood);
    hull.castShadow = true;
    boat.add(hull);
    const bench = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.22, 0.03, 0.09)), mats.palmTrunk);
    bench.position.y = 0.05;
    boat.add(bench);
    const boatHit = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(0.55, 0.45, 0.8)),
      tapTargetMat,
    );
    boatHit.position.y = 0.14;
    boat.add(boatHit);
    registerWorldTouch(boatHit, {
      id: 'lagoon-boat',
      kind: 'water',
      label: 'Moored Skiff',
      worldX: 1.92,
      worldY: lagoonY + 0.12,
      worldZ: 1.32,
      moduleKey: 'village_commons',
      podId: 'reed_docks',
    });
    villageBuildPods.reed_docks.add(boat);
    floatingBoats.push({
      mesh: boat,
      baseY: lagoonY + 0.02,
      orbit: false,
      phase: 0.4,
      podId: 'reed_docks',
    });

    const angler = createVillager(mats.villagerTunics[5]);
    villageBuildPods.reed_docks.add(angler.group);
    pushInteractiveVillager(
      angler,
      {
        ...angler,
        mode: 'walk',
        centerX: 0.1,
        centerZ: 1.95,
        radiusX: 0.34,
        radiusZ: 0.32,
        speed: 0.52,
        phase: 3.4,
        baseRotY: 0,
      },
      'village_commons',
      'Lagoon Angler',
      'reed_docks',
    );
  }

  // Pod 8: Herb Terraces (with layered blooms, trellis arch, rainwater barrel, clay pots, spur & herbalist)
  {
    const raw = new THREE.Group();
    const sproutSphereGeo = new THREE.SphereGeometry(0.055, 5, 4);
    [
      { x: -2.75, z: 0.42, ry: 0.35, withTrellis: false },
      { x: -2.35, z: -0.38, ry: 0.35, withTrellis: true },
    ].forEach((hb, bIdx) => {
      const bounds = getFootprintGroundBounds(hb.x, hb.z, 0.38, 0.23, hb.ry);
      const bedTopY = bounds.maxY + 0.1;
      const bedH = bounds.maxY - bounds.minY + 0.18;
      const bed = new THREE.Group();
      bed.position.set(hb.x, bedTopY, hb.z);
      bed.rotation.y = hb.ry;
      const box = new THREE.Mesh(new THREE.BoxGeometry(0.75, bedH, 0.44), mats.wood);
      box.position.y = -bedH * 0.5;
      box.castShadow = true;
      bed.add(box);
      const earth = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.04, 0.38), mats.plowedSoil);
      earth.position.y = -0.01;
      bed.add(earth);
      for (let k = -2; k <= 2; k++) {
        const tuft = new THREE.Mesh(sproutSphereGeo, k % 2 === 0 ? mats.leafMint : mats.leafSage);
        tuft.scale.set(1.15, 0.95 + (Math.abs(k) % 2) * 0.35, 1.05);
        tuft.position.set(k * 0.125, 0.035, (k % 2) * 0.075 - 0.035);
        bed.add(tuft);
        if ((k + bIdx) % 2 === 0) {
          const herbBloom = new THREE.Mesh(
            new THREE.SphereGeometry(0.026, 5, 4),
            k === 0 ? mats.heatherBloom : mats.flowerColors[(k + 2 + bIdx) % mats.flowerColors.length],
          );
          herbBloom.position.set(k * 0.125, 0.09, (k % 2) * 0.075 - 0.035);
          bed.add(herbBloom);
        }
      }
      if (hb.withTrellis) {
        [-0.31, 0.31].forEach((tx) => {
          const post = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.016, 0.42, 5), mats.timberDark);
          post.position.set(tx, 0.19, 0);
          bed.add(post);
        });
        const topBar = new THREE.Mesh(new THREE.BoxGeometry(0.66, 0.026, 0.03), mats.timberDark);
        topBar.position.set(0, 0.39, 0);
        bed.add(topBar);
        [-0.14, 0.12].forEach((vx) => {
          const vine = new THREE.Mesh(new THREE.SphereGeometry(0.042, 5, 4), mats.leafMint);
          vine.position.set(vx, 0.41, 0);
          bed.add(vine);
        });
      }
      // Terracotta herb pot sitting beside each planter edge
      const pot = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.034, 0.08, 6), mats.roofTerracotta);
      pot.position.set(0.44, -0.02, 0.12);
      bed.add(pot);
      raw.add(bed);
    });

    // Rainwater barrel & dipping stone between both herb beds
    const brX = -2.56;
    const brZ = 0.03;
    const brY = groundHeightAt(brX, brZ) - 0.008;
    const rainBarrel = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.095, 0.19, 7), mats.wood);
    rainBarrel.position.set(brX, brY + 0.095, brZ);
    rainBarrel.castShadow = true;
    raw.add(rainBarrel);
    const barrelWater = new THREE.Mesh(new THREE.CylinderGeometry(0.072, 0.072, 0.02, 7), mats.water);
    barrelWater.position.set(brX, brY + 0.185, brZ);
    raw.add(barrelWater);

    // Stepping garden path connecting herb beds into the market & commons square
    addFootpath(raw, [
      [-2.38, 0.22],
      [-2.05, 0.46],
      [-1.78, 0.68],
      [-1.42, 0.72],
    ]);
    const herbsMerged = mergeGroupByMaterial(raw, trackGeo);
    villageBuildPods.herb_gardens.add(herbsMerged);

    const herbHit = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(1.05, 0.72, 1.28)),
      tapTargetMat,
    );
    herbHit.position.set(-2.54, groundHeightAt(-2.54, 0.02) + 0.24, 0.02);
    villageBuildPods.herb_gardens.add(herbHit);
    registerWorldTouch(herbHit, {
      id: 'herb-terraces',
      kind: 'building',
      label: 'Herb Terraces',
      worldX: -2.54,
      worldY: groundHeightAt(-2.54, 0.02) + 0.28,
      worldZ: 0.02,
      moduleKey: 'village_commons',
      podId: 'herb_gardens',
    });

    const herbalist = createVillager(mats.villagerTunics[0]);
    herbalist.group.position.set(-2.28, groundHeightAt(-2.28, 0.12), 0.12);
    villageBuildPods.herb_gardens.add(herbalist.group);
    pushInteractiveVillager(
      herbalist,
      {
        ...herbalist,
        mode: 'work',
        centerX: -2.28,
        centerZ: 0.12,
        radiusX: 0,
        radiusZ: 0,
        speed: 1.25,
        phase: 2.1,
        baseRotY: -1.45,
      },
      'village_commons',
      'Herbalist',
      'herb_gardens',
    );
  }

  // Pod 9: Bell Tower (stone & timber belfry with 3 glowing bronze bells)
  {
    const bx = 0.42;
    const bz = -2.96;
    const bRot = 0.2;
    const bounds = getFootprintGroundBounds(bx, bz, 0.42, 0.42, bRot);
    const topY = bounds.maxY + 0.03;
    const plinthH = bounds.maxY - bounds.minY + 0.16;

    const towerRoot = new THREE.Group();
    towerRoot.position.set(bx, topY, bz);
    towerRoot.rotation.y = bRot;

    const staticRaw = new THREE.Group();
    const plinth = new THREE.Mesh(new THREE.BoxGeometry(0.76, plinthH, 0.76), mats.pathStone);
    plinth.position.y = -plinthH * 0.5;
    plinth.receiveShadow = true;
    staticRaw.add(plinth);

    const step = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.12, 0.62), mats.slateStone);
    step.position.y = 0.06;
    step.castShadow = true;
    step.receiveShadow = true;
    staticRaw.add(step);

    // Tapered stone shaft
    const shaft = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.92, 0.46), mats.cottageWallCream);
    shaft.position.y = 0.58;
    shaft.castShadow = true;
    shaft.receiveShadow = true;
    staticRaw.add(shaft);

    // Timber belt cornice & arched door
    const collar = new THREE.Mesh(new THREE.BoxGeometry(0.54, 0.07, 0.54), mats.timberDark);
    collar.position.y = 1.05;
    staticRaw.add(collar);

    const door = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.28, 0.05), mats.wood);
    door.position.set(0, 0.22, 0.22);
    staticRaw.add(door);

    const slit = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.18, 0.05), mats.windowLit);
    slit.position.set(0, 0.72, 0.22);
    staticRaw.add(slit);

    // Open timber belfry frame (4 corner posts + crossbeam yoke + pitched roof)
    const belfryPostGeo = new THREE.CylinderGeometry(0.028, 0.032, 0.52, 6);
    [
      [-0.18, -0.18],
      [0.18, -0.18],
      [-0.18, 0.18],
      [0.18, 0.18],
    ].forEach(([px, pz]) => {
      const p = new THREE.Mesh(belfryPostGeo, mats.timberDark);
      p.position.set(px, 1.33, pz);
      p.castShadow = true;
      staticRaw.add(p);
    });

    const yokeBar = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.045, 0.06), mats.wood);
    yokeBar.position.set(0, 1.48, 0);
    staticRaw.add(yokeBar);

    const roof = new THREE.Mesh(new THREE.ConeGeometry(0.42, 0.4, 4), mats.roofLavender);
    roof.position.y = 1.78;
    roof.rotation.y = Math.PI / 4;
    roof.castShadow = true;
    staticRaw.add(roof);

    const finial = new THREE.Mesh(new THREE.SphereGeometry(0.045, 6, 5), mats.bellBronzeGlow);
    finial.position.y = 1.99;
    staticRaw.add(finial);

    towerRoot.add(mergeGroupByMaterial(staticRaw, trackGeo));

    // Three animated glowing bronze bells suspended on the crossbeam
    const bellGeo = trackGeo(new THREE.ConeGeometry(0.068, 0.14, 8));
    bellGeo.translate(0, -0.07, 0);
    const clapperGeo = trackGeo(new THREE.SphereGeometry(0.022, 5, 4));
    const bells: BellTowerAnim['bells'] = [];
    [
      { x: -0.11, scale: 0.88, phase: 0.0 },
      { x: 0.0, scale: 1.08, phase: 0.9 },
      { x: 0.11, scale: 0.84, phase: 1.7 },
    ].forEach((bs) => {
      const pivot = new THREE.Group();
      pivot.position.set(bs.x, 1.46, 0);
      pivot.scale.setScalar(bs.scale);
      const bellMesh = new THREE.Mesh(bellGeo, mats.bellBronzeGlow);
      bellMesh.castShadow = true;
      pivot.add(bellMesh);
      const clapper = new THREE.Mesh(clapperGeo, mats.brassMetal);
      clapper.position.y = -0.135;
      pivot.add(clapper);
      towerRoot.add(pivot);
      bells.push({ pivot, phase: bs.phase });
    });

    const glowMat = new THREE.SpriteMaterial({
      map: mats.glowHaloTexture,
      color: 0xffd57e,
      transparent: true,
      opacity: 0.26,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    localMaterials.push(glowMat);
    const glowSprite = new THREE.Sprite(glowMat);
    glowSprite.position.set(0, 1.38, 0);
    glowSprite.scale.setScalar(1.05);
    towerRoot.add(glowSprite);

    bellTowerAnim = { bells, glowSprite, glowMat };
    const bellPodIndex = buildingActors.length;
    buildingActors.push({ pivot: towerRoot, baseScaleY: 1 });
    const podBellHit = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(0.55, 0.62, 2.1, 8)),
      tapTargetMat,
    );
    podBellHit.position.set(0, 1.0, 0);
    towerRoot.add(podBellHit);
    registerWorldTouch(podBellHit, {
      id: 'village-bell-tower',
      kind: 'bell',
      label: 'Bell Tower',
      worldX: bx,
      worldY: topY + 1.45,
      worldZ: bz,
      moduleKey: 'village_commons',
      podId: 'bell_tower',
      buildingIndex: bellPodIndex,
      bellKind: 'pod',
    });
    villageBuildPods.bell_tower.add(towerRoot);
  }

  // Pod 10: Moss Library (low ivy-covered stone reading sanctuary with open alcoves)
  {
    const lx = -2.15;
    const lz = 3.78;
    const lRot = 0.42;
    const bounds = getFootprintGroundBounds(lx, lz, 0.56, 0.48, lRot);
    const topY = bounds.maxY + 0.03;
    const plinthH = bounds.maxY - bounds.minY + 0.16;

    const raw = new THREE.Group();
    const lib = new THREE.Group();
    lib.position.set(lx, topY, lz);
    lib.rotation.y = lRot;

    const stoneTerrace = new THREE.Mesh(new THREE.BoxGeometry(1.12, plinthH, 0.88), mats.pathStone);
    stoneTerrace.position.y = -plinthH * 0.5;
    stoneTerrace.receiveShadow = true;
    lib.add(stoneTerrace);

    const floorFlag = new THREE.Mesh(new THREE.BoxGeometry(0.98, 0.06, 0.74), mats.slateStone);
    floorFlag.position.y = 0.03;
    floorFlag.receiveShadow = true;
    lib.add(floorFlag);

    // Back masonry sanctuary wall & corner pillars forming 3 open reading alcoves
    const backWall = new THREE.Mesh(new THREE.BoxGeometry(0.88, 0.42, 0.12), mats.cottageWallCream);
    backWall.position.set(0, 0.25, -0.26);
    backWall.castShadow = true;
    backWall.receiveShadow = true;
    lib.add(backWall);

    const pillarGeo = new THREE.BoxGeometry(0.11, 0.44, 0.11);
    [-0.4, -0.14, 0.14, 0.4].forEach((px) => {
      const p = new THREE.Mesh(pillarGeo, mats.slateStone);
      p.position.set(px, 0.26, 0.26);
      p.castShadow = true;
      lib.add(p);
    });
    [-0.4, 0.4].forEach((px) => {
      const sideP = new THREE.Mesh(pillarGeo, mats.slateStone);
      sideP.position.set(px, 0.26, 0);
      lib.add(sideP);
    });

    // Timber bookshelves & warm reading lanterns inside the open alcoves
    const shelf = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.28, 0.08), mats.wood);
    shelf.position.set(0, 0.2, -0.17);
    lib.add(shelf);

    const tomeColors = [mats.leaderRobeBurgundy, mats.roofLavender, mats.wheatGold, mats.leafCypress];
    for (let t = 0; t < 8; t++) {
      const tome = new THREE.Mesh(
        new THREE.BoxGeometry(0.048, 0.09 + (t % 3) * 0.02, 0.06),
        tomeColors[t % tomeColors.length],
      );
      tome.position.set(-0.28 + t * 0.08, 0.24 + (t % 2) * 0.06, -0.14);
      tome.rotation.z = t === 5 ? 0.24 : 0;
      lib.add(tome);
    }

    // Warm alcove reading lanterns + stone bench outside
    [-0.26, 0.26].forEach((ax) => {
      const orb = new THREE.Mesh(new THREE.SphereGeometry(0.042, 6, 5), mats.lanternGlow);
      orb.position.set(ax, 0.4, 0.06);
      lib.add(orb);
    });

    const bench = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.08, 0.14), mats.pathStone);
    bench.position.set(0, 0.09, 0.36);
    bench.castShadow = true;
    lib.add(bench);

    // Overhanging pitched roof draped in lush moss & trailing ivy clusters
    const roofPlateL = new THREE.Mesh(new THREE.BoxGeometry(1.04, 0.07, 0.44), mats.mossIvy);
    roofPlateL.position.set(0, 0.56, -0.15);
    roofPlateL.rotation.x = -0.34;
    roofPlateL.castShadow = true;
    lib.add(roofPlateL);

    const roofPlateR = new THREE.Mesh(new THREE.BoxGeometry(1.04, 0.07, 0.44), mats.mossIvy);
    roofPlateR.position.set(0, 0.56, 0.15);
    roofPlateR.rotation.x = 0.34;
    roofPlateR.castShadow = true;
    lib.add(roofPlateR);

    const ivyClumpGeo = new THREE.SphereGeometry(0.085, 6, 5);
    [
      [-0.44, 0.44, 0.24],
      [-0.22, 0.48, 0.32],
      [0.18, 0.47, 0.33],
      [0.42, 0.42, 0.22],
      [-0.36, 0.34, -0.32],
      [0.24, 0.38, -0.31],
      [0.46, 0.14, 0.28],
    ].forEach(([ix, iy, iz], idx) => {
      const clump = new THREE.Mesh(ivyClumpGeo, idx % 2 === 0 ? mats.mossIvy : mats.leafSage);
      clump.position.set(ix, iy, iz);
      clump.scale.set(1.25, 0.72, 1.0);
      lib.add(clump);
    });

    lib.position.set(0, 0, 0);
    lib.rotation.y = 0;
    const libMerged = mergeGroupByMaterial(lib, trackGeo);
    libMerged.position.set(lx, topY, lz);
    libMerged.rotation.y = lRot;
    villageBuildPods.moss_library.add(libMerged);
    const libIndex = buildingActors.length;
    buildingActors.push({ pivot: libMerged, baseScaleY: 1 });
    const libHit = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(1.2, 0.9, 0.96)),
      tapTargetMat,
    );
    libHit.position.set(0, 0.35, 0);
    libMerged.add(libHit);
    registerWorldTouch(libHit, {
      id: 'moss-library',
      kind: 'building',
      label: 'Moss Library',
      worldX: lx,
      worldY: topY + 0.45,
      worldZ: lz,
      moduleKey: 'village_commons',
      podId: 'moss_library',
      buildingIndex: libIndex,
    });
  }

  // Pod 11: Tide Gate / Moon Tidal Pool (circular stone basin filling & ebbing with tide + night bioluminescence)
  {
    const tx = 2.18;
    const tz = 3.08;
    const tRot = -0.35;
    const bounds = getFootprintGroundBounds(tx, tz, 0.56, 0.56, tRot);
    const topY = bounds.maxY + 0.03;
    const plinthH = bounds.maxY - bounds.minY + 0.18;

    const poolRoot = new THREE.Group();
    poolRoot.position.set(tx, topY, tz);
    poolRoot.rotation.y = tRot;

    const staticRaw = new THREE.Group();
    const basePad = new THREE.Mesh(new THREE.CylinderGeometry(0.56, 0.62, plinthH, 14), mats.slateStone);
    basePad.position.y = -plinthH * 0.5;
    basePad.receiveShadow = true;
    staticRaw.add(basePad);

    // Outer stepped circular basin rim wall (segmented stone blocks around dark inner basin well)
    const rimBlockGeo = new THREE.BoxGeometry(0.24, 0.18, 0.13);
    for (let i = 0; i < 12; i++) {
      const ang = (i / 12) * Math.PI * 2;
      const block = new THREE.Mesh(rimBlockGeo, i % 2 === 0 ? mats.pathStone : mats.slateStone);
      block.position.set(Math.sin(ang) * 0.45, 0.09, Math.cos(ang) * 0.45);
      block.rotation.y = ang;
      block.castShadow = true;
      block.receiveShadow = true;
      staticRaw.add(block);
    }

    const basinBed = new THREE.Mesh(new THREE.CylinderGeometry(0.4, 0.4, 0.05, 14), mats.creekBed);
    basinBed.position.y = 0.01;
    basinBed.receiveShadow = true;
    staticRaw.add(basinBed);

    // Twin carved stone tide-gate pillars + lunar crescent crest arch
    const gatePillarGeo = new THREE.BoxGeometry(0.11, 0.48, 0.12);
    [-0.28, 0.28].forEach((px) => {
      const gp = new THREE.Mesh(gatePillarGeo, mats.pathStone);
      gp.position.set(px, 0.25, -0.36);
      gp.castShadow = true;
      staticRaw.add(gp);
    });
    const lintel = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.09, 0.14), mats.slateStone);
    lintel.position.set(0, 0.5, -0.36);
    lintel.castShadow = true;
    staticRaw.add(lintel);

    const moonCrest = new THREE.Mesh(new THREE.TorusGeometry(0.09, 0.022, 6, 12, Math.PI * 1.4), mats.brassMetal);
    moonCrest.position.set(0, 0.62, -0.36);
    moonCrest.rotation.z = Math.PI * 0.3;
    staticRaw.add(moonCrest);

    poolRoot.add(mergeGroupByMaterial(staticRaw, trackGeo));

    // Dynamic tidal water disc rising and falling inside the basin walls
    const waterMinY = 0.032;
    const waterMaxY = 0.148;
    const waterMesh = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(0.4, 0.4, 0.04, 16)),
      mats.waterLagoon,
    );
    waterMesh.position.y = (waterMinY + waterMaxY) * 0.5;
    poolRoot.add(waterMesh);

    const rippleMat = new THREE.MeshBasicMaterial({
      color: '#a8f9ee',
      transparent: true,
      opacity: 0.35,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    localMaterials.push(rippleMat);
    const rippleGeo = trackGeo(new THREE.RingGeometry(0.16, 0.21, 18));
    rippleGeo.rotateX(-Math.PI / 2);
    const rippleMesh = new THREE.Mesh(rippleGeo, rippleMat);
    rippleMesh.position.y = waterMesh.position.y + 0.024;
    poolRoot.add(rippleMesh);

    const MOTE_COUNT = 18;
    const moteGeo = trackGeo(new THREE.SphereGeometry(0.024, 5, 4));
    const moteMat = new THREE.MeshBasicMaterial({
      color: '#7bf5e2',
      transparent: true,
      opacity: 0,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    localMaterials.push(moteMat);
    const motes = new THREE.InstancedMesh(moteGeo, moteMat, MOTE_COUNT);
    motes.frustumCulled = false;
    motes.visible = false;
    poolRoot.add(motes);

    const moteSpecs = Array.from({ length: MOTE_COUNT }, (_, i) => ({
      radius: 0.1 + ((i * 29) % 11) * 0.026,
      angle: (i / MOTE_COUNT) * Math.PI * 2,
      speed: 0.45 + (i % 4) * 0.14,
      baseY: 0.16 + (i % 5) * 0.055,
    }));

    tideGateAnim = {
      waterMesh,
      waterMinY,
      waterMaxY,
      rippleMesh,
      rippleMat,
      motes,
      moteMat,
      moteSpecs,
    };
    const podTideHit = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(0.68, 0.72, 0.85, 10)),
      tapTargetMat,
    );
    podTideHit.position.set(0, 0.35, 0);
    poolRoot.add(podTideHit);
    registerWorldTouch(podTideHit, {
      id: 'village-tide-pool',
      kind: 'water',
      label: 'Tidal Pool',
      worldX: tx,
      worldY: topY + 0.35,
      worldZ: tz,
      moduleKey: 'village_commons',
      podId: 'tide_gate',
    });
    villageBuildPods.tide_gate.add(poolRoot);
  }

  (Object.keys(villageBuildPods) as VillageBuildId[]).forEach((podId) => {
    villageBuildPods[podId].name = `village-pod-${podId}`;
    villageCommonsGroup.add(villageBuildPods[podId]);
  });

  // Biome-flavour village accents (subtle trailside details harmonized to active biome)
  const biomeVillageDecor: Record<BiomeId, THREE.Group> = {
    temperate_grove: new THREE.Group(),
    coastal_marsh: new THREE.Group(),
    volcanic_ashland: new THREE.Group(),
    dry_steppe: new THREE.Group(),
    fungal_hollow: new THREE.Group(),
  };

  {
    // Temperate Grove: Timber flower-boxes & warm garden lantern posts along village lanes
    const raw = new THREE.Group();
    [
      { x: -0.92, z: -1.35, ry: 0.4 },
      { x: 0.16, z: -0.94, ry: -0.6 },
      { x: 0.04, z: 0.48, ry: 0.2 },
    ].forEach((pt, idx) => {
      const boxG = new THREE.Group();
      boxG.position.set(pt.x, groundHeightAt(pt.x, pt.z) - 0.01, pt.z);
      boxG.rotation.y = pt.ry;
      const box = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.12, 0.16), mats.wood);
      box.position.y = 0.06;
      box.castShadow = true;
      boxG.add(box);
      const greens = new THREE.Mesh(new THREE.SphereGeometry(0.085, 5, 4), mats.leafMint);
      greens.scale.set(1.5, 0.65, 0.8);
      greens.position.y = 0.13;
      boxG.add(greens);
      const bl = new THREE.Mesh(
        new THREE.SphereGeometry(0.036, 5, 4),
        mats.flowerColors[idx % mats.flowerColors.length],
      );
      bl.position.set(0.06, 0.17, 0);
      boxG.add(bl);
      raw.add(boxG);
    });
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.025, 0.56, 5), mats.wood);
    post.position.set(-0.98, groundHeightAt(-0.98, 0.22) + 0.27, 0.22);
    raw.add(post);
    const orb = new THREE.Mesh(new THREE.SphereGeometry(0.055, 6, 5), mats.lanternGlow);
    orb.position.set(-0.98, groundHeightAt(-0.98, 0.22) + 0.57, 0.22);
    raw.add(orb);
    biomeVillageDecor.temperate_grove = mergeGroupByMaterial(raw, trackGeo);
  }

  {
    // Coastal Marsh: Driftwood mooring posts, woven trap baskets & pale shell-sand edging
    const raw = new THREE.Group();
    [
      { x: 0.06, z: 0.52, ry: 0.45 },
      { x: -0.96, z: 0.22, ry: -0.3 },
      { x: 0.18, z: -0.9, ry: 0.9 },
    ].forEach((pt, idx) => {
      const y = groundHeightAt(pt.x, pt.z) - 0.015;
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.034, 0.042, 0.38, 6), mats.palmTrunk);
      post.position.set(pt.x, y + 0.18, pt.z);
      post.rotation.z = (idx - 1) * 0.05;
      post.castShadow = true;
      raw.add(post);
      const rope = new THREE.Mesh(new THREE.TorusGeometry(0.046, 0.014, 5, 8), mats.roofThatch);
      rope.rotation.x = Math.PI / 2;
      rope.position.set(pt.x, y + 0.28, pt.z);
      raw.add(rope);
      if (idx === 0) {
        const shellBasket = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.07, 0.14, 7), mats.reedBrown);
        shellBasket.position.set(pt.x + 0.16, y + 0.07, pt.z - 0.06);
        shellBasket.castShadow = true;
        raw.add(shellBasket);
      }
    });
    const seaLantern = new THREE.Mesh(new THREE.SphereGeometry(0.048, 6, 5), mats.lanternGlow);
    seaLantern.position.set(0.06, groundHeightAt(0.06, 0.52) + 0.39, 0.52);
    raw.add(seaLantern);
    biomeVillageDecor.coastal_marsh = mergeGroupByMaterial(raw, trackGeo);
  }

  {
    // Volcanic Ashland: Stacked dark basalt cairn markers & warm glowing mineral braziers
    const raw = new THREE.Group();
    [
      { x: -0.92, z: -1.35 },
      { x: 0.18, z: -0.92 },
      { x: -0.98, z: 0.22 },
      { x: 0.04, z: 0.48 },
    ].forEach((pt, idx) => {
      const y = groundHeightAt(pt.x, pt.z) - 0.015;
      const baseRock = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.14, 0.14, 6), mats.slateStone);
      baseRock.position.set(pt.x, y + 0.07, pt.z);
      baseRock.castShadow = true;
      raw.add(baseRock);
      const midRock = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.095, 0.11, 6), mats.ashDark);
      midRock.position.set(pt.x, y + 0.19, pt.z);
      raw.add(midRock);
      if (idx % 2 === 0) {
        const cinder = new THREE.Mesh(new THREE.SphereGeometry(0.045, 6, 5), mats.cinderGlow);
        cinder.position.set(pt.x, y + 0.27, pt.z);
        raw.add(cinder);
      }
    });
    biomeVillageDecor.volcanic_ashland = mergeGroupByMaterial(raw, trackGeo);
  }

  {
    // Dry Steppe: Ochre sandstone water-jar clusters, sun-shaded cloth pennant & terracotta urns
    const raw = new THREE.Group();
    [
      { x: -0.92, z: -1.35 },
      { x: 0.04, z: 0.48 },
      { x: 0.96, z: -1.78 },
    ].forEach((pt, idx) => {
      const y = groundHeightAt(pt.x, pt.z) - 0.015;
      const jar = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.095, 0.19, 7), mats.roofTerracotta);
      jar.position.set(pt.x, y + 0.09, pt.z);
      jar.castShadow = true;
      raw.add(jar);
      const smallJar = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.065, 0.13, 6), mats.sandstoneOchre);
      smallJar.position.set(pt.x + 0.12, y + 0.06, pt.z + 0.05);
      raw.add(smallJar);
      if (idx === 1) {
        const sunPost = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.022, 0.58, 5), mats.palmTrunk);
        sunPost.position.set(pt.x - 0.12, y + 0.29, pt.z);
        raw.add(sunPost);
        const pennant = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.11, 0.02), mats.tentPeach);
        pennant.position.set(pt.x - 0.01, y + 0.51, pt.z);
        raw.add(pennant);
      }
    });
    biomeVillageDecor.dry_steppe = mergeGroupByMaterial(raw, trackGeo);
  }

  {
    // Fungal Hollow: Soft glowing mushroom bollards & mossy slate stepping rings along lanes
    const raw = new THREE.Group();
    [
      { x: -0.92, z: -1.35 },
      { x: 0.18, z: -0.92 },
      { x: -0.98, z: 0.22 },
      { x: 0.04, z: 0.48 },
    ].forEach((pt, idx) => {
      const y = groundHeightAt(pt.x, pt.z) - 0.015;
      const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.036, 0.16, 6), mats.fungalStem);
      stem.position.set(pt.x, y + 0.08, pt.z);
      raw.add(stem);
      const cap = new THREE.Mesh(
        new THREE.SphereGeometry(0.095, 7, 5, 0, Math.PI * 2, 0, Math.PI * 0.56),
        idx % 2 === 0 ? mats.fungalCapLavender : mats.fungalCapCoral,
      );
      cap.position.set(pt.x, y + 0.15, pt.z);
      cap.castShadow = true;
      raw.add(cap);
      const spore = new THREE.Mesh(new THREE.SphereGeometry(0.038, 5, 4), mats.sporeGlow);
      spore.position.set(pt.x + 0.09, y + 0.04, pt.z + 0.05);
      raw.add(spore);
    });
    biomeVillageDecor.fungal_hollow = mergeGroupByMaterial(raw, trackGeo);
  }

  (Object.keys(biomeVillageDecor) as BiomeId[]).forEach((bid) => {
    biomeVillageDecor[bid].name = `village-biome-decor-${bid}`;
    biomeVillageDecor[bid].visible = false;
    villageCommonsGroup.add(biomeVillageDecor[bid]);
  });

  // Slot 9 settlement style accents (distinct signature props for each chosen preset)
  {
    // 9A. settle_garden_hall: Trellis archway & floral planter bench near central crossroads
    const raw = new THREE.Group();
    const archX = -0.4;
    const archZ = -0.58;
    const ay = groundHeightAt(archX, archZ) - 0.015;
    [-0.28, 0.28].forEach((dx) => {
      const p = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.026, 0.62, 5), mats.wood);
      p.position.set(archX + dx, ay + 0.31, archZ);
      p.castShadow = true;
      raw.add(p);
    });
    const beam = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.055, 0.08), mats.wood);
    beam.position.set(archX, ay + 0.62, archZ);
    raw.add(beam);
    [-0.18, 0, 0.18].forEach((dx, idx) => {
      const ivy = new THREE.Mesh(new THREE.SphereGeometry(0.065, 5, 4), mats.leafMint);
      ivy.position.set(archX + dx, ay + 0.66, archZ);
      raw.add(ivy);
      const bl = new THREE.Mesh(
        new THREE.SphereGeometry(0.028, 5, 4),
        mats.flowerColors[idx % mats.flowerColors.length],
      );
      bl.position.set(archX + dx, ay + 0.71, archZ + 0.03);
      raw.add(bl);
    });
    modules['settle_garden_hall'] = mergeGroupByMaterial(raw, trackGeo);
  }

  {
    // 9B. settle_marsh_docks: Drying net rack & harbor buoy crates by the eastern shore path
    const raw = new THREE.Group();
    const rx = 0.28;
    const rz = 0.15;
    const ry = groundHeightAt(rx, rz) - 0.015;
    [-0.2, 0.2].forEach((dx) => {
      const p = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.024, 0.48, 5), mats.palmTrunk);
      p.position.set(rx + dx, ry + 0.24, rz);
      raw.add(p);
    });
    const bar = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.03, 0.03), mats.wood);
    bar.position.set(rx, ry + 0.44, rz);
    raw.add(bar);
    const net = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.24, 0.02), mats.sailCloth);
    net.position.set(rx, ry + 0.3, rz + 0.02);
    raw.add(net);
    const buoy = new THREE.Mesh(new THREE.SphereGeometry(0.065, 6, 5), mats.tentPeach);
    buoy.position.set(rx + 0.28, ry + 0.065, rz + 0.08);
    raw.add(buoy);
    modules['settle_marsh_docks'] = mergeGroupByMaterial(raw, trackGeo);
  }

  {
    // 9C. settle_palisade_camp: Expedition banner pole & stacked firewood crate
    const raw = new THREE.Group();
    const px = -0.82;
    const pz = -0.32;
    const py = groundHeightAt(px, pz) - 0.015;
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.024, 0.78, 5), mats.timberDark);
    pole.position.set(px, py + 0.39, pz);
    pole.castShadow = true;
    raw.add(pole);
    const flag = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.14, 0.02), mats.tentPeach);
    flag.position.set(px + 0.13, py + 0.68, pz);
    raw.add(flag);
    const logGeo = new THREE.CylinderGeometry(0.032, 0.032, 0.22, 5);
    logGeo.rotateZ(Math.PI / 2);
    [0, 1, 2].forEach((k) => {
      const log = new THREE.Mesh(logGeo, mats.wood);
      log.position.set(px + 0.18, py + 0.035 + (k === 2 ? 0.045 : 0), pz + (k === 1 ? 0.07 : 0));
      raw.add(log);
    });
    modules['settle_palisade_camp'] = mergeGroupByMaterial(raw, trackGeo);
  }

  {
    // 9D. settle_stone_bastion: Carved stone waystone plinth & bronze hearth lantern
    const raw = new THREE.Group();
    const sx = 0.22;
    const sz = -0.45;
    const sy = groundHeightAt(sx, sz) - 0.015;
    const base = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.14, 0.36), mats.slateStone);
    base.position.set(sx, sy + 0.07, sz);
    base.castShadow = true;
    raw.add(base);
    const pillar = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.12, 0.42, 6), mats.pathStone);
    pillar.position.set(sx, sy + 0.34, sz);
    pillar.castShadow = true;
    raw.add(pillar);
    const cap = new THREE.Mesh(new THREE.SphereGeometry(0.065, 6, 5), mats.lanternGlow);
    cap.position.set(sx, sy + 0.59, sz);
    raw.add(cap);
    modules['settle_stone_bastion'] = mergeGroupByMaterial(raw, trackGeo);
  }

  {
    // 9E. settle_hunter_outpost: Trail signpost & supply pack stack
    const raw = new THREE.Group();
    const hx = -0.82;
    const hz = 0.55;
    const hy = groundHeightAt(hx, hz) - 0.015;
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.026, 0.66, 5), mats.wood);
    post.position.set(hx, hy + 0.33, hz);
    post.castShadow = true;
    raw.add(post);
    const signA = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.065, 0.025), mats.timberDark);
    signA.position.set(hx + 0.08, hy + 0.56, hz);
    signA.rotation.y = 0.3;
    raw.add(signA);
    const signB = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.06, 0.025), mats.wood);
    signB.position.set(hx - 0.07, hy + 0.45, hz);
    signB.rotation.y = -0.5;
    raw.add(signB);
    const pack = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.12, 0.14), mats.tentCream);
    pack.position.set(hx + 0.15, hy + 0.06, hz + 0.08);
    raw.add(pack);
    modules['settle_hunter_outpost'] = mergeGroupByMaterial(raw, trackGeo);
  }

  {
    // 9F. settle_smithy_hamlet: Ore & charcoal bins plus hanging bronze guild sign
    const raw = new THREE.Group();
    const mx = 0.88;
    const mz = -1.78;
    const my = groundHeightAt(mx, mz) - 0.015;
    const bin = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.16, 0.2), mats.timberDark);
    bin.position.set(mx, my + 0.08, mz);
    bin.castShadow = true;
    raw.add(bin);
    const coal = new THREE.Mesh(new THREE.SphereGeometry(0.075, 5, 4), mats.ashDark);
    coal.scale.set(1.2, 0.5, 1.0);
    coal.position.set(mx, my + 0.16, mz);
    raw.add(coal);
    const ingot = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.045, 0.06), mats.brassMetal);
    ingot.position.set(mx + 0.2, my + 0.03, mz + 0.04);
    raw.add(ingot);
    modules['settle_smithy_hamlet'] = mergeGroupByMaterial(raw, trackGeo);
  }

  // ============================================================================
  // SLOT 10: 3 LATE-GAME UNIQUE MONUMENTS (Windmill, Observatory, Temple)
  // ============================================================================
  const addLanternPosts = (
    parent: THREE.Group,
    moduleKey: string,
    coords: Array<{ x: number; z: number; rotY: number }>,
    withBunting: boolean,
    lightColor?: number,
    lightPos?: THREE.Vector3,
  ) => {
    const raw = new THREE.Group();
    const postGeo = new THREE.CylinderGeometry(0.024, 0.032, 0.72, 6);
    postGeo.translate(0, 0.36, 0);
    const armGeo = new THREE.BoxGeometry(0.16, 0.024, 0.024);
    const orbGeo = new THREE.SphereGeometry(0.075, 8, 6);
    const capGeo = new THREE.ConeGeometry(0.085, 0.05, 6);

    coords.forEach((lp) => {
      const pg = new THREE.Group();
      pg.position.set(lp.x, groundHeightAt(lp.x, lp.z) - 0.03, lp.z);
      pg.rotation.y = lp.rotY;
      const post = new THREE.Mesh(postGeo, mats.lanternTrim);
      post.castShadow = true;
      pg.add(post);
      const arm = new THREE.Mesh(armGeo, mats.lanternTrim);
      arm.position.set(0.07, 0.7, 0);
      pg.add(arm);
      const orb = new THREE.Mesh(orbGeo, mats.lanternGlow);
      orb.position.set(0.13, 0.61, 0);
      pg.add(orb);
      const lCap = new THREE.Mesh(capGeo, mats.lanternTrim);
      lCap.position.set(0.13, 0.68, 0);
      pg.add(lCap);
      raw.add(pg);
    });

    if (withBunting && coords.length >= 4) {
      const flagGeo = new THREE.ConeGeometry(0.048, 0.09, 3);
      flagGeo.rotateX(Math.PI);
      [
        [coords[0], coords[1]],
        [coords[1], coords[2]],
        [coords[3], coords[0]],
      ].forEach(([pA, pB], spanIdx) => {
        for (let i = 1; i < 6; i++) {
          const t = i / 6;
          const fx = THREE.MathUtils.lerp(pA.x, pB.x, t);
          const fz = THREE.MathUtils.lerp(pA.z, pB.z, t);
          const fy = groundHeightAt(fx, fz) + 0.66 - Math.sin(t * Math.PI) * 0.12;
          const flag = new THREE.Mesh(
            flagGeo,
            mats.buntingColors[(i + spanIdx) % mats.buntingColors.length],
          );
          flag.position.set(fx, fy, fz);
          flag.rotation.y = Math.atan2(pB.x - pA.x, pB.z - pA.z);
          raw.add(flag);
        }
      });
    }

    parent.add(mergeGroupByMaterial(raw, trackGeo));
    lanternLightTargets.push({
      moduleKey,
      position: lightPos ?? new THREE.Vector3(-0.45, groundHeightAt(-0.45, 1.35) + 0.95, 1.35),
      color: lightColor,
    });
  };

  // 10A. legacy_windmill_festival: Timber Windmill + Biome-Adaptive Farmland + Curved Creek & Footbridge
  {
    const g = new THREE.Group();

    // Dedicated biome-adaptive materials for Windmill farmland & creek
    const wmSoilMat = new THREE.MeshStandardMaterial({
      color: '#7d624d',
      roughness: 0.94,
      metalness: 0.0,
      flatShading: true,
    });
    const wmCropPrimaryMat = new THREE.MeshStandardMaterial({
      color: '#e8c468',
      roughness: 0.84,
      metalness: 0.0,
      flatShading: true,
    });
    const wmCropSecondaryMat = new THREE.MeshStandardMaterial({
      color: '#94d4a2',
      roughness: 0.82,
      metalness: 0.0,
      flatShading: true,
    });
    const wmCreekBedMat = new THREE.MeshStandardMaterial({
      color: '#7d9692',
      roughness: 0.88,
      metalness: 0.02,
      flatShading: true,
    });
    const wmCreekWaterMat = new THREE.MeshPhysicalMaterial({
      color: '#7cd4dc',
      roughness: 0.14,
      metalness: 0.05,
      transparent: true,
      opacity: 0.8,
      clearcoat: 0.78,
      clearcoatRoughness: 0.12,
      flatShading: true,
    });
    localMaterials.push(
      wmSoilMat,
      wmCropPrimaryMat,
      wmCropSecondaryMat,
      wmCreekBedMat,
      wmCreekWaterMat,
    );

    const wmX = -2.75;
    const wmZ = -2.05;
    const wmBounds = getFootprintGroundBounds(wmX, wmZ, 0.6, 0.6);
    const wmTopY = wmBounds.maxY + 0.03;
    const wmPlinthH = wmBounds.maxY - wmBounds.minY + 0.16;
    const windmill = new THREE.Group();
    windmill.position.set(wmX, wmTopY, wmZ);
    windmill.rotation.y = 0.58;

    const wmStaticRaw = new THREE.Group();

    // Stone stepped foundation plinth & front courtyard stoop
    const wmPlinth = new THREE.Mesh(
      new THREE.CylinderGeometry(0.6, 0.68, wmPlinthH, 8),
      mats.pathStone,
    );
    wmPlinth.position.y = -wmPlinthH * 0.5;
    wmPlinth.receiveShadow = true;
    wmStaticRaw.add(wmPlinth);

    const wmApron = new THREE.Mesh(
      new THREE.CylinderGeometry(0.56, 0.6, 0.08, 8),
      mats.pathStone,
    );
    wmApron.position.y = 0.04;
    wmApron.receiveShadow = true;
    wmStaticRaw.add(wmApron);

    const wmSteps = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.08, 0.24), mats.pathStone);
    wmSteps.position.set(0, 0.02, 0.58);
    wmSteps.receiveShadow = true;
    wmStaticRaw.add(wmSteps);

    // Lower battered cobblestone millhouse drum (y: 0.06 -> 0.44)
    const lowerMasonry = new THREE.Mesh(
      new THREE.CylinderGeometry(0.42, 0.49, 0.4, 8),
      mats.pathStone,
    );
    lowerMasonry.position.y = 0.24;
    lowerMasonry.castShadow = true;
    lowerMasonry.receiveShadow = true;
    wmStaticRaw.add(lowerMasonry);

    // Arched timber doorway & flour sacks beside the door
    const doorFrame = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.3, 0.08), mats.timberDark);
    doorFrame.position.set(0, 0.2, 0.43);
    wmStaticRaw.add(doorFrame);

    const doorLeaf = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.25, 0.05), mats.wood);
    doorLeaf.position.set(0, 0.18, 0.455);
    wmStaticRaw.add(doorLeaf);

    const sackA = new THREE.Mesh(new THREE.SphereGeometry(0.065, 6, 5), mats.tentCream);
    sackA.position.set(0.24, 0.12, 0.42);
    sackA.scale.set(0.95, 1.15, 0.85);
    sackA.castShadow = true;
    wmStaticRaw.add(sackA);

    const sackB = new THREE.Mesh(new THREE.SphereGeometry(0.055, 6, 5), mats.sailCloth);
    sackB.position.set(0.32, 0.11, 0.36);
    sackB.scale.set(0.9, 1.1, 0.85);
    sackB.castShadow = true;
    wmStaticRaw.add(sackB);

    const crateMesh = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.1, 0.11), mats.wood);
    crateMesh.position.set(-0.24, 0.12, 0.42);
    crateMesh.rotation.y = 0.3;
    crateMesh.castShadow = true;
    wmStaticRaw.add(crateMesh);

    // Cantilevered wooden gallery deck + corbels + balustrade posts (y: 0.44 -> 0.60)
    const galleryDeck = new THREE.Mesh(
      new THREE.CylinderGeometry(0.54, 0.52, 0.05, 8),
      mats.wood,
    );
    galleryDeck.position.y = 0.45;
    galleryDeck.castShadow = true;
    galleryDeck.receiveShadow = true;
    wmStaticRaw.add(galleryDeck);

    const postGeo = new THREE.CylinderGeometry(0.016, 0.018, 0.16, 5);
    const corbelGeo = new THREE.BoxGeometry(0.036, 0.12, 0.12);
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2 + Math.PI / 8;
      const post = new THREE.Mesh(postGeo, mats.timberDark);
      post.position.set(Math.cos(a) * 0.49, 0.54, Math.sin(a) * 0.49);
      wmStaticRaw.add(post);

      const corbel = new THREE.Mesh(corbelGeo, mats.timberDark);
      corbel.position.set(Math.cos(a) * 0.45, 0.39, Math.sin(a) * 0.45);
      corbel.rotation.y = -a + Math.PI / 2;
      wmStaticRaw.add(corbel);
    }

    const railRing = new THREE.Mesh(
      new THREE.TorusGeometry(0.49, 0.016, 5, 8),
      mats.wood,
    );
    railRing.rotation.x = Math.PI / 2;
    railRing.rotation.z = Math.PI / 8;
    railRing.position.y = 0.61;
    wmStaticRaw.add(railRing);

    // Timber-framed cream plaster upper body (y: 0.44 -> 1.18)
    const upperTower = new THREE.Mesh(
      new THREE.CylinderGeometry(0.28, 0.38, 0.74, 8),
      mats.cottageWallCream,
    );
    upperTower.position.y = 0.82;
    upperTower.castShadow = true;
    wmStaticRaw.add(upperTower);

    // 8 exterior timber corner posts + belt ring + cross braces
    const cornerBeamGeo = new THREE.BoxGeometry(0.036, 0.74, 0.036);
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2 + Math.PI / 8;
      const beam = new THREE.Mesh(cornerBeamGeo, mats.timberDark);
      beam.position.set(Math.cos(a) * 0.325, 0.82, Math.sin(a) * 0.325);
      beam.rotation.y = -a;
      beam.rotation.z = 0.13;
      wmStaticRaw.add(beam);
    }
    const midBelt = new THREE.Mesh(
      new THREE.CylinderGeometry(0.35, 0.36, 0.045, 8),
      mats.wood,
    );
    midBelt.position.y = 0.82;
    wmStaticRaw.add(midBelt);

    // Warm lit loft windows front & sides
    [0, Math.PI / 2, -Math.PI / 2].forEach((wyRot) => {
      const wFrame = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.17, 0.06), mats.wood);
      const dist = 0.32;
      wFrame.position.set(Math.sin(wyRot) * dist, 0.72, Math.cos(wyRot) * dist);
      wFrame.rotation.y = wyRot;
      wmStaticRaw.add(wFrame);

      const wGlass = new THREE.Mesh(new THREE.BoxGeometry(0.095, 0.12, 0.04), mats.windowLit);
      wGlass.position.set(Math.sin(wyRot) * (dist + 0.015), 0.72, Math.cos(wyRot) * (dist + 0.015));
      wGlass.rotation.y = wyRot;
      wmStaticRaw.add(wGlass);
    });

    // Flared terracotta/rose shingled roof cap + finial & weathervane
    const capEaves = new THREE.Mesh(
      new THREE.CylinderGeometry(0.28, 0.39, 0.18, 8),
      mats.roofTerracotta,
    );
    capEaves.position.y = 1.24;
    capEaves.castShadow = true;
    wmStaticRaw.add(capEaves);

    const capPeak = new THREE.Mesh(
      new THREE.ConeGeometry(0.29, 0.3, 8),
      mats.roofRose,
    );
    capPeak.position.y = 1.46;
    capPeak.castShadow = true;
    wmStaticRaw.add(capPeak);

    const vaneMast = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.018, 0.24, 5), mats.brassMetal);
    vaneMast.position.y = 1.67;
    wmStaticRaw.add(vaneMast);

    const vaneFin = new THREE.Mesh(new THREE.BoxGeometry(0.015, 0.05, 0.14), mats.brassMetal);
    vaneFin.position.set(0, 1.74, -0.02);
    wmStaticRaw.add(vaneFin);

    // Timber windshaft collar facing front
    const shaftCollar = new THREE.Mesh(
      new THREE.CylinderGeometry(0.075, 0.09, 0.18, 8),
      mats.timberDark,
    );
    shaftCollar.rotation.x = Math.PI / 2;
    shaftCollar.position.set(0, 1.11, 0.28);
    wmStaticRaw.add(shaftCollar);

    windmill.add(mergeGroupByMaterial(wmStaticRaw, trackGeo));

    // Sculpted 4-blade timber-lattice rotor with tapered canvas sails
    const rotorRaw = new THREE.Group();
    const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.068, 0.078, 0.14, 8), mats.wood);
    hub.rotation.x = Math.PI / 2;
    rotorRaw.add(hub);

    const hubCap = new THREE.Mesh(new THREE.SphereGeometry(0.056, 7, 5), mats.brassMetal);
    hubCap.position.z = 0.07;
    rotorRaw.add(hubCap);

    const sparGeo = new THREE.BoxGeometry(0.032, 0.74, 0.026);
    sparGeo.translate(0, 0.37, 0);
    const rungGeo = new THREE.BoxGeometry(0.18, 0.016, 0.016);
    const sailInnerGeo = new THREE.BoxGeometry(0.145, 0.24, 0.012);
    const sailOuterGeo = new THREE.BoxGeometry(0.185, 0.29, 0.012);

    for (let b = 0; b < 4; b++) {
      const bladeSpin = new THREE.Group();
      bladeSpin.rotation.z = (b * Math.PI) / 2;

      const bladePitch = new THREE.Group();
      bladePitch.rotation.y = 0.14;

      const spar = new THREE.Mesh(sparGeo, mats.wood);
      spar.castShadow = true;
      bladePitch.add(spar);

      for (let r = 0; r < 5; r++) {
        const rung = new THREE.Mesh(rungGeo, mats.timberDark);
        rung.position.set(0.088, 0.21 + r * 0.12, 0.008);
        bladePitch.add(rung);
      }

      const sailInner = new THREE.Mesh(sailInnerGeo, mats.sailCloth);
      sailInner.position.set(0.088, 0.31, 0.014);
      sailInner.castShadow = true;
      bladePitch.add(sailInner);

      const sailOuter = new THREE.Mesh(sailOuterGeo, mats.sailCloth);
      sailOuter.position.set(0.105, 0.56, 0.014);
      sailOuter.castShadow = true;
      bladePitch.add(sailOuter);

      bladeSpin.add(bladePitch);
      rotorRaw.add(bladeSpin);
    }

    const rotor = mergeGroupByMaterial(rotorRaw, trackGeo);
    rotor.position.set(0, 1.11, 0.38);
    windmill.add(rotor);
    windmillRotors.push(rotor);
    const wmHit = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(0.75, 0.82, 1.95, 10)),
      tapTargetMat,
    );
    wmHit.position.set(0, 0.9, 0.08);
    windmill.add(wmHit);
    registerWorldTouch(wmHit, {
      id: 'landmark-windmill',
      kind: 'windmill',
      label: 'Harvest Windmill',
      worldX: wmX,
      worldY: wmTopY + 1.0,
      worldZ: wmZ,
      moduleKey: 'legacy_windmill_festival',
    });
    g.add(windmill);

    // 2 Gently Rounded Biome-Blended Farmland Terraces (natural stone curbs + light open rails + crops)
    const farmRaw = new THREE.Group();
    const stalkGeo = new THREE.ConeGeometry(0.032, 0.21, 5);
    stalkGeo.translate(0, 0.105, 0);
    const moundGeo = new THREE.SphereGeometry(0.06, 6, 5);
    const rimStoneGeo = new THREE.SphereGeometry(0.068, 5, 4);
    const railPostGeo = new THREE.CylinderGeometry(0.017, 0.02, 0.2, 5);

    [
      { x: -2.72, z: 2.65, ry: 0.36 },
      { x: 0.32, z: 3.65, ry: -0.22 },
    ].forEach((fp, plotIdx) => {
      const bounds = getFootprintGroundBounds(fp.x, fp.z, 0.66, 0.52, fp.ry);
      const topY = bounds.maxY + 0.035;
      const bedDepth = bounds.maxY - bounds.minY + 0.15;
      const plot = new THREE.Group();
      plot.position.set(fp.x, topY, fp.z);
      plot.rotation.y = fp.ry;

      // Soft sloped meadow turf berm blending each raised plot cleanly into hillside biomes
      const turfApron = new THREE.Mesh(
        new THREE.CylinderGeometry(0.68, 0.8, bedDepth + 0.02, 12),
        mats.grass,
      );
      turfApron.scale.set(1.06, 1.0, 0.82);
      turfApron.position.y = -bedDepth * 0.5 - 0.022;
      turfApron.receiveShadow = true;
      plot.add(turfApron);

      const soilBase = new THREE.Mesh(
        new THREE.CylinderGeometry(0.64, 0.72, bedDepth, 10),
        wmSoilMat,
      );
      soilBase.scale.set(1.06, 1.0, 0.82);
      soilBase.position.y = -bedDepth * 0.5;
      soilBase.receiveShadow = true;
      plot.add(soilBase);

      // Softly rounded soil ridges + biome-tinted crops
      for (let row = -1; row <= 1; row++) {
        const ridgeW = row === 0 ? 1.06 : 0.84;
        const ridge = new THREE.Mesh(
          new THREE.CylinderGeometry(0.06, 0.08, ridgeW, 6),
          wmSoilMat,
        );
        ridge.rotation.z = Math.PI / 2;
        ridge.position.set(0, 0.008, row * 0.22);
        plot.add(ridge);

        const colSpan = row === 0 ? 3 : 2;
        for (let col = -colSpan; col <= colSpan; col++) {
          if (plotIdx === 1 && row >= 0 && Math.abs(col) <= 2) {
            const herb = new THREE.Mesh(moundGeo, wmCropSecondaryMat);
            herb.position.set(col * 0.16, 0.052, row * 0.22);
            herb.scale.set(1.05, 0.72, 0.95);
            herb.castShadow = true;
            plot.add(herb);
          } else {
            const stalk = new THREE.Mesh(stalkGeo, wmCropPrimaryMat);
            stalk.position.set(col * 0.14, 0.018, row * 0.22);
            stalk.rotation.z = ((col + row) % 3) * 0.07;
            stalk.rotation.x = ((col * 2 + row) % 3) * 0.04;
            plot.add(stalk);
          }
        }
      }

      // Low natural fieldstone border around terrace perimeter
      for (let s = 0; s < 12; s++) {
        const a = (s / 12) * Math.PI * 2;
        if (Math.abs(Math.sin(a)) < 0.22 && Math.cos(a) > 0) continue; // open path gap
        const st = new THREE.Mesh(rimStoneGeo, mats.rockSecondary);
        st.position.set(Math.cos(a) * 0.64, 0.02, Math.sin(a) * 0.52);
        st.scale.set(1.25, 0.58, 0.95);
        st.rotation.y = a;
        plot.add(st);
      }

      // Light rustic open back corner posts & single top rail (warm, never boxed-in)
      const pL = new THREE.Mesh(railPostGeo, mats.wood);
      pL.position.set(-0.46, 0.08, -0.34);
      plot.add(pL);
      const pC = new THREE.Mesh(railPostGeo, mats.wood);
      pC.position.set(0, 0.08, -0.44);
      plot.add(pC);
      const pR = new THREE.Mesh(railPostGeo, mats.wood);
      pR.position.set(0.46, 0.08, -0.34);
      plot.add(pR);

      const railA = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.022, 0.022), mats.wood);
      railA.position.set(-0.23, 0.15, -0.39);
      railA.rotation.y = 0.21;
      plot.add(railA);
      const railB = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.022, 0.022), mats.wood);
      railB.position.set(0.23, 0.15, -0.39);
      railB.rotation.y = -0.21;
      plot.add(railB);

      // Small rustic rain-water cask beside the plot entrance
      const cask = new THREE.Mesh(new THREE.CylinderGeometry(0.068, 0.062, 0.15, 7), mats.wood);
      cask.position.set(plotIdx === 0 ? -0.58 : 0.58, 0.065, 0.3);
      cask.castShadow = true;
      plot.add(cask);
      const caskWater = new THREE.Mesh(
        new THREE.CylinderGeometry(0.056, 0.056, 0.02, 7),
        wmCreekWaterMat,
      );
      caskWater.position.set(plotIdx === 0 ? -0.58 : 0.58, 0.135, 0.3);
      plot.add(caskWater);

      // Harvest sheaf outside plot edge
      const baleCos = Math.cos(fp.ry);
      const baleSin = Math.sin(fp.ry);
      const baleWX = fp.x + 0.74 * baleCos + 0.22 * baleSin;
      const baleWZ = fp.z - 0.74 * baleSin + 0.22 * baleCos;
      const baleBounds = getFootprintGroundBounds(baleWX, baleWZ, 0.11, 0.09, fp.ry);
      const sheaf = new THREE.Mesh(
        new THREE.CylinderGeometry(0.085, 0.095, 0.2, 7),
        wmCropPrimaryMat,
      );
      sheaf.rotation.z = Math.PI / 2;
      sheaf.rotation.y = fp.ry;
      sheaf.position.set(baleWX, baleBounds.minY + 0.075, baleWZ);
      sheaf.castShadow = true;
      farmRaw.add(sheaf);

      farmRaw.add(plot);
    });

    // Soft stepping-stone footpath: Windmill doorway -> NE creek bank -> arched footbridge -> SW meadow -> farmlands
    const stoneStepGeo = new THREE.CylinderGeometry(0.11, 0.125, 0.036, 7);
    const stepNodes: Array<[number, number, number]> = [
      [-2.22, -1.62, 1.0],
      [-1.62, -1.56, 0.9],
      [-1.08, -1.18, 0.88],
      [-0.58, -0.78, 0.86],
      [-0.18, -0.48, 0.92],
      [-0.58, 0.12, 0.92],
      [-0.98, 0.72, 0.88],
      [-1.52, 1.46, 0.92],
      [-2.04, 2.16, 0.88],
      [-0.38, 0.88, 0.88],
      [-0.12, 1.94, 0.88],
      [0.12, 2.94, 0.92],
    ];
    for (let i = 0; i < stepNodes.length; i++) {
      const [sx, sz, sc] = stepNodes[i];
      const step = new THREE.Mesh(stoneStepGeo, mats.pathStone);
      step.position.set(sx, groundHeightAt(sx, sz) + 0.012, sz);
      step.scale.set(sc, 1, sc * 0.85);
      step.rotation.y = i * 0.75;
      step.receiveShadow = true;
      farmRaw.add(step);
    }
    g.add(mergeGroupByMaterial(farmRaw, trackGeo));

    // Smooth Continuous Curved Creek / Stream -> Natural Inlet into Main Pond + Springhead Grotto + Waterwheel + Arched Bridge
    const pondSurfaceY = groundHeightAt(POND_CENTER_X, POND_CENTER_Z) + 0.082;
    const creekCtrlPts = [
      new THREE.Vector3(-1.85, 0, -1.28),
      new THREE.Vector3(-1.32, 0, -0.88),
      new THREE.Vector3(-0.82, 0, -0.52),
      new THREE.Vector3(-0.38, 0, -0.18),
      new THREE.Vector3(0.15, 0, 0.18),
      new THREE.Vector3(0.58, 0, 0.41),
      new THREE.Vector3(0.86, 0, 0.54),
    ];
    const creekCurve = new THREE.CatmullRomCurve3(creekCtrlPts, false, 'centripetal', 0.5);
    const CREEK_STEPS = 28;

    const buildSplineRibbonGeo = (
      halfWidthStart: number,
      halfWidthEnd: number,
      yOffset: number,
      isTroughBed: boolean,
    ): THREE.BufferGeometry => {
      const cols = isTroughBed ? 4 : 2;
      const vertCount = (CREEK_STEPS + 1) * cols;
      const positions = new Float32Array(vertCount * 3);
      const uvs = new Float32Array(vertCount * 2);
      const indices: number[] = [];

      const pt = new THREE.Vector3();
      const tan = new THREE.Vector3();
      for (let i = 0; i <= CREEK_STEPS; i++) {
        const u = i / CREEK_STEPS;
        creekCurve.getPoint(u, pt);
        creekCurve.getTangent(u, tan);
        const len = Math.hypot(tan.x, tan.z) || 1;
        const nx = -tan.z / len;
        const nz = tan.x / len;
        const hw = THREE.MathUtils.lerp(halfWidthStart, halfWidthEnd, u);
        const terrainWaterY = groundHeightAt(pt.x, pt.z) + yOffset;
        const pondJoinMix = THREE.MathUtils.smoothstep(u, 0.72, 1.0);
        const centerY = THREE.MathUtils.lerp(
          terrainWaterY,
          isTroughBed ? pondSurfaceY - 0.025 : pondSurfaceY + 0.002,
          pondJoinMix,
        );

        if (isTroughBed) {
          const offsets = [-hw, -hw * 0.52, hw * 0.52, hw];
          const yDeltas = [0.028, -0.024, -0.024, 0.028];
          for (let c = 0; c < 4; c++) {
            const idx = i * 4 + c;
            const wx = pt.x + nx * offsets[c];
            const wz = pt.z + nz * offsets[c];
            const wy =
              c === 0 || c === 3
                ? THREE.MathUtils.lerp(
                    groundHeightAt(wx, wz) + yOffset + yDeltas[c],
                    pondSurfaceY - 0.006,
                    pondJoinMix,
                  )
                : centerY + yDeltas[c];
            positions[idx * 3] = wx;
            positions[idx * 3 + 1] = wy;
            positions[idx * 3 + 2] = wz;
            uvs[idx * 2] = c / 3;
            uvs[idx * 2 + 1] = u * 4;
          }
        } else {
          const offsets = [-hw, hw];
          for (let c = 0; c < 2; c++) {
            const idx = i * 2 + c;
            const wx = pt.x + nx * offsets[c];
            const wz = pt.z + nz * offsets[c];
            positions[idx * 3] = wx;
            positions[idx * 3 + 1] = centerY;
            positions[idx * 3 + 2] = wz;
            uvs[idx * 2] = c;
            uvs[idx * 2 + 1] = u * 4;
          }
        }
      }

      for (let i = 0; i < CREEK_STEPS; i++) {
        for (let c = 0; c < cols - 1; c++) {
          const a = i * cols + c;
          const b = a + 1;
          const d = (i + 1) * cols + c;
          const e = d + 1;
          indices.push(a, d, b, b, d, e);
        }
      }

      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
      geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
      geo.setIndex(indices);
      geo.computeVertexNormals();
      return trackGeo(geo);
    };

    const creekBedMesh = new THREE.Mesh(
      buildSplineRibbonGeo(0.19, 0.27, -0.005, true),
      wmCreekBedMat,
    );
    creekBedMesh.receiveShadow = true;
    g.add(creekBedMesh);

    const creekWaterMesh = new THREE.Mesh(
      buildSplineRibbonGeo(0.125, 0.19, 0.018, false),
      wmCreekWaterMat,
    );
    g.add(creekWaterMesh);

    // Bank pebbles, waterside reeds, spring grotto, inlet weir boulders & arched bridge
    const creekPropsRaw = new THREE.Group();
    const sbBounds = getFootprintGroundBounds(-1.85, -1.28, 0.28, 0.28);
    const springGrotto = new THREE.Mesh(
      new THREE.SphereGeometry(0.26, 7, 5),
      mats.rockSecondary,
    );
    springGrotto.position.set(-1.85, sbBounds.minY + 0.06, -1.28);
    springGrotto.scale.set(1.22, 0.72, 1.05);
    springGrotto.castShadow = true;
    creekPropsRaw.add(springGrotto);

    const grottoMoss = new THREE.Mesh(
      new THREE.SphereGeometry(0.14, 6, 4),
      wmCropSecondaryMat,
    );
    grottoMoss.position.set(-1.79, sbBounds.minY + 0.14, -1.31);
    grottoMoss.scale.set(1.1, 0.55, 0.9);
    creekPropsRaw.add(grottoMoss);

    // Sluice trough beside grotto leading to miniature creek waterwheel
    const sluice = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.04, 0.28), mats.wood);
    sluice.position.set(-1.7, groundHeightAt(-1.7, -1.16) + 0.075, -1.16);
    sluice.rotation.y = 0.85;
    sluice.rotation.x = 0.14;
    creekPropsRaw.add(sluice);

    // Gentle inlet mouth framing boulders where the creek flows into the pond bank
    [
      { x: 0.68, z: 0.3 },
      { x: 0.54, z: 0.58 },
    ].forEach((iw) => {
      const ib = new THREE.Mesh(new THREE.SphereGeometry(0.095, 6, 4), mats.rockSecondary);
      ib.position.set(iw.x, groundHeightAt(iw.x, iw.z) + 0.02, iw.z);
      ib.scale.set(1.25, 0.58, 0.95);
      ib.castShadow = true;
      creekPropsRaw.add(ib);
    });

    const bankPebbleGeo = new THREE.SphereGeometry(0.055, 5, 4);
    const reedGeo = new THREE.ConeGeometry(0.022, 0.15, 4);
    reedGeo.translate(0, 0.075, 0);
    const ptTmp = new THREE.Vector3();
    const tanTmp = new THREE.Vector3();
    for (let i = 1; i < CREEK_STEPS; i += 2) {
      const u = i / CREEK_STEPS;
      creekCurve.getPoint(u, ptTmp);
      creekCurve.getTangent(u, tanTmp);
      const tLen = Math.hypot(tanTmp.x, tanTmp.z) || 1;
      const nx = -tanTmp.z / tLen;
      const nz = tanTmp.x / tLen;
      const side = i % 4 === 1 ? 1 : -1;
      const bankOff = 0.2 + (i % 3) * 0.03;
      const px = ptTmp.x + nx * side * bankOff;
      const pz = ptTmp.z + nz * side * bankOff;
      if (
        Math.hypot(px - -0.38, pz - -0.18) < 0.36 ||
        distanceToPond(px, pz) < POND_RADIUS + 0.16
      ) {
        continue;
      }
      const peb = new THREE.Mesh(bankPebbleGeo, mats.rockPebble);
      peb.position.set(px, groundHeightAt(px, pz) + 0.012, pz);
      peb.scale.set(1.15, 0.52, 0.9);
      creekPropsRaw.add(peb);

      if (i % 4 === 3) {
        const rx = ptTmp.x - nx * side * 0.22;
        const rz = ptTmp.z - nz * side * 0.22;
        if (
          Math.hypot(rx - -0.38, rz - -0.18) < 0.36 ||
          distanceToPond(rx, rz) < POND_RADIUS + 0.18
        ) {
          continue;
        }
        const ry = groundHeightAt(rx, rz);
        for (let t = 0; t < 2; t++) {
          const reed = new THREE.Mesh(reedGeo, wmCropSecondaryMat);
          reed.position.set(rx + t * 0.035, ry, rz - t * 0.025);
          reed.rotation.z = (t === 0 ? 1 : -1) * 0.14;
          creekPropsRaw.add(reed);
        }
      }
    }

    // Arched Wooden Footbridge at (-0.38, -0.18)
    const brX = -0.38;
    const brZ = -0.18;
    const brTan = creekCurve.getTangent(0.5);
    const brRotY = Math.atan2(brTan.x, brTan.z) + Math.PI / 2;
    const brBounds = getFootprintGroundBounds(brX, brZ, 0.22, 0.36, brRotY);
    const brBaseY = brBounds.maxY + 0.04;
    const brPostH = brBaseY - (brBounds.minY - 0.06) + 0.16;
    const bridge = new THREE.Group();
    bridge.position.set(brX, brBaseY, brZ);
    bridge.rotation.y = brRotY;

    // Curved plank arch (5 stepped slats)
    const plankGeo = new THREE.BoxGeometry(0.36, 0.03, 0.125);
    for (let p = -2; p <= 2; p++) {
      const archY = 0.065 - (p * p) * 0.012;
      const plank = new THREE.Mesh(plankGeo, mats.wood);
      plank.position.set(0, archY, p * 0.13);
      plank.rotation.x = p * 0.095;
      plank.castShadow = true;
      bridge.add(plank);
    }

    const bPostGeo = new THREE.CylinderGeometry(0.016, 0.018, brPostH, 5);
    [
      [-0.16, -0.27],
      [0.16, -0.27],
      [-0.16, 0.27],
      [0.16, 0.27],
      [-0.16, 0],
      [0.16, 0],
    ].forEach(([px, pz]) => {
      const bp = new THREE.Mesh(bPostGeo, mats.timberDark);
      const crownLift = pz === 0 ? 0.035 : 0;
      bp.position.set(px, 0.19 + crownLift - brPostH * 0.5, pz);
      bridge.add(bp);
    });
    const bRailSegGeo = new THREE.BoxGeometry(0.022, 0.022, 0.29);
    [-0.16, 0.16].forEach((rx) => {
      const rA = new THREE.Mesh(bRailSegGeo, mats.wood);
      rA.position.set(rx, 0.21, -0.14);
      rA.rotation.x = -0.14;
      bridge.add(rA);
      const rB = new THREE.Mesh(bRailSegGeo, mats.wood);
      rB.position.set(rx, 0.21, 0.14);
      rB.rotation.x = 0.14;
      bridge.add(rB);
    });
    creekPropsRaw.add(bridge);

    g.add(mergeGroupByMaterial(creekPropsRaw, trackGeo));

    // Tiny animated wooden creek waterwheel beside the springhead sluice + calm stream/inlet ripples
    const wheelRaw = new THREE.Group();
    const wheelRim = new THREE.Mesh(
      new THREE.TorusGeometry(0.11, 0.016, 5, 10),
      mats.timberDark,
    );
    wheelRaw.add(wheelRim);
    const paddleGeo = new THREE.BoxGeometry(0.03, 0.23, 0.055);
    for (let p = 0; p < 4; p++) {
      const pad = new THREE.Mesh(paddleGeo, mats.wood);
      pad.rotation.z = (p * Math.PI) / 4;
      wheelRaw.add(pad);
    }
    const waterwheelPivot = mergeGroupByMaterial(wheelRaw, trackGeo);
    waterwheelPivot.position.set(-1.56, groundHeightAt(-1.56, -1.04) + 0.085, -1.04);
    waterwheelPivot.rotation.y = 0.72;
    g.add(waterwheelPivot);

    const creekRippleMat = new THREE.MeshBasicMaterial({
      color: '#dcf6f9',
      transparent: true,
      opacity: 0.42,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    localMaterials.push(creekRippleMat);
    const wheelRippleGeo = trackGeo(new THREE.RingGeometry(0.075, 0.125, 14));
    wheelRippleGeo.rotateX(-Math.PI / 2);
    const wheelRipple = new THREE.Mesh(wheelRippleGeo, creekRippleMat);
    wheelRipple.position.set(-1.52, groundHeightAt(-1.52, -1.01) + 0.028, -1.01);
    g.add(wheelRipple);

    const inletRippleGeo = trackGeo(new THREE.RingGeometry(0.11, 0.165, 16));
    inletRippleGeo.rotateX(-Math.PI / 2);
    const inletRipple = new THREE.Mesh(inletRippleGeo, creekRippleMat);
    inletRipple.position.set(0.79, pondSurfaceY + 0.012, 0.51);
    g.add(inletRipple);

    windmillBiomeRefs = {
      soilMat: wmSoilMat,
      cropPrimaryMat: wmCropPrimaryMat,
      cropSecondaryMat: wmCropSecondaryMat,
      creekBedMat: wmCreekBedMat,
      creekWaterMat: wmCreekWaterMat,
      waterwheelPivot,
      wheelRipple,
      inletRipple,
      rippleMat: creekRippleMat,
    };

    addLanternPosts(
      g,
      'legacy_windmill_festival',
      [
        { x: -1.12, z: 1.82, rotY: 0.4 },
        { x: 0.34, z: 1.95, rotY: -0.5 },
        { x: -0.92, z: -0.02, rotY: 1.2 },
        { x: -2.02, z: -1.68, rotY: 0.8 },
      ],
      false,
      0xffcf88,
      new THREE.Vector3(-1.65, wmTopY + 0.9, -1.15),
    );

    // 1 calmly strolling miller/farmer along dry meadow beside the creek & 2 tending near plots
    const millerRig = createVillager(mats.villagerTunics[3]);
    g.add(millerRig.group);
    pushInteractiveVillager(
      millerRig,
      {
        ...millerRig,
        mode: 'walk',
        centerX: -1.02,
        centerZ: 0.92,
        radiusX: 0.3,
        radiusZ: 0.28,
        speed: 0.34,
        phase: 0.5,
        baseRotY: 0,
      },
      'legacy_windmill_festival',
      'Miller',
    );

    [
      { x: -2.05, z: 2.38, rotY: -0.95 },
      { x: 0.12, z: 2.95, rotY: 0.35 },
    ].forEach((fp, idx) => {
      const rig = createVillager(mats.villagerTunics[4 + idx]);
      rig.group.position.set(fp.x, groundHeightAt(fp.x, fp.z), fp.z);
      rig.group.rotation.y = fp.rotY;
      g.add(rig.group);
      pushInteractiveVillager(
        rig,
        {
          ...rig,
          mode: 'festival',
          centerX: fp.x,
          centerZ: fp.z,
          radiusX: 0,
          radiusZ: 0,
          speed: 1.85 + idx * 0.25,
          phase: idx * 1.9,
          baseRotY: fp.rotY,
        },
        'legacy_windmill_festival',
        'Harvester',
      );
    });

    modules['legacy_windmill_festival'] = g;
  }

  // 10B. legacy_stone_observatory: Stone + Timber Observatory, Viewing Deck, Armillary & Night Celestial Particles
  {
    const g = new THREE.Group();
    const ox = -2.75;
    const oz = -2.05;
    const obsBounds = getFootprintGroundBounds(ox, oz, 0.58, 0.58);
    const obsTopY = obsBounds.maxY + 0.04;
    const obsPlinthH = obsBounds.maxY - obsBounds.minY + 0.14;
    const obs = new THREE.Group();
    obs.position.set(ox, obsTopY, oz);
    obs.rotation.y = 0.42;

    const obsStaticRaw = new THREE.Group();
    const obsPlinth = new THREE.Mesh(
      new THREE.CylinderGeometry(0.56, 0.64, obsPlinthH, 10),
      mats.pathStone,
    );
    obsPlinth.position.y = -obsPlinthH * 0.5;
    obsPlinth.receiveShadow = true;
    obsStaticRaw.add(obsPlinth);

    const obsApron = new THREE.Mesh(
      new THREE.CylinderGeometry(0.52, 0.56, 0.07, 10),
      mats.pathStone,
    );
    obsApron.position.y = 0.035;
    obsApron.receiveShadow = true;
    obsStaticRaw.add(obsApron);

    // Lower stone base tower (y: 0 -> 0.72) with timber pilasters & warm arched entry
    const baseTower = new THREE.Mesh(
      new THREE.CylinderGeometry(0.39, 0.48, 0.72, 10),
      mats.slateStone,
    );
    baseTower.position.y = 0.36;
    baseTower.castShadow = true;
    obsStaticRaw.add(baseTower);

    const obsDoorFrame = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.28, 0.08), mats.wood);
    obsDoorFrame.position.set(0, 0.17, 0.44);
    obsStaticRaw.add(obsDoorFrame);

    const obsDoor = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.23, 0.05), mats.timberDark);
    obsDoor.position.set(0, 0.15, 0.465);
    obsStaticRaw.add(obsDoor);

    // Warm glowing entrance sconce lanterns
    [-0.14, 0.14].forEach((lx) => {
      const sconce = new THREE.Mesh(new THREE.SphereGeometry(0.032, 6, 5), mats.lanternGlow);
      sconce.position.set(lx, 0.24, 0.47);
      obsStaticRaw.add(sconce);
    });

    // Timber buttress pilasters around the stone base
    const obsPilasterGeo = new THREE.BoxGeometry(0.04, 0.68, 0.05);
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2 + Math.PI / 6;
      const pil = new THREE.Mesh(obsPilasterGeo, mats.wood);
      pil.position.set(Math.cos(a) * 0.42, 0.38, Math.sin(a) * 0.42);
      pil.rotation.y = -a;
      pil.rotation.z = 0.1;
      obsStaticRaw.add(pil);
    }

    // Cantilevered warm timber viewing gallery deck (y: 0.72 -> 0.90)
    const obsDeck = new THREE.Mesh(
      new THREE.CylinderGeometry(0.52, 0.48, 0.055, 10),
      mats.wood,
    );
    obsDeck.position.y = 0.74;
    obsDeck.castShadow = true;
    obsDeck.receiveShadow = true;
    obsStaticRaw.add(obsDeck);

    const obsRailPostGeo = new THREE.CylinderGeometry(0.016, 0.018, 0.16, 5);
    const obsCorbelGeo = new THREE.BoxGeometry(0.035, 0.11, 0.11);
    for (let i = 0; i < 10; i++) {
      const a = (i / 10) * Math.PI * 2;
      const rp = new THREE.Mesh(obsRailPostGeo, mats.timberDark);
      rp.position.set(Math.cos(a) * 0.48, 0.83, Math.sin(a) * 0.48);
      obsStaticRaw.add(rp);

      const cb = new THREE.Mesh(obsCorbelGeo, mats.timberDark);
      cb.position.set(Math.cos(a) * 0.42, 0.68, Math.sin(a) * 0.42);
      cb.rotation.y = -a + Math.PI / 2;
      obsStaticRaw.add(cb);
    }
    const obsRailRing = new THREE.Mesh(
      new THREE.TorusGeometry(0.48, 0.016, 5, 10),
      mats.wood,
    );
    obsRailRing.rotation.x = Math.PI / 2;
    obsRailRing.position.y = 0.9;
    obsStaticRaw.add(obsRailRing);

    const compassOrbGeo = new THREE.SphereGeometry(0.026, 6, 5);
    for (let c = 0; c < 4; c++) {
      const ca = (c / 4) * Math.PI * 2;
      const orb = new THREE.Mesh(compassOrbGeo, mats.brassMetal);
      orb.position.set(Math.cos(ca) * 0.48, 0.935, Math.sin(ca) * 0.48);
      obsStaticRaw.add(orb);
    }

    // Upper stone & timber clerestory drum with night-glowing windows (y: 0.74 -> 1.18)
    const upperDrum = new THREE.Mesh(
      new THREE.CylinderGeometry(0.35, 0.37, 0.44, 10),
      mats.slateStone,
    );
    upperDrum.position.y = 0.96;
    upperDrum.castShadow = true;
    obsStaticRaw.add(upperDrum);

    const upperTimberBand = new THREE.Mesh(
      new THREE.CylinderGeometry(0.385, 0.385, 0.075, 10),
      mats.wood,
    );
    upperTimberBand.position.y = 1.18;
    obsStaticRaw.add(upperTimberBand);

    for (let w = 0; w < 4; w++) {
      const wa = (w / 4) * Math.PI * 2;
      const wFrame = new THREE.Mesh(new THREE.BoxGeometry(0.13, 0.18, 0.05), mats.wood);
      wFrame.position.set(Math.sin(wa) * 0.355, 0.98, Math.cos(wa) * 0.355);
      wFrame.rotation.y = wa;
      obsStaticRaw.add(wFrame);

      const wLit = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.13, 0.04), mats.windowLit);
      wLit.position.set(Math.sin(wa) * 0.37, 0.98, Math.cos(wa) * 0.37);
      wLit.rotation.y = wa;
      obsStaticRaw.add(wLit);
    }

    // Pastel lavender dome + open viewing shutter ribs + glowing night slit accent
    const dome = new THREE.Mesh(
      new THREE.SphereGeometry(0.34, 10, 6, 0, Math.PI * 2, 0, Math.PI * 0.56),
      mats.roofLavender,
    );
    dome.position.y = 1.21;
    dome.castShadow = true;
    obsStaticRaw.add(dome);

    [-0.08, 0.08].forEach((ribX) => {
      const shutterRib = new THREE.Mesh(
        new THREE.TorusGeometry(0.345, 0.02, 5, 10, Math.PI * 0.52),
        mats.wood,
      );
      shutterRib.position.set(ribX, 1.21, 0);
      shutterRib.rotation.y = Math.PI / 2;
      obsStaticRaw.add(shutterRib);
    });

    const slitGlow = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.24, 0.07), mats.lanternGlow);
    slitGlow.position.set(0.1, 1.38, 0.22);
    slitGlow.rotation.x = -0.52;
    slitGlow.rotation.y = 0.45;
    obsStaticRaw.add(slitGlow);

    // Sculpted brass telescope emerging through the slit
    const scopeMount = new THREE.Mesh(
      new THREE.CylinderGeometry(0.032, 0.045, 0.14, 6),
      mats.wood,
    );
    scopeMount.position.set(0.11, 1.36, 0.16);
    obsStaticRaw.add(scopeMount);

    const scopeTube = new THREE.Mesh(
      new THREE.CylinderGeometry(0.048, 0.068, 0.46, 8),
      mats.brassMetal,
    );
    scopeTube.position.set(0.18, 1.48, 0.22);
    scopeTube.rotation.z = -0.58;
    scopeTube.rotation.y = 0.58;
    scopeTube.castShadow = true;
    obsStaticRaw.add(scopeTube);

    const scopeCollar = new THREE.Mesh(
      new THREE.CylinderGeometry(0.056, 0.056, 0.045, 8),
      mats.brassMetal,
    );
    scopeCollar.position.set(0.28, 1.59, 0.31);
    scopeCollar.rotation.z = -0.58;
    scopeCollar.rotation.y = 0.58;
    obsStaticRaw.add(scopeCollar);

    const scopeLens = new THREE.Mesh(new THREE.SphereGeometry(0.046, 6, 5), mats.lanternGlow);
    scopeLens.position.set(0.31, 1.62, 0.34);
    obsStaticRaw.add(scopeLens);

    obs.add(mergeGroupByMaterial(obsStaticRaw, trackGeo));

    // Rotating 3-ring brass armillary above the dome
    const armillaryRaw = new THREE.Group();
    const ringGeo = new THREE.CylinderGeometry(0.21, 0.21, 0.022, 16, 1, true);
    armillaryRaw.add(new THREE.Mesh(ringGeo, mats.brassMetal));
    const r2 = new THREE.Mesh(ringGeo, mats.brassMetal);
    r2.rotation.x = Math.PI / 2;
    armillaryRaw.add(r2);
    const r3 = new THREE.Mesh(ringGeo, mats.brassMetal);
    r3.rotation.z = Math.PI / 3;
    armillaryRaw.add(r3);
    armillaryRaw.add(new THREE.Mesh(new THREE.SphereGeometry(0.052, 8, 6), mats.lanternGlow));
    const armillary = mergeGroupByMaterial(armillaryRaw, trackGeo);
    armillary.position.set(0, 1.76, 0);
    obs.add(armillary);
    armillaryRings.push(armillary);

    // Soft floating celestial starlight particles around Observatory & sky at night
    const obsMoteCount = 26;
    const obsMoteGeo = trackGeo(new THREE.OctahedronGeometry(0.036, 0));
    const obsMoteMat = new THREE.MeshBasicMaterial({
      color: '#dce9ff',
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    localMaterials.push(obsMoteMat);
    const obsMotes = new THREE.InstancedMesh(obsMoteGeo, obsMoteMat, obsMoteCount);
    obsMotes.frustumCulled = false;
    obsMotes.visible = false;
    const obsMoteSpecs = Array.from({ length: obsMoteCount }, (_, i) => ({
      angle: (i / obsMoteCount) * Math.PI * 2,
      radius: 0.85 + (i % 5) * 0.72,
      baseY: 1.25 + (i % 6) * 0.42,
      speed: 0.14 + (i % 4) * 0.06,
      bobSpeed: 0.9 + (i % 5) * 0.28,
      phase: i * 0.85,
      scale: 0.65 + (i % 3) * 0.26,
    }));
    const obsMotePalette = ['#eef5ff', '#d6c7ff', '#ffe9ad', '#b8e8ff'];
    for (let i = 0; i < obsMoteCount; i++) {
      obsMotes.setColorAt(i, new THREE.Color(obsMotePalette[i % obsMotePalette.length]));
    }
    if (obsMotes.instanceColor) obsMotes.instanceColor.needsUpdate = true;
    obs.add(obsMotes);
    observatoryMotes = {
      motes: obsMotes,
      moteMat: obsMoteMat,
      moteSpecs: obsMoteSpecs,
    };

    // Invisible tap collider mesh for click/tap Starry Night FX toggle
    const tapMat = new THREE.MeshBasicMaterial({
      transparent: true,
      opacity: 0,
      depthWrite: false,
      colorWrite: false,
    });
    localMaterials.push(tapMat);
    const tapCollider = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(0.74, 0.8, 2.25, 10)),
      tapMat,
    );
    tapCollider.name = 'observatory-tap-target';
    tapCollider.position.y = 1.05;
    obs.add(tapCollider);
    observatoryTapTarget = tapCollider;

    observatoryGlowMat = new THREE.SpriteMaterial({
      map: mats.glowHaloTexture,
      color: 0xa6caff,
      transparent: true,
      opacity: 0.22,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    localMaterials.push(observatoryGlowMat);
    observatoryGlowSprite = new THREE.Sprite(observatoryGlowMat);
    observatoryGlowSprite.position.set(0, 1.72, 0);
    observatoryGlowSprite.scale.setScalar(1.38);
    obs.add(observatoryGlowSprite);

    g.add(obs);

    // Subtle stone astrolabe markers framing the terrace
    const monoRaw = new THREE.Group();
    const monoGeo = new THREE.BoxGeometry(0.12, 0.44, 0.09);
    const monoCapGeo = new THREE.SphereGeometry(0.036, 6, 5);
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      const mx = ox + Math.cos(a) * 1.1;
      const mz = oz + Math.sin(a) * 1.1;
      const my = groundHeightAt(mx, mz);
      const stone = new THREE.Mesh(monoGeo, mats.slateStone);
      stone.position.set(mx, my + 0.16, mz);
      stone.rotation.y = -a;
      stone.castShadow = true;
      monoRaw.add(stone);

      const capGlow = new THREE.Mesh(monoCapGeo, mats.lanternGlow);
      capGlow.position.set(mx, my + 0.4, mz);
      monoRaw.add(capGlow);
    }
    g.add(mergeGroupByMaterial(monoRaw, trackGeo));

    // 4 Additional Smaller Visual-Only Floating Satellite Islands cleanly outside expanded rim
    const isletSpecs = [
      { angle: 0.65, orbitRadius: 8.85, baseY: 0.75, scale: 0.88, prop: 'pine', label: 'Pine Islet', glowHex: 0xa8f0c8, bobSpeed: 0.72, orbitSpeed: 0.045 },
      { angle: 2.35, orbitRadius: 9.55, baseY: 1.25, scale: 0.72, prop: 'crystal', label: 'Crystal Spire Islet', glowHex: 0xd1b3ff, bobSpeed: 0.88, orbitSpeed: -0.038 },
      { angle: 3.95, orbitRadius: 9.15, baseY: 0.25, scale: 0.94, prop: 'bush', label: 'Blossom Islet', glowHex: 0xf7b9d4, bobSpeed: 0.65, orbitSpeed: 0.032 },
      { angle: 5.35, orbitRadius: 10.05, baseY: 0.95, scale: 0.66, prop: 'lantern', label: 'Lantern Cairn Islet', glowHex: 0xffd992, bobSpeed: 0.96, orbitSpeed: -0.042 },
    ];
    const satTapGeo = trackGeo(new THREE.SphereGeometry(1.18, 10, 8));
    const satTapMat = new THREE.MeshBasicMaterial({
      transparent: true,
      opacity: 0,
      depthWrite: false,
      colorWrite: false,
    });
    localMaterials.push(satTapMat);

    isletSpecs.forEach((isSpec, idx) => {
      const iRaw = new THREE.Group();
      const underCone = new THREE.Mesh(new THREE.ConeGeometry(0.68, 0.88, 7), mats.cliffPrimary);
      underCone.rotation.x = Math.PI;
      underCone.position.y = -0.44;
      underCone.castShadow = true;
      iRaw.add(underCone);

      const rockSkirt = new THREE.Mesh(new THREE.CylinderGeometry(0.74, 0.62, 0.16, 7), mats.cliffSecondary);
      rockSkirt.position.y = -0.02;
      iRaw.add(rockSkirt);

      const turf = new THREE.Mesh(new THREE.CylinderGeometry(0.7, 0.73, 0.1, 7), mats.grass);
      turf.position.y = 0.09;
      turf.receiveShadow = true;
      iRaw.add(turf);

      if (isSpec.prop === 'pine') {
        const tr = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.08, 0.34, 6), mats.trunk);
        tr.position.set(0.05, 0.28, 0);
        iRaw.add(tr);
        const cn = new THREE.Mesh(new THREE.ConeGeometry(0.28, 0.56, 7), mats.leafSage);
        cn.position.set(0.05, 0.62, 0);
        cn.castShadow = true;
        iRaw.add(cn);
      } else if (isSpec.prop === 'crystal') {
        const spire = new THREE.Mesh(new THREE.ConeGeometry(0.14, 0.52, 5), mats.roofLavender);
        spire.position.set(0, 0.36, 0);
        iRaw.add(spire);
        const rock = new THREE.Mesh(new THREE.DodecahedronGeometry(0.14, 0), mats.rockPrimary);
        rock.position.set(-0.22, 0.2, 0.14);
        iRaw.add(rock);
      } else if (isSpec.prop === 'bush') {
        const b1 = new THREE.Mesh(new THREE.SphereGeometry(0.22, 7, 5), mats.leafMint);
        b1.position.set(-0.14, 0.26, 0.05);
        iRaw.add(b1);
        const b2 = new THREE.Mesh(new THREE.SphereGeometry(0.17, 7, 5), mats.leafBlossom);
        b2.position.set(0.18, 0.24, -0.08);
        iRaw.add(b2);
      } else {
        const pillar = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.32, 0.16), mats.slateStone);
        pillar.position.set(0, 0.26, 0);
        iRaw.add(pillar);
        const orb = new THREE.Mesh(new THREE.SphereGeometry(0.085, 7, 5), mats.lanternGlow);
        orb.position.set(0, 0.46, 0);
        iRaw.add(orb);
      }

      const isletMeshGroup = mergeGroupByMaterial(iRaw, trackGeo);
      const beaconMat = new THREE.SpriteMaterial({
        map: mats.glowHaloTexture,
        color: isSpec.glowHex,
        transparent: true,
        opacity: 0.16,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      localMaterials.push(beaconMat);
      const beaconSprite = new THREE.Sprite(beaconMat);
      beaconSprite.position.set(0, 0.24, 0);
      beaconSprite.scale.setScalar(2.4);
      isletMeshGroup.add(beaconSprite);

      const tapTarget = new THREE.Mesh(satTapGeo, satTapMat);
      tapTarget.position.set(0, 0.12, 0);
      tapTarget.userData = {
        obsSatelliteIndex: idx,
        obsSatelliteLabel: isSpec.label,
      };
      isletMeshGroup.add(tapTarget);
      observatorySatelliteTargets.push(tapTarget);

      isletMeshGroup.scale.setScalar(isSpec.scale);
      isletMeshGroup.position.set(
        Math.cos(isSpec.angle) * isSpec.orbitRadius,
        isSpec.baseY,
        Math.sin(isSpec.angle) * isSpec.orbitRadius,
      );
      g.add(isletMeshGroup);
      observatoryIslets.push({
        group: isletMeshGroup,
        beaconSprite,
        beaconMat,
        tapTarget,
        label: isSpec.label,
        baseAngle: isSpec.angle,
        orbitRadius: isSpec.orbitRadius,
        baseY: isSpec.baseY,
        bobSpeed: isSpec.bobSpeed,
        orbitSpeed: isSpec.orbitSpeed,
        phase: idx * 1.45,
      });
    });

    addLanternPosts(
      g,
      'legacy_stone_observatory',
      [
        { x: -1.18, z: 1.82, rotY: 0.4 },
        { x: 0.35, z: 1.65, rotY: -0.6 },
        { x: -1.62, z: -0.65, rotY: 2.1 },
        { x: -2.15, z: -1.05, rotY: 0.9 },
      ],
      false,
      0xa6caff,
      new THREE.Vector3(ox + 0.35, obsTopY + 1.15, oz + 0.35),
    );
    modules['legacy_stone_observatory'] = g;
  }

  // 10C. legacy_temple: Arched Open Sanctuary Cloister + Persistent Soft Aura + Unique Elder Villager
  {
    const g = new THREE.Group();
    const tx = -2.75;
    const tz = -2.05;
    const tBounds = getFootprintGroundBounds(tx, tz, 0.88, 0.88);
    const templeTopY = tBounds.maxY + 0.02;
    const subPlinthH = tBounds.maxY - tBounds.minY + 0.14;
    const temple = new THREE.Group();
    temple.position.set(tx, templeTopY, tz);
    temple.rotation.y = 0.62;

    const tStaticRaw = new THREE.Group();
    const subPlinth = new THREE.Mesh(
      new THREE.CylinderGeometry(0.86, 0.94, subPlinthH, 8),
      mats.pathStone,
    );
    subPlinth.position.y = -subPlinthH * 0.5;
    subPlinth.receiveShadow = true;
    tStaticRaw.add(subPlinth);

    // Two-tier octagonal limestone courtyard plinth & wide welcoming front steps
    const step1 = new THREE.Mesh(
      new THREE.CylinderGeometry(0.78, 0.86, 0.11, 8),
      mats.templeMarble,
    );
    step1.position.y = 0.055;
    step1.receiveShadow = true;
    tStaticRaw.add(step1);

    const step2 = new THREE.Mesh(
      new THREE.CylinderGeometry(0.66, 0.72, 0.11, 8),
      mats.templeMarble,
    );
    step2.position.y = 0.165;
    step2.receiveShadow = true;
    tStaticRaw.add(step2);

    const frontStairLower = new THREE.Mesh(
      new THREE.BoxGeometry(0.42, 0.08, 0.28),
      mats.templeMarble,
    );
    frontStairLower.position.set(0, 0.04, 0.74);
    frontStairLower.receiveShadow = true;
    tStaticRaw.add(frontStairLower);

    const frontStairUpper = new THREE.Mesh(
      new THREE.BoxGeometry(0.36, 0.14, 0.18),
      mats.templeMarble,
    );
    frontStairUpper.position.set(0, 0.12, 0.65);
    frontStairUpper.receiveShadow = true;
    tStaticRaw.add(frontStairUpper);

    // Flanking stone flower/moss planters beside stairs
    [-0.28, 0.28].forEach((px) => {
      const planter = new THREE.Mesh(
        new THREE.CylinderGeometry(0.085, 0.095, 0.1, 6),
        mats.templeMarble,
      );
      planter.position.set(px, 0.24, 0.58);
      tStaticRaw.add(planter);

      const moss = new THREE.Mesh(new THREE.SphereGeometry(0.068, 6, 5), mats.leafMint);
      moss.position.set(px, 0.3, 0.58);
      moss.scale.set(1.0, 0.65, 1.0);
      tStaticRaw.add(moss);
    });

    // Calm open central sanctuary courtyard: shallow reflecting water basin + lotus altar pedestal
    const basinRim = new THREE.Mesh(
      new THREE.TorusGeometry(0.24, 0.035, 5, 10),
      mats.templeMarble,
    );
    basinRim.rotation.x = Math.PI / 2;
    basinRim.position.y = 0.23;
    tStaticRaw.add(basinRim);

    const centralPedestal = new THREE.Mesh(
      new THREE.CylinderGeometry(0.09, 0.12, 0.22, 8),
      mats.templeMarble,
    );
    centralPedestal.position.y = 0.31;
    tStaticRaw.add(centralPedestal);

    const altarBowl = new THREE.Mesh(
      new THREE.CylinderGeometry(0.11, 0.06, 0.05, 8),
      mats.templeGold,
    );
    altarBowl.position.y = 0.43;
    tStaticRaw.add(altarBowl);

    // 6 Slender Colonnade Pillars + 6 Gentle Stone Arches framing the open sanctuary
    const colRadius = 0.56;
    const colGeo = new THREE.CylinderGeometry(0.04, 0.05, 0.64, 8);
    const capBlockGeo = new THREE.CylinderGeometry(0.068, 0.052, 0.05, 8);
    const archSpanHalf = colRadius * Math.sin(Math.PI / 6); // 0.28
    const archMidDist = colRadius * Math.cos(Math.PI / 6); // 0.485
    const archGeo = new THREE.TorusGeometry(archSpanHalf - 0.02, 0.038, 6, 10, Math.PI);

    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2 + Math.PI / 6;
      const cx = Math.cos(a) * colRadius;
      const cz = Math.sin(a) * colRadius;

      const col = new THREE.Mesh(colGeo, mats.templeMarble);
      col.position.set(cx, 0.53, cz);
      col.castShadow = true;
      tStaticRaw.add(col);

      const capBlock = new THREE.Mesh(capBlockGeo, mats.templeMarble);
      capBlock.position.set(cx, 0.85, cz);
      tStaticRaw.add(capBlock);

      // Gentle stone arch connecting column i to column (i + 1)
      const midA = a + Math.PI / 6;
      const arch = new THREE.Mesh(archGeo, mats.templeMarble);
      arch.position.set(Math.cos(midA) * archMidDist, 0.84, Math.sin(midA) * archMidDist);
      arch.rotation.y = -midA + Math.PI / 2;
      arch.castShadow = true;
      tStaticRaw.add(arch);
    }

    // Airy ring cornice + gentle pastel-gold & marble ribbed canopy dome
    const cornice = new THREE.Mesh(
      new THREE.TorusGeometry(0.56, 0.055, 6, 12),
      mats.templeMarble,
    );
    cornice.rotation.x = Math.PI / 2;
    cornice.position.y = 1.07;
    cornice.castShadow = true;
    tStaticRaw.add(cornice);

    const roofCanopy = new THREE.Mesh(
      new THREE.SphereGeometry(0.5, 12, 6, 0, Math.PI * 2, 0, Math.PI * 0.44),
      mats.templeGold,
    );
    roofCanopy.position.y = 1.08;
    roofCanopy.scale.set(1.06, 0.85, 1.06);
    roofCanopy.castShadow = true;
    tStaticRaw.add(roofCanopy);

    // Sculpted marble arch ribs over the gold canopy
    const canopyRibGeo = new THREE.TorusGeometry(0.49, 0.024, 5, 10, Math.PI);
    for (let r = 0; r < 3; r++) {
      const rib = new THREE.Mesh(canopyRibGeo, mats.templeMarble);
      rib.position.y = 1.08;
      rib.scale.set(1.06, 0.85, 1.06);
      rib.rotation.y = (r * Math.PI) / 3;
      tStaticRaw.add(rib);
    }

    const spireFinial = new THREE.Mesh(new THREE.ConeGeometry(0.065, 0.24, 8), mats.templeGold);
    spireFinial.position.y = 1.56;
    tStaticRaw.add(spireFinial);

    temple.add(mergeGroupByMaterial(tStaticRaw, trackGeo));

    // Serene central water disk + delicate lotus blossom inside the sanctuary basin
    const basinWater = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(0.22, 0.22, 0.018, 10)),
      mats.water,
    );
    basinWater.position.y = 0.225;
    temple.add(basinWater);

    const lotusRaw = new THREE.Group();
    const lotusPad = new THREE.Mesh(
      new THREE.CylinderGeometry(0.062, 0.062, 0.01, 7),
      mats.leafMint,
    );
    lotusPad.position.set(-0.12, 0.236, 0.09);
    lotusRaw.add(lotusPad);

    const lotusFlower = new THREE.Mesh(
      new THREE.SphereGeometry(0.032, 6, 5),
      mats.leafBlossom,
    );
    lotusFlower.position.set(-0.12, 0.252, 0.09);
    lotusFlower.scale.set(1.1, 0.78, 1.1);
    lotusRaw.add(lotusFlower);

    // Quiet oil lamp bowls atop courtyard planters casting dusk/night warmth
    [-0.28, 0.28].forEach((px) => {
      const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.032, 6, 5), mats.lanternGlow);
      lamp.position.set(px, 0.34, 0.58);
      lotusRaw.add(lamp);
    });
    temple.add(mergeGroupByMaterial(lotusRaw, trackGeo));

    // Persistent Luminous Sanctuary Aura Visuals (deepening softly at dusk & night)
    const haloMat = new THREE.MeshBasicMaterial({
      color: '#ffe6a3',
      transparent: true,
      opacity: 0.42,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    localMaterials.push(haloMat);
    const haloGeo = trackGeo(new THREE.RingGeometry(0.86, 1.38, 32));
    haloGeo.rotateX(-Math.PI / 2);
    const haloRing = new THREE.Mesh(haloGeo, haloMat);
    haloRing.position.y = 0.025;
    temple.add(haloRing);

    const auraMat = new THREE.MeshBasicMaterial({
      color: '#ffdf8c',
      transparent: true,
      opacity: 0.11,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    localMaterials.push(auraMat);
    const auraDome = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(0.84, 1.06, 1.75, 16, 1, true)),
      auraMat,
    );
    auraDome.position.y = 0.88;
    temple.add(auraDome);

    // Floating luminous lotus orb hovering calmly inside the open sanctuary space
    const altarOrb = new THREE.Mesh(trackGeo(new THREE.OctahedronGeometry(0.085, 1)), mats.templeGold);
    altarOrb.position.set(0, 0.62, 0);
    temple.add(altarOrb);

    const moteCount = 18;
    const auraMoteGeo = trackGeo(new THREE.SphereGeometry(0.03, 5, 4));
    const auraMotes = new THREE.InstancedMesh(auraMoteGeo, mats.fireflyGlow, moteCount);
    auraMotes.frustumCulled = false;
    temple.add(auraMotes);
    const moteSpecs = Array.from({ length: moteCount }, (_, i) => ({
      radius: 0.64 + (i % 4) * 0.19,
      speed: 0.38 + (i % 5) * 0.09,
      phase: (i / moteCount) * Math.PI * 2,
      baseY: 0.25 + (i % 6) * 0.22,
    }));

    const templeGlowMat = new THREE.SpriteMaterial({
      map: mats.glowHaloTexture,
      color: 0xffe599,
      transparent: true,
      opacity: 0.32,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    localMaterials.push(templeGlowMat);
    const templeGlowSprite = new THREE.Sprite(templeGlowMat);
    templeGlowSprite.position.set(0, 0.72, 0);
    templeGlowSprite.scale.setScalar(1.55);
    temple.add(templeGlowSprite);

    templeAura = {
      haloRing,
      auraDome,
      haloMat,
      auraMat,
      glowSprite: templeGlowSprite,
      glowMat: templeGlowMat,
      motes: auraMotes,
      moteSpecs,
      altarOrb,
    };

    const templeHit = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(0.92, 0.96, 1.75, 10)),
      tapTargetMat,
    );
    templeHit.position.set(0, 0.85, 0);
    temple.add(templeHit);
    registerWorldTouch(templeHit, {
      id: 'landmark-temple',
      kind: 'temple',
      label: 'Sanctuary Temple',
      worldX: tx,
      worldY: templeTopY + 0.85,
      worldZ: tz,
      moduleKey: 'legacy_temple',
    });

    g.add(temple);

    // Unique Elder Villager (Cream Linen Robe, Soft Pastel Mantle & Gold Stole, Long White Beard & Walking Cane)
    {
      const elder = new THREE.Group();

      const innerRobeGeo = trackGeo(new THREE.CylinderGeometry(0.072, 0.118, 0.26, 8));
      innerRobeGeo.translate(0, 0.16, 0);
      const innerRobe = new THREE.Mesh(innerRobeGeo, mats.leaderRobeCream);
      innerRobe.castShadow = true;
      elder.add(innerRobe);

      const outerCloakGeo = trackGeo(
        new THREE.CylinderGeometry(0.082, 0.132, 0.23, 8, 1, false, Math.PI * 0.22, Math.PI * 1.56),
      );
      outerCloakGeo.translate(0, 0.15, 0);
      const outerCloak = new THREE.Mesh(outerCloakGeo, mats.leaderRobeBurgundy);
      outerCloak.castShadow = true;
      elder.add(outerCloak);

      const stole = new THREE.Mesh(
        trackGeo(new THREE.BoxGeometry(0.055, 0.21, 0.17)),
        mats.templeGold,
      );
      stole.position.set(0, 0.22, 0.01);
      elder.add(stole);

      const head = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.072, 8, 6)), mats.villagerSkin);
      head.position.y = 0.37;
      head.castShadow = true;
      elder.add(head);

      const whiteHair = new THREE.Mesh(
        trackGeo(new THREE.SphereGeometry(0.076, 8, 5, 0, Math.PI * 2, 0, Math.PI * 0.56)),
        mats.whiteBeard,
      );
      whiteHair.position.y = 0.38;
      elder.add(whiteHair);

      const capCrown = new THREE.Mesh(
        trackGeo(new THREE.CylinderGeometry(0.054, 0.07, 0.075, 8)),
        mats.leaderRobeBurgundy,
      );
      capCrown.position.y = 0.45;
      elder.add(capCrown);

      const capTrim = new THREE.Mesh(
        trackGeo(new THREE.CylinderGeometry(0.072, 0.074, 0.022, 8)),
        mats.templeGold,
      );
      capTrim.position.y = 0.42;
      elder.add(capTrim);

      // Long Flowing White Beard + Mustache
      const beardConeGeo = trackGeo(new THREE.ConeGeometry(0.048, 0.145, 6));
      beardConeGeo.rotateX(Math.PI);
      const beard = new THREE.Mesh(beardConeGeo, mats.whiteBeard);
      beard.position.set(0, 0.285, 0.06);
      elder.add(beard);

      const mustache = new THREE.Mesh(
        trackGeo(new THREE.BoxGeometry(0.068, 0.02, 0.028)),
        mats.whiteBeard,
      );
      mustache.position.set(0, 0.34, 0.068);
      elder.add(mustache);

      const armGeo = trackGeo(new THREE.CylinderGeometry(0.024, 0.028, 0.14, 6));
      armGeo.translate(0, -0.065, 0);
      const armL = new THREE.Mesh(armGeo, mats.leaderRobeCream);
      armL.position.set(-0.098, 0.28, 0);
      elder.add(armL);

      const armR = new THREE.Mesh(armGeo, mats.leaderRobeCream);
      armR.position.set(0.098, 0.28, 0);
      elder.add(armR);

      // Walking Cane attached to right hand
      const caneGroup = new THREE.Group();
      caneGroup.position.set(0.015, -0.11, 0.04);
      const caneShaft = new THREE.Mesh(
        trackGeo(new THREE.CylinderGeometry(0.01, 0.012, 0.34, 5)),
        mats.wood,
      );
      caneShaft.position.y = -0.02;
      caneShaft.castShadow = true;
      caneGroup.add(caneShaft);

      const caneHandle = new THREE.Mesh(
        trackGeo(new THREE.SphereGeometry(0.024, 6, 5)),
        mats.templeGold,
      );
      caneHandle.position.set(0, 0.16, 0.012);
      caneGroup.add(caneHandle);

      const caneCrook = new THREE.Mesh(
        trackGeo(new THREE.BoxGeometry(0.018, 0.02, 0.05)),
        mats.templeGold,
      );
      caneCrook.position.set(0, 0.155, -0.01);
      caneGroup.add(caneCrook);

      armR.add(caneGroup);

      const legGeo = trackGeo(new THREE.CylinderGeometry(0.022, 0.018, 0.08, 5));
      legGeo.translate(0, -0.04, 0);
      const legL = new THREE.Mesh(legGeo, mats.deerDark);
      legL.position.set(-0.035, 0.08, 0);
      elder.add(legL);
      const legR = new THREE.Mesh(legGeo, mats.deerDark);
      legR.position.set(0.035, 0.08, 0);
      elder.add(legR);

      elder.scale.setScalar(1.12);
      const elderHit = new THREE.Mesh(villagerHitGeo, tapTargetMat);
      elderHit.position.y = 0.28;
      elder.add(elderHit);
      g.add(elder);

      // Walk calmly along the open sanctuary forecourt promenade clear of steps, planters & posts
      pushInteractiveVillager(
        { group: elder, armL, armR, legL, legR, hitMesh: elderHit },
        {
          group: elder,
          armL,
          armR,
          legL,
          legR,
          mode: 'walk',
          centerX: -1.86,
          centerZ: -1.08,
          radiusX: 0.28,
          radiusZ: 0.24,
          speed: 0.34,
          phase: 0.6,
          baseRotY: 0,
        },
        'legacy_temple',
        'Sanctuary Elder',
      );
    }

    addLanternPosts(
      g,
      'legacy_temple',
      [
        { x: -1.12, z: 1.75, rotY: 0.4 },
        { x: 0.38, z: 1.82, rotY: -0.5 },
        { x: -1.62, z: -1.65, rotY: 0.9 },
        { x: -2.62, z: -0.78, rotY: 0.5 },
      ],
      false,
      0xffe082,
      new THREE.Vector3(tx + 0.45, templeTopY + 0.95, tz + 0.45),
    );
    modules['legacy_temple'] = g;
  }

  // 10D. legacy_excavation: Partially Buried Ancient Monolith, Earth Mounds & Periodic Scattered Finds
  {
    const g = new THREE.Group();
    const ex = -2.75;
    const ez = -2.05;
    const exBounds = getFootprintGroundBounds(ex, ez, 0.96, 0.96);
    const exTopY = exBounds.maxY + 0.02;
    const exPlinthH = exBounds.maxY - exBounds.minY + 0.16;

    const exMoundMat = new THREE.MeshStandardMaterial({
      color: '#8f7b65',
      roughness: 0.94,
      metalness: 0.0,
      flatShading: true,
    });
    const exInlayMat = new THREE.MeshStandardMaterial({
      color: '#9ee8d8',
      emissive: '#6ad1be',
      emissiveIntensity: 0.32,
      roughness: 0.36,
      metalness: 0.15,
      flatShading: true,
    });
    localMaterials.push(exMoundMat, exInlayMat);

    const digSite = new THREE.Group();
    digSite.position.set(ex, exTopY, ez);
    digSite.rotation.y = 0.48;

    const exRaw = new THREE.Group();

    // Sunken bedrock slab framing the central excavation trench
    const baseCollar = new THREE.Mesh(
      new THREE.CylinderGeometry(0.92, 1.02, exPlinthH, 10),
      exMoundMat,
    );
    baseCollar.position.y = -exPlinthH * 0.5;
    baseCollar.receiveShadow = true;
    exRaw.add(baseCollar);

    const trenchFloor = new THREE.Mesh(
      new THREE.CylinderGeometry(0.68, 0.72, 0.06, 10),
      mats.slateStone,
    );
    trenchFloor.position.y = 0.02;
    trenchFloor.receiveShadow = true;
    exRaw.add(trenchFloor);

    // Sculpted earth mounds framing the excavation rim (quiet geological contour)
    const rimMoundGeo = new THREE.SphereGeometry(0.24, 7, 5);
    for (let i = 0; i < 9; i++) {
      const a = (i / 9) * Math.PI * 2 + 0.2;
      if (Math.abs(Math.sin(a - Math.PI * 0.5)) < 0.25 && Math.cos(a - Math.PI * 0.5) > 0) continue;
      const mound = new THREE.Mesh(rimMoundGeo, exMoundMat);
      mound.position.set(Math.cos(a) * 0.78, 0.05, Math.sin(a) * 0.78);
      mound.scale.set(1.25 + (i % 2) * 0.22, 0.42 + (i % 3) * 0.09, 0.95);
      mound.rotation.y = -a;
      mound.receiveShadow = true;
      exRaw.add(mound);
    }

    // Main tall partially buried tilted stone monolith (strong vertical silhouette)
    const monolithPivot = new THREE.Group();
    monolithPivot.position.set(-0.04, -0.05, -0.04);
    monolithPivot.rotation.set(0.06, 0.18, -0.11);

    const monoShaft = new THREE.Mesh(
      new THREE.CylinderGeometry(0.22, 0.34, 1.92, 6),
      mats.pathStone,
    );
    monoShaft.position.y = 0.96;
    monoShaft.castShadow = true;
    monoShaft.receiveShadow = true;
    monolithPivot.add(monoShaft);

    const monoCrown = new THREE.Mesh(
      new THREE.ConeGeometry(0.23, 0.34, 6),
      mats.slateStone,
    );
    monoCrown.position.y = 2.08;
    monoCrown.castShadow = true;
    monolithPivot.add(monoCrown);

    // Recessed weathered flank stone fracture slab
    const monoSlab = new THREE.Mesh(new THREE.BoxGeometry(0.14, 1.18, 0.24), mats.slateStone);
    monoSlab.position.set(-0.22, 0.58, 0.06);
    monoSlab.rotation.z = 0.06;
    monoSlab.castShadow = true;
    monolithPivot.add(monoSlab);

    // Soft pastel carved inlay bands & celestial eye motif across the monolith face
    [0.58, 1.06, 1.52].forEach((by, bIdx) => {
      const band = new THREE.Mesh(
        new THREE.CylinderGeometry(0.3 - bIdx * 0.032, 0.31 - bIdx * 0.032, 0.042, 6),
        exInlayMat,
      );
      band.position.y = by;
      monolithPivot.add(band);
    });

    const glyphRing = new THREE.Mesh(new THREE.TorusGeometry(0.082, 0.018, 5, 10), exInlayMat);
    glyphRing.position.set(0, 1.32, 0.25);
    glyphRing.rotation.x = -0.05;
    monolithPivot.add(glyphRing);

    exRaw.add(monolithPivot);

    // Companion half-buried weathered lintel stone & leaning flank stela
    const subStela = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.86, 0.16), mats.slateStone);
    subStela.position.set(0.42, 0.32, -0.22);
    subStela.rotation.set(-0.14, -0.4, 0.22);
    subStela.castShadow = true;
    exRaw.add(subStela);

    const fallenLintel = new THREE.Mesh(new THREE.BoxGeometry(0.54, 0.16, 0.22), mats.pathStone);
    fallenLintel.position.set(-0.38, 0.08, 0.34);
    fallenLintel.rotation.set(0.12, 0.45, -0.18);
    fallenLintel.castShadow = true;
    exRaw.add(fallenLintel);

    // Delicate wooden archaeological perimeter stakes + taut linen survey cords + basket
    const stakeGeo = new THREE.CylinderGeometry(0.015, 0.018, 0.24, 5);
    const cordGeo = new THREE.BoxGeometry(0.46, 0.008, 0.008);
    const stakeCoords: Array<[number, number]> = [
      [-0.58, 0.56],
      [-0.14, 0.74],
      [0.36, 0.64],
      [0.64, 0.28],
    ];
    for (let s = 0; s < stakeCoords.length; s++) {
      const [sx, sz] = stakeCoords[s];
      const st = new THREE.Mesh(stakeGeo, mats.wood);
      st.position.set(sx, 0.13, sz);
      exRaw.add(st);
      if (s < stakeCoords.length - 1) {
        const [nx, nz] = stakeCoords[s + 1];
        const cord = new THREE.Mesh(cordGeo, mats.sailCloth);
        cord.position.set((sx + nx) * 0.5, 0.21, (sz + nz) * 0.5);
        cord.rotation.y = -Math.atan2(nz - sz, nx - sx);
        exRaw.add(cord);
      }
    }

    const basket = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.065, 0.11, 7), mats.roofThatch);
    basket.position.set(0.28, 0.09, 0.44);
    basket.castShadow = true;
    exRaw.add(basket);

    const ancientRelicBowl = new THREE.Mesh(new THREE.SphereGeometry(0.062, 7, 5), mats.brassMetal);
    ancientRelicBowl.position.set(-0.26, 0.06, 0.48);
    ancientRelicBowl.scale.set(1.15, 0.65, 1.15);
    exRaw.add(ancientRelicBowl);

    digSite.add(mergeGroupByMaterial(exRaw, trackGeo));

    // Gentle floating pollen/dust glints circling the ancient monolith
    const exMoteCount = 18;
    const exMoteGeo = trackGeo(new THREE.OctahedronGeometry(0.028, 0));
    const exMoteMat = new THREE.MeshBasicMaterial({
      color: '#a8f2df',
      transparent: true,
      opacity: 0.42,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    localMaterials.push(exMoteMat);
    const exMotes = new THREE.InstancedMesh(exMoteGeo, exMoteMat, exMoteCount);
    exMotes.frustumCulled = false;
    digSite.add(exMotes);
    const exMoteSpecs = Array.from({ length: exMoteCount }, (_, i) => ({
      angle: (i / exMoteCount) * Math.PI * 2,
      radius: 0.42 + (i % 4) * 0.18,
      baseY: 0.25 + (i % 5) * 0.34,
      speed: 0.22 + (i % 3) * 0.08,
      phase: i * 1.1,
    }));

    const exHit = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(0.85, 0.96, 2.2, 8)),
      tapTargetMat,
    );
    exHit.position.set(0, 1.0, 0);
    digSite.add(exHit);
    registerWorldTouch(exHit, {
      id: 'landmark-excavation',
      kind: 'monolith',
      label: 'Ancient Excavation',
      worldX: ex,
      worldY: exTopY + 1.0,
      worldZ: ez,
      moduleKey: 'legacy_excavation',
    });

    g.add(digSite);

    // 6 Quiet Scattered Half-Buried Island Treasures (gradually emerging over time)
    const treasures: ExcavationAnim['treasures'] = [];
    const spotMoundGeo = trackGeo(new THREE.CylinderGeometry(0.18, 0.24, 0.075, 8));
    const glintTex = mats.glowHaloTexture;

    EXCAVATION_TREASURE_CATALOG.forEach((trDef, idx) => {
      const spotY = groundHeightAt(trDef.x, trDef.z);
      const tGroup = new THREE.Group();
      tGroup.position.set(trDef.x, spotY, trDef.z);
      tGroup.rotation.y = idx * 1.15 + 0.35;

      const earthCollar = new THREE.Mesh(spotMoundGeo, exMoundMat);
      earthCollar.position.y = 0.015;
      earthCollar.receiveShadow = true;
      tGroup.add(earthCollar);

      const objPivot = new THREE.Group();
      const concealedY = -0.025;
      const revealedY = 0.042;
      objPivot.position.y = concealedY;

      if (trDef.kind === 'amphora') {
        const jar = new THREE.Mesh(
          trackGeo(new THREE.CylinderGeometry(0.055, 0.095, 0.16, 8)),
          mats.leafMint,
        );
        jar.rotation.set(0.32, 0.2, 0.18);
        jar.castShadow = true;
        objPivot.add(jar);
        const lip = new THREE.Mesh(trackGeo(new THREE.TorusGeometry(0.058, 0.014, 5, 8)), mats.templeMarble);
        lip.rotation.x = Math.PI / 2 + 0.32;
        lip.position.y = 0.07;
        objPivot.add(lip);
      } else if (trDef.kind === 'dial' || trDef.kind === 'compass') {
        const disc = new THREE.Mesh(
          trackGeo(new THREE.CylinderGeometry(0.11, 0.12, 0.045, 10)),
          trDef.kind === 'dial' ? mats.templeGold : mats.slateStone,
        );
        disc.rotation.set(0.28, 0.15, -0.22);
        disc.castShadow = true;
        objPivot.add(disc);
        const ring = new THREE.Mesh(trackGeo(new THREE.TorusGeometry(0.072, 0.012, 5, 10)), exInlayMat);
        ring.rotation.x = Math.PI / 2 + 0.28;
        ring.position.y = 0.025;
        objPivot.add(ring);
      } else if (trDef.kind === 'bowl') {
        const bowl = new THREE.Mesh(
          trackGeo(new THREE.SphereGeometry(0.095, 8, 5, 0, Math.PI * 2, Math.PI * 0.4, Math.PI * 0.6)),
          mats.brassMetal,
        );
        bowl.rotation.z = 0.34;
        bowl.position.y = 0.03;
        bowl.castShadow = true;
        objPivot.add(bowl);
      } else if (trDef.kind === 'ammonite') {
        const shell = new THREE.Mesh(trackGeo(new THREE.TorusGeometry(0.078, 0.032, 6, 12, Math.PI * 1.65)), mats.tentCream);
        shell.rotation.set(0.6, 0.2, 0.4);
        shell.position.y = 0.03;
        shell.castShadow = true;
        objPivot.add(shell);
      } else {
        const crystal = new THREE.Mesh(trackGeo(new THREE.ConeGeometry(0.068, 0.2, 6)), exInlayMat);
        crystal.rotation.set(-0.22, 0.4, 0.28);
        crystal.position.y = 0.04;
        crystal.castShadow = true;
        objPivot.add(crystal);
      }

      const spMat = new THREE.SpriteMaterial({
        map: glintTex,
        color: 0xaef7e2,
        transparent: true,
        opacity: 0,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      localMaterials.push(spMat);
      const sp = new THREE.Sprite(spMat);
      sp.position.set(0, 0.15, 0);
      sp.scale.setScalar(0.45);
      objPivot.add(sp);

      tGroup.add(objPivot);
      g.add(tGroup);
      treasures.push({
        id: trDef.id,
        group: tGroup,
        objectPivot: objPivot,
        concealedY,
        revealedY,
        sparkleSprite: sp,
        sparkleMat: spMat,
        sparklePhase: idx * 1.3,
      });
    });

    excavationAnim = {
      moundMat: exMoundMat,
      inlayMat: exInlayMat,
      motes: exMotes,
      moteMat: exMoteMat,
      moteSpecs: exMoteSpecs,
      treasures,
    };

    lanternLightTargets.push({
      moduleKey: 'legacy_excavation',
      position: new THREE.Vector3(ex + 0.25, exTopY + 0.95, ez + 0.25),
      color: 0x9ef0dc,
    });
    modules['legacy_excavation'] = g;
  }

  // 10E. legacy_bell_tower: Tall Graceful Stone & Timber Carillon Spire with 5 Bells
  {
    const g = new THREE.Group();
    const bx = -2.75;
    const bz = -2.05;
    const bBounds = getFootprintGroundBounds(bx, bz, 0.62, 0.62);
    const bTopY = bBounds.maxY + 0.03;
    const bPlinthH = bBounds.maxY - bBounds.minY + 0.16;

    const carillon = new THREE.Group();
    carillon.position.set(bx, bTopY, bz);
    carillon.rotation.y = 0.52;

    const cStaticRaw = new THREE.Group();

    const plinth = new THREE.Mesh(
      new THREE.CylinderGeometry(0.62, 0.72, bPlinthH, 8),
      mats.pathStone,
    );
    plinth.position.y = -bPlinthH * 0.5;
    plinth.receiveShadow = true;
    cStaticRaw.add(plinth);

    const terraceStep = new THREE.Mesh(
      new THREE.CylinderGeometry(0.56, 0.6, 0.1, 8),
      mats.slateStone,
    );
    terraceStep.position.y = 0.05;
    terraceStep.receiveShadow = true;
    cStaticRaw.add(terraceStep);

    const frontStair = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.08, 0.24), mats.pathStone);
    frontStair.position.set(0, 0.04, 0.62);
    cStaticRaw.add(frontStair);

    // Tapered pastel masonry shaft (y: 0.08 -> 1.42) + buttressed corner pilasters
    const towerBase = new THREE.Mesh(
      new THREE.CylinderGeometry(0.35, 0.46, 0.68, 8),
      mats.cottageWallCream,
    );
    towerBase.position.y = 0.42;
    towerBase.castShadow = true;
    towerBase.receiveShadow = true;
    cStaticRaw.add(towerBase);

    const towerUpper = new THREE.Mesh(
      new THREE.CylinderGeometry(0.3, 0.35, 0.68, 8),
      mats.cottageWallBlush,
    );
    towerUpper.position.y = 1.08;
    towerUpper.castShadow = true;
    cStaticRaw.add(towerUpper);

    const buttressGeo = new THREE.BoxGeometry(0.085, 1.24, 0.085);
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * Math.PI * 2 + Math.PI / 4;
      const bPil = new THREE.Mesh(buttressGeo, mats.pathStone);
      bPil.position.set(Math.cos(a) * 0.36, 0.72, Math.sin(a) * 0.36);
      bPil.rotation.y = -a;
      bPil.rotation.z = 0.07;
      bPil.castShadow = true;
      cStaticRaw.add(bPil);
    }

    // Timber belt molding & arched oak door
    const midCollar = new THREE.Mesh(new THREE.CylinderGeometry(0.375, 0.385, 0.06, 8), mats.wood);
    midCollar.position.y = 0.75;
    cStaticRaw.add(midCollar);

    const doorFrame = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.34, 0.08), mats.timberDark);
    doorFrame.position.set(0, 0.24, 0.42);
    cStaticRaw.add(doorFrame);
    const doorLeaf = new THREE.Mesh(new THREE.BoxGeometry(0.15, 0.28, 0.05), mats.wood);
    doorLeaf.position.set(0, 0.22, 0.445);
    cStaticRaw.add(doorLeaf);

    // Warm lit lancet windows on all 4 cardinal sides
    for (let w = 0; w < 4; w++) {
      const wa = (w / 4) * Math.PI * 2;
      const winFrame = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.24, 0.05), mats.wood);
      winFrame.position.set(Math.sin(wa) * 0.315, 1.06, Math.cos(wa) * 0.315);
      winFrame.rotation.y = wa;
      cStaticRaw.add(winFrame);

      const winPane = new THREE.Mesh(new THREE.BoxGeometry(0.075, 0.18, 0.04), mats.windowLit);
      winPane.position.set(Math.sin(wa) * 0.328, 1.06, Math.cos(wa) * 0.328);
      winPane.rotation.y = wa;
      cStaticRaw.add(winPane);
    }

    // Belfry floor cornice & open 4-post timber lantern frame (y: 1.42 -> 2.02)
    const belfryDeck = new THREE.Mesh(
      new THREE.CylinderGeometry(0.41, 0.36, 0.08, 8),
      mats.timberDark,
    );
    belfryDeck.position.y = 1.44;
    belfryDeck.castShadow = true;
    cStaticRaw.add(belfryDeck);

    const colPostGeo = new THREE.CylinderGeometry(0.03, 0.036, 0.58, 6);
    [
      [-0.22, -0.22],
      [0.22, -0.22],
      [-0.22, 0.22],
      [0.22, 0.22],
    ].forEach(([px, pz]) => {
      const post = new THREE.Mesh(colPostGeo, mats.wood);
      post.position.set(px, 1.74, pz);
      post.castShadow = true;
      cStaticRaw.add(post);
    });

    const yokeMain = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.05, 0.07), mats.timberDark);
    yokeMain.position.set(0, 1.92, 0);
    cStaticRaw.add(yokeMain);

    const yokeCross = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.045, 0.44), mats.wood);
    yokeCross.position.set(0, 1.84, 0);
    cStaticRaw.add(yokeCross);

    // Flared lavender-rose slate spire + brass orb finial (clean skyline landmark silhouette!)
    const spireEaves = new THREE.Mesh(
      new THREE.CylinderGeometry(0.24, 0.43, 0.22, 8),
      mats.roofLavender,
    );
    spireEaves.position.y = 2.11;
    spireEaves.castShadow = true;
    cStaticRaw.add(spireEaves);

    const spireCone = new THREE.Mesh(new THREE.ConeGeometry(0.26, 0.46, 8), mats.roofRose);
    spireCone.position.y = 2.42;
    spireCone.castShadow = true;
    cStaticRaw.add(spireCone);

    const finialStem = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.018, 0.18, 6), mats.brassMetal);
    finialStem.position.y = 2.68;
    cStaticRaw.add(finialStem);

    const finialOrb = new THREE.Mesh(new THREE.SphereGeometry(0.048, 7, 6), mats.bellBronzeGlow);
    finialOrb.position.y = 2.75;
    cStaticRaw.add(finialOrb);

    carillon.add(mergeGroupByMaterial(cStaticRaw, trackGeo));

    // 5 Tuned Carillon Bells swaying softly inside the open belfry
    const bellBodyGeo = trackGeo(new THREE.ConeGeometry(0.072, 0.145, 8));
    bellBodyGeo.translate(0, -0.072, 0);
    const bellClapperGeo = trackGeo(new THREE.SphereGeometry(0.022, 5, 4));
    const bells: CarillonAnim['bells'] = [];
    [
      { x: 0.0, y: 1.9, z: 0.0, scale: 1.15, phase: 0.0, swayWeight: 0.85 },
      { x: -0.14, y: 1.9, z: 0.0, scale: 0.84, phase: 0.9, swayWeight: 1.1 },
      { x: 0.14, y: 1.9, z: 0.0, scale: 0.84, phase: 1.8, swayWeight: 1.1 },
      { x: 0.0, y: 1.82, z: -0.13, scale: 0.72, phase: 2.5, swayWeight: 1.25 },
      { x: 0.0, y: 1.82, z: 0.13, scale: 0.72, phase: 3.3, swayWeight: 1.25 },
    ].forEach((bs) => {
      const pivot = new THREE.Group();
      pivot.position.set(bs.x, bs.y, bs.z);
      pivot.scale.setScalar(bs.scale);
      const bMesh = new THREE.Mesh(bellBodyGeo, mats.bellBronzeGlow);
      bMesh.castShadow = true;
      pivot.add(bMesh);
      const cMesh = new THREE.Mesh(bellClapperGeo, mats.brassMetal);
      cMesh.position.y = -0.14;
      pivot.add(cMesh);
      carillon.add(pivot);
      bells.push({ pivot, phase: bs.phase, swayWeight: bs.swayWeight });
    });

    const cGlowMat = new THREE.SpriteMaterial({
      map: mats.glowHaloTexture,
      color: 0xffd57e,
      transparent: true,
      opacity: 0.24,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    localMaterials.push(cGlowMat);
    const cGlowSprite = new THREE.Sprite(cGlowMat);
    cGlowSprite.position.set(0, 1.78, 0);
    cGlowSprite.scale.setScalar(1.38);
    carillon.add(cGlowSprite);

    carillonAnim = { bells, glowSprite: cGlowSprite, glowMat: cGlowMat };
    const carillonIndex = buildingActors.length;
    buildingActors.push({ pivot: carillon, baseScaleY: 1 });
    const carillonHit = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(0.62, 0.72, 2.75, 8)),
      tapTargetMat,
    );
    carillonHit.position.set(0, 1.32, 0);
    carillon.add(carillonHit);
    registerWorldTouch(carillonHit, {
      id: 'landmark-carillon',
      kind: 'bell',
      label: 'Carillon Spire',
      worldX: bx,
      worldY: bTopY + 1.85,
      worldZ: bz,
      moduleKey: 'legacy_bell_tower',
      buildingIndex: carillonIndex,
      bellKind: 'carillon',
    });
    g.add(carillon);

    addLanternPosts(
      g,
      'legacy_bell_tower',
      [
        { x: -1.18, z: 1.75, rotY: 0.4 },
        { x: 0.35, z: 1.85, rotY: -0.5 },
        { x: -1.78, z: -1.18, rotY: 0.9 },
      ],
      false,
      0xffd57e,
      new THREE.Vector3(bx + 0.35, bTopY + 1.25, bz + 0.35),
    );
    modules['legacy_bell_tower'] = g;
  }

  // 10F. legacy_tide_gate: Grand Circular Tide Gate / Moon Tidal Pool
  {
    const g = new THREE.Group();
    const mx = -2.75;
    const mz = -2.05;
    const mBounds = getFootprintGroundBounds(mx, mz, 0.98, 0.98);
    const mTopY = mBounds.maxY + 0.025;
    const mPlinthH = mBounds.maxY - mBounds.minY + 0.16;

    const moonPool = new THREE.Group();
    moonPool.position.set(mx, mTopY, mz);
    moonPool.rotation.y = 0.56;

    const bankTrimMat = new THREE.MeshStandardMaterial({
      color: '#73b896',
      roughness: 0.88,
      metalness: 0.0,
      flatShading: true,
    });
    const runeGlowMat = new THREE.MeshStandardMaterial({
      color: '#8af4e4',
      emissive: '#4ee6d4',
      emissiveIntensity: 0.28,
      roughness: 0.28,
      metalness: 0.12,
      flatShading: true,
    });
    localMaterials.push(bankTrimMat, runeGlowMat);

    const mpStaticRaw = new THREE.Group();

    const baseFoundation = new THREE.Mesh(
      new THREE.CylinderGeometry(0.96, 1.06, mPlinthH, 16),
      mats.slateStone,
    );
    baseFoundation.position.y = -mPlinthH * 0.5;
    baseFoundation.receiveShadow = true;
    mpStaticRaw.add(baseFoundation);

    // Wide stepped coping rim & sunken inner pool floor
    const rimRing = new THREE.Mesh(
      new THREE.TorusGeometry(0.84, 0.095, 6, 16),
      mats.pathStone,
    );
    rimRing.rotation.x = Math.PI / 2;
    rimRing.position.y = 0.18;
    rimRing.castShadow = true;
    rimRing.receiveShadow = true;
    mpStaticRaw.add(rimRing);

    const copingGeo = new THREE.BoxGeometry(0.32, 0.24, 0.18);
    for (let i = 0; i < 14; i++) {
      const a = (i / 14) * Math.PI * 2;
      if (Math.abs(Math.sin(a - Math.PI * 0.5)) < 0.26 && Math.cos(a - Math.PI * 0.5) > 0) {
        continue; // gentle entry spillway step gap in front
      }
      const blk = new THREE.Mesh(copingGeo, i % 2 === 0 ? mats.pathStone : mats.slateStone);
      blk.position.set(Math.sin(a) * 0.84, 0.14, Math.cos(a) * 0.84);
      blk.rotation.y = a;
      blk.castShadow = true;
      blk.receiveShadow = true;
      mpStaticRaw.add(blk);
    }

    const innerWellFloor = new THREE.Mesh(
      new THREE.CylinderGeometry(0.74, 0.74, 0.05, 16),
      mats.creekBed,
    );
    innerWellFloor.position.y = 0.025;
    innerWellFloor.receiveShadow = true;
    mpStaticRaw.add(innerWellFloor);

    // Concentric submerged tidal gauge ledge + glowing lunar floor rune ring
    const innerLedge = new THREE.Mesh(
      new THREE.TorusGeometry(0.56, 0.055, 5, 14),
      mats.slateStone,
    );
    innerLedge.rotation.x = Math.PI / 2;
    innerLedge.position.y = 0.085;
    mpStaticRaw.add(innerLedge);

    const runeRing = new THREE.Mesh(
      new THREE.TorusGeometry(0.38, 0.02, 5, 14),
      runeGlowMat,
    );
    runeRing.rotation.x = Math.PI / 2;
    runeRing.position.y = 0.06;
    mpStaticRaw.add(runeRing);

    // Front broad shallow stone tidal step & moss/pebble apron collars
    const entryStep = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.12, 0.28), mats.pathStone);
    entryStep.position.set(0, 0.07, 0.88);
    entryStep.receiveShadow = true;
    mpStaticRaw.add(entryStep);

    const mossApronGeo = new THREE.SphereGeometry(0.11, 6, 4);
    for (let m = 0; m < 8; m++) {
      const a = (m / 8) * Math.PI * 2 + 0.35;
      const tuft = new THREE.Mesh(mossApronGeo, bankTrimMat);
      tuft.position.set(Math.cos(a) * 0.96, 0.04, Math.sin(a) * 0.96);
      tuft.scale.set(1.2, 0.45, 0.95);
      mpStaticRaw.add(tuft);
    }

    // Twin Carved Tide-Gate Stone Piers + Gentle Crescent Arch across north arc
    const pierGeo = new THREE.BoxGeometry(0.18, 0.72, 0.2);
    [-0.46, 0.46].forEach((px) => {
      const pier = new THREE.Mesh(pierGeo, mats.pathStone);
      pier.position.set(px, 0.46, -0.58);
      pier.castShadow = true;
      pier.receiveShadow = true;
      mpStaticRaw.add(pier);

      const pierCap = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.08, 0.25), mats.slateStone);
      pierCap.position.set(px, 0.84, -0.58);
      mpStaticRaw.add(pierCap);
    });

    const archSpan = new THREE.Mesh(
      new THREE.TorusGeometry(0.46, 0.075, 6, 12, Math.PI),
      mats.slateStone,
    );
    archSpan.position.set(0, 0.82, -0.58);
    archSpan.castShadow = true;
    mpStaticRaw.add(archSpan);

    const lunarCrest = new THREE.Mesh(
      new THREE.TorusGeometry(0.13, 0.026, 6, 14, Math.PI * 1.45),
      mats.brassMetal,
    );
    lunarCrest.position.set(0, 1.38, -0.58);
    lunarCrest.rotation.z = Math.PI * 0.28;
    mpStaticRaw.add(lunarCrest);

    // Engraved tidal marker gauge post inside rim
    const gaugePost = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.34, 0.06), mats.pathStone);
    gaugePost.position.set(0.58, 0.2, 0.22);
    mpStaticRaw.add(gaugePost);

    moonPool.add(mergeGroupByMaterial(mpStaticRaw, trackGeo));

    // Dynamic lunar tide water surface & expanding calm ripple ring
    const waterMinY = 0.075;
    const waterMaxY = 0.225;
    const mpWater = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(0.75, 0.75, 0.04, 18)),
      mats.waterLagoon,
    );
    mpWater.position.y = (waterMinY + waterMaxY) * 0.5;
    moonPool.add(mpWater);

    const mpRippleMat = new THREE.MeshBasicMaterial({
      color: '#a8f9ee',
      transparent: true,
      opacity: 0.32,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    localMaterials.push(mpRippleMat);
    const mpRippleGeo = trackGeo(new THREE.RingGeometry(0.28, 0.36, 20));
    mpRippleGeo.rotateX(-Math.PI / 2);
    const mpRipple = new THREE.Mesh(mpRippleGeo, mpRippleMat);
    mpRipple.position.y = mpWater.position.y + 0.025;
    moonPool.add(mpRipple);

    const mpGlowMat = new THREE.SpriteMaterial({
      map: mats.glowHaloTexture,
      color: 0x7df7e4,
      transparent: true,
      opacity: 0.18,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    localMaterials.push(mpGlowMat);
    const mpGlowSprite = new THREE.Sprite(mpGlowMat);
    mpGlowSprite.position.set(0, 0.42, 0);
    mpGlowSprite.scale.setScalar(1.85);
    moonPool.add(mpGlowSprite);

    const MP_MOTE_COUNT = 30;
    const mpMoteGeo = trackGeo(new THREE.SphereGeometry(0.028, 5, 4));
    const mpMoteMat = new THREE.MeshBasicMaterial({
      color: '#88faea',
      transparent: true,
      opacity: 0,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    localMaterials.push(mpMoteMat);
    const mpMotes = new THREE.InstancedMesh(mpMoteGeo, mpMoteMat, MP_MOTE_COUNT);
    mpMotes.frustumCulled = false;
    mpMotes.visible = false;
    moonPool.add(mpMotes);
    const mpMoteSpecs = Array.from({ length: MP_MOTE_COUNT }, (_, i) => ({
      radius: 0.16 + ((i * 31) % 15) * 0.048,
      angle: (i / MP_MOTE_COUNT) * Math.PI * 2,
      speed: 0.32 + (i % 4) * 0.11,
      baseY: 0.12 + (i % 6) * 0.068,
    }));

    moonPoolAnim = {
      waterMesh: mpWater,
      waterMinY,
      waterMaxY,
      rippleMesh: mpRipple,
      rippleMat: mpRippleMat,
      runeGlowMat,
      bankTrimMat,
      glowSprite: mpGlowSprite,
      glowMat: mpGlowMat,
      motes: mpMotes,
      moteMat: mpMoteMat,
      moteSpecs: mpMoteSpecs,
    };

    const mpHit = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(0.98, 1.05, 1.4, 12)),
      tapTargetMat,
    );
    mpHit.position.set(0, 0.55, 0);
    moonPool.add(mpHit);
    registerWorldTouch(mpHit, {
      id: 'landmark-moon-pool',
      kind: 'water',
      label: 'Tide Gate & Moon Pool',
      worldX: mx,
      worldY: mTopY + 0.3,
      worldZ: mz,
      moduleKey: 'legacy_tide_gate',
    });

    g.add(moonPool);
    lanternLightTargets.push({
      moduleKey: 'legacy_tide_gate',
      position: new THREE.Vector3(mx + 0.1, mTopY + 0.72, mz + 0.1),
      color: 0x7beee0,
    });
    modules['legacy_tide_gate'] = g;
  }

  return {
    modules,
    primalCampGroup,
    villageCommonsGroup,
    roofFinchesGroup,
    plazaBees,
    villageBuildPods,
    biomeVillageDecor,
    trees,
    birds,
    largeCreatures,
    villagers,
    flames,
    windmillRotors,
    armillaryRings,
    floatingBoats,
    lanternLightTargets,
    observatoryTapTarget,
    observatoryGlowSprite,
    observatoryGlowMat,
    observatoryIslets,
    observatorySatelliteTargets,
    observatoryMotes,
    windmillBiomeRefs,
    templeAura,
    bellTowerAnim,
    tideGateAnim,
    excavationAnim,
    carillonAnim,
    moonPoolAnim,
    tentActors,
    buildingActors,
    worldTouchTargets,
    localMaterials,
  };
}
