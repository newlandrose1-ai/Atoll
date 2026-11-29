/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  isSoundMuted,
  playBuildPlotSound,
  playEmergeChime,
  playMilestoneChime,
  playObservatoryToggleSound,
  playRechargeTapSound,
  playTendSound,
  playUiSteerSound,
  toggleSoundMuted,
} from './audio/soundscape';
import { AtollCanvas, CanvasFeedbackSignal } from './components/AtollCanvas';
import { AtollHud, HudFeedbackCue } from './components/AtollHud';
import { EcologyDrawer, EcologyTab } from './components/EcologyDrawer';
import { ExitConfirmDialog, ExitedRestingScreen } from './components/ExitScreen';
import { NewIslandModal } from './components/NewIslandModal';
import {
  BIOME_DEFS,
  getDefaultVillageBuilds,
  getOptionById,
  LAYER_SLOTS,
  MAX_LAYER,
  MILESTONE_CATALOG,
  resolveOptionForSlot,
  VILLAGE_BUILD_CATALOG,
  VILLAGE_BUILD_LIMIT,
} from './game/layerCatalog';
import {
  advanceAppState,
  applySettlementPreset,
  createInitialAppState,
  debugAdvanceHours,
  deleteIslandInApp,
  getActiveIsland,
  getEffectiveBiome,
  getLayerGateStatus,
  getNextChargeWaitSeconds,
  getUnlockedPerks,
  getVitalityFactor,
  selectUniqueMonument,
  setBranchChoice,
  setPreferredBiome,
  startNewIslandInApp,
  switchActiveIsland,
  tendIsland,
  toggleStarryNightFx,
  toggleVillageBuild,
  updateActiveIsland,
} from './game/terrariumEngine';
import {
  clearTerrariumState,
  loadTerrariumState,
  saveTerrariumState,
} from './game/terrariumStorage';
import { getTimeInfo } from './three/sky';
import {
  BiomeId,
  LayerSlot,
  StackId,
  TendAction,
  TerrariumAppState,
  TerrariumIslandState,
  TimeInfo,
  VillageBuildId,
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
  const [ecologyTab, setEcologyTab] = useState<EcologyTab>('layers');
  const [newIslandOrigin, setNewIslandOrigin] = useState<'hud' | 'islands'>('hud');
  const [exitedAtMs, setExitedAtMs] = useState<number | null>(null);
  const [overrideHours, setOverrideHours] = useState<number | null>(null);
  const [overrideWeather, setOverrideWeather] = useState<WeatherState | null>(null);
  const [resetCameraSignal, setResetCameraSignal] = useState<number>(0);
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

  const openNewIsland = useCallback((origin: 'hud' | 'islands' = 'hud') => {
    setNewIslandOrigin(origin);
    setActiveOverlay('new_island');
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

  const cueSeqRef = useRef(0);
  const cueTimerRef = useRef<number | null>(null);
  const appStateRef = useRef(appState);
  appStateRef.current = appState;

  const activeIsland = getActiveIsland(appState);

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

  useEffect(() => {
    return () => {
      if (cueTimerRef.current !== null) {
        window.clearTimeout(cueTimerRef.current);
      }
    };
  }, []);

  const announceMilestoneOrAdvance = useCallback(
    (prevIsle: TerrariumIslandState, nextIsle: TerrariumIslandState): boolean => {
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

      if (nextIsle.discoveredMilestones.length > prevIsle.discoveredMilestones.length) {
        const prevSet = new Set(prevIsle.discoveredMilestones);
        const newId = nextIsle.discoveredMilestones.find((id) => !prevSet.has(id));
        const def = MILESTONE_CATALOG.find((m) => m.id === newId);
        if (def) {
          playMilestoneChime();
          emitFeedback(
            {
              kind: 'milestone',
              icon: 'milestone',
              title: `Discovery · ${def.title}`,
              detail: def.subtitle,
            },
            { kind: 'milestone', biomeId: def.biomeId },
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
        announceMilestoneOrAdvance(prevIsle, nextIsle);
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
      const next = updateActiveIsland(prev, (isle) =>
        tendIsland(isle, action, now, prev.archipelagoMilestones, overrideHoursRef.current),
      );
      const nextIsle = getActiveIsland(next);

      saveTerrariumState(next);
      setAppState(next);
      setPreviewLayer(null);

      if (nextIsle.totalTends === prevIsle.totalTends) {
        const waitSec = getNextChargeWaitSeconds(nextIsle, now, next.archipelagoMilestones);
        playRechargeTapSound();
        emitFeedback({
          kind: 'tend',
          icon: 'steer',
          title: 'Tending Recharging',
          detail: `Next tend charge ready in ${waitSec}s`,
        });
        return;
      }

      if (!announceMilestoneOrAdvance(prevIsle, nextIsle)) {
        playTendSound(action);
        const gate = getLayerGateStatus(nextIsle, now);
        const developingSlot = (
          nextIsle.unlockedLayer < MAX_LAYER ? nextIsle.unlockedLayer + 1 : MAX_LAYER
        ) as LayerSlot;
        const nextSlotName = LAYER_SLOTS[developingSlot - 1].name;

        if (gate.blockedByThreshold && action === 'nurture') {
          emitFeedback(
            {
              kind: 'tend',
              icon: 'nurture',
              title: `Layer ${developingSlot} Gate Needed`,
              detail: gate.summaryText,
            },
            { kind: 'tend', action: 'nurture', slot: developingSlot },
          );
          return;
        }

        if (action === 'moisture') {
          emitFeedback(
            {
              kind: 'tend',
              icon: 'moisture',
              title: 'Mist Settled',
              detail: `Moisture ${Math.round(nextIsle.conditions.moisture)}%`,
            },
            { kind: 'tend', action: 'moisture', slot: developingSlot },
          );
        } else if (action === 'shelter') {
          emitFeedback(
            {
              kind: 'tend',
              icon: 'shelter',
              title: 'Shelter Steadied',
              detail: `Cover ${Math.round(nextIsle.conditions.shelter)}%`,
            },
            { kind: 'tend', action: 'shelter', slot: developingSlot },
          );
        } else if (action === 'soil') {
          emitFeedback(
            {
              kind: 'tend',
              icon: 'soil',
              title: 'Soil Enriched',
              detail: `Fertility ${Math.round(nextIsle.conditions.fertility)}%`,
            },
            { kind: 'tend', action: 'soil', slot: developingSlot },
          );
        } else {
          emitFeedback(
            {
              kind: 'tend',
              icon: 'nurture',
              title: `Nurtured ${nextSlotName}`,
              detail:
                nextIsle.unlockedLayer < MAX_LAYER
                  ? `Layer ${developingSlot}/10 developing`
                  : 'Island thriving',
            },
            { kind: 'tend', action: 'nurture', slot: developingSlot },
          );
        }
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
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    activeOverlay,
    closeNewIsland,
    exitedAtMs,
    handleTend,
    handleToggleSoundMuted,
    openEcology,
    togglePreview,
  ]);

  const handleChooseBranch = useCallback(
    (slot: LayerSlot, optionId: string) => {
      const prev = appStateRef.current;
      const next = updateActiveIsland(prev, (isle) => setBranchChoice(isle, slot, optionId));
      if (next !== prev) {
        saveTerrariumState(next);
        setAppState(next);
      }
      const opt = getOptionById(optionId);
      if (opt) {
        playUiSteerSound();
        const label = opt.biomeForkId ? BIOME_DEFS[opt.biomeForkId].name : opt.title;
        emitFeedback(
          {
            kind: 'steer',
            icon: 'steer',
            title: slot === 3 ? `Biome Steered · ${label}` : `Steered Layer ${slot}`,
            detail: slot === 3 ? 'Sets Layer 3 fork' : label,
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
        playBuildPlotSound('limit');
        emitFeedback({
          kind: 'tend',
          icon: 'steer',
          title: `Build Limit Reached (${VILLAGE_BUILD_LIMIT}/${VILLAGE_BUILD_LIMIT})`,
          detail: 'Remove a village building to place another',
        });
      } else if ((res.status === 'added' || res.status === 'removed') && def) {
        playBuildPlotSound(res.status === 'added' ? 'add' : 'remove');
        emitFeedback(
          {
            kind: 'steer',
            icon: 'steer',
            title: `${res.status === 'added' ? 'Built' : 'Removed'} · ${def.name}`,
            detail: `${res.island.villageBuilds.length}/${VILLAGE_BUILD_LIMIT} village plots used`,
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
      const opt = getOptionById(settlementOptionId);
      if (opt) {
        playBuildPlotSound('add');
        emitFeedback(
          {
            kind: 'steer',
            icon: 'steer',
            title: `Village Set · ${opt.title}`,
            detail: `${VILLAGE_BUILD_LIMIT}/${VILLAGE_BUILD_LIMIT} village plots arranged`,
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
      const next = updateActiveIsland(prev, (isle) => selectUniqueMonument(isle, optionId));
      if (next !== prev) {
        saveTerrariumState(next);
        setAppState(next);
      }
      const opt = getOptionById(optionId);
      const nextIsle = getActiveIsland(next);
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

  const handleCreateIsland = useCallback(
    (params: { stackId: StackId; preferredBiome: BiomeId | null; name?: string }) => {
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
      playEmergeChime(1, false);
      emitFeedback(
        {
          kind: 'steer',
          icon: 'steer',
          title: 'New Island Started',
          detail: params.preferredBiome
            ? BIOME_DEFS[params.preferredBiome].name
            : 'Natural biome emergence',
        },
        { kind: 'emerge', slot: 1 },
      );
    },
    [emitFeedback],
  );

  const handleSwitchIsland = useCallback((islandId: string) => {
    const now = Date.now();
    setAppState((prev) => {
      const next = switchActiveIsland(prev, islandId, now);
      saveTerrariumState(next);
      return next;
    });
    setPreviewLayer(null);
    setPreviewStack(null);
    setPreviewBiome(null);
    setOverrideWeather(null);
    setHudCue(null);
    playUiSteerSound();
  }, []);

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
      if (!announceMilestoneOrAdvance(prevIsle, nextIsle)) {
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

  const activeWeather = overrideWeather ?? activeIsland.weather;
  const observatoryStarryActive =
    displayLayer >= 10 &&
    displayOptions[10] === 'legacy_stone_observatory' &&
    activeIsland.starryNightFx;
  const isDarkSky =
    observatoryStarryActive ||
    timeInfo.nightAmount > 0.42 ||
    activeWeather === 'rain' ||
    activeWeather === 'ash_wind';
  const gateStatus = getLayerGateStatus(activeIsland, nowMs);
  const vitalityFactor = getVitalityFactor(activeIsland, nowMs, appState.archipelagoMilestones);
  const unlockedPerks = getUnlockedPerks(appState.archipelagoMilestones);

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
            villageBuilds={displayVillageBuilds}
            starryNightFx={activeIsland.starryNightFx}
            biomeId={displayBiomeId}
            weather={activeWeather}
            vitalityFactor={vitalityFactor}
            overrideHours={overrideHours}
            reducedMotion={reducedMotion}
            resetCameraSignal={resetCameraSignal}
            feedbackSignal={canvasFeedback}
            onTimeUpdate={handleTimeUpdate}
            onTapObservatory={handleToggleStarryNightFx}
          />
          <AtollHud
            island={activeIsland}
            islandCount={appState.islands.length}
            archipelagoMilestones={appState.archipelagoMilestones}
            gateStatus={gateStatus}
            nowMs={nowMs}
            hasOpenModal={activeOverlay !== 'none' && activeOverlay !== 'preview'}
            displayLayer={displayLayer}
            displayBiomeId={displayBiomeId}
            displayOptions={displayOptions}
            villageBuilds={displayVillageBuilds}
            starryNightFx={activeIsland.starryNightFx}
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
            overrideWeather={overrideWeather}
            onChangeOverrideWeather={setOverrideWeather}
            hudCue={hudCue}
            reducedMotion={reducedMotion}
            onTend={handleTend}
            onChooseBranch={handleChooseBranch}
            onToggleStarryNightFx={handleToggleStarryNightFx}
            onOpenEcology={openEcology}
            onOpenNewIsland={() => openNewIsland('hud')}
            onSimulateHours={handleSimulateHours}
            onResetAll={handleResetAll}
            debugOpen={debugOpen}
            onToggleDebug={togglePreview}
            onResetCamera={() => setResetCameraSignal((n) => n + 1)}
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
            onSwitchIsland={handleSwitchIsland}
            onDeleteIsland={handleDeleteIsland}
            onSetPreferredBiome={handleSetPreferredBiome}
            onChooseBranch={handleChooseBranch}
            onToggleVillageBuild={handleToggleVillageBuild}
            onApplySettlementPreset={handleApplySettlementPreset}
            onSelectUniqueMonument={handleSelectUniqueMonument}
            onToggleStarryNightFx={handleToggleStarryNightFx}
            onOpenNewIsland={() => openNewIsland('islands')}
            onClose={() => setActiveOverlay('none')}
          />
          <NewIslandModal
            open={newIslandOpen}
            returnToIslands={newIslandOrigin === 'islands'}
            isDarkSky={isDarkSky}
            currentStackId={activeIsland.stackId}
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
