/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  isSoundMuted,
  pauseWeatherAmbientAudio,
  playBellTowerChime,
  playBuildPlotSound,
  playEmergeChime,
  playMilestoneChime,
  playObservatoryToggleSound,
  playRechargeTapSound,
  playRelicTapSound,
  playSubIslandSound,
  playTendSound,
  playUiSteerSound,
  playWeatherTransitionSound,
  toggleSoundMuted,
  unlockAudioContext,
} from './audio/soundscape';
import { AtollCanvas, CanvasFeedbackSignal } from './components/AtollCanvas';
import { AtollHud, HudFeedbackCue } from './components/AtollHud';
import { EcologyDrawer, EcologyTab } from './components/EcologyDrawer';
import { ExitConfirmDialog, ExitedRestingScreen } from './components/ExitScreen';
import { NewIslandModal } from './components/NewIslandModal';
import {
  BIOME_DEFS,
  EXCAVATION_TREASURE_CATALOG,
  getDefaultVillageBuilds,
  getMaxSubIslands,
  getOptionById,
  getVillageBuildLimit,
  LAYER_SLOTS,
  MAX_LAYER,
  MILESTONE_CATALOG,
  resolveOptionForSlot,
  SUB_ISLAND_CATALOG,
  SUB_ISLAND_UNLOCK_MS,
  VILLAGE_BUILD_CATALOG,
} from './game/layerCatalog';
import {
  advanceAppState,
  applySettlementPreset,
  createInitialAppState,
  debugAdvanceHours,
  deleteIslandInApp,
  describeIslandCardSummary,
  getActiveIsland,
  getEffectiveBiome,
  getIslandHealthSummary,
  getLayerGateStatus,
  getNextChargeWaitSeconds,
  getUnlockedPerks,
  getVitalityFactor,
  MAX_SAVED_ISLANDS,
  renameIslandInApp,
  selectUniqueMonument,
  setBranchChoice,
  setPreferredBiome,
  setStartingRelicPosition,
  startNewIslandInApp,
  switchActiveIsland,
  tendIslandWithReport,
  toggleStarryNightFx,
  toggleSubIsland,
  toggleVillageBuild,
  updateActiveIsland,
} from './game/terrariumEngine';
import {
  clearTerrariumState,
  loadTerrariumState,
  saveTerrariumState,
} from './game/terrariumStorage';
import { evaluateWeatherCycle } from './game/weatherCycle';
import type { CameraScaleBand } from './three/cameraFoundation';
import type { CosmicIslandSummary } from './three/cosmicSystem';
import { getTimeInfo } from './three/sky';
import {
  BiomeId,
  LayerSlot,
  RelicPosition,
  StackId,
  SubIslandId,
  TendAction,
  TerrariumAppState,
  TerrariumIslandState,
  TimeInfo,
  VillageBuildId,
  WeatherCyclePhase,
  WeatherState,
} from './types/world';

type ActiveOverlay = 'none' | 'ecology' | 'new_island' | 'preview' | 'exit_confirm';

export default function App() {
  const [appState, setAppState] = useState<TerrariumAppState>(() =>
    loadTerrariumState(Date.now()),
  );

  const [previewLayer, setPreviewLayer] = useState<LayerSlot | null>(null);
  const [previewStack, setPreviewStack] = useState<StackId | null>(null);
  const [previewBiome, setPreviewBiome] = useState<BiomeId | null>(null);
  const [activeOverlay, setActiveOverlay] = useState<ActiveOverlay>('none');
  const [relicMenuOpen, setRelicMenuOpen] = useState<boolean>(false);
  const [hasOpenedRelicOnce, setHasOpenedRelicOnce] = useState<boolean>(false);
  const [isMovingRelic, setIsMovingRelic] = useState<boolean>(false);
  const [ecologyTab, setEcologyTab] = useState<EcologyTab>('layers');
  const [newIslandOrigin, setNewIslandOrigin] = useState<'hud' | 'islands'>('hud');
  const [exitedAtMs, setExitedAtMs] = useState<number | null>(null);
  const [overrideHours, setOverrideHours] = useState<number | null>(null);
  const [overrideWeather, setOverrideWeather] = useState<WeatherState | null>(null);
  const [focusSubIslandId, setFocusSubIslandId] = useState<SubIslandId | null>(null);
  const [resetCameraSignal, setResetCameraSignal] = useState<number>(0);
  const [cameraBand, setCameraBand] = useState<CameraScaleBand>('island');
  const [cosmicZoomSignal, setCosmicZoomSignal] = useState<{
    target: 'cosmic' | 'island';
    seq: number;
  } | null>(null);
  const [bellChimeSignal, setBellChimeSignal] = useState<number>(0);
  const [chronicleMemoryMode, setChronicleMemoryMode] = useState<boolean>(false);
  const [dofEnabled, setDofEnabled] = useState<boolean>(() => {
    if (typeof window === 'undefined') return true;
    try {
      return window.localStorage.getItem('atoll_dof_enabled') !== 'false';
    } catch {
      return true;
    }
  });
  const [timeInfo, setTimeInfo] = useState<TimeInfo>(() => getTimeInfo(null));
  const [nowMs, setNowMs] = useState<number>(() => Date.now());
  const [hudCue, setHudCue] = useState<HudFeedbackCue | null>(null);
  const [canvasFeedback, setCanvasFeedback] = useState<CanvasFeedbackSignal | null>(null);
  const [soundMuted, setSoundMutedState] = useState<boolean>(() => isSoundMuted());
  const [reducedMotion, setReducedMotion] = useState<boolean>(() =>
    typeof window !== 'undefined'
      ? window.matchMedia('(prefers-reduced-motion: reduce)').matches
      : false,
  );

  const overrideHoursRef = useRef(overrideHours);
  overrideHoursRef.current = overrideHours;

  const debugOpen = activeOverlay === 'preview';
  const ecologyOpen = activeOverlay === 'ecology';
  const newIslandOpen = activeOverlay === 'new_island';
  const exitConfirmOpen = activeOverlay === 'exit_confirm';

  const openEcology = useCallback((tab: EcologyTab = 'layers') => {
    setEcologyTab(tab);
    setActiveOverlay('ecology');
  }, []);

  const closeNewIsland = useCallback(() => {
    if (newIslandOrigin === 'islands') {
      setEcologyTab('islands');
      setActiveOverlay('ecology');
    } else {
      setActiveOverlay('none');
    }
  }, [newIslandOrigin]);

  const togglePreview = useCallback(() => {
    setActiveOverlay((prev) => (prev === 'preview' ? 'none' : 'preview'));
  }, []);

  const handleToggleSoundMuted = useCallback(() => {
    setSoundMutedState(toggleSoundMuted());
  }, []);

  const handleToggleDof = useCallback(() => {
    setDofEnabled((prev) => {
      const next = !prev;
      try {
        window.localStorage.setItem('atoll_dof_enabled', String(next));
      } catch {
        // Ignore storage errors
      }
      return next;
    });
  }, []);

  const cosmicZoomSeqRef = useRef(0);
  const triggerCosmicZoom = useCallback((target: 'cosmic' | 'island') => {
    setFocusSubIslandId(null);
    setRelicMenuOpen(false);
    setCosmicZoomSignal({ target, seq: ++cosmicZoomSeqRef.current });
  }, []);

  const cueSeqRef = useRef(0);
  const cueTimerRef = useRef<number | null>(null);
  const appStateRef = useRef(appState);
  appStateRef.current = appState;
  const activeOverlayRef = useRef(activeOverlay);
  activeOverlayRef.current = activeOverlay;
  const relicMenuOpenRef = useRef(relicMenuOpen);
  relicMenuOpenRef.current = relicMenuOpen;

  const activeIsland = getActiveIsland(appState);
  const activeIslandRef = useRef(activeIsland);
  activeIslandRef.current = activeIsland;

  const handleTapRelic = useCallback(() => {
    const relicId = activeIslandRef.current.startingRelic;
    setHasOpenedRelicOnce(true);
    if (activeOverlayRef.current !== 'none') {
      setActiveOverlay('none');
      setRelicMenuOpen(true);
      playRelicTapSound(relicId, true);
      return;
    }
    const nextOpen = !relicMenuOpenRef.current;
    setRelicMenuOpen(nextOpen);
    playRelicTapSound(relicId, nextOpen);
  }, []);

  const handleOpenRelicMenu = useCallback(() => {
    setHasOpenedRelicOnce(true);
    setRelicMenuOpen(true);
    playRelicTapSound(activeIslandRef.current.startingRelic, true);
  }, []);

  const handleCloseRelicMenu = useCallback(() => {
    setRelicMenuOpen(false);
  }, []);

  const emitFeedback = useCallback(
    (
      hud: Omit<HudFeedbackCue, 'seq'>,
      canvas?: Omit<CanvasFeedbackSignal, 'seq'>,
    ) => {
      const seq = ++cueSeqRef.current;
      if (cueTimerRef.current !== null) {
        window.clearTimeout(cueTimerRef.current);
      }
      setHudCue({ ...hud, seq });
      if (canvas) {
        setCanvasFeedback({ ...canvas, seq });
      }
      cueTimerRef.current = window.setTimeout(() => {
        setHudCue((cur) => (cur && cur.seq === seq ? null : cur));
      }, 2700);
    },
    [],
  );

  const handleMoveRelic = useCallback(
    (pos: RelicPosition) => {
      const prev = appStateRef.current;
      const next = updateActiveIsland(prev, (isle) =>
        setStartingRelicPosition(isle, pos.x, pos.z),
      );
      if (next !== prev) {
        saveTerrariumState(next);
        setAppState(next);
      }
      emitFeedback({
        kind: 'steer',
        icon: 'nurture',
        title: 'Relic Placed',
        detail: 'Snapped onto the island',
      });
    },
    [emitFeedback],
  );

  const openNewIsland = useCallback(
    (origin: 'hud' | 'islands' = 'hud') => {
      if (appStateRef.current.islands.length >= MAX_SAVED_ISLANDS) {
        setEcologyTab('islands');
        setActiveOverlay('ecology');
        playUiSteerSound();
        emitFeedback({
          kind: 'steer',
          icon: 'steer',
          title: `Archipelago Full (${MAX_SAVED_ISLANDS}/${MAX_SAVED_ISLANDS})`,
          detail: 'Remove an island in Islands to start a fresh one',
        });
        return;
      }
      setNewIslandOrigin(origin);
      setActiveOverlay('new_island');
    },
    [emitFeedback],
  );

  const handleSwitchIsland = useCallback(
    (islandId: string) => {
      const now = Date.now();
      const prev = appStateRef.current;
      const next = switchActiveIsland(prev, islandId, now);
      if (next !== prev) {
        saveTerrariumState(next);
        setAppState(next);
      }
      const arrived = getActiveIsland(next);
      const summary = describeIslandCardSummary(
        arrived,
        now,
        next.archipelagoMilestones,
      );
      setPreviewLayer(null);
      setPreviewStack(null);
      setPreviewBiome(null);
      setOverrideWeather(null);
      setFocusSubIslandId(null);
      setRelicMenuOpen(false);
      playUiSteerSound();
      emitFeedback(
        {
          kind: 'biome',
          icon: 'biome',
          title: `Visiting · ${arrived.islandName}`,
          detail: `Layer ${arrived.unlockedLayer}/10 · ${summary.biomeLabel} · ${summary.charges}/${summary.maxCharges} tends`,
        },
        { kind: 'biome', slot: arrived.unlockedLayer, biomeId: summary.effectiveBiome },
      );
    },
    [emitFeedback],
  );

  const handleStepIsland = useCallback(
    (dir: -1 | 1) => {
      const prev = appStateRef.current;
      if (prev.islands.length <= 1) return;
      const idx = prev.islands.findIndex((i) => i.islandId === prev.activeIslandId);
      const cur = idx >= 0 ? idx : 0;
      const nextIdx = (cur + dir + prev.islands.length) % prev.islands.length;
      const target = prev.islands[nextIdx];
      if (target && target.islandId !== prev.activeIslandId) {
        handleSwitchIsland(target.islandId);
      }
    },
    [handleSwitchIsland],
  );

  const handleRenameIsland = useCallback(
    (islandId: string, nextName: string) => {
      const prev = appStateRef.current;
      const next = renameIslandInApp(prev, islandId, nextName);
      if (next !== prev) {
        saveTerrariumState(next);
        setAppState(next);
        playUiSteerSound();
        emitFeedback({
          kind: 'steer',
          icon: 'steer',
          title: 'Island Renamed',
          detail: nextName.trim().slice(0, 28),
        });
      }
    },
    [emitFeedback],
  );

  useEffect(() => {
    return () => {
      if (cueTimerRef.current !== null) {
        window.clearTimeout(cueTimerRef.current);
      }
    };
  }, []);

  useEffect(() => {
    const wakeAudio = () => {
      unlockAudioContext();
    };
    window.addEventListener('pointerdown', wakeAudio, { passive: true });
    window.addEventListener('keydown', wakeAudio, { passive: true });
    return () => {
      window.removeEventListener('pointerdown', wakeAudio);
      window.removeEventListener('keydown', wakeAudio);
    };
  }, []);

  const announceMilestoneOrAdvance = useCallback(
    (
      prevIsle: TerrariumIslandState,
      nextIsle: TerrariumIslandState,
      prevMilestones?: readonly string[],
      nextMilestones?: readonly string[],
    ): boolean => {
      if (nextIsle.unlockedLayer > prevIsle.unlockedLayer) {
        const slot = nextIsle.unlockedLayer;
        const opt = getOptionById(nextIsle.selectedOptions[slot]);
        if (slot === 3 && nextIsle.biomeId) {
          const biomeName = BIOME_DEFS[nextIsle.biomeId].name;
          playEmergeChime(3, true);
          emitFeedback(
            {
              kind: 'biome',
              icon: 'biome',
              title: `Layer 3 Biome · ${biomeName}`,
              detail: opt?.subtitle ?? 'Biome fork established',
            },
            { kind: 'biome', slot: 3, biomeId: nextIsle.biomeId },
          );
        } else {
          const slotMeta = LAYER_SLOTS[slot - 1];
          playEmergeChime(slot, false);
          emitFeedback(
            {
              kind: 'emerge',
              icon: 'emerge',
              title: `Layer ${slot} Emerged · ${opt?.title ?? slotMeta.name}`,
              detail: slotMeta.visualSign,
            },
            { kind: 'emerge', slot },
          );
        }
        return true;
      }

      if (
        (prevIsle.maxLayerThrivingMs ?? 0) < SUB_ISLAND_UNLOCK_MS &&
        (nextIsle.maxLayerThrivingMs ?? 0) >= SUB_ISLAND_UNLOCK_MS
      ) {
        playSubIslandSound('unlock');
        emitFeedback(
          {
            kind: 'milestone',
            icon: 'milestone',
            title: 'Sub-Islands Awakened',
            detail: 'Thrived 2 days at Layer 10 — grow spectacle islets in Guide',
          },
          { kind: 'milestone', biomeId: nextIsle.biomeId },
        );
        return true;
      }

      if (nextIsle.discoveredMilestones.length > prevIsle.discoveredMilestones.length) {
        const prevSet = new Set(prevIsle.discoveredMilestones);
        const newId = nextIsle.discoveredMilestones.find((id) => !prevSet.has(id));
        const def = MILESTONE_CATALOG.find((m) => m.id === newId);
        if (def) {
          const prevPerks = prevMilestones ? getUnlockedPerks(prevMilestones) : [];
          const nextPerks = nextMilestones ? getUnlockedPerks(nextMilestones) : [];
          const unlockedNewPerk =
            nextPerks.length > prevPerks.length
              ? nextPerks[nextPerks.length - 1]
              : null;
          const isFirstAcrossArchipelago =
            prevMilestones !== undefined &&
            nextMilestones !== undefined &&
            !prevMilestones.includes(def.id) &&
            nextMilestones.includes(def.id);

          playMilestoneChime();
          emitFeedback(
            {
              kind: 'milestone',
              icon: 'milestone',
              title: `Discovery · ${def.title}`,
              detail: unlockedNewPerk
                ? `Archipelago Perk Awakened: ${unlockedNewPerk.title} (${nextMilestones!.length}/${MILESTONE_CATALOG.length})`
                : isFirstAcrossArchipelago
                  ? `${def.subtitle} · Shared Ledger ${nextMilestones!.length}/${MILESTONE_CATALOG.length}`
                  : def.subtitle,
            },
            { kind: 'milestone', biomeId: def.biomeId },
          );
          return true;
        }
      }
      if (
        (nextIsle.excavationState?.revealedIds.length ?? 0) >
        (prevIsle.excavationState?.revealedIds.length ?? 0)
      ) {
        const prevRevealed = new Set(prevIsle.excavationState?.revealedIds ?? []);
        const newFindId = nextIsle.excavationState?.revealedIds.find(
          (id) => !prevRevealed.has(id),
        );
        const def = EXCAVATION_TREASURE_CATALOG.find((t) => t.id === newFindId);
        if (def) {
          playSubIslandSound('relic');
          emitFeedback(
            {
              kind: 'milestone',
              icon: 'milestone',
              title: `Half-Buried Find · ${def.name}`,
              detail: def.detail,
            },
            { kind: 'steer', slot: 10 },
          );
          return true;
        }
      }
      return false;
    },
    [emitFeedback],
  );

  const handleConfirmExit = useCallback(() => {
    const now = Date.now();
    const next = advanceAppState(appStateRef.current, now, overrideHoursRef.current);
    saveTerrariumState(next);
    setAppState(next);
    setNowMs(now);
    setHudCue(null);
    setRelicMenuOpen(false);
    setActiveOverlay('none');
    setExitedAtMs(now);
  }, []);

  const handleResume = useCallback(() => {
    const now = Date.now();
    const prev = appStateRef.current;
    const next = advanceAppState(prev, now, overrideHours);
    saveTerrariumState(next);
    setAppState(next);
    setNowMs(now);
    setExitedAtMs(null);
    setTimeInfo(getTimeInfo(overrideHours));
  }, [overrideHours]);

  useEffect(() => {
    if (exitedAtMs !== null) return;

    const syncTime = () => {
      if (typeof document !== 'undefined' && document.hidden) return;
      const now = Date.now();
      setNowMs(now);
      const prev = appStateRef.current;
      const next = advanceAppState(prev, now, overrideHoursRef.current);
      if (next !== prev) {
        const prevIsle = getActiveIsland(prev);
        const nextIsle = getActiveIsland(next);
        saveTerrariumState(next);
        setAppState(next);
        announceMilestoneOrAdvance(
          prevIsle,
          nextIsle,
          prev.archipelagoMilestones,
          next.archipelagoMilestones,
        );
      }
    };

    const interval = window.setInterval(syncTime, 1500);
    document.addEventListener('visibilitychange', syncTime);
    return () => {
      window.clearInterval(interval);
      document.removeEventListener('visibilitychange', syncTime);
    };
  }, [announceMilestoneOrAdvance, exitedAtMs]);

  useEffect(() => {
    const flushState = () => {
      const next = advanceAppState(appStateRef.current, Date.now());
      saveTerrariumState(next);
    };
    window.addEventListener('pagehide', flushState);
    window.addEventListener('beforeunload', flushState);
    return () => {
      window.removeEventListener('pagehide', flushState);
      window.removeEventListener('beforeunload', flushState);
    };
  }, []);

  useEffect(() => {
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    const onChange = (e: MediaQueryListEvent) => setReducedMotion(e.matches);
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);

  const handleTimeUpdate = useCallback((info: TimeInfo) => {
    setTimeInfo((prev) => {
      if (
        prev.formattedTime === info.formattedTime &&
        prev.phase === info.phase &&
        Math.abs(prev.nightAmount - info.nightAmount) < 0.01
      ) {
        return prev;
      }
      return info;
    });
  }, []);

  const handleTend = useCallback(
    (action: TendAction) => {
      const now = Date.now();
      setNowMs(now);
      const prev = appStateRef.current;
      const prevIsle = getActiveIsland(prev);
      const report = tendIslandWithReport(
        prevIsle,
        action,
        now,
        prev.archipelagoMilestones,
        overrideHoursRef.current,
      );
      const next = updateActiveIsland(prev, () => report.island);
      const nextIsle = getActiveIsland(next);

      saveTerrariumState(next);
      setAppState(next);
      setPreviewLayer(null);

      if (!report.spentCharge) {
        playRechargeTapSound();
        emitFeedback({
          kind: 'tend',
          icon: 'steer',
          title: report.cueTitle,
          detail: report.cueDetail,
        });
        return;
      }

      if (!announceMilestoneOrAdvance(
        prevIsle,
        nextIsle,
        prev.archipelagoMilestones,
        next.archipelagoMilestones,
      )) {
        playTendSound(action);
        const developingSlot = (
          nextIsle.unlockedLayer < MAX_LAYER ? nextIsle.unlockedLayer + 1 : MAX_LAYER
        ) as LayerSlot;
        emitFeedback(
          {
            kind: 'tend',
            icon: action,
            title: report.cueTitle,
            detail: report.cueDetail,
          },
          { kind: 'tend', action, slot: developingSlot },
        );
      }
    },
    [announceMilestoneOrAdvance, emitFeedback],
  );

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (exitedAtMs !== null) return;

      if (e.key === 'Escape') {
        e.preventDefault();
        if (activeOverlay === 'ecology' || activeOverlay === 'preview' || activeOverlay === 'exit_confirm') {
          setActiveOverlay('none');
        } else if (activeOverlay === 'new_island') {
          closeNewIsland();
        } else if (relicMenuOpen) {
          setRelicMenuOpen(false);
        } else {
          setActiveOverlay('exit_confirm');
        }
        return;
      }

      if (e.metaKey || e.ctrlKey || e.altKey) return;
      const target = e.target as HTMLElement | null;
      const inInput =
        target?.tagName === 'INPUT' ||
        target?.tagName === 'TEXTAREA' ||
        target?.tagName === 'SELECT' ||
        target?.isContentEditable;
      if (inInput) return;

      const k = e.key.toLowerCase();
      if (activeOverlay === 'none' || activeOverlay === 'preview') {
        if (k === 'd') {
          togglePreview();
          return;
        }
        if (k === 'v') {
          handleToggleSoundMuted();
          return;
        }
        if (k === 'c') {
          triggerCosmicZoom(cameraBand === 'cosmic' ? 'island' : 'cosmic');
          return;
        }
      }

      if (activeOverlay === 'none') {
        if (k === 'm') {
          handleTend('moisture');
        } else if (k === 's') {
          handleTend('shelter');
        } else if (k === 'f') {
          handleTend('soil');
        } else if (k === 'n') {
          handleTend('nurture');
        } else if (k === 'g') {
          openEcology('layers');
        } else if (k === '[') {
          handleStepIsland(-1);
        } else if (k === ']') {
          handleStepIsland(1);
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    activeOverlay,
    cameraBand,
    closeNewIsland,
    exitedAtMs,
    handleStepIsland,
    handleTend,
    handleToggleSoundMuted,
    openEcology,
    relicMenuOpen,
    togglePreview,
    triggerCosmicZoom,
  ]);

  const handleChooseBranch = useCallback(
    (slot: LayerSlot, optionId: string) => {
      const prev = appStateRef.current;
      const prevIsle = getActiveIsland(prev);
      const next = updateActiveIsland(prev, (isle) => setBranchChoice(isle, slot, optionId));
      if (next !== prev) {
        saveTerrariumState(next);
        setAppState(next);
      }
      const opt = getOptionById(optionId);
      if (opt) {
        playUiSteerSound();
        const label = opt.biomeForkId ? BIOME_DEFS[opt.biomeForkId].name : opt.title;
        const reshapedNow = slot <= prevIsle.unlockedLayer;
        emitFeedback(
          {
            kind: 'steer',
            icon: 'steer',
            title:
              slot === 3
                ? `Biome Steered · ${label}`
                : reshapedNow
                  ? `Shaped Layer ${slot} · ${label}`
                  : `Steered Layer ${slot} · ${label}`,
            detail:
              slot === 3
                ? opt.leansToward ?? 'Sets Layer 3 biome fork'
                : opt.leansToward ?? opt.subtitle,
          },
          { kind: 'steer', slot, biomeId: opt.biomeForkId ?? null },
        );
      }
    },
    [emitFeedback],
  );

  const handleToggleVillageBuild = useCallback(
    (buildId: VillageBuildId) => {
      const prev = appStateRef.current;
      const prevIsle = getActiveIsland(prev);
      const res = toggleVillageBuild(prevIsle, buildId);
      const def = VILLAGE_BUILD_CATALOG.find((b) => b.id === buildId);
      if (res.island !== prevIsle) {
        const next = updateActiveIsland(prev, () => res.island);
        saveTerrariumState(next);
        setAppState(next);
      }
      if (res.status === 'limit_reached') {
        const cap = getVillageBuildLimit(res.island.villageBuilds);
        playBuildPlotSound('limit');
        emitFeedback({
          kind: 'tend',
          icon: 'steer',
          title: `Build Limit Reached (${cap}/${cap})`,
          detail: 'Remove a village building to place another',
        });
      } else if ((res.status === 'added' || res.status === 'removed') && def) {
        const cap = getVillageBuildLimit(res.island.villageBuilds);
        playBuildPlotSound(res.status === 'added' ? 'add' : 'remove');
        emitFeedback(
          {
            kind: 'steer',
            icon: 'steer',
            title: `${res.status === 'added' ? 'Built' : 'Removed'} · ${def.name}`,
            detail: `${res.island.villageBuilds.length}/${cap} village plots used`,
          },
          { kind: 'steer', slot: 9 },
        );
      }
    },
    [emitFeedback],
  );

  const handleApplySettlementPreset = useCallback(
    (settlementOptionId: string) => {
      const prev = appStateRef.current;
      const next = updateActiveIsland(prev, (isle) =>
        applySettlementPreset(isle, settlementOptionId),
      );
      if (next !== prev) {
        saveTerrariumState(next);
        setAppState(next);
      }
      const nextIsle = getActiveIsland(next);
      const opt = getOptionById(settlementOptionId);
      if (opt) {
        const cap = getVillageBuildLimit(nextIsle.villageBuilds);
        playBuildPlotSound('add');
        emitFeedback(
          {
            kind: 'steer',
            icon: 'steer',
            title: `Village Set · ${opt.title}`,
            detail: `${nextIsle.villageBuilds.length}/${cap} village plots arranged`,
          },
          { kind: 'steer', slot: 9 },
        );
      }
    },
    [emitFeedback],
  );

  const handleSelectUniqueMonument = useCallback(
    (optionId: string) => {
      const prev = appStateRef.current;
      const now = Date.now();
      const next = updateActiveIsland(prev, (isle) => selectUniqueMonument(isle, optionId, now));
      if (next !== prev) {
        saveTerrariumState(next);
        setAppState(next);
      }
      const opt = getOptionById(optionId);
      const nextIsle = getActiveIsland(next);
      setFocusSubIslandId((cur) =>
        cur && !nextIsle.grownSubIslands.includes(cur) ? null : cur,
      );
      if (opt) {
        if (nextIsle.unlockedLayer >= 10) {
          playEmergeChime(10, false);
        } else {
          playUiSteerSound();
        }
        emitFeedback(
          {
            kind: 'steer',
            icon: nextIsle.unlockedLayer >= 10 ? 'emerge' : 'steer',
            title:
              nextIsle.unlockedLayer >= 10
                ? `Unique Landmark · ${opt.title}`
                : `Queued Layer 10 · ${opt.title}`,
            detail: opt.subtitle,
          },
          { kind: nextIsle.unlockedLayer >= 10 ? 'emerge' : 'steer', slot: 10 },
        );
      }
    },
    [emitFeedback],
  );

  const handleToggleStarryNightFx = useCallback(() => {
    const prev = appStateRef.current;
    const prevIsle = getActiveIsland(prev);
    if (
      prevIsle.unlockedLayer < 10 ||
      prevIsle.selectedOptions[10] !== 'legacy_stone_observatory'
    ) {
      return;
    }
    const next = updateActiveIsland(prev, toggleStarryNightFx);
    if (next !== prev) {
      saveTerrariumState(next);
      setAppState(next);
      const nextIsle = getActiveIsland(next);
      playObservatoryToggleSound(nextIsle.starryNightFx);
      emitFeedback(
        {
          kind: 'biome',
          icon: 'nurture',
          title: nextIsle.starryNightFx ? 'Starry Night FX · On' : 'Starry Night FX · Off',
          detail: nextIsle.starryNightFx
            ? 'Deep cosmic sky and floating islets aligned'
            : 'Returned to natural twilight & day sky',
        },
        { kind: 'steer', slot: 10 },
      );
    }
  }, [emitFeedback]);

  const handleToggleSubIsland = useCallback(
    (subId: SubIslandId) => {
      const now = Date.now();
      const prev = appStateRef.current;
      const prevIsle = getActiveIsland(prev);
      const res = toggleSubIsland(prevIsle, subId, now);
      const def = SUB_ISLAND_CATALOG.find((s) => s.id === subId);

      if (res.island !== prevIsle) {
        const next = updateActiveIsland(prev, () => res.island);
        saveTerrariumState(next);
        setAppState(next);
      }

      const maxSubIslands = getMaxSubIslands(res.island);
      if (res.status === 'limit_reached') {
        playBuildPlotSound('limit');
        emitFeedback({
          kind: 'tend',
          icon: 'steer',
          title: `Sub-Island Limit (${maxSubIslands}/${maxSubIslands})`,
          detail:
            maxSubIslands < 4
              ? 'Remove an islet or build the Observatory to host 4'
              : 'Remove a companion islet to grow another',
        });
      } else if (res.status === 'added' && def) {
        playSubIslandSound('grow');
        setFocusSubIslandId(subId);
        emitFeedback({
          kind: 'emerge',
          icon: 'emerge',
          title: `Grew Sub-Island · ${def.name}`,
          detail: 'Tap islet or use Zoom to inspect closely',
        });
      } else if (res.status === 'removed' && def) {
        playSubIslandSound('remove');
        setFocusSubIslandId((cur) => (cur === subId ? null : cur));
        emitFeedback({
          kind: 'steer',
          icon: 'steer',
          title: `Removed · ${def.name}`,
          detail: `${res.island.grownSubIslands.length}/${maxSubIslands} companion islets active`,
        });
      }
    },
    [emitFeedback],
  );

  const handleInteractSubIsland = useCallback(
    (subId: SubIslandId) => {
      const def = SUB_ISLAND_CATALOG.find((s) => s.id === subId);
      setFocusSubIslandId(subId);
      if (subId === 'luminescent_relic' || subId === 'astral_geode') {
        playSubIslandSound('relic');
      } else {
        playSubIslandSound('interact');
      }
      if (def) {
        const detail =
          subId === 'luminescent_relic'
            ? 'Ancient monolith runes illuminated'
            : subId === 'astral_geode'
              ? 'Floating crystal prisms resonated'
              : subId === 'lava_caldera'
                ? 'Embers flared around the cinder drake'
                : 'Impossible loop surge quickened';
        emitFeedback({
          kind: 'biome',
          icon: 'nurture',
          title: def.name,
          detail,
        });
      }
    },
    [emitFeedback],
  );

  const handleCreateIsland = useCallback(
    (params: {
      stackId: StackId;
      preferredBiome: BiomeId | null;
      foundationId?: string;
      name?: string;
    }) => {
      const now = Date.now();
      setAppState((prev) => {
        const next = startNewIslandInApp(prev, params, now);
        saveTerrariumState(next);
        return next;
      });
      setPreviewLayer(null);
      setPreviewStack(null);
      setPreviewBiome(null);
      setOverrideWeather(null);
      setFocusSubIslandId(null);
      setRelicMenuOpen(false);
      playEmergeChime(1, false);
      const foundationTitle = getOptionById(params.foundationId)?.title;
      emitFeedback(
        {
          kind: 'steer',
          icon: 'steer',
          title: 'New Island Started',
          detail: params.preferredBiome
            ? `${BIOME_DEFS[params.preferredBiome].name}${foundationTitle ? ` · ${foundationTitle}` : ''}`
            : foundationTitle
              ? `${foundationTitle} · Natural emergence`
              : 'Natural biome emergence',
        },
        { kind: 'emerge', slot: 1 },
      );
    },
    [emitFeedback],
  );

  const handleDeleteIsland = useCallback(
    (islandId: string) => {
      const now = Date.now();
      const prev = appStateRef.current;
      const target = prev.islands.find((i) => i.islandId === islandId);
      if (!target) return;

      const wasActive = prev.activeIslandId === islandId;
      const wasLast = prev.islands.length <= 1;
      const next = deleteIslandInApp(prev, islandId, now);
      saveTerrariumState(next);
      setAppState(next);

      if (wasActive || wasLast) {
        setPreviewLayer(null);
        setPreviewStack(null);
        setPreviewBiome(null);
        setOverrideWeather(null);
        setFocusSubIslandId(null);
        setRelicMenuOpen(false);
      }

      const nextActive = getActiveIsland(next);
      emitFeedback(
        wasLast
          ? {
              kind: 'steer',
              icon: 'emerge',
              title: `Removed ${target.islandName}`,
              detail: `Started fresh ${nextActive.islandName}`,
            }
          : {
              kind: 'steer',
              icon: 'steer',
              title: `Deleted ${target.islandName}`,
              detail: wasActive
                ? `Switched to ${nextActive.islandName}`
                : `${next.islands.length} island${next.islands.length === 1 ? '' : 's'} left`,
            },
        wasActive || wasLast ? { kind: 'emerge', slot: nextActive.unlockedLayer } : undefined,
      );
    },
    [emitFeedback],
  );

  const handleSetPreferredBiome = useCallback(
    (biomeId: BiomeId | null) => {
      setAppState((prev) => {
        const next = updateActiveIsland(prev, (isle) => setPreferredBiome(isle, biomeId));
        saveTerrariumState(next);
        return next;
      });
      playUiSteerSound();
      emitFeedback(
        {
          kind: 'steer',
          icon: 'steer',
          title: biomeId ? `Biome Fork · ${BIOME_DEFS[biomeId].name}` : 'Biome Fork · Natural',
          detail: 'Guides Layer 3 emergence',
        },
        { kind: 'steer', slot: 3, biomeId },
      );
    },
    [emitFeedback],
  );

  const handleSimulateHours = useCallback(
    (hours: number) => {
      const now = Date.now();
      setNowMs(now);
      const prev = appStateRef.current;
      const prevIsle = getActiveIsland(prev);
      const next = updateActiveIsland(prev, (isle) =>
        debugAdvanceHours(isle, hours, now, prev.archipelagoMilestones, overrideHoursRef.current),
      );
      const nextIsle = getActiveIsland(next);
      saveTerrariumState(next);
      setAppState(next);
      setPreviewLayer(null);
      if (!announceMilestoneOrAdvance(
        prevIsle,
        nextIsle,
        prev.archipelagoMilestones,
        next.archipelagoMilestones,
      )) {
        const gate = getLayerGateStatus(nextIsle, now);
        if (gate.blockedByThreshold) {
          emitFeedback({
            kind: 'tend',
            icon: 'steer',
            title: `Layer ${gate.nextSlot} Gate Waiting`,
            detail: gate.summaryText,
          });
        }
      }
    },
    [announceMilestoneOrAdvance, emitFeedback],
  );

  const handleResetAll = useCallback(() => {
    clearTerrariumState();
    const now = Date.now();
    const fresh = createInitialAppState(now);
    saveTerrariumState(fresh);
    setAppState(fresh);
    setNowMs(now);
    setPreviewLayer(null);
    setPreviewStack(null);
    setPreviewBiome(null);
    setOverrideWeather(null);
    setFocusSubIslandId(null);
    setRelicMenuOpen(false);
    setHudCue(null);
  }, []);

  const displayLayer: LayerSlot = previewLayer ?? activeIsland.unlockedLayer;
  const displayStack: StackId = previewStack ?? activeIsland.stackId;
  const displayBiomeId: BiomeId | null = useMemo(() => {
    if (previewBiome) return previewBiome;
    if (displayLayer >= 3) {
      return activeIsland.biomeId ?? getEffectiveBiome(activeIsland);
    }
    return null;
  }, [previewBiome, displayLayer, activeIsland]);

  const displayOptions = useMemo(() => {
    const hasPreviewOverrides =
      previewStack !== null ||
      previewBiome !== null ||
      (previewLayer !== null && previewLayer > activeIsland.unlockedLayer);

    if (!hasPreviewOverrides) {
      return activeIsland.selectedOptions;
    }

    const simulated: Partial<Record<LayerSlot, string>> = {};
    let resolvedBiome: BiomeId | null = previewBiome ?? activeIsland.biomeId;
    for (let s = 1; s <= displayLayer; s++) {
      const slot = s as LayerSlot;
      if (!previewStack && !previewBiome && activeIsland.selectedOptions[slot]) {
        simulated[slot] = activeIsland.selectedOptions[slot];
        continue;
      }
      const chosen = resolveOptionForSlot(
        slot,
        displayStack,
        resolvedBiome,
        previewBiome ?? activeIsland.preferredBiome,
        activeIsland.conditions,
        simulated,
        activeIsland.seed,
        !previewStack && !previewBiome ? activeIsland.queuedBranchChoices[slot] : undefined,
      );
      simulated[slot] = chosen.id;
      if (slot === 3 && chosen.biomeForkId) {
        resolvedBiome = chosen.biomeForkId;
      }
    }
    return simulated;
  }, [previewStack, previewBiome, previewLayer, displayLayer, displayStack, activeIsland]);

  const displayVillageBuilds = useMemo<readonly VillageBuildId[]>(() => {
    if (displayLayer < 9) return [];
    const hasPreviewOverrides =
      previewStack !== null ||
      previewBiome !== null ||
      (previewLayer !== null && previewLayer > activeIsland.unlockedLayer);

    if (!hasPreviewOverrides && activeIsland.unlockedLayer >= 9) {
      return activeIsland.villageBuilds;
    }
    return getDefaultVillageBuilds(displayOptions[9], activeIsland.seed);
  }, [displayLayer, previewStack, previewBiome, previewLayer, activeIsland, displayOptions]);

  const weatherCycleSample = useMemo(
    () =>
      evaluateWeatherCycle({
        conditions: activeIsland.conditions,
        biomeId: displayBiomeId ?? activeIsland.biomeId,
        nowMs,
        seed: activeIsland.seed,
        weatherBoostUntilMs: activeIsland.weatherBoostUntilMs,
        recoveryUntilMs: activeIsland.recoveryUntilMs,
        weatherClockOffsetMs: activeIsland.weatherClockOffsetMs ?? 0,
        overrideWeather,
      }),
    [
      activeIsland.conditions,
      activeIsland.biomeId,
      activeIsland.seed,
      activeIsland.weatherBoostUntilMs,
      activeIsland.recoveryUntilMs,
      activeIsland.weatherClockOffsetMs,
      displayBiomeId,
      nowMs,
      overrideWeather,
    ],
  );

  const activeWeather = weatherCycleSample.weather;
  const lastTrackedWeatherRef = useRef<{
    islandId: string;
    phase: WeatherCyclePhase;
  } | null>(null);

  useEffect(() => {
    if (exitedAtMs !== null) {
      pauseWeatherAmbientAudio();
      lastTrackedWeatherRef.current = null;
      return;
    }

    const prev = lastTrackedWeatherRef.current;
    const nextPhase = weatherCycleSample.phase;
    if (!prev || prev.islandId !== activeIsland.islandId) {
      lastTrackedWeatherRef.current = {
        islandId: activeIsland.islandId,
        phase: nextPhase,
      };
      return;
    }

    if (prev.phase !== nextPhase) {
      lastTrackedWeatherRef.current = {
        islandId: activeIsland.islandId,
        phase: nextPhase,
      };
      playWeatherTransitionSound(nextPhase);

      // Gentle non-blocking whisper when weather shifts (never overrides higher-priority emergence/milestone cues)
      setHudCue((cur) => {
        if (cur && (cur.kind === 'emerge' || cur.kind === 'biome' || cur.kind === 'milestone' || cur.kind === 'tend')) {
          return cur;
        }
        const seq = ++cueSeqRef.current;
        if (cueTimerRef.current !== null) {
          window.clearTimeout(cueTimerRef.current);
        }
        cueTimerRef.current = window.setTimeout(() => {
          setHudCue((latest) => (latest && latest.seq === seq ? null : latest));
        }, 2700);
        if (nextPhase === 'light_rain') {
          return {
            seq,
            kind: 'weather',
            icon: 'weather_rain',
            title: 'Light Rain',
            detail: 'Soft drizzle settling over the island',
          };
        }
        if (nextPhase === 'misty') {
          return {
            seq,
            kind: 'weather',
            icon: 'weather_mist',
            title: weatherCycleSample.label,
            detail: 'Cool coastal haze drifting along the rim',
          };
        }
        return {
          seq,
          kind: 'weather',
          icon: 'weather_sun',
          title: weatherCycleSample.label,
          detail: 'Warm daylight clearing across the canopy',
        };
      });
    }
  }, [activeIsland.islandId, exitedAtMs, weatherCycleSample.label, weatherCycleSample.phase]);

  const observatoryStarryActive =
    displayLayer >= 10 &&
    displayOptions[10] === 'legacy_stone_observatory' &&
    activeIsland.starryNightFx;
  const isDarkSky =
    cameraBand === 'cosmic' ||
    observatoryStarryActive ||
    timeInfo.nightAmount > 0.42 ||
    activeWeather === 'rain' ||
    activeWeather === 'ash_wind';
  const gateStatus = getLayerGateStatus(activeIsland, nowMs);
  const vitalityFactor = getVitalityFactor(activeIsland, nowMs, appState.archipelagoMilestones);
  const unlockedPerks = getUnlockedPerks(appState.archipelagoMilestones);

  // Bell Tower hourly gentle ambient chime & belfry swing
  const hasCarillonLandmark =
    displayLayer >= 10 && displayOptions[10] === 'legacy_bell_tower';
  const hasBellTowerActive =
    (displayLayer >= 9 && displayVillageBuilds.includes('bell_tower')) ||
    hasCarillonLandmark;
  const lastBellHourRef = useRef<{ islandId: string; hour: number } | null>(null);
  const wholeHourNow = Math.floor(timeInfo.hoursFloat);

  useEffect(() => {
    if (exitedAtMs !== null) {
      lastBellHourRef.current = null;
      return;
    }
    const prev = lastBellHourRef.current;
    if (!prev || prev.islandId !== activeIsland.islandId) {
      lastBellHourRef.current = { islandId: activeIsland.islandId, hour: wholeHourNow };
      return;
    }
    if (prev.hour !== wholeHourNow) {
      lastBellHourRef.current = { islandId: activeIsland.islandId, hour: wholeHourNow };
      if (hasBellTowerActive) {
        const chimes = wholeHourNow % 12 === 0 ? 3 : wholeHourNow % 3 === 0 ? 2 : 1;
        playBellTowerChime(chimes, hasCarillonLandmark);
        setBellChimeSignal((n) => n + 1);
        setHudCue((cur) => {
          if (cur && (cur.kind === 'emerge' || cur.kind === 'biome' || cur.kind === 'milestone')) {
            return cur;
          }
          const seq = ++cueSeqRef.current;
          if (cueTimerRef.current !== null) {
            window.clearTimeout(cueTimerRef.current);
          }
          cueTimerRef.current = window.setTimeout(() => {
            setHudCue((latest) => (latest && latest.seq === seq ? null : latest));
          }, 2700);
          return {
            seq,
            kind: 'steer',
            icon: 'nurture',
            title: hasCarillonLandmark ? 'Carillon Chimes' : 'Bell Tower Chimes',
            detail: 'Soft belfry tones mark the turning hour',
          };
        });
      }
    }
  }, [activeIsland.islandId, exitedAtMs, hasBellTowerActive, hasCarillonLandmark, wholeHourNow]);

  const cosmicIslands = useMemo<CosmicIslandSummary[]>(
    () =>
      appState.islands.map((isle) => ({
        islandId: isle.islandId,
        islandName: isle.islandName,
        seed: isle.seed,
        stackId: isle.stackId,
        biomeId: isle.biomeId,
        effectiveBiomeId: getEffectiveBiome(isle),
        unlockedLayer: isle.unlockedLayer,
        startingRelic: isle.startingRelic,
        healthLabel: getIslandHealthSummary(isle, nowMs).label,
      })),
    [appState.islands, nowMs],
  );

  const handleFocusObservatorySatellite = useCallback(
    (label: string) => {
      emitFeedback({
        kind: 'steer',
        icon: 'nurture',
        title: `Observatory Orbit · ${label}`,
        detail: 'Pinch or scroll to orbit · Reset View to recenter',
      });
    },
    [emitFeedback],
  );

  const effectiveFocusSubIslandId =
    displayLayer >= 10 &&
    focusSubIslandId !== null &&
    activeIsland.grownSubIslands.includes(focusSubIslandId)
      ? focusSubIslandId
      : null;

  return (
    <main className="relative w-full h-full overflow-hidden bg-slate-200">
      {exitedAtMs !== null ? (
        <ExitedRestingScreen
          isDarkSky={isDarkSky}
          island={activeIsland}
          islandCount={appState.islands.length}
          exitedAtMs={exitedAtMs}
          onResume={handleResume}
        />
      ) : (
        <>
          <AtollCanvas
            layer={displayLayer}
            selectedOptions={displayOptions}
            startingRelic={activeIsland.startingRelic}
            relicPosition={activeIsland.relicPosition}
            relicMenuOpen={relicMenuOpen && activeOverlay === 'none'}
            villageBuilds={displayVillageBuilds}
            starryNightFx={activeIsland.starryNightFx}
            grownSubIslands={activeIsland.grownSubIslands}
            revealedExcavationIds={activeIsland.excavationState?.revealedIds ?? []}
            focusSubIslandId={effectiveFocusSubIslandId}
            biomeId={displayBiomeId}
            weather={activeWeather}
            overrideWeather={overrideWeather}
            conditions={activeIsland.conditions}
            islandSeed={activeIsland.seed}
            islands={cosmicIslands}
            activeIslandId={activeIsland.islandId}
            weatherBoostUntilMs={activeIsland.weatherBoostUntilMs}
            recoveryUntilMs={activeIsland.recoveryUntilMs}
            weatherClockOffsetMs={activeIsland.weatherClockOffsetMs ?? 0}
            vitalityFactor={vitalityFactor}
            overrideHours={overrideHours}
            reducedMotion={reducedMotion}
            dofEnabled={dofEnabled}
            bellChimeSignal={bellChimeSignal}
            resetCameraSignal={resetCameraSignal}
            cosmicZoomSignal={cosmicZoomSignal}
            feedbackSignal={canvasFeedback}
            onTimeUpdate={handleTimeUpdate}
            onTapRelic={handleTapRelic}
            onMoveRelic={handleMoveRelic}
            onRelicDragStateChange={setIsMovingRelic}
            onTapObservatory={handleToggleStarryNightFx}
            onFocusObservatorySatellite={handleFocusObservatorySatellite}
            onInteractSubIsland={handleInteractSubIsland}
            onSwitchIslandFromCosmos={handleSwitchIsland}
            onCameraBandChange={setCameraBand}
          />
          <AtollHud
            island={activeIsland}
            islandIndex={Math.max(
              1,
              appState.islands.findIndex((i) => i.islandId === activeIsland.islandId) + 1,
            )}
            islandCount={appState.islands.length}
            archipelagoMilestones={appState.archipelagoMilestones}
            gateStatus={gateStatus}
            nowMs={nowMs}
            hasOpenModal={activeOverlay !== 'none' && activeOverlay !== 'preview'}
            relicMenuOpen={relicMenuOpen}
            movingRelic={isMovingRelic}
            showRelicHint={!hasOpenedRelicOnce && !relicMenuOpen && activeOverlay === 'none'}
            onOpenRelicMenu={handleOpenRelicMenu}
            onCloseRelicMenu={handleCloseRelicMenu}
            displayLayer={displayLayer}
            displayBiomeId={displayBiomeId}
            displayOptions={displayOptions}
            villageBuilds={displayVillageBuilds}
            starryNightFx={activeIsland.starryNightFx}
            focusSubIslandId={effectiveFocusSubIslandId}
            onFocusSubIsland={setFocusSubIslandId}
            previewLayer={previewLayer}
            onChangePreviewLayer={setPreviewLayer}
            previewStack={previewStack}
            onChangePreviewStack={setPreviewStack}
            previewBiome={previewBiome}
            onChangePreviewBiome={setPreviewBiome}
            timeInfo={timeInfo}
            overrideHours={overrideHours}
            onChangeOverrideHours={setOverrideHours}
            weather={activeWeather}
            weatherLabel={weatherCycleSample.label}
            overrideWeather={overrideWeather}
            onChangeOverrideWeather={setOverrideWeather}
            hudCue={hudCue}
            reducedMotion={reducedMotion}
            onTend={handleTend}
            onChooseBranch={handleChooseBranch}
            onToggleStarryNightFx={handleToggleStarryNightFx}
            onOpenEcology={openEcology}
            onOpenNewIsland={() => openNewIsland('hud')}
            onStepIsland={handleStepIsland}
            onSimulateHours={handleSimulateHours}
            onResetAll={handleResetAll}
            debugOpen={debugOpen}
            onToggleDebug={togglePreview}
            onResetCamera={() => {
              setFocusSubIslandId(null);
              setResetCameraSignal((n) => n + 1);
            }}
            cameraBand={cameraBand}
            onZoomToCosmos={() => triggerCosmicZoom('cosmic')}
            onReturnFromCosmos={() => triggerCosmicZoom('island')}
            onOpenChronicleMemory={() => {
              setChronicleMemoryMode(true);
              openEcology('chronicle');
            }}
            dofEnabled={dofEnabled}
            onToggleDof={handleToggleDof}
            onRequestExit={() => setActiveOverlay('exit_confirm')}
            soundMuted={soundMuted}
            onToggleSoundMuted={handleToggleSoundMuted}
          />
          <EcologyDrawer
            open={ecologyOpen}
            activeTab={ecologyTab}
            onChangeTab={setEcologyTab}
            isDarkSky={isDarkSky}
            island={activeIsland}
            allIslands={appState.islands}
            archipelagoMilestones={appState.archipelagoMilestones}
            nowMs={nowMs}
            overrideHours={overrideHours}
            focusSubIslandId={effectiveFocusSubIslandId}
            onSwitchIsland={handleSwitchIsland}
            onRenameIsland={handleRenameIsland}
            onDeleteIsland={handleDeleteIsland}
            onSetPreferredBiome={handleSetPreferredBiome}
            onChooseBranch={handleChooseBranch}
            onToggleVillageBuild={handleToggleVillageBuild}
            onApplySettlementPreset={handleApplySettlementPreset}
            onSelectUniqueMonument={handleSelectUniqueMonument}
            onToggleStarryNightFx={handleToggleStarryNightFx}
            onToggleSubIsland={handleToggleSubIsland}
            onFocusSubIsland={setFocusSubIslandId}
            chronicleMemoryMode={chronicleMemoryMode}
            onToggleChronicleMemoryMode={() => setChronicleMemoryMode((v) => !v)}
            onOpenNewIsland={() => openNewIsland('islands')}
            onClose={() => setActiveOverlay('none')}
          />
          <NewIslandModal
            open={newIslandOpen}
            returnToIslands={newIslandOrigin === 'islands'}
            isDarkSky={isDarkSky}
            currentStackId={activeIsland.stackId}
            islandCount={appState.islands.length}
            existingNames={appState.islands.map((i) => i.islandName)}
            unlockedPerks={unlockedPerks}
            onCreate={(params) => {
              handleCreateIsland(params);
              setActiveOverlay('none');
            }}
            onClose={closeNewIsland}
          />
          <ExitConfirmDialog
            open={exitConfirmOpen}
            isDarkSky={isDarkSky}
            island={activeIsland}
            islandCount={appState.islands.length}
            onConfirmExit={handleConfirmExit}
            onCancel={() => setActiveOverlay('none')}
          />
        </>
      )}
    </main>
  );
}
