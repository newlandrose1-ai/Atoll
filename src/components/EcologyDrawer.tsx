import { Check, Trash2, X } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import {
  BIOME_DEFS,
  getCompatibleOptionsForSlot,
  getOptionById,
  LAYER_SLOTS,
  STACK_DEFS,
} from '../game/layerCatalog';
import { getEffectiveBiome, getIslandHealthSummary } from '../game/terrariumEngine';
import { BiomeId, LayerSlot, TerrariumIslandState } from '../types/world';

export type EcologyTab = 'layers' | 'chronicle' | 'islands';

interface EcologyDrawerProps {
  open: boolean;
  activeTab: EcologyTab;
  onChangeTab: (tab: EcologyTab) => void;
  isDarkSky: boolean;
  island: TerrariumIslandState;
  allIslands: TerrariumIslandState[];
  onSwitchIsland: (islandId: string) => void;
  onDeleteIsland: (islandId: string) => void;
  onSetPreferredBiome: (biomeId: BiomeId | null) => void;
  onChooseBranch: (slot: LayerSlot, optionId: string) => void;
  onOpenNewIsland: () => void;
  onClose: () => void;
}

function formatChronicleTime(ts: number): string {
  const d = new Date(ts);
  return d.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
}

const BIOME_LIST: BiomeId[] = [
  'temperate_grove',
  'coastal_marsh',
  'volcanic_ashland',
  'dry_steppe',
  'fungal_hollow',
];

const TAB_ORDER: EcologyTab[] = ['layers', 'chronicle', 'islands'];

export function EcologyDrawer({
  open,
  activeTab,
  onChangeTab,
  isDarkSky,
  island,
  allIslands,
  onSwitchIsland,
  onDeleteIsland,
  onSetPreferredBiome,
  onChooseBranch,
  onOpenNewIsland,
  onClose,
}: EcologyDrawerProps) {
  const closeBtnRef = useRef<HTMLButtonElement | null>(null);
  const prevFocusRef = useRef<HTMLElement | null>(null);
  const [pendingDeleteId, setPendingDeleteId] = useState<string | null>(null);

  useEffect(() => {
    if (!open || activeTab !== 'islands') {
      setPendingDeleteId(null);
    }
  }, [open, activeTab]);

  useEffect(() => {
    if (open) {
      prevFocusRef.current =
        document.activeElement instanceof HTMLElement ? document.activeElement : null;
      const id = window.requestAnimationFrame(() => {
        closeBtnRef.current?.focus();
      });
      return () => window.cancelAnimationFrame(id);
    }
    if (prevFocusRef.current && prevFocusRef.current.isConnected) {
      prevFocusRef.current.focus();
      prevFocusRef.current = null;
    }
  }, [open]);

  if (!open) return null;

  const surface = isDarkSky
    ? 'bg-slate-900/96 text-slate-100 border-white/12 shadow-2xl shadow-black/50'
    : 'bg-white/96 text-slate-900 border-slate-900/10 shadow-2xl shadow-slate-900/20';

  const rowSurface = isDarkSky
    ? 'bg-slate-800/75 border-white/8'
    : 'bg-slate-50 border-slate-200/80';
  const effectiveBiome = getEffectiveBiome(island);
  const stackDef = STACK_DEFS[island.stackId];
  const biomeDef = BIOME_DEFS[effectiveBiome];
  const health = getIslandHealthSummary(island);

  const accentTitleClass = isDarkSky ? 'text-emerald-300' : 'text-emerald-700';

  return (
    <div
      className="fixed inset-0 z-30 flex items-end sm:items-center justify-center bg-slate-950/45 p-0 sm:p-4"
      onClick={onClose}
      role="presentation"
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="ecology-drawer-title"
        onClick={(e) => e.stopPropagation()}
        className={`relative w-full sm:max-w-lg max-h-[88dvh] flex flex-col overflow-hidden rounded-t-3xl sm:rounded-3xl border select-text ${surface}`}
      >
        <div className="flex items-start justify-between gap-3 p-4 sm:p-5 pb-3 border-b border-current/10 shrink-0">
          <div className="min-w-0">
            <h2
              id="ecology-drawer-title"
              className="font-display text-lg font-semibold leading-snug break-words"
            >
              {island.islandName}
            </h2>
            <p className="text-xs opacity-80 mt-0.5 leading-snug">
              {stackDef.name} · {island.biomeId ? biomeDef.name : `Shaping toward ${biomeDef.name}`} · {health.label}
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
            className={`grid grid-cols-3 gap-1 p-1 rounded-xl ${
              isDarkSky ? 'bg-slate-800' : 'bg-slate-100'
            }`}
          >
            {(
              [
                { id: 'layers', label: '10 Layers' },
                { id: 'chronicle', label: 'Chronicle' },
                { id: 'islands', label: `Islands (${allIslands.length})` },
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
                  className={`min-h-[40px] px-1.5 rounded-lg text-xs font-semibold transition-colors truncate ${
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
                  <span className="text-xs font-semibold">{stackDef.name} Route</span>
                  <span className="text-xs opacity-70">Provisional Route</span>
                </div>
                <p className="mt-1 text-xs opacity-85 leading-relaxed">{stackDef.description}</p>
                <p className="mt-1 text-xs opacity-70 leading-snug">
                  Climate pressures: {biomeDef.pressuresLabel}
                </p>
              </div>

              {island.unlockedLayer < 3 && (
                <div className={`rounded-2xl border p-3.5 ${rowSurface}`}>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-xs font-semibold">Layer 3 Biome Fork</span>
                    <span className="text-xs opacity-70">5 Provisional Biomes</span>
                  </div>
                  <p className="text-xs opacity-80 mt-0.5 leading-snug">
                    Pick a provisional biome route or leave it to emerge from moisture and shelter:
                  </p>
                  <div className="mt-2.5 grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                    <button
                      type="button"
                      aria-pressed={island.preferredBiome === null}
                      onClick={() => onSetPreferredBiome(null)}
                      className={`min-h-[42px] px-3 py-2 flex items-center justify-center gap-1.5 rounded-xl text-xs font-semibold border transition-transform duration-150 active:scale-[0.98] motion-reduce:active:scale-100 ${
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
                          className={`min-h-[42px] px-3 py-2 flex items-center justify-center gap-1.5 rounded-xl text-xs font-semibold border transition-transform duration-150 active:scale-[0.98] motion-reduce:active:scale-100 ${
                            active
                              ? isDarkSky
                                ? 'bg-emerald-500 text-slate-950 border-emerald-400'
                                : 'bg-emerald-700 text-white border-emerald-700'
                              : isDarkSky
                                ? 'bg-slate-900/60 border-white/10 text-slate-200'
                                : 'bg-white border-slate-200 text-slate-700'
                          }`}
                        >
                          {active && <Check className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />}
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
                const chosen = getOptionById(island.selectedOptions[slot]);
                const compatible = getCompatibleOptionsForSlot(
                  slot,
                  island.stackId,
                  effectiveBiome,
                  island.selectedOptions,
                );
                const queuedId = island.queuedBranchChoices[slot];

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
                            ? 'Developing Next'
                            : 'Upcoming'}
                      </span>
                    </div>

                    {unlocked && chosen ? (
                      <>
                        <div className={`mt-1 text-xs font-semibold ${accentTitleClass}`}>
                          {chosen.title}
                        </div>
                        <p className="mt-0.5 text-xs opacity-85 leading-snug">{chosen.subtitle}</p>
                        <p className="mt-1 text-xs opacity-75 leading-snug">
                          Enables: {chosen.enablesNote}
                        </p>
                      </>
                    ) : (
                      <>
                        <p className="mt-1 text-xs opacity-85 leading-snug">{slotMeta.purpose}</p>
                        <p className="mt-0.5 text-xs opacity-70 leading-snug">
                          Sign: {slotMeta.visualSign} · {slotMeta.enablesSummary}
                        </p>
                        {isDeveloping && compatible.length > 1 && slot > 3 && (
                          <div className="mt-2.5 flex flex-wrap gap-1.5">
                            {compatible.slice(0, 2).map((opt) => (
                              <button
                                key={opt.id}
                                type="button"
                                aria-pressed={queuedId === opt.id}
                                onClick={() => onChooseBranch(slot, opt.id)}
                                className={`min-h-[38px] px-3 py-1.5 flex items-center gap-1.5 rounded-xl text-xs font-semibold border transition-transform duration-150 active:scale-[0.98] motion-reduce:active:scale-100 ${
                                  queuedId === opt.id
                                    ? isDarkSky
                                      ? 'bg-emerald-500 text-slate-950 border-emerald-400'
                                      : 'bg-emerald-700 text-white border-emerald-700'
                                    : isDarkSky
                                      ? 'bg-slate-900/70 border-white/12 text-slate-200'
                                      : 'bg-white border-slate-200 text-slate-700'
                                }`}
                              >
                                {queuedId === opt.id && <Check className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />}
                                <span>Steer: {opt.title}</span>
                              </button>
                            ))}
                          </div>
                        )}
                      </>
                    )}
                  </div>
                );
              })}
            </>
          )}

          {activeTab === 'chronicle' && (
            <div className="space-y-2.5">
              {island.chronicle.length === 0 ? (
                <div className={`rounded-2xl border p-4 text-xs opacity-75 text-center ${rowSurface}`}>
                  No island events recorded yet. Tend the island to begin its chronicle.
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
            <div className="space-y-2.5">
              {allIslands.map((isle) => {
                const isActive = isle.islandId === island.islandId;
                const isConfirming = pendingDeleteId === isle.islandId;
                const isOnlyIsland = allIslands.length === 1;
                const bName = isle.biomeId
                  ? BIOME_DEFS[isle.biomeId].name
                  : `Shaping ${BIOME_DEFS[getEffectiveBiome(isle)].name}`;
                const isleHealth = getIslandHealthSummary(isle);
                return (
                  <div
                    key={isle.islandId}
                    className={`rounded-2xl border p-2.5 transition-colors ${
                      isActive
                        ? isDarkSky
                          ? 'bg-emerald-500/20 border-emerald-400'
                          : 'bg-emerald-50 border-emerald-600'
                        : rowSurface
                    }`}
                  >
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          onSwitchIsland(isle.islandId);
                          onClose();
                        }}
                        className="flex-1 min-w-0 min-h-[52px] rounded-xl px-1.5 py-1 text-left transition-opacity hover:opacity-90"
                      >
                        <div className="flex flex-wrap items-baseline justify-between gap-x-2 gap-y-0.5">
                          <span className="font-display text-sm font-semibold break-words">
                            {isle.islandName}
                            {isActive && (
                              <span
                                className={`ml-1.5 text-xs font-medium ${
                                  isDarkSky ? 'text-emerald-300' : 'text-emerald-700'
                                }`}
                              >
                                · Active
                              </span>
                            )}
                          </span>
                          <span className="text-xs opacity-75 tabular-nums shrink-0">
                            Layer {isle.unlockedLayer}/10 · {isleHealth.label}
                          </span>
                        </div>
                        <div className="mt-0.5 text-xs opacity-80 leading-snug break-words">
                          {STACK_DEFS[isle.stackId].name} · {bName}
                        </div>
                      </button>

                      <button
                        type="button"
                        onClick={() =>
                          setPendingDeleteId(isConfirming ? null : isle.islandId)
                        }
                        aria-label={`Delete ${isle.islandName}`}
                        aria-expanded={isConfirming}
                        title={`Delete ${isle.islandName}`}
                        className={`min-h-[44px] min-w-[44px] shrink-0 flex items-center justify-center rounded-xl border transition-colors ${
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

              <button
                type="button"
                onClick={onOpenNewIsland}
                className={`w-full min-h-[48px] px-4 rounded-2xl font-display text-sm font-semibold transition-transform active:scale-[0.98] motion-reduce:active:scale-100 ${
                  isDarkSky
                    ? 'bg-emerald-500 text-slate-950 hover:bg-emerald-400'
                    : 'bg-slate-900 text-white hover:bg-slate-800'
                }`}
              >
                Start Another Island Route
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
