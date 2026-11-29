import * as THREE from 'three';
import { VillageBuildId } from '../../types/world';
import { AtollMaterialLibrary } from '../materials';
import { createRng, getFootprintGroundBounds, groundHeightAt, mergeGroupByMaterial } from '../mathUtils';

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
  mode: 'walk' | 'festival';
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

export interface FaunaSettlementResult {
  modules: Record<string, THREE.Group>;
  villageCommonsGroup: THREE.Group;
  villageBuildPods: Record<VillageBuildId, THREE.Group>;
  trees: TreeSwayActor[];
  birds: BirdActor[];
  largeCreatures: LargeCreatureAnim[];
  villagers: Array<{ moduleKey: string; actor: VillagerActor }>;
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
  templeAura: TempleAuraAnim | null;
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
  const villagers: Array<{ moduleKey: string; actor: VillagerActor }> = [];
  const flames: FlameAnim[] = [];
  const windmillRotors: THREE.Group[] = [];
  const armillaryRings: THREE.Group[] = [];
  const floatingBoats: FaunaSettlementResult['floatingBoats'] = [];
  const lanternLightTargets: FaunaSettlementResult['lanternLightTargets'] = [];
  const observatoryIslets: ObservatoryIsletAnim[] = [];
  const localMaterials: THREE.Material[] = [];
  let observatoryTapTarget: THREE.Mesh | null = null;
  let observatoryGlowSprite: THREE.Sprite | null = null;
  let observatoryGlowMat: THREE.SpriteMaterial | null = null;
  let templeAura: TempleAuraAnim | null = null;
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

    return { group: v, armL, armR, legL, legR };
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
    cottage.position.set(x, floorTopY + yOffset, z);
    cottage.rotation.y = rotY;

    const base = new THREE.Mesh(new THREE.BoxGeometry(0.96, baseDepth, 0.86), mats.pathStone);
    base.position.y = -baseDepth * 0.5;
    base.receiveShadow = true;
    cottage.add(base);

    const step = new THREE.Mesh(new THREE.BoxGeometry(0.32, stepDepth, 0.18), mats.pathStone);
    step.position.set(0, -stepDepth * 0.5 - 0.01, 0.49);
    step.receiveShadow = true;
    cottage.add(step);

    const walls = new THREE.Mesh(new THREE.BoxGeometry(0.84, 0.54, 0.74), wallMat);
    walls.position.y = 0.27;
    walls.castShadow = true;
    walls.receiveShadow = true;
    cottage.add(walls);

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
    return cottage;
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
  villageCommonsGroup.add(mergeGroupByMaterial(commonsRaw, trackGeo));

  [
    { cx: -0.45, cz: 0.95, rx: 0.58, rz: 0.42, speed: 0.62, phase: 0.4 },
    { cx: -0.95, cz: 1.08, rx: 0.42, rz: 0.34, speed: 0.68, phase: 2.3 },
    { cx: 0.55, cz: -1.95, rx: 0.62, rz: 0.38, speed: 0.55, phase: 4.1 },
    { cx: -1.85, cz: 2.25, rx: 0.52, rz: 0.36, speed: 0.6, phase: 5.2 },
  ].forEach((wp, idx) => {
    const rig = createVillager(mats.villagerTunics[idx % mats.villagerTunics.length]);
    villageCommonsGroup.add(rig.group);
    villagers.push({
      moduleKey: 'village_commons',
      actor: {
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
    });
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
  };

  // Pod 1: Cottages
  {
    const raw = new THREE.Group();
    raw.add(buildCottage(-0.75, -2.85, 0.28, mats.cottageWallCream, mats.roofThatch));
    raw.add(buildCottage(1.85, -2.35, -0.42, mats.cottageWallBlush, mats.roofTerracotta));
    villageBuildPods.cottages.add(mergeGroupByMaterial(raw, trackGeo));
  }

  // Pod 2: Commons Campfires (animated hearth + log benches + ridge fire)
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
    villageBuildPods.campfire.add(mergeGroupByMaterial(benchRaw, trackGeo));
  }

  // Pod 3: Hunting Tents & Palisade Windbreak
  {
    const raw = new THREE.Group();
    const buildTent = (x: number, z: number, rotY: number, canvasMat: THREE.MeshStandardMaterial) => {
      const bounds = getFootprintGroundBounds(x, z, 0.44, 0.44, rotY);
      const tent = new THREE.Group();
      tent.position.set(x, bounds.minY - 0.04, z);
      tent.rotation.y = rotY;
      const coneGeo = new THREE.ConeGeometry(0.5, 0.66, 6);
      coneGeo.translate(0, 0.31, 0);
      const body = new THREE.Mesh(coneGeo, canvasMat);
      body.castShadow = true;
      tent.add(body);
      const poleGeo = new THREE.CylinderGeometry(0.018, 0.02, 0.72, 5);
      poleGeo.translate(0, 0.36, 0);
      tent.add(new THREE.Mesh(poleGeo, mats.wood));
      const door = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.24, 0.08), mats.deerDark);
      door.position.set(0, 0.16, 0.36);
      door.rotation.x = -0.35;
      tent.add(door);
      return tent;
    };
    raw.add(buildTent(-3.75, 1.55, 0.85, mats.tentPeach));
    raw.add(buildTent(-4.75, 1.15, 1.25, mats.tentCream));

    // Hunting bow/drying rack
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
    pelt.position.set(0, 0.26, 0);
    rack.add(pelt);
    raw.add(rack);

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
    villageBuildPods.hunting_tents.add(mergeGroupByMaterial(raw, trackGeo));
  }

  // Pod 4: Smithy & Anvil Yard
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

    // Heavy wood stump + sculpted iron Anvil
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

    // Stone coal forge hearth & glowing coals
    const forgeBox = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.24, 0.28), mats.slateStone);
    forgeBox.position.set(0.22, 0.13, -0.08);
    forgeBox.castShadow = true;
    smithy.add(forgeBox);
    const coalGlow = new THREE.Mesh(new THREE.SphereGeometry(0.09, 6, 5), mats.ember);
    coalGlow.scale.set(1.2, 0.45, 1.1);
    coalGlow.position.set(0.22, 0.25, -0.08);
    smithy.add(coalGlow);

    // Quench bucket
    const bucket = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.06, 0.14, 7), mats.wood);
    bucket.position.set(-0.32, 0.08, -0.14);
    smithy.add(bucket);
    const qWater = new THREE.Mesh(new THREE.CylinderGeometry(0.058, 0.058, 0.02, 7), mats.water);
    qWater.position.set(-0.32, 0.145, -0.14);
    smithy.add(qWater);

    raw.add(smithy);
    villageBuildPods.anvil.add(mergeGroupByMaterial(raw, trackGeo));

    // Forge flicker flame positioned precisely over rotated coal bed
    const cosS = Math.cos(smithyRotY);
    const sinS = Math.sin(smithyRotY);
    const flameWorldX = ax + 0.22 * cosS - 0.08 * sinS;
    const flameWorldZ = az - 0.22 * sinS - 0.08 * cosS;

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
  }

  // Pod 5: Timber Stable & Paddock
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

    // Golden hay bales + water trough inside paddock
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

    // Paddock fence rails out front with deeply anchored posts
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

    raw.add(stable);
    villageBuildPods.stable.add(mergeGroupByMaterial(raw, trackGeo));
  }

  // Pod 6: Market Stall & Stone Draw-Well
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
    const awning = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.04, 0.44), mats.tentPeach);
    awning.position.y = 0.5;
    awning.rotation.x = 0.14;
    awning.castShadow = true;
    stall.add(awning);
    const crate = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.14, 0.16), mats.palmTrunk);
    crate.position.set(0.36, 0.07 - stPadH * 0.15, 0.05);
    stall.add(crate);
    raw.add(stall);
    villageBuildPods.market_stall.add(mergeGroupByMaterial(raw, trackGeo));
  }

  // Pod 7: Reed Pier, Moored Boat & Stilt Hut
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
    const pilingGeo = new THREE.CylinderGeometry(0.032, 0.036, 0.5, 6);
    [-0.18, 0.18].forEach((px) => {
      [0.1, 0.6, 1.1].forEach((pz) => {
        const pil = new THREE.Mesh(pilingGeo, mats.timberDark);
        pil.position.set(px, -0.18, pz);
        pier.add(pil);
      });
    });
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
    raw.add(hut);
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
    villageBuildPods.reed_docks.add(boat);
    floatingBoats.push({
      mesh: boat,
      baseY: lagoonY + 0.02,
      orbit: false,
      phase: 0.4,
      podId: 'reed_docks',
    });
  }

  // Pod 8: Herb Terraces
  {
    const raw = new THREE.Group();
    const sproutSphereGeo = new THREE.SphereGeometry(0.055, 5, 4);
    [
      { x: -2.75, z: 0.42, ry: 0.35 },
      { x: -2.35, z: -0.38, ry: 0.35 },
    ].forEach((hb) => {
      const bounds = getFootprintGroundBounds(hb.x, hb.z, 0.38, 0.23, hb.ry);
      const bedTopY = bounds.maxY + 0.1;
      const bedH = bounds.maxY - bounds.minY + 0.18;
      const bed = new THREE.Group();
      bed.position.set(hb.x, bedTopY, hb.z);
      bed.rotation.y = hb.ry;
      const box = new THREE.Mesh(new THREE.BoxGeometry(0.75, bedH, 0.44), mats.wood);
      box.position.y = -bedH * 0.5;
      bed.add(box);
      const earth = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.04, 0.38), mats.trunk);
      earth.position.y = -0.01;
      bed.add(earth);
      for (let k = -2; k <= 2; k++) {
        const sp = new THREE.Mesh(sproutSphereGeo, k % 2 === 0 ? mats.leafMint : mats.leafSage);
        sp.position.set(k * 0.12, 0.03, (k % 2) * 0.08 - 0.04);
        bed.add(sp);
      }
      raw.add(bed);
    });
    villageBuildPods.herb_gardens.add(mergeGroupByMaterial(raw, trackGeo));
  }

  (Object.keys(villageBuildPods) as VillageBuildId[]).forEach((podId) => {
    villageBuildPods[podId].name = `village-pod-${podId}`;
    villageCommonsGroup.add(villageBuildPods[podId]);
  });

  // Register lightweight Slot 9 preset anchor markers (pods themselves control visible structures)
  [
    'settle_garden_hall',
    'settle_marsh_docks',
    'settle_palisade_camp',
    'settle_stone_bastion',
    'settle_hunter_outpost',
    'settle_smithy_hamlet',
  ].forEach((presetKey) => {
    const marker = new THREE.Group();
    modules[presetKey] = marker;
  });

  // ============================================================================
  // SLOT 10: 3 LATE-GAME UNIQUE MONUMENTS (Windmill, Observatory, Temple)
  // ============================================================================
  const addLanternPosts = (
    parent: THREE.Group,
    moduleKey: string,
    coords: Array<{ x: number; z: number; rotY: number }>,
    withBunting: boolean,
    lightColor?: number,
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
      position: new THREE.Vector3(-0.45, groundHeightAt(-0.45, 1.35) + 0.95, 1.35),
      color: lightColor,
    });
  };

  // 10A. legacy_windmill_festival: Windmill + Fenced Wheat Farmland + Winding Creek & Footbridge
  {
    const g = new THREE.Group();
    const wmX = -2.75;
    const wmZ = -2.05;
    const wmBounds = getFootprintGroundBounds(wmX, wmZ, 0.44, 0.44);
    const wmTopY = wmBounds.maxY + 0.04;
    const wmPlinthH = wmBounds.maxY - wmBounds.minY + 0.14;
    const windmill = new THREE.Group();
    windmill.position.set(wmX, wmTopY, wmZ);
    windmill.rotation.y = 0.56;

    const wmStaticRaw = new THREE.Group();
    const wmPlinth = new THREE.Mesh(
      new THREE.CylinderGeometry(0.46, 0.52, wmPlinthH, 9),
      mats.pathStone,
    );
    wmPlinth.position.y = -wmPlinthH * 0.5;
    wmPlinth.receiveShadow = true;
    wmStaticRaw.add(wmPlinth);

    const towerGeo = new THREE.CylinderGeometry(0.28, 0.42, 1.18, 9);
    towerGeo.translate(0, 0.59, 0);
    const tower = new THREE.Mesh(towerGeo, mats.cottageWallCream);
    tower.castShadow = true;
    wmStaticRaw.add(tower);

    const capGeo = new THREE.ConeGeometry(0.36, 0.42, 9);
    capGeo.translate(0, 1.38, 0);
    const cap = new THREE.Mesh(capGeo, mats.roofRose);
    cap.castShadow = true;
    wmStaticRaw.add(cap);

    const wmDoor = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.28, 0.08), mats.wood);
    wmDoor.position.set(0, 0.14, 0.38);
    wmStaticRaw.add(wmDoor);

    const wmWinGeo = new THREE.CylinderGeometry(0.08, 0.08, 0.06, 8);
    wmWinGeo.rotateX(Math.PI / 2);
    const wmWin = new THREE.Mesh(wmWinGeo, mats.windowLit);
    wmWin.position.set(0, 0.62, 0.33);
    wmStaticRaw.add(wmWin);
    windmill.add(mergeGroupByMaterial(wmStaticRaw, trackGeo));

    const rotorRaw = new THREE.Group();
    const hubGeo = new THREE.CylinderGeometry(0.06, 0.06, 0.14, 8);
    hubGeo.rotateX(Math.PI / 2);
    rotorRaw.add(new THREE.Mesh(hubGeo, mats.wood));

    const sparGeo = new THREE.BoxGeometry(0.035, 0.64, 0.025);
    sparGeo.translate(0, 0.32, 0);
    const sailGeo = new THREE.BoxGeometry(0.15, 0.44, 0.014);
    sailGeo.translate(0.085, 0.38, 0.01);

    for (let b = 0; b < 4; b++) {
      const blade = new THREE.Group();
      blade.rotation.z = (b * Math.PI) / 2;
      const spar = new THREE.Mesh(sparGeo, mats.wood);
      spar.castShadow = true;
      blade.add(spar);
      const sail = new THREE.Mesh(sailGeo, mats.sailCloth);
      sail.castShadow = true;
      blade.add(sail);
      rotorRaw.add(blade);
    }
    const rotor = mergeGroupByMaterial(rotorRaw, trackGeo);
    rotor.position.set(0, 1.06, 0.34);
    windmill.add(rotor);
    windmillRotors.push(rotor);
    g.add(windmill);

    // Farmland: 2 fenced plowed plots with wheat rows & hay bales
    const farmRaw = new THREE.Group();
    const wheatStalkGeo = new THREE.ConeGeometry(0.038, 0.22, 5);
    wheatStalkGeo.translate(0, 0.11, 0);
    const fencePostGeo = new THREE.CylinderGeometry(0.02, 0.022, 0.24, 5);
    const cabbageGeo = new THREE.SphereGeometry(0.055, 6, 5);

    [
      { x: -2.85, z: 2.75, ry: 0.38 },
      { x: 0.35, z: 3.85, ry: -0.22 },
    ].forEach((fp, plotIdx) => {
      const bounds = getFootprintGroundBounds(fp.x, fp.z, 0.62, 0.46, fp.ry);
      const topY = bounds.maxY + 0.05;
      const bedDepth = bounds.maxY - bounds.minY + 0.14;
      const plot = new THREE.Group();
      plot.position.set(fp.x, topY, fp.z);
      plot.rotation.y = fp.ry;

      const soilBed = new THREE.Mesh(new THREE.BoxGeometry(1.22, bedDepth, 0.92), mats.plowedSoil);
      soilBed.position.y = -bedDepth * 0.5;
      soilBed.receiveShadow = true;
      plot.add(soilBed);

      // Plowed soil rows + crops resting cleanly on soilBed top
      for (let row = -1; row <= 1; row++) {
        const ridge = new THREE.Mesh(new THREE.BoxGeometry(1.04, 0.04, 0.16), mats.plowedSoil);
        ridge.position.set(0, 0.015, row * 0.25);
        plot.add(ridge);

        for (let col = -3; col <= 3; col++) {
          if (plotIdx === 1 && row === 1 && Math.abs(col) <= 2) {
            const cab = new THREE.Mesh(cabbageGeo, mats.leafMint);
            cab.position.set(col * 0.16, 0.055, row * 0.25);
            cab.scale.y = 0.72;
            plot.add(cab);
          } else {
            const wheat = new THREE.Mesh(wheatStalkGeo, mats.wheatGold);
            wheat.position.set(col * 0.14, 0.02, row * 0.25);
            wheat.rotation.z = ((col + row) % 3) * 0.06;
            plot.add(wheat);
          }
        }
      }

      // Perimeter wooden posts & rails
      const corners = [
        [-0.6, -0.45],
        [0.6, -0.45],
        [0.6, 0.45],
        [-0.6, 0.45],
      ];
      corners.forEach(([cx, cz]) => {
        const post = new THREE.Mesh(fencePostGeo, mats.wood);
        post.position.set(cx, 0.08, cz);
        post.castShadow = true;
        plot.add(post);
      });
      const railHGeo = new THREE.BoxGeometry(1.22, 0.024, 0.024);
      const railVGeo = new THREE.BoxGeometry(0.024, 0.024, 0.92);
      [-0.45, 0.45].forEach((cz) => {
        const r = new THREE.Mesh(railHGeo, mats.wood);
        r.position.set(0, 0.15, cz);
        plot.add(r);
      });
      [-0.6, 0.6].forEach((cx) => {
        const r = new THREE.Mesh(railVGeo, mats.wood);
        r.position.set(cx, 0.15, 0);
        plot.add(r);
      });

      // Hay bale grounded separately outside plot corner
      const baleCos = Math.cos(fp.ry);
      const baleSin = Math.sin(fp.ry);
      const baleWX = fp.x + 0.75 * baleCos + 0.28 * baleSin;
      const baleWZ = fp.z - 0.75 * baleSin + 0.28 * baleCos;
      const baleBounds = getFootprintGroundBounds(baleWX, baleWZ, 0.12, 0.09, fp.ry);
      const bale = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.18, 0.18), mats.wheatGold);
      bale.position.set(baleWX, baleBounds.minY + 0.07, baleWZ);
      bale.rotation.y = fp.ry;
      bale.castShadow = true;
      farmRaw.add(bale);

      farmRaw.add(plot);
    });

    // Winding Creek from NW spring boulder to POND_CENTER + arched wooden footbridge
    const creekRaw = new THREE.Group();
    const sbBounds = getFootprintGroundBounds(-1.82, -1.25, 0.26, 0.26);
    const springBoulder = new THREE.Mesh(new THREE.SphereGeometry(0.26, 7, 5), mats.rockSecondary);
    springBoulder.position.set(-1.82, sbBounds.minY + 0.05, -1.25);
    springBoulder.scale.set(1.2, 0.72, 1.0);
    springBoulder.castShadow = true;
    creekRaw.add(springBoulder);

    const creekWaypoints: Array<[number, number]> = [
      [-1.78, -1.22],
      [-1.25, -0.78],
      [-0.68, -0.34],
      [-0.12, 0.06],
      [0.42, 0.42],
      [0.98, 0.68],
      [1.45, 0.8],
    ];
    const pebbleGeo = new THREE.SphereGeometry(0.065, 5, 4);
    for (let i = 0; i < creekWaypoints.length - 1; i++) {
      const [x0, z0] = creekWaypoints[i];
      const [x1, z1] = creekWaypoints[i + 1];
      const mx = (x0 + x1) * 0.5;
      const mz = (z0 + z1) * 0.5;
      const y0 = groundHeightAt(x0, z0);
      const y1 = groundHeightAt(x1, z1);
      const horizLen = Math.hypot(x1 - x0, z1 - z0);
      const len = Math.hypot(horizLen, y1 - y0) + 0.1;
      const yaw = Math.atan2(x1 - x0, z1 - z0);
      const pitch = -Math.atan2(y1 - y0, horizLen);
      const yMid = (y0 + y1) * 0.5;

      const bed = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.08, len), mats.creekBed);
      bed.position.set(mx, yMid - 0.025, mz);
      bed.rotation.order = 'YXZ';
      bed.rotation.set(pitch, yaw, 0);
      bed.receiveShadow = true;
      creekRaw.add(bed);

      const px = mx - Math.cos(yaw) * 0.19;
      const pz = mz + Math.sin(yaw) * 0.19;
      const p1 = new THREE.Mesh(pebbleGeo, mats.rockPebble);
      p1.position.set(px, groundHeightAt(px, pz) + 0.014, pz);
      p1.scale.set(1.1, 0.55, 0.9);
      creekRaw.add(p1);
    }

    // Little arched wooden footbridge over the creek at (-0.40, -0.14)
    const brX = -0.4;
    const brZ = -0.14;
    const brRotY = Math.atan2(0.56, 0.4) + Math.PI / 2;
    const brBounds = getFootprintGroundBounds(brX, brZ, 0.2, 0.32, brRotY);
    const brBaseY = brBounds.maxY + 0.04;
    const brPostH = brBaseY - (brBounds.minY - 0.08) + 0.18;
    const bridge = new THREE.Group();
    bridge.position.set(brX, brBaseY, brZ);
    bridge.rotation.y = brRotY;
    const deckBridge = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.036, 0.66), mats.wood);
    deckBridge.position.y = 0.04;
    deckBridge.castShadow = true;
    bridge.add(deckBridge);
    const bPostGeo = new THREE.CylinderGeometry(0.016, 0.018, brPostH, 5);
    [
      [-0.15, -0.26],
      [0.15, -0.26],
      [-0.15, 0.26],
      [0.15, 0.26],
    ].forEach(([px, pz]) => {
      const bp = new THREE.Mesh(bPostGeo, mats.timberDark);
      bp.position.set(px, 0.18 - brPostH * 0.5, pz);
      bridge.add(bp);
    });
    const handRailGeo = new THREE.BoxGeometry(0.022, 0.022, 0.56);
    [-0.15, 0.15].forEach((rx) => {
      const hr = new THREE.Mesh(handRailGeo, mats.wood);
      hr.position.set(rx, 0.18, 0);
      bridge.add(hr);
    });
    creekRaw.add(bridge);

    g.add(mergeGroupByMaterial(farmRaw, trackGeo));
    g.add(mergeGroupByMaterial(creekRaw, trackGeo));

    // Shimmering creek water ribbon surface following 3D terrain slope
    const creekWaterRaw = new THREE.Group();
    for (let i = 0; i < creekWaypoints.length - 1; i++) {
      const [x0, z0] = creekWaypoints[i];
      const [x1, z1] = creekWaypoints[i + 1];
      const mx = (x0 + x1) * 0.5;
      const mz = (z0 + z1) * 0.5;
      const y0 = groundHeightAt(x0, z0);
      const y1 = groundHeightAt(x1, z1);
      const horizLen = Math.hypot(x1 - x0, z1 - z0);
      const len = Math.hypot(horizLen, y1 - y0) + 0.08;
      const yaw = Math.atan2(x1 - x0, z1 - z0);
      const pitch = -Math.atan2(y1 - y0, horizLen);
      const wat = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.022, len), mats.water);
      wat.position.set(mx, (y0 + y1) * 0.5 + 0.018, mz);
      wat.rotation.order = 'YXZ';
      wat.rotation.set(pitch, yaw, 0);
      creekWaterRaw.add(wat);
    }
    g.add(mergeGroupByMaterial(creekWaterRaw, trackGeo));

    addLanternPosts(
      g,
      'legacy_windmill_festival',
      [
        { x: -1.08, z: 1.85, rotY: 0.4 },
        { x: 0.38, z: 1.98, rotY: -0.5 },
        { x: 0.32, z: 0.82, rotY: -2.2 },
        { x: -0.98, z: 0.86, rotY: 2.1 },
      ],
      true,
    );

    [
      { x: -0.78, z: 1.38, rotY: 1.15 },
      { x: 0.15, z: 1.28, rotY: -1.1 },
      { x: -0.08, z: 1.72, rotY: -2.4 },
    ].forEach((fp, idx) => {
      const rig = createVillager(mats.villagerTunics[3 + idx]);
      rig.group.position.set(fp.x, groundHeightAt(fp.x, fp.z), fp.z);
      rig.group.rotation.y = fp.rotY;
      g.add(rig.group);
      villagers.push({
        moduleKey: 'legacy_windmill_festival',
        actor: {
          ...rig,
          mode: 'festival',
          centerX: fp.x,
          centerZ: fp.z,
          radiusX: 0,
          radiusZ: 0,
          speed: 3.4 + idx * 0.35,
          phase: idx * 1.7,
          baseRotY: fp.rotY,
        },
      });
    });
    modules['legacy_windmill_festival'] = g;
  }

  // 10B. legacy_stone_observatory: Observatory + Telescope + Tap Collider + 4 Floating Visual-Only Islets
  {
    const g = new THREE.Group();
    const ox = -2.75;
    const oz = -2.05;
    const obsBounds = getFootprintGroundBounds(ox, oz, 0.48, 0.48);
    const obsTopY = obsBounds.maxY + 0.04;
    const obsPlinthH = obsBounds.maxY - obsBounds.minY + 0.14;
    const obs = new THREE.Group();
    obs.position.set(ox, obsTopY, oz);

    const obsStaticRaw = new THREE.Group();
    const obsPlinth = new THREE.Mesh(
      new THREE.CylinderGeometry(0.48, 0.54, obsPlinthH, 10),
      mats.pathStone,
    );
    obsPlinth.position.y = -obsPlinthH * 0.5;
    obsPlinth.receiveShadow = true;
    obsStaticRaw.add(obsPlinth);

    const baseTower = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.46, 1.26, 10), mats.slateStone);
    baseTower.position.y = 0.63;
    baseTower.castShadow = true;
    obsStaticRaw.add(baseTower);

    const upperRing = new THREE.Mesh(new THREE.CylinderGeometry(0.38, 0.38, 0.1, 10), mats.pathStone);
    upperRing.position.y = 1.28;
    obsStaticRaw.add(upperRing);

    const dome = new THREE.Mesh(
      new THREE.SphereGeometry(0.33, 10, 6, 0, Math.PI * 2, 0, Math.PI * 0.56),
      mats.roofLavender,
    );
    dome.position.y = 1.32;
    dome.castShadow = true;
    obsStaticRaw.add(dome);

    // Protruding brass telescope barrel pointing skyward
    const scopeTube = new THREE.Mesh(new THREE.CylinderGeometry(0.052, 0.068, 0.44, 8), mats.brassMetal);
    scopeTube.position.set(0.18, 1.54, 0.18);
    scopeTube.rotation.z = -0.62;
    scopeTube.rotation.y = 0.65;
    scopeTube.castShadow = true;
    obsStaticRaw.add(scopeTube);

    const win = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.2, 0.06), mats.windowLit);
    win.position.set(0, 0.78, 0.37);
    obsStaticRaw.add(win);
    obs.add(mergeGroupByMaterial(obsStaticRaw, trackGeo));

    const armillaryRaw = new THREE.Group();
    const ringGeo = new THREE.CylinderGeometry(0.22, 0.22, 0.025, 16, 1, true);
    armillaryRaw.add(new THREE.Mesh(ringGeo, mats.brassMetal));
    const r2 = new THREE.Mesh(ringGeo, mats.brassMetal);
    r2.rotation.x = Math.PI / 2;
    armillaryRaw.add(r2);
    const r3 = new THREE.Mesh(ringGeo, mats.brassMetal);
    r3.rotation.z = Math.PI / 3;
    armillaryRaw.add(r3);
    armillaryRaw.add(new THREE.Mesh(new THREE.SphereGeometry(0.055, 8, 6), mats.brassMetal));
    const armillary = mergeGroupByMaterial(armillaryRaw, trackGeo);
    armillary.position.set(0, 1.82, 0);
    obs.add(armillary);
    armillaryRings.push(armillary);

    // Invisible tap collider mesh for click/tap Starry Night FX toggle
    const tapMat = new THREE.MeshBasicMaterial({
      transparent: true,
      opacity: 0,
      depthWrite: false,
      colorWrite: false,
    });
    localMaterials.push(tapMat);
    const tapCollider = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.72, 0.78, 2.25, 10)), tapMat);
    tapCollider.name = 'observatory-tap-target';
    tapCollider.position.y = 1.05;
    obs.add(tapCollider);
    observatoryTapTarget = tapCollider;

    observatoryGlowMat = new THREE.SpriteMaterial({
      map: mats.glowHaloTexture,
      color: 0x9ec4ff,
      transparent: true,
      opacity: 0.22,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    localMaterials.push(observatoryGlowMat);
    observatoryGlowSprite = new THREE.Sprite(observatoryGlowMat);
    observatoryGlowSprite.position.set(0, 1.82, 0);
    observatoryGlowSprite.scale.setScalar(1.35);
    obs.add(observatoryGlowSprite);

    g.add(obs);

    const monoRaw = new THREE.Group();
    const monoGeo = new THREE.BoxGeometry(0.14, 0.52, 0.1);
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      const mx = ox + Math.cos(a) * 1.08;
      const mz = oz + Math.sin(a) * 1.08;
      const stone = new THREE.Mesh(monoGeo, mats.slateStone);
      stone.position.set(mx, groundHeightAt(mx, mz) + 0.2, mz);
      stone.rotation.y = -a;
      stone.castShadow = true;
      monoRaw.add(stone);
    }
    g.add(mergeGroupByMaterial(monoRaw, trackGeo));

    // 4 Additional Smaller Visual-Only Floating Satellite Islands cleanly outside expanded rim
    const isletSpecs = [
      { angle: 0.65, orbitRadius: 8.85, baseY: 0.75, scale: 0.88, prop: 'pine', bobSpeed: 0.72, orbitSpeed: 0.045 },
      { angle: 2.35, orbitRadius: 9.55, baseY: 1.25, scale: 0.72, prop: 'crystal', bobSpeed: 0.88, orbitSpeed: -0.038 },
      { angle: 3.95, orbitRadius: 9.15, baseY: 0.25, scale: 0.94, prop: 'bush', bobSpeed: 0.65, orbitSpeed: 0.032 },
      { angle: 5.35, orbitRadius: 10.05, baseY: 0.95, scale: 0.66, prop: 'lantern', bobSpeed: 0.96, orbitSpeed: -0.042 },
    ];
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
      isletMeshGroup.scale.setScalar(isSpec.scale);
      isletMeshGroup.position.set(
        Math.cos(isSpec.angle) * isSpec.orbitRadius,
        isSpec.baseY,
        Math.sin(isSpec.angle) * isSpec.orbitRadius,
      );
      g.add(isletMeshGroup);
      observatoryIslets.push({
        group: isletMeshGroup,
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
    );
    modules['legacy_stone_observatory'] = g;
  }

  // 10C. legacy_temple: Sanctuary Temple + Golden Holy Aura + Unique Elder Leader (Robes, Cane & Beard)
  {
    const g = new THREE.Group();
    const tx = -2.75;
    const tz = -2.05;
    const tBounds = getFootprintGroundBounds(tx, tz, 0.86, 0.86);
    const templeTopY = tBounds.maxY + 0.02;
    const subPlinthH = tBounds.maxY - tBounds.minY + 0.14;
    const temple = new THREE.Group();
    temple.position.set(tx, templeTopY, tz);
    temple.rotation.y = 0.62;

    const tStaticRaw = new THREE.Group();
    const subPlinth = new THREE.Mesh(
      new THREE.CylinderGeometry(0.84, 0.92, subPlinthH, 8),
      mats.pathStone,
    );
    subPlinth.position.y = -subPlinthH * 0.5;
    subPlinth.receiveShadow = true;
    tStaticRaw.add(subPlinth);

    // Two-tier octagonal limestone plinth & front steps
    const step1 = new THREE.Mesh(new THREE.CylinderGeometry(0.76, 0.84, 0.12, 8), mats.templeMarble);
    step1.position.y = 0.06;
    step1.receiveShadow = true;
    tStaticRaw.add(step1);

    const step2 = new THREE.Mesh(new THREE.CylinderGeometry(0.62, 0.68, 0.12, 8), mats.templeMarble);
    step2.position.y = 0.18;
    step2.receiveShadow = true;
    tStaticRaw.add(step2);

    const frontStair = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.14, 0.28), mats.templeMarble);
    frontStair.position.set(0, 0.09, 0.68);
    tStaticRaw.add(frontStair);

    // Inner recessed sanctuary walls
    const cella = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.38, 0.62, 8), mats.templeMarble);
    cella.position.y = 0.55;
    cella.castShadow = true;
    tStaticRaw.add(cella);

    const doorway = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.42, 0.14), mats.leaderRobeBurgundy);
    doorway.position.set(0, 0.44, 0.33);
    tStaticRaw.add(doorway);

    // 6 Colonnade Pillars
    const colGeo = new THREE.CylinderGeometry(0.044, 0.054, 0.72, 8);
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2 + Math.PI / 6;
      const col = new THREE.Mesh(colGeo, mats.templeMarble);
      col.position.set(Math.cos(a) * 0.5, 0.58, Math.sin(a) * 0.5);
      col.castShadow = true;
      tStaticRaw.add(col);
    }

    // Ornate cornice + gilded dome & finial spire
    const cornice = new THREE.Mesh(new THREE.CylinderGeometry(0.64, 0.62, 0.1, 8), mats.templeMarble);
    cornice.position.y = 0.96;
    cornice.castShadow = true;
    tStaticRaw.add(cornice);

    const roofCap = new THREE.Mesh(
      new THREE.SphereGeometry(0.46, 10, 6, 0, Math.PI * 2, 0, Math.PI * 0.55),
      mats.templeGold,
    );
    roofCap.position.y = 1.0;
    roofCap.castShadow = true;
    tStaticRaw.add(roofCap);

    const spireFinial = new THREE.Mesh(new THREE.ConeGeometry(0.08, 0.28, 7), mats.templeGold);
    spireFinial.position.y = 1.56;
    tStaticRaw.add(spireFinial);

    temple.add(mergeGroupByMaterial(tStaticRaw, trackGeo));

    // Holy Aura Visuals (additive halo ring, pulsing aura dome, floating altar orb, rising golden motes)
    const haloMat = new THREE.MeshBasicMaterial({
      color: '#ffe28a',
      transparent: true,
      opacity: 0.48,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    localMaterials.push(haloMat);
    const haloGeo = trackGeo(new THREE.RingGeometry(0.84, 1.32, 32));
    haloGeo.rotateX(-Math.PI / 2);
    const haloRing = new THREE.Mesh(haloGeo, haloMat);
    haloRing.position.y = 0.025;
    temple.add(haloRing);

    const auraMat = new THREE.MeshBasicMaterial({
      color: '#ffdf80',
      transparent: true,
      opacity: 0.14,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    localMaterials.push(auraMat);
    const auraDome = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(0.86, 1.06, 1.75, 16, 1, true)),
      auraMat,
    );
    auraDome.position.y = 0.88;
    temple.add(auraDome);

    const altarOrb = new THREE.Mesh(trackGeo(new THREE.OctahedronGeometry(0.11, 1)), mats.templeGold);
    altarOrb.position.set(0, 1.74, 0);
    temple.add(altarOrb);

    const moteCount = 18;
    const auraMoteGeo = trackGeo(new THREE.SphereGeometry(0.032, 5, 4));
    const auraMotes = new THREE.InstancedMesh(auraMoteGeo, mats.fireflyGlow, moteCount);
    auraMotes.frustumCulled = false;
    temple.add(auraMotes);
    const moteSpecs = Array.from({ length: moteCount }, (_, i) => ({
      radius: 0.65 + (i % 4) * 0.18,
      speed: 0.45 + (i % 5) * 0.11,
      phase: (i / moteCount) * Math.PI * 2,
      baseY: 0.25 + (i % 6) * 0.22,
    }));

    const templeGlowMat = new THREE.SpriteMaterial({
      map: mats.glowHaloTexture,
      color: 0xffe28a,
      transparent: true,
      opacity: 0.34,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    localMaterials.push(templeGlowMat);
    const templeGlowSprite = new THREE.Sprite(templeGlowMat);
    templeGlowSprite.position.set(0, 1.74, 0);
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

    g.add(temple);

    // Unique Religious Leader Villager (Nicer Layered Robes + Gilded Sash + White Beard + Walking Cane)
    {
      const elder = new THREE.Group();

      // Inner cream tunic
      const innerRobeGeo = trackGeo(new THREE.CylinderGeometry(0.072, 0.118, 0.26, 8));
      innerRobeGeo.translate(0, 0.16, 0);
      const innerRobe = new THREE.Mesh(innerRobeGeo, mats.leaderRobeCream);
      innerRobe.castShadow = true;
      elder.add(innerRobe);

      // Sweeping flared burgundy ceremonial outer robe
      const outerCloakGeo = trackGeo(
        new THREE.CylinderGeometry(0.082, 0.132, 0.23, 8, 1, false, Math.PI * 0.22, Math.PI * 1.56),
      );
      outerCloakGeo.translate(0, 0.15, 0);
      const outerCloak = new THREE.Mesh(outerCloakGeo, mats.leaderRobeBurgundy);
      outerCloak.castShadow = true;
      elder.add(outerCloak);

      // Gilded ceremonial stole / collar trim across shoulders & front
      const stole = new THREE.Mesh(
        trackGeo(new THREE.BoxGeometry(0.055, 0.21, 0.17)),
        mats.templeGold,
      );
      stole.position.set(0, 0.22, 0.01);
      elder.add(stole);

      // Head + Tall Ceremonial Mitre Cap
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
        trackGeo(new THREE.ConeGeometry(0.068, 0.12, 7)),
        mats.leaderRobeBurgundy,
      );
      capCrown.position.y = 0.47;
      elder.add(capCrown);

      const capTrim = new THREE.Mesh(
        trackGeo(new THREE.CylinderGeometry(0.072, 0.074, 0.025, 7)),
        mats.templeGold,
      );
      capTrim.position.y = 0.42;
      elder.add(capTrim);

      // Sculpted Full White Beard + Mustache
      const beardConeGeo = trackGeo(new THREE.ConeGeometry(0.048, 0.11, 6));
      beardConeGeo.rotateX(Math.PI);
      const beard = new THREE.Mesh(beardConeGeo, mats.whiteBeard);
      beard.position.set(0, 0.3, 0.058);
      elder.add(beard);

      const mustache = new THREE.Mesh(
        trackGeo(new THREE.BoxGeometry(0.065, 0.02, 0.028)),
        mats.whiteBeard,
      );
      mustache.position.set(0, 0.34, 0.066);
      elder.add(mustache);

      // Robed Sleeved Arms + Walking Cane Held in Right Hand
      const armGeo = trackGeo(new THREE.CylinderGeometry(0.024, 0.028, 0.14, 6));
      armGeo.translate(0, -0.065, 0);
      const armL = new THREE.Mesh(armGeo, mats.leaderRobeBurgundy);
      armL.position.set(-0.098, 0.28, 0);
      elder.add(armL);

      const armR = new THREE.Mesh(armGeo, mats.leaderRobeBurgundy);
      armR.position.set(0.098, 0.28, 0);
      elder.add(armR);

      // Walking Cane attached to right arm hand pivot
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

      elder.scale.setScalar(1.08);
      g.add(elder);

      villagers.push({
        moduleKey: 'legacy_temple',
        actor: {
          group: elder,
          armL,
          armR,
          legL,
          legR,
          mode: 'walk',
          centerX: -1.15,
          centerZ: -0.85,
          radiusX: 0.72,
          radiusZ: 0.52,
          speed: 0.42,
          phase: 0.8,
          baseRotY: 0,
        },
      });
    }

    addLanternPosts(
      g,
      'legacy_temple',
      [
        { x: -1.12, z: 1.75, rotY: 0.4 },
        { x: 0.38, z: 1.82, rotY: -0.5 },
        { x: -1.55, z: -1.05, rotY: 0.8 },
        { x: -2.45, z: -1.02, rotY: 0.6 },
      ],
      false,
      0xffe082,
    );
    modules['legacy_temple'] = g;
  }

  return {
    modules,
    villageCommonsGroup,
    villageBuildPods,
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
    templeAura,
    localMaterials,
  };
}
