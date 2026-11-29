import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { createIslandBase } from '../three/islandBase';
import {
  buildWorldLayers,
  LayersController,
  TerrariumFeedbackCue,
} from '../three/layers/buildLayers';
import { createMaterialLibrary } from '../three/materials';
import {
  createSkySystem,
  getHoursFloat,
  getNightAmount,
  getTimeInfo,
} from '../three/sky';
import { BiomeId, LayerSlot, TimeInfo, VillageBuildId, WeatherState } from '../types/world';

export type CanvasFeedbackSignal = TerrariumFeedbackCue & { seq: number };

interface AtollCanvasProps {
  layer: number;
  selectedOptions: Partial<Record<LayerSlot, string>>;
  villageBuilds: readonly VillageBuildId[];
  starryNightFx: boolean;
  biomeId: BiomeId | null;
  weather: WeatherState;
  vitalityFactor?: number;
  overrideHours: number | null;
  reducedMotion: boolean;
  resetCameraSignal: number;
  feedbackSignal?: CanvasFeedbackSignal | null;
  onTimeUpdate: (info: TimeInfo) => void;
  onTapObservatory?: () => void;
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
  const dist = aspect < 0.75 ? 18.8 : aspect < 1.0 ? 16.4 : 14.6;
  return new THREE.Vector3(dist * 0.68, dist * 0.44, dist * 0.72);
}

export function AtollCanvas({
  layer,
  selectedOptions,
  villageBuilds,
  starryNightFx,
  biomeId,
  weather,
  vitalityFactor = 1.0,
  overrideHours,
  reducedMotion,
  resetCameraSignal,
  feedbackSignal,
  onTimeUpdate,
  onTapObservatory,
}: AtollCanvasProps) {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const [contextError, setContextError] = useState(false);

  const layerRef = useRef(layer);
  layerRef.current = layer;

  const selectedOptionsRef = useRef(selectedOptions);
  selectedOptionsRef.current = selectedOptions;

  const villageBuildsRef = useRef(villageBuilds);
  villageBuildsRef.current = villageBuilds;

  const starryNightFxRef = useRef(starryNightFx);
  starryNightFxRef.current = starryNightFx;

  const biomeIdRef = useRef(biomeId);
  biomeIdRef.current = biomeId;

  const weatherRef = useRef(weather);
  weatherRef.current = weather;

  const vitalityRef = useRef(vitalityFactor);
  vitalityRef.current = vitalityFactor;

  const overrideHoursRef = useRef(overrideHours);
  overrideHoursRef.current = overrideHours;

  const reducedMotionRef = useRef(reducedMotion);
  reducedMotionRef.current = reducedMotion;

  const onTimeUpdateRef = useRef(onTimeUpdate);
  onTimeUpdateRef.current = onTimeUpdate;

  const onTapObservatoryRef = useRef(onTapObservatory);
  onTapObservatoryRef.current = onTapObservatory;

  const controlsRef = useRef<OrbitControls | null>(null);
  const cameraRef = useRef<THREE.PerspectiveCamera | null>(null);
  const layersCtrlRef = useRef<LayersController | null>(null);
  const resetAnimRef = useRef(false);

  useEffect(() => {
    if (resetCameraSignal > 0) {
      resetAnimRef.current = true;
    }
  }, [resetCameraSignal]);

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

    const camera = new THREE.PerspectiveCamera(42, aspect, 0.2, 160);
    camera.position.copy(computeInitialCameraPos(aspect));
    cameraRef.current = camera;

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.target.set(0, 0.1, 0);
    controls.enablePan = false;
    controls.enableDamping = !isSoftwareGl;
    controls.dampingFactor = 0.055;
    controls.rotateSpeed = 0.72;
    controls.zoomSpeed = 0.85;
    controls.minDistance = 7.8;
    controls.maxDistance = 27.5;
    controls.minPolarAngle = Math.PI * 0.14;
    controls.maxPolarAngle = Math.PI * 0.62;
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

    // Raycast tap detection on Observatory (distinguishes crisp click/tap <6px from orbit drag)
    const raycaster = new THREE.Raycaster();
    const pointerNdc = new THREE.Vector2();
    let downPointerId: number | null = null;
    let downX = 0;
    let downY = 0;
    let cursorIsPointer = false;
    let lastHoverCheckMs = 0;

    const updatePointerNdc = (clientX: number, clientY: number) => {
      const rect = renderer.domElement.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return false;
      pointerNdc.set(
        ((clientX - rect.left) / rect.width) * 2 - 1,
        -((clientY - rect.top) / rect.height) * 2 + 1,
      );
      return true;
    };

    const handlePointerDown = (e: PointerEvent) => {
      if (e.button !== 0 && e.pointerType === 'mouse') return;
      downPointerId = e.pointerId;
      downX = e.clientX;
      downY = e.clientY;
    };

    const handlePointerUp = (e: PointerEvent) => {
      if (downPointerId !== e.pointerId) return;
      downPointerId = null;
      if (Math.hypot(e.clientX - downX, e.clientY - downY) >= 6) return;
      const tapTarget = layers.getObservatoryTapTarget();
      if (!tapTarget) return;
      if (!updatePointerNdc(e.clientX, e.clientY)) return;
      raycaster.setFromCamera(pointerNdc, camera);
      const hits = raycaster.intersectObject(tapTarget, false);
      if (hits.length > 0) {
        island.triggerImpulse(0.28);
        onTapObservatoryRef.current?.();
      }
    };

    const handlePointerMove = (e: PointerEvent) => {
      if (e.pointerType !== 'mouse') return;
      const now = performance.now();
      if (now - lastHoverCheckMs < 50) return;
      lastHoverCheckMs = now;
      const tapTarget = layers.getObservatoryTapTarget();
      if (!tapTarget) {
        if (cursorIsPointer) {
          renderer.domElement.style.cursor = '';
          cursorIsPointer = false;
        }
        return;
      }
      if (!updatePointerNdc(e.clientX, e.clientY)) return;
      raycaster.setFromCamera(pointerNdc, camera);
      const hits = raycaster.intersectObject(tapTarget, false);
      const nextPointer = hits.length > 0;
      if (nextPointer !== cursorIsPointer) {
        renderer.domElement.style.cursor = nextPointer ? 'pointer' : '';
        cursorIsPointer = nextPointer;
      }
    };

    renderer.domElement.addEventListener('pointerdown', handlePointerDown);
    renderer.domElement.addEventListener('pointerup', handlePointerUp);
    renderer.domElement.addEventListener('pointermove', handlePointerMove);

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
    let rainFactor = weatherRef.current === 'rain' ? 1 : 0;
    let breezeFactor = weatherRef.current === 'breeze' ? 1 : 0;
    let mistFactor = weatherRef.current === 'mist' ? 1 : 0;
    let droughtFactor = weatherRef.current === 'drought' ? 1 : 0;
    let ashFactor = weatherRef.current === 'ash_wind' ? 1 : 0;
    let sporeFactor = weatherRef.current === 'spores' ? 1 : 0;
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

      if (resetAnimRef.current) {
        targetResetPos.copy(computeInitialCameraPos(camera.aspect));
        camera.position.x = THREE.MathUtils.damp(camera.position.x, targetResetPos.x, 5, delta);
        camera.position.y = THREE.MathUtils.damp(camera.position.y, targetResetPos.y, 5, delta);
        camera.position.z = THREE.MathUtils.damp(camera.position.z, targetResetPos.z, 5, delta);
        controls.target.x = THREE.MathUtils.damp(controls.target.x, 0, 5, delta);
        controls.target.y = THREE.MathUtils.damp(controls.target.y, 0.1, 5, delta);
        controls.target.z = THREE.MathUtils.damp(controls.target.z, 0, 5, delta);
        if (camera.position.distanceTo(targetResetPos) < 0.04) {
          resetAnimRef.current = false;
        }
      }

      controls.update();

      const w = weatherRef.current;
      rainFactor = THREE.MathUtils.damp(rainFactor, w === 'rain' ? 1 : 0, 2.6, delta);
      breezeFactor = THREE.MathUtils.damp(breezeFactor, w === 'breeze' ? 1 : 0, 2.6, delta);
      mistFactor = THREE.MathUtils.damp(mistFactor, w === 'mist' ? 1 : 0, 2.6, delta);
      droughtFactor = THREE.MathUtils.damp(droughtFactor, w === 'drought' ? 1 : 0, 2.6, delta);
      ashFactor = THREE.MathUtils.damp(ashFactor, w === 'ash_wind' ? 1 : 0, 2.6, delta);
      sporeFactor = THREE.MathUtils.damp(sporeFactor, w === 'spores' ? 1 : 0, 2.6, delta);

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
      );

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
      layersCtrlRef.current = null;
      cancelAnimationFrame(frameId);
      clearTimeout(frameId);
      document.removeEventListener('visibilitychange', handleVisibility);
      window.removeEventListener('resize', handleResize);
      resizeObserver?.disconnect();
      controls.removeEventListener('start', cancelReset);
      controls.dispose();
      renderer.domElement.removeEventListener('pointerdown', handlePointerDown);
      renderer.domElement.removeEventListener('pointerup', handlePointerUp);
      renderer.domElement.removeEventListener('pointermove', handlePointerMove);
      renderer.domElement.removeEventListener('webglcontextlost', handleContextLost);
      renderer.domElement.removeEventListener('webglcontextrestored', handleContextRestored);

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
