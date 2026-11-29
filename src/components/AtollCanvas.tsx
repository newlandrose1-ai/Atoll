import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import {
  pauseRelicHumAudio,
  pauseWeatherAmbientAudio,
  playRelicMoveSound,
  updateRelicHumAudio,
  updateWeatherAmbientAudio,
} from '../audio/soundscape';
import {
  RelicPlacementContext,
  resolveRelicPosition,
} from '../game/relicPlacement';
import { evaluateWeatherCycle } from '../game/weatherCycle';
import { createIslandBase } from '../three/islandBase';
import {
  buildWorldLayers,
  LayersController,
  TerrariumFeedbackCue,
} from '../three/layers/buildLayers';
import { createMaterialLibrary } from '../three/materials';
import { createSkySystem, getHoursFloat, getNightAmount, getTimeInfo } from '../three/sky';
import {
  createStartingRelicSystem,
  StartingRelicController,
} from '../three/startingRelic';
import { createSubIslandsSystem, SubIslandsController } from '../three/subIslands';
import {
  BiomeId,
  ConditionSnapshot,
  LayerSlot,
  RelicPosition,
  StartingRelicId,
  SubIslandId,
  TimeInfo,
  VillageBuildId,
  WeatherCycleSample,
  WeatherState,
} from '../types/world';

export type CanvasFeedbackSignal = TerrariumFeedbackCue & { seq: number };

interface AtollCanvasProps {
  layer: number;
  selectedOptions: Partial<Record<LayerSlot, string>>;
  startingRelic: StartingRelicId;
  relicPosition: RelicPosition;
  relicMenuOpen: boolean;
  villageBuilds: readonly VillageBuildId[];
  starryNightFx: boolean;
  grownSubIslands?: readonly SubIslandId[];
  focusSubIslandId?: SubIslandId | null;
  biomeId: BiomeId | null;
  weather: WeatherState;
  overrideWeather?: WeatherState | null;
  conditions: ConditionSnapshot;
  islandSeed: number;
  weatherBoostUntilMs: number | null;
  recoveryUntilMs: number | null;
  weatherClockOffsetMs?: number;
  vitalityFactor?: number;
  overrideHours: number | null;
  reducedMotion: boolean;
  resetCameraSignal: number;
  feedbackSignal?: CanvasFeedbackSignal | null;
  onTimeUpdate: (info: TimeInfo) => void;
  onTapRelic?: () => void;
  onMoveRelic?: (pos: RelicPosition) => void;
  onRelicDragStateChange?: (dragging: boolean) => void;
  onTapObservatory?: () => void;
  onInteractSubIsland?: (id: SubIslandId) => void;
}

function detectSoftwareWebGL(): boolean {
  try {
    const probeCanvas = document.createElement('canvas');
    const gl = probeCanvas.getContext('webgl2');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param) || '');
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return true;
  }
}

function computeInitialCameraPos(aspect: number): THREE.Vector3 {
  const dist = aspect < 0.75 ? 21.8 : aspect < 1.0 ? 19.2 : 17.0;
  return new THREE.Vector3(dist * 0.68, dist * 0.44, dist * 0.72);
}

export function AtollCanvas({
  layer,
  selectedOptions,
  startingRelic,
  relicPosition,
  relicMenuOpen,
  villageBuilds,
  starryNightFx,
  grownSubIslands = [],
  focusSubIslandId = null,
  biomeId,
  weather,
  overrideWeather = null,
  conditions,
  islandSeed,
  weatherBoostUntilMs,
  recoveryUntilMs,
  weatherClockOffsetMs = 0,
  vitalityFactor = 1.0,
  overrideHours,
  reducedMotion,
  resetCameraSignal,
  feedbackSignal,
  onTimeUpdate,
  onTapRelic,
  onMoveRelic,
  onRelicDragStateChange,
  onTapObservatory,
  onInteractSubIsland,
}: AtollCanvasProps) {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const sunOverlayRef = useRef<HTMLDivElement | null>(null);
  const mistOverlayRef = useRef<HTMLDivElement | null>(null);
  const rainOverlayRef = useRef<HTMLDivElement | null>(null);
  const rainStreaksRef = useRef<HTMLDivElement | null>(null);
  const [contextError, setContextError] = useState(false);

  const layerRef = useRef(layer);
  layerRef.current = layer;

  const selectedOptionsRef = useRef(selectedOptions);
  selectedOptionsRef.current = selectedOptions;

  const startingRelicRef = useRef(startingRelic);
  startingRelicRef.current = startingRelic;

  const relicPositionRef = useRef(relicPosition);
  relicPositionRef.current = relicPosition;

  const relicMenuOpenRef = useRef(relicMenuOpen);
  relicMenuOpenRef.current = relicMenuOpen;

  const villageBuildsRef = useRef(villageBuilds);
  villageBuildsRef.current = villageBuilds;

  const starryNightFxRef = useRef(starryNightFx);
  starryNightFxRef.current = starryNightFx;

  const grownSubIslandsRef = useRef(grownSubIslands);
  grownSubIslandsRef.current = grownSubIslands;

  const focusSubIslandIdRef = useRef(focusSubIslandId);
  focusSubIslandIdRef.current = focusSubIslandId;

  const biomeIdRef = useRef(biomeId);
  biomeIdRef.current = biomeId;

  const weatherRef = useRef(weather);
  weatherRef.current = weather;

  const overrideWeatherRef = useRef(overrideWeather);
  overrideWeatherRef.current = overrideWeather;

  const conditionsRef = useRef(conditions);
  conditionsRef.current = conditions;

  const islandSeedRef = useRef(islandSeed);
  islandSeedRef.current = islandSeed;

  const weatherBoostRef = useRef(weatherBoostUntilMs);
  weatherBoostRef.current = weatherBoostUntilMs;

  const recoveryUntilRef = useRef(recoveryUntilMs);
  recoveryUntilRef.current = recoveryUntilMs;

  const weatherOffsetRef = useRef(weatherClockOffsetMs);
  weatherOffsetRef.current = weatherClockOffsetMs;

  const vitalityRef = useRef(vitalityFactor);
  vitalityRef.current = vitalityFactor;

  const overrideHoursRef = useRef(overrideHours);
  overrideHoursRef.current = overrideHours;

  const reducedMotionRef = useRef(reducedMotion);
  reducedMotionRef.current = reducedMotion;

  const onTimeUpdateRef = useRef(onTimeUpdate);
  onTimeUpdateRef.current = onTimeUpdate;

  const onTapRelicRef = useRef(onTapRelic);
  onTapRelicRef.current = onTapRelic;

  const onMoveRelicRef = useRef(onMoveRelic);
  onMoveRelicRef.current = onMoveRelic;

  const onRelicDragStateChangeRef = useRef(onRelicDragStateChange);
  onRelicDragStateChangeRef.current = onRelicDragStateChange;

  const onTapObservatoryRef = useRef(onTapObservatory);
  onTapObservatoryRef.current = onTapObservatory;

  const onInteractSubIslandRef = useRef(onInteractSubIsland);
  onInteractSubIslandRef.current = onInteractSubIsland;

  const controlsRef = useRef<OrbitControls | null>(null);
  const cameraRef = useRef<THREE.PerspectiveCamera | null>(null);
  const layersCtrlRef = useRef<LayersController | null>(null);
  const subIslandsCtrlRef = useRef<SubIslandsController | null>(null);
  const relicCtrlRef = useRef<StartingRelicController | null>(null);
  const resetAnimRef = useRef(false);
  const prevFocusRef = useRef<SubIslandId | null>(focusSubIslandId);
  const prevRelicSeedRef = useRef<number>(islandSeed);

  useEffect(() => {
    if (resetCameraSignal > 0) {
      resetAnimRef.current = true;
    }
  }, [resetCameraSignal]);

  useEffect(() => {
    if (relicCtrlRef.current) {
      relicCtrlRef.current.triggerTap();
    }
  }, [islandSeed, startingRelic]);

  useEffect(() => {
    if (!relicCtrlRef.current) return;
    const seedChanged = prevRelicSeedRef.current !== islandSeed;
    prevRelicSeedRef.current = islandSeed;
    relicCtrlRef.current.setTargetPosition(relicPosition.x, relicPosition.z, seedChanged);
  }, [islandSeed, relicPosition.x, relicPosition.z]);

  useEffect(() => {
    if (prevFocusRef.current !== focusSubIslandId) {
      prevFocusRef.current = focusSubIslandId;
      resetAnimRef.current = true;
      if (focusSubIslandId && subIslandsCtrlRef.current) {
        subIslandsCtrlRef.current.triggerInteract(focusSubIslandId);
      }
    }
  }, [focusSubIslandId]);

  useEffect(() => {
    if (feedbackSignal && feedbackSignal.seq > 0 && layersCtrlRef.current) {
      layersCtrlRef.current.triggerFeedback(feedbackSignal);
    }
  }, [feedbackSignal]);

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const isSoftwareGl = detectSoftwareWebGL();
    let renderer: THREE.WebGLRenderer;

    try {
      renderer = new THREE.WebGLRenderer({
        antialias: !isSoftwareGl,
        powerPreference: 'high-performance',
      });
    } catch {
      setContextError(true);
      return;
    }

    const width = container.clientWidth || window.innerWidth;
    const height = container.clientHeight || window.innerHeight;
    const aspect = width / Math.max(1, height);

    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.06;
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(width, height);
    renderer.shadowMap.enabled = !isSoftwareGl;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.domElement.style.display = 'block';
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';
    renderer.domElement.style.touchAction = 'none';

    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();

    const pmremGenerator = new THREE.PMREMGenerator(renderer);
    const roomEnv = new RoomEnvironment();
    const envTarget = pmremGenerator.fromScene(roomEnv, 0.04);
    scene.environment = envTarget.texture;
    scene.environmentIntensity = 0.42;
    roomEnv.dispose();
    pmremGenerator.dispose();

    const camera = new THREE.PerspectiveCamera(42, aspect, 0.14, 200);
    camera.position.copy(computeInitialCameraPos(aspect));
    cameraRef.current = camera;

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.target.set(0, 0.1, 0);
    controls.enablePan = false;
    controls.enableDamping = !isSoftwareGl;
    controls.dampingFactor = 0.055;
    controls.rotateSpeed = 0.72;
    controls.zoomSpeed = 0.92;
    controls.minDistance = 4.0;
    controls.maxDistance = 42.0;
    controls.minPolarAngle = Math.PI * 0.12;
    controls.maxPolarAngle = Math.PI * 0.64;
    controls.touches = {
      ONE: THREE.TOUCH.ROTATE,
      TWO: THREE.TOUCH.DOLLY_ROTATE,
    };
    controls.update();
    controlsRef.current = controls;

    const cancelReset = () => {
      resetAnimRef.current = false;
    };
    controls.addEventListener('start', cancelReset);

    const mats = createMaterialLibrary(isSoftwareGl);
    const sky = createSkySystem(scene, isSoftwareGl);
    const island = createIslandBase(scene, mats);
    const layers = buildWorldLayers(
      island.islandGroup,
      mats,
      layerRef.current,
      island.triggerImpulse,
    );
    layersCtrlRef.current = layers;
    const startingRelicCtrl = createStartingRelicSystem(
      island.islandGroup,
      mats,
      isSoftwareGl,
    );
    startingRelicCtrl.setTargetPosition(
      relicPositionRef.current.x,
      relicPositionRef.current.z,
      true,
    );
    relicCtrlRef.current = startingRelicCtrl;
    const subIslands = createSubIslandsSystem(scene, mats);
    subIslandsCtrlRef.current = subIslands;

    if (!isSoftwareGl) {
      renderer.compile(scene, camera);
    }

    const handleContextLost = (e: Event) => {
      e.preventDefault();
      setContextError(true);
    };
    const handleContextRestored = () => {
      setContextError(false);
    };
    renderer.domElement.addEventListener('webglcontextlost', handleContextLost);
    renderer.domElement.addEventListener('webglcontextrestored', handleContextRestored);

    // Raycast tap + 300ms tap-and-hold drag on Starting Relic, Observatory & Sub-Islands
    const HOLD_DELAY_MS = 300;
    const HOLD_MOVE_TOLERANCE_PX = 10;
    const TAP_MOVE_TOLERANCE_PX = 8;

    const raycaster = new THREE.Raycaster();
    const pointerNdc = new THREE.Vector2();
    const dragHorizonPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), -0.42);
    const dragHitPoint = new THREE.Vector3();
    const dragLocalPoint = new THREE.Vector3();
    const dragPosVec = new THREE.Vector3();

    let downPointerId: number | null = null;
    let downX = 0;
    let downY = 0;
    let lastClientX = 0;
    let lastClientY = 0;
    let cursorIsPointer = false;
    let relicHovered = false;
    let lastHoverCheckMs = 0;
    let draggingRelicPointerId: number | null = null;
    let lastLiveSnapPos: RelicPosition | null = null;
    let holdCandidate: { pointerId: number; startMs: number; timerId: number } | null = null;

    const getPlacementCtx = (): RelicPlacementContext => ({
      layer: layerRef.current,
      biomeId: biomeIdRef.current,
      villageBuilds: villageBuildsRef.current,
      monumentOptionId: selectedOptionsRef.current[10],
    });

    const updatePointerNdc = (clientX: number, clientY: number) => {
      const rect = renderer.domElement.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return false;
      pointerNdc.set(
        ((clientX - rect.left) / rect.width) * 2 - 1,
        -((clientY - rect.top) / rect.height) * 2 + 1,
      );
      return true;
    };

    const projectPointerToIsland = (clientX: number, clientY: number): RelicPosition | null => {
      if (!updatePointerNdc(clientX, clientY)) return null;
      raycaster.setFromCamera(pointerNdc, camera);
      const surfaceHits = raycaster.intersectObject(island.getSurfaceMesh(), false);
      if (surfaceHits.length > 0) {
        dragLocalPoint.copy(surfaceHits[0].point);
        island.islandGroup.worldToLocal(dragLocalPoint);
        return { x: dragLocalPoint.x, z: dragLocalPoint.z };
      }
      dragHorizonPlane.constant = -(0.42 + island.islandGroup.position.y);
      if (raycaster.ray.intersectPlane(dragHorizonPlane, dragHitPoint)) {
        dragLocalPoint.copy(dragHitPoint);
        island.islandGroup.worldToLocal(dragLocalPoint);
        return { x: dragLocalPoint.x, z: dragLocalPoint.z };
      }
      return null;
    };

    const clearHoldCandidate = () => {
      if (holdCandidate !== null) {
        window.clearTimeout(holdCandidate.timerId);
        holdCandidate = null;
        startingRelicCtrl.setHoldProgress(0);
      }
    };

    const engageRelicDrag = (pointerId: number, clientX: number, clientY: number) => {
      clearHoldCandidate();
      draggingRelicPointerId = pointerId;
      controls.enabled = false;
      try {
        renderer.domElement.setPointerCapture(pointerId);
      } catch {
        // Ignore synthetic pointer events that cannot capture
      }
      startingRelicCtrl.setHoldProgress(0);
      startingRelicCtrl.setDragging(true);
      startingRelicCtrl.setHovered(true);
      relicHovered = true;
      renderer.domElement.style.cursor = 'grabbing';
      cursorIsPointer = true;
      playRelicMoveSound(startingRelicRef.current, 'pickup');
      onRelicDragStateChangeRef.current?.(true);

      const projected = projectPointerToIsland(clientX, clientY);
      if (projected) {
        const snapped = resolveRelicPosition(projected.x, projected.z, getPlacementCtx());
        lastLiveSnapPos = snapped;
        startingRelicCtrl.setTargetPosition(snapped.x, snapped.z, false);
      }
    };

    const finishRelicDrag = (commit: boolean) => {
      if (draggingRelicPointerId === null) return;
      const pid = draggingRelicPointerId;
      draggingRelicPointerId = null;
      try {
        if (renderer.domElement.hasPointerCapture(pid)) {
          renderer.domElement.releasePointerCapture(pid);
        }
      } catch {
        // Ignore release errors
      }
      controls.enabled = true;
      startingRelicCtrl.setDragging(false);
      onRelicDragStateChangeRef.current?.(false);
      renderer.domElement.style.cursor = relicHovered ? 'pointer' : '';
      cursorIsPointer = relicHovered;

      startingRelicCtrl.getCurrentPosition(dragPosVec);
      const finalPos =
        lastLiveSnapPos ??
        resolveRelicPosition(dragPosVec.x, dragPosVec.z, getPlacementCtx());
      lastLiveSnapPos = null;

      startingRelicCtrl.setTargetPosition(finalPos.x, finalPos.z, false);
      startingRelicCtrl.triggerTap();
      island.triggerImpulse(0.2);
      playRelicMoveSound(startingRelicRef.current, 'place');
      if (commit) {
        onMoveRelicRef.current?.(finalPos);
      }
    };

    const handlePointerDown = (e: PointerEvent) => {
      if (e.button !== 0 && e.pointerType === 'mouse') return;
      if (draggingRelicPointerId !== null) return;

      // Cancel active single-touch hold if a second finger pinches/rotates
      if (holdCandidate !== null && holdCandidate.pointerId !== e.pointerId) {
        clearHoldCandidate();
      }

      downPointerId = e.pointerId;
      downX = e.clientX;
      downY = e.clientY;
      lastClientX = e.clientX;
      lastClientY = e.clientY;

      if (updatePointerNdc(e.clientX, e.clientY)) {
        raycaster.setFromCamera(pointerNdc, camera);
        const relicTarget = startingRelicCtrl.getTapTarget();
        if (raycaster.intersectObject(relicTarget, false).length > 0) {
          const pid = e.pointerId;
          const startMs = performance.now();
          const timerId = window.setTimeout(() => {
            if (holdCandidate && holdCandidate.pointerId === pid && !disposed) {
              engageRelicDrag(pid, lastClientX, lastClientY);
            }
          }, HOLD_DELAY_MS);
          holdCandidate = { pointerId: pid, startMs, timerId };
        }
      }
    };

    const handlePointerUp = (e: PointerEvent) => {
      if (draggingRelicPointerId === e.pointerId) {
        downPointerId = null;
        finishRelicDrag(true);
        return;
      }

      if (holdCandidate && holdCandidate.pointerId === e.pointerId) {
        clearHoldCandidate();
      }

      if (downPointerId !== e.pointerId) return;
      downPointerId = null;
      if (Math.hypot(e.clientX - downX, e.clientY - downY) >= TAP_MOVE_TOLERANCE_PX) return;
      if (!updatePointerNdc(e.clientX, e.clientY)) return;
      raycaster.setFromCamera(pointerNdc, camera);

      const relicTarget = startingRelicCtrl.getTapTarget();
      if (raycaster.intersectObject(relicTarget, false).length > 0) {
        startingRelicCtrl.triggerTap();
        island.triggerImpulse(0.22);
        onTapRelicRef.current?.();
        return;
      }

      const subTargets = subIslands.getInteractiveTargets();
      if (subTargets.length > 0) {
        const subHits = raycaster.intersectObjects(subTargets, false);
        if (subHits.length > 0) {
          const hitSubId = subHits[0].object.userData?.subIslandId as SubIslandId | undefined;
          if (hitSubId) {
            subIslands.triggerInteract(hitSubId);
            onInteractSubIslandRef.current?.(hitSubId);
            return;
          }
        }
      }

      const tapTarget = layers.getObservatoryTapTarget();
      if (!tapTarget) return;
      const hits = raycaster.intersectObject(tapTarget, false);
      if (hits.length > 0) {
        island.triggerImpulse(0.28);
        onTapObservatoryRef.current?.();
      }
    };

    const handlePointerMove = (e: PointerEvent) => {
      if (holdCandidate && holdCandidate.pointerId === e.pointerId) {
        lastClientX = e.clientX;
        lastClientY = e.clientY;
        if (Math.hypot(e.clientX - downX, e.clientY - downY) > HOLD_MOVE_TOLERANCE_PX) {
          clearHoldCandidate();
        }
      }

      if (draggingRelicPointerId === e.pointerId) {
        const projected = projectPointerToIsland(e.clientX, e.clientY);
        if (projected) {
          const snapped = resolveRelicPosition(projected.x, projected.z, getPlacementCtx());
          lastLiveSnapPos = snapped;
          startingRelicCtrl.setTargetPosition(snapped.x, snapped.z, false);
        }
        return;
      }

      if (e.pointerType !== 'mouse') return;
      const now = performance.now();
      if (now - lastHoverCheckMs < 50) return;
      lastHoverCheckMs = now;
      if (!updatePointerNdc(e.clientX, e.clientY)) return;
      raycaster.setFromCamera(pointerNdc, camera);

      const relicTarget = startingRelicCtrl.getTapTarget();
      const hitRelic = raycaster.intersectObject(relicTarget, false).length > 0;
      relicHovered = hitRelic;
      startingRelicCtrl.setHovered(hitRelic);

      let hoveredSub: SubIslandId | null = null;
      if (!hitRelic) {
        const subTargets = subIslands.getInteractiveTargets();
        if (subTargets.length > 0) {
          const subHits = raycaster.intersectObjects(subTargets, false);
          if (subHits.length > 0) {
            hoveredSub = (subHits[0].object.userData?.subIslandId as SubIslandId | undefined) ?? null;
          }
        }
      }
      subIslands.setHovered(hoveredSub);

      let obsHover = false;
      if (!hitRelic && !hoveredSub) {
        const tapTarget = layers.getObservatoryTapTarget();
        if (tapTarget) {
          obsHover = raycaster.intersectObject(tapTarget, false).length > 0;
        }
      }

      const nextPointer = hitRelic || hoveredSub !== null || obsHover;
      if (nextPointer !== cursorIsPointer) {
        renderer.domElement.style.cursor = nextPointer ? 'pointer' : '';
        cursorIsPointer = nextPointer;
      }
    };

    const handlePointerCancel = (e: PointerEvent) => {
      if (draggingRelicPointerId === e.pointerId) {
        downPointerId = null;
        finishRelicDrag(true);
        return;
      }
      if (holdCandidate && holdCandidate.pointerId === e.pointerId) {
        clearHoldCandidate();
      }
      if (downPointerId === e.pointerId) {
        downPointerId = null;
      }
    };

    const handlePointerLeave = () => {
      if (draggingRelicPointerId !== null) return;
      clearHoldCandidate();
      relicHovered = false;
      startingRelicCtrl.setHovered(false);
      subIslands.setHovered(null);
      if (cursorIsPointer) {
        renderer.domElement.style.cursor = '';
        cursorIsPointer = false;
      }
    };

    renderer.domElement.addEventListener('pointerdown', handlePointerDown);
    renderer.domElement.addEventListener('pointerup', handlePointerUp);
    renderer.domElement.addEventListener('pointermove', handlePointerMove);
    renderer.domElement.addEventListener('pointercancel', handlePointerCancel);
    renderer.domElement.addEventListener('pointerleave', handlePointerLeave);

    const handleResize = () => {
      if (!container) return;
      const w = container.clientWidth || window.innerWidth;
      const h = container.clientHeight || window.innerHeight;
      camera.aspect = w / Math.max(1, h);
      camera.updateProjectionMatrix();
      renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2));
      renderer.setSize(w, h);
    };
    window.addEventListener('resize', handleResize);
    const resizeObserver =
      typeof ResizeObserver !== 'undefined' ? new ResizeObserver(handleResize) : null;
    resizeObserver?.observe(container);

    const clock = new THREE.Clock();
    let frameId = 0;
    let disposed = false;
    let paused = typeof document !== 'undefined' && document.hidden;
    let lastUiTimePush = -1;
    let lastPushedOverride: number | null = null;
    let cachedHours = getHoursFloat(overrideHoursRef.current);
    let lastHoursReadElapsed = -1;

    function afterDraw(cb: () => void) {
      const gl = renderer.getContext() as WebGL2RenderingContext;
      const sync = gl.fenceSync ? gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0) : null;
      gl.flush();
      if (!sync) {
        frameId = window.setTimeout(cb, 80);
        return;
      }
      const poll = () => {
        if (disposed || paused) {
          gl.deleteSync(sync);
          return;
        }
        const state = gl.getSyncParameter(sync, gl.SYNC_STATUS);
        if (state === gl.UNSIGNALED) {
          frameId = window.setTimeout(poll, 5);
        } else {
          gl.deleteSync(sync);
          frameId = window.setTimeout(cb, 80);
        }
      };
      frameId = window.setTimeout(poll, 5);
    }

    const targetResetPos = new THREE.Vector3();
    const focusAnchorPos = new THREE.Vector3();
    const targetLookPos = new THREE.Vector3();
    const cycleSample: WeatherCycleSample = evaluateWeatherCycle({
      conditions: conditionsRef.current,
      biomeId: biomeIdRef.current,
      nowMs: Date.now(),
      seed: islandSeedRef.current,
      weatherBoostUntilMs: weatherBoostRef.current,
      recoveryUntilMs: recoveryUntilRef.current,
      weatherClockOffsetMs: weatherOffsetRef.current,
      overrideWeather: overrideWeatherRef.current,
    });
    let sunFactor = cycleSample.sunFactor;
    let rainFactor = cycleSample.rainFactor;
    let breezeFactor = cycleSample.breezeFactor;
    let mistFactor = cycleSample.mistFactor;
    let droughtFactor = cycleSample.droughtFactor;
    let ashFactor = cycleSample.ashFactor;
    let sporeFactor = cycleSample.sporeFactor;
    let lastOverlayPushElapsed = -1;
    let lastAudioPushElapsed = -1;
    let starryNightFactor =
      starryNightFxRef.current &&
      layerRef.current >= 10 &&
      selectedOptionsRef.current[10] === 'legacy_stone_observatory'
        ? 1
        : 0;

    function tick() {
      if (disposed || paused) return;

      const delta = Math.min(clock.getDelta(), 0.05);
      const elapsed = clock.getElapsedTime();
      const override = overrideHoursRef.current;

      // Avoid allocating Date() on every frame; refresh clock readout at 2Hz (or ~16Hz while dragging slider)
      if (override !== null) {
        cachedHours = ((override % 24) + 24) % 24;
      } else if (elapsed - lastHoursReadElapsed >= 0.5 || lastHoursReadElapsed < 0) {
        cachedHours = getHoursFloat(null);
        lastHoursReadElapsed = elapsed;
      }
      const nightAmount = getNightAmount(cachedHours);

      const overrideChanged = override !== lastPushedOverride;
      if (
        elapsed - lastUiTimePush >= 0.5 ||
        (override !== null && overrideChanged && elapsed - lastUiTimePush >= 0.06)
      ) {
        lastUiTimePush = elapsed;
        lastPushedOverride = override;
        onTimeUpdateRef.current(getTimeInfo(override));
      }

      subIslands.update(
        layerRef.current >= 10 ? grownSubIslandsRef.current : [],
        elapsed,
        delta,
        nightAmount,
        reducedMotionRef.current,
      );

      const activeFocusId = focusSubIslandIdRef.current;
      const hasFocusedSub =
        activeFocusId !== null && subIslands.getAnchorWorldPosition(activeFocusId, focusAnchorPos);
      if (hasFocusedSub) {
        targetLookPos.set(focusAnchorPos.x, focusAnchorPos.y + 0.34, focusAnchorPos.z);
        controls.minDistance = 2.1;
      } else {
        targetLookPos.set(0, 0.1, 0);
        controls.minDistance = 4.0;
      }

      controls.target.x = THREE.MathUtils.damp(controls.target.x, targetLookPos.x, 5.2, delta);
      controls.target.y = THREE.MathUtils.damp(controls.target.y, targetLookPos.y, 5.2, delta);
      controls.target.z = THREE.MathUtils.damp(controls.target.z, targetLookPos.z, 5.2, delta);

      if (resetAnimRef.current) {
        if (hasFocusedSub) {
          const radLen = Math.max(0.001, Math.hypot(focusAnchorPos.x, focusAnchorPos.z));
          const ux = focusAnchorPos.x / radLen;
          const uz = focusAnchorPos.z / radLen;
          const framingDist = camera.aspect < 0.75 ? 5.6 : 4.55;
          targetResetPos.set(
            focusAnchorPos.x + ux * framingDist + uz * 1.15,
            focusAnchorPos.y + framingDist * 0.52,
            focusAnchorPos.z + uz * framingDist - ux * 1.15,
          );
        } else {
          targetResetPos.copy(computeInitialCameraPos(camera.aspect));
        }

        camera.position.x = THREE.MathUtils.damp(camera.position.x, targetResetPos.x, 5, delta);
        camera.position.y = THREE.MathUtils.damp(camera.position.y, targetResetPos.y, 5, delta);
        camera.position.z = THREE.MathUtils.damp(camera.position.z, targetResetPos.z, 5, delta);
        if (camera.position.distanceTo(targetResetPos) < 0.06) {
          resetAnimRef.current = false;
        }
      }

      controls.update();

      evaluateWeatherCycle(
        {
          conditions: conditionsRef.current,
          biomeId: biomeIdRef.current,
          nowMs: Date.now(),
          seed: islandSeedRef.current,
          weatherBoostUntilMs: weatherBoostRef.current,
          recoveryUntilMs: recoveryUntilRef.current,
          weatherClockOffsetMs: weatherOffsetRef.current,
          overrideWeather: overrideWeatherRef.current,
        },
        cycleSample,
      );
      const weatherDampSpeed = overrideWeatherRef.current !== null ? 2.4 : 1.35;
      sunFactor = THREE.MathUtils.damp(sunFactor, cycleSample.sunFactor, weatherDampSpeed, delta);
      rainFactor = THREE.MathUtils.damp(rainFactor, cycleSample.rainFactor, weatherDampSpeed, delta);
      breezeFactor = THREE.MathUtils.damp(
        breezeFactor,
        cycleSample.breezeFactor,
        weatherDampSpeed,
        delta,
      );
      mistFactor = THREE.MathUtils.damp(mistFactor, cycleSample.mistFactor, weatherDampSpeed, delta);
      droughtFactor = THREE.MathUtils.damp(
        droughtFactor,
        cycleSample.droughtFactor,
        weatherDampSpeed,
        delta,
      );
      ashFactor = THREE.MathUtils.damp(ashFactor, cycleSample.ashFactor, weatherDampSpeed, delta);
      sporeFactor = THREE.MathUtils.damp(
        sporeFactor,
        cycleSample.sporeFactor,
        weatherDampSpeed,
        delta,
      );

      const starryTarget =
        starryNightFxRef.current &&
        layerRef.current >= 10 &&
        selectedOptionsRef.current[10] === 'legacy_stone_observatory'
          ? 1
          : 0;
      starryNightFactor = THREE.MathUtils.damp(starryNightFactor, starryTarget, 3.0, delta);

      mats.updateEnvironmentUniforms(
        elapsed,
        breezeFactor * 0.8 + rainFactor * 0.9 + 0.25,
        reducedMotionRef.current,
      );
      layers.update(
        layerRef.current,
        selectedOptionsRef.current,
        villageBuildsRef.current,
        biomeIdRef.current,
        elapsed,
        delta,
        nightAmount,
        rainFactor,
        breezeFactor,
        droughtFactor,
        reducedMotionRef.current,
        vitalityRef.current,
        starryNightFactor,
      );
      if (holdCandidate !== null && draggingRelicPointerId === null) {
        const progress = THREE.MathUtils.clamp(
          (performance.now() - holdCandidate.startMs) / HOLD_DELAY_MS,
          0,
          1,
        );
        startingRelicCtrl.setHoldProgress(progress);
      }

      startingRelicCtrl.update(
        startingRelicRef.current,
        elapsed,
        delta,
        nightAmount,
        relicMenuOpenRef.current,
        reducedMotionRef.current,
      );
      island.update(
        elapsed,
        delta,
        reducedMotionRef.current,
        rainFactor,
        breezeFactor,
        droughtFactor,
        biomeIdRef.current,
      );

      const greenFactor = layers.layerProgress[1];
      const auroraFactor = layers.layerProgress[9];
      sky.update(
        cachedHours,
        elapsed,
        delta,
        greenFactor,
        auroraFactor,
        nightAmount,
        rainFactor,
        breezeFactor,
        mistFactor,
        droughtFactor,
        ashFactor,
        sporeFactor,
        biomeIdRef.current,
        reducedMotionRef.current,
        starryNightFactor,
        sunFactor,
      );

      // Update subtle GPU-composited screen-space atmospheric overlays at ~12Hz (zero React re-renders)
      if (elapsed - lastOverlayPushElapsed >= 0.08 || lastOverlayPushElapsed < 0) {
        lastOverlayPushElapsed = elapsed;
        const sunOp =
          sunFactor * (1 - nightAmount * 0.88) * (1 - starryNightFactor) * (1 - rainFactor * 0.85) * 0.24;
        const mistBreath = reducedMotionRef.current ? 1 : 0.92 + 0.08 * Math.sin(elapsed * 0.45);
        const mistOp = mistFactor * (nightAmount > 0.5 ? 0.26 : 0.4) * mistBreath;
        const rainOp = rainFactor * 0.34;
        const streakOp = rainFactor * (reducedMotionRef.current ? 0.08 : 0.16);

        if (sunOverlayRef.current) sunOverlayRef.current.style.opacity = sunOp.toFixed(3);
        if (mistOverlayRef.current) mistOverlayRef.current.style.opacity = mistOp.toFixed(3);
        if (rainOverlayRef.current) rainOverlayRef.current.style.opacity = rainOp.toFixed(3);
        if (rainStreaksRef.current) rainStreaksRef.current.style.opacity = streakOp.toFixed(3);
      }

      if (elapsed - lastAudioPushElapsed >= 0.2 || lastAudioPushElapsed < 0) {
        lastAudioPushElapsed = elapsed;
        updateWeatherAmbientAudio(mistFactor, rainFactor, true);
        updateRelicHumAudio(
          startingRelicRef.current,
          relicHovered,
          relicMenuOpenRef.current,
          true,
        );
      }

      renderer.toneMappingExposure = THREE.MathUtils.lerp(
        1.06,
        1.14,
        Math.max(nightAmount, starryNightFactor),
      );
      renderer.render(scene, camera);

      if (isSoftwareGl) {
        afterDraw(tick);
      } else {
        frameId = requestAnimationFrame(tick);
      }
    }

    const handleVisibility = () => {
      if (disposed) return;
      if (document.hidden) {
        paused = true;
        pauseWeatherAmbientAudio();
        pauseRelicHumAudio();
        cancelAnimationFrame(frameId);
        clearTimeout(frameId);
      } else if (paused) {
        paused = false;
        // Discard accumulated hidden-tab delta so clouds/particles don't jump
        clock.getDelta();
        lastHoursReadElapsed = -1;
        tick();
      }
    };
    document.addEventListener('visibilitychange', handleVisibility);

    if (!paused) {
      tick();
    }

    return () => {
      disposed = true;
      pauseWeatherAmbientAudio();
      pauseRelicHumAudio();
      layersCtrlRef.current = null;
      subIslandsCtrlRef.current = null;
      relicCtrlRef.current = null;
      cancelAnimationFrame(frameId);
      clearTimeout(frameId);
      document.removeEventListener('visibilitychange', handleVisibility);
      window.removeEventListener('resize', handleResize);
      resizeObserver?.disconnect();
      controls.removeEventListener('start', cancelReset);
      clearHoldCandidate();
      controls.dispose();
      renderer.domElement.removeEventListener('pointerdown', handlePointerDown);
      renderer.domElement.removeEventListener('pointerup', handlePointerUp);
      renderer.domElement.removeEventListener('pointermove', handlePointerMove);
      renderer.domElement.removeEventListener('pointercancel', handlePointerCancel);
      renderer.domElement.removeEventListener('pointerleave', handlePointerLeave);
      renderer.domElement.removeEventListener('webglcontextlost', handleContextLost);
      renderer.domElement.removeEventListener('webglcontextrestored', handleContextRestored);

      subIslands.dispose();
      startingRelicCtrl.dispose();
      layers.dispose();
      island.dispose();
      sky.dispose();
      mats.dispose();
      envTarget.dispose();
      renderer.dispose();

      if (renderer.domElement.parentElement === container) {
        container.removeChild(renderer.domElement);
      }
    };
  }, []);

  return (
    <div className="relative w-full h-full overflow-hidden">
      <div ref={mountRef} className="w-full h-full touch-none" />
      {/* Subtle GPU-composited Atmospheric Weather Overlay Shifts */}
      <div
        ref={sunOverlayRef}
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 opacity-0"
        style={{
          background:
            'radial-gradient(110% 85% at 82% 10%, rgba(255, 224, 152, 0.52) 0%, rgba(255, 208, 124, 0.16) 44%, transparent 74%)',
        }}
      />
      <div
        ref={mistOverlayRef}
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 opacity-0"
        style={{
          background:
            'radial-gradient(92% 76% at 50% 48%, transparent 40%, rgba(224, 237, 246, 0.42) 80%, rgba(202, 222, 236, 0.62) 100%), linear-gradient(to top, rgba(218, 233, 244, 0.34) 0%, transparent 46%)',
        }}
      />
      <div
        ref={rainOverlayRef}
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 opacity-0"
        style={{
          background:
            'linear-gradient(180deg, rgba(102, 130, 164, 0.42) 0%, rgba(126, 154, 184, 0.16) 54%, rgba(92, 118, 150, 0.3) 100%)',
        }}
      />
      <div
        ref={rainStreaksRef}
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 opacity-0 overflow-hidden"
        style={{
          maskImage:
            'linear-gradient(180deg, rgba(0,0,0,0.4) 0%, rgba(0,0,0,0.85) 55%, transparent 100%)',
          WebkitMaskImage:
            'linear-gradient(180deg, rgba(0,0,0,0.4) 0%, rgba(0,0,0,0.85) 55%, transparent 100%)',
        }}
      >
        <div
          className={reducedMotion ? 'absolute -inset-16' : 'atoll-drizzle-drift absolute -inset-16'}
          style={{
            backgroundImage:
              'repeating-linear-gradient(104deg, transparent 0 34px, rgba(224, 240, 255, 0.24) 34px 35px, transparent 35px 68px)',
          }}
        />
      </div>
      {contextError && (
        <div
          role="alert"
          className="absolute inset-0 z-20 flex items-center justify-center bg-slate-100/95 p-6 text-center select-text"
        >
          <div className="max-w-sm space-y-2 rounded-3xl border border-slate-200 bg-white p-6 shadow-lg">
            <h2 className="font-display text-lg font-semibold text-slate-900">
              3D View Unavailable
            </h2>
            <p className="text-sm leading-relaxed text-slate-700">
              WebGL rendering could not start on this device. Please ensure hardware graphics are enabled and reload.
            </p>
          </div>
        </div>
      )}
    </div>
  );
}
