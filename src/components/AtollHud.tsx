import {
  BookOpen,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  Clock,
  CloudFog,
  CloudRain,
  Compass,
  Droplets,
  Eye,
  EyeOff,
  Focus,
  History,
  Layers,
  LogOut,
  MoreHorizontal,
  Plus,
  RotateCcw,
  Shield,
  SlidersHorizontal,
  Sparkles,
  Sprout,
  Sun,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import type { EcologyTab } from './EcologyDrawer';
import {
  BIOME_DEFS,
  formatConditionPreferenceNote,
  getActiveSpeciesForIsland,
  getMoonTideInfo,
  getOptionById,
  getOptionsForSlot,
  getPrimaryPivotDef,
  getStartingRelicDef,
  getSubLayerSummaryLabel,
  LAYER_SLOTS,
  MAX_LAYER,
  MILESTONE_CATALOG,
  STACK_DEFS,
  SUB_ISLAND_CATALOG,
} from '../game/layerCatalog';
import type { CameraScaleBand } from '../three/cameraFoundation';
import {
  getDevelopingBranchChoices,
  getEffectiveBiome,
  getIslandGrowthPct,
  getIslandHarmonyRank,
  getIslandHealthSummary,
  getNurtureGateStatus,
  getPivotOptimalBands,
  getSubIslandUnlockStatus,
  getTendRechargeDetails,
  isValueInOptimalBand,
  MAX_SAVED_ISLANDS,
  nextThresholdForLayer,
} from '../game/terrariumEngine';
import { formatWeatherCycleLabel } from '../game/weatherCycle';
import {
  BiomeId,
  LayerGateStatus,
  LayerSlot,
  StackId,
  SubIslandId,
  TendAction,
  TerrariumIslandState,
  TimeInfo,
  VillageBuildId,
  WeatherState,
} from '../types/world';

export interface HudFeedbackCue {
  seq: number;
  kind: 'emerge' | 'biome' | 'tend' | 'steer' | 'milestone' | 'weather';
  icon:
    | 'moisture'
    | 'shelter'
    | 'soil'
    | 'nurture'
    | 'steer'
    | 'emerge'
    | 'biome'
    | 'milestone'
    | 'weather_sun'
    | 'weather_mist'
    | 'weather_rain';
  title: string;
  detail: string;
}

interface AtollHudProps {
  island: TerrariumIslandState;
  islandIndex?: number;
  islandCount: number;
  archipelagoMilestones: string[];
  gateStatus: LayerGateStatus;
  nowMs: number;
  hasOpenModal: boolean;
  relicMenuOpen: boolean;
  controlsHidden?: boolean;
  onToggleControlsHidden?: () => void;
  movingRelic?: boolean;
  showRelicHint: boolean;
  onOpenRelicMenu: () => void;
  onCloseRelicMenu: () => void;
  displayLayer: LayerSlot;
  displayBiomeId: BiomeId | null;
  displayOptions: Partial<Record<LayerSlot, string>>;
  villageBuilds: readonly VillageBuildId[];
  starryNightFx: boolean;
  focusSubIslandId: SubIslandId | null;
  onFocusSubIsland: (id: SubIslandId | null) => void;
  previewLayer: LayerSlot | null;
  onChangePreviewLayer: (layer: LayerSlot | null) => void;
  previewStack: StackId | null;
  onChangePreviewStack: (stack: StackId | null) => void;
  previewBiome: BiomeId | null;
  onChangePreviewBiome: (biome: BiomeId | null) => void;
  timeInfo: TimeInfo;
  overrideHours: number | null;
  onChangeOverrideHours: (hours: number | null) => void;
  weather: WeatherState;
  weatherLabel?: string;
  overrideWeather: WeatherState | null;
  onChangeOverrideWeather: (weather: WeatherState | null) => void;
  hudCue: HudFeedbackCue | null;
  reducedMotion: boolean;
  onTend: (action: TendAction) => void;
  onTriggerNurtureMilestone?: () => void;
  onChooseBranch: (slot: LayerSlot, optionId: string) => void;
  onToggleStarryNightFx: () => void;
  onOpenEcology: (tab?: EcologyTab) => void;
  onOpenNewIsland: () => void;
  onStepIsland?: (dir: -1 | 1) => void;
  onSimulateHours: (hours: number) => void;
  onResetAll: () => void;
  debugOpen: boolean;
  onToggleDebug: () => void;
  onResetCamera: () => void;
  cameraBand?: CameraScaleBand;
  onZoomToCosmos?: () => void;
  onReturnFromCosmos?: () => void;
  onOpenChronicleMemory?: () => void;
  dofEnabled?: boolean;
  onToggleDof?: () => void;
  onRequestExit: () => void;
  soundMuted: boolean;
  onToggleSoundMuted: () => void;
}

function formatSliderHour(hours: number): string {
  const h24 = Math.floor(hours) % 24;
  const mins = Math.round((hours - Math.floor(hours)) * 60) % 60;
  const period = h24 >= 12 ? 'PM' : 'AM';
  const h12 = h24 % 12 === 0 ? 12 : h24 % 12;
  return `${h12}:${mins.toString().padStart(2, '0')} ${period}`;
}

function formatDurationCompact(seconds: number): string {
  const s = Math.max(0, Math.round(seconds));
  if (s < 60) return `${s}s`;
  const mins = Math.floor(s / 60);
  const rem = s % 60;
  return rem > 0 ? `${mins}m ${rem}s` : `${mins}m`;
}

function parseGateStatTarget(
  label: string | undefined,
): { op: 'min' | 'max'; pct: number } | null {
  if (!label) return null;
  const minMatch = label.match(/≥\s*(\d+)%/);
  if (minMatch) return { op: 'min', pct: Number(minMatch[1]) };
  const maxMatch = label.match(/≤\s*(\d+)%/);
  if (maxMatch) return { op: 'max', pct: Number(maxMatch[1]) };
  return null;
}

const ALL_BIOME_IDS: BiomeId[] = [
  'temperate_grove',
  'coastal_marsh',
  'volcanic_ashland',
  'dry_steppe',
  'fungal_hollow',
];

export function AtollHud({
  island,
  islandIndex = 1,
  islandCount,
  archipelagoMilestones,
  gateStatus,
  nowMs,
  hasOpenModal,
  relicMenuOpen,
  controlsHidden = false,
  onToggleControlsHidden,
  movingRelic = false,
  showRelicHint,
  onOpenRelicMenu,
  onCloseRelicMenu,
  displayLayer,
  displayBiomeId,
  displayOptions,
  villageBuilds,
  starryNightFx,
  focusSubIslandId,
  onFocusSubIsland,
  previewLayer,
  onChangePreviewLayer,
  previewStack,
  onChangePreviewStack,
  previewBiome,
  onChangePreviewBiome,
  timeInfo,
  overrideHours,
  onChangeOverrideHours,
  weather,
  weatherLabel,
  overrideWeather,
  onChangeOverrideWeather,
  hudCue,
  reducedMotion,
  onTend,
  onTriggerNurtureMilestone,
  onChooseBranch,
  onToggleStarryNightFx,
  onOpenEcology,
  onOpenNewIsland,
  onStepIsland,
  onSimulateHours,
  onResetAll,
  debugOpen,
  onToggleDebug,
  onResetCamera,
  cameraBand = 'island',
  onZoomToCosmos,
  onReturnFromCosmos,
  onOpenChronicleMemory,
  dofEnabled = true,
  onToggleDof,
  onRequestExit,
  soundMuted,
  onToggleSoundMuted,
}: AtollHudProps) {
  const isCosmicView = cameraBand === 'cosmic';
  const isDarkSky =
    isCosmicView ||
    timeInfo.nightAmount > 0.42 ||
    weather === 'rain' ||
    weather === 'ash_wind';
  const activeSlotMeta = LAYER_SLOTS[displayLayer - 1] ?? LAYER_SLOTS[0];
  const activeOption = getOptionById(displayOptions[displayLayer]);
  const nextThreshold = nextThresholdForLayer(island.unlockedLayer);
  const currentFloor =
    island.unlockedLayer > 1
      ? (nextThresholdForLayer((island.unlockedLayer - 1) as LayerSlot) ?? 0)
      : 0;
  const progressPct =
    nextThreshold === null
      ? 100
      : Math.max(
          5,
          Math.min(
            100,
            ((island.growthPoints - currentFloor) / Math.max(1, nextThreshold - currentFloor)) * 100,
          ),
        );

  const effectiveBiome = displayBiomeId ?? getEffectiveBiome(island);
  const effectiveBiomeDef = BIOME_DEFS[effectiveBiome];
  const pivotDef = getPrimaryPivotDef(island.primaryPivotId);
  const optimalBands = getPivotOptimalBands(island);
  const growthPct = getIslandGrowthPct(island);
  const nurtureGate = getNurtureGateStatus(island);
  const subLayerSummary = getSubLayerSummaryLabel(
    island.nurtureStage ?? 0,
    island.unlockedLayer,
    growthPct,
  );
  const activeSpecies = getActiveSpeciesForIsland(
    island.primaryPivotId,
    island.unlockedLayer,
    island.growthPoints,
  );
  const discoveredSet = new Set(island.discoveredSpecies ?? []);
  const spottedActiveCount = activeSpecies.filter((sp) => discoveredSet.has(sp.id)).length;
  const unloggedActiveCount = Math.max(0, activeSpecies.length - spottedActiveCount);
  const biomeLabel =
    island.unlockedLayer >= 3 || previewBiome !== null
      ? effectiveBiomeDef.name
      : pivotDef.name;

  const relicDef = getStartingRelicDef(island.startingRelic);
  const health = getIslandHealthSummary(island, nowMs);
  const harmonyRank = getIslandHarmonyRank(island);
  const subIslandStatus = getSubIslandUnlockStatus(island, nowMs);
  const focusedSubDef = focusSubIslandId
    ? SUB_ISLAND_CATALOG.find((s) => s.id === focusSubIslandId) ?? null
    : null;
  const recharge = getTendRechargeDetails(island, nowMs, archipelagoMilestones);
  const nextChargeWait = recharge.nextWaitSeconds;
  const isRechargingAll = recharge.charges < 1;
  const hasBellTower =
    (displayLayer >= 9 && villageBuilds.includes('bell_tower')) ||
    (displayLayer >= 10 && displayOptions[10] === 'legacy_bell_tower');
  const hasMossLibrary = displayLayer >= 9 && villageBuilds.includes('moss_library');
  const hasTideGate =
    (displayLayer >= 9 && villageBuilds.includes('tide_gate')) ||
    (displayLayer >= 10 && displayOptions[10] === 'legacy_tide_gate');
  const moonTide = getMoonTideInfo(nowMs, overrideHours);
  const developing = getDevelopingBranchChoices(island);
  const earlyFoundationOptions =
    previewLayer === null && island.unlockedLayer === 1 ? getOptionsForSlot(1) : [];
  const nextSlotMeta =
    island.unlockedLayer < MAX_LAYER ? LAYER_SLOTS[island.unlockedLayer] : null;
  const hasPreviewOverrides =
    previewLayer !== null ||
    previewStack !== null ||
    previewBiome !== null ||
    overrideHours !== null ||
    overrideWeather !== null;

  const [moreMenuOpen, setMoreMenuOpen] = useState(false);
  const [confirmResetAll, setConfirmResetAll] = useState(false);
  const dockNavRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    if (!debugOpen) {
      setConfirmResetAll(false);
    } else {
      setMoreMenuOpen(false);
    }
  }, [debugOpen]);

  useEffect(() => {
    if (hasOpenModal || isCosmicView || controlsHidden) {
      setMoreMenuOpen(false);
    }
  }, [hasOpenModal, isCosmicView, controlsHidden]);

  useEffect(() => {
    if (!moreMenuOpen) return;
    const onPointerDown = (e: PointerEvent) => {
      if (dockNavRef.current && !dockNavRef.current.contains(e.target as Node)) {
        setMoreMenuOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        setMoreMenuOpen(false);
      }
    };
    window.addEventListener('pointerdown', onPointerDown, true);
    window.addEventListener('keydown', onKeyDown, true);
    return () => {
      window.removeEventListener('pointerdown', onPointerDown, true);
      window.removeEventListener('keydown', onKeyDown, true);
    };
  }, [moreMenuOpen]);

  const tapCountRef = useRef(0);
  const lastTapTimeRef = useRef(0);
  const handleTitleTap = () => {
    const now = Date.now();
    if (now - lastTapTimeRef.current < 500) {
      tapCountRef.current += 1;
    } else {
      tapCountRef.current = 1;
    }
    lastTapTimeRef.current = now;
    if (tapCountRef.current >= 3) {
      tapCountRef.current = 0;
      onToggleDebug();
    }
  };

  // Soft, solid-translucent palette (never use backdrop-filter over active WebGL canvas)
  const glassBarClass = isDarkSky
    ? 'bg-slate-950/90 text-slate-100 border-white/15 shadow-sm shadow-black/30'
    : 'bg-white/92 text-slate-900 border-emerald-950/10 shadow-sm shadow-slate-900/10';

  const dockSurfaceClass = isDarkSky
    ? 'bg-slate-950/92 text-slate-100 border-white/14 shadow-xl shadow-black/45'
    : 'bg-white/95 text-slate-900 border-emerald-950/10 shadow-xl shadow-slate-900/10';

  const subtleHoverClass = isDarkSky
    ? 'hover:bg-white/10 text-slate-100'
    : 'hover:bg-emerald-950/5 text-slate-800';

  const secondaryBtnClass = isDarkSky
    ? 'bg-slate-900/80 border-white/12 text-slate-200 hover:bg-slate-800'
    : 'bg-slate-100/90 border-slate-900/8 text-slate-700 hover:bg-slate-200/80';

  const textMutedClass = isDarkSky ? 'text-slate-300' : 'text-slate-600';

  const heroTitleClass = isDarkSky
    ? 'text-white drop-shadow-[0_1px_6px_rgba(0,0,0,0.65)]'
    : 'text-slate-950 drop-shadow-[0_1px_4px_rgba(255,255,255,0.9)]';

  const heroSubClass = isDarkSky
    ? 'text-slate-200/90 drop-shadow-[0_1px_4px_rgba(0,0,0,0.65)]'
    : 'text-slate-800/85 drop-shadow-[0_1px_3px_rgba(255,255,255,0.9)]';

  const resolvedWeatherLabel = weatherLabel ?? formatWeatherCycleLabel(weather);

  const weatherOptions: Array<{ value: WeatherState | null; label: string }> = [
    { value: null, label: 'Auto' },
    { value: 'clear', label: 'Sunny' },
    { value: 'mist', label: 'Mist' },
    { value: 'rain', label: 'Light Rain' },
    { value: 'breeze', label: 'Breeze' },
    { value: 'drought', label: 'Dry' },
    { value: 'ash_wind', label: 'Ash' },
    { value: 'spores', label: 'Spores' },
  ];

  const unmetMoistureReq =
    previewLayer === null
      ? gateStatus.requirements.find((req) => !req.met && req.stat === 'moisture')
      : undefined;
  const unmetShelterReq =
    previewLayer === null
      ? gateStatus.requirements.find((req) => !req.met && req.stat === 'shelter')
      : undefined;
  const unmetSoilReq =
    previewLayer === null
      ? gateStatus.requirements.find((req) => !req.met && req.stat === 'fertility')
      : undefined;

  const unmetMoisture = Boolean(unmetMoistureReq && unmetMoistureReq.tendHint === 'moisture');
  const unmetShelter = Boolean(unmetShelterReq && unmetShelterReq.tendHint === 'shelter');
  const unmetSoil = Boolean(unmetSoilReq && unmetSoilReq.tendHint === 'soil');
  const unmetNurture =
    previewLayer === null &&
    gateStatus.requirements.some((req) => !req.met && req.tendHint === 'nurture');

  const moistureTarget = parseGateStatTarget(unmetMoistureReq?.label);
  const shelterTarget = parseGateStatTarget(unmetShelterReq?.label);
  const soilTarget = parseGateStatTarget(unmetSoilReq?.label);

  const firstUnmetHint =
    previewLayer === null
      ? gateStatus.requirements.find((r) => !r.met && r.tendHint)?.tendHint
      : undefined;

  const waterInBand = isValueInOptimalBand(island.conditions.moisture, optimalBands.moisture);
  const shelterInBand = isValueInOptimalBand(island.conditions.shelter, optimalBands.shelter);
  const soilInBand = isValueInOptimalBand(island.conditions.fertility, optimalBands.fertility);
  const allInBand = waterInBand && shelterInBand && soilInBand;

  // Smart Single Primary Action: Nurture Milestone -> Explore Notebook -> Out-of-Band Care -> Tend Growth
  let primaryMode: 'tend' | 'nurture_milestone' | 'open_notebook' = 'tend';
  let primaryAction: TendAction = 'nurture';
  if (previewLayer === null && nurtureGate.readyToNurture && onTriggerNurtureMilestone) {
    primaryMode = 'nurture_milestone';
  } else if (previewLayer === null && nurtureGate.thresholdMet && !nurtureGate.checklistComplete) {
    primaryMode = 'open_notebook';
  } else if (previewLayer === null && gateStatus.blockedByThreshold && firstUnmetHint) {
    primaryAction = firstUnmetHint;
  } else if (previewLayer === null && island.conditions.moisture < optimalBands.moisture.min) {
    primaryAction = 'moisture';
  } else if (previewLayer === null && island.conditions.shelter < optimalBands.shelter.min) {
    primaryAction = 'shelter';
  } else if (previewLayer === null && island.conditions.fertility < optimalBands.fertility.min) {
    primaryAction = 'soil';
  }

  let primaryTitle = 'Grow Layer';
  let primarySub = nextSlotMeta ? `+4.5% toward ${nextSlotMeta.name}` : 'Deepen harmony';
  if (primaryMode === 'nurture_milestone') {
    if (nurtureGate.stage === 2) {
      primaryTitle = 'Final Nurture · Unique Landmark';
      primarySub = '100% & Tier 3 Notebook complete · Tap to ascend';
    } else if (nurtureGate.stage === 1) {
      primaryTitle = 'Nurture · Unlock Tier 3 Settlement';
      primarySub = '66% & Tier 2 Notebook complete · Buildings ready';
    } else {
      primaryTitle = 'Nurture · Unlock Tier 2 Life';
      primarySub = '33% & Tier 1 Notebook complete · Trees & fauna ready';
    }
  } else if (primaryMode === 'open_notebook') {
    primaryTitle = `Notebook · ${nurtureGate.remainingCount} Left to Spot`;
    primarySub = `Log Tier ${nurtureGate.stage + 1} species (${nurtureGate.discoveredCount}/${nurtureGate.requiredCount}) to unlock Nurture`;
  } else if (isRechargingAll) {
    primaryTitle = `Resting · ${nextChargeWait}s`;
    primarySub = `Next tend refills in ${formatDurationCompact(nextChargeWait)}`;
  } else if (primaryAction === 'moisture') {
    primaryTitle = 'Add Mist';
    primarySub = unmetMoisture
      ? 'Needed for Living Gate · +Water'
      : `Steer Water into ${optimalBands.moisture.min}–${optimalBands.moisture.max}% green band`;
  } else if (primaryAction === 'shelter') {
    primaryTitle = 'Add Shelter';
    primarySub = unmetShelter
      ? 'Needed for Living Gate · Calm wind'
      : `Steer Shelter into ${optimalBands.shelter.min}–${optimalBands.shelter.max}% green band`;
  } else if (primaryAction === 'soil') {
    primaryTitle = 'Enrich Soil';
    primarySub = unmetSoil
      ? 'Needed for Living Gate · +Soil'
      : `Steer Soil into ${optimalBands.fertility.min}–${optimalBands.fertility.max}% green band`;
  } else if (island.unlockedLayer >= MAX_LAYER) {
    primaryTitle = 'Tend Harmony';
    primarySub = `${recharge.charges}/${recharge.maxCharges} ready`;
  } else if (gateStatus.blockedByThreshold && unmetNurture) {
    primaryTitle = 'Grow Layer';
    primarySub = 'Needs final nurture align for Gate';
  } else {
    primaryTitle = nextSlotMeta ? `Nurture · ${nextSlotMeta.name}` : 'Nurture Growth';
    primarySub = allInBand
      ? `${recharge.charges}/${recharge.maxCharges} ready · All green · Faster growth`
      : `${recharge.charges}/${recharge.maxCharges} ready · +4.5% growth`;
  }

  const showDock = !controlsHidden && !debugOpen && !hasOpenModal && !isCosmicView;
  const showCareTray = relicMenuOpen;
  const healthBadgeColor =
    health.score >= 76
      ? isDarkSky
        ? 'text-emerald-300'
        : 'text-emerald-700'
      : health.score >= 48
        ? isDarkSky
          ? 'text-teal-300'
          : 'text-teal-700'
        : isDarkSky
          ? 'text-amber-300'
          : 'text-amber-800';

  const waterPct = Math.round(island.conditions.moisture);
  const shelterPct = Math.round(island.conditions.shelter);
  const soilPct = Math.round(island.conditions.fertility);

  return (
    <div className="pointer-events-none fixed inset-0 z-10 flex flex-col justify-between gap-2 px-3 pt-[max(0.75rem,env(safe-area-inset-top))] pb-[max(0.75rem,env(safe-area-inset-bottom))] sm:p-5">
      {/* Minimal Top Hero Header */}
      <header className="flex items-start justify-between gap-2 shrink-0">
        <div className="pointer-events-auto min-w-0">
          <button
            type="button"
            onClick={handleTitleTap}
            aria-label={`${island.islandName}, ${biomeLabel}, Layer ${displayLayer} of 10`}
            className={`min-h-[44px] px-1 -ml-1 text-left rounded-xl focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-600 ${heroTitleClass}`}
          >
            <span className="flex items-center gap-2 min-w-0">
              <span
                aria-hidden="true"
                className="h-2.5 w-2.5 rounded-sm shrink-0 border border-black/20 shadow-xs"
                style={{ backgroundColor: effectiveBiomeDef.accentHex }}
              />
              <span className="font-display text-lg sm:text-xl font-semibold tracking-tight leading-none truncate">
                {island.islandName}
              </span>
              {islandCount > 1 && (
                <span className={`text-[11px] font-semibold tabular-nums shrink-0 opacity-75 ${heroSubClass}`}>
                  {islandIndex}/{islandCount}
                </span>
              )}
            </span>
            <span className={`mt-1 block text-xs font-medium tabular-nums truncate ${heroSubClass}`}>
              {isCosmicView
                ? `Cosmos · ${islandCount} World${islandCount === 1 ? '' : 's'} · ${archipelagoMilestones.length}/${MILESTONE_CATALOG.length} Notes`
                : `${previewLayer !== null ? 'Preview · ' : cameraBand === 'micro' ? 'Close · ' : ''}${Math.round(growthPct)}% · ${pivotDef.name} · ${resolvedWeatherLabel}`}
            </span>
          </button>
        </div>

        {/* Top-Right: Compact Archipelago Switch, Preview, Zen Eye, Mute */}
        <div className="pointer-events-auto flex items-center gap-1.5 shrink-0">
          {islandCount > 1 && !isCosmicView && !debugOpen && !controlsHidden && onStepIsland && (
            <div
              role="group"
              aria-label="Switch saved islands"
              className={`min-h-[44px] inline-flex items-center rounded-2xl border overflow-hidden ${glassBarClass}`}
            >
              <button
                type="button"
                onClick={() => onStepIsland(-1)}
                aria-label="Previous island ([)"
                className={`min-h-[44px] min-w-[38px] flex items-center justify-center transition-colors ${subtleHoverClass}`}
              >
                <ChevronLeft className="h-4 w-4 shrink-0" aria-hidden="true" />
              </button>
              <button
                type="button"
                onClick={() => onOpenEcology('islands')}
                aria-label={`Islands list (${islandIndex} of ${islandCount})`}
                className={`min-h-[44px] px-2 inline-flex items-center gap-1 text-xs font-semibold tabular-nums border-x border-current/10 transition-colors ${subtleHoverClass}`}
              >
                <span>{islandIndex}/{islandCount}</span>
              </button>
              <button
                type="button"
                onClick={() => onStepIsland(1)}
                aria-label="Next island (])"
                className={`min-h-[44px] min-w-[38px] flex items-center justify-center transition-colors ${subtleHoverClass}`}
              >
                <ChevronRight className="h-4 w-4 shrink-0" aria-hidden="true" />
              </button>
            </div>
          )}

          {hasPreviewOverrides && !debugOpen && (
            <button
              type="button"
              onClick={onToggleDebug}
              aria-label="Open Time and Weather preview"
              className={`min-h-[44px] px-3 inline-flex items-center gap-1.5 rounded-2xl border text-xs font-semibold transition-colors ${
                isDarkSky
                  ? 'bg-emerald-950/90 border-emerald-400/40 text-emerald-200 hover:bg-emerald-900'
                  : 'bg-emerald-700 border-emerald-800 text-white hover:bg-emerald-800'
              }`}
            >
              <SlidersHorizontal className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span>Preview</span>
            </button>
          )}

          {onToggleControlsHidden && !isCosmicView && !debugOpen && (
            <button
              type="button"
              onClick={onToggleControlsHidden}
              aria-label={controlsHidden ? 'Show controls' : 'Hide controls for pure island view'}
              aria-pressed={controlsHidden}
              className={`min-h-[44px] min-w-[44px] inline-flex items-center justify-center rounded-2xl border transition-colors ${glassBarClass}`}
            >
              {controlsHidden ? (
                <Eye className="h-4 w-4 shrink-0" aria-hidden="true" />
              ) : (
                <EyeOff className="h-4 w-4 shrink-0" aria-hidden="true" />
              )}
            </button>
          )}

          <button
            type="button"
            onClick={onToggleSoundMuted}
            aria-label={soundMuted ? 'Unmute sound' : 'Mute sound'}
            aria-pressed={soundMuted}
            className={`min-h-[44px] min-w-[44px] inline-flex items-center justify-center rounded-2xl border transition-colors ${glassBarClass}`}
          >
            {soundMuted ? (
              <VolumeX className="h-4 w-4 shrink-0 opacity-75" aria-hidden="true" />
            ) : (
              <Volume2 className="h-4 w-4 shrink-0" aria-hidden="true" />
            )}
          </button>
        </div>
      </header>

      {/* Bottom Area: Floating Cue + Streamlined Thumb Dock OR Preview Drawer */}
      <div className="min-h-0 flex-1 flex flex-col items-center justify-end gap-2">
        {/* Non-blocking Whisper Toast (Interactive World Feedback, Emergence, Weather) */}
        {(movingRelic || hudCue) && !debugOpen && (
          <div
            role="status"
            aria-live="polite"
            className={`pointer-events-none max-w-md w-fit flex items-center justify-center gap-2 rounded-2xl border px-3.5 py-2 text-xs font-medium shadow-md text-center ${
              reducedMotion ? '' : 'transition-opacity duration-200'
            } ${
              movingRelic
                ? glassBarClass
                : hudCue?.kind === 'milestone'
                  ? isDarkSky
                    ? 'bg-amber-950/94 text-amber-100 border-amber-400/45'
                    : 'bg-amber-50/96 text-amber-950 border-amber-500/35'
                  : hudCue?.kind === 'emerge' || hudCue?.kind === 'biome'
                    ? isDarkSky
                      ? 'bg-emerald-950/94 text-emerald-100 border-emerald-400/40'
                      : 'bg-emerald-50/96 text-emerald-950 border-emerald-600/30'
                    : glassBarClass
            }`}
          >
            {movingRelic ? (
              <>
                <Compass className="h-3.5 w-3.5 text-emerald-500 shrink-0" aria-hidden="true" />
                <span>Drag across the island · Release to place</span>
              </>
            ) : hudCue ? (
              <span className="truncate">
                <span className="inline-flex items-center gap-1.5 font-semibold align-middle">
                  {hudCue.icon === 'moisture' && <Droplets className="h-3.5 w-3.5 text-sky-500 shrink-0" />}
                  {hudCue.icon === 'shelter' && <Shield className="h-3.5 w-3.5 text-amber-500 shrink-0" />}
                  {hudCue.icon === 'soil' && <Sprout className="h-3.5 w-3.5 text-teal-500 shrink-0" />}
                  {hudCue.icon === 'steer' && <Compass className="h-3.5 w-3.5 text-emerald-500 shrink-0" />}
                  {hudCue.icon === 'milestone' && <BookOpen className="h-3.5 w-3.5 text-amber-500 shrink-0" />}
                  {hudCue.icon === 'weather_sun' && <Sun className="h-3.5 w-3.5 text-amber-400 shrink-0" />}
                  {hudCue.icon === 'weather_mist' && <CloudFog className="h-3.5 w-3.5 text-sky-400 shrink-0" />}
                  {hudCue.icon === 'weather_rain' && <CloudRain className="h-3.5 w-3.5 text-sky-500 shrink-0" />}
                  {(hudCue.icon === 'nurture' ||
                    hudCue.icon === 'emerge' ||
                    hudCue.icon === 'biome') && (
                    <Sparkles className="h-3.5 w-3.5 text-emerald-500 shrink-0" />
                  )}
                  <span>{hudCue.title}</span>
                </span>
                <span className="mx-1.5 opacity-55" aria-hidden="true">·</span>
                <span className="opacity-85">{hudCue.detail}</span>
              </span>
            ) : null}
          </div>
        )}

        {/* Preview & Time Drawer */}
        {debugOpen && (
          <section
            aria-label="Time and Weather Preview"
            className={`atoll-enter pointer-events-auto min-h-0 w-full max-w-md overflow-y-auto rounded-3xl border p-4 sm:p-5 select-text ${dockSurfaceClass}`}
          >
            <div className="flex items-center justify-between gap-2 pb-2.5 border-b border-current/10">
              <div>
                <h2 className="font-display text-base font-semibold">Time &amp; Weather</h2>
                <p className={`text-xs ${textMutedClass}`}>
                  {STACK_DEFS[previewStack ?? island.stackId].name} · {timeInfo.formattedTime}
                </p>
              </div>
              <button
                type="button"
                onClick={onToggleDebug}
                aria-label="Close Time and Weather"
                className={`min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl transition-colors ${subtleHoverClass}`}
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>

            {/* Skip Time */}
            <div className="mt-3">
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs mb-1.5">
                <span className="font-semibold flex items-center gap-1.5">
                  <Clock className="h-3.5 w-3.5" aria-hidden="true" />
                  Skip Time Forward
                </span>
                <span className={`tabular-nums ${textMutedClass}`}>
                  Layer {island.unlockedLayer}/10
                  {island.unlockedLayer >= 10 &&
                    ` · Sub-Islands ${
                      subIslandStatus.unlocked
                        ? 'Ready'
                        : `${Math.floor(subIslandStatus.thrivingMs / 3_600_000)}/48h`
                    }`}
                </span>
              </div>
              <div className="grid grid-cols-4 gap-1.5">
                {[
                  { label: '+15m', hrs: 0.25 },
                  { label: '+1h', hrs: 1 },
                  { label: '+6h', hrs: 6 },
                  { label: '+1d', hrs: 24 },
                ].map((step) => (
                  <button
                    key={step.label}
                    type="button"
                    onClick={() => onSimulateHours(step.hrs)}
                    className={`min-h-[44px] px-2 rounded-xl text-xs font-semibold transition-transform active:scale-95 motion-reduce:active:scale-100 ${
                      isDarkSky
                        ? 'bg-emerald-500/20 text-emerald-200 hover:bg-emerald-500/30'
                        : 'bg-emerald-100 text-emerald-950 hover:bg-emerald-200/80'
                    }`}
                  >
                    {step.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Weather */}
            <div className="mt-3.5 pt-3 border-t border-current/10">
              <div className="flex flex-wrap items-center justify-between gap-2 mb-1.5">
                <span className="text-xs font-semibold">Weather</span>
                <span className={`text-xs ${textMutedClass}`}>
                  {overrideWeather === null
                    ? `Auto (${resolvedWeatherLabel})`
                    : formatWeatherCycleLabel(overrideWeather)}
                </span>
              </div>
              <div className="grid grid-cols-4 gap-1.5">
                {weatherOptions.map((opt) => {
                  const active = overrideWeather === opt.value;
                  return (
                    <button
                      key={opt.label}
                      type="button"
                      aria-pressed={active}
                      onClick={() => onChangeOverrideWeather(opt.value)}
                      className={`min-h-[44px] px-2 py-1 rounded-xl text-xs font-medium transition-colors ${
                        active
                          ? isDarkSky
                            ? 'bg-emerald-500 text-slate-950 font-semibold'
                            : 'bg-emerald-700 text-white font-semibold'
                          : isDarkSky
                            ? 'bg-slate-800 text-slate-200 hover:bg-slate-700'
                            : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                      }`}
                    >
                      {opt.label}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Time of Day */}
            <div className="mt-3.5 pt-3 border-t border-current/10">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <label htmlFor="debug-time-slider" className="text-xs font-semibold">
                  Sky &amp; Sunlight
                </label>
                <div className="flex items-center gap-2">
                  <span className={`text-xs tabular-nums ${textMutedClass}`}>
                    {overrideHours === null
                      ? `Live (${timeInfo.formattedTime})`
                      : formatSliderHour(overrideHours)}
                  </span>
                  {overrideHours !== null && (
                    <button
                      type="button"
                      onClick={() => onChangeOverrideHours(null)}
                      className={`min-h-[44px] px-3 rounded-xl text-xs font-medium ${
                        isDarkSky
                          ? 'bg-slate-800 text-emerald-300'
                          : 'bg-slate-100 text-emerald-800'
                      }`}
                    >
                      Auto
                    </button>
                  )}
                </div>
              </div>
              <input
                id="debug-time-slider"
                type="range"
                min={0}
                max={23.75}
                step={0.25}
                value={overrideHours ?? timeInfo.hoursFloat}
                onChange={(e) => onChangeOverrideHours(Number(e.target.value))}
                className={`atoll-slider mt-1 w-full ${
                  isDarkSky
                    ? '[&::-webkit-slider-runnable-track]:bg-slate-700 [&::-moz-range-track]:bg-slate-700'
                    : '[&::-webkit-slider-runnable-track]:bg-slate-200 [&::-moz-range-track]:bg-slate-200'
                }`}
              />
              <div className="mt-1.5 grid grid-cols-4 gap-1.5">
                {[
                  { label: 'Dawn', hrs: 6.5 },
                  { label: 'Noon', hrs: 13 },
                  { label: 'Sunset', hrs: 17.75 },
                  { label: 'Night', hrs: 22 },
                ].map((preset) => {
                  const active =
                    overrideHours !== null && Math.abs(overrideHours - preset.hrs) < 0.3;
                  return (
                    <button
                      key={preset.label}
                      type="button"
                      aria-pressed={active}
                      onClick={() => onChangeOverrideHours(preset.hrs)}
                      className={`min-h-[44px] px-2 rounded-xl text-xs font-medium transition-colors ${
                        active
                          ? isDarkSky
                            ? 'bg-emerald-500 text-slate-950 font-semibold'
                            : 'bg-emerald-700 text-white font-semibold'
                          : isDarkSky
                            ? 'bg-slate-800 text-slate-200 hover:bg-slate-700'
                            : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                      }`}
                    >
                      {preset.label}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Layer Preview 1-10 */}
            <div className="mt-3.5 pt-3 border-t border-current/10">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <label htmlFor="debug-layer-slider" className="text-xs font-semibold">
                  Preview Layer (1–10)
                </label>
                <div className="flex items-center gap-2">
                  <span className={`text-xs tabular-nums ${textMutedClass}`}>
                    {previewLayer === null
                      ? `Live (${island.unlockedLayer})`
                      : `Preview (${previewLayer})`}
                  </span>
                  {previewLayer !== null && (
                    <button
                      type="button"
                      onClick={() => onChangePreviewLayer(null)}
                      className={`min-h-[44px] px-3 rounded-xl text-xs font-medium ${
                        isDarkSky
                          ? 'bg-slate-800 text-emerald-300'
                          : 'bg-slate-100 text-emerald-800'
                      }`}
                    >
                      Auto
                    </button>
                  )}
                </div>
              </div>
              <input
                id="debug-layer-slider"
                type="range"
                min={1}
                max={MAX_LAYER}
                step={1}
                value={displayLayer}
                onChange={(e) => onChangePreviewLayer(Number(e.target.value) as LayerSlot)}
                className={`atoll-slider mt-1 w-full ${
                  isDarkSky
                    ? '[&::-webkit-slider-runnable-track]:bg-slate-700 [&::-moz-range-track]:bg-slate-700'
                    : '[&::-webkit-slider-runnable-track]:bg-slate-200 [&::-moz-range-track]:bg-slate-200'
                }`}
              />
            </div>

            {/* Growth Style & Biome Preview */}
            <div className="mt-3 pt-3 border-t border-current/10 space-y-2.5">
              <div>
                <div className="flex flex-wrap items-center justify-between gap-2 mb-1.5">
                  <span className="text-xs font-semibold">Preview Style</span>
                  {previewStack !== null && (
                    <button
                      type="button"
                      onClick={() => onChangePreviewStack(null)}
                      className={`min-h-[44px] px-2.5 rounded-lg text-xs font-medium ${
                        isDarkSky ? 'text-emerald-300' : 'text-emerald-700'
                      }`}
                    >
                      Reset
                    </button>
                  )}
                </div>
                <div className="grid grid-cols-2 gap-1.5">
                  {(['stillwater', 'wildfire'] as StackId[]).map((sid) => {
                    const active = (previewStack ?? island.stackId) === sid;
                    return (
                      <button
                        key={sid}
                        type="button"
                        aria-pressed={active}
                        onClick={() => onChangePreviewStack(sid === island.stackId ? null : sid)}
                        className={`min-h-[44px] px-2.5 py-1.5 rounded-xl text-xs font-medium transition-colors ${
                          active
                            ? isDarkSky
                              ? 'bg-emerald-500 text-slate-950 font-semibold'
                              : 'bg-emerald-700 text-white font-semibold'
                            : isDarkSky
                              ? 'bg-slate-800 text-slate-200 hover:bg-slate-700'
                              : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                        }`}
                      >
                        {STACK_DEFS[sid].name}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div>
                <div className="flex flex-wrap items-center justify-between gap-2 mb-1.5">
                  <span className="text-xs font-semibold">Preview Biome</span>
                  {previewBiome !== null && (
                    <button
                      type="button"
                      onClick={() => onChangePreviewBiome(null)}
                      className="min-h-[44px] px-2.5 rounded-lg text-xs font-medium text-emerald-600"
                    >
                      Reset
                    </button>
                  )}
                </div>
                <div className="grid grid-cols-2 gap-1.5">
                  {ALL_BIOME_IDS.map((bid) => {
                    const active = effectiveBiome === bid;
                    return (
                      <button
                        key={bid}
                        type="button"
                        aria-pressed={active}
                        onClick={() => onChangePreviewBiome(bid)}
                        className={`min-h-[44px] px-2.5 py-1.5 rounded-xl text-xs font-medium transition-colors ${
                          active
                            ? isDarkSky
                              ? 'bg-emerald-500 text-slate-950 font-semibold'
                              : 'bg-emerald-700 text-white font-semibold'
                            : isDarkSky
                              ? 'bg-slate-800 text-slate-200 hover:bg-slate-700'
                              : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                        }`}
                      >
                        {BIOME_DEFS[bid].name}
                      </button>
                    );
                  })}
                </div>
              </div>

              {onToggleDof && (
                <div className="flex items-center justify-between gap-2 pt-2 border-t border-current/10">
                  <span className="text-xs font-semibold">Camera Depth Focus</span>
                  <button
                    type="button"
                    aria-pressed={dofEnabled}
                    onClick={onToggleDof}
                    className={`min-h-[44px] px-3.5 rounded-xl text-xs font-semibold transition-colors ${
                      dofEnabled
                        ? isDarkSky
                          ? 'bg-emerald-500 text-slate-950'
                          : 'bg-emerald-700 text-white'
                        : isDarkSky
                          ? 'bg-slate-800 text-slate-200 hover:bg-slate-700'
                          : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                    }`}
                  >
                    {dofEnabled ? 'Bokeh On' : 'Off'}
                  </button>
                </div>
              )}
            </div>

            {confirmResetAll ? (
              <div
                className={`mt-3 rounded-2xl border p-3 ${
                  isDarkSky
                    ? 'bg-rose-500/12 border-rose-400/35'
                    : 'bg-rose-50 border-rose-300'
                }`}
              >
                <p className="text-xs font-semibold leading-snug">
                  Reset all saved islands?
                </p>
                <p className="mt-0.5 text-xs opacity-80 leading-snug">
                  This deletes every saved island and starts a fresh one.
                </p>
                <div className="mt-2.5 flex justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setConfirmResetAll(false)}
                    className={`min-h-[44px] px-3.5 rounded-xl text-xs font-semibold border transition-colors ${
                      isDarkSky
                        ? 'bg-slate-900/80 border-white/15 text-slate-200 hover:bg-slate-800'
                        : 'bg-white border-slate-300 text-slate-800 hover:bg-slate-100'
                    }`}
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setConfirmResetAll(false);
                      onResetAll();
                    }}
                    className={`min-h-[44px] px-3.5 rounded-xl text-xs font-semibold transition-colors ${
                      isDarkSky
                        ? 'bg-rose-500 text-slate-950 hover:bg-rose-400'
                        : 'bg-rose-600 text-white hover:bg-rose-700'
                    }`}
                  >
                    Confirm Reset
                  </button>
                </div>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => setConfirmResetAll(true)}
                className={`mt-3 w-full min-h-[44px] rounded-xl text-xs font-medium transition-colors ${
                  isDarkSky
                    ? 'bg-slate-800/80 text-slate-200 hover:bg-slate-800'
                    : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                }`}
              >
                Reset All Saved Islands
              </button>
            )}
          </section>
        )}

        {/* Cosmic Scale Navigation Footer */}
        {isCosmicView && !debugOpen && !hasOpenModal && (
          <div className="pointer-events-auto w-full max-w-md flex flex-col items-center gap-2">
            <p className={`text-xs sm:text-sm font-medium text-center ${heroSubClass}`}>
              Pinch or scroll to zoom · Tap any glowing orb to visit
            </p>
            {onReturnFromCosmos && (
              <button
                type="button"
                onClick={onReturnFromCosmos}
                className={`min-h-[48px] px-5 inline-flex items-center justify-center gap-2 rounded-2xl border font-display text-sm font-semibold transition-transform active:scale-95 motion-reduce:active:scale-100 ${dockSurfaceClass}`}
              >
                <RotateCcw className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>Return to {island.islandName}</span>
              </button>
            )}
          </div>
        )}

        {/* Zen / Pure Island Mode Return Chip */}
        {controlsHidden && !isCosmicView && !debugOpen && !hasOpenModal && onToggleControlsHidden && (
          <div className="pointer-events-auto w-full max-w-md flex items-center justify-between gap-2">
            <span className={`text-xs font-medium ${heroSubClass}`}>
              {showRelicHint ? 'Tap world objects or relic to interact' : `${health.label} · ${waterPct}% Water`}
            </span>
            <button
              type="button"
              onClick={onToggleControlsHidden}
              className={`min-h-[44px] px-4 inline-flex items-center gap-1.5 rounded-2xl border text-xs font-semibold transition-transform active:scale-95 motion-reduce:active:scale-100 ${dockSurfaceClass}`}
            >
              <Eye className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>Show Controls</span>
            </button>
          </div>
        )}

        {/* Streamlined Mobile-First Bottom Thumb Dock */}
        {showDock && (
          <nav
            ref={dockNavRef}
            aria-label="Island Controls"
            className="pointer-events-auto relative w-full max-w-md shrink-0 space-y-2"
          >
            {/* Expandable Overflow "More" Popover (Clean Progressive Disclosure) */}
            {moreMenuOpen && (
              <div
                className={`atoll-enter rounded-3xl border p-3 ${dockSurfaceClass}`}
                role="region"
                aria-label="More island options"
              >
                <div className="flex items-center justify-between px-1 pb-2 border-b border-current/10">
                  <span className="font-display text-xs font-semibold">
                    More Options · {relicDef.name}
                  </span>
                  <button
                    type="button"
                    onClick={() => setMoreMenuOpen(false)}
                    aria-label="Close more options"
                    className={`min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl ${subtleHoverClass}`}
                  >
                    <X className="h-4 w-4" aria-hidden="true" />
                  </button>
                </div>

                <div className="mt-2 grid grid-cols-2 gap-1.5">
                  <button
                    type="button"
                    onClick={() => {
                      setMoreMenuOpen(false);
                      onOpenEcology('chronicle');
                    }}
                    className={`min-h-[44px] px-3 inline-flex items-center gap-2 rounded-2xl border text-xs font-medium transition-colors ${secondaryBtnClass}`}
                  >
                    <History className="h-4 w-4 shrink-0" aria-hidden="true" />
                    <span>History</span>
                  </button>

                  {hasMossLibrary && onOpenChronicleMemory && (
                    <button
                      type="button"
                      onClick={() => {
                        setMoreMenuOpen(false);
                        onOpenChronicleMemory();
                      }}
                      className={`min-h-[44px] px-3 inline-flex items-center gap-2 rounded-2xl border text-xs font-medium transition-colors ${secondaryBtnClass}`}
                    >
                      <BookOpen className="h-4 w-4 shrink-0" aria-hidden="true" />
                      <span>Quiet Memory</span>
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={() => {
                      setMoreMenuOpen(false);
                      onOpenNewIsland();
                    }}
                    className={`min-h-[44px] px-3 inline-flex items-center gap-2 rounded-2xl border text-xs font-medium transition-colors ${secondaryBtnClass}`}
                  >
                    <Plus className="h-4 w-4 shrink-0" aria-hidden="true" />
                    <span>{islandCount >= MAX_SAVED_ISLANDS ? 'Archive 6/6' : 'New Island'}</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setMoreMenuOpen(false);
                      onToggleDebug();
                    }}
                    className={`min-h-[44px] px-3 inline-flex items-center gap-2 rounded-2xl border text-xs font-medium transition-colors ${secondaryBtnClass}`}
                  >
                    <SlidersHorizontal className="h-4 w-4 shrink-0" aria-hidden="true" />
                    <span>Time &amp; Weather</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setMoreMenuOpen(false);
                      onResetCamera();
                    }}
                    className={`min-h-[44px] px-3 inline-flex items-center gap-2 rounded-2xl border text-xs font-medium transition-colors ${secondaryBtnClass}`}
                  >
                    <RotateCcw className="h-4 w-4 shrink-0" aria-hidden="true" />
                    <span>Reset View</span>
                  </button>

                  {onZoomToCosmos && (
                    <button
                      type="button"
                      onClick={() => {
                        setMoreMenuOpen(false);
                        onZoomToCosmos();
                      }}
                      className={`min-h-[44px] px-3 inline-flex items-center gap-2 rounded-2xl border text-xs font-medium transition-colors ${secondaryBtnClass}`}
                    >
                      <Sparkles className="h-4 w-4 shrink-0" aria-hidden="true" />
                      <span>Cosmos</span>
                    </button>
                  )}

                  {onToggleControlsHidden && (
                    <button
                      type="button"
                      onClick={() => {
                        setMoreMenuOpen(false);
                        onToggleControlsHidden();
                      }}
                      className={`min-h-[44px] px-3 inline-flex items-center gap-2 rounded-2xl border text-xs font-medium transition-colors ${secondaryBtnClass}`}
                    >
                      <EyeOff className="h-4 w-4 shrink-0" aria-hidden="true" />
                      <span>Hide Controls</span>
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={() => {
                      setMoreMenuOpen(false);
                      onRequestExit();
                    }}
                    className={`min-h-[44px] px-3 inline-flex items-center gap-2 rounded-2xl border text-xs font-medium transition-colors ${secondaryBtnClass}`}
                  >
                    <LogOut className="h-4 w-4 shrink-0" aria-hidden="true" />
                    <span>Save &amp; Exit</span>
                  </button>
                </div>

                {displayLayer >= 10 && island.grownSubIslands.length > 0 && (
                  <div className="mt-2 pt-2 border-t border-current/10 flex flex-wrap gap-1.5">
                    {island.grownSubIslands.map((subId) => {
                      const def = SUB_ISLAND_CATALOG.find((s) => s.id === subId);
                      if (!def) return null;
                      const focused = focusSubIslandId === subId;
                      return (
                        <button
                          key={subId}
                          type="button"
                          aria-pressed={focused}
                          onClick={() => {
                            setMoreMenuOpen(false);
                            onFocusSubIsland(focused ? null : subId);
                          }}
                          className={`min-h-[44px] px-3 inline-flex items-center gap-1.5 rounded-xl text-xs font-semibold transition-colors ${
                            focused
                              ? isDarkSky
                                ? 'bg-emerald-500 text-slate-950'
                                : 'bg-emerald-700 text-white'
                              : secondaryBtnClass
                          }`}
                        >
                          <Focus className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                          <span>{def.name}</span>
                        </button>
                      );
                    })}
                  </div>
                )}

                {hasTideGate && (
                  <p className={`mt-2 px-1 text-[11px] tabular-nums ${textMutedClass}`}>
                    Lunar Tide: {moonTide.phaseName} · {moonTide.tideStateLabel}
                    {hasBellTower ? ' · Bell calm pace (+25%)' : ''}
                  </p>
                )}
              </div>
            )}

            {/* Main Streamlined Dock Card */}
            <div className={`rounded-3xl border px-3.5 pt-3 pb-2.5 space-y-2.5 ${dockSurfaceClass}`}>
              {/* Row 1: <1s Scannable Status (Thriving State + Overall Growth % + Tier Gates + 3 Optimal-Band Meters) */}
              <div className="space-y-1.5">
                <div className="flex items-baseline justify-between gap-2 tabular-nums">
                  <div className="flex items-baseline gap-1.5 min-w-0">
                    <span className={`font-display text-sm font-semibold shrink-0 ${healthBadgeColor}`}>
                      {health.label}
                    </span>
                    <span className={`text-xs opacity-50`} aria-hidden="true">·</span>
                    <button
                      type="button"
                      onClick={() => onOpenEcology('layers')}
                      className={`text-xs font-medium truncate hover:underline ${textMutedClass}`}
                    >
                      {previewLayer !== null
                        ? `Preview ${displayLayer}/10 (${activeOption?.title ?? activeSlotMeta.name})`
                        : nurtureGate.readyToNurture
                          ? `${Math.round(growthPct)}% · Nurture Ready`
                          : nurtureGate.thresholdMet && !nurtureGate.checklistComplete
                            ? `${Math.round(growthPct)}% · Log ${nurtureGate.remainingCount} Species`
                            : `${Math.round(growthPct)}% · ${subLayerSummary}`}
                    </button>
                  </div>

                  <span
                    className={`text-xs font-semibold shrink-0 ${
                      isRechargingAll
                        ? isDarkSky
                          ? 'text-amber-300'
                          : 'text-amber-700'
                        : isDarkSky
                          ? 'text-emerald-300'
                          : 'text-emerald-700'
                    }`}
                  >
                    {isRechargingAll
                      ? `+1 in ${formatDurationCompact(nextChargeWait)}`
                      : `${recharge.charges}/${recharge.maxCharges} ready`}
                  </span>
                </div>

                {/* Single Overall Island Growth Bar (0-100%) with 33% / 66% Nurture Gate Ticks */}
                <div
                  role="progressbar"
                  aria-label="Overall island growth"
                  aria-valuenow={Math.round(growthPct)}
                  aria-valuemin={0}
                  aria-valuemax={100}
                  className={`relative h-1.5 w-full rounded-full overflow-hidden ${
                    isDarkSky ? 'bg-slate-800' : 'bg-slate-200/90'
                  }`}
                >
                  <div
                    className={`h-full w-full origin-left rounded-full transition-transform duration-300 motion-reduce:transition-none ${
                      previewLayer === null && nurtureGate.readyToNurture
                        ? 'bg-emerald-400'
                        : previewLayer === null && (nurtureGate.thresholdMet || gateStatus.blockedByThreshold)
                          ? 'bg-amber-500'
                          : 'bg-emerald-500'
                    }`}
                    style={{ transform: `scaleX(${Math.max(0.02, Math.min(1, growthPct / 100))})` }}
                  />
                  <span
                    aria-hidden="true"
                    className={`absolute top-0 bottom-0 left-[33%] w-0.5 ${
                      isDarkSky ? 'bg-slate-950/75' : 'bg-white/90'
                    }`}
                  />
                  <span
                    aria-hidden="true"
                    className={`absolute top-0 bottom-0 left-[66%] w-0.5 ${
                      isDarkSky ? 'bg-slate-950/75' : 'bg-white/90'
                    }`}
                  />
                </div>

                {/* 3-Condition Readout Strip with Green Optimal Bands: Water %, Shelter %, Soil % */}
                <div className="grid grid-cols-3 gap-2 pt-0.5 tabular-nums">
                  {[
                    {
                      label: 'Water',
                      pct: waterPct,
                      band: optimalBands.moisture,
                      inBand: waterInBand,
                      needed: unmetMoisture,
                      target: moistureTarget,
                      barColor: 'bg-sky-500',
                    },
                    {
                      label: 'Shelter',
                      pct: shelterPct,
                      band: optimalBands.shelter,
                      inBand: shelterInBand,
                      needed: unmetShelter,
                      target: shelterTarget,
                      barColor: 'bg-amber-500',
                    },
                    {
                      label: 'Soil',
                      pct: soilPct,
                      band: optimalBands.fertility,
                      inBand: soilInBand,
                      needed: unmetSoil,
                      target: soilTarget,
                      barColor: 'bg-teal-500',
                    },
                  ].map((item) => (
                    <div key={item.label} className="space-y-1">
                      <div className="flex items-baseline justify-between gap-1 text-xs leading-none">
                        <span
                          className={
                            item.needed || item.target
                              ? isDarkSky
                                ? 'font-semibold text-amber-300'
                                : 'font-semibold text-amber-700'
                              : item.inBand
                                ? isDarkSky
                                  ? 'font-semibold text-emerald-300'
                                  : 'font-semibold text-emerald-700'
                                : `font-medium ${textMutedClass}`
                          }
                        >
                          {item.label}
                        </span>
                        <span className="font-semibold">
                          {item.target
                            ? `${item.pct}${item.target.op === 'min' ? `/${item.target.pct}%` : `≤${item.target.pct}%`}`
                            : `${item.pct}%`}
                        </span>
                      </div>
                      <div
                        role="progressbar"
                        aria-label={`${item.label} level, optimal green zone ${item.band.min} to ${item.band.max} percent`}
                        aria-valuenow={item.pct}
                        aria-valuemin={0}
                        aria-valuemax={100}
                        className={`relative h-2 w-full rounded-full overflow-hidden ${
                          isDarkSky ? 'bg-slate-800' : 'bg-slate-200/80'
                        }`}
                      >
                        {/* Green Optimal Band Highlight */}
                        <span
                          aria-hidden="true"
                          className={`absolute inset-y-0 rounded-sm ${
                            isDarkSky
                              ? 'bg-emerald-400/28 border-x border-emerald-300/60'
                              : 'bg-emerald-500/28 border-x border-emerald-600/55'
                          }`}
                          style={{
                            left: `${item.band.min}%`,
                            width: `${Math.max(6, item.band.max - item.band.min)}%`,
                          }}
                        />
                        <div
                          className={`relative h-full w-full origin-left rounded-full transition-transform duration-300 motion-reduce:transition-none ${
                            item.needed || item.target
                              ? 'bg-amber-500'
                              : item.inBand
                                ? 'bg-emerald-500'
                                : item.barColor
                          }`}
                          style={{ transform: `scaleX(${Math.max(0.04, Math.min(1, item.pct / 100))})` }}
                        />
                        {item.target && (
                          <span
                            aria-hidden="true"
                            className={`absolute top-0 bottom-0 w-0.5 ${
                              isDarkSky ? 'bg-white/80' : 'bg-slate-900/55'
                            }`}
                            style={{ left: `${Math.min(98, Math.max(2, item.target.pct))}%` }}
                          />
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              {/* Row 2: Contextual Single Focus (Sub-island return OR Branch Choice OR Observatory Starlight) */}
              {focusedSubDef ? (
                <div className="pt-1 border-t border-current/8 flex items-center justify-between gap-2">
                  <span className="text-xs font-medium truncate">
                    Viewing <strong className="font-semibold">{focusedSubDef.name}</strong>
                  </span>
                  <button
                    type="button"
                    onClick={() => onFocusSubIsland(null)}
                    className={`min-h-[44px] px-3 rounded-xl text-xs font-semibold shrink-0 transition-colors ${secondaryBtnClass}`}
                  >
                    Return to Island
                  </button>
                </div>
              ) : previewLayer === null && (earlyFoundationOptions.length > 1 || (developing.slot && developing.options.length > 1)) ? (
                (() => {
                  const targetSlot = (earlyFoundationOptions.length > 1 ? 1 : developing.slot!) as LayerSlot;
                  const options = earlyFoundationOptions.length > 1 ? earlyFoundationOptions : developing.options;
                  const activeChoiceId =
                    earlyFoundationOptions.length > 1 ? island.selectedOptions[1] : developing.selectedId;
                  const activePreviewOpt = getOptionById(activeChoiceId) ?? options[0];
                  const prefNote = activePreviewOpt ? formatConditionPreferenceNote(activePreviewOpt) : null;
                  return (
                    <div className="pt-1.5 border-t border-current/8 space-y-1">
                      <div className="flex items-center justify-between gap-2">
                        <span className={`text-[11px] font-semibold ${textMutedClass}`}>
                          {targetSlot === 1
                            ? 'Bedrock Shape'
                            : targetSlot === 3
                              ? 'Choose Biome Direction'
                              : `Queue ${LAYER_SLOTS[targetSlot - 1].name}`}
                        </span>
                        {activePreviewOpt && (
                          <span className={`text-[11px] truncate ${textMutedClass}`}>
                            {activePreviewOpt.leansToward ?? activePreviewOpt.subtitle}
                            {prefNote ? ` · ${prefNote}` : ''}
                          </span>
                        )}
                      </div>
                      <div className="flex gap-1.5 overflow-x-auto pb-0.5">
                        {options.map((opt) => {
                          const chosen = activeChoiceId === opt.id;
                          return (
                            <button
                              key={opt.id}
                              type="button"
                              aria-pressed={chosen}
                              onClick={() => onChooseBranch(targetSlot, opt.id)}
                              className={`min-h-[44px] px-3 flex items-center gap-1 rounded-xl text-xs font-semibold whitespace-nowrap shrink-0 transition-transform duration-150 active:scale-[0.97] motion-reduce:active:scale-100 ${
                                chosen
                                  ? isDarkSky
                                    ? 'bg-emerald-500 text-slate-950'
                                    : 'bg-emerald-700 text-white'
                                  : isDarkSky
                                    ? 'bg-slate-800/90 text-slate-200 hover:bg-slate-700'
                                    : 'bg-slate-100 text-slate-800 hover:bg-slate-200/80'
                              }`}
                            >
                              {chosen && <Check className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />}
                              <span>{opt.biomeForkId ? BIOME_DEFS[opt.biomeForkId].name : opt.title}</span>
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  );
                })()
              ) : previewLayer === null && displayLayer >= 10 && displayOptions[10] === 'legacy_stone_observatory' ? (
                <div className="pt-1.5 border-t border-current/8 flex items-center justify-between gap-2">
                  <span className={`text-xs ${textMutedClass}`}>
                    Stone Observatory · Celestial Sky
                  </span>
                  <button
                    type="button"
                    aria-pressed={starryNightFx}
                    onClick={onToggleStarryNightFx}
                    className={`min-h-[44px] px-3 inline-flex items-center gap-1.5 rounded-xl text-xs font-semibold transition-colors ${
                      starryNightFx
                        ? isDarkSky
                          ? 'bg-indigo-400 text-slate-950'
                          : 'bg-indigo-900 text-white'
                        : secondaryBtnClass
                    }`}
                  >
                    <Sparkles className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                    <span>Starry Sky: {starryNightFx ? 'On' : 'Off'}</span>
                  </button>
                </div>
              ) : null}

              {/* Expandable 4-Tend Care Tray (opened by "Care" toggle or tapping the 3D Relic) */}
              {showCareTray && (
                <div className="atoll-enter pt-1.5 border-t border-current/8 space-y-2">
                  <div className="grid grid-cols-4 gap-1.5">
                    {(
                      [
                        {
                          action: 'moisture' as TendAction,
                          label: 'Mist',
                          needed: unmetMoisture,
                          sub: unmetMoisture ? 'Needed' : '+Water',
                          icon: <Droplets className="h-4 w-4 shrink-0" aria-hidden="true" />,
                          cls: isDarkSky
                            ? 'bg-sky-400/20 text-sky-200 hover:bg-sky-400/30'
                            : 'bg-sky-50 text-sky-900 border border-sky-200 hover:bg-sky-100',
                        },
                        {
                          action: 'shelter' as TendAction,
                          label: 'Shelter',
                          needed: unmetShelter,
                          sub: unmetShelter ? 'Needed' : '+Cover',
                          icon: <Shield className="h-4 w-4 shrink-0" aria-hidden="true" />,
                          cls: isDarkSky
                            ? 'bg-amber-400/20 text-amber-200 hover:bg-amber-400/30'
                            : 'bg-amber-50 text-amber-900 border border-amber-200 hover:bg-amber-100',
                        },
                        {
                          action: 'soil' as TendAction,
                          label: 'Soil',
                          needed: unmetSoil,
                          sub: unmetSoil ? 'Needed' : '+Soil',
                          icon: <Sprout className="h-4 w-4 shrink-0" aria-hidden="true" />,
                          cls: isDarkSky
                            ? 'bg-teal-400/20 text-teal-200 hover:bg-teal-400/30'
                            : 'bg-teal-50 text-teal-900 border border-teal-200 hover:bg-teal-100',
                        },
                        {
                          action: 'nurture' as TendAction,
                          label: 'Grow',
                          needed: unmetNurture,
                          sub: unmetNurture ? 'Needed' : '+4.2',
                          icon: <Sparkles className="h-4 w-4 shrink-0" aria-hidden="true" />,
                          cls: isDarkSky
                            ? 'bg-emerald-400/20 text-emerald-200 hover:bg-emerald-400/30'
                            : 'bg-emerald-50 text-emerald-900 border border-emerald-200 hover:bg-emerald-100',
                        },
                      ] as const
                    ).map((btn) => (
                      <button
                        key={btn.action}
                        type="button"
                        onClick={() => onTend(btn.action)}
                        aria-label={`${btn.label} (${btn.sub})`}
                        className={`min-h-[50px] px-1.5 py-1.5 flex flex-col items-center justify-center gap-0.5 rounded-2xl text-xs font-semibold transition-transform duration-150 active:scale-95 motion-reduce:active:scale-100 ${btn.cls} ${
                          btn.needed ? 'ring-2 ring-amber-500/75' : ''
                        } ${isRechargingAll ? 'opacity-65' : ''}`}
                      >
                        {btn.icon}
                        <span>{btn.label}</span>
                        <span className="text-[10px] font-medium opacity-75">{btn.sub}</span>
                      </button>
                    ))}
                  </div>

                  {/* Recharge Strip + Starting Relic Quiet Whisper */}
                  <div className="space-y-1 px-0.5">
                    <div
                      className="grid grid-cols-6 gap-1"
                      aria-label={`${recharge.charges} of ${recharge.maxCharges} tend charges ready`}
                    >
                      {Array.from({ length: recharge.maxCharges }, (_, idx) => {
                        const isFilled = idx < recharge.charges;
                        const isFilling = idx === recharge.charges && recharge.charges < recharge.maxCharges;
                        const fillScale = isFilled ? 1 : isFilling ? recharge.nextChargeProgress : 0;
                        return (
                          <div
                            key={idx}
                            className={`h-1.5 w-full rounded-full overflow-hidden ${
                              isDarkSky ? 'bg-slate-800' : 'bg-slate-200'
                            }`}
                          >
                            <div
                              className={`h-full w-full origin-left rounded-full ${
                                isFilled
                                  ? isDarkSky
                                    ? 'bg-emerald-400'
                                    : 'bg-emerald-600'
                                  : isFilling
                                    ? 'bg-emerald-500/60 transition-transform duration-300'
                                    : 'bg-transparent'
                              }`}
                              style={{ transform: `scaleX(${fillScale})` }}
                            />
                          </div>
                        );
                      })}
                    </div>
                    <div className={`flex items-center justify-between text-[11px] tabular-nums ${textMutedClass}`}>
                      <span>
                        {recharge.charges < recharge.maxCharges
                          ? `Full in ${formatDurationCompact(recharge.fullInSeconds)}`
                          : `Hold ${relicDef.shortName} on island to move it`}
                      </span>
                      <span>
                        {recharge.paceNote ?? (hasBellTower ? 'Calm pace' : health.comfortSummary ?? '')}
                      </span>
                    </div>
                  </div>
                </div>
              )}

              {/* Row 3: One Clear Primary Action + Care Drawer Toggle */}
              <div className="flex items-stretch gap-2">
                <button
                  type="button"
                  onClick={() => {
                    if (primaryMode === 'nurture_milestone') {
                      onTriggerNurtureMilestone?.();
                    } else if (primaryMode === 'open_notebook') {
                      onOpenEcology('journal');
                    } else {
                      onTend(primaryAction);
                    }
                  }}
                  aria-label={`${primaryTitle}. ${primarySub}`}
                  className={`relative overflow-hidden flex-1 min-h-[50px] px-4 py-2 flex items-center justify-between gap-2 rounded-2xl text-left transition-transform duration-150 active:scale-[0.98] motion-reduce:active:scale-100 ${
                    primaryMode === 'nurture_milestone'
                      ? isDarkSky
                        ? 'bg-emerald-400 text-slate-950 hover:bg-emerald-300 ring-2 ring-emerald-200/70'
                        : 'bg-emerald-600 text-white hover:bg-emerald-700 ring-2 ring-emerald-300'
                      : primaryMode === 'open_notebook'
                        ? isDarkSky
                          ? 'bg-amber-400 text-slate-950 hover:bg-amber-300'
                          : 'bg-amber-600 text-white hover:bg-amber-700'
                        : isRechargingAll
                          ? isDarkSky
                            ? 'bg-slate-800 text-slate-300 hover:bg-slate-700'
                            : 'bg-slate-200/90 text-slate-700 hover:bg-slate-200'
                          : isDarkSky
                            ? 'bg-emerald-500 text-slate-950 hover:bg-emerald-400'
                            : 'bg-emerald-700 text-white hover:bg-emerald-800'
                  }`}
                >
                  <span className="flex items-center gap-2.5 min-w-0">
                    {primaryMode === 'open_notebook' ? (
                      <BookOpen className="h-5 w-5 shrink-0" aria-hidden="true" />
                    ) : primaryMode === 'nurture_milestone' ? (
                      <Sparkles className="h-5 w-5 shrink-0" aria-hidden="true" />
                    ) : primaryAction === 'moisture' ? (
                      <Droplets className="h-5 w-5 shrink-0" aria-hidden="true" />
                    ) : primaryAction === 'shelter' ? (
                      <Shield className="h-5 w-5 shrink-0" aria-hidden="true" />
                    ) : primaryAction === 'soil' ? (
                      <Sprout className="h-5 w-5 shrink-0" aria-hidden="true" />
                    ) : (
                      <Sparkles className="h-5 w-5 shrink-0" aria-hidden="true" />
                    )}
                    <span className="min-w-0">
                      <span className="block font-display text-sm font-semibold leading-tight truncate">
                        {primaryTitle}
                      </span>
                      <span className="block text-[11px] opacity-85 leading-tight truncate tabular-nums">
                        {primarySub}
                      </span>
                    </span>
                  </span>
                  {primaryMode === 'tend' && isRechargingAll && (
                    <span
                      aria-hidden="true"
                      className={`pointer-events-none absolute inset-x-0 bottom-0 h-1 origin-left transition-transform duration-300 motion-reduce:transition-none ${
                        isDarkSky ? 'bg-emerald-400/75' : 'bg-emerald-600/75'
                      }`}
                      style={{ transform: `scaleX(${recharge.nextChargeProgress})` }}
                    />
                  )}
                </button>

                <button
                  type="button"
                  onClick={() => (showCareTray ? onCloseRelicMenu() : onOpenRelicMenu())}
                  aria-expanded={showCareTray}
                  aria-label={showCareTray ? 'Collapse all 4 tending actions' : 'Show all 4 tending actions'}
                  className={`min-h-[50px] px-3 inline-flex items-center justify-center gap-1 rounded-2xl border text-xs font-semibold shrink-0 transition-transform duration-150 active:scale-95 motion-reduce:active:scale-100 ${
                    showCareTray
                      ? isDarkSky
                        ? 'bg-emerald-500/20 border-emerald-400/50 text-emerald-200'
                        : 'bg-emerald-50 border-emerald-600/35 text-emerald-900'
                      : secondaryBtnClass
                  }`}
                >
                  <span>Care</span>
                  {showCareTray ? (
                    <ChevronDown className="h-4 w-4 shrink-0" aria-hidden="true" />
                  ) : (
                    <ChevronUp className="h-4 w-4 shrink-0" aria-hidden="true" />
                  )}
                </button>
              </div>

              {/* Row 4: 4-Button Bottom Utility Bar */}
              <div className="pt-1 border-t border-current/8 grid grid-cols-4 gap-1">
                <button
                  type="button"
                  onClick={() => onOpenEcology('layers')}
                  className={`min-h-[44px] px-1 flex flex-col items-center justify-center gap-0.5 rounded-xl text-[11px] font-medium transition-colors ${subtleHoverClass}`}
                >
                  <Layers className="h-4 w-4 shrink-0" aria-hidden="true" />
                  <span>Island</span>
                </button>

                <button
                  type="button"
                  onClick={() => onOpenEcology('journal')}
                  className={`relative min-h-[44px] px-1 flex flex-col items-center justify-center gap-0.5 rounded-xl text-[11px] font-medium transition-colors ${subtleHoverClass}`}
                >
                  <BookOpen className="h-4 w-4 shrink-0" aria-hidden="true" />
                  <span className="tabular-nums">
                    Notebook{' '}
                    {nurtureGate.requiredCount > 0 && nurtureGate.stage < 3
                      ? `${nurtureGate.discoveredCount}/${nurtureGate.requiredCount}`
                      : activeSpecies.length > 0
                        ? `${spottedActiveCount}/${activeSpecies.length}`
                        : ''}
                  </span>
                  {unloggedActiveCount > 0 && (
                    <span
                      aria-hidden="true"
                      className="absolute top-1.5 right-3 h-2 w-2 rounded-full bg-emerald-500"
                    />
                  )}
                </button>

                <button
                  type="button"
                  onClick={() => onOpenEcology('islands')}
                  className={`min-h-[44px] px-1 flex flex-col items-center justify-center gap-0.5 rounded-xl text-[11px] font-medium transition-colors ${subtleHoverClass}`}
                >
                  <Compass className="h-4 w-4 shrink-0" aria-hidden="true" />
                  <span className="tabular-nums">
                    Worlds {islandCount > 1 ? `${islandIndex}/${islandCount}` : ''}
                  </span>
                </button>

                <button
                  type="button"
                  aria-expanded={moreMenuOpen}
                  onClick={() => setMoreMenuOpen((v) => !v)}
                  className={`min-h-[44px] px-1 flex flex-col items-center justify-center gap-0.5 rounded-xl text-[11px] font-medium transition-colors ${
                    moreMenuOpen
                      ? isDarkSky
                        ? 'bg-white/12 text-emerald-300'
                        : 'bg-emerald-950/8 text-emerald-800'
                      : subtleHoverClass
                  }`}
                >
                  <MoreHorizontal className="h-4 w-4 shrink-0" aria-hidden="true" />
                  <span>More</span>
                </button>
              </div>
            </div>
          </nav>
        )}
      </div>
    </div>
  );
}
