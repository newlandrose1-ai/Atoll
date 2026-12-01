import * as THREE from 'three';
import { SUB_ISLAND_CATALOG } from '../game/layerCatalog';
import { SubIslandDef, SubIslandId } from '../types/world';
import { AtollMaterialLibrary } from './materials';

export interface SubIslandsController {
  rootGroup: THREE.Group;
  getInteractiveTargets: () => THREE.Object3D[];
  getAnchorWorldPosition: (id: SubIslandId, out: THREE.Vector3) => boolean;
  setHovered: (id: SubIslandId | null) => void;
  triggerInteract: (id: SubIslandId) => void;
  update: (
    grownIds: readonly SubIslandId[],
    elapsed: number,
    delta: number,
    nightAmount: number,
    reducedMotion: boolean,
  ) => void;
  dispose: () => void;
}

interface SubIslandSlot {
  def: SubIslandDef;
  anchorGroup: THREE.Group;
  bodyGroup: THREE.Group;
  proxyCollider: THREE.Mesh;
  emergeProgress: number;
  hoverAmount: number;
  interactImpulse: number;
  baseX: number;
  baseY: number;
  baseZ: number;
  updateVisual: (
    elapsed: number,
    delta: number,
    hover: number,
    impulse: number,
    nightAmount: number,
    reducedMotion: boolean,
  ) => void;
}

const _tmpVec = new THREE.Vector3();

function buildMiniIslandBase(
  bodyGroup: THREE.Group,
  mats: AtollMaterialLibrary,
  trackGeo: <T extends THREE.BufferGeometry>(g: T) => T,
  topMat: THREE.Material,
  cliffMat: THREE.Material,
  radius = 1.18,
  seed = 1,
): void {
  // Inverted faceted rock belly
  const underCone = new THREE.Mesh(
    trackGeo(new THREE.ConeGeometry(radius * 0.94, radius * 1.12, 8)),
    cliffMat,
  );
  underCone.rotation.x = Math.PI;
  underCone.rotation.y = seed * 0.4;
  underCone.position.y = -radius * 0.56;
  underCone.castShadow = true;
  bodyGroup.add(underCone);

  // Secondary craggy rock tier
  const skirt = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(radius * 0.98, radius * 0.84, 0.24, 9)),
    mats.cliffSecondary,
  );
  skirt.rotation.y = seed * 0.7;
  skirt.position.y = -0.06;
  skirt.castShadow = true;
  skirt.receiveShadow = true;
  bodyGroup.add(skirt);

  // Organic rim boulders around edge
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2 + seed * 0.31;
    const rDist = radius * (0.78 + ((i * 37) % 10) * 0.014);
    const bSize = 0.16 + (i % 3) * 0.05;
    const boulder = new THREE.Mesh(
      trackGeo(new THREE.DodecahedronGeometry(bSize, 0)),
      i % 2 === 0 ? cliffMat : mats.rockSecondary,
    );
    boulder.position.set(
      Math.cos(a) * rDist,
      0.01 - (i % 2) * 0.06,
      Math.sin(a) * rDist,
    );
    boulder.scale.set(1.2, 0.75, 1.0);
    boulder.rotation.set(i * 0.4, a, i * 0.2);
    boulder.castShadow = true;
    boulder.receiveShadow = true;
    bodyGroup.add(boulder);
  }

  // Living topsoil/moss crown
  const cap = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(radius * 0.93, radius * 0.97, 0.14, 9)),
    topMat,
  );
  cap.position.y = 0.08;
  cap.receiveShadow = true;
  bodyGroup.add(cap);
}

// Closed parametric point on the Impossible Loop River aqueduct
function sampleImpossibleRiverPoint(u: number, out: THREE.Vector3): THREE.Vector3 {
  const t = ((u % 1) + 1) % 1;
  // 4 connected segments forming a closed Escher water loop in miniature space:
  // 0.00-0.30: upper elevated aqueduct across north bridge
  // 0.30-0.46: sheer front waterfall cascade drop into lower reflecting pool
  // 0.46-0.72: calm lower pool curve around south rim
  // 0.72-1.00: optical-illusion gently ascending stepped stone channel back to aqueduct head
  if (t < 0.3) {
    const k = t / 0.3;
    const x = THREE.MathUtils.lerp(-0.56, 0.56, k);
    const z = -0.32 + Math.sin(k * Math.PI) * 0.08;
    const y = 0.68 - k * 0.04;
    return out.set(x, y, z);
  }
  if (t < 0.46) {
    const k = (t - 0.3) / 0.16;
    const x = 0.56 + Math.sin(k * Math.PI * 0.5) * 0.06;
    const z = THREE.MathUtils.lerp(-0.32, 0.16, k);
    const y = THREE.MathUtils.lerp(0.64, 0.2, k * k);
    return out.set(x, y, z);
  }
  if (t < 0.72) {
    const k = (t - 0.46) / 0.26;
    const angle = THREE.MathUtils.lerp(0.25, Math.PI * 0.95, k);
    const r = 0.54;
    return out.set(Math.cos(angle) * r, 0.2 + Math.sin(k * Math.PI) * 0.02, 0.14 + Math.sin(angle) * 0.34);
  }
  const k = (t - 0.72) / 0.28;
  return out.set(
    THREE.MathUtils.lerp(-0.54, -0.56, k),
    THREE.MathUtils.lerp(0.2, 0.68, k),
    THREE.MathUtils.lerp(0.18, -0.32, k),
  );
}

export function createSubIslandsSystem(
  scene: THREE.Scene,
  mats: AtollMaterialLibrary,
): SubIslandsController {
  const rootGroup = new THREE.Group();
  rootGroup.name = 'AtollSubIslands';
  scene.add(rootGroup);

  const ownGeometries: THREE.BufferGeometry[] = [];
  const ownMaterials: THREE.Material[] = [];

  const trackGeo = <T extends THREE.BufferGeometry>(g: T): T => {
    ownGeometries.push(g);
    return g;
  };
  const trackMat = <T extends THREE.Material>(m: T): T => {
    ownMaterials.push(m);
    return m;
  };

  const proxyMat = trackMat(
    new THREE.MeshBasicMaterial({
      transparent: true,
      opacity: 0,
      depthWrite: false,
      colorWrite: false,
    }),
  );
  const proxyGeo = trackGeo(new THREE.SphereGeometry(1.62, 10, 8));

  const slots: Map<SubIslandId, SubIslandSlot> = new Map();
  let hoveredId: SubIslandId | null = null;

  for (let i = 0; i < SUB_ISLAND_CATALOG.length; i++) {
    const def = SUB_ISLAND_CATALOG[i];
    const baseX = Math.cos(def.station.angleRad) * def.station.radius;
    const baseZ = Math.sin(def.station.angleRad) * def.station.radius;
    const baseY = def.station.yOffset;

    const anchorGroup = new THREE.Group();
    anchorGroup.position.set(baseX, baseY, baseZ);
    anchorGroup.visible = false;
    rootGroup.add(anchorGroup);

    const bodyGroup = new THREE.Group();
    bodyGroup.scale.setScalar(0.001);
    anchorGroup.add(bodyGroup);

    const proxyCollider = new THREE.Mesh(proxyGeo, proxyMat);
    proxyCollider.position.y = 0.35;
    proxyCollider.userData.subIslandId = def.id;
    anchorGroup.add(proxyCollider);

    let updateVisual: SubIslandSlot['updateVisual'] = () => undefined;

    if (def.id === 'infinite_river') {
      buildMiniIslandBase(bodyGroup, mats, trackGeo, mats.grass, mats.cliffPrimary, 1.22, 11);

      // Terraced limestone upper plateau + bridge pillars supporting optical aqueduct
      const upperPlateau = new THREE.Mesh(
        trackGeo(new THREE.CylinderGeometry(0.56, 0.64, 0.38, 7)),
        mats.templeMarble,
      );
      upperPlateau.position.set(-0.34, 0.32, -0.24);
      upperPlateau.castShadow = true;
      upperPlateau.receiveShadow = true;
      bodyGroup.add(upperPlateau);

      const plateauGrass = new THREE.Mesh(
        trackGeo(new THREE.CylinderGeometry(0.52, 0.56, 0.08, 7)),
        mats.leafMint,
      );
      plateauGrass.position.set(-0.34, 0.54, -0.24);
      bodyGroup.add(plateauGrass);

      // Elevated stone aqueduct trough across top
      const bridge = new THREE.Mesh(
        trackGeo(new THREE.BoxGeometry(1.18, 0.1, 0.24)),
        mats.pathStone,
      );
      bridge.position.set(0, 0.6, -0.28);
      bridge.castShadow = true;
      bridge.receiveShadow = true;
      bodyGroup.add(bridge);

      const aqueductStream = new THREE.Mesh(
        trackGeo(new THREE.BoxGeometry(1.12, 0.04, 0.14)),
        mats.waterLagoon,
      );
      aqueductStream.position.set(0, 0.66, -0.28);
      bodyGroup.add(aqueductStream);

      // Aqueduct support columns
      for (const px of [-0.42, 0.02, 0.44]) {
        const col = new THREE.Mesh(
          trackGeo(new THREE.CylinderGeometry(0.06, 0.08, 0.46, 6)),
          mats.cliffSecondary,
        );
        col.position.set(px, 0.36, -0.28);
        col.castShadow = true;
        bodyGroup.add(col);
      }

      // Vertical waterfall curtain & glowing pool
      const cascadeRibbon = new THREE.Mesh(
        trackGeo(new THREE.BoxGeometry(0.15, 0.48, 0.07)),
        mats.water,
      );
      cascadeRibbon.position.set(0.57, 0.42, -0.08);
      cascadeRibbon.rotation.x = 0.42;
      bodyGroup.add(cascadeRibbon);

      const lowerPool = new THREE.Mesh(
        trackGeo(new THREE.CylinderGeometry(0.64, 0.56, 0.06, 12)),
        mats.waterLagoon,
      );
      lowerPool.position.set(0.08, 0.16, 0.24);
      lowerPool.scale.set(1.12, 1, 0.72);
      bodyGroup.add(lowerPool);

      const basinRim = new THREE.Mesh(
        trackGeo(new THREE.TorusGeometry(0.58, 0.07, 6, 14)),
        mats.pathStone,
      );
      basinRim.rotation.x = Math.PI * 0.5;
      basinRim.position.set(0.08, 0.15, 0.24);
      basinRim.scale.set(1.12, 0.72, 1);
      bodyGroup.add(basinRim);

      // Optical-illusion ascending stepped return flume
      const returnSteps = new THREE.Group();
      for (let s = 0; s < 5; s++) {
        const step = new THREE.Mesh(
          trackGeo(new THREE.BoxGeometry(0.16, 0.07, 0.18)),
          mats.pathStone,
        );
        step.position.set(-0.55, 0.22 + s * 0.1, THREE.MathUtils.lerp(0.16, -0.26, s / 4));
        step.castShadow = true;
        returnSteps.add(step);
      }
      bodyGroup.add(returnSteps);

      // Miniature cypress & blossoms around bank
      const miniTrunk = new THREE.Mesh(
        trackGeo(new THREE.CylinderGeometry(0.035, 0.055, 0.32, 6)),
        mats.trunk,
      );
      miniTrunk.position.set(-0.36, 0.72, -0.28);
      bodyGroup.add(miniTrunk);

      const miniCrown = new THREE.Mesh(
        trackGeo(new THREE.ConeGeometry(0.18, 0.42, 7)),
        mats.leafCypress,
      );
      miniCrown.position.set(-0.36, 0.96, -0.28);
      miniCrown.castShadow = true;
      bodyGroup.add(miniCrown);

      const bushBlossom = new THREE.Mesh(
        trackGeo(new THREE.SphereGeometry(0.13, 7, 5)),
        mats.leafBlossom,
      );
      bushBlossom.position.set(-0.18, 0.22, 0.56);
      bodyGroup.add(bushBlossom);

      // Animated water crest beads flowing endlessly around the impossible loop
      const waterBeadGeo = trackGeo(new THREE.SphereGeometry(0.055, 7, 5));
      const beads: THREE.Mesh[] = [];
      for (let b = 0; b < 9; b++) {
        const bead = new THREE.Mesh(waterBeadGeo, b % 3 === 0 ? mats.waterFoam : mats.waterLagoon);
        bead.scale.set(1.25, 0.75, 1.0);
        bodyGroup.add(bead);
        beads.push(bead);
      }

      const mistRingMat = trackMat(
        new THREE.SpriteMaterial({
          map: mats.glowHaloTexture,
          color: '#a8f5f8',
          transparent: true,
          opacity: 0.35,
          depthWrite: false,
          blending: THREE.AdditiveBlending,
        }),
      );
      const mistSprite = new THREE.Sprite(mistRingMat);
      mistSprite.position.set(0.55, 0.25, 0.12);
      mistSprite.scale.set(0.75, 0.75, 1);
      bodyGroup.add(mistSprite);

      let flowPhase = 0;
      updateVisual = (_elapsed, delta, hover, impulse, nightAmount, reducedMotion) => {
        const speedBoost = 1 + hover * 0.45 + impulse * 1.4;
        flowPhase += (reducedMotion ? 0 : 0.24) * delta * speedBoost;
        for (let b = 0; b < beads.length; b++) {
          sampleImpossibleRiverPoint(flowPhase + b / beads.length, _tmpVec);
          beads[b].position.copy(_tmpVec);
          const sc = 0.85 + impulse * 0.35 + Math.sin((flowPhase * 6 + b) * 2) * 0.1;
          beads[b].scale.set(sc * 1.2, sc * 0.78, sc);
        }
        mistRingMat.opacity = 0.26 + nightAmount * 0.16 + hover * 0.22 + impulse * 0.32;
        const mScale = 0.7 + impulse * 0.35 + hover * 0.14;
        mistSprite.scale.set(mScale, mScale, 1);
      };
    } else if (def.id === 'lava_caldera') {
      buildMiniIslandBase(bodyGroup, mats, trackGeo, mats.ashDark, mats.ashDark, 1.24, 23);

      // Scorched caldera cone rim built from tilted basalt ridge wedges
      for (let r = 0; r < 7; r++) {
        const a = (r / 7) * Math.PI * 2 + 0.18;
        const peak = new THREE.Mesh(
          trackGeo(new THREE.ConeGeometry(0.28 + (r % 2) * 0.07, 0.42 + (r % 3) * 0.12, 5)),
          r % 2 === 0 ? mats.cliffPrimary : mats.ashDark,
        );
        peak.position.set(Math.cos(a) * 0.56, 0.28 + (r % 2) * 0.05, Math.sin(a) * 0.56);
        peak.rotation.y = a;
        peak.castShadow = true;
        peak.receiveShadow = true;
        bodyGroup.add(peak);
      }

      const lavaPoolMat = trackMat(
        new THREE.MeshStandardMaterial({
          color: '#ff7a38',
          emissive: new THREE.Color('#ff4d1a'),
          emissiveIntensity: 1.35,
          roughness: 0.38,
          metalness: 0.02,
          flatShading: true,
        }),
      );
      const lavaPool = new THREE.Mesh(
        trackGeo(new THREE.CylinderGeometry(0.42, 0.44, 0.08, 10)),
        lavaPoolMat,
      );
      lavaPool.position.y = 0.24;
      bodyGroup.add(lavaPool);

      const lavaBubbleGeo = trackGeo(new THREE.SphereGeometry(0.075, 6, 5));
      const lavaBubble = new THREE.Mesh(lavaBubbleGeo, mats.flameInner);
      lavaBubble.position.set(0.08, 0.28, -0.05);
      bodyGroup.add(lavaBubble);

      const calderaHaloMat = trackMat(
        new THREE.SpriteMaterial({
          map: mats.glowHaloTexture,
          color: '#ff9654',
          transparent: true,
          opacity: 0.48,
          depthWrite: false,
          blending: THREE.AdditiveBlending,
        }),
      );
      const calderaHalo = new THREE.Sprite(calderaHaloMat);
      calderaHalo.position.set(0, 0.45, 0);
      calderaHalo.scale.set(1.6, 1.6, 1);
      bodyGroup.add(calderaHalo);

      // Ember sparks drifting upward
      const emberGeo = trackGeo(new THREE.SphereGeometry(0.032, 5, 4));
      const embers: THREE.Mesh[] = [];
      for (let e = 0; e < 6; e++) {
        const sp = new THREE.Mesh(emberGeo, e % 2 === 0 ? mats.flameOuter : mats.flameInner);
        bodyGroup.add(sp);
        embers.push(sp);
      }

      // Unique Creature: Crested Cinder Drake patrolling the caldera rim
      const drakeGroup = new THREE.Group();
      const drakeScaleMat = trackMat(
        new THREE.MeshStandardMaterial({
          color: '#3f2e34',
          roughness: 0.7,
          metalness: 0.08,
          flatShading: true,
        }),
      );
      const drakeCrestMat = trackMat(
        new THREE.MeshStandardMaterial({
          color: '#ff9347',
          emissive: new THREE.Color('#ff5e21'),
          emissiveIntensity: 0.95,
          roughness: 0.4,
          flatShading: true,
        }),
      );

      const drakeBody = new THREE.Mesh(
        trackGeo(new THREE.CapsuleGeometry(0.072, 0.18, 4, 6)),
        drakeScaleMat,
      );
      drakeBody.rotation.x = Math.PI * 0.5;
      drakeBody.position.y = 0.085;
      drakeBody.castShadow = true;
      drakeGroup.add(drakeBody);

      const drakeHead = new THREE.Mesh(
        trackGeo(new THREE.BoxGeometry(0.11, 0.085, 0.13)),
        drakeScaleMat,
      );
      drakeHead.position.set(0, 0.125, 0.14);
      drakeGroup.add(drakeHead);

      // Glowing dorsal crest spikes & twin horns
      for (let c = 0; c < 3; c++) {
        const crest = new THREE.Mesh(
          trackGeo(new THREE.ConeGeometry(0.028, 0.075 - c * 0.012, 4)),
          drakeCrestMat,
        );
        crest.position.set(0, 0.155 - c * 0.01, 0.06 - c * 0.08);
        drakeGroup.add(crest);
      }
      for (const side of [-1, 1]) {
        const horn = new THREE.Mesh(
          trackGeo(new THREE.ConeGeometry(0.016, 0.065, 4)),
          drakeCrestMat,
        );
        horn.position.set(side * 0.036, 0.18, 0.12);
        horn.rotation.x = -0.35;
        drakeGroup.add(horn);
      }

      const drakeTail = new THREE.Group();
      drakeTail.position.set(0, 0.085, -0.12);
      const tailMesh = new THREE.Mesh(
        trackGeo(new THREE.ConeGeometry(0.048, 0.22, 5)),
        drakeScaleMat,
      );
      tailMesh.rotation.x = -Math.PI * 0.5;
      tailMesh.position.z = -0.1;
      drakeTail.add(tailMesh);
      const tailTip = new THREE.Mesh(
        trackGeo(new THREE.SphereGeometry(0.028, 5, 4)),
        drakeCrestMat,
      );
      tailTip.position.z = -0.21;
      drakeTail.add(tailTip);
      drakeGroup.add(drakeTail);

      const drakeLegs: THREE.Mesh[] = [];
      const legGeo = trackGeo(new THREE.CylinderGeometry(0.022, 0.018, 0.085, 5));
      const legPositions: Array<[number, number]> = [
        [-0.07, 0.075],
        [0.07, 0.075],
        [-0.07, -0.065],
        [0.07, -0.065],
      ];
      for (let l = 0; l < legPositions.length; l++) {
        const leg = new THREE.Mesh(legGeo, drakeScaleMat);
        leg.position.set(legPositions[l][0], 0.04, legPositions[l][1]);
        drakeGroup.add(leg);
        drakeLegs.push(leg);
      }
      bodyGroup.add(drakeGroup);

      let walkPhase = 0.6;
      updateVisual = (elapsed, delta, hover, impulse, nightAmount, reducedMotion) => {
        const speed = reducedMotion ? 0 : 0.62 + hover * 0.25 + impulse * 0.95;
        walkPhase += delta * speed;

        // Cinder drake walks an organic figure-8 loop around the caldera edge
        const rx = Math.sin(walkPhase) * 0.72;
        const rz = Math.sin(walkPhase * 2) * 0.42;
        const nextRx = Math.sin(walkPhase + 0.06) * 0.72;
        const nextRz = Math.sin((walkPhase + 0.06) * 2) * 0.42;
        const distFromPool = Math.hypot(rx, rz);
        const rimPush = distFromPool < 0.48 ? 0.48 / Math.max(0.08, distFromPool) : 1;
        const drakeHop = impulse > 0.05 ? Math.abs(Math.sin(elapsed * 9)) * impulse * 0.04 : 0;
        drakeGroup.position.set(rx * rimPush, 0.148 + drakeHop, rz * rimPush);
        drakeGroup.rotation.y = Math.atan2(nextRx - rx, nextRz - rz);

        if (!reducedMotion) {
          drakeTail.rotation.y = Math.sin(elapsed * 5.2 + impulse * 6) * (0.28 + impulse * 0.2);
          for (let l = 0; l < drakeLegs.length; l++) {
            const sign = l % 2 === 0 ? 1 : -1;
            drakeLegs[l].rotation.x = Math.sin(elapsed * 8.5) * 0.34 * sign;
          }
          lavaBubble.scale.setScalar(0.75 + Math.abs(Math.sin(elapsed * 2.1)) * 0.45 + impulse * 0.4);
          lavaBubble.position.y = 0.26 + Math.sin(elapsed * 2.1) * 0.025;
        }

        const glowPulse = 1.2 + Math.sin(elapsed * 2.8) * 0.2 + nightAmount * 0.35 + hover * 0.45 + impulse * 0.9;
        lavaPoolMat.emissiveIntensity = glowPulse;
        drakeCrestMat.emissiveIntensity = 0.85 + hover * 0.55 + impulse * 1.1;
        calderaHaloMat.opacity = 0.34 + nightAmount * 0.22 + hover * 0.22 + impulse * 0.32;
        const hs = 1.55 + Math.sin(elapsed * 2.2) * 0.08 + impulse * 0.35;
        calderaHalo.scale.set(hs, hs, 1);

        for (let e = 0; e < embers.length; e++) {
          const u = reducedMotion ? e / embers.length : ((elapsed * (0.28 + impulse * 0.22) + e / embers.length) % 1);
          const a = e * 1.15 + elapsed * 0.6;
          const r = 0.14 + u * 0.28;
          embers[e].position.set(Math.cos(a) * r, 0.3 + u * (0.85 + impulse * 0.45), Math.sin(a) * r);
          const sc = (1 - u) * (0.85 + impulse * 0.45);
          embers[e].scale.setScalar(Math.max(0.05, sc));
        }
      };
    } else if (def.id === 'luminescent_relic') {
      buildMiniIslandBase(bodyGroup, mats, trackGeo, mats.grass, mats.slateStone, 1.16, 41);

      // Ancient moss-grown stepped stone dais
      const dais1 = new THREE.Mesh(
        trackGeo(new THREE.CylinderGeometry(0.66, 0.74, 0.1, 8)),
        mats.slateStone,
      );
      dais1.position.y = 0.17;
      dais1.receiveShadow = true;
      bodyGroup.add(dais1);

      const dais2 = new THREE.Mesh(
        trackGeo(new THREE.CylinderGeometry(0.46, 0.52, 0.1, 8)),
        mats.pathStone,
      );
      dais2.position.y = 0.25;
      dais2.receiveShadow = true;
      bodyGroup.add(dais2);

      // 4 fractured perimeter stone monolith markers
      for (let p = 0; p < 4; p++) {
        const a = (p / 4) * Math.PI * 2 + 0.4;
        const pillar = new THREE.Mesh(
          trackGeo(new THREE.BoxGeometry(0.11, 0.28 + (p % 2) * 0.09, 0.11)),
          mats.slateStone,
        );
        pillar.position.set(Math.cos(a) * 0.68, 0.28, Math.sin(a) * 0.68);
        pillar.rotation.y = a;
        pillar.rotation.z = (p % 2 === 0 ? 1 : -1) * 0.08;
        pillar.castShadow = true;
        bodyGroup.add(pillar);
      }

      // Dedicated illuminated relic materials (react dramatically on hover AND touch/tap)
      const relicRuneMat = trackMat(
        new THREE.MeshStandardMaterial({
          color: '#a8f8ec',
          emissive: new THREE.Color('#4be8d2'),
          emissiveIntensity: 0.28,
          roughness: 0.22,
          metalness: 0.18,
          flatShading: true,
        }),
      );
      const relicGoldMat = trackMat(
        new THREE.MeshStandardMaterial({
          color: '#fce29c',
          emissive: new THREE.Color('#ffcb57'),
          emissiveIntensity: 0.2,
          roughness: 0.26,
          metalness: 0.65,
          flatShading: true,
        }),
      );

      // Levitating central carved Relic Monolith + floating apex pyramid + orbiting rune ring
      const monolithGroup = new THREE.Group();
      monolithGroup.position.y = 0.72;

      const coreStone = new THREE.Mesh(
        trackGeo(new THREE.OctahedronGeometry(0.24, 0)),
        mats.slateStone,
      );
      coreStone.scale.set(0.85, 1.55, 0.85);
      coreStone.castShadow = true;
      monolithGroup.add(coreStone);

      const runeBand = new THREE.Mesh(
        trackGeo(new THREE.CylinderGeometry(0.215, 0.215, 0.08, 6)),
        relicRuneMat,
      );
      monolithGroup.add(runeBand);

      const runeCore = new THREE.Mesh(
        trackGeo(new THREE.OctahedronGeometry(0.12, 0)),
        relicGoldMat,
      );
      runeCore.position.y = 0.44;
      monolithGroup.add(runeCore);

      const orbitRing = new THREE.Mesh(
        trackGeo(new THREE.TorusGeometry(0.4, 0.032, 6, 18)),
        relicRuneMat,
      );
      orbitRing.rotation.x = Math.PI * 0.34;
      monolithGroup.add(orbitRing);

      bodyGroup.add(monolithGroup);

      // Soft additive aura halo that blossoms brightly on touch/hover
      const relicHaloMat = trackMat(
        new THREE.SpriteMaterial({
          map: mats.glowHaloTexture,
          color: '#7ef5e2',
          transparent: true,
          opacity: 0.2,
          depthWrite: false,
          blending: THREE.AdditiveBlending,
        }),
      );
      const relicHalo = new THREE.Sprite(relicHaloMat);
      relicHalo.position.set(0, 0.76, 0);
      relicHalo.scale.set(1.2, 1.2, 1);
      bodyGroup.add(relicHalo);

      const runeShardGeo = trackGeo(new THREE.OctahedronGeometry(0.04, 0));
      const runeShards: THREE.Mesh[] = [];
      for (let s = 0; s < 5; s++) {
        const sh = new THREE.Mesh(runeShardGeo, s % 2 === 0 ? relicRuneMat : relicGoldMat);
        bodyGroup.add(sh);
        runeShards.push(sh);
      }

      let activeGlow = 0;
      let spinAngle = 0;
      updateVisual = (elapsed, delta, hover, impulse, nightAmount, reducedMotion) => {
        const targetGlow = Math.min(1, hover * 0.92 + impulse * 1.15);
        activeGlow = THREE.MathUtils.damp(activeGlow, targetGlow, hover > 0 || impulse > 0 ? 9 : 2.2, delta);

        const spinSpeed = reducedMotion ? 0 : 0.45 + activeGlow * 1.65;
        spinAngle += delta * spinSpeed;

        monolithGroup.position.y =
          0.72 + activeGlow * 0.16 + (reducedMotion ? 0 : Math.sin(elapsed * 2.1) * 0.055);
        monolithGroup.rotation.y = spinAngle * 0.55;
        orbitRing.rotation.z = spinAngle;
        orbitRing.rotation.y = reducedMotion ? 0 : elapsed * 0.35;
        runeCore.rotation.y = -spinAngle * 1.2;

        const baseNightGlow = nightAmount * 0.42;
        relicRuneMat.emissiveIntensity = 0.25 + baseNightGlow + activeGlow * 2.15;
        relicGoldMat.emissiveIntensity = 0.18 + baseNightGlow * 0.7 + activeGlow * 1.85;

        relicHaloMat.opacity = Math.min(0.95, 0.14 + baseNightGlow * 0.35 + activeGlow * 0.76);
        const haloSize = 1.15 + activeGlow * 1.25 + Math.sin(elapsed * 2.6) * 0.05;
        relicHalo.scale.set(haloSize, haloSize, 1);

        for (let s = 0; s < runeShards.length; s++) {
          const sa = spinAngle * 0.9 + (s / runeShards.length) * Math.PI * 2;
          const sr = 0.44 + activeGlow * 0.18;
          runeShards[s].position.set(
            Math.cos(sa) * sr,
            0.55 + activeGlow * 0.28 + Math.sin(elapsed * 2.8 + s) * 0.08,
            Math.sin(sa) * sr,
          );
          runeShards[s].rotation.y = sa;
          runeShards[s].scale.setScalar(0.65 + activeGlow * 0.65);
        }
      };
    } else {
      // 'astral_geode': Split quartz & amethyst geode cavern islet
      buildMiniIslandBase(bodyGroup, mats, trackGeo, mats.cliffSecondary, mats.cliffPrimary, 1.18, 67);

      const bowl = new THREE.Mesh(
        trackGeo(new THREE.CylinderGeometry(0.76, 0.62, 0.24, 9)),
        mats.slateStone,
      );
      bowl.position.y = 0.2;
      bowl.receiveShadow = true;
      bodyGroup.add(bowl);

      const innerCavity = new THREE.Mesh(
        trackGeo(new THREE.CylinderGeometry(0.6, 0.46, 0.09, 9)),
        mats.sandstoneOchre,
      );
      innerCavity.position.y = 0.3;
      bodyGroup.add(innerCavity);

      const amethystMat = trackMat(
        new THREE.MeshStandardMaterial({
          color: '#c9a6f5',
          emissive: new THREE.Color('#976be8'),
          emissiveIntensity: 0.25,
          roughness: 0.18,
          metalness: 0.15,
          flatShading: true,
        }),
      );
      const roseQuartzMat = trackMat(
        new THREE.MeshStandardMaterial({
          color: '#f5b8d2',
          emissive: new THREE.Color('#ec7fb4'),
          emissiveIntensity: 0.22,
          roughness: 0.2,
          metalness: 0.12,
          flatShading: true,
        }),
      );

      // Ring of outward-tilted crystal spires inside the geode bowl
      for (let c = 0; c < 7; c++) {
        const a = (c / 7) * Math.PI * 2 + 0.25;
        const h = 0.28 + (c % 3) * 0.12;
        const crystal = new THREE.Mesh(
          trackGeo(new THREE.ConeGeometry(0.11 + (c % 2) * 0.03, h, 5)),
          c % 2 === 0 ? amethystMat : roseQuartzMat,
        );
        crystal.position.set(Math.cos(a) * 0.38, 0.36 + h * 0.32, Math.sin(a) * 0.38);
        crystal.rotation.set(Math.sin(a) * 0.35, a, -Math.cos(a) * 0.35);
        crystal.castShadow = true;
        bodyGroup.add(crystal);
      }

      // Twin floating resonant prisms above geode core
      const floatPrismA = new THREE.Mesh(
        trackGeo(new THREE.OctahedronGeometry(0.18, 0)),
        amethystMat,
      );
      floatPrismA.scale.set(0.75, 1.65, 0.75);
      floatPrismA.position.y = 0.82;
      bodyGroup.add(floatPrismA);

      const floatPrismB = new THREE.Mesh(
        trackGeo(new THREE.OctahedronGeometry(0.11, 0)),
        roseQuartzMat,
      );
      floatPrismB.scale.set(0.75, 1.45, 0.75);
      floatPrismB.position.set(0.24, 0.68, -0.14);
      bodyGroup.add(floatPrismB);

      const geodeHaloMat = trackMat(
        new THREE.SpriteMaterial({
          map: mats.glowHaloTexture,
          color: '#dfb8ff',
          transparent: true,
          opacity: 0.25,
          depthWrite: false,
          blending: THREE.AdditiveBlending,
        }),
      );
      const geodeHalo = new THREE.Sprite(geodeHaloMat);
      geodeHalo.position.set(0, 0.78, 0);
      geodeHalo.scale.set(1.25, 1.25, 1);
      bodyGroup.add(geodeHalo);

      let shimmer = 0;
      let spin = 0;
      updateVisual = (elapsed, delta, hover, impulse, nightAmount, reducedMotion) => {
        const target = Math.min(1, hover * 0.85 + impulse * 1.1);
        shimmer = THREE.MathUtils.damp(shimmer, target, 6, delta);
        spin += delta * (reducedMotion ? 0 : 0.55 + shimmer * 1.5);

        floatPrismA.rotation.y = spin;
        floatPrismA.position.y = 0.82 + shimmer * 0.12 + (reducedMotion ? 0 : Math.sin(elapsed * 2.0) * 0.05);
        floatPrismB.rotation.y = -spin * 1.3;
        floatPrismB.position.y = 0.68 + shimmer * 0.1 + (reducedMotion ? 0 : Math.cos(elapsed * 2.3) * 0.04);

        const glow = 0.24 + nightAmount * 0.4 + shimmer * 1.65;
        amethystMat.emissiveIntensity = glow;
        roseQuartzMat.emissiveIntensity = glow * 0.9;
        geodeHaloMat.opacity = Math.min(0.88, 0.16 + nightAmount * 0.2 + shimmer * 0.62);
        const hs = 1.2 + shimmer * 0.85;
        geodeHalo.scale.set(hs, hs, 1);
      };
    }

    slots.set(def.id, {
      def,
      anchorGroup,
      bodyGroup,
      proxyCollider,
      emergeProgress: 0,
      hoverAmount: 0,
      interactImpulse: 0,
      baseX,
      baseY,
      baseZ,
      updateVisual,
    });
  }

  return {
    rootGroup,
    getInteractiveTargets: () => {
      const out: THREE.Object3D[] = [];
      slots.forEach((slot) => {
        if (slot.anchorGroup.visible && slot.emergeProgress > 0.25) {
          out.push(slot.proxyCollider);
        }
      });
      return out;
    },
    getAnchorWorldPosition: (id, out) => {
      const slot = slots.get(id);
      if (!slot || !slot.anchorGroup.visible) return false;
      out.copy(slot.anchorGroup.position);
      return true;
    },
    setHovered: (id) => {
      hoveredId = id;
    },
    triggerInteract: (id) => {
      const slot = slots.get(id);
      if (slot && slot.anchorGroup.visible) {
        slot.interactImpulse = 1.0;
      }
    },
    update: (grownIds, elapsed, delta, nightAmount, reducedMotion) => {
      const activeSet = new Set<SubIslandId>(grownIds);

      slots.forEach((slot, id) => {
        const shouldShow = activeSet.has(id);
        const targetEmerge = shouldShow ? 1 : 0;
        slot.emergeProgress = THREE.MathUtils.damp(
          slot.emergeProgress,
          targetEmerge,
          shouldShow ? 3.8 : 6.0,
          delta,
        );

        if (!shouldShow && slot.emergeProgress < 0.015) {
          slot.emergeProgress = 0;
          slot.anchorGroup.visible = false;
          slot.hoverAmount = 0;
          slot.interactImpulse = 0;
          return;
        }

        slot.anchorGroup.visible = true;
        slot.hoverAmount = THREE.MathUtils.damp(
          slot.hoverAmount,
          hoveredId === id ? 1 : 0,
          7.5,
          delta,
        );
        slot.interactImpulse = THREE.MathUtils.damp(slot.interactImpulse, 0, 2.3, delta);

        const popScale = slot.emergeProgress;
        slot.bodyGroup.scale.setScalar(Math.max(0.001, popScale));

        const bob = reducedMotion
          ? 0
          : Math.sin(elapsed * 0.92 + slot.def.station.angleRad * 2.1) * 0.085;
        const dip = slot.interactImpulse * 0.08;
        slot.anchorGroup.position.set(slot.baseX, slot.baseY + bob - dip, slot.baseZ);

        slot.updateVisual(
          elapsed,
          delta,
          slot.hoverAmount,
          slot.interactImpulse,
          nightAmount,
          reducedMotion,
        );
      });
    },
    dispose: () => {
      ownGeometries.forEach((g) => g.dispose());
      ownMaterials.forEach((m) => m.dispose());
      rootGroup.removeFromParent();
    },
  };
}
