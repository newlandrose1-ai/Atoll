import * as THREE from 'three';
import { AtollMaterialLibrary } from '../materials';
import { createRng, groundHeightAt, mergeGroupByMaterial } from '../mathUtils';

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
  lightPos: THREE.Vector3;
  lightColor: number;
  lightDistance: number;
  isBeacon: boolean;
  smokePuffs: Array<{ mesh: THREE.Mesh; phase: number; offsetX: number; offsetZ: number }>;
  moduleKey: string;
}

export interface FaunaSettlementResult {
  modules: Record<string, THREE.Group>;
  trees: TreeSwayActor[];
  birds: BirdActor[];
  largeCreatures: LargeCreatureAnim[];
  villagers: Array<{ moduleKey: string; actor: VillagerActor }>;
  flames: FlameAnim[];
  windmillRotors: THREE.Group[];
  armillaryRings: THREE.Group[];
  floatingBoats: Array<{ mesh: THREE.Group; baseY: number; orbit: boolean; phase: number }>;
  lanternLightTargets: Array<{ moduleKey: string; position: THREE.Vector3 }>;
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
  ) => {
    const fireY = groundHeightAt(x, z);
    const campGroup = new THREE.Group();
    campGroup.position.set(x, fireY, z);

    const staticHearth = new THREE.Group();
    const ringStoneGeo = new THREE.SphereGeometry(0.085, 6, 5);
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      const st = new THREE.Mesh(ringStoneGeo, mats.rockSecondary);
      st.position.set(Math.cos(a) * 0.26, 0.035, Math.sin(a) * 0.26);
      st.scale.set(1.1, 0.65, 0.9);
      st.castShadow = true;
      staticHearth.add(st);
    }

    const logGeo = new THREE.CylinderGeometry(0.034, 0.038, 0.34, 6);
    for (let i = 0; i < 3; i++) {
      const log = new THREE.Mesh(logGeo, mats.wood);
      log.rotation.z = Math.PI / 2 - 0.18;
      log.rotation.y = (i / 3) * Math.PI;
      log.position.y = 0.045;
      log.castShadow = true;
      staticHearth.add(log);
    }

    const ember = new THREE.Mesh(new THREE.SphereGeometry(0.11, 7, 5), mats.ember);
    ember.scale.set(1.2, 0.45, 1.2);
    ember.position.y = 0.04;
    staticHearth.add(ember);
    campGroup.add(mergeGroupByMaterial(staticHearth, trackGeo));

    const fOuterGeo = trackGeo(new THREE.ConeGeometry(0.11, 0.32, 6));
    fOuterGeo.translate(0, 0.16, 0);
    const outer = new THREE.Mesh(fOuterGeo, mats.flameOuter);
    outer.position.y = 0.06;
    campGroup.add(outer);

    const fInnerGeo = trackGeo(new THREE.ConeGeometry(0.065, 0.2, 6));
    fInnerGeo.translate(0, 0.1, 0);
    const inner = new THREE.Mesh(fInnerGeo, mats.flameInner);
    inner.position.y = 0.07;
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

    parent.add(campGroup);
    flames.push({
      outer,
      inner,
      lightPos: new THREE.Vector3(x, fireY + 0.45, z),
      lightColor: 0xff9f4d,
      lightDistance: 5.5,
      isBeacon: false,
      smokePuffs,
      moduleKey,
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
        orbitRadius: 2.55 + (i % 6) * 0.52,
        baseY: 2.45 + (i % 5) * 0.34,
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
    const localRootGeo = new THREE.CylinderGeometry(0.11, 0.22, 0.16, 7);
    localRootGeo.translate(0, 0.07, 0);
    const localTrunkGeo = new THREE.CylinderGeometry(0.08, 0.15, 0.78, 7);
    localTrunkGeo.translate(0, 0.39, 0);
    const localConeGeo = new THREE.ConeGeometry(0.46, 0.78, 7);
    const localPuffGeo = new THREE.SphereGeometry(0.42, 7, 6);

    const specs = [
      { x: -3.28, z: 0.28, type: 'pine', scale: 1.05 },
      { x: -1.42, z: 2.62, type: 'round', scale: 0.98 },
      { x: 0.32, z: -3.02, type: 'pine', scale: 1.12 },
      { x: 2.85, z: -0.72, type: 'blossom', scale: 0.94 },
      { x: 2.75, z: -2.25, type: 'round', scale: 1.05 },
      { x: -4.25, z: -0.85, type: 'pine', scale: 1.18 },
      { x: -3.45, z: 2.55, type: 'blossom', scale: 1.02 },
      { x: 0.85, z: 3.95, type: 'round', scale: 1.08 },
      { x: 4.15, z: 0.35, type: 'pine', scale: 1.1 },
    ];
    specs.forEach((ts, idx) => {
      const baseY = groundHeightAt(ts.x, ts.z) - 0.02;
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
    addBirdsTo('tree_grove_songbirds', g, mats.birdBodies, 8, [
      { x: -1.35, z: 2.58, yOffset: 1.4, ry: 0.6 },
      { x: 2.82, z: -0.7, yOffset: 1.35, ry: -1.2 },
      { x: -3.28, z: 0.28, yOffset: 1.72, ry: 2.1 },
    ]);
    modules['tree_grove_songbirds'] = g;
  }

  // 7B. tree_willow_herons
  {
    const g = new THREE.Group();
    const trunkRaw = new THREE.Group();
    const localRootGeo = new THREE.CylinderGeometry(0.11, 0.22, 0.16, 7);
    localRootGeo.translate(0, 0.07, 0);
    const localTrunkGeo = new THREE.CylinderGeometry(0.08, 0.15, 0.78, 7);
    localTrunkGeo.translate(0, 0.39, 0);
    const localConeGeo = new THREE.ConeGeometry(0.46, 0.78, 7);

    const pineSpecs = [
      { x: -3.2, z: 0.35, s: 1.15 },
      { x: -1.4, z: 2.65, s: 1.02 },
      { x: 0.35, z: -2.95, s: 1.2 },
      { x: 2.85, z: -0.65, s: 0.98 },
      { x: 2.65, z: -2.25, s: 1.08 },
      { x: -4.2, z: -0.9, s: 1.22 },
      { x: -3.4, z: 2.65, s: 1.06 },
      { x: 0.75, z: 3.9, s: 1.1 },
      { x: 4.1, z: 0.45, s: 1.04 },
    ];
    pineSpecs.forEach((ts, idx) => {
      const baseY = groundHeightAt(ts.x, ts.z) - 0.02;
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
      { x: 0.55, z: 0.85, ry: 1.1 },
      { x: 1.98, z: 0.15, ry: -2.0 },
      { x: 1.18, z: 1.62, ry: 2.4 },
    ].forEach((hp, hIdx) => {
      const heron = new THREE.Group();
      heron.position.set(hp.x, groundHeightAt(hp.x, hp.z), hp.z);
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
    addBirdsTo('tree_willow_herons', g, [mats.gullWhite, mats.birdBodies[0]], 7, [
      { x: -1.4, z: 2.65, yOffset: 1.75, ry: 0.4 },
      { x: 0.35, z: -2.95, yOffset: 1.95, ry: -1.6 },
    ]);
    modules['tree_willow_herons'] = g;
  }

  // 7C. tree_lantern_boughs: Moss cypress spires with hanging glow orbs + barn owls
  {
    const g = new THREE.Group();
    const trunkRaw = new THREE.Group();
    const cypressTrunk = new THREE.CylinderGeometry(0.055, 0.09, 0.4, 6);
    cypressTrunk.translate(0, 0.2, 0);
    const spireGeo = trackGeo(new THREE.ConeGeometry(0.24, 1.35, 7));
    spireGeo.translate(0, 0.675, 0);
    const glowOrbGeo = trackGeo(new THREE.SphereGeometry(0.045, 6, 5));

    [
      { x: -3.15, z: 0.35, s: 1.08 },
      { x: -2.4, z: -1.1, s: 0.92 },
      { x: -1.45, z: 2.58, s: 0.98 },
      { x: 0.35, z: -2.95, s: 1.12 },
      { x: 2.78, z: -0.78, s: 0.94 },
      { x: 2.65, z: -2.2, s: 1.05 },
      { x: -4.15, z: -0.9, s: 1.16 },
      { x: -3.4, z: 2.5, s: 1.04 },
      { x: 0.85, z: 3.85, s: 1.08 },
    ].forEach((cs, idx) => {
      const baseY = groundHeightAt(cs.x, cs.z) - 0.02;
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

    addBirdsTo('tree_lantern_boughs', g, [mats.owlCream, mats.deerBody], 7, [
      { x: -2.4, z: -1.1, yOffset: 1.65, ry: 0.9 },
      { x: 2.78, z: -0.78, yOffset: 1.62, ry: -0.8 },
    ]);
    modules['tree_lantern_boughs'] = g;
  }

  // 7D. tree_charred_pines: Thick-barked fire-resilient pines + circling ridge falcons
  {
    const g = new THREE.Group();
    const trunkRaw = new THREE.Group();
    const localRootGeo = new THREE.CylinderGeometry(0.11, 0.22, 0.16, 7);
    localRootGeo.translate(0, 0.07, 0);
    const localTrunkGeo = new THREE.CylinderGeometry(0.08, 0.15, 0.78, 7);
    localTrunkGeo.translate(0, 0.39, 0);
    const localConeGeo = new THREE.ConeGeometry(0.46, 0.78, 7);

    const specs = [
      { x: -3.2, z: 0.32, s: 1.1 },
      { x: -1.4, z: 2.6, s: 0.95 },
      { x: 0.35, z: -2.95, s: 1.15 },
      { x: 2.85, z: -0.65, s: 0.96 },
      { x: 2.65, z: -2.2, s: 1.05 },
      { x: -4.2, z: -0.8, s: 1.2 },
      { x: -3.35, z: 2.5, s: 1.02 },
      { x: 0.9, z: 3.85, s: 1.08 },
      { x: 4.15, z: 0.4, s: 1.06 },
    ];
    specs.forEach((ts, idx) => {
      const baseY = groundHeightAt(ts.x, ts.z) - 0.02;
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

    addBirdsTo('tree_charred_pines', g, [mats.foxCoat, mats.deerDark], 7, [
      { x: 0.35, z: -2.95, yOffset: 1.82, ry: -0.4 },
      { x: -3.2, z: 0.32, yOffset: 1.78, ry: 1.5 },
    ]);
    modules['tree_charred_pines'] = g;
  }

  // 7E. tree_palm_gulls
  {
    const g = new THREE.Group();
    const trunkRaw = new THREE.Group();
    const segGeo = new THREE.CylinderGeometry(0.065, 0.085, 0.26, 6);
    const frondGeo = new THREE.ConeGeometry(0.11, 0.62, 4);
    frondGeo.rotateX(Math.PI / 2);
    frondGeo.translate(0, 0, 0.31);

    const palmCoords = [
      { x: -3.05, z: 0.45, lean: 0.14, ry: 0.5 },
      { x: -1.35, z: 2.65, lean: 0.12, ry: 2.1 },
      { x: 0.4, z: -2.95, lean: 0.15, ry: -0.8 },
      { x: 2.8, z: -0.68, lean: 0.16, ry: 1.4 },
      { x: 2.65, z: -2.15, lean: 0.12, ry: -2.4 },
      { x: -4.1, z: -0.75, lean: 0.14, ry: 1.2 },
      { x: -3.25, z: 2.55, lean: 0.15, ry: -1.6 },
      { x: 0.95, z: 3.9, lean: 0.13, ry: 0.3 },
      { x: 4.15, z: 0.35, lean: 0.15, ry: 2.7 },
    ];
    palmCoords.forEach((pc, idx) => {
      const baseY = groundHeightAt(pc.x, pc.z) - 0.02;
      const palmBase = new THREE.Group();
      palmBase.position.set(pc.x, baseY, pc.z);
      palmBase.rotation.y = pc.ry;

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

    addBirdsTo('tree_palm_gulls', g, [mats.gullWhite], 8, [
      { x: 2.75, z: -0.65, yOffset: 1.25, ry: -1.1 },
      { x: -1.35, z: 2.65, yOffset: 1.25, ry: 0.8 },
      { x: 0.95, z: 3.9, yOffset: 1.25, ry: 2.3 },
    ]);
    modules['tree_palm_gulls'] = g;
  }

  // ============================================================================
  // SLOT 8: LARGER CREATURE (4 distinct modules, merged static skeletons)
  // ============================================================================
  // 8A. creature_meadow_deer
  {
    const g = new THREE.Group();
    const deerX = 2.05;
    const deerZ = -1.05;
    const deerGroup = new THREE.Group();
    deerGroup.position.set(deerX, groundHeightAt(deerX, deerZ), deerZ);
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

    const legGeo = new THREE.CylinderGeometry(0.024, 0.018, 0.26, 6);
    legGeo.translate(0, 0.13, 0);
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

    // Companion doe grazing across the wider meadow glade
    const doe = deerGroup.clone();
    doe.position.set(3.25, groundHeightAt(3.25, -1.75), -1.75);
    doe.rotation.y = 1.9;
    doe.scale.setScalar(0.84);
    g.add(doe);
    largeCreatures.push({
      moduleKey: 'creature_meadow_deer',
      kind: 'deer',
      group: doe,
      centerX: 3.25,
      centerZ: -1.75,
      radius: 0,
      phase: 1.4,
    });
    modules['creature_meadow_deer'] = g;
  }

  // 8B. creature_marsh_turtles
  {
    const g = new THREE.Group();
    [
      { x: 2.35, z: 1.72, ry: -0.9, s: 1.0 },
      { x: 0.4, z: 1.88, ry: 0.7, s: 0.82 },
      { x: 3.15, z: 2.18, ry: 2.1, s: 0.92 },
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
      tg.position.set(tp.x, groundHeightAt(tp.x, tp.z) + 0.04, tp.z);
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
    const ix = -1.65;
    const iz = -1.3;
    const ibex = new THREE.Group();
    ibex.position.set(ix, groundHeightAt(ix, iz) + 0.4, iz);
    ibex.rotation.y = 0.8;

    const bodyRaw = new THREE.Group();
    const body = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.19, 0.36), mats.ibexCoat);
    body.position.y = 0.28;
    body.castShadow = true;
    bodyRaw.add(body);

    const legGeo = new THREE.CylinderGeometry(0.022, 0.018, 0.22, 5);
    legGeo.translate(0, 0.11, 0);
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

    const ridgeIbex = ibex.clone();
    ridgeIbex.position.set(3.45, groundHeightAt(3.45, -1.25), -1.25);
    ridgeIbex.rotation.y = -1.6;
    ridgeIbex.scale.setScalar(0.86);
    g.add(ridgeIbex);
    largeCreatures.push({
      moduleKey: 'creature_steppe_ibex',
      kind: 'ibex',
      group: ridgeIbex,
      centerX: 3.45,
      centerZ: -1.25,
      radius: 0,
      phase: 1.5,
    });
    modules['creature_steppe_ibex'] = g;
  }

  // 8D. creature_woodland_fox
  {
    const g = new THREE.Group();
    const fox = new THREE.Group();
    const fx = 2.45;
    const fz = -1.55;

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

    const legGeo = new THREE.CylinderGeometry(0.018, 0.014, 0.16, 5);
    legGeo.translate(0, 0.08, 0);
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
      radius: 0.85,
      phase: 0.6,
    });
    modules['creature_woodland_fox'] = g;
  }

  // ============================================================================
  // SLOT 9: SETTLEMENT (4 distinct pre-industrial / medieval modules, batched static structures)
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
    const cottage = new THREE.Group();
    cottage.position.set(x, groundHeightAt(x, z) - 0.02 + yOffset, z);
    cottage.rotation.y = rotY;

    const base = new THREE.Mesh(new THREE.BoxGeometry(0.94, 0.08, 0.84), mats.pathStone);
    base.position.y = 0.04;
    base.receiveShadow = true;
    cottage.add(base);

    const step = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.05, 0.18), mats.pathStone);
    step.position.set(0, 0.025, 0.48);
    step.receiveShadow = true;
    cottage.add(step);

    const walls = new THREE.Mesh(new THREE.BoxGeometry(0.84, 0.54, 0.74), wallMat);
    walls.position.y = 0.35;
    walls.castShadow = true;
    walls.receiveShadow = true;
    cottage.add(walls);

    const roofGeo = new THREE.ConeGeometry(0.68, 0.5, 4);
    roofGeo.rotateY(Math.PI / 4);
    const roof = new THREE.Mesh(roofGeo, roofMat);
    roof.position.y = 0.87;
    roof.scale.set(1.06, 1.0, 0.96);
    roof.castShadow = true;
    cottage.add(roof);

    const chim = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.34, 0.14), mats.rockSecondary);
    chim.position.set(0.24, 0.91, -0.14);
    chim.castShadow = true;
    cottage.add(chim);

    const door = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.3, 0.05), mats.wood);
    door.position.set(0, 0.22, 0.36);
    cottage.add(door);

    const winGeo = new THREE.BoxGeometry(0.15, 0.15, 0.05);
    [
      { x: -0.24, y: 0.38, z: 0.36, ry: 0 },
      { x: 0.24, y: 0.38, z: 0.36, ry: 0 },
      { x: 0.41, y: 0.38, z: 0, ry: Math.PI / 2 },
      { x: -0.41, y: 0.38, z: 0, ry: Math.PI / 2 },
    ].forEach((wp) => {
      const win = new THREE.Mesh(winGeo, mats.windowLit);
      win.position.set(wp.x, wp.y, wp.z);
      win.rotation.y = wp.ry;
      cottage.add(win);
    });
    return cottage;
  };

  // 9A. settle_garden_hall: Timber craft cottages, stone draw-well, raised herb beds, villagers
  {
    const g = new THREE.Group();
    const staticRaw = new THREE.Group();
    staticRaw.add(buildCottage(-0.85, -1.95, 0.3, mats.cottageWallCream, mats.roofThatch));
    staticRaw.add(buildCottage(1.35, -1.75, -0.4, mats.cottageWallBlush, mats.roofTerracotta));

    const wx = -0.2;
    const wz = 1.25;
    const well = new THREE.Group();
    well.position.set(wx, groundHeightAt(wx, wz) - 0.01, wz);
    const wellBase = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.3, 0.28, 9), mats.slateStone);
    wellBase.position.y = 0.14;
    wellBase.castShadow = true;
    well.add(wellBase);
    const wellWater = new THREE.Mesh(new THREE.CylinderGeometry(0.21, 0.21, 0.04, 9), mats.water);
    wellWater.position.y = 0.24;
    well.add(wellWater);
    const postGeo = new THREE.CylinderGeometry(0.022, 0.024, 0.42, 5);
    [-0.22, 0.22].forEach((px) => {
      const p = new THREE.Mesh(postGeo, mats.wood);
      p.position.set(px, 0.44, 0);
      well.add(p);
    });
    const wellRoof = new THREE.Mesh(new THREE.ConeGeometry(0.36, 0.24, 4), mats.roofThatch);
    wellRoof.position.y = 0.72;
    wellRoof.rotation.y = Math.PI / 4;
    wellRoof.castShadow = true;
    well.add(wellRoof);
    staticRaw.add(well);

    const boxGeo = new THREE.BoxGeometry(0.75, 0.12, 0.44);
    const soilBedGeo = new THREE.BoxGeometry(0.68, 0.13, 0.38);
    const sproutSphereGeo = new THREE.SphereGeometry(0.055, 5, 4);
    [
      { x: -2.1, z: 0.75, ry: 0.35 },
      { x: -2.25, z: 0.12, ry: 0.35 },
    ].forEach((hb) => {
      const bed = new THREE.Group();
      bed.position.set(hb.x, groundHeightAt(hb.x, hb.z) + 0.04, hb.z);
      bed.rotation.y = hb.ry;
      bed.add(new THREE.Mesh(boxGeo, mats.wood));
      const earth = new THREE.Mesh(soilBedGeo, mats.trunk);
      earth.position.y = 0.01;
      bed.add(earth);
      for (let k = -2; k <= 2; k++) {
        const sp = new THREE.Mesh(sproutSphereGeo, k % 2 === 0 ? mats.leafMint : mats.leafSage);
        sp.position.set(k * 0.12, 0.09, (k % 2) * 0.08 - 0.04);
        bed.add(sp);
      }
      staticRaw.add(bed);
    });

    addFootpath(staticRaw, [
      [-0.75, -1.4],
      [-0.2, 0.15],
      [-0.2, 0.95],
    ]);
    addFootpath(staticRaw, [
      [1.2, -1.25],
      [0.35, -0.25],
      [-0.2, 0.15],
    ]);
    addFootpath(staticRaw, [
      [-0.2, 0.15],
      [-1.45, 0.48],
    ]);
    g.add(mergeGroupByMaterial(staticRaw, trackGeo));

    [
      { cx: -0.25, cz: 0.25, rx: 0.95, rz: 0.72, speed: 0.62, phase: 0.4 },
      { cx: -1.45, cz: 0.9, rx: 0.62, rz: 0.5, speed: 0.68, phase: 2.3 },
      { cx: 0.55, cz: -0.75, rx: 0.68, rz: 0.45, speed: 0.55, phase: 4.1 },
      { cx: -0.35, cz: 2.25, rx: 0.75, rz: 0.45, speed: 0.6, phase: 5.2 },
    ].forEach((wp, idx) => {
      const rig = createVillager(mats.villagerTunics[idx % mats.villagerTunics.length]);
      g.add(rig.group);
      villagers.push({
        moduleKey: 'settle_garden_hall',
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
    modules['settle_garden_hall'] = g;
  }

  // 9B. settle_marsh_docks: Timber piling pier, moored oar boat, stilt reed huts, fisherfolk
  {
    const g = new THREE.Group();
    const staticRaw = new THREE.Group();
    const lagoonY = groundHeightAt(1.35, 0.72) + 0.07;

    const pier = new THREE.Group();
    pier.position.set(0.95, lagoonY + 0.06, 0.62);
    pier.rotation.y = 0.48;
    const deck = new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.05, 1.35), mats.wood);
    deck.position.z = 0.52;
    deck.castShadow = true;
    pier.add(deck);
    const pilingGeo = new THREE.CylinderGeometry(0.032, 0.036, 0.34, 6);
    [-0.18, 0.18].forEach((px) => {
      [0.1, 0.6, 1.1].forEach((pz) => {
        const pil = new THREE.Mesh(pilingGeo, mats.timberDark);
        pil.position.set(px, -0.1, pz);
        pier.add(pil);
      });
    });
    staticRaw.add(pier);

    const boat = new THREE.Group();
    boat.position.set(1.55, lagoonY + 0.02, 1.15);
    boat.rotation.y = 1.1;
    const hull = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.24, 0.09, 0.56)), mats.wood);
    hull.castShadow = true;
    boat.add(hull);
    const bench = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.22, 0.03, 0.09)), mats.palmTrunk);
    bench.position.y = 0.05;
    boat.add(bench);
    g.add(boat);
    floatingBoats.push({ mesh: boat, baseY: lagoonY + 0.02, orbit: false, phase: 0.4 });

    const buildStiltHut = (x: number, z: number, ry: number) => {
      const hut = new THREE.Group();
      hut.position.set(x, groundHeightAt(x, z) - 0.01, z);
      hut.rotation.y = ry;
      const stiltGeo = new THREE.CylinderGeometry(0.028, 0.032, 0.24, 5);
      [
        [-0.28, -0.25],
        [0.28, -0.25],
        [-0.28, 0.25],
        [0.28, 0.25],
      ].forEach(([sx, sz]) => {
        const st = new THREE.Mesh(stiltGeo, mats.timberDark);
        st.position.set(sx, 0.11, sz);
        hut.add(st);
      });
      const floor = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.05, 0.68), mats.wood);
      floor.position.y = 0.23;
      hut.add(floor);
      const walls = new THREE.Mesh(new THREE.BoxGeometry(0.64, 0.42, 0.56), mats.cottageWallCream);
      walls.position.y = 0.46;
      walls.castShadow = true;
      hut.add(walls);
      const roof = new THREE.Mesh(new THREE.ConeGeometry(0.56, 0.42, 4), mats.roofThatch);
      roof.position.y = 0.87;
      roof.rotation.y = Math.PI / 4;
      roof.castShadow = true;
      hut.add(roof);
      const win = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.14, 0.05), mats.windowLit);
      win.position.set(0, 0.48, 0.28);
      hut.add(win);
      return hut;
    };
    staticRaw.add(buildStiltHut(-2.05, 0.85, 0.9));
    staticRaw.add(buildStiltHut(-0.75, -1.9, 0.3));
    addFootpath(staticRaw, [
      [-1.55, 0.72],
      [-0.2, 1.0],
      [0.48, 0.52],
    ]);
    g.add(mergeGroupByMaterial(staticRaw, trackGeo));

    addHearth(g, 'settle_marsh_docks', -0.2, 1.4, false);

    [
      { cx: -0.1, cz: 0.45, rx: 0.75, rz: 0.55, speed: 0.6, phase: 0.5 },
      { cx: -1.35, cz: 0.95, rx: 0.58, rz: 0.45, speed: 0.65, phase: 2.2 },
      { cx: -0.45, cz: -1.1, rx: 0.62, rz: 0.42, speed: 0.58, phase: 4.1 },
    ].forEach((wp, idx) => {
      const rig = createVillager(mats.villagerTunics[(idx + 2) % mats.villagerTunics.length]);
      g.add(rig.group);
      villagers.push({
        moduleKey: 'settle_marsh_docks',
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
    modules['settle_marsh_docks'] = g;
  }

  // 9C. settle_palisade_camp: Spiked log palisade, canvas shelters, hearth smithy, villagers
  {
    const g = new THREE.Group();
    const staticRaw = new THREE.Group();
    addHearth(g, 'settle_palisade_camp', -0.25, 1.35, true);

    const buildTent = (x: number, z: number, rotY: number, canvasMat: THREE.MeshStandardMaterial) => {
      const tent = new THREE.Group();
      tent.position.set(x, groundHeightAt(x, z) - 0.02, z);
      tent.rotation.y = rotY;
      const coneGeo = new THREE.ConeGeometry(0.48, 0.58, 6);
      coneGeo.translate(0, 0.29, 0);
      const body = new THREE.Mesh(coneGeo, canvasMat);
      body.castShadow = true;
      tent.add(body);
      const poleGeo = new THREE.CylinderGeometry(0.018, 0.02, 0.68, 5);
      poleGeo.translate(0, 0.34, 0);
      tent.add(new THREE.Mesh(poleGeo, mats.wood));
      const door = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.24, 0.08), mats.deerDark);
      door.position.set(0, 0.12, 0.36);
      door.rotation.x = -0.35;
      tent.add(door);
      return tent;
    };
    staticRaw.add(buildTent(-2.15, 0.95, 0.85, mats.tentPeach));
    staticRaw.add(buildTent(-2.55, -0.45, 1.25, mats.tentCream));
    staticRaw.add(buildCottage(-0.85, -1.95, 0.32, mats.wood, mats.roofThatch));

    // Spiked timber palisade arc protecting the outer NW camp flank
    const stakeGeo = new THREE.ConeGeometry(0.06, 0.46, 5);
    stakeGeo.translate(0, 0.23, 0);
    for (let i = 0; i < 16; i++) {
      const a = -2.65 + i * 0.115;
      const sx = Math.cos(a) * 3.45;
      const sz = Math.sin(a) * 3.25;
      const stake = new THREE.Mesh(stakeGeo, i % 2 === 0 ? mats.wood : mats.timberDark);
      stake.position.set(sx, groundHeightAt(sx, sz) - 0.02, sz);
      stake.castShadow = true;
      staticRaw.add(stake);
    }

    // Salvage workbench & anvil block
    const bench = new THREE.Group();
    bench.position.set(1.15, groundHeightAt(1.15, -1.45), -1.45);
    bench.rotation.y = -0.4;
    const table = new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.22, 0.32), mats.timberDark);
    table.position.y = 0.11;
    bench.add(table);
    const anvil = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.16, 0.14), mats.slateStone);
    anvil.position.set(0, 0.28, 0);
    bench.add(anvil);
    staticRaw.add(bench);
    g.add(mergeGroupByMaterial(staticRaw, trackGeo));

    [
      { cx: -0.25, cz: 0.25, rx: 0.85, rz: 0.65, speed: 0.65, phase: 0 },
      { cx: -1.35, cz: 1.05, rx: 0.55, rz: 0.45, speed: 0.72, phase: 2.1 },
      { cx: 0.55, cz: -0.65, rx: 0.65, rz: 0.42, speed: 0.58, phase: 4.2 },
    ].forEach((wp, idx) => {
      const rig = createVillager(mats.villagerTunics[idx]);
      g.add(rig.group);
      villagers.push({
        moduleKey: 'settle_palisade_camp',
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
    modules['settle_palisade_camp'] = g;
  }

  // 9D. settle_stone_bastion: Fortified dry-stone cottages, ruined stone arches, market stall
  {
    const g = new THREE.Group();
    const staticRaw = new THREE.Group();
    staticRaw.add(buildCottage(-0.85, -1.95, 0.25, mats.slateStone, mats.roofLavender));
    staticRaw.add(buildCottage(1.35, -1.75, -0.45, mats.pathStone, mats.roofTerracotta));

    // Low dry-stone parapet & weathered ruin arch along northwest flank
    const wallGeo = new THREE.BoxGeometry(0.45, 0.28, 0.18);
    [
      { x: -2.4, z: -0.35, ry: 0.95 },
      { x: -2.15, z: 0.1, ry: 0.72 },
      { x: -1.85, z: 0.5, ry: 0.52 },
    ].forEach((ws) => {
      const w = new THREE.Mesh(wallGeo, mats.slateStone);
      w.position.set(ws.x, groundHeightAt(ws.x, ws.z) + 0.13, ws.z);
      w.rotation.y = ws.ry;
      w.castShadow = true;
      staticRaw.add(w);
    });

    const stall = new THREE.Group();
    stall.position.set(-0.35, groundHeightAt(-0.35, 0.95) - 0.01, 0.95);
    stall.rotation.y = 0.25;
    stall.add(new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.22, 0.34), mats.wood));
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
    staticRaw.add(stall);

    addFootpath(staticRaw, [
      [-0.85, -1.52],
      [-0.45, -0.3],
      [-0.35, 0.55],
      [-0.95, 1.15],
    ]);
    addFootpath(staticRaw, [
      [1.1, -1.4],
      [0.35, -0.55],
      [-0.35, 0.1],
    ]);
    g.add(mergeGroupByMaterial(staticRaw, trackGeo));

    addHearth(g, 'settle_stone_bastion', -0.95, 1.45, true);

    [
      { cx: -0.35, cz: 0.15, rx: 0.75, rz: 0.55, speed: 0.58, phase: 0.2 },
      { cx: -1.3, cz: 0.95, rx: 0.5, rz: 0.4, speed: 0.64, phase: 2.5 },
      { cx: 0.45, cz: -0.8, rx: 0.6, rz: 0.4, speed: 0.54, phase: 4.4 },
    ].forEach((wp, idx) => {
      const rig = createVillager(mats.villagerTunics[(idx + 1) % mats.villagerTunics.length]);
      g.add(rig.group);
      villagers.push({
        moduleKey: 'settle_stone_bastion',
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
    modules['settle_stone_bastion'] = g;
  }

  // ============================================================================
  // SLOT 10: LEGACY (4 distinct medieval landmarks, merged static towers & rotors)
  // ============================================================================
  const addLanternPosts = (
    parent: THREE.Group,
    moduleKey: string,
    coords: Array<{ x: number; z: number; rotY: number }>,
    withBunting: boolean,
  ) => {
    const raw = new THREE.Group();
    const postGeo = new THREE.CylinderGeometry(0.024, 0.032, 0.72, 6);
    postGeo.translate(0, 0.36, 0);
    const armGeo = new THREE.BoxGeometry(0.16, 0.024, 0.024);
    const orbGeo = new THREE.SphereGeometry(0.075, 8, 6);
    const capGeo = new THREE.ConeGeometry(0.085, 0.05, 6);

    coords.forEach((lp) => {
      const pg = new THREE.Group();
      pg.position.set(lp.x, groundHeightAt(lp.x, lp.z) - 0.01, lp.z);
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
          const fy = groundHeightAt(fx, fz) + 0.68 - Math.sin(t * Math.PI) * 0.12;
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
      position: new THREE.Vector3(-0.25, groundHeightAt(-0.25, 1.25) + 0.95, 1.25),
    });
  };

  // 10A. legacy_windmill_festival
  {
    const g = new THREE.Group();
    const wmX = -2.25;
    const wmZ = -1.75;
    const windmill = new THREE.Group();
    windmill.position.set(wmX, groundHeightAt(wmX, wmZ) - 0.02, wmZ);
    windmill.rotation.y = 0.56;

    const wmStaticRaw = new THREE.Group();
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

    addLanternPosts(
      g,
      'legacy_windmill_festival',
      [
        { x: -1.05, z: 1.65, rotY: 0.4 },
        { x: 0.48, z: 1.82, rotY: -0.5 },
        { x: 0.38, z: 0.52, rotY: -2.2 },
        { x: -1.02, z: 0.58, rotY: 2.1 },
      ],
      true,
    );

    [
      { x: -0.72, z: 1.1, rotY: 1.15 },
      { x: 0.24, z: 1.0, rotY: -1.1 },
      { x: 0.14, z: 1.72, rotY: -2.4 },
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

  // 10B. legacy_sky_shrine
  {
    const g = new THREE.Group();
    const sx = -2.25;
    const sz = -1.75;
    const shrineRaw = new THREE.Group();
    const shrine = new THREE.Group();
    shrine.position.set(sx, groundHeightAt(sx, sz) - 0.02, sz);
    shrine.rotation.y = 0.65;

    const plinth = new THREE.Mesh(new THREE.CylinderGeometry(0.65, 0.74, 0.14, 8), mats.slateStone);
    plinth.position.y = 0.07;
    plinth.receiveShadow = true;
    shrine.add(plinth);

    const pillarGeo = new THREE.CylinderGeometry(0.055, 0.068, 1.05, 7);
    [-0.36, 0.36].forEach((px) => {
      const pil = new THREE.Mesh(pillarGeo, mats.roofTerracotta);
      pil.position.set(px, 0.56, 0.16);
      pil.castShadow = true;
      shrine.add(pil);
    });
    const lintel1 = new THREE.Mesh(new THREE.BoxGeometry(1.12, 0.09, 0.14), mats.roofTerracotta);
    lintel1.position.set(0, 1.06, 0.16);
    lintel1.castShadow = true;
    shrine.add(lintel1);
    const lintel2 = new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.06, 0.1), mats.wood);
    lintel2.position.set(0, 0.88, 0.16);
    shrine.add(lintel2);

    const oakTrunk = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.22, 0.95, 7), mats.trunk);
    oakTrunk.position.set(0, 0.5, -0.22);
    oakTrunk.castShadow = true;
    shrine.add(oakTrunk);
    [
      { x: 0, y: 1.15, z: -0.22, s: 0.58, m: mats.leafBlossom },
      { x: -0.32, y: 0.98, z: -0.18, s: 0.42, m: mats.leafMint },
      { x: 0.32, y: 1.02, z: -0.26, s: 0.44, m: mats.leafBlossom },
    ].forEach((c) => {
      const puff = new THREE.Mesh(new THREE.SphereGeometry(c.s, 7, 6), c.m);
      puff.position.set(c.x, c.y, c.z);
      puff.scale.y = 0.82;
      puff.castShadow = true;
      shrine.add(puff);
    });
    shrineRaw.add(shrine);
    g.add(mergeGroupByMaterial(shrineRaw, trackGeo));

    addLanternPosts(
      g,
      'legacy_sky_shrine',
      [
        { x: -1.1, z: 1.6, rotY: 0.4 },
        { x: 0.45, z: 1.75, rotY: -0.5 },
        { x: -1.65, z: -1.0, rotY: 0.8 },
        { x: -2.4, z: -1.1, rotY: 0.6 },
      ],
      false,
    );
    modules['legacy_sky_shrine'] = g;
  }

  // 10C. legacy_fire_beacon
  {
    const g = new THREE.Group();
    const bx = -2.25;
    const bz = -1.75;
    const beacon = new THREE.Group();
    beacon.position.set(bx, groundHeightAt(bx, bz) - 0.02, bz);

    const beaconStaticRaw = new THREE.Group();
    const tower = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.44, 1.38, 8), mats.slateStone);
    tower.position.y = 0.69;
    tower.castShadow = true;
    beaconStaticRaw.add(tower);

    const gallery = new THREE.Mesh(new THREE.CylinderGeometry(0.4, 0.34, 0.12, 8), mats.pathStone);
    gallery.position.y = 1.4;
    beaconStaticRaw.add(gallery);

    const brazierBowl = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.14, 0.12, 8), mats.lanternTrim);
    brazierBowl.position.y = 1.52;
    beaconStaticRaw.add(brazierBowl);
    beacon.add(mergeGroupByMaterial(beaconStaticRaw, trackGeo));

    const bFlameOuter = new THREE.Mesh(
      trackGeo(new THREE.ConeGeometry(0.18, 0.42, 6)),
      mats.flameOuter,
    );
    bFlameOuter.position.y = 1.74;
    beacon.add(bFlameOuter);

    const bFlameInner = new THREE.Mesh(
      trackGeo(new THREE.ConeGeometry(0.1, 0.26, 6)),
      mats.flameInner,
    );
    bFlameInner.position.y = 1.7;
    beacon.add(bFlameInner);

    flames.push({
      outer: bFlameOuter,
      inner: bFlameInner,
      lightPos: new THREE.Vector3(bx, groundHeightAt(bx, bz) - 0.02 + 1.9, bz),
      lightColor: 0xffaa4f,
      lightDistance: 7.5,
      isBeacon: true,
      smokePuffs: [],
      moduleKey: 'legacy_fire_beacon',
    });

    g.add(beacon);

    const skiff = new THREE.Group();
    const sHull = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.26, 0.1, 0.62)), mats.wood);
    sHull.castShadow = true;
    skiff.add(sHull);
    const mast = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(0.018, 0.022, 0.66, 5)),
      mats.palmTrunk,
    );
    mast.position.y = 0.34;
    skiff.add(mast);
    const sail = new THREE.Mesh(trackGeo(new THREE.ConeGeometry(0.24, 0.56, 3)), mats.sailCloth);
    sail.position.set(0, 0.38, 0.06);
    sail.scale.set(0.15, 1.0, 1.0);
    skiff.add(sail);
    g.add(skiff);
    floatingBoats.push({ mesh: skiff, baseY: 0.22, orbit: true, phase: 0 });

    addLanternPosts(
      g,
      'legacy_fire_beacon',
      [
        { x: 0.72, z: 0.68, rotY: 0.4 },
        { x: 1.15, z: 1.55, rotY: -0.6 },
        { x: -1.1, z: 1.5, rotY: 0.8 },
        { x: -1.75, z: -1.35, rotY: 0.5 },
      ],
      false,
    );
    modules['legacy_fire_beacon'] = g;
  }

  // 10D. legacy_stone_observatory
  {
    const g = new THREE.Group();
    const ox = -2.25;
    const oz = -1.75;
    const obs = new THREE.Group();
    obs.position.set(ox, groundHeightAt(ox, oz) - 0.02, oz);

    const obsStaticRaw = new THREE.Group();
    const baseTower = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.44, 1.24, 10), mats.slateStone);
    baseTower.position.y = 0.62;
    baseTower.castShadow = true;
    obsStaticRaw.add(baseTower);

    const upperRing = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.36, 0.1, 10), mats.pathStone);
    upperRing.position.y = 1.26;
    obsStaticRaw.add(upperRing);

    const dome = new THREE.Mesh(
      new THREE.SphereGeometry(0.31, 10, 6, 0, Math.PI * 2, 0, Math.PI * 0.55),
      mats.roofLavender,
    );
    dome.position.y = 1.3;
    dome.castShadow = true;
    obsStaticRaw.add(dome);

    const win = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.2, 0.06), mats.windowLit);
    win.position.set(0, 0.78, 0.36);
    obsStaticRaw.add(win);
    obs.add(mergeGroupByMaterial(obsStaticRaw, trackGeo));

    const armillaryRaw = new THREE.Group();
    const ringGeo = new THREE.CylinderGeometry(0.22, 0.22, 0.025, 16, 1, true);
    const r1 = new THREE.Mesh(ringGeo, mats.brassMetal);
    armillaryRaw.add(r1);
    const r2 = new THREE.Mesh(ringGeo, mats.brassMetal);
    r2.rotation.x = Math.PI / 2;
    armillaryRaw.add(r2);
    const r3 = new THREE.Mesh(ringGeo, mats.brassMetal);
    r3.rotation.z = Math.PI / 3;
    armillaryRaw.add(r3);
    const orbCore = new THREE.Mesh(new THREE.SphereGeometry(0.055, 8, 6), mats.brassMetal);
    armillaryRaw.add(orbCore);
    const armillary = mergeGroupByMaterial(armillaryRaw, trackGeo);
    armillary.position.set(0, 1.72, 0);
    obs.add(armillary);
    armillaryRings.push(armillary);
    g.add(obs);

    const monoRaw = new THREE.Group();
    const monoGeo = new THREE.BoxGeometry(0.14, 0.44, 0.1);
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      const mx = -0.35 + Math.cos(a) * 0.95;
      const mz = 0.85 + Math.sin(a) * 0.95;
      const stone = new THREE.Mesh(monoGeo, mats.slateStone);
      stone.position.set(mx, groundHeightAt(mx, mz) + 0.18, mz);
      stone.rotation.y = -a;
      stone.castShadow = true;
      monoRaw.add(stone);
    }
    g.add(mergeGroupByMaterial(monoRaw, trackGeo));

    addLanternPosts(
      g,
      'legacy_stone_observatory',
      [
        { x: -1.1, z: 1.55, rotY: 0.4 },
        { x: 0.38, z: 1.4, rotY: -0.6 },
        { x: -1.25, z: 0.2, rotY: 2.1 },
        { x: -1.85, z: -1.25, rotY: 0.9 },
      ],
      false,
    );
    modules['legacy_stone_observatory'] = g;
  }

  return {
    modules,
    trees,
    birds,
    largeCreatures,
    villagers,
    flames,
    windmillRotors,
    armillaryRings,
    floatingBoats,
    lanternLightTargets,
  };
}
