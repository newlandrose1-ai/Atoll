import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { BokehPass } from 'three/addons/postprocessing/BokehPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { groundHeightAt, islandRadiusAt } from './mathUtils';

export type CameraLodTier = 'terrain' | 'island' | 'macro_edge';
export type CameraScaleBand = 'micro' | 'terrain' | 'island' | 'macro_edge' | 'cosmic';

/**
 * Extension point for future Micro (< 1.75) and Cosmic (> 42) scale bands.
 * Consumers can supply custom scale limits & callbacks without rewriting camera logic.
 */
export interface CameraScaleProfile {
  minDistance: number;
  maxDistance: number;
  softMinMargin: number;
  softMaxMargin: number;
  baseFov: number;
  terrainFov: number;
  microFov: number;
  cosmicFov: number;
  panRadiusLimit: number;
}

export interface CameraLodState {
  distance: number;
  zoomT: number;
  tier: CameraLodTier;
  band: CameraScaleBand;
  microFade: number;
  microCutawayFade: number;
  archipelagoFade: number;
  cosmicFade: number;
  particleDensity: number;
  insectDensity: number;
  creatureMotionScale: number;
  focusDistance: number;
  dofActive: boolean;
  reducedMotion: boolean;
}

export const CAMERA_MIN_DISTANCE_MAIN = 0.42;
export const CAMERA_MICRO_START_DISTANCE = 1.75;
export const CAMERA_MICRO_CUTAWAY_DISTANCE = 1.12;
export const CAMERA_MAX_DISTANCE_MAIN = 126.0;
export const CAMERA_COSMIC_START_DISTANCE = 28.0;
export const CAMERA_COSMIC_FULL_DISTANCE = 54.0;
export const CAMERA_COSMIC_HERO_DISTANCE = 68.0;
export const CAMERA_MIN_DISTANCE_SUB = 1.45;
export const CAMERA_MAX_DISTANCE_SUB = 18.0;
export const CAMERA_BASE_FOV = 42;
export const CAMERA_TERRAIN_FOV = 36.5;

export const DEFAULT_MAIN_SCALE_PROFILE: CameraScaleProfile = {
  minDistance: CAMERA_MIN_DISTANCE_MAIN,
  maxDistance: CAMERA_MAX_DISTANCE_MAIN,
  softMinMargin: 0.14,
  softMaxMargin: 9.0,
  baseFov: CAMERA_BASE_FOV,
  terrainFov: CAMERA_TERRAIN_FOV,
  microFov: 31.5,
  cosmicFov: 46.5,
  panRadiusLimit: 5.25,
};

export const DEFAULT_SUB_SCALE_PROFILE: CameraScaleProfile = {
  minDistance: CAMERA_MIN_DISTANCE_SUB,
  maxDistance: CAMERA_MAX_DISTANCE_SUB,
  softMinMargin: 0.25,
  softMaxMargin: 2.2,
  baseFov: CAMERA_BASE_FOV,
  terrainFov: 37.5,
  microFov: 34.0,
  cosmicFov: 46.0,
  panRadiusLimit: 1.5,
};

export const CAMERA_DEFAULT_MAIN_TARGET = new THREE.Vector3(0, 0.1, 0);

function smoothstep01(edge0: number, edge1: number, x: number): number {
  const t = THREE.MathUtils.clamp((x - edge0) / Math.max(0.0001, edge1 - edge0), 0, 1);
  return t * t * (3 - 2 * t);
}

/**
 * Computes the responsive resting hero camera position for any viewport aspect ratio.
 */
export function computeDefaultMainCameraPos(aspect: number, out = new THREE.Vector3()): THREE.Vector3 {
  const dist = aspect < 0.75 ? 21.8 : aspect < 1.0 ? 19.2 : 17.0;
  return out.set(dist * 0.68, dist * 0.44, dist * 0.72);
}

/**
 * Computes responsive framing position around an orbiting Sub-Island.
 */
export function computeSubIslandCameraPos(
  anchor: THREE.Vector3,
  aspect: number,
  out = new THREE.Vector3(),
): THREE.Vector3 {
  const radLen = Math.max(0.001, Math.hypot(anchor.x, anchor.z));
  const ux = anchor.x / radLen;
  const uz = anchor.z / radLen;
  const framingDist = aspect < 0.75 ? 5.6 : 4.55;
  return out.set(
    anchor.x + ux * framingDist + uz * 1.15,
    anchor.y + framingDist * 0.52,
    anchor.z + uz * framingDist - ux * 1.15,
  );
}

/**
 * Logarithmic normalization across [minDistance..maxDistance] so wheel & pinch zoom
 * feels uniformly meditative and linear across order-of-magnitude scale changes.
 */
export function computePerceptualZoomT(
  distance: number,
  minDistance = CAMERA_MIN_DISTANCE_MAIN,
  maxDistance = CAMERA_MAX_DISTANCE_MAIN,
): number {
  const clamped = THREE.MathUtils.clamp(distance, minDistance, maxDistance);
  const denom = Math.log(Math.max(1.01, maxDistance / Math.max(0.02, minDistance)));
  return THREE.MathUtils.clamp(1 - Math.log(clamped / Math.max(0.02, minDistance)) / denom, 0, 1);
}

export function computeCameraScaleBand(distance: number): CameraScaleBand {
  if (distance < CAMERA_MICRO_START_DISTANCE) return 'micro';
  if (distance < 6.4) return 'terrain';
  if (distance <= 23.0) return 'island';
  if (distance <= 40.0) return 'macro_edge';
  return 'cosmic';
}

export function computeCameraLodTier(distance: number): CameraLodTier {
  if (distance < 6.4) return 'terrain';
  if (distance <= 23.0) return 'island';
  return 'macro_edge';
}

export function computeMicroFade(distance: number): number {
  return 1 - smoothstep01(0.68, 2.15, distance);
}

export function computeMicroCutawayFade(distance: number, isSubIsland: boolean): number {
  if (isSubIsland) return 0;
  return 1 - smoothstep01(0.48, CAMERA_MICRO_CUTAWAY_DISTANCE, distance);
}

export function computeArchipelagoFade(distance: number): number {
  return smoothstep01(19.0, 32.0, distance);
}

export function computeCosmicFade(distance: number): number {
  return smoothstep01(CAMERA_COSMIC_START_DISTANCE, CAMERA_COSMIC_FULL_DISTANCE, distance);
}

export function computeDynamicFov(
  _zoomT: number,
  distance: number,
  profile: CameraScaleProfile = DEFAULT_MAIN_SCALE_PROFILE,
): number {
  if (distance < 1.85 && profile.minDistance < 1.2) {
    const microBlend = 1 - smoothstep01(profile.minDistance, 1.85, distance);
    return THREE.MathUtils.lerp(profile.terrainFov, profile.microFov, microBlend);
  }
  if (distance > 34.0) {
    const cosmicBlend = smoothstep01(34.0, Math.max(96.0, profile.maxDistance), distance);
    return THREE.MathUtils.lerp(profile.baseFov, profile.cosmicFov, cosmicBlend);
  }
  const terrainBlend = 1 - smoothstep01(2.2, 9.6, distance);
  return THREE.MathUtils.lerp(profile.baseFov, profile.terrainFov, terrainBlend);
}

export function computeDynamicNear(distance: number): number {
  if (distance < 1.85) {
    return THREE.MathUtils.clamp(distance * 0.0085, 0.0045, 0.032);
  }
  return THREE.MathUtils.clamp(distance * 0.014, 0.035, 0.45);
}

export function computeDynamicFar(distance: number): number {
  return Math.max(320, distance * 6.5);
}

export function computeParticleDensity(distance: number, tier: CameraLodTier): number {
  if (tier === 'terrain') return 1.0;
  const fade = smoothstep01(12.0, 62.0, distance);
  return THREE.MathUtils.lerp(1.0, 0.18, fade);
}

export function computeInsectDensity(distance: number, tier: CameraLodTier): number {
  if (tier === 'terrain') return 1.0;
  if (tier === 'island') {
    const midFade = smoothstep01(14.0, 23.0, distance);
    return THREE.MathUtils.lerp(1.0, 0.62, midFade);
  }
  const farFade = smoothstep01(23.0, 52.0, distance);
  return THREE.MathUtils.lerp(0.62, 0.0, farFade);
}

export function computeCreatureMotionScale(
  distance: number,
  reducedMotion: boolean,
): number {
  if (reducedMotion) return 0;
  const farFade = smoothstep01(20.0, 54.0, distance);
  return THREE.MathUtils.lerp(1.0, 0.25, farFade);
}

/**
 * Applies soft elastic boundary cushion at the inner/outer zoom margins so hitting
 * zoom limits feels gentle rather than hard-clamped.
 */
export function applySoftZoomResistance(
  distance: number,
  minDistance: number,
  maxDistance: number,
  softMinMargin: number,
  softMaxMargin: number,
  dt: number,
  reducedMotion: boolean,
): number {
  const innerSoftStart = minDistance + softMinMargin;
  const outerSoftStart = maxDistance - softMaxMargin;
  if (distance < innerSoftStart) {
    const restMin = minDistance + softMinMargin * 0.12;
    if (distance < restMin) {
      return reducedMotion
        ? restMin
        : THREE.MathUtils.lerp(distance, restMin, 1 - Math.exp(-7.5 * dt));
    }
  } else if (distance > outerSoftStart) {
    const restMax = maxDistance - softMaxMargin * 0.12;
    if (distance > restMax) {
      return reducedMotion
        ? restMax
        : THREE.MathUtils.lerp(distance, restMax, 1 - Math.exp(-7.5 * dt));
    }
  }
  return distance;
}

export interface DofParams {
  active: boolean;
  focus: number;
  aperture: number;
  maxblur: number;
}

export function computeDofParams(
  distance: number,
  focusTargetDist: number,
  enabled: boolean,
): DofParams {
  if (!enabled) {
    return { active: false, focus: focusTargetDist, aperture: 0, maxblur: 0 };
  }
  const closeupMask = 1 - smoothstep01(4.2, 13.5, distance);
  if (closeupMask <= 0.015) {
    return { active: false, focus: focusTargetDist, aperture: 0, maxblur: 0 };
  }
  const microEase = 1 - smoothstep01(0.55, 1.85, distance);
  const focus = Math.max(0.28, focusTargetDist);
  const aperture = THREE.MathUtils.lerp(0.00004, 0.00024, closeupMask) * (1 - microEase * 0.28);
  const maxblur = THREE.MathUtils.lerp(0.0002, 0.0044, closeupMask) * (1 - microEase * 0.22);
  return {
    active: true,
    focus,
    aperture,
    maxblur,
  };
}

const OPEN_SKY_FLOOR_Y = -65.0;

/**
 * Returns minimum safe camera Y above island terrain hills so close orbits never
 * clip into topsoil, pond beds, or hills, while allowing open-sky underside cliff views.
 */
export function computeTerrainFloorY(
  x: number,
  z: number,
  islandOffsetY: number,
  isSubIsland: boolean,
  distance = 6.0,
): number {
  if (isSubIsland) {
    return -18.0;
  }
  const r = Math.hypot(x, z);
  const rim = islandRadiusAt(Math.atan2(z, x));
  if (r <= rim + 0.95) {
    const rimFalloff = 1 - smoothstep01(rim - 0.15, rim + 0.95, r);
    const clearance = THREE.MathUtils.lerp(0.13, 0.32, smoothstep01(0.55, 2.2, distance));
    const groundY = groundHeightAt(x, z) + islandOffsetY + clearance;
    return THREE.MathUtils.lerp(OPEN_SKY_FLOOR_Y, groundY, rimFalloff);
  }
  return OPEN_SKY_FLOOR_Y;
}

interface BokehUniforms {
  focus: THREE.IUniform<number>;
  aspect: THREE.IUniform<number>;
  aperture: THREE.IUniform<number>;
  maxblur: THREE.IUniform<number>;
}

export interface CameraFoundationOptions {
  renderer: THREE.WebGLRenderer;
  scene: THREE.Scene;
  width: number;
  height: number;
  dpr: number;
  isSoftwareGl: boolean;
  reducedMotion: boolean;
  dofEnabled?: boolean;
  mainProfile?: Partial<CameraScaleProfile>;
}

export interface CameraFoundationController {
  camera: THREE.PerspectiveCamera;
  controls: OrbitControls;
  setReducedMotion: (reduced: boolean) => void;
  setDofEnabled: (enabled: boolean) => void;
  setInteractiveLock: (locked: boolean) => void;
  setScaleProfileExtension: (patch: Partial<CameraScaleProfile> | null) => void;
  focusPoint: (worldPos: THREE.Vector3, preferredDistance?: number) => void;
  zoomToBand: (band: 'island' | 'cosmic', immediate?: boolean) => void;
  snapDistance: (distance: number) => void;
  resetFraming: (options?: {
    subIslandAnchor?: THREE.Vector3 | null;
    immediate?: boolean;
  }) => void;
  setSubIslandFocus: (anchor: THREE.Vector3 | null, immediate?: boolean) => void;
  applyZoomImpulse: (factor: number) => void;
  update: (
    dt: number,
    options?: {
      islandBaseY?: number;
      preferredFocusDist?: number | null;
      isDraggingRelic?: boolean;
      subIslandAnchor?: THREE.Vector3 | null;
    },
  ) => CameraLodState;
  render: () => void;
  resize: (width: number, height: number, dpr: number) => void;
  getLodState: () => CameraLodState;
  dispose: () => void;
}

export function createCameraFoundation(
  opts: CameraFoundationOptions,
): CameraFoundationController {
  const { renderer, scene, isSoftwareGl } = opts;
  let reducedMotion = opts.reducedMotion;
  let dofEnabled = opts.dofEnabled ?? true;
  let interactiveLock = false;
  let profileExtension: Partial<CameraScaleProfile> | null = opts.mainProfile ?? null;

  const initialAspect = Math.max(1, opts.width) / Math.max(1, opts.height);
  const camera = new THREE.PerspectiveCamera(CAMERA_BASE_FOV, initialAspect, 0.14, 320);
  computeDefaultMainCameraPos(initialAspect, camera.position);

  const controls = new OrbitControls(camera, renderer.domElement);
  controls.enableDamping = !reducedMotion && !isSoftwareGl;
  controls.dampingFactor = 0.065;
  controls.enablePan = false;
  controls.screenSpacePanning = false;
  controls.panSpeed = 0.62;
  controls.rotateSpeed = 0.72;
  controls.zoomSpeed = 0.92;
  controls.minDistance = DEFAULT_MAIN_SCALE_PROFILE.minDistance;
  controls.maxDistance = DEFAULT_MAIN_SCALE_PROFILE.maxDistance;
  controls.minPolarAngle = Math.PI * 0.08;
  controls.maxPolarAngle = Math.PI * 0.62;
  controls.touches = {
    ONE: THREE.TOUCH.ROTATE,
    TWO: THREE.TOUCH.DOLLY_ROTATE,
  };
  controls.target.copy(CAMERA_DEFAULT_MAIN_TARGET);
  controls.update();

  // GPU post-processing DOF chain (strictly skipped on software GL / SwiftShader)
  let composer: EffectComposer | null = null;
  let bokehPass: BokehPass | null = null;
  let outputPass: OutputPass | null = null;
  let renderPass: RenderPass | null = null;

  if (!isSoftwareGl) {
    composer = new EffectComposer(renderer);
    composer.setPixelRatio(opts.dpr);
    composer.setSize(Math.max(1, opts.width), Math.max(1, opts.height));
    renderPass = new RenderPass(scene, camera);
    bokehPass = new BokehPass(scene, camera, {
      focus: camera.position.distanceTo(CAMERA_DEFAULT_MAIN_TARGET),
      aspect: camera.aspect,
      aperture: 0,
      maxblur: 0,
    });
    bokehPass.enabled = false;
    outputPass = new OutputPass();
    composer.addPass(renderPass);
    composer.addPass(bokehPass);
    composer.addPass(outputPass);
  }

  let hasSubIslandAnchor = false;
  const activeSubAnchor = new THREE.Vector3();
  let resetTransitionActive = false;
  const transitionPosGoal = new THREE.Vector3().copy(camera.position);
  const transitionTargetGoal = new THREE.Vector3().copy(CAMERA_DEFAULT_MAIN_TARGET);

  let dampedFocusDist = camera.position.distanceTo(CAMERA_DEFAULT_MAIN_TARGET);
  let dampedAperture = 0;
  let dampedMaxblur = 0;

  // Scratch vectors reused across frames (zero per-frame heap allocations)
  const _dir = new THREE.Vector3();
  const _targetGoal = new THREE.Vector3();
  const _activeProfile: CameraScaleProfile = { ...DEFAULT_MAIN_SCALE_PROFILE };

  const syncActiveProfile = () => {
    const src = hasSubIslandAnchor ? DEFAULT_SUB_SCALE_PROFILE : DEFAULT_MAIN_SCALE_PROFILE;
    _activeProfile.minDistance = src.minDistance;
    _activeProfile.maxDistance = src.maxDistance;
    _activeProfile.softMinMargin = src.softMinMargin;
    _activeProfile.softMaxMargin = src.softMaxMargin;
    _activeProfile.baseFov = src.baseFov;
    _activeProfile.terrainFov = src.terrainFov;
    _activeProfile.microFov = src.microFov;
    _activeProfile.cosmicFov = src.cosmicFov;
    _activeProfile.panRadiusLimit = src.panRadiusLimit;
    if (!hasSubIslandAnchor && profileExtension) {
      if (profileExtension.minDistance !== undefined) _activeProfile.minDistance = profileExtension.minDistance;
      if (profileExtension.maxDistance !== undefined) _activeProfile.maxDistance = profileExtension.maxDistance;
      if (profileExtension.softMinMargin !== undefined) _activeProfile.softMinMargin = profileExtension.softMinMargin;
      if (profileExtension.softMaxMargin !== undefined) _activeProfile.softMaxMargin = profileExtension.softMaxMargin;
      if (profileExtension.baseFov !== undefined) _activeProfile.baseFov = profileExtension.baseFov;
      if (profileExtension.terrainFov !== undefined) _activeProfile.terrainFov = profileExtension.terrainFov;
      if (profileExtension.microFov !== undefined) _activeProfile.microFov = profileExtension.microFov;
      if (profileExtension.cosmicFov !== undefined) _activeProfile.cosmicFov = profileExtension.cosmicFov;
      if (profileExtension.panRadiusLimit !== undefined) _activeProfile.panRadiusLimit = profileExtension.panRadiusLimit;
    }
    controls.minDistance = _activeProfile.minDistance;
    controls.maxDistance = _activeProfile.maxDistance;
  };
  syncActiveProfile();

  const lodState: CameraLodState = {
    distance: dampedFocusDist,
    zoomT: computePerceptualZoomT(dampedFocusDist),
    tier: computeCameraLodTier(dampedFocusDist),
    band: computeCameraScaleBand(dampedFocusDist),
    microFade: computeMicroFade(dampedFocusDist),
    microCutawayFade: computeMicroCutawayFade(dampedFocusDist, false),
    archipelagoFade: computeArchipelagoFade(dampedFocusDist),
    cosmicFade: computeCosmicFade(dampedFocusDist),
    particleDensity: 1.0,
    insectDensity: 1.0,
    creatureMotionScale: reducedMotion ? 0 : 1.0,
    focusDistance: dampedFocusDist,
    dofActive: false,
    reducedMotion,
  };

  const cancelTransition = () => {
    resetTransitionActive = false;
  };
  controls.addEventListener('start', cancelTransition);

  const applyMotionSettings = () => {
    controls.enableDamping = !reducedMotion && !isSoftwareGl;
    controls.dampingFactor = reducedMotion ? 1.0 : 0.065;
    lodState.reducedMotion = reducedMotion;
    if (reducedMotion && resetTransitionActive) {
      controls.target.copy(transitionTargetGoal);
      camera.position.copy(transitionPosGoal);
      resetTransitionActive = false;
      controls.update();
    }
  };

  const resetFraming: CameraFoundationController['resetFraming'] = (options) => {
    if (options?.subIslandAnchor !== undefined) {
      if (options.subIslandAnchor) {
        hasSubIslandAnchor = true;
        activeSubAnchor.copy(options.subIslandAnchor);
      } else {
        hasSubIslandAnchor = false;
      }
      syncActiveProfile();
    }

    if (hasSubIslandAnchor) {
      transitionTargetGoal.set(activeSubAnchor.x, activeSubAnchor.y + 0.34, activeSubAnchor.z);
      computeSubIslandCameraPos(activeSubAnchor, camera.aspect, transitionPosGoal);
    } else {
      transitionTargetGoal.copy(CAMERA_DEFAULT_MAIN_TARGET);
      computeDefaultMainCameraPos(camera.aspect, transitionPosGoal);
    }

    if (options?.immediate || reducedMotion) {
      resetTransitionActive = false;
      controls.target.copy(transitionTargetGoal);
      camera.position.copy(transitionPosGoal);
      controls.update();
    } else {
      resetTransitionActive = true;
    }
  };

  const setSubIslandFocus: CameraFoundationController['setSubIslandFocus'] = (
    anchor,
    immediate = false,
  ) => {
    const prevKey = hasSubIslandAnchor
      ? `${activeSubAnchor.x.toFixed(2)},${activeSubAnchor.z.toFixed(2)}`
      : null;
    const nextKey = anchor ? `${anchor.x.toFixed(2)},${anchor.z.toFixed(2)}` : null;
    if (prevKey === nextKey && !immediate) return;
    resetFraming({ subIslandAnchor: anchor, immediate });
  };

  const focusPoint = (worldPos: THREE.Vector3, preferredDistance = 6.2) => {
    transitionTargetGoal.copy(worldPos);
    _dir.copy(camera.position).sub(controls.target);
    if (_dir.lengthSq() < 0.01) {
      _dir.set(0.35, 0.72, 0.75);
    }
    _dir.normalize();
    const targetDist = THREE.MathUtils.clamp(
      preferredDistance,
      _activeProfile.minDistance,
      _activeProfile.maxDistance,
    );
    transitionPosGoal.copy(transitionTargetGoal).addScaledVector(_dir, targetDist);
    transitionPosGoal.y = Math.max(
      transitionPosGoal.y,
      computeTerrainFloorY(transitionPosGoal.x, transitionPosGoal.z, 0, hasSubIslandAnchor) + 0.35,
    );
    if (reducedMotion) {
      resetTransitionActive = false;
      controls.target.copy(transitionTargetGoal);
      camera.position.copy(transitionPosGoal);
      controls.update();
    } else {
      resetTransitionActive = true;
    }
  };

  const zoomToBand: CameraFoundationController['zoomToBand'] = (band, immediate = false) => {
    hasSubIslandAnchor = false;
    syncActiveProfile();
    if (band === 'island') {
      resetFraming({ subIslandAnchor: null, immediate });
      return;
    }
    // Gentle elevated ecliptic vantage for soft pastel solar-system framing
    const cosmicDist = camera.aspect < 0.75 ? 82.0 : CAMERA_COSMIC_HERO_DISTANCE;
    transitionTargetGoal.copy(CAMERA_DEFAULT_MAIN_TARGET);
    transitionPosGoal.set(cosmicDist * 0.52, cosmicDist * 0.62, cosmicDist * 0.58);
    if (immediate || reducedMotion) {
      resetTransitionActive = false;
      controls.target.copy(transitionTargetGoal);
      camera.position.copy(transitionPosGoal);
      controls.update();
    } else {
      resetTransitionActive = true;
    }
  };

  const snapDistance: CameraFoundationController['snapDistance'] = (distance) => {
    resetTransitionActive = false;
    hasSubIslandAnchor = false;
    syncActiveProfile();
    controls.target.copy(CAMERA_DEFAULT_MAIN_TARGET);
    _dir.copy(camera.position).sub(controls.target);
    if (_dir.lengthSq() < 0.01) {
      _dir.set(0.68, 0.44, 0.72);
    }
    _dir.normalize();
    const clamped = THREE.MathUtils.clamp(
      distance,
      _activeProfile.minDistance,
      _activeProfile.maxDistance,
    );
    camera.position.copy(controls.target).addScaledVector(_dir, clamped);
    controls.update();
  };

  const applyZoomImpulse = (factor: number) => {
    cancelTransition();
    _dir.copy(camera.position).sub(controls.target);
    const currentDist = Math.max(0.05, _dir.length());
    const nextDist = THREE.MathUtils.clamp(
      currentDist * factor,
      _activeProfile.minDistance,
      _activeProfile.maxDistance,
    );
    _dir.multiplyScalar(nextDist / currentDist);
    camera.position.copy(controls.target).add(_dir);
    controls.update();
  };

  const update: CameraFoundationController['update'] = (dt, options) => {
    const safeDt = Math.min(0.08, Math.max(0.001, dt));
    const islandBaseY = options?.islandBaseY ?? 0;
    const isDraggingRelic = Boolean(options?.isDraggingRelic);

    if (options?.subIslandAnchor !== undefined) {
      if (options.subIslandAnchor) {
        hasSubIslandAnchor = true;
        activeSubAnchor.copy(options.subIslandAnchor);
      } else {
        hasSubIslandAnchor = false;
      }
      syncActiveProfile();
    }

    // Track moving sub-island bob cleanly if focused
    if (hasSubIslandAnchor) {
      _targetGoal.set(activeSubAnchor.x, activeSubAnchor.y + 0.34, activeSubAnchor.z);
      if (resetTransitionActive) {
        transitionTargetGoal.copy(_targetGoal);
        computeSubIslandCameraPos(activeSubAnchor, camera.aspect, transitionPosGoal);
      } else {
        const subAlpha = reducedMotion ? 1 : 1 - Math.exp(-5.4 * safeDt);
        controls.target.lerp(_targetGoal, subAlpha);
      }
    }

    if (resetTransitionActive) {
      const alpha = 1 - Math.exp(-5.6 * safeDt);
      controls.target.lerp(transitionTargetGoal, alpha);
      camera.position.lerp(transitionPosGoal, alpha);
      if (
        controls.target.distanceToSquared(transitionTargetGoal) < 0.0005 &&
        camera.position.distanceToSquared(transitionPosGoal) < 0.0036
      ) {
        controls.target.copy(transitionTargetGoal);
        camera.position.copy(transitionPosGoal);
        resetTransitionActive = false;
      }
    }

    const shouldEnableControls = !interactiveLock && !isDraggingRelic;
    if (controls.enabled !== shouldEnableControls) {
      controls.enabled = shouldEnableControls;
    }

    const preDist = camera.position.distanceTo(controls.target);
    const preCutawayBlend = computeMicroCutawayFade(preDist, hasSubIslandAnchor);
    const microControlBlend = 1 - smoothstep01(0.55, 2.4, preDist);

    // Gentle terrain-level pan on main island when zoomed close; smoothly recenter when zooming out
    controls.enablePan = !hasSubIslandAnchor && preDist < 14.5;
    controls.panSpeed = THREE.MathUtils.lerp(0.62, 0.22, microControlBlend);
    controls.rotateSpeed = THREE.MathUtils.lerp(0.72, 0.45, microControlBlend);
    if (!hasSubIslandAnchor && !resetTransitionActive) {
      if (preDist > 16.2) {
        const recenterAlpha = reducedMotion ? 1 : 1 - Math.exp(-3.2 * safeDt);
        controls.target.lerp(CAMERA_DEFAULT_MAIN_TARGET, recenterAlpha);
      } else {
        const tLen = Math.hypot(controls.target.x, controls.target.z);
        if (tLen > _activeProfile.panRadiusLimit) {
          const clampScale = _activeProfile.panRadiusLimit / tLen;
          controls.target.x *= clampScale;
          controls.target.z *= clampScale;
        }
        const groundOffsetY = THREE.MathUtils.lerp(0.12, 0.02, preCutawayBlend);
        const targetGroundY =
          groundHeightAt(controls.target.x, controls.target.z) + islandBaseY + groundOffsetY;
        controls.target.y = reducedMotion
          ? targetGroundY
          : THREE.MathUtils.lerp(controls.target.y, targetGroundY, 1 - Math.exp(-5.2 * safeDt));
      }
    }

    // Meditative soft cushion near zoom boundaries + terrain-clearance polar cap
    const rawZoomT = computePerceptualZoomT(
      preDist,
      _activeProfile.minDistance,
      _activeProfile.maxDistance,
    );
    const basePolar = THREE.MathUtils.lerp(
      Math.PI * 0.62,
      Math.PI * 0.505,
      smoothstep01(0.64, 0.92, rawZoomT),
    );
    controls.maxPolarAngle = THREE.MathUtils.lerp(basePolar, Math.PI * 0.47, microControlBlend);
    controls.zoomSpeed = THREE.MathUtils.lerp(
      1.08,
      0.46,
      smoothstep01(0.45, 1.0, rawZoomT),
    );

    controls.update();

    if (!resetTransitionActive) {
      _dir.copy(camera.position).sub(controls.target);
      const postDist = _dir.length();
      const cushionedDist = applySoftZoomResistance(
        postDist,
        _activeProfile.minDistance,
        _activeProfile.maxDistance,
        _activeProfile.softMinMargin,
        _activeProfile.softMaxMargin,
        safeDt,
        reducedMotion,
      );
      if (Math.abs(cushionedDist - postDist) > 0.0005 && postDist > 0.01) {
        _dir.multiplyScalar(cushionedDist / postDist);
        camera.position.copy(controls.target).add(_dir);
      }
    }

    // Enforce terrain clearance floor so close camera orbits never clip underground or below sea
    const preFloorDist = camera.position.distanceTo(controls.target);
    const floorY = computeTerrainFloorY(
      camera.position.x,
      camera.position.z,
      islandBaseY,
      hasSubIslandAnchor,
      preFloorDist,
    );
    if (camera.position.y < floorY) {
      camera.position.y = floorY;
    }

    const distance = camera.position.distanceTo(controls.target);
    const zoomT = computePerceptualZoomT(
      distance,
      _activeProfile.minDistance,
      _activeProfile.maxDistance,
    );
    const tier = computeCameraLodTier(distance);
    const band = computeCameraScaleBand(distance);
    const microFade = computeMicroFade(distance);
    const microCutawayFade = computeMicroCutawayFade(distance, hasSubIslandAnchor);
    const archipelagoFade = computeArchipelagoFade(distance);
    const cosmicFade = computeCosmicFade(distance);
    const particleDensity = computeParticleDensity(distance, tier);
    const insectDensity = computeInsectDensity(distance, tier);
    const creatureMotionScale = computeCreatureMotionScale(distance, reducedMotion);

    // Dynamic FOV + near/far frustum calibration
    const desiredFov = computeDynamicFov(zoomT, distance, _activeProfile);
    const desiredNear = computeDynamicNear(distance);
    const desiredFar = computeDynamicFar(distance);
    let projectionDirty = false;
    if (Math.abs(camera.fov - desiredFov) > 0.02) {
      camera.fov = reducedMotion
        ? desiredFov
        : THREE.MathUtils.lerp(camera.fov, desiredFov, 1 - Math.exp(-8.0 * safeDt));
      projectionDirty = true;
    }
    if (Math.abs(camera.near - desiredNear) > 0.001) {
      camera.near = desiredNear;
      projectionDirty = true;
    }
    if (Math.abs(camera.far - desiredFar) > 1.0) {
      camera.far = desiredFar;
      projectionDirty = true;
    }
    if (projectionDirty) {
      camera.updateProjectionMatrix();
    }

    // Smooth DOF focus distance tracking + subtle close-up aperture ramp
    const targetFocus =
      options?.preferredFocusDist !== null && options?.preferredFocusDist !== undefined
        ? Math.max(0.28, options.preferredFocusDist)
        : distance;
    const dofTarget = computeDofParams(distance, targetFocus, dofEnabled && !isSoftwareGl);

    if (reducedMotion) {
      dampedFocusDist = dofTarget.focus;
      dampedAperture = dofTarget.aperture;
      dampedMaxblur = dofTarget.maxblur;
    } else {
      const dofAlpha = 1 - Math.exp(-7.5 * safeDt);
      dampedFocusDist = THREE.MathUtils.lerp(dampedFocusDist, dofTarget.focus, dofAlpha);
      dampedAperture = THREE.MathUtils.lerp(dampedAperture, dofTarget.aperture, dofAlpha);
      dampedMaxblur = THREE.MathUtils.lerp(dampedMaxblur, dofTarget.maxblur, dofAlpha);
    }

    if (bokehPass) {
      const active = dofEnabled && dampedMaxblur > 0.00022;
      bokehPass.enabled = active;
      if (active) {
        const u = bokehPass.uniforms as unknown as BokehUniforms;
        u.focus.value = dampedFocusDist;
        u.aperture.value = dampedAperture;
        u.maxblur.value = dampedMaxblur;
        u.aspect.value = camera.aspect;
      }
    }

    lodState.distance = distance;
    lodState.zoomT = zoomT;
    lodState.tier = tier;
    lodState.band = band;
    lodState.microFade = microFade;
    lodState.microCutawayFade = microCutawayFade;
    lodState.archipelagoFade = archipelagoFade;
    lodState.cosmicFade = cosmicFade;
    lodState.particleDensity = particleDensity;
    lodState.insectDensity = insectDensity;
    lodState.creatureMotionScale = creatureMotionScale;
    lodState.focusDistance = dampedFocusDist;
    lodState.dofActive = Boolean(bokehPass && bokehPass.enabled);
    lodState.reducedMotion = reducedMotion;
    return lodState;
  };

  const render = () => {
    if (composer && !isSoftwareGl) {
      composer.render();
    } else {
      renderer.render(scene, camera);
    }
  };

  const resize = (width: number, height: number, dpr: number) => {
    const safeW = Math.max(1, width);
    const safeH = Math.max(1, height);
    camera.aspect = safeW / safeH;
    camera.updateProjectionMatrix();
    if (composer) {
      composer.setPixelRatio(dpr);
      composer.setSize(safeW, safeH);
    }
    if (bokehPass) {
      const u = bokehPass.uniforms as unknown as BokehUniforms;
      u.aspect.value = camera.aspect;
    }
  };

  const dispose = () => {
    controls.removeEventListener('start', cancelTransition);
    controls.dispose();
    if (bokehPass) bokehPass.dispose();
    if (outputPass) outputPass.dispose();
    if (renderPass) renderPass.dispose();
    if (composer) composer.dispose();
  };

  return {
    camera,
    controls,
    setReducedMotion: (reduced: boolean) => {
      if (reducedMotion !== reduced) {
        reducedMotion = reduced;
        applyMotionSettings();
      }
    },
    setDofEnabled: (enabled: boolean) => {
      dofEnabled = enabled;
      if (!enabled && bokehPass) {
        bokehPass.enabled = false;
      }
    },
    setInteractiveLock: (locked: boolean) => {
      interactiveLock = locked;
    },
    setScaleProfileExtension: (patch: Partial<CameraScaleProfile> | null) => {
      profileExtension = patch;
      syncActiveProfile();
    },
    focusPoint,
    zoomToBand,
    snapDistance,
    resetFraming,
    setSubIslandFocus,
    applyZoomImpulse,
    update,
    render,
    resize,
    getLodState: () => lodState,
    dispose,
  };
}
