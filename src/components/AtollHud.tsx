import {
  BookOpen,
  Check,
  ChevronLeft,
  ChevronRight,
  Circle,
  Clock,
  CloudFog,
  CloudRain,
  Compass,
  Droplets,
  Focus,
  History,
  Layers,
  LogOut,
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
  describeSettlementIdentity,
  formatConditionPreferenceNote,
  getMaxSubIslands,
  getMoonTideInfo,
  getOptionById,
  getOptionsForSlot,
  getStartingRelicDef,
  getVillageBuildLimit,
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
  getIslandHarmonyRank,
  getIslandHealthSummary,
  getSubIslandUnlockStatus,
  getTendRechargeDetails,
  getUnlockedPerks,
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

function tendHintActionLabel(hint: TendAction): string {
  if (hint === 'moisture') return 'Mist helps';
  if (hint === 'shelter') return 'Shelter helps';
  if (hint === 'soil') return 'Soil helps';
  return 'Grow aligns';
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
  const biomeLabel =
    island.unlockedLayer >= 3 || previewBiome !== null
      ? effectiveBiomeDef.name
      : `Growing toward ${effectiveBiomeDef.name}`;

  const relicDef = getStartingRelicDef(island.startingRelic);
  const health = getIslandHealthSummary(island, nowMs);
  const harmonyRank = getIslandHarmonyRank(island);
  const unlockedPerks = getUnlockedPerks(archipelagoMilestones);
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
  const villageLimit = getVillageBuildLimit(displayLayer >= 9 ? villageBuilds : []);
  const settlementIdentity =
    displayLayer >= 9
      ? describeSettlementIdentity({
          biomeId: effectiveBiome,
          selectedOptions: displayOptions,
          villageBuilds,
        })
      : null;
  const maxSubIslands = getMaxSubIslands({
    unlockedLayer: displayLayer,
    selectedOptions: displayOptions,
  });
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

  const [confirmResetAll, setConfirmResetAll] = useState(false);

  useEffect(() => {
    if (!debugOpen) {
      setConfirmResetAll(false);
    }
  }, [debugOpen]);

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

  // Calibrated translucent rgba scrims (no CSS backdrop-filter over active WebGL canvas)
  const glassBarClass = isDarkSky
    ? 'bg-slate-950/86 text-slate-100 border-white/16 shadow-sm shadow-black/30'
    : 'bg-white/90 text-slate-900 border-slate-900/12 shadow-sm shadow-slate-900/8';

  const panelSurfaceClass = isDarkSky
    ? 'bg-slate-950/94 text-slate-100 border-white/16 shadow-xl shadow-black/40'
    : 'bg-white/95 text-slate-900 border-slate-900/12 shadow-xl shadow-slate-900/12';

  const subtleHoverClass = isDarkSky
    ? 'hover:bg-white/10 text-slate-100'
    : 'hover:bg-slate-900/6 text-slate-800';

  const secondaryBtnClass = isDarkSky
    ? 'bg-slate-900/75 border-white/12 text-slate-200 hover:bg-slate-800'
    : 'bg-slate-100/90 border-slate-900/10 text-slate-800 hover:bg-slate-200/80';

  const accentLinkClass = isDarkSky
    ? 'text-emerald-300 hover:text-emerald-200'
    : 'text-emerald-700 hover:text-emerald-800';

  const textMutedClass = isDarkSky ? 'text-slate-300' : 'text-slate-600';

  const heroTitleClass = isDarkSky
    ? 'text-white drop-shadow-[0_1px_6px_rgba(0,0,0,0.65)]'
    : 'text-slate-950 drop-shadow-[0_1px_4px_rgba(255,255,255,0.85)]';

  const heroSubClass = isDarkSky
    ? 'text-slate-200/90 drop-shadow-[0_1px_4px_rgba(0,0,0,0.65)]'
    : 'text-slate-800/85 drop-shadow-[0_1px_3px_rgba(255,255,255,0.85)]';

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

  const needsMoistureGate =
    previewLayer === null &&
    gateStatus.requirements.some((req) => !req.met && req.tendHint === 'moisture');
  const needsShelterGate =
    previewLayer === null &&
    gateStatus.requirements.some((req) => !req.met && req.tendHint === 'shelter');
  const needsFertilityGate =
    previewLayer === null &&
    gateStatus.requirements.some((req) => !req.met && req.tendHint === 'soil');
  const needsNurtureGate =
    previewLayer === null &&
    gateStatus.requirements.some((req) => !req.met && req.tendHint === 'nurture');

  const showExpandedRelicMenu = relicMenuOpen && !debugOpen && !hasOpenModal;

  return (
    <div className="pointer-events-none fixed inset-0 z-10 flex flex-col justify-between gap-2 px-3 pt-[max(0.75rem,env(safe-area-inset-top))] pb-[max(0.75rem,env(safe-area-inset-bottom))] sm:p-6">
      {/* Minimized Hero Corner Header */}
      <header className="flex items-start justify-between gap-2 sm:gap-3 shrink-0">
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
              <span className="font-display text-lg sm:text-2xl font-semibold tracking-tight leading-none truncate">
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
                ? `Cosmos · ${islandCount} Saved World${islandCount === 1 ? '' : 's'} · ${archipelagoMilestones.length}/${MILESTONE_CATALOG.length} Discoveries`
                : `${previewLayer !== null ? 'Preview · ' : cameraBand === 'micro' ? 'Micro · ' : ''}Layer ${displayLayer}/10 · ${
                    island.unlockedLayer >= 3 || previewBiome !== null
                      ? effectiveBiomeDef.name
                      : STACK_DEFS[previewStack ?? island.stackId].name
                  } · ${resolvedWeatherLabel}`}
            </span>
          </button>
        </div>

        {/* Top-Right: Quick Archipelago Switcher + Contextual Return + Sound Toggle */}
        <div className="pointer-events-auto flex items-center gap-1.5 sm:gap-2 shrink-0">
          {islandCount > 1 && !isCosmicView && !debugOpen && onStepIsland && (
            <div
              role="group"
              aria-label="Switch saved islands"
              className={`min-h-[44px] inline-flex items-center rounded-2xl border overflow-hidden ${glassBarClass}`}
            >
              <button
                type="button"
                onClick={() => onStepIsland(-1)}
                aria-label="Previous island ([)"
                title="Previous island ([)"
                className={`min-h-[44px] min-w-[36px] sm:min-w-[40px] flex items-center justify-center transition-colors ${subtleHoverClass}`}
              >
                <ChevronLeft className="h-4 w-4 shrink-0" aria-hidden="true" />
              </button>
              <button
                type="button"
                onClick={() => onOpenEcology('islands')}
                aria-label={`Open Islands list (${islandIndex} of ${islandCount})`}
                title="Switch or manage saved islands"
                className={`min-h-[44px] px-2 inline-flex items-center gap-1 text-xs font-semibold tabular-nums border-x border-current/12 transition-colors ${subtleHoverClass}`}
              >
                <Compass className="h-3.5 w-3.5 shrink-0 hidden sm:inline" aria-hidden="true" />
                <span>{islandIndex}/{islandCount}</span>
              </button>
              <button
                type="button"
                onClick={() => onStepIsland(1)}
                aria-label="Next island (])"
                title="Next island (])"
                className={`min-h-[44px] min-w-[36px] sm:min-w-[40px] flex items-center justify-center transition-colors ${subtleHoverClass}`}
              >
                <ChevronRight className="h-4 w-4 shrink-0" aria-hidden="true" />
              </button>
            </div>
          )}

          {isCosmicView && !debugOpen && onReturnFromCosmos && (
            <button
              type="button"
              onClick={onReturnFromCosmos}
              aria-label={`Return to ${island.islandName}`}
              className={`min-h-[44px] px-3.5 inline-flex items-center gap-1.5 rounded-2xl border text-xs font-semibold transition-colors ${glassBarClass}`}
            >
              <RotateCcw className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span>Return to {island.islandName}</span>
            </button>
          )}

          {focusedSubDef && !isCosmicView && !debugOpen && (
            <button
              type="button"
              onClick={() => onFocusSubIsland(null)}
              aria-label={`Return from ${focusedSubDef.name} to main island`}
              className={`min-h-[44px] px-3.5 inline-flex items-center gap-1.5 rounded-2xl border text-xs font-semibold transition-colors ${glassBarClass}`}
            >
              <RotateCcw className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span>Main Island</span>
            </button>
          )}

          {hasPreviewOverrides && !debugOpen && (
            <button
              type="button"
              onClick={onToggleDebug}
              aria-label="Open Time & Weather preview"
              className={`min-h-[44px] px-3 inline-flex items-center gap-1.5 rounded-2xl border text-xs font-semibold transition-colors ${
                isDarkSky
                  ? 'bg-emerald-950/90 border-emerald-400/40 text-emerald-200 hover:bg-emerald-900'
                  : 'bg-emerald-700 border-emerald-800 text-white hover:bg-emerald-800'
              }`}
            >
              <SlidersHorizontal className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span>Preview On</span>
            </button>
          )}

          <button
            type="button"
            onClick={onToggleSoundMuted}
            aria-label={soundMuted ? 'Unmute sound' : 'Mute sound'}
            aria-pressed={soundMuted}
            title={soundMuted ? 'Unmute sound (V)' : 'Mute sound (V)'}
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

      {/* Bottom Area: Transient Cues + Whisper Hint (Minimized) OR Simple Relic Menu OR Time & Weather Drawer */}
      <div className="min-h-0 flex-1 flex flex-col items-center justify-end gap-2">
        {/* Non-blocking Action, Gate, Weather & Discovery Cue */}
        {hudCue && !debugOpen && (
          <div
            role="status"
            aria-live="polite"
            className={`pointer-events-none max-w-full sm:max-w-lg flex flex-wrap items-center justify-center gap-x-2 gap-y-0.5 rounded-2xl border px-3.5 py-2 text-xs font-medium shadow-sm text-center ${
              reducedMotion ? '' : 'transition-opacity duration-200'
            } ${
              hudCue.kind === 'milestone'
                ? isDarkSky
                  ? 'bg-amber-950/94 text-amber-100 border-amber-400/45'
                  : 'bg-amber-50/96 text-amber-950 border-amber-500/35'
                : hudCue.kind === 'emerge' || hudCue.kind === 'biome'
                  ? isDarkSky
                    ? 'bg-emerald-950/94 text-emerald-100 border-emerald-400/40'
                    : 'bg-emerald-50/96 text-emerald-950 border-emerald-600/30'
                  : glassBarClass
            }`}
          >
            <span className="inline-flex items-center gap-1.5 font-semibold">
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
            <span className="opacity-60 hidden sm:inline" aria-hidden="true">·</span>
            <span className="opacity-85">{hudCue.detail}</span>
          </div>
        )}

        {/* Preview & Time Drawer */}
        {debugOpen && (
          <section
            aria-label="Time and Weather Preview"
            className={`atoll-enter pointer-events-auto min-h-0 w-full max-w-md md:max-w-xl overflow-y-auto rounded-3xl border p-4 sm:p-5 transition-all select-text ${panelSurfaceClass}`}
          >
            <div className="flex flex-wrap items-center justify-between gap-2 pb-2.5 border-b border-current/10">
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
                    className={`min-h-[44px] px-2 rounded-xl text-xs font-semibold transition-colors active:scale-95 motion-reduce:active:scale-100 ${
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
              <div className="grid grid-cols-3 sm:grid-cols-4 gap-1.5">
                {weatherOptions.map((opt) => {
                  const active = overrideWeather === opt.value;
                  return (
                    <button
                      key={opt.label}
                      type="button"
                      aria-pressed={active}
                      onClick={() => onChangeOverrideWeather(opt.value)}
                      className={`min-h-[40px] px-2 py-1 rounded-xl text-xs font-medium transition-colors ${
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
                      className={`min-h-[40px] px-3 rounded-lg text-xs font-medium ${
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
                      className={`min-h-[40px] px-2 rounded-xl text-xs font-medium transition-colors ${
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
                      className={`min-h-[40px] px-3 rounded-lg text-xs font-medium ${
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
                      className={`min-h-[40px] px-2.5 rounded-lg text-xs font-medium ${accentLinkClass}`}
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
                        className={`min-h-[40px] px-2.5 py-1.5 rounded-xl text-xs font-medium transition-colors ${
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
                      className={`min-h-[40px] px-2.5 rounded-lg text-xs font-medium ${accentLinkClass}`}
                    >
                      Reset
                    </button>
                  )}
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-1.5">
                  {ALL_BIOME_IDS.map((bid) => {
                    const active = effectiveBiome === bid;
                    return (
                      <button
                        key={bid}
                        type="button"
                        aria-pressed={active}
                        onClick={() => onChangePreviewBiome(bid)}
                        className={`min-h-[40px] px-2.5 py-1.5 rounded-xl text-xs font-medium transition-colors ${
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
                <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-current/10">
                  <span className="text-xs font-semibold">Camera Depth Focus (Bokeh)</span>
                  <button
                    type="button"
                    aria-pressed={dofEnabled}
                    onClick={onToggleDof}
                    className={`min-h-[40px] px-3 rounded-xl text-xs font-semibold transition-colors ${
                      dofEnabled
                        ? isDarkSky
                          ? 'bg-emerald-500 text-slate-950'
                          : 'bg-emerald-700 text-white'
                        : isDarkSky
                          ? 'bg-slate-800 text-slate-200 hover:bg-slate-700'
                          : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                    }`}
                  >
                    {dofEnabled ? 'Soft Bokeh On' : 'Off'}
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
                <div className="mt-2.5 flex flex-wrap justify-end gap-2">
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

        {/* Live Relic Reposition Whisper */}
        {movingRelic && !debugOpen && !hasOpenModal && (
          <div
            role="status"
            aria-live="polite"
            className={`pointer-events-none px-3.5 py-2 rounded-2xl border text-xs font-semibold inline-flex items-center gap-1.5 ${glassBarClass}`}
          >
            <Compass className="h-3.5 w-3.5 text-emerald-500 shrink-0" aria-hidden="true" />
            <span>Drag across the island · Release to snap</span>
          </div>
        )}

        {/* Cosmic Navigation Whisper */}
        {isCosmicView && !relicMenuOpen && !debugOpen && !hasOpenModal && (
          <div
            role="status"
            aria-live="polite"
            className={`pointer-events-none px-4 py-2 text-xs sm:text-sm font-medium tracking-tight text-center ${heroSubClass}`}
          >
            <span>Scroll to zoom · Tap any glowing orb to visit</span>
          </div>
        )}

        {/* Severely Minimized Idle Hero Whisper (shown only until Relic is opened once) */}
        {!isCosmicView && !movingRelic && !relicMenuOpen && !debugOpen && !hasOpenModal && showRelicHint && (
          <button
            type="button"
            onClick={onOpenRelicMenu}
            aria-label={`Tap the glowing ${relicDef.name} on the island to open controls, or hold to move it`}
            className={`pointer-events-auto min-h-[44px] px-4 inline-flex items-center gap-2 text-xs sm:text-sm font-medium tracking-tight transition-opacity hover:opacity-100 ${heroSubClass}`}
          >
            <Sparkles className="h-3.5 w-3.5 text-amber-400 shrink-0" aria-hidden="true" />
            <span>Tap relic for controls · Hold to move</span>
          </button>
        )}

        {/* Relic Menu: Clean, Simple, Plain-Language Control Hub */}
        {showExpandedRelicMenu && (
          <nav
            aria-label="Island Relic Menu"
            className={`atoll-enter pointer-events-auto shrink-0 w-full max-w-md md:max-w-xl max-h-[76dvh] overflow-y-auto rounded-3xl border px-4 py-3.5 sm:px-5 sm:py-4 space-y-3 ${panelSurfaceClass} ${
              hudCue && (hudCue.kind === 'emerge' || hudCue.kind === 'biome' || hudCue.kind === 'milestone')
                ? 'ring-2 ring-emerald-500/40'
                : ''
            }`}
          >
            {/* Simple Header */}
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <div className="flex items-center gap-2 min-w-0">
                  <span
                    aria-hidden="true"
                    className="h-3 w-3 rounded-sm shrink-0 border border-black/20"
                    style={{ backgroundColor: effectiveBiomeDef.accentHex }}
                  />
                  <h2 className="font-display text-base sm:text-lg font-semibold leading-tight truncate">
                    {island.islandName}
                  </h2>
                  {islandCount > 1 && (
                    <span className={`text-xs font-medium tabular-nums shrink-0 ${textMutedClass}`}>
                      ({islandIndex}/{islandCount})
                    </span>
                  )}
                </div>
                <p className={`mt-0.5 text-xs leading-snug ${textMutedClass}`}>
                  {relicDef.name} · {biomeLabel} · {STACK_DEFS[island.stackId].name} · {health.label}
                  {health.alignmentPct !== undefined ? ` (${health.alignmentPct}% fit)` : ''}
                </p>
                <p className={`mt-0.5 text-[11px] leading-snug opacity-80 ${textMutedClass}`}>
                  {health.comfortSummary ?? effectiveBiomeDef.comfortBandLabel}
                  {unlockedPerks.length > 0
                    ? ` · ${unlockedPerks.length} Archipelago Perk${unlockedPerks.length === 1 ? '' : 's'} active`
                    : ''}
                </p>
              </div>
              <button
                type="button"
                onClick={onCloseRelicMenu}
                aria-label="Hide menu and view island"
                className={`min-h-[44px] min-w-[44px] -mr-1.5 -mt-1 flex items-center justify-center rounded-2xl shrink-0 transition-colors ${subtleHoverClass}`}
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>

            {/* 4 Clear Readouts + 6-Segment Tend Recharge Strip */}
            <div
              className={`rounded-2xl border px-2.5 py-2 tabular-nums ${
                isDarkSky ? 'bg-slate-900/70 border-white/10' : 'bg-slate-50 border-slate-900/8'
              }`}
            >
              <div className="grid grid-cols-4 gap-1.5 text-center">
                <div>
                  <div className={`text-[11px] ${textMutedClass}`}>Water</div>
                  <div className="text-xs sm:text-sm font-semibold">
                    {Math.round(island.conditions.moisture)}%
                  </div>
                </div>
                <div>
                  <div className={`text-[11px] ${textMutedClass}`}>Shelter</div>
                  <div className="text-xs sm:text-sm font-semibold">
                    {Math.round(island.conditions.shelter)}%
                  </div>
                </div>
                <div>
                  <div className={`text-[11px] ${textMutedClass}`}>Soil</div>
                  <div className="text-xs sm:text-sm font-semibold">
                    {Math.round(island.conditions.fertility)}%
                  </div>
                </div>
                <div>
                  <div className={`text-[11px] ${textMutedClass}`}>Tends</div>
                  <div className="text-xs sm:text-sm font-semibold">
                    {recharge.charges}/{recharge.maxCharges}
                  </div>
                </div>
              </div>

              <div className="mt-2 pt-2 border-t border-current/10 space-y-1">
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
                                ? isDarkSky
                                  ? 'bg-emerald-400/55 transition-transform duration-300 motion-reduce:transition-none'
                                  : 'bg-emerald-500/60 transition-transform duration-300 motion-reduce:transition-none'
                                : 'bg-transparent'
                          }`}
                          style={{ transform: `scaleX(${fillScale})` }}
                        />
                      </div>
                    );
                  })}
                </div>
                <div className={`flex flex-wrap items-center justify-between gap-x-2 text-[11px] leading-tight ${textMutedClass}`}>
                  <span>
                    {recharge.charges < recharge.maxCharges
                      ? `Next +1 in ${nextChargeWait}s · Full in ${formatDurationCompact(recharge.fullInSeconds)}`
                      : `All ${recharge.maxCharges} tends ready`}
                  </span>
                  {recharge.paceNote ? (
                    <span>{recharge.paceNote}</span>
                  ) : hasBellTower ? (
                    <span>Calm pace (+25%)</span>
                  ) : null}
                </div>
              </div>
            </div>

            {/* Next Layer Goal & Living Gate */}
            <div className="space-y-1.5">
              <button
                type="button"
                onClick={() => onOpenEcology('layers')}
                aria-label="Open Layers and Builds"
                className="w-full text-left rounded-xl px-1.5 py-1 transition-colors hover:bg-current/5"
              >
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <span className="font-display text-sm font-semibold">
                    {previewLayer !== null
                      ? `Preview · Layer ${displayLayer}/10 (${activeOption?.title ?? activeSlotMeta.name})`
                      : nextSlotMeta
                        ? `Next: ${nextSlotMeta.name} (${nextSlotMeta.slot}/10)`
                        : `Max Layer 10/10 · ${harmonyRank}`}
                  </span>
                  <span className={`text-xs font-semibold tabular-nums ${
                    previewLayer === null && gateStatus.blockedByThreshold
                      ? isDarkSky
                        ? 'text-amber-300'
                        : 'text-amber-700'
                      : accentLinkClass
                  }`}>
                    {previewLayer !== null
                      ? 'Preview'
                      : gateStatus.blockedByThreshold && nextThreshold !== null
                        ? `At Gate · ${Math.floor(island.growthPoints)}/${nextThreshold} pts`
                        : nextSlotMeta && nextThreshold !== null
                          ? `${Math.floor(island.growthPoints)}/${nextThreshold} pts (${Math.round(progressPct)}%)`
                          : 'See All'}
                  </span>
                </div>
                <div
                  className={`mt-1.5 h-1.5 w-full rounded-full overflow-hidden ${
                    isDarkSky ? 'bg-slate-800' : 'bg-slate-200'
                  }`}
                >
                  <div
                    className={`h-full w-full origin-left rounded-full transition-transform duration-300 motion-reduce:transition-none ${
                      previewLayer === null && gateStatus.blockedByThreshold
                        ? 'bg-amber-500'
                        : 'bg-emerald-500'
                    }`}
                    style={{ transform: `scaleX(${progressPct / 100})` }}
                  />
                </div>
              </button>

              {previewLayer === null && gateStatus.blockedByThreshold && (
                <p
                  className={`px-1.5 text-[11px] font-medium leading-snug ${
                    isDarkSky ? 'text-amber-300' : 'text-amber-800'
                  }`}
                >
                  Growth threshold reached — fulfill the Living Gate needs below to emerge.
                </p>
              )}

              {previewLayer === null && gateStatus.requirements.length > 0 && (
                <div className="px-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs">
                  <span className={`font-semibold ${textMutedClass}`}>Gate:</span>
                  {gateStatus.requirements.map((req) => (
                    <span
                      key={req.id}
                      className={`inline-flex items-center gap-1 tabular-nums ${
                        req.met
                          ? isDarkSky
                            ? 'text-emerald-300'
                            : 'text-emerald-700'
                          : isDarkSky
                            ? 'text-amber-300 font-medium'
                            : 'text-amber-800 font-medium'
                      }`}
                    >
                      {req.met ? (
                        <Check className="h-3 w-3 shrink-0" aria-hidden="true" />
                      ) : (
                        <Circle className="h-2.5 w-2.5 shrink-0" aria-hidden="true" />
                      )}
                      <span>
                        {req.label}
                        {!req.met && req.currentValue ? ` (now ${req.currentValue})` : ''}
                        {!req.met && req.tendHint ? ` · ${tendHintActionLabel(req.tendHint)}` : ''}
                      </span>
                    </span>
                  ))}
                </div>
              )}
            </div>

            {/* Early Foundation Choice (while still on Layer 1) */}
            {previewLayer === null && earlyFoundationOptions.length > 1 && (
              <div className="space-y-1">
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className={`text-xs font-medium mr-0.5 ${textMutedClass}`}>
                    Bedrock:
                  </span>
                  {earlyFoundationOptions.map((opt) => {
                    const chosen = island.selectedOptions[1] === opt.id;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        aria-pressed={chosen}
                        onClick={() => onChooseBranch(1, opt.id)}
                        className={`min-h-[44px] px-3 py-1.5 flex items-center gap-1 rounded-xl text-xs font-medium whitespace-nowrap transition-transform duration-150 active:scale-[0.96] motion-reduce:active:scale-100 ${
                          chosen
                            ? isDarkSky
                              ? 'bg-emerald-500 text-slate-950 font-semibold'
                              : 'bg-emerald-700 text-white font-semibold'
                            : isDarkSky
                              ? 'bg-slate-800 text-slate-200 hover:bg-slate-700'
                              : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                        }`}
                      >
                        {chosen && <Check className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />}
                        <span>{opt.title}</span>
                      </button>
                    );
                  })}
                </div>
                {(() => {
                  const chosenOpt = getOptionById(island.selectedOptions[1]);
                  if (!chosenOpt) return null;
                  return (
                    <p className={`px-1 text-[11px] leading-snug ${textMutedClass}`}>
                      {chosenOpt.identityTag ? `${chosenOpt.identityTag} · ` : ''}
                      {chosenOpt.leansToward ?? chosenOpt.subtitle}
                    </p>
                  );
                })()}
              </div>
            )}

            {/* Developing Layer Choice */}
            {previewLayer === null && developing.slot && developing.options.length > 1 && (
              <div className="space-y-1">
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className={`text-xs font-medium mr-0.5 ${textMutedClass}`}>
                    {developing.slot === 3
                      ? 'Biome:'
                      : `${LAYER_SLOTS[developing.slot - 1].name}:`}
                  </span>
                  {developing.options.map((opt) => {
                    const chosen = developing.selectedId === opt.id;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        aria-pressed={chosen}
                        onClick={() => onChooseBranch(developing.slot!, opt.id)}
                        className={`min-h-[44px] px-3 py-1.5 flex items-center gap-1 rounded-xl text-xs font-medium whitespace-nowrap transition-transform duration-150 active:scale-[0.96] motion-reduce:active:scale-100 ${
                          chosen
                            ? isDarkSky
                              ? 'bg-emerald-500 text-slate-950 font-semibold'
                              : 'bg-emerald-700 text-white font-semibold'
                            : isDarkSky
                              ? 'bg-slate-800 text-slate-200 hover:bg-slate-700'
                              : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                        }`}
                      >
                        {chosen && <Check className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />}
                        <span>{opt.biomeForkId ? BIOME_DEFS[opt.biomeForkId].name : opt.title}</span>
                      </button>
                    );
                  })}
                </div>
                {(() => {
                  const previewOpt = getOptionById(developing.selectedId) ?? developing.options[0];
                  if (!previewOpt) return null;
                  const prefNote = formatConditionPreferenceNote(previewOpt);
                  return (
                    <p className={`px-1 text-[11px] leading-snug ${textMutedClass}`}>
                      {developing.selectedId ? 'Queued: ' : 'Focus: '}
                      {previewOpt.leansToward ?? previewOpt.subtitle}
                      {prefNote ? ` · ${prefNote}` : ''}
                    </p>
                  );
                })()}
              </div>
            )}

            {/* Late-Game Quick Extras (only appear once unlocked at Layer 9–10) */}
            {previewLayer === null && displayLayer >= 9 && (
              <div className="flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => onOpenEcology('layers')}
                  className={`min-h-[44px] px-3 py-1.5 inline-flex items-center gap-1.5 rounded-xl border text-xs font-semibold transition-colors ${secondaryBtnClass}`}
                >
                  <Layers className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  <span className="tabular-nums">Village ({villageBuilds.length}/{villageLimit})</span>
                </button>

                {hasMossLibrary && (
                  <button
                    type="button"
                    onClick={() => (onOpenChronicleMemory ? onOpenChronicleMemory() : onOpenEcology('chronicle'))}
                    className={`min-h-[44px] px-3 py-1.5 inline-flex items-center gap-1.5 rounded-xl border text-xs font-semibold transition-colors ${secondaryBtnClass}`}
                  >
                    <BookOpen className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                    <span>Memory</span>
                  </button>
                )}

                {hasTideGate && (
                  <span
                    className={`min-h-[44px] px-3 py-1.5 inline-flex items-center gap-1.5 rounded-xl border text-xs font-medium tabular-nums ${secondaryBtnClass}`}
                  >
                    <Droplets className="h-3.5 w-3.5 text-sky-400 shrink-0" aria-hidden="true" />
                    <span>{moonTide.phaseName} · {moonTide.tideStateLabel}</span>
                  </span>
                )}

                {displayLayer >= 10 && displayOptions[10] === 'legacy_stone_observatory' && (
                  <button
                    type="button"
                    aria-pressed={starryNightFx}
                    onClick={onToggleStarryNightFx}
                    className={`min-h-[44px] px-3 py-1.5 inline-flex items-center gap-1.5 rounded-xl text-xs font-semibold transition-colors ${
                      starryNightFx
                        ? isDarkSky
                          ? 'bg-indigo-400 text-slate-950 hover:bg-indigo-300'
                          : 'bg-indigo-900 text-white hover:bg-indigo-800'
                        : isDarkSky
                          ? 'bg-slate-800 text-slate-200 hover:bg-slate-700'
                          : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                    }`}
                  >
                    <Sparkles className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                    <span>Starry Sky: {starryNightFx ? 'On' : 'Off'}</span>
                  </button>
                )}

                {displayLayer >= 10 && subIslandStatus.unlocked && (
                  <button
                    type="button"
                    onClick={() => onOpenEcology('layers')}
                    className={`min-h-[44px] px-3 py-1.5 inline-flex items-center gap-1.5 rounded-xl text-xs font-semibold transition-colors ${
                      isDarkSky
                        ? 'bg-emerald-500/20 text-emerald-200 hover:bg-emerald-500/30'
                        : 'bg-emerald-100 text-emerald-950 hover:bg-emerald-200/80'
                    }`}
                  >
                    <Compass className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                    <span className="tabular-nums">
                      Sub-Islands ({island.grownSubIslands.length}/{maxSubIslands})
                    </span>
                  </button>
                )}

                {displayLayer >= 10 &&
                  island.grownSubIslands.map((subId) => {
                    const def = SUB_ISLAND_CATALOG.find((s) => s.id === subId);
                    if (!def) return null;
                    const focused = focusSubIslandId === subId;
                    return (
                      <button
                        key={subId}
                        type="button"
                        aria-pressed={focused}
                        onClick={() => onFocusSubIsland(focused ? null : subId)}
                        className={`min-h-[44px] px-3 py-1.5 inline-flex items-center gap-1.5 rounded-xl text-xs font-semibold transition-colors ${
                          focused
                            ? isDarkSky
                              ? 'bg-emerald-500 text-slate-950'
                              : 'bg-emerald-700 text-white'
                            : isDarkSky
                              ? 'bg-slate-800 text-slate-200 hover:bg-slate-700'
                              : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                        }`}
                      >
                        <Focus className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                        <span>{def.name}</span>
                      </button>
                    );
                  })}

                {settlementIdentity && (
                  <p className={`w-full px-1 text-[11px] leading-snug ${textMutedClass}`}>
                    {settlementIdentity.matchedPresetTitle ?? `${settlementIdentity.motifTitle} Blend`}
                    {settlementIdentity.activeBuildNames.length > 0
                      ? ` · ${settlementIdentity.activeBuildNames.join(', ')}`
                      : ' · Open commons plaza'}
                  </p>
                )}
              </div>
            )}

            {/* 4 Distinct Tend Buttons */}
            <div className="grid grid-cols-4 gap-1.5">
              <button
                type="button"
                onClick={() => onTend('moisture')}
                aria-label={
                  isRechargingAll
                    ? `Tends recharging, Mist ready in ${nextChargeWait} seconds`
                    : needsMoistureGate
                      ? 'Add mist to raise water (needed for Living Gate)'
                      : 'Add mist to raise water'
                }
                className={`min-h-[54px] px-1.5 py-2 flex flex-col items-center justify-center gap-0.5 rounded-2xl text-xs font-semibold leading-tight transition-transform duration-150 active:scale-95 motion-reduce:active:scale-100 ${
                  isDarkSky
                    ? 'bg-sky-400/20 text-sky-200 hover:bg-sky-400/30'
                    : 'bg-sky-100 text-sky-950 hover:bg-sky-200/80'
                } ${
                  needsMoistureGate
                    ? isDarkSky
                      ? 'ring-2 ring-amber-400/75'
                      : 'ring-2 ring-amber-500/80'
                    : ''
                } ${isRechargingAll ? 'opacity-70' : ''}`}
              >
                <span className="inline-flex items-center gap-1">
                  <Droplets className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  <span>Mist</span>
                </span>
                <span className="text-[10px] font-medium opacity-80 tabular-nums">
                  {needsMoistureGate ? 'Needed · +Water' : isRechargingAll ? 'Resting' : '+Water · +2.4'}
                </span>
              </button>

              <button
                type="button"
                onClick={() => onTend('shelter')}
                aria-label={
                  isRechargingAll
                    ? `Tends recharging, Shelter ready in ${nextChargeWait} seconds`
                    : needsShelterGate
                      ? 'Add shelter (needed for Living Gate)'
                      : 'Add shelter and calm wind'
                }
                className={`min-h-[54px] px-1.5 py-2 flex flex-col items-center justify-center gap-0.5 rounded-2xl text-xs font-semibold leading-tight transition-transform duration-150 active:scale-95 motion-reduce:active:scale-100 ${
                  isDarkSky
                    ? 'bg-amber-400/20 text-amber-200 hover:bg-amber-400/30'
                    : 'bg-amber-100 text-amber-950 hover:bg-amber-200/80'
                } ${
                  needsShelterGate
                    ? isDarkSky
                      ? 'ring-2 ring-amber-400/75'
                      : 'ring-2 ring-amber-500/80'
                    : ''
                } ${isRechargingAll ? 'opacity-70' : ''}`}
              >
                <span className="inline-flex items-center gap-1">
                  <Shield className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  <span>Shelter</span>
                </span>
                <span className="text-[10px] font-medium opacity-80 tabular-nums">
                  {needsShelterGate ? 'Needed · Calm' : isRechargingAll ? 'Resting' : '+Cover · +2.4'}
                </span>
              </button>

              <button
                type="button"
                onClick={() => onTend('soil')}
                aria-label={
                  isRechargingAll
                    ? `Tends recharging, Soil ready in ${nextChargeWait} seconds`
                    : needsFertilityGate
                      ? 'Enrich soil (needed for Living Gate)'
                      : 'Enrich soil fertility'
                }
                className={`min-h-[54px] px-1.5 py-2 flex flex-col items-center justify-center gap-0.5 rounded-2xl text-xs font-semibold leading-tight transition-transform duration-150 active:scale-95 motion-reduce:active:scale-100 ${
                  isDarkSky
                    ? 'bg-teal-400/20 text-teal-200 hover:bg-teal-400/30'
                    : 'bg-teal-100 text-teal-950 hover:bg-teal-200/80'
                } ${
                  needsFertilityGate
                    ? isDarkSky
                      ? 'ring-2 ring-amber-400/75'
                      : 'ring-2 ring-amber-500/80'
                    : ''
                } ${isRechargingAll ? 'opacity-70' : ''}`}
              >
                <span className="inline-flex items-center gap-1">
                  <Sprout className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  <span>Soil</span>
                </span>
                <span className="text-[10px] font-medium opacity-80 tabular-nums">
                  {needsFertilityGate ? 'Needed · +Soil' : isRechargingAll ? 'Resting' : '+Fertile · +2.7'}
                </span>
              </button>

              <button
                type="button"
                onClick={() => onTend('nurture')}
                aria-label={
                  isRechargingAll
                    ? `Tends recharging, ready in ${nextChargeWait} seconds`
                    : gateStatus.blockedByThreshold
                      ? 'Grow paused at Living Gate — fulfill remaining conditions'
                      : `Grow the next layer (${recharge.charges} of ${recharge.maxCharges} tends left)`
                }
                className={`min-h-[54px] px-1.5 py-2 flex flex-col items-center justify-center gap-0.5 rounded-2xl text-xs font-semibold leading-tight transition-transform duration-150 active:scale-95 motion-reduce:active:scale-100 ${
                  isRechargingAll
                    ? isDarkSky
                      ? 'bg-slate-800 text-slate-300 hover:bg-slate-700'
                      : 'bg-slate-200 text-slate-700 hover:bg-slate-300'
                    : isDarkSky
                      ? 'bg-emerald-500 text-slate-950 hover:bg-emerald-400'
                      : 'bg-slate-900 text-white hover:bg-slate-800'
                } ${
                  needsNurtureGate
                    ? isDarkSky
                      ? 'ring-2 ring-amber-400/75'
                      : 'ring-2 ring-amber-500/80'
                    : ''
                }`}
              >
                <span className="inline-flex items-center gap-1">
                  <Sparkles className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  <span className="tabular-nums">
                    {isRechargingAll
                      ? `Wait ${nextChargeWait}s`
                      : gateStatus.blockedByThreshold
                        ? 'At Gate'
                        : 'Grow'}
                  </span>
                </span>
                <span className="text-[10px] font-medium opacity-85 tabular-nums">
                  {isRechargingAll
                    ? 'Recharging'
                    : gateStatus.blockedByThreshold
                      ? 'Needs Gate'
                      : island.unlockedLayer >= MAX_LAYER
                        ? 'Harmony'
                        : 'Align · +4.2'}
                </span>
              </button>
            </div>

            {/* Clean Plain-Language Navigation Grid */}
            <div className="pt-2 border-t border-current/10 flex flex-wrap gap-1.5">
              <button
                type="button"
                onClick={() => onOpenEcology('layers')}
                className={`min-h-[44px] px-3 inline-flex items-center gap-1.5 rounded-xl border text-xs font-medium transition-colors ${secondaryBtnClass}`}
              >
                <Layers className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                <span>Layers &amp; Builds</span>
              </button>

              <button
                type="button"
                onClick={() => onOpenEcology('journal')}
                className={`min-h-[44px] px-3 inline-flex items-center gap-1.5 rounded-xl border text-xs font-medium transition-colors ${secondaryBtnClass}`}
              >
                <BookOpen className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                <span className="tabular-nums">
                  Discoveries ({archipelagoMilestones.length}/{MILESTONE_CATALOG.length})
                </span>
              </button>

              <button
                type="button"
                onClick={() => onOpenEcology('chronicle')}
                className={`min-h-[44px] px-3 inline-flex items-center gap-1.5 rounded-xl border text-xs font-medium transition-colors ${secondaryBtnClass}`}
              >
                <History className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                <span>History</span>
              </button>

              <button
                type="button"
                onClick={() => onOpenEcology('islands')}
                className={`min-h-[44px] px-3 inline-flex items-center gap-1.5 rounded-xl border text-xs font-medium transition-colors ${secondaryBtnClass}`}
              >
                <Compass className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                <span className="tabular-nums">Islands ({islandCount}/{MAX_SAVED_ISLANDS})</span>
              </button>

              <button
                type="button"
                onClick={onOpenNewIsland}
                className={`min-h-[44px] px-3 inline-flex items-center gap-1.5 rounded-xl border text-xs font-medium transition-colors ${
                  islandCount >= MAX_SAVED_ISLANDS ? `${secondaryBtnClass} opacity-75` : secondaryBtnClass
                }`}
              >
                <Plus className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                <span>{islandCount >= MAX_SAVED_ISLANDS ? 'Archive 6/6' : 'New Island'}</span>
              </button>

              <button
                type="button"
                onClick={onToggleDebug}
                className={`min-h-[44px] px-3 inline-flex items-center gap-1.5 rounded-xl border text-xs font-medium transition-colors ${secondaryBtnClass}`}
              >
                <SlidersHorizontal className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                <span>Time &amp; Weather</span>
              </button>

              <button
                type="button"
                onClick={onResetCamera}
                className={`min-h-[44px] px-3 inline-flex items-center gap-1.5 rounded-xl border text-xs font-medium transition-colors ${secondaryBtnClass}`}
              >
                <RotateCcw className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                <span>Reset View</span>
              </button>

              {onZoomToCosmos && (
                <button
                  type="button"
                  onClick={() => {
                    onCloseRelicMenu();
                    onZoomToCosmos();
                  }}
                  title="Zoom out to pastel Cosmos (C)"
                  className={`min-h-[44px] px-3 inline-flex items-center gap-1.5 rounded-xl border text-xs font-medium transition-colors ${secondaryBtnClass}`}
                >
                  <Sparkles className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  <span>Cosmos</span>
                </button>
              )}

              <button
                type="button"
                onClick={onRequestExit}
                className={`min-h-[44px] px-3 inline-flex items-center gap-1.5 rounded-xl border text-xs font-medium transition-colors ${secondaryBtnClass}`}
              >
                <LogOut className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                <span>Save &amp; Exit</span>
              </button>
            </div>
          </nav>
        )}
      </div>
    </div>
  );
}
