import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import {
  pauseRelicHumAudio,
  pauseWeatherAmbientAudio,
  playRelicMoveSound,
  playSpeciesSpottedSound,
  playUiSteerSound,
  playWorldTouchSound,
  updateRelicHumAudio,
  updateWeatherAmbientAudio,
} from '../audio/soundscape';
import {
  RelicPlacementContext,
  resolveRelicPosition,
} from '../game/relicPlacement';
import { evaluateWeatherCycle } from '../game/weatherCycle';
import {
  CameraFoundationController,
  CameraScaleBand,
  createCameraFoundation,
} from '../three/cameraFoundation';
import {
  CosmicIslandSummary,
  CosmicSystemController,
  createCosmicSystem,
  MAX_COSMIC_SIBLING_ORBS,
} from '../three/cosmicSystem';
import { createIslandBase } from '../three/islandBase';
import {
  buildWorldLayers,
  LayersController,
  TerrariumFeedbackCue,
  WorldTouchMeta,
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
  PrimaryPivotId,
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
  revealedExcavationIds?: readonly string[];
  focusSubIslandId?: SubIslandId | null;
  biomeId: BiomeId | null;
  primaryPivotId?: PrimaryPivotId;
  growthPct?: number;
  primalSettlementActive?: boolean;
  weather: WeatherState;
  overrideWeather?: WeatherState | null;
  conditions: ConditionSnapshot;
  islandSeed: number;
  islands?: CosmicIslandSummary[];
  activeIslandId?: string;
  weatherBoostUntilMs: number | null;
  recoveryUntilMs: number | null;
  weatherClockOffsetMs?: number;
  vitalityFactor?: number;
  overrideHours: number | null;
  reducedMotion: boolean;
  dofEnabled?: boolean;
  bellChimeSignal?: number;
  resetCameraSignal: number;
  cosmicZoomSignal?: { target: 'cosmic' | 'island'; seq: number } | null;
  feedbackSignal?: CanvasFeedbackSignal | null;
  onTimeUpdate: (info: TimeInfo) => void;
  onTapRelic?: () => void;
  onMoveRelic?: (pos: RelicPosition) => void;
  onRelicDragStateChange?: (dragging: boolean) => void;
  onTapObservatory?: () => void;
  onFocusObservatorySatellite?: (label: string) => void;
  onInteractSubIsland?: (id: SubIslandId) => void;
  onInteractWorldObject?: (meta: WorldTouchMeta) => void;
  onSpotSpecies?: (speciesId: string) => void;
  onSwitchIslandFromCosmos?: (islandId: string) => void;
  onCameraBandChange?: (band: CameraScaleBand) => void;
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

export function AtollCanvas({
  layer,
  selectedOptions,
  startingRelic,
  relicPosition,
  relicMenuOpen,
  villageBuilds,
  starryNightFx,
  grownSubIslands = [],
  revealedExcavationIds = [],
  focusSubIslandId = null,
  biomeId,
  primaryPivotId = 'temperate_grove',
  growthPct = 0,
  primalSettlementActive = false,
  weather,
  overrideWeather = null,
  conditions,
  islandSeed,
  islands = [],
  activeIslandId = '',
  weatherBoostUntilMs,
  recoveryUntilMs,
  weatherClockOffsetMs = 0,
  vitalityFactor = 1.0,
  overrideHours,
  reducedMotion,
  dofEnabled = true,
  bellChimeSignal = 0,
  resetCameraSignal,
  cosmicZoomSignal = null,
  feedbackSignal,
  onTimeUpdate,
  onTapRelic,
  onMoveRelic,
  onRelicDragStateChange,
  onTapObservatory,
  onFocusObservatorySatellite,
  onInteractSubIsland,
  onInteractWorldObject,
  onSpotSpecies,
  onSwitchIslandFromCosmos,
  onCameraBandChange,
}: AtollCanvasProps) {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const sunOverlayRef = useRef<HTMLDivElement | null>(null);
  const mistOverlayRef = useRef<HTMLDivElement | null>(null);
  const rainOverlayRef = useRef<HTMLDivElement | null>(null);
  const rainStreaksRef = useRef<HTMLDivElement | null>(null);
  const switchVeilRef = useRef<HTMLDivElement | null>(null);
  const orbLabelBtnRefs = useRef<Array<HTMLButtonElement | null>>([]);
  const orbLabelSwatchRefs = useRef<Array<HTMLSpanElement | null>>([]);
  const orbLabelTitleRefs = useRef<Array<HTMLSpanElement | null>>([]);
  const orbLabelSubRefs = useRef<Array<HTMLSpanElement | null>>([]);
  const orbLabelIdsRef = useRef<string[]>(Array(MAX_COSMIC_SIBLING_ORBS).fill(''));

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

  const revealedExcavationIdsRef = useRef(revealedExcavationIds);
  revealedExcavationIdsRef.current = revealedExcavationIds;

  const focusSubIslandIdRef = useRef(focusSubIslandId);
  focusSubIslandIdRef.current = focusSubIslandId;

  const biomeIdRef = useRef(biomeId);
  biomeIdRef.current = biomeId;

  const primaryPivotIdRef = useRef(primaryPivotId);
  primaryPivotIdRef.current = primaryPivotId;

  const growthPctRef = useRef(growthPct);
  growthPctRef.current = growthPct;

  const primalSettlementActiveRef = useRef(primalSettlementActive);
  primalSettlementActiveRef.current = primalSettlementActive;

  const weatherRef = useRef(weather);
  weatherRef.current = weather;

  const overrideWeatherRef = useRef(overrideWeather);
  overrideWeatherRef.current = overrideWeather;

  const conditionsRef = useRef(conditions);
  conditionsRef.current = conditions;

  const islandSeedRef = useRef(islandSeed);
  islandSeedRef.current = islandSeed;

  const islandsRef = useRef(islands);
  islandsRef.current = islands;

  const activeIslandIdRef = useRef(activeIslandId);
  activeIslandIdRef.current = activeIslandId;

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

  const dofEnabledRef = useRef(dofEnabled);
  dofEnabledRef.current = dofEnabled;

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

  const onFocusObservatorySatelliteRef = useRef(onFocusObservatorySatellite);
  onFocusObservatorySatelliteRef.current = onFocusObservatorySatellite;

  const onInteractSubIslandRef = useRef(onInteractSubIsland);
  onInteractSubIslandRef.current = onInteractSubIsland;

  const onInteractWorldObjectRef = useRef(onInteractWorldObject);
  onInteractWorldObjectRef.current = onInteractWorldObject;

  const onSpotSpeciesRef = useRef(onSpotSpecies);
  onSpotSpeciesRef.current = onSpotSpecies;

  const onSwitchIslandFromCosmosRef = useRef(onSwitchIslandFromCosmos);
  onSwitchIslandFromCosmosRef.current = onSwitchIslandFromCosmos;

  const onCameraBandChangeRef = useRef(onCameraBandChange);
  onCameraBandChangeRef.current = onCameraBandChange;

  const cameraCtrlRef = useRef<CameraFoundationController | null>(null);
  const layersCtrlRef = useRef<LayersController | null>(null);
  const subIslandsCtrlRef = useRef<SubIslandsController | null>(null);
  const relicCtrlRef = useRef<StartingRelicController | null>(null);
  const cosmicCtrlRef = useRef<CosmicSystemController | null>(null);
  const beginCosmicSwitchRef = useRef<((islandId: string) => void) | null>(null);
  const prevFocusRef = useRef<SubIslandId | null>(focusSubIslandId);
  const prevRelicSeedRef = useRef<number>(islandSeed);

  useEffect(() => {
    cameraCtrlRef.current?.setDofEnabled(dofEnabled);
  }, [dofEnabled]);

  useEffect(() => {
    cameraCtrlRef.current?.setReducedMotion(reducedMotion);
  }, [reducedMotion]);

  useEffect(() => {
    if (resetCameraSignal > 0 && cameraCtrlRef.current) {
      const subId = focusSubIslandIdRef.current;
      const anchor = new THREE.Vector3();
      const hasSub =
        subId !== null &&
        Boolean(subIslandsCtrlRef.current?.getAnchorWorldPosition(subId, anchor));
      cameraCtrlRef.current.resetFraming({
        subIslandAnchor: hasSub ? anchor : null,
        immediate: reducedMotionRef.current,
      });
    }
  }, [resetCameraSignal]);

  useEffect(() => {
    if (cosmicZoomSignal && cosmicZoomSignal.seq > 0 && cameraCtrlRef.current) {
      cameraCtrlRef.current.zoomToBand(
        cosmicZoomSignal.target,
        reducedMotionRef.current,
      );
    }
  }, [cosmicZoomSignal]);

  useEffect(() => {
    if (bellChimeSignal > 0 && layersCtrlRef.current) {
      layersCtrlRef.current.triggerBellChime();
    }
  }, [bellChimeSignal]);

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
      if (focusSubIslandId && subIslandsCtrlRef.current) {
        subIslandsCtrlRef.current.triggerInteract(focusSubIslandId);
        const anchor = new THREE.Vector3();
        if (subIslandsCtrlRef.current.getAnchorWorldPosition(focusSubIslandId, anchor)) {
          cameraCtrlRef.current?.setSubIslandFocus(anchor, reducedMotionRef.current);
          return;
        }
      }
      cameraCtrlRef.current?.setSubIslandFocus(null, reducedMotionRef.current);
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
    const dpr = isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2);

    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.06;
    renderer.setPixelRatio(dpr);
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

    const cameraCtrl = createCameraFoundation({
      renderer,
      scene,
      width,
      height,
      dpr,
      isSoftwareGl,
      reducedMotion: reducedMotionRef.current,
      dofEnabled: dofEnabledRef.current,
    });
    cameraCtrlRef.current = cameraCtrl;
    const camera = cameraCtrl.camera;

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

    const cosmic = createCosmicSystem(scene, mats, isSoftwareGl);
    cosmicCtrlRef.current = cosmic;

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

    // Smooth Cosmic -> Island switch transition state (reuses scratch vectors)
    const switchOrbPos = new THREE.Vector3();
    const satFocusVec = new THREE.Vector3();
    let pendingSwitch: {
      islandId: string;
      phase: 'approach' | 'settle';
      phaseElapsed: number;
    } | null = null;

    const beginCosmicSwitch = (targetIslandId: string) => {
      if (pendingSwitch) return;
      playUiSteerSound();
      if (reducedMotionRef.current) {
        onSwitchIslandFromCosmosRef.current?.(targetIslandId);
        cameraCtrl.resetFraming({ subIslandAnchor: null, immediate: true });
        if (switchVeilRef.current) switchVeilRef.current.style.opacity = '0';
        return;
      }
      if (cosmic.getOrbWorldPosition(targetIslandId, switchOrbPos)) {
        cameraCtrl.focusPoint(switchOrbPos, 8.8);
      }
      cameraCtrl.setInteractiveLock(true);
      pendingSwitch = {
        islandId: targetIslandId,
        phase: 'approach',
        phaseElapsed: 0,
      };
    };
    beginCosmicSwitchRef.current = beginCosmicSwitch;

    // Raycast tap + 300ms tap-and-hold drag on Starting Relic, Observatory, Sub-Islands & Cosmic Orbs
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
      if (draggingRelicPointerId !== null || pendingSwitch !== null) return;

      // Cancel active single-touch hold if a second finger pinches/rotates
      if (holdCandidate !== null && holdCandidate.pointerId !== e.pointerId) {
        clearHoldCandidate();
      }

      downPointerId = e.pointerId;
      downX = e.clientX;
      downY = e.clientY;
      lastClientX = e.clientX;
      lastClientY = e.clientY;

      if (cameraCtrl.getLodState().cosmicFade < 0.35 && updatePointerNdc(e.clientX, e.clientY)) {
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
      if (pendingSwitch !== null) return;
      if (Math.hypot(e.clientX - downX, e.clientY - downY) >= TAP_MOVE_TOLERANCE_PX) return;
      if (!updatePointerNdc(e.clientX, e.clientY)) return;
      raycaster.setFromCamera(pointerNdc, camera);

      // 1. Cosmic Mode Interactive Orbs & Sanctuary Cradle
      const cosmicTargets = cosmic.getInteractiveTargets();
      if (cosmicTargets.length > 0) {
        const cosmicHits = raycaster.intersectObjects(cosmicTargets, false);
        if (cosmicHits.length > 0) {
          const hitData = cosmicHits[0].object.userData;
          if (hitData?.cosmicActiveIsland) {
            playUiSteerSound();
            cameraCtrl.zoomToBand('island', reducedMotionRef.current);
            return;
          }
          if (typeof hitData?.cosmicIslandId === 'string' && hitData.cosmicIslandId) {
            beginCosmicSwitch(hitData.cosmicIslandId);
            return;
          }
        }
      }

      // 2. Starting Relic (disabled when far in Cosmic scale so accidental taps don't fire)
      if (cameraCtrl.getLodState().cosmicFade < 0.45) {
        const relicTarget = startingRelicCtrl.getTapTarget();
        if (raycaster.intersectObject(relicTarget, false).length > 0) {
          startingRelicCtrl.triggerTap();
          island.triggerImpulse(0.22);
          onTapRelicRef.current?.();
          return;
        }
      }

      // 3. Companion Sub-Islands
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

      // 4. Observatory Orbital Satellite Islets (inspect up close at Archipelago / Cosmic scales)
      const obsSatTargets = layers.getObservatorySatelliteTargets();
      if (obsSatTargets.length > 0) {
        const satHits = raycaster.intersectObjects(obsSatTargets, false);
        if (satHits.length > 0) {
          const hitObj = satHits[0].object;
          const label = (hitObj.userData?.obsSatelliteLabel as string | undefined) ?? 'Orbital Islet';
          hitObj.getWorldPosition(satFocusVec);
          playUiSteerSound();
          island.triggerImpulse(0.16);
          cameraCtrl.focusPoint(satFocusVec, 4.35);
          onFocusObservatorySatelliteRef.current?.(label);
          return;
        }
      }

      // 5. Observatory Building Toggle
      const tapTarget = layers.getObservatoryTapTarget();
      if (tapTarget) {
        const hits = raycaster.intersectObject(tapTarget, false);
        if (hits.length > 0) {
          layers.triggerWorldTouch({
            id: 'landmark-observatory',
            kind: 'observatory',
            label: 'Observatory',
            worldX: -2.75,
            worldY: 1.5,
            worldZ: -2.05,
            moduleKey: 'legacy_stone_observatory',
          });
          island.triggerImpulse(0.28);
          onTapObservatoryRef.current?.();
          return;
        }
      }

      // 6. Interactive World Objects & Active Species Observation (tents, villagers, buildings, fauna/flora sightings)
      if (cameraCtrl.getLodState().cosmicFade < 0.45) {
        const worldTargets = layers.getWorldTouchTargets();
        const worldHits =
          worldTargets.length > 0 ? raycaster.intersectObjects(worldTargets, false) : [];
        const speciesTargets = layers.getSpeciesTouchTargets();
        const speciesHits =
          speciesTargets.length > 0 ? raycaster.intersectObjects(speciesTargets, false) : [];

        const firstWorld = worldHits.length > 0 ? worldHits[0] : null;
        const firstSpecies = speciesHits.length > 0 ? speciesHits[0] : null;

        if (firstSpecies && (!firstWorld || firstSpecies.distance < firstWorld.distance)) {
          const speciesId = firstSpecies.object.userData?.speciesId as string | undefined;
          if (speciesId) {
            layers.triggerSpeciesSpotCue(speciesId);
            playSpeciesSpottedSound();
            island.triggerImpulse(0.12);
            onSpotSpeciesRef.current?.(speciesId);
            return;
          }
        }

        if (firstWorld) {
          const meta = firstWorld.object.userData?.worldTouch as WorldTouchMeta | undefined;
          if (meta) {
            layers.triggerWorldTouch(meta);
            playWorldTouchSound(meta.kind, meta.bellKind);
            island.triggerImpulse(meta.kind === 'person' ? 0.1 : 0.16);
            onInteractWorldObjectRef.current?.(meta);
            return;
          }
        }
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

      const curCosmicFade = cameraCtrl.getLodState().cosmicFade;

      let hoveredCosmic: string | null = null;
      let hoveredCosmicActive = false;
      const cosmicTargets = cosmic.getInteractiveTargets();
      if (cosmicTargets.length > 0) {
        const cosmicHits = raycaster.intersectObjects(cosmicTargets, false);
        if (cosmicHits.length > 0) {
          const ud = cosmicHits[0].object.userData;
          if (ud?.cosmicActiveIsland) {
            hoveredCosmicActive = true;
          } else if (typeof ud?.cosmicIslandId === 'string' && ud.cosmicIslandId) {
            hoveredCosmic = ud.cosmicIslandId;
          }
        }
      }
      cosmic.setHoveredIsland(hoveredCosmic);

      let hitRelic = false;
      if (!hoveredCosmic && !hoveredCosmicActive && curCosmicFade < 0.45) {
        const relicTarget = startingRelicCtrl.getTapTarget();
        hitRelic = raycaster.intersectObject(relicTarget, false).length > 0;
      }
      relicHovered = hitRelic;
      startingRelicCtrl.setHovered(hitRelic);

      let hoveredSub: SubIslandId | null = null;
      if (!hoveredCosmic && !hoveredCosmicActive && !hitRelic) {
        const subTargets = subIslands.getInteractiveTargets();
        if (subTargets.length > 0) {
          const subHits = raycaster.intersectObjects(subTargets, false);
          if (subHits.length > 0) {
            hoveredSub = (subHits[0].object.userData?.subIslandId as SubIslandId | undefined) ?? null;
          }
        }
      }
      subIslands.setHovered(hoveredSub);

      let hoveredObsSat = false;
      if (!hoveredCosmic && !hoveredCosmicActive && !hitRelic && !hoveredSub) {
        const obsSatTargets = layers.getObservatorySatelliteTargets();
        if (obsSatTargets.length > 0) {
          hoveredObsSat = raycaster.intersectObjects(obsSatTargets, false).length > 0;
        }
      }

      let obsHover = false;
      if (!hoveredCosmic && !hoveredCosmicActive && !hitRelic && !hoveredSub && !hoveredObsSat) {
        const tapTarget = layers.getObservatoryTapTarget();
        if (tapTarget) {
          obsHover = raycaster.intersectObject(tapTarget, false).length > 0;
        }
      }

      let worldTouchHover = false;
      if (!hoveredCosmic && !hoveredCosmicActive && !hitRelic && !hoveredSub && !hoveredObsSat && !obsHover && curCosmicFade < 0.45) {
        const worldTargets = layers.getWorldTouchTargets();
        const speciesTargets = layers.getSpeciesTouchTargets();
        if (worldTargets.length > 0) {
          worldTouchHover = raycaster.intersectObjects(worldTargets, false).length > 0;
        }
        if (!worldTouchHover && speciesTargets.length > 0) {
          worldTouchHover = raycaster.intersectObjects(speciesTargets, false).length > 0;
        }
      }

      const nextPointer =
        hoveredCosmic !== null ||
        hoveredCosmicActive ||
        hitRelic ||
        hoveredSub !== null ||
        hoveredObsSat ||
        obsHover ||
        worldTouchHover;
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
      cosmic.setHoveredIsland(null);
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

    let viewportW = width;
    let viewportH = height;
    let currentDpr = dpr;
    const handleResize = () => {
      if (!container) return;
      const nextW = container.clientWidth || window.innerWidth;
      const nextH = container.clientHeight || window.innerHeight;
      const nextDpr = isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2);
      if (nextW === viewportW && nextH === viewportH && nextDpr === currentDpr) {
        return;
      }
      viewportW = nextW;
      viewportH = nextH;
      currentDpr = nextDpr;
      renderer.setPixelRatio(nextDpr);
      renderer.setSize(nextW, nextH);
      cameraCtrl.resize(nextW, nextH, nextDpr);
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
    let lastReportedBand: CameraScaleBand = cameraCtrl.getLodState().band;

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

    const focusAnchorPos = new THREE.Vector3();
    const relicWorldFocusPos = new THREE.Vector3();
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

      // Advance Cosmic island switch veil transition cleanly
      if (pendingSwitch) {
        pendingSwitch.phaseElapsed += delta;
        if (pendingSwitch.phase === 'approach') {
          const t = Math.min(1, pendingSwitch.phaseElapsed / 0.34);
          if (switchVeilRef.current) {
            switchVeilRef.current.style.opacity = (t * 0.85).toFixed(3);
          }
          if (t >= 1) {
            const targetId = pendingSwitch.islandId;
            onSwitchIslandFromCosmosRef.current?.(targetId);
            cameraCtrl.resetFraming({ subIslandAnchor: null, immediate: true });
            pendingSwitch.phase = 'settle';
            pendingSwitch.phaseElapsed = 0;
          }
        } else {
          const t = Math.min(1, pendingSwitch.phaseElapsed / 0.36);
          if (switchVeilRef.current) {
            switchVeilRef.current.style.opacity = ((1 - t) * 0.85).toFixed(3);
          }
          if (t >= 1) {
            if (switchVeilRef.current) switchVeilRef.current.style.opacity = '0';
            cameraCtrl.setInteractiveLock(false);
            pendingSwitch = null;
          }
        }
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

      let preferredFocusDist: number | null = null;
      if (!hasFocusedSub && (relicHovered || draggingRelicPointerId !== null || relicMenuOpenRef.current)) {
        startingRelicCtrl.getCurrentPosition(relicWorldFocusPos);
        relicWorldFocusPos.y += island.islandGroup.position.y + 0.32;
        preferredFocusDist = camera.position.distanceTo(relicWorldFocusPos);
      }

      const lodState = cameraCtrl.update(delta, {
        islandBaseY: island.islandGroup.position.y,
        preferredFocusDist,
        isDraggingRelic: draggingRelicPointerId !== null,
        subIslandAnchor: hasFocusedSub ? focusAnchorPos : null,
      });

      if (lodState.band !== lastReportedBand) {
        lastReportedBand = lodState.band;
        onCameraBandChangeRef.current?.(lodState.band);
      }

      const nowMs = Date.now();
      evaluateWeatherCycle(
        {
          conditions: conditionsRef.current,
          biomeId: biomeIdRef.current,
          nowMs,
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

      const observatoryActive =
        layerRef.current >= 10 &&
        selectedOptionsRef.current[10] === 'legacy_stone_observatory';
      const starryTarget = observatoryActive && starryNightFxRef.current ? 1 : 0;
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
        lodState,
        nowMs,
        override,
        conditionsRef.current,
        revealedExcavationIdsRef.current,
        primaryPivotIdRef.current,
        growthPctRef.current,
        primalSettlementActiveRef.current,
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
        lodState,
        camera,
      );
      cosmic.update({
        islands: islandsRef.current,
        activeIslandId: activeIslandIdRef.current,
        archipelagoFade: lodState.archipelagoFade,
        cosmicFade: lodState.cosmicFade,
        observatoryActive,
        starryNightFactor,
        elapsed,
        delta,
        nightAmount,
        reducedMotion: reducedMotionRef.current,
      });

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
        lodState.cosmicFade,
        observatoryActive,
      );

      // Update floating sibling island labels via DOM refs (zero React re-renders)
      const orbProjections = cosmic.projectOrbLabels(camera, viewportW, viewportH);
      const cosmicLabelAlpha = THREE.MathUtils.smoothstep(lodState.cosmicFade, 0.28, 0.56);
      for (let i = 0; i < MAX_COSMIC_SIBLING_ORBS; i++) {
        const proj = orbProjections[i];
        const btn = orbLabelBtnRefs.current[i];
        if (!btn) continue;
        if (!proj.visible || cosmicLabelAlpha <= 0.02 || pendingSwitch !== null) {
          if (btn.style.display !== 'none') {
            btn.style.display = 'none';
          }
          orbLabelIdsRef.current[i] = '';
          continue;
        }
        if (btn.style.display !== 'flex') {
          btn.style.display = 'flex';
        }
        orbLabelIdsRef.current[i] = proj.islandId;
        btn.style.transform = `translate3d(${proj.x.toFixed(1)}px, ${proj.y.toFixed(1)}px, 0) translate(-50%, -100%)`;
        btn.style.opacity = cosmicLabelAlpha.toFixed(3);
        btn.style.borderColor = proj.hovered ? proj.accentHex : 'rgba(255,255,255,0.22)';
        const nextLabel = `Visit ${proj.islandName}, ${proj.subtitle}`;
        if (btn.getAttribute('aria-label') !== nextLabel) {
          btn.setAttribute('aria-label', nextLabel);
        }
        const sw = orbLabelSwatchRefs.current[i];
        if (sw && sw.style.backgroundColor !== proj.accentHex) {
          sw.style.backgroundColor = proj.accentHex;
        }
        const tit = orbLabelTitleRefs.current[i];
        if (tit && tit.textContent !== proj.islandName) {
          tit.textContent = proj.islandName;
        }
        const sub = orbLabelSubRefs.current[i];
        if (sub && sub.textContent !== proj.subtitle) {
          sub.textContent = proj.subtitle;
        }
      }

      // Update subtle GPU-composited screen-space atmospheric overlays at ~12Hz (zero React re-renders)
      if (elapsed - lastOverlayPushElapsed >= 0.08 || lastOverlayPushElapsed < 0) {
        lastOverlayPushElapsed = elapsed;
        const weatherScreenScale =
          1 - THREE.MathUtils.smoothstep(lodState.cosmicFade, 0.12, 0.52);
        const sunOp =
          sunFactor *
          (1 - nightAmount * 0.88) *
          (1 - starryNightFactor) *
          (1 - rainFactor * 0.85) *
          0.24 *
          weatherScreenScale;
        const mistBreath = reducedMotionRef.current ? 1 : 0.92 + 0.08 * Math.sin(elapsed * 0.45);
        const mistOp = mistFactor * (nightAmount > 0.5 ? 0.26 : 0.4) * mistBreath * weatherScreenScale;
        const rainOp = rainFactor * 0.34 * weatherScreenScale;
        const streakOp = rainFactor * (reducedMotionRef.current ? 0.08 : 0.16) * weatherScreenScale;

        if (sunOverlayRef.current) sunOverlayRef.current.style.opacity = sunOp.toFixed(3);
        if (mistOverlayRef.current) mistOverlayRef.current.style.opacity = mistOp.toFixed(3);
        if (rainOverlayRef.current) rainOverlayRef.current.style.opacity = rainOp.toFixed(3);
        if (rainStreaksRef.current) rainStreaksRef.current.style.opacity = streakOp.toFixed(3);
      }

      if (elapsed - lastAudioPushElapsed >= 0.2 || lastAudioPushElapsed < 0) {
        lastAudioPushElapsed = elapsed;
        const audioCosmicScale = 1 - lodState.cosmicFade * 0.65;
        updateWeatherAmbientAudio(mistFactor * audioCosmicScale, rainFactor * audioCosmicScale, true);
        updateRelicHumAudio(
          startingRelicRef.current,
          relicHovered,
          relicMenuOpenRef.current,
          lodState.cosmicFade < 0.72,
        );
      }

      const goldenWarmth = Math.sin(nightAmount * Math.PI) * sunFactor * 0.032;
      renderer.toneMappingExposure =
        THREE.MathUtils.lerp(
          1.06,
          1.14,
          Math.max(nightAmount, starryNightFactor, lodState.cosmicFade * 0.45),
        ) + goldenWarmth;
      cameraCtrl.render();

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
      cameraCtrlRef.current = null;
      layersCtrlRef.current = null;
      subIslandsCtrlRef.current = null;
      relicCtrlRef.current = null;
      cosmicCtrlRef.current = null;
      beginCosmicSwitchRef.current = null;
      cancelAnimationFrame(frameId);
      clearTimeout(frameId);
      document.removeEventListener('visibilitychange', handleVisibility);
      window.removeEventListener('resize', handleResize);
      resizeObserver?.disconnect();
      clearHoldCandidate();
      renderer.domElement.removeEventListener('pointerdown', handlePointerDown);
      renderer.domElement.removeEventListener('pointerup', handlePointerUp);
      renderer.domElement.removeEventListener('pointermove', handlePointerMove);
      renderer.domElement.removeEventListener('pointercancel', handlePointerCancel);
      renderer.domElement.removeEventListener('pointerleave', handlePointerLeave);
      renderer.domElement.removeEventListener('webglcontextlost', handleContextLost);
      renderer.domElement.removeEventListener('webglcontextrestored', handleContextRestored);

      cameraCtrl.dispose();
      cosmic.dispose();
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

      {/* Zero-Re-Render Projected Labels for Selectable Cosmic Real-Island Orbs */}
      <div className="pointer-events-none fixed inset-0 z-[5] overflow-hidden">
        {Array.from({ length: MAX_COSMIC_SIBLING_ORBS }).map((_, idx) => (
          <button
            key={idx}
            ref={(el) => {
              orbLabelBtnRefs.current[idx] = el;
            }}
            type="button"
            style={{ display: 'none', left: 0, top: 0, willChange: 'transform, opacity' }}
            onClick={() => {
              const targetId = orbLabelIdsRef.current[idx];
              if (targetId) {
                beginCosmicSwitchRef.current?.(targetId);
              }
            }}
            className="pointer-events-auto absolute min-h-[44px] flex items-center gap-2 rounded-2xl border bg-slate-950/78 px-3 py-1.5 text-left text-white shadow-md transition-colors hover:bg-slate-900/90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-300"
          >
            <span
              ref={(el) => {
                orbLabelSwatchRefs.current[idx] = el;
              }}
              aria-hidden="true"
              className="h-2.5 w-2.5 rounded-sm shrink-0 border border-white/25"
            />
            <span className="min-w-0 leading-tight">
              <span
                ref={(el) => {
                  orbLabelTitleRefs.current[idx] = el;
                }}
                className="block font-display text-xs font-semibold truncate max-w-[132px]"
              />
              <span
                ref={(el) => {
                  orbLabelSubRefs.current[idx] = el;
                }}
                className="block text-[10px] text-slate-300 truncate max-w-[132px] tabular-nums"
              />
            </span>
          </button>
        ))}
      </div>

      {/* Serene Pastel Veil During Cosmic -> Island Transition */}
      <div
        ref={switchVeilRef}
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 z-10 opacity-0"
        style={{
          background:
            'radial-gradient(circle at 50% 50%, rgba(236, 230, 250, 0.92) 0%, rgba(196, 206, 240, 0.96) 100%)',
        }}
      />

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
