import {
  Check,
  ChevronRight,
  Clock,
  Compass,
  Droplets,
  Layers,
  LogOut,
  Plus,
  RotateCcw,
  Shield,
  SlidersHorizontal,
  Sparkles,
  Sprout,
  X,
} from 'lucide-react';
import { useRef } from 'react';
import type { EcologyTab } from './EcologyDrawer';
import {
  BIOME_DEFS,
  getOptionById,
  LAYER_SLOTS,
  MAX_LAYER,
  STACK_DEFS,
} from '../game/layerCatalog';
import {
  getDevelopingBranchChoices,
  getEffectiveBiome,
  getIslandHealthSummary,
  nextThresholdForLayer,
} from '../game/terrariumEngine';
import {
  BiomeId,
  LayerSlot,
  StackId,
  TendAction,
  TerrariumIslandState,
  TimeInfo,
  WeatherState,
} from '../types/world';

export interface HudFeedbackCue {
  seq: number;
  kind: 'emerge' | 'biome' | 'tend' | 'steer';
  icon: 'moisture' | 'shelter' | 'soil' | 'nurture' | 'steer' | 'emerge' | 'biome';
  title: string;
  detail: string;
}

interface AtollHudProps {
  island: TerrariumIslandState;
  displayLayer: LayerSlot;
  displayBiomeId: BiomeId | null;
  displayOptions: Partial<Record<LayerSlot, string>>;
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
  overrideWeather: WeatherState | null;
  onChangeOverrideWeather: (weather: WeatherState | null) => void;
  hudCue: HudFeedbackCue | null;
  reducedMotion: boolean;
  onTend: (action: TendAction) => void;
  onChooseBranch: (slot: LayerSlot, optionId: string) => void;
  onOpenEcology: (tab?: EcologyTab) => void;
  onOpenNewIsland: () => void;
  onSimulateHours: (hours: number) => void;
  onResetAll: () => void;
  debugOpen: boolean;
  onToggleDebug: () => void;
  onResetCamera: () => void;
  onRequestExit: () => void;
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
  displayLayer,
  displayBiomeId,
  displayOptions,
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
  overrideWeather,
  onChangeOverrideWeather,
  hudCue,
  reducedMotion,
  onTend,
  onChooseBranch,
  onOpenEcology,
  onOpenNewIsland,
  onSimulateHours,
  onResetAll,
  debugOpen,
  onToggleDebug,
  onResetCamera,
  onRequestExit,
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

  const health = getIslandHealthSummary(island);
  const developing = getDevelopingBranchChoices(island);
  const nextSlotMeta =
    island.unlockedLayer < MAX_LAYER ? LAYER_SLOTS[island.unlockedLayer] : null;

  const healthDotColor =
    health.phase === 'thriving'
      ? 'bg-emerald-500'
      : health.phase === 'recovering'
        ? 'bg-amber-400'
        : health.phase === 'stressed'
          ? 'bg-rose-400'
          : 'bg-teal-400';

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

  const surfaceClass = isDarkSky
    ? 'bg-slate-900/92 text-slate-100 border-white/12 shadow-lg shadow-black/30'
    : 'bg-white/94 text-slate-900 border-slate-900/10 shadow-lg shadow-slate-900/10';

  const headerBackingClass = isDarkSky
    ? 'bg-slate-900/82 text-slate-100 border-white/14 shadow-md shadow-black/25'
    : 'bg-white/88 text-slate-900 border-slate-900/10 shadow-md shadow-slate-900/10';

  const subtleBtnClass = isDarkSky
    ? 'bg-slate-900/84 text-slate-100 hover:bg-slate-800 border-white/14'
    : 'bg-white/90 text-slate-800 hover:bg-white border-slate-900/12';

  const accentLinkClass = isDarkSky
    ? 'text-emerald-300 hover:text-emerald-200'
    : 'text-emerald-700 hover:text-emerald-800';

  const textSecondary = isDarkSky ? 'text-slate-200' : 'text-slate-700';

  const weatherOptions: Array<{ value: WeatherState | null; label: string }> = [
    { value: null, label: 'Auto' },
    { value: 'clear', label: 'Clear' },
    { value: 'rain', label: 'Rain' },
    { value: 'mist', label: 'Mist' },
    { value: 'drought', label: 'Dry' },
    { value: 'ash_wind', label: 'Ash' },
    { value: 'spores', label: 'Spores' },
  ];

  const statusLinePrimary = `${island.islandName} · ${biomeLabel} · ${timeInfo.formattedTime}`;
  const statusLineSecondary = `${health.label} · ${health.detail} (${STACK_DEFS[previewStack ?? island.stackId].name})`;

  return (
    <div className="pointer-events-none fixed inset-0 z-10 flex flex-col justify-between gap-2 px-3 pt-[max(0.75rem,env(safe-area-inset-top))] pb-[max(0.75rem,env(safe-area-inset-bottom))] sm:p-6">
      {/* Top Organic Terrarium Header */}
      <header className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between sm:gap-4 shrink-0">
        {/* Readable Brand & Island Summary Card */}
        <div
          className={`pointer-events-auto min-w-0 sm:max-w-lg rounded-2xl border px-3.5 py-2 sm:py-2.5 select-text ${headerBackingClass}`}
        >
          <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
            <button
              type="button"
              onClick={handleTitleTap}
              className="text-left font-display text-xl sm:text-3xl font-semibold tracking-tight leading-tight focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-emerald-600"
              aria-label="Atoll"
            >
              Atoll
            </button>
            <button
              type="button"
              onClick={() => onOpenEcology('islands')}
              aria-label="Switch or view saved islands"
              className={`inline-flex items-center gap-0.5 rounded-lg px-2.5 py-1 text-xs font-semibold transition-colors ${
                isDarkSky
                  ? 'bg-slate-800/80 text-emerald-300 hover:bg-slate-800'
                  : 'bg-slate-100 text-emerald-800 hover:bg-slate-200/80'
              }`}
            >
              <span>Islands</span>
              <ChevronRight className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            </button>
          </div>
          <p className={`mt-1 text-xs sm:text-sm font-medium leading-snug ${textSecondary} tabular-nums`}>
            {statusLinePrimary}
          </p>
          <p className={`mt-0.5 flex items-center gap-1.5 text-xs font-medium leading-snug ${textSecondary}`}>
            <span className={`inline-block h-2 w-2 rounded-full shrink-0 ${healthDotColor}`} aria-hidden="true" />
            <span>{statusLineSecondary}</span>
          </p>
        </div>

        {/* Mobile 5-Action Navigation Row */}
        <nav aria-label="Main screen navigation" className="pointer-events-auto grid grid-cols-5 gap-1 sm:hidden">
          <button
            type="button"
            onClick={() => onOpenEcology('layers')}
            aria-label="Open Guide: 10 Layers, Chronicle, and Islands"
            className={`min-h-[44px] px-1 py-1 flex flex-col items-center justify-center gap-0.5 rounded-2xl border text-[10px] font-semibold leading-none transition-transform duration-150 active:scale-95 motion-reduce:active:scale-100 ${subtleBtnClass}`}
          >
            <Layers className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>Guide</span>
          </button>

          <button
            type="button"
            onClick={onOpenNewIsland}
            aria-label="Start new island"
            className={`min-h-[44px] px-1 py-1 flex flex-col items-center justify-center gap-0.5 rounded-2xl border text-[10px] font-semibold leading-none transition-transform duration-150 active:scale-95 motion-reduce:active:scale-100 ${subtleBtnClass}`}
          >
            <Plus className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>New</span>
          </button>

          <button
            type="button"
            onClick={onToggleDebug}
            aria-label={debugOpen ? 'Close route and time preview' : 'Open route and time preview'}
            aria-expanded={debugOpen}
            className={`min-h-[44px] px-1 py-1 flex flex-col items-center justify-center gap-0.5 rounded-2xl border text-[10px] font-semibold leading-none transition-all duration-150 active:scale-95 motion-reduce:active:scale-100 ${
              debugOpen
                ? isDarkSky
                  ? 'bg-emerald-500/25 text-emerald-200 border-emerald-400/40'
                  : 'bg-emerald-700 text-white border-emerald-700'
                : subtleBtnClass
            }`}
          >
            {debugOpen ? <X className="h-4 w-4 shrink-0" aria-hidden="true" /> : <SlidersHorizontal className="h-4 w-4 shrink-0" aria-hidden="true" />}
            <span>Preview</span>
          </button>

          <button
            type="button"
            onClick={onResetCamera}
            aria-label="Reset camera view"
            className={`min-h-[44px] px-1 py-1 flex flex-col items-center justify-center gap-0.5 rounded-2xl border text-[10px] font-semibold leading-none transition-transform duration-150 active:scale-95 motion-reduce:active:scale-100 ${subtleBtnClass}`}
          >
            <RotateCcw className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>Reset</span>
          </button>

          <button
            type="button"
            onClick={onRequestExit}
            aria-label="Save and exit Atoll"
            className={`min-h-[44px] px-1 py-1 flex flex-col items-center justify-center gap-0.5 rounded-2xl border text-[10px] font-semibold leading-none transition-transform duration-150 active:scale-95 motion-reduce:active:scale-100 ${subtleBtnClass}`}
          >
            <LogOut className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>Exit</span>
          </button>
        </nav>

        {/* Desktop/Tablet Navigation & View Actions */}
        <nav aria-label="Main screen navigation" className="pointer-events-auto hidden sm:flex flex-wrap items-center justify-end gap-2 shrink-0">
          <button
            type="button"
            onClick={() => onOpenEcology('layers')}
            aria-label="Open Guide: 10 Layers, Chronicle, and Islands"
            className={`min-h-[44px] px-3.5 flex items-center justify-center gap-1.5 rounded-2xl border text-xs font-semibold whitespace-nowrap transition-transform duration-150 active:scale-95 motion-reduce:active:scale-100 ${subtleBtnClass}`}
          >
            <Layers className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>Guide</span>
          </button>

          <button
            type="button"
            onClick={onOpenNewIsland}
            aria-label="Start new island"
            className={`min-h-[44px] px-3.5 flex items-center justify-center gap-1.5 rounded-2xl border text-xs font-semibold whitespace-nowrap transition-transform duration-150 active:scale-95 motion-reduce:active:scale-100 ${subtleBtnClass}`}
          >
            <Plus className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>New Island</span>
          </button>

          <button
            type="button"
            onClick={onToggleDebug}
            aria-label={debugOpen ? 'Close route and time preview' : 'Open route and time preview'}
            aria-expanded={debugOpen}
            className={`min-h-[44px] px-3.5 flex items-center justify-center gap-1.5 rounded-2xl border text-xs font-semibold whitespace-nowrap transition-all duration-150 active:scale-95 motion-reduce:active:scale-100 ${
              debugOpen
                ? isDarkSky
                  ? 'bg-emerald-500/25 text-emerald-200 border-emerald-400/40'
                  : 'bg-emerald-700 text-white border-emerald-700'
                : subtleBtnClass
            }`}
          >
            {debugOpen ? <X className="h-4 w-4 shrink-0" aria-hidden="true" /> : <SlidersHorizontal className="h-4 w-4 shrink-0" aria-hidden="true" />}
            <span>Preview</span>
          </button>

          <button
            type="button"
            onClick={onResetCamera}
            aria-label="Reset camera view"
            title="Reset 3D camera angle"
            className={`min-h-[44px] px-3 flex items-center justify-center gap-1.5 rounded-2xl border text-xs font-medium whitespace-nowrap transition-transform duration-150 active:scale-95 motion-reduce:active:scale-100 ${subtleBtnClass}`}
          >
            <RotateCcw className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>Reset View</span>
          </button>

          <button
            type="button"
            onClick={onRequestExit}
            aria-label="Save and exit Atoll"
            className={`min-h-[44px] px-3.5 flex items-center justify-center gap-1.5 rounded-2xl border text-xs font-semibold whitespace-nowrap transition-transform duration-150 active:scale-95 motion-reduce:active:scale-100 ${subtleBtnClass}`}
          >
            <LogOut className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>Exit</span>
          </button>
        </nav>
      </header>

      {/* Bottom Thumb-Zone Terrarium Dock + Optional Simulation Drawer */}
      <div className="min-h-0 flex-1 flex flex-col items-center justify-end gap-2">
        {debugOpen && (
          <section
            aria-label="Terrarium Simulation and Preview"
            className={`pointer-events-auto min-h-0 w-full max-w-md md:max-w-xl lg:max-w-2xl overflow-y-auto rounded-3xl border p-4 sm:p-5 transition-all select-text ${surfaceClass}`}
          >
            <div className="flex flex-wrap items-center justify-between gap-2 pb-2.5 border-b border-current/10">
              <div>
                <h2 className="font-display text-sm font-semibold">Route & Time Preview</h2>
                <p className="text-xs opacity-75">
                  {STACK_DEFS[previewStack ?? island.stackId].name} (Provisional)
                </p>
              </div>
              <button
                type="button"
                onClick={onToggleDebug}
                aria-label="Close Route & Time Preview"
                className={`min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl transition-colors ${
                  isDarkSky ? 'text-slate-200 hover:bg-slate-800' : 'text-slate-600 hover:bg-slate-100'
                }`}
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
                <span className="opacity-75 tabular-nums">
                  Layer {island.unlockedLayer}/10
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
                  <span className="text-xs opacity-75 tabular-nums">
                    {previewLayer === null
                      ? `Live (${island.unlockedLayer})`
                      : `Preview (${previewLayer})`}
                  </span>
                  {previewLayer !== null && (
                    <button
                      type="button"
                      onClick={() => onChangePreviewLayer(null)}
                      className={`min-h-[34px] px-2.5 rounded-lg text-xs font-medium ${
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
                      className={`min-h-[30px] px-2 rounded-lg text-xs font-medium ${accentLinkClass}`}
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
                      className={`min-h-[30px] px-2 rounded-lg text-xs font-medium ${accentLinkClass}`}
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
                <span className="text-xs opacity-75 capitalize">
                  {overrideWeather === null ? `Auto (${weather.replace('_', ' ')})` : overrideWeather.replace('_', ' ')}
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
                  <span className="text-xs opacity-75 tabular-nums">
                    {overrideHours === null
                      ? `Live (${timeInfo.formattedTime})`
                      : formatSliderHour(overrideHours)}
                  </span>
                  {overrideHours !== null && (
                    <button
                      type="button"
                      onClick={() => onChangeOverrideHours(null)}
                      className={`min-h-[34px] px-2.5 rounded-lg text-xs font-medium ${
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
            </div>

            <button
              type="button"
              onClick={onResetAll}
              className={`mt-3 w-full min-h-[42px] rounded-xl text-xs font-medium transition-colors ${
                isDarkSky
                  ? 'bg-slate-800/80 text-slate-200 hover:bg-slate-800'
                  : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
              }`}
            >
              Reset Archipelago
            </button>
          </section>
        )}

        {/* Non-blocking Action & Layer Emergence Cue */}
        {hudCue && !debugOpen && (
          <div
            role="status"
            aria-live="polite"
            className={`pointer-events-none max-w-full sm:max-w-xl flex flex-wrap items-center justify-center gap-x-2 gap-y-0.5 rounded-2xl border px-3.5 py-2 text-xs font-medium shadow-md text-center ${
              reducedMotion ? '' : 'transition-opacity duration-200'
            } ${
              hudCue.kind === 'emerge' || hudCue.kind === 'biome'
                ? isDarkSky
                  ? 'bg-emerald-950/95 text-emerald-100 border-emerald-400/40'
                  : 'bg-emerald-50/98 text-emerald-950 border-emerald-600/30'
                : isDarkSky
                  ? 'bg-slate-900/95 text-slate-100 border-white/15'
                  : 'bg-white/96 text-slate-900 border-slate-900/12'
            }`}
          >
            <span className="inline-flex items-center gap-1.5 font-semibold">
              {hudCue.icon === 'moisture' && <Droplets className="h-3.5 w-3.5 text-sky-500 shrink-0" />}
              {hudCue.icon === 'shelter' && <Shield className="h-3.5 w-3.5 text-amber-500 shrink-0" />}
              {hudCue.icon === 'soil' && <Sprout className="h-3.5 w-3.5 text-teal-500 shrink-0" />}
              {hudCue.icon === 'steer' && <Compass className="h-3.5 w-3.5 text-emerald-500 shrink-0" />}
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

        {/* Primary Living Terrarium Dock */}
        <nav
          aria-label="Terrarium tending controls"
          className={`pointer-events-auto shrink-0 w-full max-w-md md:max-w-xl lg:max-w-2xl rounded-3xl border px-3.5 py-3 space-y-2.5 transition-shadow duration-300 motion-reduce:transition-none ${surfaceClass} ${
            hudCue && (hudCue.kind === 'emerge' || hudCue.kind === 'biome')
              ? 'ring-2 ring-emerald-500/40'
              : ''
          }`}
        >
          {/* Developing Layer Indicator */}
          <button
            type="button"
            onClick={() => onOpenEcology('layers')}
            aria-label="Open 10-layer guide"
            className="w-full text-left rounded-xl px-1.5 py-1 transition-colors hover:bg-current/5 active:scale-[0.99] motion-reduce:active:scale-100"
          >
            <div className="flex flex-wrap items-baseline justify-between gap-x-2 gap-y-0.5">
              <div className="font-display text-sm font-semibold tracking-tight leading-snug">
                {previewLayer !== null
                  ? `Preview ${displayLayer}/10 · ${activeOption?.title ?? activeSlotMeta.name}`
                  : nextSlotMeta
                    ? `Developing ${nextSlotMeta.slot}/10 · ${nextSlotMeta.name}`
                    : `Layer 10/10 · ${activeOption?.title ?? activeSlotMeta.name}`}
              </div>
              <span className="inline-flex items-center gap-0.5 text-xs opacity-80 shrink-0 tabular-nums">
                <span>
                  {previewLayer !== null
                    ? activeSlotMeta.name
                    : nextSlotMeta
                      ? `${Math.round(progressPct)}%`
                      : 'Mature'}
                </span>
                <ChevronRight className="h-3.5 w-3.5 opacity-70" aria-hidden="true" />
              </span>
            </div>
            <div
              className={`mt-1.5 h-1.5 w-full rounded-full overflow-hidden ${
                isDarkSky ? 'bg-slate-800' : 'bg-slate-200'
              }`}
            >
              <div
                className="h-full w-full origin-left rounded-full bg-emerald-500 transition-transform duration-300 motion-reduce:transition-none"
                style={{ transform: `scaleX(${progressPct / 100})` }}
              />
            </div>
            <p className="mt-1.5 text-xs leading-snug opacity-80">
              {activeOption ? activeOption.title : activeSlotMeta.visualSign}
            </p>
          </button>

          {/* Subtle Branch Option Selector (wraps cleanly so every choice is visible on screen) */}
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
                    className={`min-h-[38px] px-3 py-1.5 flex items-center gap-1 rounded-xl text-xs font-medium leading-tight transition-transform duration-150 active:scale-[0.96] motion-reduce:active:scale-100 ${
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

          {/* Small, Clear Terrarium Actions */}
          <div className="grid grid-cols-4 gap-1.5">
            <button
              type="button"
              onClick={() => onTend('moisture')}
              aria-label="Mist island to adjust moisture"
              className={`min-h-[48px] px-1.5 sm:px-2.5 py-1.5 flex flex-col sm:flex-row items-center justify-center gap-0.5 sm:gap-1.5 rounded-2xl text-[11px] sm:text-xs font-semibold leading-tight transition-transform duration-150 active:scale-95 motion-reduce:active:scale-100 ${
                isDarkSky
                  ? 'bg-sky-400/20 text-sky-200 hover:bg-sky-400/30'
                  : 'bg-sky-100 text-sky-950 hover:bg-sky-200/80'
              }`}
            >
              <Droplets className="h-3.5 w-3.5 shrink-0" />
              <span>Mist</span>
            </button>

            <button
              type="button"
              onClick={() => onTend('shelter')}
              aria-label="Add shelter and steady canopy windbreak"
              className={`min-h-[48px] px-1.5 sm:px-2.5 py-1.5 flex flex-col sm:flex-row items-center justify-center gap-0.5 sm:gap-1.5 rounded-2xl text-[11px] sm:text-xs font-semibold leading-tight transition-transform duration-150 active:scale-95 motion-reduce:active:scale-100 ${
                isDarkSky
                  ? 'bg-amber-400/20 text-amber-200 hover:bg-amber-400/30'
                  : 'bg-amber-100 text-amber-950 hover:bg-amber-200/80'
              }`}
            >
              <Shield className="h-3.5 w-3.5 shrink-0" />
              <span>Shelter</span>
            </button>

            <button
              type="button"
              onClick={() => onTend('soil')}
              aria-label="Enrich living soil"
              className={`min-h-[48px] px-1.5 sm:px-2.5 py-1.5 flex flex-col sm:flex-row items-center justify-center gap-0.5 sm:gap-1.5 rounded-2xl text-[11px] sm:text-xs font-semibold leading-tight transition-transform duration-150 active:scale-95 motion-reduce:active:scale-100 ${
                isDarkSky
                  ? 'bg-teal-400/20 text-teal-200 hover:bg-teal-400/30'
                  : 'bg-teal-100 text-teal-950 hover:bg-teal-200/80'
              }`}
            >
              <Sprout className="h-3.5 w-3.5 shrink-0" />
              <span>Soil</span>
            </button>

            <button
              type="button"
              onClick={() => onTend('nurture')}
              aria-label="Encourage the developing layer"
              className={`min-h-[48px] px-1.5 sm:px-2.5 py-1.5 flex flex-col sm:flex-row items-center justify-center gap-0.5 sm:gap-1.5 rounded-2xl text-[11px] sm:text-xs font-semibold leading-tight transition-transform duration-150 active:scale-95 motion-reduce:active:scale-100 ${
                isDarkSky
                  ? 'bg-emerald-500 text-slate-950 hover:bg-emerald-400'
                  : 'bg-slate-900 text-white hover:bg-slate-800'
              }`}
            >
              <Sparkles className="h-3.5 w-3.5 shrink-0" />
              <span>Nurture</span>
            </button>
          </div>
        </nav>
      </div>
    </div>
  );
}
