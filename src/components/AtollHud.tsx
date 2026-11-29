import {
  BookOpen,
  Check,
  ChevronDown,
  ChevronUp,
  Circle,
  Clock,
  CloudFog,
  CloudRain,
  Compass,
  Droplets,
  Eye,
  EyeOff,
  Focus,
  Layers,
  LogOut,
  Menu,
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
  getOptionById,
  LAYER_SLOTS,
  MAX_LAYER,
  MILESTONE_CATALOG,
  STACK_DEFS,
  SUB_ISLAND_CATALOG,
} from '../game/layerCatalog';
import {
  getDevelopingBranchChoices,
  getEffectiveBiome,
  getIslandHarmonyRank,
  getIslandHealthSummary,
  getNextChargeWaitSeconds,
  getSubIslandUnlockStatus,
  isHarmonicEquilibrium,
  MAX_TEND_CHARGES,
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
  islandCount: number;
  archipelagoMilestones: string[];
  gateStatus: LayerGateStatus;
  nowMs: number;
  hasOpenModal: boolean;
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
  onSimulateHours: (hours: number) => void;
  onResetAll: () => void;
  debugOpen: boolean;
  onToggleDebug: () => void;
  onResetCamera: () => void;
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

const ALL_BIOME_IDS: BiomeId[] = [
  'temperate_grove',
  'coastal_marsh',
  'volcanic_ashland',
  'dry_steppe',
  'fungal_hollow',
];

export function AtollHud({
  island,
  islandCount,
  archipelagoMilestones,
  gateStatus,
  nowMs,
  hasOpenModal,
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
  onSimulateHours,
  onResetAll,
  debugOpen,
  onToggleDebug,
  onResetCamera,
  onRequestExit,
  soundMuted,
  onToggleSoundMuted,
}: AtollHudProps) {
  const isDarkSky =
    timeInfo.nightAmount > 0.42 || weather === 'rain' || weather === 'ash_wind';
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
  const biomeLabel =
    island.unlockedLayer >= 3 || previewBiome !== null
      ? BIOME_DEFS[effectiveBiome].name
      : `Shaping ${BIOME_DEFS[effectiveBiome].name}`;

  const health = getIslandHealthSummary(island, nowMs);
  const harmonyRank = getIslandHarmonyRank(island);
  const inHarmony = isHarmonicEquilibrium(island, nowMs);
  const subIslandStatus = getSubIslandUnlockStatus(island, nowMs);
  const focusedSubDef = focusSubIslandId
    ? SUB_ISLAND_CATALOG.find((s) => s.id === focusSubIslandId) ?? null
    : null;
  const nextChargeWait = getNextChargeWaitSeconds(island, nowMs, archipelagoMilestones);
  const isRechargingAll = island.tendCharges < 1;
  const developing = getDevelopingBranchChoices(island);
  const nextSlotMeta =
    island.unlockedLayer < MAX_LAYER ? LAYER_SLOTS[island.unlockedLayer] : null;
  const hasPreviewOverrides =
    previewLayer !== null ||
    previewStack !== null ||
    previewBiome !== null ||
    overrideHours !== null ||
    overrideWeather !== null;

  const [dockExpanded, setDockExpanded] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [zenMode, setZenMode] = useState(false);
  const [confirmResetAll, setConfirmResetAll] = useState(false);

  const menuContainerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!debugOpen) {
      setConfirmResetAll(false);
    } else {
      setDockExpanded(false);
      setMenuOpen(false);
      setZenMode(false);
    }
  }, [debugOpen]);

  useEffect(() => {
    if (hasOpenModal) {
      setMenuOpen(false);
    }
  }, [hasOpenModal]);

  useEffect(() => {
    if (!menuOpen) return;
    const handlePointerDown = (e: PointerEvent) => {
      if (menuContainerRef.current && !menuContainerRef.current.contains(e.target as Node)) {
        setMenuOpen(false);
      }
    };
    window.addEventListener('pointerdown', handlePointerDown);
    return () => window.removeEventListener('pointerdown', handlePointerDown);
  }, [menuOpen]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (hasOpenModal) return;

      if (e.key === 'Escape') {
        if (menuOpen) {
          e.preventDefault();
          e.stopPropagation();
          setMenuOpen(false);
        } else if (zenMode) {
          e.preventDefault();
          e.stopPropagation();
          setZenMode(false);
        } else if (dockExpanded) {
          e.preventDefault();
          e.stopPropagation();
          setDockExpanded(false);
        }
        return;
      }

      const target = e.target as HTMLElement | null;
      const inInput =
        target?.tagName === 'INPUT' ||
        target?.tagName === 'TEXTAREA' ||
        target?.tagName === 'SELECT';
      if (!inInput && !debugOpen && (e.key === 'h' || e.key === 'H')) {
        setMenuOpen(false);
        setZenMode((prev) => !prev);
      }
    };
    window.addEventListener('keydown', onKeyDown, true);
    return () => window.removeEventListener('keydown', onKeyDown, true);
  }, [debugOpen, dockExpanded, hasOpenModal, menuOpen, zenMode]);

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

  // Calibrated translucent rgba scrims (avoid CSS backdrop-filter over active WebGL canvas per performance guidelines)
  const glassBarClass = isDarkSky
    ? 'bg-slate-950/86 text-slate-100 border-white/16 shadow-sm shadow-black/30'
    : 'bg-white/90 text-slate-900 border-slate-900/12 shadow-sm shadow-slate-900/8';

  const panelSurfaceClass = isDarkSky
    ? 'bg-slate-950/94 text-slate-100 border-white/16 shadow-xl shadow-black/40'
    : 'bg-white/95 text-slate-900 border-slate-900/12 shadow-xl shadow-slate-900/12';

  const subtleHoverClass = isDarkSky
    ? 'hover:bg-white/10 text-slate-100'
    : 'hover:bg-slate-900/6 text-slate-800';

  const accentLinkClass = isDarkSky
    ? 'text-emerald-300 hover:text-emerald-200'
    : 'text-emerald-700 hover:text-emerald-800';

  const textMutedClass = isDarkSky ? 'text-slate-300' : 'text-slate-600';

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

  const compactLayerSummary =
    previewLayer !== null
      ? `Preview ${displayLayer}/10 · ${activeOption?.title ?? activeSlotMeta.name}`
      : nextSlotMeta
        ? `${nextSlotMeta.slot}/10 · ${nextSlotMeta.name}`
        : `10/10 · ${activeOption?.title ?? activeSlotMeta.name}`;

  const hasPendingChoice =
    previewLayer === null && developing.slot !== null && developing.options.length > 1;

  const needsMoistureGate =
    previewLayer === null &&
    gateStatus.requirements.some((req) => !req.met && req.id === 'moisture');
  const needsShelterGate =
    previewLayer === null &&
    gateStatus.requirements.some((req) => !req.met && req.id === 'shelter');
  const needsFertilityGate =
    previewLayer === null &&
    gateStatus.requirements.some((req) => !req.met && req.id === 'fertility');

  if (zenMode && !debugOpen) {
    return (
      <div className="pointer-events-none fixed inset-0 z-10 flex items-end justify-end p-4 sm:p-6 pb-[max(1rem,env(safe-area-inset-bottom))]">
        <button
          type="button"
          onClick={() => setZenMode(false)}
          aria-label="Show island controls"
          className={`pointer-events-auto min-h-[44px] px-4 inline-flex items-center gap-2 rounded-2xl border text-xs font-semibold transition-transform duration-150 active:scale-95 motion-reduce:active:scale-100 ${glassBarClass}`}
        >
          <Eye className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span className="whitespace-nowrap">Show Controls</span>
        </button>
      </div>
    );
  }

  return (
    <div className="pointer-events-none fixed inset-0 z-10 flex flex-col justify-between gap-2 px-3 pt-[max(0.75rem,env(safe-area-inset-top))] pb-[max(0.75rem,env(safe-area-inset-bottom))] sm:p-6">
      {/* Minimal Single-Row Top Bar */}
      <header className="flex items-center justify-between gap-2 sm:gap-4 shrink-0">
        {/* Top-Left Compact Brand & Active Island Switcher */}
        <div
          className={`pointer-events-auto min-w-0 shrink inline-flex items-center gap-0.5 sm:gap-1 rounded-2xl border px-1.5 sm:px-2 py-1 ${glassBarClass}`}
        >
          <button
            type="button"
            onClick={handleTitleTap}
            aria-label="Atoll"
            className="min-h-[38px] px-1.5 sm:px-2 font-display text-base sm:text-xl font-semibold tracking-tight leading-none whitespace-nowrap shrink-0 rounded-xl focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-600"
          >
            Atoll
          </button>
          <span className="h-4 w-px bg-current/15 shrink-0" aria-hidden="true" />
          <button
            type="button"
            onClick={() => onOpenEcology('islands')}
            aria-label={`Switch island (${island.islandName}, Layer ${island.unlockedLayer} of 10)`}
            className={`min-h-[38px] min-w-0 flex-1 px-1.5 sm:px-2 inline-flex items-center gap-1 sm:gap-1.5 rounded-xl text-xs font-medium transition-colors ${subtleHoverClass}`}
          >
            <span className="truncate font-semibold">
              {island.islandName}
            </span>
            <span className={`shrink-0 tabular-nums ${textMutedClass}`}>
              {displayLayer}/10
            </span>
            <ChevronDown className="h-3.5 w-3.5 opacity-70 shrink-0" aria-hidden="true" />
          </button>
        </div>

        {/* Top-Right Compact Controls & Expandable Menu */}
        <div ref={menuContainerRef} className="pointer-events-auto relative shrink-0">
          <div className={`inline-flex items-center gap-0.5 sm:gap-1 rounded-2xl border p-1 ${glassBarClass}`}>
            {hasPreviewOverrides && !debugOpen && (
              <button
                type="button"
                onClick={onToggleDebug}
                aria-label="Open active preview controls"
                className={`min-h-[38px] px-2 sm:px-2.5 inline-flex items-center gap-1.5 rounded-xl text-xs font-semibold whitespace-nowrap transition-colors ${
                  isDarkSky
                    ? 'bg-emerald-500/20 text-emerald-200 hover:bg-emerald-500/30'
                    : 'bg-emerald-700 text-white hover:bg-emerald-800'
                }`}
              >
                <SlidersHorizontal className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                <span className="hidden sm:inline">Previewing</span>
              </button>
            )}

            <button
              type="button"
              onClick={onToggleSoundMuted}
              aria-label={soundMuted ? 'Unmute ambient sound' : 'Mute ambient sound'}
              aria-pressed={soundMuted}
              title={soundMuted ? 'Unmute sound (V)' : 'Mute sound (V)'}
              className={`min-h-[38px] min-w-[38px] px-2 inline-flex items-center justify-center rounded-xl text-xs font-semibold transition-colors ${subtleHoverClass}`}
            >
              {soundMuted ? (
                <VolumeX className="h-3.5 w-3.5 shrink-0 opacity-75" aria-hidden="true" />
              ) : (
                <Volume2 className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              )}
            </button>

            <button
              type="button"
              onClick={() => {
                setMenuOpen(false);
                onOpenEcology('layers');
              }}
              aria-label="Open 10-layer guide and chronicle"
              className={`min-h-[38px] px-2 sm:px-3 inline-flex items-center gap-1.5 rounded-xl text-xs font-semibold whitespace-nowrap transition-colors ${subtleHoverClass}`}
            >
              <Layers className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span>Guide</span>
            </button>

            <button
              type="button"
              onClick={() => setMenuOpen((prev) => !prev)}
              aria-label={menuOpen ? 'Close menu' : 'Open menu'}
              aria-expanded={menuOpen}
              aria-haspopup="menu"
              className={`min-h-[38px] px-2 sm:px-3 inline-flex items-center gap-1.5 rounded-xl text-xs font-semibold whitespace-nowrap transition-colors ${
                menuOpen
                  ? isDarkSky
                    ? 'bg-white/15 text-white'
                    : 'bg-slate-900/10 text-slate-950'
                  : subtleHoverClass
              }`}
            >
              {menuOpen ? (
                <X className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              ) : (
                <Menu className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              )}
              <span>Menu</span>
            </button>
          </div>

          {menuOpen && (
            <div
              role="menu"
              aria-label="Atoll navigation menu"
              className={`atoll-enter absolute right-0 mt-2 w-60 rounded-2xl border p-1.5 z-20 ${panelSurfaceClass}`}
            >
              <div className="px-2.5 py-1.5 text-xs border-b border-current/10 mb-1">
                <div className="font-medium truncate">
                  {biomeLabel} · {harmonyRank}
                </div>
                <div className={`tabular-nums ${textMutedClass}`}>
                  {timeInfo.formattedTime} · {resolvedWeatherLabel} · {health.label} ({health.score}%)
                </div>
              </div>

              <button
                role="menuitem"
                type="button"
                onClick={() => {
                  setMenuOpen(false);
                  onOpenEcology('journal');
                }}
                className={`w-full min-h-[42px] px-2.5 flex items-center justify-between gap-2 rounded-xl text-xs font-medium whitespace-nowrap transition-colors ${subtleHoverClass}`}
              >
                <span className="inline-flex items-center gap-2">
                  <BookOpen className="h-4 w-4 opacity-80 shrink-0" aria-hidden="true" />
                  <span>Field Journal</span>
                </span>
                <span className={`tabular-nums ${textMutedClass}`}>
                  {archipelagoMilestones.length}/{MILESTONE_CATALOG.length}
                </span>
              </button>

              <button
                role="menuitem"
                type="button"
                onClick={() => {
                  setMenuOpen(false);
                  onOpenEcology('islands');
                }}
                className={`w-full min-h-[42px] px-2.5 flex items-center justify-between gap-2 rounded-xl text-xs font-medium whitespace-nowrap transition-colors ${subtleHoverClass}`}
              >
                <span className="inline-flex items-center gap-2">
                  <Compass className="h-4 w-4 opacity-80 shrink-0" aria-hidden="true" />
                  <span>Saved Islands</span>
                </span>
                <span className={`tabular-nums ${textMutedClass}`}>{islandCount}</span>
              </button>

              <button
                role="menuitem"
                type="button"
                onClick={() => {
                  setMenuOpen(false);
                  onOpenNewIsland();
                }}
                className={`w-full min-h-[42px] px-2.5 flex items-center gap-2 rounded-xl text-xs font-medium whitespace-nowrap transition-colors ${subtleHoverClass}`}
              >
                <Plus className="h-4 w-4 opacity-80 shrink-0" aria-hidden="true" />
                <span>New Island</span>
              </button>

              <button
                role="menuitem"
                type="button"
                onClick={() => {
                  setMenuOpen(false);
                  onToggleDebug();
                }}
                className={`w-full min-h-[42px] px-2.5 flex items-center justify-between gap-2 rounded-xl text-xs font-medium whitespace-nowrap transition-colors ${subtleHoverClass}`}
              >
                <span className="inline-flex items-center gap-2">
                  <SlidersHorizontal className="h-4 w-4 opacity-80 shrink-0" aria-hidden="true" />
                  <span>Preview &amp; Time</span>
                </span>
                {debugOpen && <Check className="h-3.5 w-3.5 text-emerald-500 shrink-0" aria-hidden="true" />}
              </button>

              <button
                role="menuitem"
                type="button"
                onClick={() => {
                  setMenuOpen(false);
                  onResetCamera();
                }}
                className={`w-full min-h-[42px] px-2.5 flex items-center gap-2 rounded-xl text-xs font-medium whitespace-nowrap transition-colors ${subtleHoverClass}`}
              >
                <RotateCcw className="h-4 w-4 opacity-80 shrink-0" aria-hidden="true" />
                <span>Reset View</span>
              </button>

              <button
                role="menuitem"
                type="button"
                onClick={onToggleSoundMuted}
                className={`w-full min-h-[42px] px-2.5 flex items-center justify-between gap-2 rounded-xl text-xs font-medium whitespace-nowrap transition-colors ${subtleHoverClass}`}
              >
                <span className="inline-flex items-center gap-2">
                  {soundMuted ? (
                    <VolumeX className="h-4 w-4 opacity-80 shrink-0" aria-hidden="true" />
                  ) : (
                    <Volume2 className="h-4 w-4 opacity-80 shrink-0" aria-hidden="true" />
                  )}
                  <span>{soundMuted ? 'Sound: Muted' : 'Sound: On'}</span>
                </span>
                <span className={`text-[11px] ${textMutedClass}`}>V</span>
              </button>

              <button
                role="menuitem"
                type="button"
                onClick={() => {
                  setMenuOpen(false);
                  setZenMode(true);
                }}
                className={`w-full min-h-[42px] px-2.5 flex items-center justify-between gap-2 rounded-xl text-xs font-medium whitespace-nowrap transition-colors ${subtleHoverClass}`}
              >
                <span className="inline-flex items-center gap-2">
                  <EyeOff className="h-4 w-4 opacity-80 shrink-0" aria-hidden="true" />
                  <span>Hide Controls</span>
                </span>
                <span className={`text-[11px] ${textMutedClass}`}>H</span>
              </button>

              <div className="my-1 border-t border-current/10" />

              <button
                role="menuitem"
                type="button"
                onClick={() => {
                  setMenuOpen(false);
                  onRequestExit();
                }}
                className={`w-full min-h-[42px] px-2.5 flex items-center gap-2 rounded-xl text-xs font-semibold whitespace-nowrap transition-colors ${subtleHoverClass}`}
              >
                <LogOut className="h-4 w-4 opacity-80 shrink-0" aria-hidden="true" />
                <span>Save &amp; Exit</span>
              </button>
            </div>
          )}
        </div>
      </header>

      {/* Bottom Area: Expandable Preview Drawer OR Minimalist Collapsible Terrarium Bar */}
      <div className="min-h-0 flex-1 flex flex-col items-center justify-end gap-2">
        {debugOpen && (
          <section
            aria-label="Terrarium Simulation and Preview"
            className={`atoll-enter pointer-events-auto min-h-0 w-full max-w-md md:max-w-xl lg:max-w-2xl overflow-y-auto rounded-3xl border p-4 sm:p-5 transition-all select-text ${panelSurfaceClass}`}
          >
            <div className="flex flex-wrap items-center justify-between gap-2 pb-2.5 border-b border-current/10">
              <div>
                <h2 className="font-display text-sm font-semibold">Route &amp; Time Preview</h2>
                <p className={`text-xs ${textMutedClass}`}>
                  {STACK_DEFS[previewStack ?? island.stackId].name} (Provisional)
                </p>
              </div>
              <button
                type="button"
                onClick={onToggleDebug}
                aria-label="Close Route & Time Preview"
                className={`min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl transition-colors ${subtleHoverClass}`}
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>

            {/* Elapsed Time Simulation */}
            <div className="mt-3">
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs mb-1.5">
                <span className="font-semibold flex items-center gap-1.5">
                  <Clock className="h-3.5 w-3.5" aria-hidden="true" />
                  Advance Time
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
                    className={`min-h-[40px] px-2 rounded-xl text-xs font-semibold transition-colors active:scale-95 motion-reduce:active:scale-100 ${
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

            {/* Layer Preview Slider 1-10 */}
            <div className="mt-3.5 pt-3 border-t border-current/10">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <label htmlFor="debug-layer-slider" className="text-xs font-semibold">
                  Layer Preview (1–10)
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

            {/* Provisional Stack & 5-Biome Preview */}
            <div className="mt-3 pt-3 border-t border-current/10 space-y-2.5">
              <div>
                <div className="flex flex-wrap items-center justify-between gap-2 mb-1.5">
                  <span className="text-xs font-semibold">Stack Preview (Provisional)</span>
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
                  <span className="text-xs font-semibold">Biome Preview (5 Provisional)</span>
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
            </div>

            {/* Weather Preview */}
            <div className="mt-3 pt-3 border-t border-current/10">
              <div className="flex flex-wrap items-center justify-between gap-2 mb-1.5">
                <span className="text-xs font-semibold">Weather Preview</span>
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
                      className={`min-h-[38px] px-2 py-1 rounded-xl text-xs font-medium transition-colors ${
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

            {/* Day/Night Lighting Preview */}
            <div className="mt-3 pt-3 border-t border-current/10">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <label htmlFor="debug-time-slider" className="text-xs font-semibold">
                  Day / Night Lighting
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
                      className={`min-h-[38px] px-2 rounded-xl text-xs font-medium transition-colors ${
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

            {confirmResetAll ? (
              <div
                className={`mt-3 rounded-2xl border p-3 ${
                  isDarkSky
                    ? 'bg-rose-500/12 border-rose-400/35'
                    : 'bg-rose-50 border-rose-300'
                }`}
              >
                <p className="text-xs font-semibold leading-snug">
                  Reset all saved worlds?
                </p>
                <p className="mt-0.5 text-xs opacity-80 leading-snug">
                  This permanently deletes every saved island and starts a fresh archipelago.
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
                Reset Archipelago
              </button>
            )}
          </section>
        )}

        {/* Non-blocking Action, Gate & Discovery Cue */}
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

        {/* Sub-Island Focus Return Bar (only visible when zoomed onto a Sub-Island) */}
        {focusedSubDef && !debugOpen && (
          <div
            className={`pointer-events-auto flex items-center gap-2 rounded-2xl border px-3 py-1.5 text-xs font-medium ${glassBarClass}`}
          >
            <Focus className="h-3.5 w-3.5 text-emerald-500 shrink-0" aria-hidden="true" />
            <span className="font-semibold truncate">{focusedSubDef.name}</span>
            <button
              type="button"
              onClick={() => onFocusSubIsland(null)}
              className={`min-h-[36px] px-2.5 inline-flex items-center gap-1 rounded-xl text-xs font-semibold transition-colors ${
                isDarkSky
                  ? 'bg-emerald-500/22 text-emerald-200 hover:bg-emerald-500/32'
                  : 'bg-emerald-700 text-white hover:bg-emerald-800'
              }`}
            >
              <RotateCcw className="h-3 w-3 shrink-0" aria-hidden="true" />
              <span>Main Island</span>
            </button>
          </div>
        )}

        {/* Collapsible Minimalist Terrarium Dock */}
        {!dockExpanded ? (
          <nav
            aria-label="Terrarium summary and quick actions"
            className={`pointer-events-auto shrink-0 w-full max-w-md sm:w-auto sm:min-w-[400px] sm:max-w-xl rounded-2xl border px-2.5 py-1.5 flex items-center justify-between gap-2 transition-shadow duration-200 motion-reduce:transition-none ${glassBarClass} ${
              hudCue && (hudCue.kind === 'emerge' || hudCue.kind === 'biome' || hudCue.kind === 'milestone')
                ? 'ring-2 ring-emerald-500/40'
                : ''
            }`}
          >
            <button
              type="button"
              onClick={() => setDockExpanded(true)}
              aria-label="Expand tending controls"
              aria-expanded={false}
              className={`flex-1 min-w-0 min-h-[42px] px-2 py-1 rounded-xl text-left transition-colors ${subtleHoverClass}`}
            >
              <div className="flex items-baseline justify-between gap-2">
                <span className="font-display text-xs sm:text-sm font-semibold tracking-tight truncate">
                  {compactLayerSummary}
                </span>
                <span
                  className={`text-xs shrink-0 tabular-nums ${
                    previewLayer === null && gateStatus.blockedByThreshold
                      ? isDarkSky
                        ? 'text-amber-300 font-semibold'
                        : 'text-amber-700 font-semibold'
                      : textMutedClass
                  }`}
                >
                  {previewLayer !== null
                    ? 'Preview'
                    : gateStatus.blockedByThreshold
                      ? 'Gate Needed'
                      : nextSlotMeta
                        ? `${Math.round(progressPct)}%`
                        : `${harmonyRank} · ${island.discoveredMilestones.length}/3`}
                  {hasPendingChoice && !gateStatus.blockedByThreshold ? ' · Choice' : ''}
                </span>
              </div>
              <div
                className={`mt-1 h-1 w-full rounded-full overflow-hidden ${
                  isDarkSky ? 'bg-white/12' : 'bg-slate-900/10'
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

            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                onClick={() => onTend('nurture')}
                aria-label={
                  isRechargingAll
                    ? `Tending recharging, ready in ${nextChargeWait} seconds`
                    : `Nurture the developing layer (${island.tendCharges} of ${MAX_TEND_CHARGES} tends remaining)`
                }
                className={`min-h-[42px] px-3 sm:px-3.5 inline-flex items-center gap-1.5 rounded-xl text-xs font-semibold whitespace-nowrap transition-transform duration-150 active:scale-95 motion-reduce:active:scale-100 ${
                  isRechargingAll
                    ? isDarkSky
                      ? 'bg-slate-800 text-slate-300 hover:bg-slate-700'
                      : 'bg-slate-200 text-slate-700 hover:bg-slate-300'
                    : isDarkSky
                      ? 'bg-emerald-500 text-slate-950 hover:bg-emerald-400'
                      : 'bg-slate-900 text-white hover:bg-slate-800'
                }`}
              >
                <Sparkles className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                <span className="tabular-nums">
                  {isRechargingAll
                    ? `Wait ${nextChargeWait}s`
                    : island.tendCharges < MAX_TEND_CHARGES
                      ? `Nurture · ${island.tendCharges}/${MAX_TEND_CHARGES}`
                      : 'Nurture'}
                </span>
              </button>

              <button
                type="button"
                onClick={() => setDockExpanded(true)}
                aria-label="Expand tending drawer"
                aria-expanded={false}
                className={`min-h-[42px] px-2.5 sm:px-3 inline-flex items-center gap-1 rounded-xl border text-xs font-semibold whitespace-nowrap transition-colors ${
                  isDarkSky
                    ? 'border-white/15 bg-white/6 hover:bg-white/12 text-slate-100'
                    : 'border-slate-900/12 bg-slate-900/4 hover:bg-slate-900/8 text-slate-800'
                }`}
              >
                <span>Tend</span>
                <ChevronUp className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              </button>
            </div>
          </nav>
        ) : (
          <nav
            aria-label="Terrarium tending controls"
            className={`pointer-events-auto shrink-0 w-full max-w-md md:max-w-xl lg:max-w-2xl rounded-3xl border px-3.5 py-3 space-y-2.5 transition-shadow duration-300 motion-reduce:transition-none ${panelSurfaceClass} ${
              hudCue && (hudCue.kind === 'emerge' || hudCue.kind === 'biome' || hudCue.kind === 'milestone')
                ? 'ring-2 ring-emerald-500/40'
                : ''
            }`}
          >
            {/* Island Context + Habitat Conditions + Collapse Header */}
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <p className={`text-xs font-medium leading-snug ${textMutedClass} tabular-nums`}>
                  {biomeLabel} · {timeInfo.formattedTime} · {resolvedWeatherLabel} · {health.label} ({health.score}%)
                  {inHarmony && (
                    <span
                      className={`font-semibold ${
                        isDarkSky ? 'text-emerald-300' : 'text-emerald-700'
                      }`}
                    >
                      {' · +15% Harmony'}
                    </span>
                  )}
                </p>
                <p className="text-xs opacity-85 leading-snug tabular-nums mt-0.5">
                  Moisture {Math.round(island.conditions.moisture)}% · Shelter {Math.round(island.conditions.shelter)}% · Fertility {Math.round(island.conditions.fertility)}% · Tends {island.tendCharges}/{MAX_TEND_CHARGES}
                  {island.tendCharges < MAX_TEND_CHARGES && nextChargeWait > 0
                    ? ` (+1 in ${nextChargeWait}s)`
                    : ''}
                </p>
              </div>
              <div className="flex items-center gap-1 shrink-0">
                <button
                  type="button"
                  onClick={() => onOpenEcology('journal')}
                  aria-label="Open Biome Field Journal"
                  className={`min-h-[38px] px-2.5 inline-flex items-center gap-1 rounded-xl text-xs font-semibold whitespace-nowrap transition-colors ${accentLinkClass}`}
                >
                  <BookOpen className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  <span className="tabular-nums">
                    Journal {island.discoveredMilestones.length}/3
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => setDockExpanded(false)}
                  aria-label="Collapse tending controls"
                  aria-expanded={true}
                  className={`min-h-[38px] px-2 inline-flex items-center gap-1 rounded-xl text-xs font-semibold whitespace-nowrap transition-colors ${subtleHoverClass}`}
                >
                  <span className="hidden sm:inline">Minimize</span>
                  <ChevronDown className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                </button>
              </div>
            </div>

            {/* Developing Layer Indicator + Living Gate Requirements */}
            <div className="space-y-1.5">
              <button
                type="button"
                onClick={() => onOpenEcology('layers')}
                aria-label="Open 10-layer guide"
                className="w-full text-left rounded-xl px-2 py-1.5 transition-colors hover:bg-current/5 active:scale-[0.99] motion-reduce:active:scale-100"
              >
                <div className="flex flex-wrap items-baseline justify-between gap-x-2 gap-y-0.5">
                  <div className="font-display text-sm font-semibold tracking-tight leading-snug">
                    {previewLayer !== null
                      ? `Preview ${displayLayer}/10 · ${activeOption?.title ?? activeSlotMeta.name}`
                      : nextSlotMeta
                        ? `Developing ${nextSlotMeta.slot}/10 · ${nextSlotMeta.name}`
                        : `Layer 10/10 · ${activeOption?.title ?? activeSlotMeta.name}`}
                  </div>
                  <span className={`inline-flex items-center gap-1 text-xs shrink-0 tabular-nums ${accentLinkClass}`}>
                    <span>
                      {previewLayer !== null
                        ? activeSlotMeta.name
                        : gateStatus.blockedByThreshold
                          ? 'Gate Needed'
                          : nextSlotMeta
                            ? `${Math.round(progressPct)}%`
                            : harmonyRank}
                    </span>
                    <span>· Guide</span>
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

              {previewLayer === null && gateStatus.requirements.length > 0 && (
                <div className="px-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs leading-snug">
                  <span className={`font-semibold ${textMutedClass}`}>
                    Gate {gateStatus.nextSlot}/10:
                  </span>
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
                      <span>{req.label}</span>
                    </span>
                  ))}
                </div>
              )}
            </div>

            {/* Branch Option Selector */}
            {previewLayer === null && developing.slot && developing.options.length > 1 && (
              <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                <span className="text-xs font-medium opacity-75 shrink-0 mr-0.5">
                  {developing.slot === 3 ? 'Biome fork:' : 'Steer:'}
                </span>
                {developing.options.map((opt) => {
                  const chosen = developing.selectedId === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      aria-pressed={chosen}
                      onClick={() => onChooseBranch(developing.slot!, opt.id)}
                      className={`min-h-[44px] sm:min-h-[40px] px-3 py-1.5 flex items-center gap-1 rounded-xl text-xs font-medium leading-tight whitespace-nowrap transition-transform duration-150 active:scale-[0.96] motion-reduce:active:scale-100 ${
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
            )}

            {/* Late-game Village Plot, Unique Landmark & Sub-Islands Shortcut */}
            {previewLayer === null && displayLayer >= 9 && (
              <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                <button
                  type="button"
                  onClick={() => onOpenEcology('layers')}
                  className={`min-h-[42px] px-3 py-1.5 inline-flex items-center gap-1.5 rounded-xl border text-xs font-semibold transition-colors ${
                    isDarkSky
                      ? 'bg-slate-800/80 border-white/12 text-slate-100 hover:bg-slate-800'
                      : 'bg-slate-100 border-slate-200 text-slate-800 hover:bg-slate-200/80'
                  }`}
                >
                  <Layers className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  <span className="tabular-nums">
                    Village {villageBuilds.length}/3 &amp; Landmark
                  </span>
                </button>

                {displayLayer >= 10 && displayOptions[10] === 'legacy_stone_observatory' && (
                  <button
                    type="button"
                    aria-pressed={starryNightFx}
                    onClick={onToggleStarryNightFx}
                    className={`min-h-[42px] px-3 py-1.5 inline-flex items-center gap-1.5 rounded-xl text-xs font-semibold transition-colors ${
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
                    className={`min-h-[42px] px-3 py-1.5 inline-flex items-center gap-1.5 rounded-xl text-xs font-semibold transition-colors ${
                      isDarkSky
                        ? 'bg-emerald-500/20 text-emerald-200 hover:bg-emerald-500/30'
                        : 'bg-emerald-100 text-emerald-950 hover:bg-emerald-200/80'
                    }`}
                  >
                    <Compass className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                    <span className="tabular-nums">
                      Sub-Islands ({island.grownSubIslands.length}/3)
                    </span>
                  </button>
                )}
              </div>
            )}

            {/* Quick Camera Focus Chips for Grown Sub-Islands */}
            {previewLayer === null &&
              displayLayer >= 10 &&
              island.grownSubIslands.length > 0 && (
                <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                  <button
                    type="button"
                    aria-pressed={focusSubIslandId === null}
                    onClick={() => onFocusSubIsland(null)}
                    className={`min-h-[38px] px-2.5 py-1 rounded-xl text-xs font-semibold transition-colors ${
                      focusSubIslandId === null
                        ? isDarkSky
                          ? 'bg-emerald-500 text-slate-950'
                          : 'bg-emerald-700 text-white'
                        : isDarkSky
                          ? 'bg-slate-800 text-slate-200 hover:bg-slate-700'
                          : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                    }`}
                  >
                    Main Isle
                  </button>
                  {island.grownSubIslands.map((subId) => {
                    const def = SUB_ISLAND_CATALOG.find((s) => s.id === subId);
                    if (!def) return null;
                    const focused = focusSubIslandId === subId;
                    return (
                      <button
                        key={subId}
                        type="button"
                        aria-pressed={focused}
                        onClick={() => onFocusSubIsland(focused ? null : subId)}
                        className={`min-h-[38px] px-2.5 py-1 inline-flex items-center gap-1.5 rounded-xl text-xs font-semibold transition-colors ${
                          focused
                            ? isDarkSky
                              ? 'bg-emerald-500 text-slate-950'
                              : 'bg-emerald-700 text-white'
                            : isDarkSky
                              ? 'bg-slate-800 text-slate-200 hover:bg-slate-700'
                              : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                        }`}
                      >
                        <Focus className="h-3 w-3 shrink-0" aria-hidden="true" />
                        <span>{def.name}</span>
                      </button>
                    );
                  })}
                </div>
              )}

            {/* Terrarium Actions */}
            <div className="grid grid-cols-4 gap-1.5">
              <button
                type="button"
                onClick={() => onTend('moisture')}
                aria-label={
                  needsMoistureGate
                    ? 'Mist island to adjust moisture (needed for next Living Gate)'
                    : 'Mist island to adjust moisture'
                }
                className={`min-h-[48px] px-1.5 sm:px-2.5 py-1.5 flex flex-col sm:flex-row items-center justify-center gap-0.5 sm:gap-1.5 rounded-2xl text-[11px] sm:text-xs font-semibold leading-tight transition-transform duration-150 active:scale-95 motion-reduce:active:scale-100 ${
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
                <Droplets className="h-3.5 w-3.5 shrink-0" />
                <span>Mist</span>
                <span className="hidden sm:inline text-[10px] opacity-55 font-normal">M</span>
              </button>

              <button
                type="button"
                onClick={() => onTend('shelter')}
                aria-label={
                  needsShelterGate
                    ? 'Add shelter and steady canopy windbreak (needed for next Living Gate)'
                    : 'Add shelter and steady canopy windbreak'
                }
                className={`min-h-[48px] px-1.5 sm:px-2.5 py-1.5 flex flex-col sm:flex-row items-center justify-center gap-0.5 sm:gap-1.5 rounded-2xl text-[11px] sm:text-xs font-semibold leading-tight transition-transform duration-150 active:scale-95 motion-reduce:active:scale-100 ${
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
                <Shield className="h-3.5 w-3.5 shrink-0" />
                <span>Shelter</span>
                <span className="hidden sm:inline text-[10px] opacity-55 font-normal">S</span>
              </button>

              <button
                type="button"
                onClick={() => onTend('soil')}
                aria-label={
                  needsFertilityGate
                    ? 'Enrich living soil (needed for next Living Gate)'
                    : 'Enrich living soil'
                }
                className={`min-h-[48px] px-1.5 sm:px-2.5 py-1.5 flex flex-col sm:flex-row items-center justify-center gap-0.5 sm:gap-1.5 rounded-2xl text-[11px] sm:text-xs font-semibold leading-tight transition-transform duration-150 active:scale-95 motion-reduce:active:scale-100 ${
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
                <Sprout className="h-3.5 w-3.5 shrink-0" />
                <span>Soil</span>
                <span className="hidden sm:inline text-[10px] opacity-55 font-normal">F</span>
              </button>

              <button
                type="button"
                onClick={() => onTend('nurture')}
                aria-label={
                  isRechargingAll
                    ? `Tending recharging, ready in ${nextChargeWait} seconds`
                    : `Encourage the developing layer (${island.tendCharges} of ${MAX_TEND_CHARGES} tends remaining)`
                }
                className={`min-h-[48px] px-1.5 sm:px-2.5 py-1.5 flex flex-col sm:flex-row items-center justify-center gap-0.5 sm:gap-1.5 rounded-2xl text-[11px] sm:text-xs font-semibold leading-tight transition-transform duration-150 active:scale-95 motion-reduce:active:scale-100 ${
                  isRechargingAll
                    ? isDarkSky
                      ? 'bg-slate-800 text-slate-300 hover:bg-slate-700'
                      : 'bg-slate-200 text-slate-700 hover:bg-slate-300'
                    : isDarkSky
                      ? 'bg-emerald-500 text-slate-950 hover:bg-emerald-400'
                      : 'bg-slate-900 text-white hover:bg-slate-800'
                }`}
              >
                <Sparkles className="h-3.5 w-3.5 shrink-0" />
                <span className="tabular-nums">
                  {isRechargingAll ? `Wait ${nextChargeWait}s` : 'Nurture'}
                </span>
                {!isRechargingAll && (
                  <span className="hidden sm:inline text-[10px] opacity-60 font-normal">N</span>
                )}
              </button>
            </div>
          </nav>
        )}
      </div>
    </div>
  );
}
