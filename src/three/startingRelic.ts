import * as THREE from 'three';
import { DEFAULT_RELIC_POSITION } from '../game/relicPlacement';
import { StartingRelicId } from '../types/world';
import { AtollMaterialLibrary } from './materials';
import { getFootprintGroundBounds, groundHeightAt } from './mathUtils';

export const STARTING_RELIC_X = DEFAULT_RELIC_POSITION.x;
export const STARTING_RELIC_Z = DEFAULT_RELIC_POSITION.z;
export const STARTING_RELIC_SCALE = 0.8;

export interface StartingRelicController {
  rootGroup: THREE.Group;
  getTapTarget: () => THREE.Object3D;
  getWorldPosition: (out: THREE.Vector3) => THREE.Vector3;
  getCurrentPosition: (out: THREE.Vector3) => THREE.Vector3;
  setTargetPosition: (x: number, z: number, immediate?: boolean) => void;
  setHoldProgress: (progress: number) => void;
  setDragging: (dragging: boolean) => void;
  setHovered: (hovered: boolean) => void;
  triggerTap: () => void;
  update: (
    relicId: StartingRelicId,
    elapsed: number,
    delta: number,
    nightAmount: number,
    uiExpanded: boolean,
    reducedMotion: boolean,
  ) => void;
  dispose: () => void;
}

interface RelicSlotRuntime {
  group: THREE.Group;
  updateVisual: (
    elapsed: number,
    delta: number,
    hover: number,
    tapPulse: number,
    openFactor: number,
    nightAmount: number,
    reducedMotion: boolean,
  ) => void;
}

interface CobbleEntry {
  mesh: THREE.Mesh;
  angle: number;
  dist: number;
}

function buildCrescentGeometry(trackGeo: <T extends THREE.BufferGeometry>(g: T) => T): THREE.BufferGeometry {
  // Parametric crescent contour using outer and inner circular arcs
  const outerR = 0.25;
  const innerR = 0.205;
  const offsetX = 0.095;
  const interX = (outerR * outerR - innerR * innerR + offsetX * offsetX) / (2 * offsetX);
  const interY = Math.sqrt(Math.max(0.001, outerR * outerR - interX * interX));

  const outerStart = Math.atan2(interY, interX);
  const outerEnd = Math.atan2(-interY, interX) + Math.PI * 2;
  const innerStart = Math.atan2(-interY, interX - offsetX);
  const innerEnd = Math.atan2(interY, interX - offsetX);

  const shape = new THREE.Shape();
  const segs = 22;
  for (let i = 0; i <= segs; i++) {
    const a = THREE.MathUtils.lerp(outerStart, outerEnd, i / segs);
    const px = Math.cos(a) * outerR;
    const py = Math.sin(a) * outerR;
    if (i === 0) shape.moveTo(px, py);
    else shape.lineTo(px, py);
  }
  for (let i = 0; i <= segs; i++) {
    const a = THREE.MathUtils.lerp(innerStart, innerEnd, i / segs);
    const px = offsetX + Math.cos(a) * innerR;
    const py = Math.sin(a) * innerR;
    shape.lineTo(px, py);
  }
  shape.closePath();

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: 0.055,
    bevelEnabled: true,
    bevelThickness: 0.016,
    bevelSize: 0.014,
    bevelSegments: 2,
    curveSegments: 16,
  });
  geo.center();
  return trackGeo(geo);
}

export function createStartingRelicSystem(
  islandGroup: THREE.Group,
  mats: AtollMaterialLibrary,
  isSoftwareGl: boolean,
): StartingRelicController {
  const rootGroup = new THREE.Group();
  rootGroup.name = 'StartingRelicSanctuary';
  islandGroup.add(rootGroup);

  const liftGroup = new THREE.Group();
  rootGroup.add(liftGroup);

  const visualGroup = new THREE.Group();
  visualGroup.scale.setScalar(STARTING_RELIC_SCALE);
  liftGroup.add(visualGroup);

  const ownGeos: THREE.BufferGeometry[] = [];
  const ownMats: THREE.Material[] = [];
  const trackGeo = <T extends THREE.BufferGeometry>(g: T): T => {
    ownGeos.push(g);
    return g;
  };
  const trackMat = <T extends THREE.Material>(m: T): T => {
    ownMats.push(m);
    return m;
  };

  // Unit-height 20%-smaller stone plinth that scales smoothly to terrain slope depth
  const baseSlab = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(0.368, 0.432, 1.0, 10)),
    mats.slateStone,
  );
  baseSlab.receiveShadow = true;
  baseSlab.castShadow = true;
  liftGroup.add(baseSlab);

  // Grounded perimeter cobble ring (stays flush on local terrain even while relic lifts)
  const cobbleGeo = trackGeo(new THREE.DodecahedronGeometry(0.068, 0));
  const cobbles: CobbleEntry[] = [];
  for (let i = 0; i < 8; i++) {
    const angle = (i / 8) * Math.PI * 2 + 0.25;
    const dist = 0.375 + (i % 2) * 0.042;
    const cobble = new THREE.Mesh(
      cobbleGeo,
      i % 2 === 0 ? mats.rockSecondary : mats.rockPebble,
    );
    cobble.scale.set(1.22, 0.58, 1.0);
    cobble.rotation.y = angle;
    cobble.receiveShadow = true;
    cobble.castShadow = true;
    rootGroup.add(cobble);
    cobbles.push({ mesh: cobble, angle, dist });
  }

  // Subtle idle resonance ring on the ground
  const idleRingMat = trackMat(
    new THREE.MeshBasicMaterial({
      color: '#ffdf8c',
      transparent: true,
      opacity: 0.28,
      side: THREE.DoubleSide,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    }),
  );
  const idleRing = new THREE.Mesh(
    trackGeo(new THREE.RingGeometry(0.375, 0.42, 28)),
    idleRingMat,
  );
  idleRing.rotation.x = -Math.PI / 2;
  idleRing.position.y = 0.022;
  rootGroup.add(idleRing);

  // Crisp terrain snap target reticle shown while holding or dragging
  const dragTargetRingMat = trackMat(
    new THREE.MeshBasicMaterial({
      color: '#ffdf8c',
      transparent: true,
      opacity: 0,
      side: THREE.DoubleSide,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    }),
  );
  const dragTargetRing = new THREE.Mesh(
    trackGeo(new THREE.RingGeometry(0.33, 0.415, 28)),
    dragTargetRingMat,
  );
  dragTargetRing.rotation.x = -Math.PI / 2;
  dragTargetRing.position.y = 0.018;
  dragTargetRing.visible = false;
  rootGroup.add(dragTargetRing);

  // Expanding tap / place shockwave ring
  const shockwaveMat = trackMat(
    new THREE.MeshBasicMaterial({
      color: '#ffffff',
      transparent: true,
      opacity: 0,
      side: THREE.DoubleSide,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    }),
  );
  const shockwaveRing = new THREE.Mesh(
    trackGeo(new THREE.RingGeometry(0.35, 0.43, 28)),
    shockwaveMat,
  );
  shockwaveRing.rotation.x = -Math.PI / 2;
  shockwaveRing.position.y = 0.036;
  shockwaveRing.visible = false;
  liftGroup.add(shockwaveRing);

  // Soft additive glow halo billboard scaled for 20%-smaller relic
  const haloMat = trackMat(
    new THREE.SpriteMaterial({
      map: mats.glowHaloTexture,
      color: '#ffd97d',
      transparent: true,
      opacity: 0.34,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    }),
  );
  const haloSprite = new THREE.Sprite(haloMat);
  haloSprite.position.set(0, 0.54, 0);
  haloSprite.scale.set(1.22, 1.22, 1);
  liftGroup.add(haloSprite);

  // Subtle local PointLight
  const relicLight = isSoftwareGl
    ? null
    : new THREE.PointLight(0xffd27a, 0.5, 3.0, 2.0);
  if (relicLight) {
    relicLight.position.set(0, 0.58, 0);
    liftGroup.add(relicLight);
  }

  // Proportional forgiving tap collider for the 0.8x relic
  const tapMat = trackMat(
    new THREE.MeshBasicMaterial({
      transparent: true,
      opacity: 0,
      depthWrite: false,
      colorWrite: false,
    }),
  );
  const tapCollider = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(0.56, 0.62, 1.24, 12)),
    tapMat,
  );
  tapCollider.position.y = 0.56;
  tapCollider.userData.isStartingRelic = true;
  liftGroup.add(tapCollider);

  let curX = STARTING_RELIC_X;
  let curZ = STARTING_RELIC_Z;
  let targetX = STARTING_RELIC_X;
  let targetZ = STARTING_RELIC_Z;
  let lastGroundX = Number.NaN;
  let lastGroundZ = Number.NaN;

  const syncGrounding = (x: number, z: number) => {
    lastGroundX = x;
    lastGroundZ = z;
    const bounds = getFootprintGroundBounds(x, z, 0.35, 0.35);
    const groundTopY = bounds.maxY + 0.028;
    const plinthDepth = Math.max(0.18, bounds.maxY - bounds.minY + 0.14);

    rootGroup.position.set(x, groundTopY, z);
    baseSlab.scale.y = plinthDepth;
    baseSlab.position.y = -plinthDepth * 0.5 + 0.012;

    for (let i = 0; i < cobbles.length; i++) {
      const c = cobbles[i];
      const lx = Math.cos(c.angle) * c.dist;
      const lz = Math.sin(c.angle) * c.dist;
      const localGroundY = groundHeightAt(x + lx, z + lz) - groundTopY;
      c.mesh.position.set(lx, localGroundY + 0.015, lz);
    }
  };

  syncGrounding(curX, curZ);

  // Build the 3 distinct Relic groups inside `visualGroup` (scaled 0.80)
  const relicSlots = new Map<StartingRelicId, RelicSlotRuntime>();

  // --------------------------------------------------------------------------
  // 1. GOLDEN CRESCENT & ALTAR ('golden_crescent')
  // --------------------------------------------------------------------------
  {
    const g = new THREE.Group();
    visualGroup.add(g);

    const altarStep = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(0.38, 0.43, 0.12, 8)),
      mats.templeMarble,
    );
    altarStep.position.y = 0.06;
    altarStep.castShadow = true;
    altarStep.receiveShadow = true;
    g.add(altarStep);

    const altarPedestal = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(0.24, 0.29, 0.2, 8)),
      mats.templeMarble,
    );
    altarPedestal.position.y = 0.21;
    altarPedestal.castShadow = true;
    altarPedestal.receiveShadow = true;
    g.add(altarPedestal);

    const altarInlay = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(0.2, 0.22, 0.05, 8)),
      mats.ashDark,
    );
    altarInlay.position.y = 0.32;
    g.add(altarInlay);

    const bollardGeo = trackGeo(new THREE.BoxGeometry(0.065, 0.16, 0.065));
    const capGeo = trackGeo(new THREE.OctahedronGeometry(0.042, 0));
    const goldAccentMat = trackMat(
      new THREE.MeshPhysicalMaterial({
        color: '#f5cf6c',
        emissive: new THREE.Color('#ffbd3d'),
        emissiveIntensity: 0.32,
        roughness: 0.22,
        metalness: 0.82,
        clearcoat: isSoftwareGl ? 0 : 0.45,
        flatShading: true,
      }),
    );

    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * Math.PI * 2 + Math.PI / 4;
      const bx = Math.cos(a) * 0.32;
      const bz = Math.sin(a) * 0.32;
      const bol = new THREE.Mesh(bollardGeo, mats.templeMarble);
      bol.position.set(bx, 0.18, bz);
      bol.rotation.y = a;
      bol.castShadow = true;
      g.add(bol);

      const cap = new THREE.Mesh(capGeo, goldAccentMat);
      cap.position.set(bx, 0.28, bz);
      g.add(cap);
    }

    const floatGroup = new THREE.Group();
    floatGroup.position.y = 0.68;
    g.add(floatGroup);

    const crescentMesh = new THREE.Mesh(buildCrescentGeometry(trackGeo), goldAccentMat);
    crescentMesh.rotation.z = -0.38;
    crescentMesh.castShadow = true;
    floatGroup.add(crescentMesh);

    const sunOrbMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: '#fff4c9',
        emissive: new THREE.Color('#ffd35e'),
        emissiveIntensity: 1.05,
        roughness: 0.18,
        metalness: 0.15,
        flatShading: true,
      }),
    );
    const sunOrb = new THREE.Mesh(
      trackGeo(new THREE.OctahedronGeometry(0.085, 0)),
      sunOrbMat,
    );
    sunOrb.position.set(0.07, 0.08, 0);
    floatGroup.add(sunOrb);

    const filigreeRing = new THREE.Mesh(
      trackGeo(new THREE.TorusGeometry(0.32, 0.014, 6, 24)),
      goldAccentMat,
    );
    filigreeRing.rotation.x = Math.PI * 0.36;
    floatGroup.add(filigreeRing);

    const moteGeo = trackGeo(new THREE.OctahedronGeometry(0.028, 0));
    const motes: THREE.Mesh[] = [];
    for (let m = 0; m < 7; m++) {
      const mote = new THREE.Mesh(moteGeo, sunOrbMat);
      g.add(mote);
      motes.push(mote);
    }

    let spin = 0;
    relicSlots.set('golden_crescent', {
      group: g,
      updateVisual: (elapsed, delta, hover, tapPulse, openFactor, nightAmount, reducedMotion) => {
        const boost = hover * 0.8 + tapPulse * 1.15 + openFactor * 0.4;
        const speed = reducedMotion ? 0 : 0.42 + boost * 1.1;
        spin += delta * speed;

        const bob = reducedMotion ? 0 : Math.sin(elapsed * 2.0) * 0.045;
        floatGroup.position.y = 0.68 + bob + hover * 0.08 + tapPulse * 0.12 + openFactor * 0.05;
        floatGroup.rotation.y = spin;

        sunOrb.rotation.y = -spin * 1.8;
        sunOrb.rotation.x = reducedMotion ? 0 : elapsed * 0.9;
        const orbScale = 1 + hover * 0.14 + tapPulse * 0.32;
        sunOrb.scale.setScalar(orbScale);

        filigreeRing.rotation.z = spin * 0.7;
        filigreeRing.rotation.y = reducedMotion ? 0 : Math.sin(elapsed * 0.8) * 0.25;

        goldAccentMat.emissiveIntensity = 0.28 + nightAmount * 0.35 + boost * 0.85;
        sunOrbMat.emissiveIntensity = 0.95 + nightAmount * 0.45 + boost * 1.45;

        for (let m = 0; m < motes.length; m++) {
          const u = reducedMotion ? m / motes.length : ((elapsed * (0.24 + boost * 0.18) + m / motes.length) % 1);
          const a = spin * 0.85 + m * 1.15;
          const r = 0.24 + Math.sin(u * Math.PI) * (0.14 + boost * 0.08);
          motes[m].position.set(Math.cos(a) * r, 0.32 + u * (0.72 + boost * 0.2), Math.sin(a) * r);
          const ms = Math.sin(u * Math.PI) * (0.65 + boost * 0.45);
          motes[m].scale.setScalar(Math.max(0.05, ms));
          motes[m].rotation.y = a;
        }
      },
    });
  }

  // --------------------------------------------------------------------------
  // 2. GEODE & CRYSTAL STRUCTURE ('crystal_geode')
  // --------------------------------------------------------------------------
  {
    const g = new THREE.Group();
    visualGroup.add(g);

    const geodeShell = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(0.41, 0.34, 0.22, 9)),
      mats.ashDark,
    );
    geodeShell.position.y = 0.11;
    geodeShell.castShadow = true;
    geodeShell.receiveShadow = true;
    g.add(geodeShell);

    const agateRim = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(0.35, 0.31, 0.06, 9)),
      mats.pathStone,
    );
    agateRim.position.y = 0.21;
    agateRim.receiveShadow = true;
    g.add(agateRim);

    const outerCrustShardGeo = trackGeo(new THREE.ConeGeometry(0.11, 0.26, 5));
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * Math.PI * 2 + 0.3;
      const wall = new THREE.Mesh(outerCrustShardGeo, mats.cliffPrimary);
      wall.position.set(Math.cos(a) * 0.36, 0.22, Math.sin(a) * 0.36);
      wall.rotation.set(Math.sin(a) * 0.22, a, -Math.cos(a) * 0.22);
      wall.castShadow = true;
      g.add(wall);
    }

    const aquaCrystalMat = trackMat(
      new THREE.MeshPhysicalMaterial({
        color: '#88f2e8',
        emissive: new THREE.Color('#3adac8'),
        emissiveIntensity: 0.48,
        roughness: 0.14,
        metalness: 0.08,
        clearcoat: isSoftwareGl ? 0 : 0.85,
        clearcoatRoughness: 0.1,
        flatShading: true,
      }),
    );

    const amethystMat = trackMat(
      new THREE.MeshPhysicalMaterial({
        color: '#cfb2ff',
        emissive: new THREE.Color('#956df2'),
        emissiveIntensity: 0.4,
        roughness: 0.16,
        metalness: 0.1,
        clearcoat: isSoftwareGl ? 0 : 0.8,
        clearcoatRoughness: 0.12,
        flatShading: true,
      }),
    );

    const mainSpire = new THREE.Mesh(
      trackGeo(new THREE.ConeGeometry(0.13, 0.56, 6)),
      aquaCrystalMat,
    );
    mainSpire.position.y = 0.46;
    mainSpire.castShadow = true;
    g.add(mainSpire);

    const crystalSpecs = [
      { a: 0.2, r: 0.2, h: 0.38, w: 0.085, tilt: 0.36, mat: amethystMat },
      { a: 1.25, r: 0.22, h: 0.31, w: 0.072, tilt: 0.42, mat: aquaCrystalMat },
      { a: 2.35, r: 0.19, h: 0.42, w: 0.088, tilt: 0.32, mat: aquaCrystalMat },
      { a: 3.4, r: 0.21, h: 0.34, w: 0.075, tilt: 0.38, mat: amethystMat },
      { a: 4.45, r: 0.22, h: 0.29, w: 0.068, tilt: 0.44, mat: aquaCrystalMat },
      { a: 5.5, r: 0.19, h: 0.36, w: 0.078, tilt: 0.34, mat: amethystMat },
    ];
    crystalSpecs.forEach((cs) => {
      const spire = new THREE.Mesh(
        trackGeo(new THREE.ConeGeometry(cs.w, cs.h, 6)),
        cs.mat,
      );
      spire.position.set(Math.cos(cs.a) * cs.r, 0.22 + cs.h * 0.42, Math.sin(cs.a) * cs.r);
      spire.rotation.set(Math.sin(cs.a) * cs.tilt, cs.a, -Math.cos(cs.a) * cs.tilt);
      spire.castShadow = true;
      g.add(spire);
    });

    const prismCore = new THREE.Mesh(
      trackGeo(new THREE.OctahedronGeometry(0.11, 0)),
      amethystMat,
    );
    prismCore.scale.set(0.75, 1.65, 0.75);
    prismCore.position.y = 0.92;
    g.add(prismCore);

    const chipGeo = trackGeo(new THREE.OctahedronGeometry(0.036, 0));
    const chips: THREE.Mesh[] = [];
    for (let c = 0; c < 6; c++) {
      const chip = new THREE.Mesh(chipGeo, c % 2 === 0 ? aquaCrystalMat : amethystMat);
      chip.scale.set(0.75, 1.4, 0.75);
      g.add(chip);
      chips.push(chip);
    }

    let spin = 0;
    relicSlots.set('crystal_geode', {
      group: g,
      updateVisual: (elapsed, delta, hover, tapPulse, openFactor, nightAmount, reducedMotion) => {
        const boost = hover * 0.85 + tapPulse * 1.2 + openFactor * 0.4;
        spin += delta * (reducedMotion ? 0 : 0.55 + boost * 1.35);

        const bob = reducedMotion ? 0 : Math.sin(elapsed * 2.2) * 0.04;
        prismCore.position.y = 0.92 + bob + hover * 0.09 + tapPulse * 0.14 + openFactor * 0.05;
        prismCore.rotation.y = spin;

        const glow = 0.38 + nightAmount * 0.45 + boost * 1.25;
        aquaCrystalMat.emissiveIntensity = glow;
        amethystMat.emissiveIntensity = glow * 0.92;

        for (let c = 0; c < chips.length; c++) {
          const ca = spin * 0.9 + (c / chips.length) * Math.PI * 2;
          const cr = 0.34 + boost * 0.1;
          const cy =
            0.52 +
            (c % 3) * 0.12 +
            boost * 0.1 +
            (reducedMotion ? 0 : Math.sin(elapsed * 2.5 + c) * 0.05);
          chips[c].position.set(Math.cos(ca) * cr, cy, Math.sin(ca) * cr);
          chips[c].rotation.y = -ca * 1.5;
          chips[c].scale.setScalar(0.8 + boost * 0.38);
        }
      },
    });
  }

  // --------------------------------------------------------------------------
  // 3. ANCIENT HUMMING COPPER PRIMEVAL RELIC ('copper_monolith')
  // --------------------------------------------------------------------------
  {
    const g = new THREE.Group();
    visualGroup.add(g);

    const primevalDais = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(0.4, 0.45, 0.13, 6)),
      mats.slateStone,
    );
    primevalDais.position.y = 0.065;
    primevalDais.castShadow = true;
    primevalDais.receiveShadow = true;
    g.add(primevalDais);

    const copperMat = trackMat(
      new THREE.MeshPhysicalMaterial({
        color: '#cd7b4c',
        emissive: new THREE.Color('#7a3518'),
        emissiveIntensity: 0.22,
        roughness: 0.32,
        metalness: 0.78,
        clearcoat: isSoftwareGl ? 0 : 0.25,
        flatShading: true,
      }),
    );

    const verdigrisMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: '#5fa897',
        roughness: 0.72,
        metalness: 0.28,
        flatShading: true,
      }),
    );

    const copperRuneMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: '#ffd285',
        emissive: new THREE.Color('#ff9b42'),
        emissiveIntensity: 0.95,
        roughness: 0.24,
        metalness: 0.45,
        flatShading: true,
      }),
    );

    const finGeo = trackGeo(new THREE.BoxGeometry(0.065, 0.28, 0.16));
    for (let f = 0; f < 3; f++) {
      const a = (f / 3) * Math.PI * 2 + 0.3;
      const fin = new THREE.Mesh(finGeo, f === 1 ? verdigrisMat : copperMat);
      fin.position.set(Math.cos(a) * 0.25, 0.22, Math.sin(a) * 0.25);
      fin.rotation.y = -a + Math.PI / 2;
      fin.rotation.x = 0.18;
      fin.castShadow = true;
      g.add(fin);
    }

    const monolithShaft = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(0.115, 0.175, 0.62, 6)),
      copperMat,
    );
    monolithShaft.position.y = 0.42;
    monolithShaft.castShadow = true;
    monolithShaft.receiveShadow = true;
    g.add(monolithShaft);

    const capstone = new THREE.Mesh(
      trackGeo(new THREE.ConeGeometry(0.125, 0.18, 6)),
      verdigrisMat,
    );
    capstone.position.y = 0.81;
    capstone.castShadow = true;
    g.add(capstone);

    [0.29, 0.46, 0.62].forEach((ry, idx) => {
      const collar = new THREE.Mesh(
        trackGeo(new THREE.CylinderGeometry(0.165 - idx * 0.018, 0.17 - idx * 0.018, 0.036, 6)),
        copperRuneMat,
      );
      collar.position.y = ry;
      g.add(collar);
    });

    const outerGimbal = new THREE.Mesh(
      trackGeo(new THREE.TorusGeometry(0.34, 0.022, 6, 22)),
      copperMat,
    );
    outerGimbal.position.y = 0.56;
    outerGimbal.rotation.x = Math.PI * 0.34;
    g.add(outerGimbal);

    const innerGimbal = new THREE.Mesh(
      trackGeo(new THREE.TorusGeometry(0.26, 0.016, 6, 20)),
      copperRuneMat,
    );
    innerGimbal.position.y = 0.56;
    innerGimbal.rotation.x = -Math.PI * 0.32;
    g.add(innerGimbal);

    const sparkGeo = trackGeo(new THREE.OctahedronGeometry(0.026, 0));
    const sparks: THREE.Mesh[] = [];
    for (let s = 0; s < 6; s++) {
      const sp = new THREE.Mesh(sparkGeo, copperRuneMat);
      g.add(sp);
      sparks.push(sp);
    }

    let spin = 0;
    relicSlots.set('copper_monolith', {
      group: g,
      updateVisual: (elapsed, delta, hover, tapPulse, openFactor, nightAmount, reducedMotion) => {
        const boost = hover * 0.85 + tapPulse * 1.2 + openFactor * 0.45;
        spin += delta * (reducedMotion ? 0 : 0.62 + boost * 1.45);

        const humVib = reducedMotion
          ? 0
          : Math.sin(elapsed * 18.0) * (0.002 + boost * 0.005);
        outerGimbal.position.y = 0.56 + humVib + hover * 0.03 + tapPulse * 0.05;
        outerGimbal.rotation.y = spin * 0.85;
        outerGimbal.rotation.z = spin * 0.45;

        innerGimbal.position.y = 0.56 - humVib + hover * 0.03 + tapPulse * 0.05;
        innerGimbal.rotation.y = -spin * 1.15;
        innerGimbal.rotation.z = -spin * 0.6;

        const humPulse = reducedMotion ? 1.0 : 0.85 + Math.sin(elapsed * 3.4) * 0.16;
        copperRuneMat.emissiveIntensity = (0.85 + nightAmount * 0.45 + boost * 1.45) * humPulse;
        copperMat.emissiveIntensity = 0.18 + boost * 0.48;

        for (let s = 0; s < sparks.length; s++) {
          const u = reducedMotion ? s / sparks.length : ((elapsed * (0.28 + boost * 0.2) + s / sparks.length) % 1);
          const a = spin * 0.7 + s * 1.05;
          const r = 0.24 + u * (0.14 + boost * 0.08);
          sparks[s].position.set(Math.cos(a) * r, 0.22 + u * (0.76 + boost * 0.22), Math.sin(a) * r);
          const sc = (1 - u) * (0.75 + boost * 0.5);
          sparks[s].scale.setScalar(Math.max(0.05, sc));
          sparks[s].rotation.y = a;
        }
      },
    });
  }

  let activeRelicId: StartingRelicId = 'golden_crescent';
  let hovered = false;
  let dragging = false;
  let holdTarget = 0;
  let hoverAmount = 0;
  let dragAmount = 0;
  let holdAmount = 0;
  let tapPulse = 0;
  let openAmount = 0;
  let shockwaveProgress = 1;

  const RELIC_TINTS: Record<StartingRelicId, { halo: number; light: number }> = {
    golden_crescent: { halo: 0xffd773, light: 0xffcc5e },
    crystal_geode: { halo: 0x7ef3e6, light: 0x70ebe0 },
    copper_monolith: { halo: 0xffa663, light: 0xff9a54 },
  };

  return {
    rootGroup,
    getTapTarget: () => tapCollider,
    getWorldPosition: (out) => {
      rootGroup.getWorldPosition(out);
      return out;
    },
    getCurrentPosition: (out) => {
      out.set(curX, rootGroup.position.y, curZ);
      return out;
    },
    setTargetPosition: (x, z, immediate = false) => {
      targetX = x;
      targetZ = z;
      if (immediate) {
        curX = x;
        curZ = z;
        syncGrounding(curX, curZ);
      }
    },
    setHoldProgress: (progress) => {
      holdTarget = THREE.MathUtils.clamp(progress, 0, 1);
    },
    setDragging: (nextDragging) => {
      dragging = nextDragging;
      if (nextDragging) {
        holdTarget = 0;
      }
    },
    setHovered: (nextHovered) => {
      hovered = nextHovered;
    },
    triggerTap: () => {
      tapPulse = 1.0;
      shockwaveProgress = 0;
    },
    update: (relicId, elapsed, delta, nightAmount, uiExpanded, reducedMotion) => {
      if (relicId !== activeRelicId) {
        activeRelicId = relicId;
      }

      const posDamp = dragging ? 20 : 12;
      curX = THREE.MathUtils.damp(curX, targetX, posDamp, delta);
      curZ = THREE.MathUtils.damp(curZ, targetZ, posDamp, delta);
      if (Math.abs(curX - lastGroundX) > 0.0005 || Math.abs(curZ - lastGroundZ) > 0.0005) {
        syncGrounding(curX, curZ);
      }

      hoverAmount = THREE.MathUtils.damp(hoverAmount, hovered || dragging ? 1 : 0, 8.5, delta);
      dragAmount = THREE.MathUtils.damp(dragAmount, dragging ? 1 : 0, 14, delta);
      holdAmount = THREE.MathUtils.damp(holdAmount, holdTarget, 18, delta);
      tapPulse = THREE.MathUtils.damp(tapPulse, 0, 2.8, delta);
      openAmount = THREE.MathUtils.damp(openAmount, uiExpanded ? 1 : 0, 5.5, delta);

      const liftY =
        dragAmount * (reducedMotion ? 0.14 : 0.22) +
        holdAmount * (1 - dragAmount) * (reducedMotion ? 0.02 : 0.045);
      liftGroup.position.y = liftY;
      visualGroup.scale.setScalar(STARTING_RELIC_SCALE * (1 + dragAmount * 0.04));

      const palette = RELIC_TINTS[relicId];
      haloMat.color.setHex(palette.halo);
      idleRingMat.color.setHex(palette.halo);
      dragTargetRingMat.color.setHex(palette.halo);
      shockwaveMat.color.setHex(palette.halo);

      if (relicLight) {
        relicLight.color.setHex(palette.light);
        relicLight.intensity =
          0.38 +
          nightAmount * 0.52 +
          hoverAmount * 0.45 +
          dragAmount * 0.45 +
          tapPulse * 0.85 +
          openAmount * 0.22;
      }

      // Ground idle resonance ring
      const breathe = reducedMotion ? 0 : Math.sin(elapsed * 2.1) * 0.08;
      idleRingMat.opacity = Math.min(
        0.85,
        (0.2 + nightAmount * 0.18 + hoverAmount * 0.28 + openAmount * 0.16 + breathe * 0.25) *
          (1 - dragAmount * 0.55),
      );
      const ringScale = 1 + breathe * 0.35 + hoverAmount * 0.08 + openAmount * 0.05;
      idleRing.scale.set(ringScale, ringScale, 1);

      // Hold charge / drag snap ground target reticle
      if (dragAmount > 0.02 || holdAmount > 0.02) {
        dragTargetRing.visible = true;
        dragTargetRingMat.opacity = Math.min(0.92, holdAmount * 0.58 + dragAmount * 0.84);
        const snapScale =
          dragAmount > 0.05
            ? 1 + (reducedMotion ? 0 : Math.sin(elapsed * 4.2) * 0.05)
            : 0.82 + holdAmount * 0.26;
        dragTargetRing.scale.set(snapScale, snapScale, 1);
      } else {
        dragTargetRing.visible = false;
        dragTargetRingMat.opacity = 0;
      }

      // Halo sprite
      haloMat.opacity = Math.min(
        0.92,
        0.25 +
          nightAmount * 0.22 +
          hoverAmount * 0.28 +
          dragAmount * 0.2 +
          tapPulse * 0.38 +
          openAmount * 0.14,
      );
      const haloScale =
        1.18 +
        breathe * 0.32 +
        hoverAmount * 0.3 +
        dragAmount * 0.22 +
        tapPulse * 0.52 +
        openAmount * 0.14;
      haloSprite.scale.set(haloScale, haloScale, 1);

      // Expanding tap / place shockwave ring
      if (shockwaveProgress < 1) {
        shockwaveProgress = Math.min(1, shockwaveProgress + delta * (reducedMotion ? 2.4 : 1.75));
        shockwaveRing.visible = true;
        const easeOut = 1 - Math.pow(1 - shockwaveProgress, 3);
        const sScale = 1 + easeOut * 1.85;
        shockwaveRing.scale.set(sScale, sScale, 1);
        shockwaveMat.opacity = (1 - shockwaveProgress) * 0.72;
      } else {
        shockwaveRing.visible = false;
        shockwaveMat.opacity = 0;
      }

      const combinedHover = Math.min(1.15, hoverAmount + dragAmount * 0.55 + holdAmount * 0.35);
      relicSlots.forEach((slot, id) => {
        const isCurrent = id === relicId;
        slot.group.visible = isCurrent;
        if (isCurrent) {
          slot.updateVisual(
            elapsed,
            delta,
            combinedHover,
            tapPulse,
            openAmount,
            nightAmount,
            reducedMotion,
          );
        }
      });
    },
    dispose: () => {
      ownGeos.forEach((g) => g.dispose());
      ownMats.forEach((m) => m.dispose());
      rootGroup.removeFromParent();
    },
  };
}
