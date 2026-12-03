import { ArrowLeft, Check, Sparkles, X } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import {
  getOptionById,
  getOptionsForSlot,
  getPrimaryPivotDef,
  PRIMARY_PIVOT_CATALOG,
} from '../game/layerCatalog';
import { MAX_SAVED_ISLANDS } from '../game/terrariumEngine';
import { ArchipelagoPerkDef, BiomeId, PrimaryPivotId, StackId } from '../types/world';
import { useModalFocusTrap } from './useModalFocusTrap';

interface NewIslandModalProps {
  open: boolean;
  returnToIslands?: boolean;
  isDarkSky: boolean;
  currentStackId: StackId;
  islandCount?: number;
  existingNames?: readonly string[];
  unlockedPerks: ArchipelagoPerkDef[];
  unlockedUniqueStructures?: readonly string[];
  onCreate: (params: {
    primaryPivotId: PrimaryPivotId;
    stackId: StackId;
    preferredBiome: BiomeId | null;
    foundationId: string;
    name?: string;
  }) => void;
  onClose: () => void;
}

export function NewIslandModal({
  open,
  returnToIslands = false,
  isDarkSky,
  currentStackId,
  islandCount = 1,
  existingNames = [],
  unlockedPerks,
  unlockedUniqueStructures = [],
  onCreate,
  onClose,
}: NewIslandModalProps) {
  const atCapacity = islandCount >= MAX_SAVED_ISLANDS;
  const foundations = getOptionsForSlot(1);
  const [primaryPivotId, setPrimaryPivotId] = useState<PrimaryPivotId>('coastal_marsh');
  const [foundationId, setFoundationId] = useState<string>(
    getPrimaryPivotDef('coastal_marsh').defaultFoundationId,
  );
  const [name, setName] = useState('');
  const dialogRef = useRef<HTMLDivElement | null>(null);
  const nameInputRef = useRef<HTMLInputElement | null>(null);
  const normalizedExisting = new Set(existingNames.map((n) => n.trim().toLowerCase()));
  const trimmedName = name.trim();
  const hasDuplicateName =
    trimmedName.length > 0 && normalizedExisting.has(trimmedName.toLowerCase());
  const ownedSet = new Set(unlockedUniqueStructures);

  useEffect(() => {
    if (open) {
      const nextPivot =
        PRIMARY_PIVOT_CATALOG[islandCount % PRIMARY_PIVOT_CATALOG.length]?.id ?? 'temperate_grove';
      setPrimaryPivotId(nextPivot);
      setFoundationId(getPrimaryPivotDef(nextPivot).defaultFoundationId);
      setName('');
    }
  }, [open, islandCount]);

  useModalFocusTrap(open, dialogRef, nameInputRef);

  if (!open) return null;

  const selectedPivot = getPrimaryPivotDef(primaryPivotId);
  const surface = isDarkSky
    ? 'bg-slate-900/96 text-slate-100 border-white/12 shadow-2xl shadow-black/50'
    : 'bg-white/96 text-slate-900 border-slate-900/10 shadow-2xl shadow-slate-900/20';

  const cardBtn = (active: boolean) =>
    active
      ? isDarkSky
        ? 'bg-emerald-500/20 border-emerald-400 text-emerald-100'
        : 'bg-emerald-50 border-emerald-600 text-emerald-950'
      : isDarkSky
        ? 'bg-slate-800/80 border-white/10 text-slate-200 hover:bg-slate-800'
        : 'bg-slate-50 border-slate-200 text-slate-800 hover:bg-slate-100';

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
        aria-labelledby="new-island-title"
        onClick={(e) => e.stopPropagation()}
        className={`atoll-enter relative w-full sm:max-w-lg max-h-[88dvh] flex flex-col overflow-hidden rounded-t-3xl sm:rounded-3xl border select-text ${surface}`}
      >
        <div
          aria-hidden="true"
          className="mx-auto mt-2.5 h-1 w-9 shrink-0 rounded-full bg-current/20 sm:hidden"
        />
        <div className="flex items-start justify-between gap-3 p-5 sm:p-6 pb-3 border-b border-current/10 shrink-0">
          <div className="min-w-0">
            {returnToIslands && (
              <button
                type="button"
                onClick={onClose}
                className={`mb-1.5 min-h-[44px] inline-flex items-center gap-1 rounded-lg px-2.5 py-1 -ml-2 text-xs font-semibold transition-colors ${
                  isDarkSky
                    ? 'text-emerald-300 hover:bg-slate-800'
                    : 'text-emerald-700 hover:bg-slate-100'
                }`}
              >
                <ArrowLeft className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                <span>Back to Islands</span>
              </button>
            )}
            <h2 id="new-island-title" className="font-display text-xl font-semibold tracking-tight leading-snug">
              Start New Island
            </h2>
            <p className="mt-1 text-xs opacity-80 leading-snug tabular-nums">
              World {Math.min(MAX_SAVED_ISLANDS, islandCount + 1)} of {MAX_SAVED_ISLANDS} · Choose a Primary Pivot and grow a new ecosystem to unlock Unique Structures across your archipelago.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={returnToIslands ? 'Back to Islands' : 'Close'}
            className={`min-h-[44px] min-w-[44px] flex items-center justify-center rounded-2xl shrink-0 transition-colors ${
              isDarkSky ? 'text-slate-200 hover:bg-slate-800' : 'text-slate-600 hover:bg-slate-100'
            }`}
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="flex-1 min-h-0 overflow-y-auto p-5 sm:p-6 space-y-4">
          {unlockedPerks.length > 0 && (
            <div
              className={`rounded-2xl border p-3 ${
                isDarkSky
                  ? 'bg-emerald-500/12 border-emerald-400/30 text-emerald-100'
                  : 'bg-emerald-50 border-emerald-600/25 text-emerald-950'
              }`}
            >
              <div className="text-xs font-semibold flex items-center gap-1.5">
                <Sparkles className="h-3.5 w-3.5 text-emerald-500 shrink-0" aria-hidden="true" />
                <span>Shared Archipelago Perks ({unlockedPerks.length})</span>
              </div>
              <p className="mt-1 text-xs opacity-85 leading-snug">
                {unlockedPerks.map((p) => p.title).join(' · ')}
              </p>
            </div>
          )}

          <div>
            <label htmlFor="island-name-input" className="block text-xs font-semibold mb-1.5">
              Island Name (Optional)
            </label>
            <input
              ref={nameInputRef}
              id="island-name-input"
              type="text"
              value={name}
              maxLength={28}
              onChange={(e) => setName(e.target.value)}
              placeholder="Leave blank for a unique island name"
              className={`w-full min-h-[44px] rounded-xl border px-3 text-sm ${
                isDarkSky
                  ? 'bg-slate-800 border-white/12 text-white placeholder:text-slate-400 focus:border-emerald-400'
                  : 'bg-slate-50 border-slate-200 text-slate-900 placeholder:text-slate-500 focus:border-emerald-600'
              }`}
            />
            {hasDuplicateName && (
              <p className="mt-1 text-[11px] opacity-75">
                Another saved island already uses this name.
              </p>
            )}
          </div>

          <div>
            <div className="flex flex-wrap items-center justify-between gap-2 mb-1.5">
              <span className="text-xs font-semibold">Primary Pivot</span>
              <span className="text-[11px] opacity-75 tabular-nums">
                {unlockedUniqueStructures.length} Unique Structure{unlockedUniqueStructures.length === 1 ? '' : 's'} Unlocked
              </span>
            </div>
            <div className="grid grid-cols-1 gap-2">
              {PRIMARY_PIVOT_CATALOG.map((pivot) => {
                const active = primaryPivotId === pivot.id;
                const sigLandmark = getOptionById(pivot.signatureLandmarkId);
                const sigTitle = sigLandmark?.title.split('·')[0].trim() ?? 'Unique Structure';
                const sigOwned = ownedSet.has(pivot.signatureLandmarkId);
                return (
                  <button
                    key={pivot.id}
                    type="button"
                    aria-pressed={active}
                    onClick={() => {
                      setPrimaryPivotId(pivot.id);
                      setFoundationId(pivot.defaultFoundationId);
                    }}
                    className={`min-h-[58px] w-full rounded-2xl border p-3 text-left transition-transform duration-150 active:scale-[0.98] motion-reduce:active:scale-100 ${cardBtn(
                      active,
                    )}`}
                  >
                    <div className="flex flex-wrap items-baseline justify-between gap-x-2 gap-y-0.5">
                      <span className="font-display text-sm font-semibold flex items-center gap-1.5">
                        {active ? (
                          <Check className="h-3.5 w-3.5 shrink-0 text-emerald-500" aria-hidden="true" />
                        ) : (
                          <span
                            aria-hidden="true"
                            className="h-2.5 w-2.5 rounded-sm shrink-0 border border-black/15"
                            style={{ backgroundColor: pivot.accentHex }}
                          />
                        )}
                        {pivot.name}
                      </span>
                      <span className="text-[11px] opacity-80">
                        {sigTitle} · {sigOwned ? 'Unlocked' : 'New Reward'}
                      </span>
                    </div>
                    <p className="mt-1 text-xs opacity-85 leading-snug">{pivot.description}</p>
                    <p className="mt-1 text-[11px] opacity-75 tabular-nums">
                      Water {pivot.optimalBands.moisture.min}–{pivot.optimalBands.moisture.max}% · Shelter {pivot.optimalBands.shelter.min}–{pivot.optimalBands.shelter.max}% · Soil {pivot.optimalBands.fertility.min}–{pivot.optimalBands.fertility.max}%
                    </p>
                  </button>
                );
              })}
            </div>
          </div>

          <div>
            <div className="flex flex-wrap items-center justify-between gap-2 mb-1.5">
              <span className="text-xs font-semibold">Starting Bedrock (Layer 1)</span>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
              {foundations.map((fOpt) => {
                const active = foundationId === fOpt.id;
                return (
                  <button
                    key={fOpt.id}
                    type="button"
                    aria-pressed={active}
                    onClick={() => setFoundationId(fOpt.id)}
                    className={`min-h-[50px] w-full rounded-2xl border p-2.5 text-left transition-transform duration-150 active:scale-[0.98] motion-reduce:active:scale-100 ${cardBtn(
                      active,
                    )}`}
                  >
                    <div className="font-display text-xs font-semibold flex items-center gap-1.5">
                      {active && <Check className="h-3.5 w-3.5 shrink-0 text-emerald-500" aria-hidden="true" />}
                      <span className="truncate">{fOpt.title}</span>
                    </div>
                    {fOpt.identityTag && (
                      <div className="text-[10px] opacity-75 mt-0.5 truncate">{fOpt.identityTag}</div>
                    )}
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        <div className="px-5 sm:px-6 py-4 pb-[max(1rem,env(safe-area-inset-bottom))] border-t border-current/10 flex items-center justify-end gap-2 shrink-0">
          <button
            type="button"
            onClick={onClose}
            className={`min-h-[44px] px-4 rounded-xl text-xs font-medium ${
              isDarkSky ? 'bg-slate-800 text-slate-200 hover:bg-slate-700' : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
            }`}
          >
            {returnToIslands ? 'Back to Islands' : 'Cancel'}
          </button>
          <button
            type="button"
            disabled={atCapacity}
            onClick={() => {
              if (atCapacity) return;
              onCreate({
                primaryPivotId,
                stackId: selectedPivot.defaultStackId ?? currentStackId,
                preferredBiome: selectedPivot.biomeId,
                foundationId,
                name: trimmedName || undefined,
              });
            }}
            className={`min-h-[48px] px-5 rounded-xl font-display text-sm font-semibold transition-transform active:scale-95 motion-reduce:active:scale-100 disabled:opacity-50 disabled:pointer-events-none ${
              isDarkSky
                ? 'bg-emerald-500 text-slate-950 hover:bg-emerald-400'
                : 'bg-emerald-700 text-white hover:bg-emerald-800'
            }`}
          >
            {atCapacity ? 'Archive Full (6/6)' : 'Start Island'}
          </button>
        </div>
      </div>
    </div>
  );
}
