import { Check, Circle, Focus, Lock, Pencil, Sparkles, Trash2, X } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import {
  ARCHIPELAGO_PERKS,
  BIOME_DEFS,
  describeSettlementIdentity,
  EXCAVATION_TREASURE_CATALOG,
  formatConditionPreferenceNote,
  getActiveSpeciesForIsland,
  getCompatibleOptionsForSlot,
  getIslandIdentityPath,
  getMaxSubIslands,
  getMoonTideInfo,
  getOptionById,
  getPresetBuildNames,
  getPrimaryPivotDef,
  getStartingRelicDef,
  getSubLayerSummaryLabel,
  getVillageBuildLimit,
  LAYER_CATALOG,
  LAYER_SLOTS,
  MAX_SUB_ISLANDS,
  MILESTONE_CATALOG,
  MOSS_LIBRARY_BONUS_SLOTS,
  STACK_DEFS,
  SUB_ISLAND_CATALOG,
  VILLAGE_BUILD_CATALOG,
  VILLAGE_BUILD_LIMIT,
} from '../game/layerCatalog';
import {
  describeIslandCardSummary,
  getEffectiveBiome,
  getIslandGrowthPct,
  getIslandHarmonyRank,
  getIslandHealthSummary,
  getLayerGateStatus,
  getMilestoneProgressChecklist,
  getNurtureGateStatus,
  getSubIslandUnlockStatus,
  MAX_SAVED_ISLANDS,
  mergeUnlockedUniqueStructures,
} from '../game/terrariumEngine';
import {
  BiomeId,
  LayerSlot,
  SubIslandId,
  TendAction,
  TerrariumIslandState,
  VillageBuildId,
} from '../types/world';
import { useModalFocusTrap } from './useModalFocusTrap';

export type EcologyTab = 'layers' | 'journal' | 'chronicle' | 'islands';

interface EcologyDrawerProps {
  open: boolean;
  activeTab: EcologyTab;
  onChangeTab: (tab: EcologyTab) => void;
  isDarkSky: boolean;
  island: TerrariumIslandState;
  allIslands: TerrariumIslandState[];
  archipelagoMilestones: string[];
  unlockedUniqueStructures?: readonly string[];
  nowMs: number;
  overrideHours: number | null;
  focusSubIslandId: SubIslandId | null;
  onSwitchIsland: (islandId: string) => void;
  onRenameIsland?: (islandId: string, nextName: string) => void;
  onDeleteIsland: (islandId: string) => void;
  onSetPreferredBiome: (biomeId: BiomeId | null) => void;
  onChooseBranch: (slot: LayerSlot, optionId: string) => void;
  onToggleVillageBuild: (buildId: VillageBuildId) => void;
  onApplySettlementPreset: (settlementOptionId: string) => void;
  onSelectUniqueMonument: (optionId: string) => void;
  onSpotSpecies?: (speciesId: string) => void;
  onTriggerNurtureMilestone?: () => void;
  onToggleStarryNightFx: () => void;
  onToggleSubIsland: (subIslandId: SubIslandId) => void;
  onFocusSubIsland: (subIslandId: SubIslandId | null) => void;
  chronicleMemoryMode?: boolean;
  onToggleChronicleMemoryMode?: () => void;
  onOpenNewIsland: () => void;
  onClose: () => void;
}

function formatChronicleTime(ts: number): string {
  const d = new Date(ts);
  return d.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
}

function tendActionHintLabel(hint: TendAction): string {
  if (hint === 'moisture') return 'Mist helps';
  if (hint === 'shelter') return 'Shelter helps';
  if (hint === 'soil') return 'Soil helps';
  return 'Grow aligns';
}

const BIOME_LIST: BiomeId[] = [
  'temperate_grove',
  'coastal_marsh',
  'volcanic_ashland',
  'dry_steppe',
  'fungal_hollow',
];

const TAB_ORDER: EcologyTab[] = ['layers', 'journal', 'chronicle', 'islands'];

export function EcologyDrawer({
  open,
  activeTab,
  onChangeTab,
  isDarkSky,
  island,
  allIslands,
  archipelagoMilestones,
  unlockedUniqueStructures = [],
  nowMs,
  overrideHours,
  focusSubIslandId,
  onSwitchIsland,
  onRenameIsland,
  onDeleteIsland,
  onSetPreferredBiome,
  onChooseBranch,
  onToggleVillageBuild,
  onApplySettlementPreset,
  onSelectUniqueMonument,
  onSpotSpecies,
  onTriggerNurtureMilestone,
  onToggleStarryNightFx,
  onToggleSubIsland,
  onFocusSubIsland,
  chronicleMemoryMode = false,
  onToggleChronicleMemoryMode,
  onOpenNewIsland,
  onClose,
}: EcologyDrawerProps) {
  const dialogRef = useRef<HTMLDivElement | null>(null);
  const closeBtnRef = useRef<HTMLButtonElement | null>(null);
  const [pendingDeleteId, setPendingDeleteId] = useState<string | null>(null);
  const [renamingIslandId, setRenamingIslandId] = useState<string | null>(null);
  const [renameDraft, setRenameDraft] = useState<string>('');

  useEffect(() => {
    if (!open || activeTab !== 'islands') {
      setPendingDeleteId(null);
      setRenamingIslandId(null);
    }
  }, [open, activeTab]);

  useModalFocusTrap(open, dialogRef, closeBtnRef);

  if (!open) return null;

  const surface = isDarkSky
    ? 'bg-slate-900/96 text-slate-100 border-white/12 shadow-2xl shadow-black/50'
    : 'bg-white/96 text-slate-900 border-slate-900/10 shadow-2xl shadow-slate-900/20';

  const rowSurface = isDarkSky
    ? 'bg-slate-800/75 border-white/8'
    : 'bg-slate-50 border-slate-200/80';
  const effectiveBiome = getEffectiveBiome(island);
  const pivotId = island.primaryPivotId ?? effectiveBiome;
  const pivotDef = getPrimaryPivotDef(pivotId);
  const growthPct = getIslandGrowthPct(island);
  const nurtureGate = getNurtureGateStatus(island);
  const activeSpecies = getActiveSpeciesForIsland(pivotId, island.unlockedLayer, island.growthPoints);
  const discoveredSpeciesSet = new Set(island.discoveredSpecies ?? []);
  const spottedActiveCount = activeSpecies.filter((s) => discoveredSpeciesSet.has(s.id)).length;
  const ownedStructureSet = new Set(
    mergeUnlockedUniqueStructures(unlockedUniqueStructures, allIslands),
  );
  const stackDef = STACK_DEFS[island.stackId];
  const biomeDef = BIOME_DEFS[effectiveBiome];
  const health = getIslandHealthSummary(island, nowMs);
  const harmonyRank = getIslandHarmonyRank(island);
  const gateStatus = getLayerGateStatus(island, nowMs);
  const subIslandStatus = getSubIslandUnlockStatus(island, nowMs);
  const relicDef = getStartingRelicDef(island.startingRelic);
  const hasMossLibrary =
    island.unlockedLayer >= 9 && island.villageBuilds.includes('moss_library');
  const hasTideGate =
    (island.unlockedLayer >= 9 && island.villageBuilds.includes('tide_gate')) ||
    (island.unlockedLayer >= 10 && island.selectedOptions[10] === 'legacy_tide_gate');
  const villageLimit = getVillageBuildLimit(
    island.unlockedLayer >= 9 ? island.villageBuilds : [],
  );
  const settlementSummary =
    island.unlockedLayer >= 9
      ? describeSettlementIdentity({
          biomeId: effectiveBiome,
          selectedOptions: island.selectedOptions,
          villageBuilds: island.villageBuilds,
        })
      : null;
  const maxSubIslands = getMaxSubIslands(island);
  const moonTide = getMoonTideInfo(nowMs, overrideHours);

  const accentTitleClass = isDarkSky ? 'text-emerald-300' : 'text-emerald-700';

  return (
    <div
      className="fixed inset-0 z-30 flex items-end sm:items-center justify-center bg-slate-950/45 p-0 sm:p-4"
      onClick={onClose}
      role="presentation"
    >
      <div
        ref={dialogRef}
        tabIndex={-1}
        role="dialog"
        aria-modal="true"
        aria-labelledby="ecology-drawer-title"
        onClick={(e) => e.stopPropagation()}
        className={`atoll-enter relative w-full sm:max-w-lg max-h-[88dvh] flex flex-col overflow-hidden rounded-t-3xl sm:rounded-3xl border select-text ${surface}`}
      >
        <div
          aria-hidden="true"
          className="mx-auto mt-2.5 h-1 w-9 shrink-0 rounded-full bg-current/20 sm:hidden"
        />
        <div className="flex items-start justify-between gap-3 p-4 sm:p-5 pb-3 border-b border-current/10 shrink-0">
          <div className="min-w-0">
            <div className="flex items-center gap-2 min-w-0">
              <span
                aria-hidden="true"
                className="h-3 w-3 rounded-sm shrink-0 border border-black/20"
                style={{ backgroundColor: biomeDef.accentHex }}
              />
              <h2
                id="ecology-drawer-title"
                className="font-display text-lg font-semibold leading-snug break-words"
              >
                {island.islandName}
              </h2>
            </div>
            <p className="text-xs opacity-80 mt-0.5 leading-snug tabular-nums">
              {relicDef.shortName} · {island.biomeId ? biomeDef.name : `Growing toward ${biomeDef.name}`} · {health.label} ({health.score}%)
              {allIslands.length > 1
                ? ` · World ${Math.max(1, allIslands.findIndex((i) => i.islandId === island.islandId) + 1)} of ${allIslands.length}`
                : ''}
            </p>
          </div>
          <button
            ref={closeBtnRef}
            type="button"
            onClick={onClose}
            aria-label="Close"
            className={`min-h-[44px] min-w-[44px] flex items-center justify-center rounded-2xl shrink-0 ${
              isDarkSky ? 'text-slate-200 hover:bg-slate-800' : 'text-slate-600 hover:bg-slate-100'
            }`}
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Segmented Navigation */}
        <div className="px-4 sm:px-5 pt-3 shrink-0">
          <div
            role="tablist"
            aria-label="Island Guide Sections"
            className={`grid grid-cols-4 gap-1 p-1 rounded-xl ${
              isDarkSky ? 'bg-slate-800' : 'bg-slate-100'
            }`}
          >
            {(
              [
                { id: 'layers', label: 'Layers' },
                { id: 'journal', label: `Notebook (${spottedActiveCount}/${activeSpecies.length})` },
                { id: 'chronicle', label: 'History' },
                { id: 'islands', label: `Worlds (${allIslands.length})` },
              ] as const
            ).map((item, idx) => {
              const selected = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  id={`ecology-tab-${item.id}`}
                  role="tab"
                  type="button"
                  aria-selected={selected}
                  aria-controls={`ecology-tabpanel-${item.id}`}
                  tabIndex={selected ? 0 : -1}
                  onClick={() => onChangeTab(item.id)}
                  onKeyDown={(e) => {
                    if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
                      e.preventDefault();
                      const dir = e.key === 'ArrowRight' ? 1 : -1;
                      const nextIdx = (idx + dir + TAB_ORDER.length) % TAB_ORDER.length;
                      const nextTab = TAB_ORDER[nextIdx];
                      onChangeTab(nextTab);
                      document.getElementById(`ecology-tab-${nextTab}`)?.focus();
                    }
                  }}
                  className={`min-h-[44px] px-1.5 rounded-lg text-xs font-semibold transition-colors truncate ${
                    selected
                      ? isDarkSky
                        ? 'bg-slate-900 text-white shadow-sm'
                        : 'bg-white text-slate-900 shadow-sm'
                      : 'opacity-75 hover:opacity-100'
                  }`}
                >
                  {item.label}
                </button>
              );
            })}
          </div>
        </div>

        {/* Scrollable Content */}
        <div
          id={`ecology-tabpanel-${activeTab}`}
          role="tabpanel"
          aria-labelledby={`ecology-tab-${activeTab}`}
          className="flex-1 min-h-0 overflow-y-auto p-4 sm:p-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] space-y-3"
        >
          {activeTab === 'layers' && (
            <>
              <div className={`rounded-2xl border p-3.5 ${rowSurface}`}>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs font-semibold">{stackDef.name}</span>
                  <span className="text-xs opacity-75 tabular-nums">
                    {island.unlockedLayer}/10 Layers · {harmonyRank}
                  </span>
                </div>
                <div
                  className={`mt-2 h-1.5 w-full rounded-full overflow-hidden ${
                    isDarkSky ? 'bg-slate-900/80' : 'bg-slate-200'
                  }`}
                >
                  <div
                    className="h-full w-full origin-left rounded-full bg-emerald-500 transition-transform duration-300 motion-reduce:transition-none"
                    style={{ transform: `scaleX(${island.unlockedLayer / 10})` }}
                  />
                </div>
                <p className="mt-2 text-xs opacity-85 leading-relaxed">{stackDef.description}</p>
                <p className="mt-1 text-xs opacity-75 leading-snug">
                  Climate pressures: {biomeDef.pressuresLabel}
                </p>
                <p className="mt-0.5 text-xs opacity-75 leading-snug tabular-nums">
                  Comfort: {biomeDef.comfortBandLabel}
                  {health.alignmentPct !== undefined ? ` · Fit ${health.alignmentPct}%` : ''}
                </p>
                <p className="mt-0.5 text-[11px] opacity-65 leading-snug">
                  Native signature: {biomeDef.floraSignature}
                </p>
              </div>

              {island.unlockedLayer >= 9 && (
                <div className={`rounded-2xl border p-3.5 space-y-3 ${rowSurface}`}>
                  <div className="flex flex-wrap items-baseline justify-between gap-2">
                    <h3 className="font-display text-sm font-semibold">Island Architecture</h3>
                    <span className="text-xs opacity-75 tabular-nums">
                      Village Plots {island.villageBuilds.length}/{villageLimit} · Monument{' '}
                      {island.unlockedLayer >= 10 ? '1/1' : 'Next'}
                    </span>
                  </div>

                  {/* Village Build Sets + Individual Plots (3 base plots, 4 with Moss Library) */}
                  <div>
                    <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
                      <span className="text-xs font-semibold">
                        Settlement Character &amp; Presets ({island.villageBuilds.length}/{villageLimit} Limit)
                      </span>
                      <span className="text-xs opacity-70">
                        {hasMossLibrary
                          ? '4 plots unlocked via Moss Library'
                          : 'Up to 3 plots (+1 with Moss Library)'}
                      </span>
                    </div>

                    {settlementSummary && (
                      <div
                        className={`mb-2.5 rounded-xl border px-3 py-2.5 space-y-1 ${
                          isDarkSky
                            ? 'bg-slate-900/65 border-white/10'
                            : 'bg-white border-slate-200/90'
                        }`}
                      >
                        <div className="flex flex-wrap items-baseline justify-between gap-2">
                          <span className="text-xs font-semibold">
                            {settlementSummary.matchedPresetTitle
                              ? `Matched Set · ${settlementSummary.matchedPresetTitle}`
                              : settlementSummary.isCustomBlend
                                ? `Custom Blend · ${settlementSummary.motifTitle} Crossroads`
                                : `Open Commons · ${settlementSummary.motifTitle} Crossroads`}
                          </span>
                          <span className="text-[11px] opacity-75 tabular-nums">
                            {island.villageBuilds.length}/{villageLimit} active
                          </span>
                        </div>
                        <p className="text-[11px] font-medium opacity-85 leading-snug">
                          {settlementSummary.activeBuildNames.length > 0
                            ? settlementSummary.activeBuildNames.join(' · ')
                            : 'Commons hearthstone & paths only — choose up to 3 buildings below.'}
                        </p>
                        <p className="text-[11px] opacity-75 leading-snug">
                          {settlementSummary.materialCraftNote}
                        </p>
                        <p className="text-[11px] opacity-70 leading-snug">
                          {settlementSummary.cohesionNote}
                        </p>
                      </div>
                    )}

                    <div className="mb-3 grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                      {LAYER_CATALOG.filter((o) => o.slot === 9).map((preset) => {
                        const isMatchedSet = settlementSummary?.matchedPresetId === preset.id;
                        const isCurrentMotif = island.selectedOptions[9] === preset.id;
                        const biomeFits =
                          preset.allowedBiomes === 'all' ||
                          preset.allowedBiomes.includes(effectiveBiome);
                        const presetBuilds = getPresetBuildNames(preset.id);
                        return (
                          <button
                            key={preset.id}
                            type="button"
                            aria-pressed={isMatchedSet}
                            onClick={() => onApplySettlementPreset(preset.id)}
                            className={`min-h-[52px] px-3 py-2 text-left rounded-xl border transition-colors ${
                              isMatchedSet
                                ? isDarkSky
                                  ? 'bg-emerald-500/22 border-emerald-400/65 text-emerald-100'
                                  : 'bg-emerald-100/90 border-emerald-600/45 text-emerald-950'
                                : isCurrentMotif
                                  ? isDarkSky
                                    ? 'bg-slate-900/90 border-emerald-400/35 text-slate-100'
                                    : 'bg-emerald-50/60 border-emerald-500/35 text-slate-900'
                                  : isDarkSky
                                    ? 'bg-slate-900/60 border-white/10 text-slate-300 hover:bg-slate-900'
                                    : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-100'
                            }`}
                          >
                            <div className="flex items-center justify-between gap-1.5">
                              <span className="text-xs font-semibold leading-snug">
                                {preset.title}
                              </span>
                              <span className="text-[10px] font-medium opacity-75 shrink-0">
                                {isMatchedSet
                                  ? 'Active'
                                  : isCurrentMotif
                                    ? 'Crossroads'
                                    : biomeFits
                                      ? 'Biome fit'
                                      : 'Preset'}
                              </span>
                            </div>
                            <p className="mt-0.5 text-[11px] opacity-80 leading-snug">
                              {presetBuilds.join(' · ')}
                            </p>
                          </button>
                        );
                      })}
                    </div>

                    <div className="mb-1.5 flex items-center justify-between gap-2">
                      <span className="text-xs font-semibold">Customize Individual Plots</span>
                      <span className="text-[11px] opacity-70">
                        Each active plot connects via footpaths &amp; villagers
                      </span>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                      {VILLAGE_BUILD_CATALOG.map((vb) => {
                        const active = island.villageBuilds.includes(vb.id);
                        const slotCap =
                          vb.id === 'moss_library'
                            ? VILLAGE_BUILD_LIMIT + MOSS_LIBRARY_BONUS_SLOTS
                            : villageLimit;
                        const atLimit = !active && island.villageBuilds.length >= slotCap;
                        return (
                          <button
                            key={vb.id}
                            type="button"
                            aria-pressed={active}
                            onClick={() => onToggleVillageBuild(vb.id)}
                            className={`min-h-[48px] px-3 py-2 text-left rounded-xl border transition-all duration-150 active:scale-[0.98] motion-reduce:active:scale-100 ${
                              active
                                ? isDarkSky
                                  ? 'bg-emerald-500/20 border-emerald-400 text-emerald-100'
                                  : 'bg-emerald-700 border-emerald-700 text-white'
                                : atLimit
                                  ? isDarkSky
                                    ? 'bg-slate-900/40 border-white/8 text-slate-400 opacity-65'
                                    : 'bg-white/70 border-slate-200/70 text-slate-500 opacity-70'
                                  : isDarkSky
                                    ? 'bg-slate-900/70 border-white/12 text-slate-200 hover:bg-slate-900'
                                    : 'bg-white border-slate-200 text-slate-800 hover:bg-slate-50'
                            }`}
                          >
                            <div className="flex items-center justify-between gap-1.5">
                              <span className="text-xs font-semibold leading-snug">{vb.name}</span>
                              {active && <Check className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />}
                            </div>
                            <p className="mt-0.5 text-[11px] opacity-80 leading-snug">
                              {vb.subtitle}
                            </p>
                            {vb.effectNote && (
                              <p
                                className={`mt-1 text-[11px] font-medium leading-snug ${
                                  active
                                    ? 'opacity-95'
                                    : isDarkSky
                                      ? 'text-emerald-300/90'
                                      : 'text-emerald-700'
                                }`}
                              >
                                {vb.effectNote}
                              </p>
                            )}
                            {vb.id === 'tide_gate' && hasTideGate && active && (
                              <p className="mt-0.5 text-[10px] opacity-85 tabular-nums">
                                {moonTide.phaseName} · {moonTide.tideStateLabel}
                              </p>
                            )}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* Unique Late-Game Landmark (1 per Island at Layer 10, swappable among unlocked pool) */}
                  <div className="pt-2.5 border-t border-current/10">
                    <div className="flex flex-wrap items-center justify-between gap-2 mb-1.5">
                      <span className="text-xs font-semibold">
                        Unique Village Structure ({island.unlockedLayer >= 10 ? `${ownedStructureSet.size}/6 Unlocked` : '0/1 · Reward at 100%'})
                      </span>
                      <span className="text-xs opacity-70">
                        {island.unlockedLayer >= 10
                          ? 'Swap freely among unlocked structures'
                          : 'Awakens on Final Nurture'}
                      </span>
                    </div>

                    <div className="space-y-1.5">
                      {LAYER_CATALOG.filter((o) => o.slot === 10).map((monument) => {
                        const activeId =
                          island.unlockedLayer >= 10
                            ? island.selectedOptions[10]
                            : island.queuedBranchChoices[10];
                        const chosen = activeId === monument.id;
                        const unlockedInPool = ownedStructureSet.has(monument.id);
                        const lockedSwap = island.unlockedLayer >= 10 && !unlockedInPool;
                        const isWindmill = monument.id === 'legacy_windmill_festival';
                        const isObservatory = monument.id === 'legacy_stone_observatory';
                        const isTemple = monument.id === 'legacy_temple';
                        const isExcavation = monument.id === 'legacy_excavation';
                        const isBellTower = monument.id === 'legacy_bell_tower';
                        const isTideGate = monument.id === 'legacy_tide_gate';
                        const revealedIds = island.excavationState?.revealedIds ?? [];
                        const revealedDefs = EXCAVATION_TREASURE_CATALOG.filter((t) =>
                          revealedIds.includes(t.id),
                        );
                        return (
                          <div
                            key={monument.id}
                            className={`rounded-xl border transition-colors ${
                              chosen
                                ? isDarkSky
                                  ? 'bg-amber-500/18 border-amber-400/70'
                                  : 'bg-amber-50 border-amber-500/70'
                                : lockedSwap
                                  ? isDarkSky
                                    ? 'bg-slate-900/40 border-white/8 opacity-60'
                                    : 'bg-slate-100/70 border-slate-200/70 opacity-65'
                                  : isDarkSky
                                    ? 'bg-slate-900/70 border-white/12'
                                    : 'bg-white border-slate-200'
                            }`}
                          >
                            <button
                              type="button"
                              aria-pressed={chosen}
                              disabled={lockedSwap}
                              onClick={() => onSelectUniqueMonument(monument.id)}
                              className="w-full min-h-[48px] px-3 py-2 text-left rounded-xl disabled:cursor-not-allowed"
                            >
                              <div className="flex items-center justify-between gap-2">
                                <span className="text-xs font-semibold leading-snug">
                                  {monument.title}
                                </span>
                                {chosen ? (
                                  <Check
                                    className={`h-3.5 w-3.5 shrink-0 ${
                                      isDarkSky ? 'text-amber-300' : 'text-amber-700'
                                    }`}
                                    aria-hidden="true"
                                  />
                                ) : lockedSwap ? (
                                  <Lock className="h-3.5 w-3.5 shrink-0 opacity-70" aria-hidden="true" />
                                ) : unlockedInPool ? (
                                  <span className="text-[10px] font-semibold uppercase tracking-wide opacity-70 shrink-0">
                                    Unlocked
                                  </span>
                                ) : null}
                              </div>
                              <p className="mt-0.5 text-xs opacity-80 leading-snug">
                                {monument.subtitle}
                              </p>
                              <p
                                className={`mt-1 text-[11px] font-medium leading-snug ${
                                  chosen
                                    ? isDarkSky
                                      ? 'text-amber-200'
                                      : 'text-amber-900'
                                    : isDarkSky
                                      ? 'text-slate-300/90'
                                      : 'text-slate-600'
                                }`}
                              >
                                {lockedSwap
                                  ? 'Unlock on another island via Final Nurture to swap here.'
                                  : monument.enablesNote}
                              </p>
                            </button>

                            {isWindmill && chosen && island.unlockedLayer >= 10 && (
                              <div className="px-3 pb-2.5 text-[11px] leading-snug opacity-85">
                                Biome-matched farmlands & flowing creek active; moisture & fertility settle more steadily.
                              </div>
                            )}

                            {isObservatory && chosen && island.unlockedLayer >= 10 && (
                              <div className="px-3 pb-2.5 space-y-1.5">
                                <p className="text-[11px] leading-snug opacity-85 tabular-nums">
                                  Orbital Sub-Island Cap: 4 max ({island.grownSubIslands.length}/4 grown) · Night celestial starlight active.
                                </p>
                                <button
                                  type="button"
                                  aria-pressed={island.starryNightFx}
                                  onClick={onToggleStarryNightFx}
                                  className={`w-full min-h-[44px] px-3 inline-flex items-center justify-center gap-1.5 rounded-xl text-xs font-semibold transition-colors ${
                                    island.starryNightFx
                                      ? isDarkSky
                                        ? 'bg-indigo-400 text-slate-950 hover:bg-indigo-300'
                                        : 'bg-indigo-900 text-white hover:bg-indigo-800'
                                      : isDarkSky
                                        ? 'bg-slate-800 text-slate-100 hover:bg-slate-700'
                                        : 'bg-slate-100 text-slate-800 hover:bg-slate-200'
                                  }`}
                                >
                                  <Sparkles className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                                  <span>
                                    Starry Night FX: {island.starryNightFx ? 'On' : 'Off'} (or tap building)
                                  </span>
                                </button>
                              </div>
                            )}

                            {isTemple && chosen && island.unlockedLayer >= 10 && (
                              <div className="px-3 pb-2.5 text-[11px] leading-snug opacity-85">
                                Luminous sanctuary aura glows across dusk & night; the robed Elder tends the lotus forecourt.
                              </div>
                            )}

                            {isExcavation && chosen && island.unlockedLayer >= 10 && (
                              <div className="px-3 pb-2.5 text-[11px] leading-snug opacity-90">
                                <div className="font-semibold tabular-nums">
                                  Uncovered Finds ({revealedDefs.length}/
                                  {EXCAVATION_TREASURE_CATALOG.length})
                                </div>
                                {revealedDefs.length === 0 ? (
                                  <p className="mt-0.5 opacity-75">
                                    Earth settles quietly around the monolith; the first find will surface soon.
                                  </p>
                                ) : (
                                  <p className="mt-0.5 opacity-80">
                                    {revealedDefs.map((t) => t.name).join(' · ')}
                                  </p>
                                )}
                              </div>
                            )}

                            {isBellTower && chosen && island.unlockedLayer >= 10 && (
                              <div className="px-3 pb-2.5 text-[11px] leading-snug opacity-85">
                                Quiet belfry chimes mark the hour; tend recharge window gently widened (+25%).
                              </div>
                            )}

                            {isTideGate && chosen && island.unlockedLayer >= 10 && (
                              <div className="px-3 pb-2.5 text-[11px] leading-snug opacity-85 tabular-nums">
                                Lunar Tide: {moonTide.phaseName} · {moonTide.tideStateLabel}
                              </div>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  </div>
                </div>
              )}

              {island.unlockedLayer >= 10 && (
                <div className={`rounded-2xl border p-3.5 space-y-2.5 ${rowSurface}`}>
                  <div className="flex flex-wrap items-baseline justify-between gap-2">
                    <h3 className="font-display text-sm font-semibold">Companion Sub-Islands</h3>
                    <span className="text-xs opacity-75 tabular-nums">
                      {subIslandStatus.unlocked
                        ? `${island.grownSubIslands.length}/${maxSubIslands} Active`
                        : `${Math.floor(subIslandStatus.thrivingMs / 3_600_000)}/48h Thriving`}
                    </span>
                  </div>

                  {!subIslandStatus.unlocked ? (
                    <>
                      <div
                        className={`h-1.5 w-full rounded-full overflow-hidden ${
                          isDarkSky ? 'bg-slate-900/80' : 'bg-slate-200'
                        }`}
                      >
                        <div
                          className="h-full w-full origin-left rounded-full bg-amber-400 transition-transform duration-300 motion-reduce:transition-none"
                          style={{ transform: `scaleX(${subIslandStatus.progressPct / 100})` }}
                        />
                      </div>
                      <p className="text-xs opacity-80 leading-snug">
                        Keep {island.islandName} thriving at Layer 10 for 2 in-game days ({subIslandStatus.remainingHours}h remaining) to grow decorative spectacle sub-islands nearby.
                        {!subIslandStatus.thrivingActive && ' Raise ecosystem health to Thriving (≥76%) to advance.'}
                      </p>
                    </>
                  ) : (
                    <>
                      <p className="text-xs opacity-80 leading-snug">
                        Grow up to {maxSubIslands} miniature companion islets around {island.islandName}
                        {maxSubIslands > MAX_SUB_ISLANDS ? ' (+1 from Observatory)' : ''}. Tap any islet or use Zoom to inspect it up close.
                      </p>
                      <div className="space-y-1.5">
                        {SUB_ISLAND_CATALOG.map((sub) => {
                          const grown = island.grownSubIslands.includes(sub.id);
                          const focused = focusSubIslandId === sub.id;
                          const atLimit = !grown && island.grownSubIslands.length >= maxSubIslands;
                          return (
                            <div
                              key={sub.id}
                              className={`rounded-xl border flex items-stretch gap-1.5 p-1 transition-colors ${
                                grown
                                  ? isDarkSky
                                    ? 'bg-emerald-500/18 border-emerald-400/70'
                                    : 'bg-emerald-50 border-emerald-600/50'
                                  : atLimit
                                    ? isDarkSky
                                      ? 'bg-slate-900/40 border-white/8 opacity-65'
                                      : 'bg-white/70 border-slate-200/70 opacity-70'
                                    : isDarkSky
                                      ? 'bg-slate-900/70 border-white/12'
                                      : 'bg-white border-slate-200'
                              }`}
                            >
                              <button
                                type="button"
                                aria-pressed={grown}
                                onClick={() => onToggleSubIsland(sub.id)}
                                className="flex-1 min-w-0 min-h-[46px] px-2.5 py-1.5 text-left rounded-lg"
                              >
                                <div className="flex items-center justify-between gap-2">
                                  <span className="inline-flex items-center gap-1.5 min-w-0">
                                    <span
                                      className="h-2.5 w-2.5 rounded-sm shrink-0 border border-black/15"
                                      style={{ backgroundColor: sub.station.accentHex }}
                                      aria-hidden="true"
                                    />
                                    <span className="text-xs font-semibold leading-snug truncate">
                                      {sub.name}
                                    </span>
                                  </span>
                                  {grown && (
                                    <Check
                                      className={`h-3.5 w-3.5 shrink-0 ${
                                        isDarkSky ? 'text-emerald-300' : 'text-emerald-700'
                                      }`}
                                      aria-hidden="true"
                                    />
                                  )}
                                </div>
                                <p className="mt-0.5 text-[11px] opacity-80 leading-snug">
                                  {sub.subtitle}
                                </p>
                              </button>

                              {grown && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    onFocusSubIsland(focused ? null : sub.id);
                                    onClose();
                                  }}
                                  aria-label={focused ? `Return from ${sub.name}` : `Zoom to ${sub.name}`}
                                  className={`min-h-[44px] px-2.5 inline-flex items-center gap-1 rounded-lg text-xs font-semibold shrink-0 transition-colors ${
                                    focused
                                      ? isDarkSky
                                        ? 'bg-emerald-400 text-slate-950'
                                        : 'bg-emerald-700 text-white'
                                      : isDarkSky
                                        ? 'bg-slate-800 text-emerald-300 hover:bg-slate-700'
                                        : 'bg-white text-emerald-800 border border-emerald-600/25 hover:bg-emerald-100'
                                  }`}
                                >
                                  <Focus className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                                  <span>{focused ? 'Viewing' : 'Zoom'}</span>
                                </button>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    </>
                  )}
                </div>
              )}

              {(() => {
                const identityPath = getIslandIdentityPath(
                  island.selectedOptions,
                  island.unlockedLayer,
                  [1, 2, 3, 4, 8, 9, 10],
                );
                if (identityPath.length === 0) return null;
                return (
                  <div className={`rounded-2xl border p-3.5 ${rowSurface}`}>
                    <div className="flex flex-wrap items-baseline justify-between gap-2">
                      <span className="text-xs font-semibold">Island Identity Path</span>
                      <span className="text-xs opacity-70">{stackDef.name}</span>
                    </div>
                    <p className="mt-1.5 text-xs leading-relaxed opacity-90">
                      {identityPath.map((entry, idx) => (
                        <span key={entry.slot}>
                          {idx > 0 && (
                            <span className="mx-1.5 opacity-45" aria-hidden="true">
                              →
                            </span>
                          )}
                          <span className="opacity-70">{entry.slotName}: </span>
                          <span className="font-semibold">{entry.title}</span>
                        </span>
                      ))}
                    </p>
                  </div>
                );
              })()}

              {island.unlockedLayer < 3 && (
                <div className={`rounded-2xl border p-3.5 ${rowSurface}`}>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-xs font-semibold">Biome Direction</span>
                    <span className="text-xs opacity-70">Unlocks at Layer 3</span>
                  </div>
                  <p className="text-xs opacity-80 mt-0.5 leading-snug">
                    Pick a biome style or let it grow naturally from water and shelter:
                  </p>
                  <div className="mt-2.5 grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                    <button
                      type="button"
                      aria-pressed={island.preferredBiome === null}
                      onClick={() => onSetPreferredBiome(null)}
                      className={`min-h-[44px] px-3 py-2 flex items-center justify-center gap-1.5 rounded-xl text-xs font-semibold border transition-transform duration-150 active:scale-[0.98] motion-reduce:active:scale-100 ${
                        island.preferredBiome === null
                          ? isDarkSky
                            ? 'bg-emerald-500 text-slate-950 border-emerald-400'
                            : 'bg-emerald-700 text-white border-emerald-700'
                          : isDarkSky
                            ? 'bg-slate-900/60 border-white/10 text-slate-200'
                            : 'bg-white border-slate-200 text-slate-700'
                      }`}
                    >
                      {island.preferredBiome === null && <Check className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />}
                      <span>Emerge Naturally</span>
                    </button>
                    {BIOME_LIST.map((bid) => {
                      const active = island.preferredBiome === bid;
                      return (
                        <button
                          key={bid}
                          type="button"
                          aria-pressed={active}
                          onClick={() => onSetPreferredBiome(bid)}
                          className={`min-h-[44px] px-3 py-2 flex items-center justify-center gap-1.5 rounded-xl text-xs font-semibold border transition-transform duration-150 active:scale-[0.98] motion-reduce:active:scale-100 ${
                            active
                              ? isDarkSky
                                ? 'bg-emerald-500 text-slate-950 border-emerald-400'
                                : 'bg-emerald-700 text-white border-emerald-700'
                              : isDarkSky
                                ? 'bg-slate-900/60 border-white/10 text-slate-200'
                                : 'bg-white border-slate-200 text-slate-700'
                          }`}
                        >
                          {active ? (
                            <Check className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                          ) : (
                            <span
                              className="h-2.5 w-2.5 rounded-sm shrink-0 border border-black/15"
                              style={{ backgroundColor: BIOME_DEFS[bid].accentHex }}
                              aria-hidden="true"
                            />
                          )}
                          <span>{BIOME_DEFS[bid].name}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              {LAYER_SLOTS.map((slotMeta) => {
                const slot = slotMeta.slot as LayerSlot;
                const unlocked = slot <= island.unlockedLayer;
                const isDeveloping = slot === island.unlockedLayer + 1;
                const canReshapeEarlySlot =
                  (slot === 1 && island.unlockedLayer === 1) ||
                  (slot === 2 && island.unlockedLayer === 2);
                const chosen = getOptionById(island.selectedOptions[slot]);
                const compatible = getCompatibleOptionsForSlot(
                  slot,
                  island.stackId,
                  effectiveBiome,
                  island.selectedOptions,
                );
                const queuedId =
                  slot === 3 && !island.queuedBranchChoices[3] && island.preferredBiome
                    ? compatible.find((o) => o.biomeForkId === island.preferredBiome)?.id
                    : island.queuedBranchChoices[slot];

                return (
                  <div
                    key={slot}
                    className={`rounded-2xl border p-3.5 transition-opacity ${rowSurface} ${
                      unlocked || isDeveloping ? 'opacity-100' : 'opacity-75'
                    }`}
                  >
                    <div className="flex flex-wrap items-baseline justify-between gap-x-2 gap-y-0.5">
                      <span className="font-display text-sm font-semibold">
                        {slot}. {slotMeta.name}
                      </span>
                      <span className="text-xs opacity-75 shrink-0">
                        {unlocked
                          ? chosen?.techEra === 'medieval'
                            ? 'Medieval Craft'
                            : 'Living'
                          : isDeveloping
                            ? 'Next Up'
                            : 'Later'}
                      </span>
                    </div>

                    {unlocked && chosen ? (
                      <>
                        <div className={`mt-1 text-xs font-semibold ${accentTitleClass}`}>
                          {chosen.title}
                          {chosen.identityTag ? (
                            <span className="font-normal opacity-75"> · {chosen.identityTag}</span>
                          ) : null}
                        </div>
                        <p className="mt-0.5 text-xs opacity-85 leading-snug">{chosen.subtitle}</p>
                        <p className="mt-1 text-xs opacity-75 leading-snug">
                          Enables: {chosen.enablesNote}
                        </p>
                        {chosen.leansToward && (
                          <p className="mt-0.5 text-[11px] opacity-70 leading-snug">
                            Leans toward: {chosen.leansToward}
                          </p>
                        )}

                        {canReshapeEarlySlot && compatible.length > 1 && (
                          <div className="mt-2.5 pt-2.5 border-t border-current/10 space-y-1.5">
                            <div className="text-[11px] font-semibold opacity-75">
                              Shape {slotMeta.name} before Layer 3 locks
                            </div>
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                              {compatible.slice(0, 6).map((opt) => {
                                const isActive = island.selectedOptions[slot] === opt.id;
                                const prefNote = formatConditionPreferenceNote(opt);
                                return (
                                  <button
                                    key={opt.id}
                                    type="button"
                                    aria-pressed={isActive}
                                    onClick={() => onChooseBranch(slot, opt.id)}
                                    className={`min-h-[48px] px-3 py-2 text-left rounded-xl border transition-transform duration-150 active:scale-[0.98] motion-reduce:active:scale-100 ${
                                      isActive
                                        ? isDarkSky
                                          ? 'bg-emerald-500 text-slate-950 border-emerald-400'
                                          : 'bg-emerald-700 text-white border-emerald-700'
                                        : isDarkSky
                                          ? 'bg-slate-900/70 border-white/12 text-slate-200'
                                          : 'bg-white border-slate-200 text-slate-700'
                                    }`}
                                  >
                                    <div className="flex items-center justify-between gap-1.5">
                                      <span className="text-xs font-semibold leading-snug">
                                        {opt.title}
                                        {opt.identityTag ? (
                                          <span className="font-normal opacity-75">
                                            {' '}
                                            · {opt.identityTag}
                                          </span>
                                        ) : null}
                                      </span>
                                      {isActive && (
                                        <Check className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                                      )}
                                    </div>
                                    <p className="mt-0.5 text-[11px] opacity-80 leading-snug">
                                      {opt.leansToward ?? opt.subtitle}
                                    </p>
                                    {prefNote && (
                                      <p className="mt-0.5 text-[10px] opacity-70 tabular-nums">
                                        {prefNote}
                                      </p>
                                    )}
                                  </button>
                                );
                              })}
                            </div>
                          </div>
                        )}
                      </>
                    ) : (
                      <>
                        <p className="mt-1 text-xs opacity-85 leading-snug">{slotMeta.purpose}</p>
                        <p className="mt-0.5 text-xs opacity-70 leading-snug">
                          Sign: {slotMeta.visualSign} · {slotMeta.enablesSummary}
                        </p>
                        {isDeveloping && gateStatus.requirements.length > 0 && (
                          <div className="mt-2 pt-2 border-t border-current/10">
                            <div className="flex flex-wrap items-center justify-between gap-2 mb-1">
                              <span className="text-xs font-semibold opacity-80">
                                Living Gate Conditions
                              </span>
                              {gateStatus.blockedByThreshold && (
                                <span
                                  className={`text-[11px] font-semibold ${
                                    isDarkSky ? 'text-amber-300' : 'text-amber-800'
                                  }`}
                                >
                                  Points ready · Waiting on conditions
                                </span>
                              )}
                            </div>
                            <div className="flex flex-wrap gap-x-3 gap-y-1 text-xs">
                              {gateStatus.requirements.map((req) => (
                                <span
                                  key={req.id}
                                  className={`inline-flex items-center gap-1 tabular-nums ${
                                    req.met
                                      ? isDarkSky
                                        ? 'text-emerald-300'
                                        : 'text-emerald-700'
                                      : isDarkSky
                                        ? 'text-amber-300'
                                        : 'text-amber-800'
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
                                    {!req.met && req.tendHint
                                      ? ` · ${tendActionHintLabel(req.tendHint)}`
                                      : ''}
                                  </span>
                                </span>
                              ))}
                            </div>
                          </div>
                        )}
                        {isDeveloping && compatible.length > 1 && slot >= 2 && (
                          <div className="mt-2.5 grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                            {compatible.slice(0, 6).map((opt) => {
                              const isQueued = queuedId === opt.id;
                              const prefNote = formatConditionPreferenceNote(opt);
                              return (
                                <button
                                  key={opt.id}
                                  type="button"
                                  aria-pressed={isQueued}
                                  onClick={() => onChooseBranch(slot, opt.id)}
                                  className={`min-h-[48px] px-3 py-2 text-left rounded-xl border transition-transform duration-150 active:scale-[0.98] motion-reduce:active:scale-100 ${
                                    isQueued
                                      ? isDarkSky
                                        ? 'bg-emerald-500 text-slate-950 border-emerald-400'
                                        : 'bg-emerald-700 text-white border-emerald-700'
                                      : isDarkSky
                                        ? 'bg-slate-900/70 border-white/12 text-slate-200'
                                        : 'bg-white border-slate-200 text-slate-700'
                                  }`}
                                >
                                  <div className="flex items-center justify-between gap-1.5">
                                    <span className="text-xs font-semibold leading-snug">
                                      {opt.biomeForkId ? BIOME_DEFS[opt.biomeForkId].name : opt.title}
                                      {opt.identityTag ? (
                                        <span className="font-normal opacity-75">
                                          {' '}
                                          · {opt.identityTag}
                                        </span>
                                      ) : null}
                                    </span>
                                    {isQueued && (
                                      <Check className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                                    )}
                                  </div>
                                  <p className="mt-0.5 text-[11px] opacity-80 leading-snug">
                                    {opt.leansToward ?? opt.subtitle}
                                  </p>
                                  {prefNote && (
                                    <p className="mt-0.5 text-[10px] opacity-70 tabular-nums">
                                      {prefNote}
                                    </p>
                                  )}
                                </button>
                              );
                            })}
                          </div>
                        )}
                      </>
                    )}
                  </div>
                );
              })}
            </>
          )}

          {activeTab === 'journal' && (
            <div className="space-y-3">
              {/* Field Notebook: Species relevant to active Primary Pivot & unlocked layers */}
              <div className={`rounded-2xl border p-3.5 space-y-2 ${rowSurface}`}>
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <h3 className="font-display text-sm font-semibold">
                    {pivotDef.name} · Field Notebook
                  </h3>
                  <span className={`text-xs font-semibold tabular-nums ${accentTitleClass}`}>
                    {spottedActiveCount}/{activeSpecies.length} Active Logged
                  </span>
                </div>
                <p className="text-xs opacity-80 leading-snug">
                  {growthPct}% grown · {getSubLayerSummaryLabel(island.nurtureStage ?? 0, island.unlockedLayer, island.growthPoints)}. Tap life on the island or record sightings below anytime.
                </p>
                <div className="flex flex-wrap items-center justify-between gap-2 pt-1.5 border-t border-current/10 text-xs">
                  <span className="opacity-85 tabular-nums">
                    {nurtureGate.stage >= 3
                      ? 'All 3 Nurture Tiers Complete'
                      : `Tier ${nurtureGate.stage + 1} Checklist: ${nurtureGate.discoveredCount}/${nurtureGate.requiredCount} (${nurtureGate.targetPct}% gate)`}
                  </span>
                  {nurtureGate.readyToNurture && onTriggerNurtureMilestone && (
                    <button
                      type="button"
                      onClick={() => {
                        onTriggerNurtureMilestone();
                        onClose();
                      }}
                      className={`min-h-[44px] px-3.5 rounded-xl text-xs font-semibold transition-transform active:scale-[0.98] motion-reduce:active:scale-100 ${
                        isDarkSky
                          ? 'bg-emerald-400 text-slate-950 hover:bg-emerald-300'
                          : 'bg-emerald-700 text-white hover:bg-emerald-800'
                      }`}
                    >
                      {nurtureGate.ctaLabel}
                    </button>
                  )}
                </div>
              </div>

              {activeSpecies.length === 0 ? (
                <div className={`rounded-2xl border p-4 text-xs opacity-80 text-center ${rowSurface}`}>
                  Continue tending inside the green bands to awaken your first living flora and insects.
                </div>
              ) : (
                <div className="space-y-2">
                  {activeSpecies.map((sp) => {
                    const spotted = discoveredSpeciesSet.has(sp.id);
                    const catLabel =
                      sp.category === 'insect'
                        ? 'Insect'
                        : sp.category === 'plant'
                          ? 'Plant'
                          : 'Creature';
                    return (
                      <div
                        key={sp.id}
                        className={`rounded-2xl border p-3.5 flex items-start justify-between gap-3 ${
                          spotted
                            ? isDarkSky
                              ? 'bg-emerald-500/12 border-emerald-400/35'
                              : 'bg-emerald-50/90 border-emerald-600/30'
                            : rowSurface
                        }`}
                      >
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="font-display text-sm font-semibold leading-snug">
                              {sp.name}
                            </span>
                            <span
                              className={`rounded-md border px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide ${
                                isDarkSky
                                  ? 'border-white/15 bg-slate-900/70 text-slate-200'
                                  : 'border-slate-300 bg-white text-slate-700'
                              }`}
                            >
                              {catLabel} · Tier {sp.tier}
                            </span>
                          </div>
                          <p className="mt-0.5 text-[11px] opacity-70 tabular-nums">
                            {sp.subLayerLabel}
                          </p>
                          <p className="mt-1 text-xs opacity-85 leading-snug">
                            {spotted ? sp.note : sp.hint}
                          </p>
                        </div>

                        {spotted ? (
                          <span
                            className={`min-h-[44px] px-3 inline-flex items-center gap-1 rounded-xl text-xs font-semibold shrink-0 ${
                              isDarkSky ? 'text-emerald-300' : 'text-emerald-700'
                            }`}
                          >
                            <Check className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                            <span>Spotted</span>
                          </span>
                        ) : (
                          <button
                            type="button"
                            onClick={() => onSpotSpecies?.(sp.id)}
                            className={`min-h-[44px] px-3 rounded-xl text-xs font-semibold shrink-0 border transition-transform active:scale-[0.97] motion-reduce:active:scale-100 ${
                              isDarkSky
                                ? 'bg-slate-900/90 border-emerald-400/50 text-emerald-200 hover:bg-slate-900'
                                : 'bg-white border-emerald-600/40 text-emerald-800 hover:bg-emerald-50'
                            }`}
                          >
                            Log Sighting
                          </button>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}

              {/* Biome Field Notes & Mastery */}
              <div className={`rounded-2xl border p-3.5 ${rowSurface}`}>
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <h3 className="font-display text-sm font-semibold">
                    {biomeDef.name} Field Notes
                  </h3>
                  <span className="text-xs opacity-75 tabular-nums">
                    {island.discoveredMilestones.length}/3 on {island.islandName} · {harmonyRank}
                  </span>
                </div>
                {!island.biomeId && (
                  <p className="mt-1 text-xs opacity-75 leading-snug">
                    Reach Layer 3 to lock in a biome and start unlocking Field Journal discoveries at Layer 4+.
                  </p>
                )}
              </div>

              {MILESTONE_CATALOG.filter((m) => m.biomeId === effectiveBiome).map((m) => {
                const unlockedOnIsland = island.discoveredMilestones.includes(m.id);
                const unlockedAnywhere = archipelagoMilestones.includes(m.id);
                const checks = getMilestoneProgressChecklist(m, island, nowMs, overrideHours);

                return (
                  <div
                    key={m.id}
                    className={`rounded-2xl border p-3.5 ${
                      unlockedOnIsland
                        ? isDarkSky
                          ? 'bg-amber-500/12 border-amber-400/35'
                          : 'bg-amber-50/90 border-amber-400/50'
                        : rowSurface
                    }`}
                  >
                    <div className="flex flex-wrap items-baseline justify-between gap-2">
                      <span className="font-display text-sm font-semibold flex items-center gap-1.5">
                        {unlockedOnIsland && (
                          <Sparkles className="h-3.5 w-3.5 text-amber-500 shrink-0" aria-hidden="true" />
                        )}
                        <span>{m.title}</span>
                      </span>
                      <span className="text-xs opacity-75 tabular-nums">
                        {unlockedOnIsland
                          ? 'Discovered'
                          : unlockedAnywhere
                            ? 'Logged Elsewhere'
                            : `Layer ${m.minLayer}+`}
                      </span>
                    </div>
                    <p className="mt-1 text-xs opacity-85 leading-snug">
                      {unlockedOnIsland || unlockedAnywhere ? m.subtitle : m.hint}
                    </p>
                    {!unlockedOnIsland && (
                      <div className="mt-2 pt-2 border-t border-current/10 flex flex-wrap gap-x-3 gap-y-1 text-xs">
                        {checks.map((c) => (
                          <span
                            key={c.label}
                            className={`inline-flex items-center gap-1 tabular-nums ${
                              c.met
                                ? isDarkSky
                                  ? 'text-emerald-300'
                                  : 'text-emerald-700'
                                : 'opacity-70'
                            }`}
                          >
                            {c.met ? (
                              <Check className="h-3 w-3 shrink-0" aria-hidden="true" />
                            ) : (
                              <Circle className="h-2.5 w-2.5 shrink-0" aria-hidden="true" />
                            )}
                            <span>{c.label}</span>
                          </span>
                        ))}
                      </div>
                    )}
                  </div>
                );
              })}

              {/* Archipelago Mastery & Cross-Island Perks */}
              <div className="pt-2 border-t border-current/10 space-y-2">
                <div className="flex flex-wrap items-baseline justify-between gap-2 px-0.5">
                  <h3 className="font-display text-sm font-semibold">Archipelago Mastery</h3>
                  <span className="text-xs opacity-75 tabular-nums">
                    {archipelagoMilestones.length}/{MILESTONE_CATALOG.length} Total Discoveries
                  </span>
                </div>

                {ARCHIPELAGO_PERKS.map((perk) => {
                  const active = archipelagoMilestones.length >= perk.requiredCount;
                  return (
                    <div
                      key={perk.id}
                      className={`rounded-2xl border p-3 ${
                        active
                          ? isDarkSky
                            ? 'bg-emerald-500/12 border-emerald-400/30'
                            : 'bg-emerald-50/85 border-emerald-600/25'
                          : `${rowSurface} opacity-75`
                      }`}
                    >
                      <div className="flex flex-wrap items-baseline justify-between gap-2">
                        <span className="text-xs font-semibold flex items-center gap-1.5">
                          {active ? (
                            <Check className="h-3.5 w-3.5 text-emerald-500 shrink-0" aria-hidden="true" />
                          ) : (
                            <Lock className="h-3 w-3 opacity-70 shrink-0" aria-hidden="true" />
                          )}
                          <span>{perk.title}</span>
                        </span>
                        <span className="text-xs opacity-75 tabular-nums">
                          {active ? 'Active' : `Unlocks at ${perk.requiredCount}`}
                        </span>
                      </div>
                      <p className="mt-1 text-xs opacity-80 leading-snug">{perk.detail}</p>
                    </div>
                  );
                })}
              </div>

              {/* Progress Across Other Biomes */}
              <div className="pt-2 border-t border-current/10 space-y-1.5">
                <div className="flex flex-wrap items-baseline justify-between gap-2 px-0.5">
                  <span className="text-xs font-semibold opacity-80">Other Biomes in Archipelago</span>
                  <span className="text-[11px] opacity-65">Tap a settled biome to visit</span>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                  {BIOME_LIST.filter((bid) => bid !== effectiveBiome).map((bid) => {
                    const total = MILESTONE_CATALOG.filter((m) => m.biomeId === bid).length;
                    const found = MILESTONE_CATALOG.filter(
                      (m) => m.biomeId === bid && archipelagoMilestones.includes(m.id),
                    ).length;
                    const matchingIsland = allIslands.find(
                      (other) =>
                        other.islandId !== island.islandId &&
                        getEffectiveBiome(other) === bid,
                    );
                    if (matchingIsland) {
                      return (
                        <button
                          key={bid}
                          type="button"
                          onClick={() => {
                            onSwitchIsland(matchingIsland.islandId);
                            onClose();
                          }}
                          className={`min-h-[44px] rounded-xl border px-3 py-2 flex items-center justify-between gap-2 text-left transition-colors ${rowSurface} ${
                            isDarkSky ? 'hover:bg-slate-800' : 'hover:bg-slate-100'
                          }`}
                        >
                          <span className="inline-flex items-center gap-2 min-w-0">
                            <span
                              className="h-2.5 w-2.5 rounded-sm shrink-0 border border-black/15"
                              style={{ backgroundColor: BIOME_DEFS[bid].accentHex }}
                              aria-hidden="true"
                            />
                            <span className="min-w-0">
                              <span className="block text-xs font-medium truncate">
                                {BIOME_DEFS[bid].name}
                              </span>
                              <span className="block text-[10px] opacity-75 truncate">
                                Visit {matchingIsland.islandName}
                              </span>
                            </span>
                          </span>
                          <span className="text-xs opacity-75 tabular-nums shrink-0">
                            {found}/{total}
                          </span>
                        </button>
                      );
                    }
                    return (
                      <div
                        key={bid}
                        className={`min-h-[44px] rounded-xl border px-3 py-2 flex items-center justify-between gap-2 ${rowSurface}`}
                      >
                        <span className="inline-flex items-center gap-2 min-w-0">
                          <span
                            className="h-2.5 w-2.5 rounded-sm shrink-0 border border-black/15"
                            style={{ backgroundColor: BIOME_DEFS[bid].accentHex }}
                            aria-hidden="true"
                          />
                          <span className="text-xs font-medium truncate">{BIOME_DEFS[bid].name}</span>
                        </span>
                        <span className="text-xs opacity-75 tabular-nums shrink-0">
                          {found}/{total}
                        </span>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          )}

          {activeTab === 'chronicle' && (
            <div className="space-y-2.5">
              {hasMossLibrary ? (
                <div
                  className={`rounded-2xl border p-3 flex flex-wrap items-center justify-between gap-2 ${
                    isDarkSky
                      ? 'bg-emerald-500/10 border-emerald-400/28'
                      : 'bg-emerald-50/90 border-emerald-600/20'
                  }`}
                >
                  <div className="min-w-0">
                    <div className="text-xs font-semibold">Moss Library Reading Alcoves</div>
                    <p className="text-[11px] opacity-80 leading-snug">
                      {chronicleMemoryMode
                        ? 'Quiet Memory view reflects key chapters of this island.'
                        : 'Chronological ledger of emergence and care.'}
                    </p>
                  </div>
                  {onToggleChronicleMemoryMode && (
                    <button
                      type="button"
                      aria-pressed={chronicleMemoryMode}
                      onClick={onToggleChronicleMemoryMode}
                      className={`min-h-[44px] px-3 rounded-xl text-xs font-semibold transition-colors ${
                        chronicleMemoryMode
                          ? isDarkSky
                            ? 'bg-emerald-400 text-slate-950'
                            : 'bg-emerald-700 text-white'
                          : isDarkSky
                            ? 'bg-slate-800 text-slate-200 hover:bg-slate-700'
                            : 'bg-white text-emerald-900 border border-emerald-600/25 hover:bg-emerald-100'
                      }`}
                    >
                      {chronicleMemoryMode ? 'Memory View: On' : 'Open Memory View'}
                    </button>
                  )}
                </div>
              ) : (
                island.unlockedLayer >= 9 && (
                  <div className={`rounded-2xl border p-3 text-xs opacity-75 ${rowSurface}`}>
                    Build the Moss Library in Layers &amp; Builds to unlock Quiet Memory reflection view.
                  </div>
                )
              )}

              {island.chronicle.length === 0 ? (
                <div className={`rounded-2xl border p-4 text-xs opacity-75 text-center ${rowSurface}`}>
                  No island events recorded yet. Tend the island to begin its chronicle.
                </div>
              ) : hasMossLibrary && chronicleMemoryMode ? (
                <div className="space-y-2.5">
                  <div className={`rounded-2xl border p-4 space-y-2 ${rowSurface}`}>
                    <div className="font-display text-sm font-semibold">
                      Memory of {island.islandName}
                    </div>
                    <p className="text-xs opacity-85 leading-relaxed">
                      First stirred beside the {relicDef.name}, shaped by {stackDef.name} into{' '}
                      {island.biomeId ? biomeDef.name : `a young ${biomeDef.name}`}. Now resting at{' '}
                      Layer {island.unlockedLayer}/10 ({harmonyRank}) with{' '}
                      {island.discoveredMilestones.length} field journal{' '}
                      {island.discoveredMilestones.length === 1 ? 'memory' : 'memories'} preserved.
                    </p>
                  </div>
                  {[...island.chronicle]
                    .filter((ev) => ev.kind !== 'tend')
                    .reverse()
                    .map((ev) => (
                      <div key={ev.id} className={`rounded-2xl border p-3.5 ${rowSurface}`}>
                        <div className="flex flex-wrap items-baseline justify-between gap-x-2 gap-y-0.5">
                          <span className="font-display text-xs font-semibold leading-snug">
                            {ev.title}
                          </span>
                          <span className="text-[11px] opacity-70 tabular-nums shrink-0">
                            Layer {ev.slot} · {formatChronicleTime(ev.timestampMs)}
                          </span>
                        </div>
                        <p className="mt-1 text-xs opacity-80 leading-relaxed">{ev.detail}</p>
                      </div>
                    ))}
                </div>
              ) : (
                island.chronicle.map((ev) => (
                  <div key={ev.id} className={`rounded-2xl border p-3.5 ${rowSurface}`}>
                    <div className="flex flex-wrap items-baseline justify-between gap-x-2 gap-y-0.5">
                      <span className="text-xs font-semibold leading-snug">{ev.title}</span>
                      <span className="text-xs opacity-70 tabular-nums shrink-0">
                        Layer {ev.slot} · {formatChronicleTime(ev.timestampMs)}
                      </span>
                    </div>
                    <p className="mt-1 text-xs opacity-80 leading-relaxed">{ev.detail}</p>
                  </div>
                ))
              )}
            </div>
          )}

          {activeTab === 'islands' && (
            <div className="space-y-3">
              {/* Shared Archipelago State & Perks Overview */}
              <div className={`rounded-2xl border p-3.5 space-y-2.5 ${rowSurface}`}>
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <h3 className="font-display text-sm font-semibold">
                    Archipelago Overview
                  </h3>
                  <span className="text-xs opacity-80 tabular-nums">
                    {allIslands.length}/{MAX_SAVED_ISLANDS} Saved · {archipelagoMilestones.length}/{MILESTONE_CATALOG.length} Shared Discoveries
                  </span>
                </div>

                {/* Biome diversity across saved worlds */}
                <div className="grid grid-cols-5 gap-1.5">
                  {BIOME_LIST.map((bid) => {
                    const hasBiome = allIslands.some((isle) => getEffectiveBiome(isle) === bid);
                    const isActiveBiome = bid === effectiveBiome;
                    return (
                      <div
                        key={bid}
                        title={`${BIOME_DEFS[bid].name}${hasBiome ? ' · Settled' : ' · Unsettled'}`}
                        className={`rounded-xl border px-1.5 py-1.5 text-center transition-opacity ${
                          isActiveBiome
                            ? isDarkSky
                              ? 'bg-emerald-500/18 border-emerald-400/60'
                              : 'bg-emerald-50 border-emerald-600/45'
                            : hasBiome
                              ? isDarkSky
                                ? 'bg-slate-900/75 border-white/12'
                                : 'bg-white border-slate-200'
                              : 'opacity-50 border-dashed border-current/15'
                        }`}
                      >
                        <span
                          aria-hidden="true"
                          className="mx-auto block h-2.5 w-2.5 rounded-sm border border-black/15"
                          style={{ backgroundColor: BIOME_DEFS[bid].accentHex }}
                        />
                        <span className="mt-1 block text-[10px] font-medium truncate">
                          {BIOME_DEFS[bid].name.split(' ')[0]}
                        </span>
                      </div>
                    );
                  })}
                </div>

                {/* Shared cross-island perks */}
                {(() => {
                  const unlocked = ARCHIPELAGO_PERKS.filter(
                    (p) => archipelagoMilestones.length >= p.requiredCount,
                  );
                  const nextPerk = ARCHIPELAGO_PERKS.find(
                    (p) => archipelagoMilestones.length < p.requiredCount,
                  );
                  return (
                    <div className="pt-2 border-t border-current/10 space-y-1">
                      <div className="flex flex-wrap items-baseline justify-between gap-2 text-[11px]">
                        <span className="font-semibold">
                          Shared Perks Active ({unlocked.length}/{ARCHIPELAGO_PERKS.length})
                        </span>
                        {nextPerk ? (
                          <span className="opacity-75 tabular-nums">
                            Next: {nextPerk.title} at {nextPerk.requiredCount} discoveries
                          </span>
                        ) : (
                          <span className={accentTitleClass}>All Archipelago Perks Active</span>
                        )}
                      </div>
                      <p className="text-[11px] opacity-80 leading-snug">
                        {unlocked.length > 0
                          ? unlocked.map((p) => p.title).join(' · ')
                          : 'Discover your first Field Note on any island to awaken shared perks across every world.'}
                      </p>
                    </div>
                  );
                })()}
              </div>

              {allIslands.map((isle) => {
                const isActive = isle.islandId === island.islandId;
                const isConfirming = pendingDeleteId === isle.islandId;
                const isRenaming = renamingIslandId === isle.islandId;
                const isOnlyIsland = allIslands.length === 1;
                const isleRelic = getStartingRelicDef(isle.startingRelic);
                const summary = describeIslandCardSummary(
                  isle,
                  nowMs,
                  archipelagoMilestones,
                );
                return (
                  <div
                    key={isle.islandId}
                    className={`rounded-2xl border p-3 transition-colors ${
                      isActive
                        ? isDarkSky
                          ? 'bg-emerald-500/18 border-emerald-400'
                          : 'bg-emerald-50/95 border-emerald-600'
                        : rowSurface
                    }`}
                  >
                    {isRenaming ? (
                      <form
                        onSubmit={(e) => {
                          e.preventDefault();
                          if (onRenameIsland && renameDraft.trim()) {
                            onRenameIsland(isle.islandId, renameDraft);
                          }
                          setRenamingIslandId(null);
                        }}
                        className="flex flex-wrap items-center gap-2"
                      >
                        <input
                          type="text"
                          value={renameDraft}
                          maxLength={28}
                          autoFocus
                          aria-label={`Rename ${isle.islandName}`}
                          onChange={(e) => setRenameDraft(e.target.value)}
                          className={`flex-1 min-w-[140px] min-h-[44px] rounded-xl border px-3 text-sm ${
                            isDarkSky
                              ? 'bg-slate-900 border-white/15 text-white'
                              : 'bg-white border-slate-300 text-slate-900'
                          }`}
                        />
                        <button
                          type="submit"
                          className={`min-h-[44px] px-3.5 rounded-xl text-xs font-semibold ${
                            isDarkSky
                              ? 'bg-emerald-500 text-slate-950 hover:bg-emerald-400'
                              : 'bg-slate-900 text-white hover:bg-slate-800'
                          }`}
                        >
                          Save
                        </button>
                        <button
                          type="button"
                          onClick={() => setRenamingIslandId(null)}
                          className={`min-h-[44px] px-3 rounded-xl text-xs font-medium border ${
                            isDarkSky
                              ? 'border-white/15 text-slate-200 hover:bg-slate-800'
                              : 'border-slate-300 text-slate-700 hover:bg-slate-100'
                          }`}
                        >
                          Cancel
                        </button>
                      </form>
                    ) : (
                      <div className="flex items-start gap-2">
                        <button
                          type="button"
                          onClick={() => {
                            if (!isActive) {
                              onSwitchIsland(isle.islandId);
                            }
                            onClose();
                          }}
                          className="flex-1 min-w-0 min-h-[60px] rounded-xl px-1 py-0.5 text-left transition-opacity hover:opacity-90"
                        >
                          <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-0.5">
                            <span className="inline-flex items-center gap-2 min-w-0">
                              <span
                                aria-hidden="true"
                                className="h-3 w-3 rounded-sm shrink-0 border border-black/20"
                                style={{ backgroundColor: summary.accentHex }}
                              />
                              <span className="font-display text-sm font-semibold break-words">
                                {isle.islandName}
                              </span>
                              {isActive && (
                                <span
                                  className={`text-xs font-semibold ${
                                    isDarkSky ? 'text-emerald-300' : 'text-emerald-700'
                                  }`}
                                >
                                  · Active
                                </span>
                              )}
                            </span>
                            <span className="text-xs opacity-80 tabular-nums shrink-0 font-medium">
                              Layer {isle.unlockedLayer}/10 · {summary.health.label}
                            </span>
                          </div>
                          <div className="mt-1 text-xs opacity-85 leading-snug break-words">
                            {isleRelic.shortName} · {summary.biomeLabel} · {STACK_DEFS[isle.stackId].name}
                          </div>
                          {(summary.identityLine || summary.landmarkLabel) && (
                            <div className="mt-0.5 text-[11px] opacity-75 leading-snug break-words">
                              {summary.identityLine}
                              {summary.landmarkLabel
                                ? `${summary.identityLine ? ' · ' : ''}${summary.landmarkLabel}`
                                : ''}
                            </div>
                          )}
                          <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-0.5 text-[11px] opacity-80 tabular-nums">
                            <span>Tends {summary.charges}/{summary.maxCharges}</span>
                            <span>Notes {isle.discoveredMilestones.length}/3</span>
                            <span>{summary.harmonyRank}</span>
                            <span>{summary.weatherLabel}</span>
                            {summary.statusNote && (
                              <span
                                className={`font-medium ${
                                  summary.statusNote.includes('Gate')
                                    ? isDarkSky
                                      ? 'text-amber-300'
                                      : 'text-amber-700'
                                    : isDarkSky
                                      ? 'text-emerald-300'
                                      : 'text-emerald-700'
                                }`}
                              >
                                {summary.statusNote}
                              </span>
                            )}
                          </div>
                        </button>

                        <div className="flex flex-col sm:flex-row items-center gap-1 shrink-0">
                          {onRenameIsland && (
                            <button
                              type="button"
                              onClick={() => {
                                setPendingDeleteId(null);
                                setRenameDraft(isle.islandName);
                                setRenamingIslandId(isle.islandId);
                              }}
                              aria-label={`Rename ${isle.islandName}`}
                              title={`Rename ${isle.islandName}`}
                              className={`min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl border transition-colors ${
                                isDarkSky
                                  ? 'border-white/12 text-slate-300 hover:bg-slate-800'
                                  : 'border-slate-200 text-slate-600 hover:bg-slate-100'
                              }`}
                            >
                              <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                            </button>
                          )}

                          <button
                            type="button"
                            onClick={() =>
                              setPendingDeleteId(isConfirming ? null : isle.islandId)
                            }
                            aria-label={`Delete ${isle.islandName}`}
                            aria-expanded={isConfirming}
                            title={`Delete ${isle.islandName}`}
                            className={`min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl border transition-colors ${
                              isConfirming
                                ? isDarkSky
                                  ? 'bg-rose-500/25 border-rose-400 text-rose-200'
                                  : 'bg-rose-100 border-rose-400 text-rose-800'
                                : isDarkSky
                                  ? 'border-white/12 text-slate-300 hover:bg-rose-500/20 hover:border-rose-400/50 hover:text-rose-200'
                                  : 'border-slate-200 text-slate-600 hover:bg-rose-50 hover:border-rose-300 hover:text-rose-700'
                            }`}
                          >
                            <Trash2 className="h-4 w-4" aria-hidden="true" />
                          </button>
                        </div>
                      </div>
                    )}

                    {isConfirming && (
                      <div
                        className={`mt-2.5 pt-2.5 border-t ${
                          isDarkSky ? 'border-white/12' : 'border-slate-200/90'
                        }`}
                      >
                        <p className="text-xs font-semibold leading-snug">
                          Delete {isle.islandName}?
                        </p>
                        <p className="mt-0.5 text-xs opacity-80 leading-snug">
                          {isOnlyIsland
                            ? 'This is your only saved world. Deleting it removes its chronicle and replaces it with a fresh starter island.'
                            : isActive
                              ? 'This is your active world. Deleting it removes its chronicle and switches to another saved island.'
                              : 'This permanently removes this island and its recorded chronicle.'}
                        </p>
                        <div className="mt-2.5 flex flex-wrap justify-end gap-2">
                          <button
                            type="button"
                            onClick={() => setPendingDeleteId(null)}
                            className={`min-h-[44px] px-3.5 rounded-xl text-xs font-semibold border transition-colors ${
                              isDarkSky
                                ? 'bg-slate-900/75 border-white/15 text-slate-200 hover:bg-slate-800'
                                : 'bg-white border-slate-300 text-slate-800 hover:bg-slate-100'
                            }`}
                          >
                            Cancel
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              onDeleteIsland(isle.islandId);
                              setPendingDeleteId(null);
                            }}
                            className={`min-h-[44px] px-3.5 rounded-xl text-xs font-semibold transition-colors ${
                              isDarkSky
                                ? 'bg-rose-500 text-slate-950 hover:bg-rose-400'
                                : 'bg-rose-600 text-white hover:bg-rose-700'
                            }`}
                          >
                            Delete World
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}

              {allIslands.length >= MAX_SAVED_ISLANDS ? (
                <div className={`rounded-2xl border p-3.5 text-xs leading-snug text-center opacity-85 ${rowSurface}`}>
                  Archipelago capacity reached ({allIslands.length}/{MAX_SAVED_ISLANDS} worlds). Delete a saved island above to start a fresh one.
                </div>
              ) : (
                <button
                  type="button"
                  onClick={onOpenNewIsland}
                  className={`w-full min-h-[48px] px-4 rounded-2xl font-display text-sm font-semibold transition-transform active:scale-[0.98] motion-reduce:active:scale-100 ${
                    isDarkSky
                      ? 'bg-emerald-500 text-slate-950 hover:bg-emerald-400'
                      : 'bg-emerald-700 text-white hover:bg-emerald-800'
                  }`}
                >
                  Start New Island ({allIslands.length}/{MAX_SAVED_ISLANDS})
                </button>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
