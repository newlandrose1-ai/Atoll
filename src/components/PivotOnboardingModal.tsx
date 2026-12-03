import { Check, Compass, Sparkles } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { getOptionById, PRIMARY_PIVOT_CATALOG } from '../game/layerCatalog';
import { PrimaryPivotId } from '../types/world';
import { useModalFocusTrap } from './useModalFocusTrap';

interface PivotOnboardingModalProps {
  open: boolean;
  isDarkSky: boolean;
  islandName: string;
  initialPivotId?: PrimaryPivotId;
  onConfirm: (pivotId: PrimaryPivotId, customName?: string) => void;
}

function MiniBandRow({
  label,
  min,
  max,
  isDarkSky,
}: {
  label: string;
  min: number;
  max: number;
  isDarkSky: boolean;
}) {
  return (
    <div className="flex items-center gap-2 text-[11px] leading-none">
      <span className="w-11 shrink-0 opacity-75">{label}</span>
      <div
        className={`relative h-2 flex-1 rounded-full overflow-hidden ${
          isDarkSky ? 'bg-slate-900/80' : 'bg-slate-200/90'
        }`}
        aria-hidden="true"
      >
        <div
          className={`absolute inset-y-0 rounded-full ${
            isDarkSky
              ? 'bg-emerald-400/70 border border-emerald-300/80'
              : 'bg-emerald-500/65 border border-emerald-600/60'
          }`}
          style={{ left: `${min}%`, width: `${Math.max(8, max - min)}%` }}
        />
      </div>
      <span className="w-12 text-right font-medium opacity-80 tabular-nums">
        {min}–{max}%
      </span>
    </div>
  );
}

export function PivotOnboardingModal({
  open,
  isDarkSky,
  islandName,
  initialPivotId = 'temperate_grove',
  onConfirm,
}: PivotOnboardingModalProps) {
  const [selectedPivot, setSelectedPivot] = useState<PrimaryPivotId>(initialPivotId);
  const [nameDraft, setNameDraft] = useState(islandName);
  const dialogRef = useRef<HTMLDivElement | null>(null);
  const confirmBtnRef = useRef<HTMLButtonElement | null>(null);

  useEffect(() => {
    if (open) {
      setSelectedPivot(initialPivotId);
      setNameDraft(islandName);
    }
  }, [open, initialPivotId, islandName]);

  useModalFocusTrap(open, dialogRef, confirmBtnRef);

  if (!open) return null;

  const surface = isDarkSky
    ? 'bg-slate-900/96 text-slate-100 border-white/12 shadow-2xl shadow-black/50'
    : 'bg-white/96 text-slate-900 border-slate-900/10 shadow-2xl shadow-slate-900/20';

  const activePivotDef =
    PRIMARY_PIVOT_CATALOG.find((p) => p.id === selectedPivot) ?? PRIMARY_PIVOT_CATALOG[0];

  return (
    <div
      className="fixed inset-0 z-30 flex items-end sm:items-center justify-center bg-slate-950/35 p-0 sm:p-4"
      role="presentation"
    >
      <div
        ref={dialogRef}
        tabIndex={-1}
        role="dialog"
        aria-modal="true"
        aria-labelledby="pivot-onboarding-title"
        className={`atoll-enter relative w-full sm:max-w-lg max-h-[86dvh] flex flex-col overflow-hidden rounded-t-3xl sm:rounded-3xl border select-text ${surface}`}
      >
        <div
          aria-hidden="true"
          className="mx-auto mt-2.5 h-1 w-9 shrink-0 rounded-full bg-current/20 sm:hidden"
        />

        <div className="px-5 pt-4 pb-3 border-b border-current/10 shrink-0">
          <div
            className={`inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wide ${
              isDarkSky ? 'text-emerald-300' : 'text-emerald-700'
            }`}
          >
            <Compass className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <span>Primary Pivot · Shape Your Island</span>
          </div>
          <h2
            id="pivot-onboarding-title"
            className="mt-1 font-display text-xl font-semibold tracking-tight leading-snug"
          >
            Choose an Ecosystem Focus
          </h2>
          <p className="mt-0.5 text-xs opacity-80 leading-snug">
            Your pivot sets green comfort bands for Moisture, Shelter, and Soil, plus unique flora, creatures, and Notebook discoveries.
          </p>
        </div>

        <div className="flex-1 min-h-0 overflow-y-auto px-5 py-3.5 space-y-3">
          <div>
            <label htmlFor="onboarding-island-name" className="block text-[11px] font-semibold opacity-80 mb-1">
              Island Name
            </label>
            <input
              id="onboarding-island-name"
              type="text"
              value={nameDraft}
              maxLength={28}
              onChange={(e) => setNameDraft(e.target.value)}
              placeholder={islandName}
              className={`w-full min-h-[44px] rounded-xl border px-3 text-sm ${
                isDarkSky
                  ? 'bg-slate-800 border-white/12 text-white placeholder:text-slate-400 focus:border-emerald-400'
                  : 'bg-slate-50 border-slate-200 text-slate-900 placeholder:text-slate-500 focus:border-emerald-600'
              }`}
            />
          </div>

          <div className="space-y-2" role="radiogroup" aria-label="Primary Ecosystem Pivots">
            {PRIMARY_PIVOT_CATALOG.map((pivot) => {
              const active = selectedPivot === pivot.id;
              const landmarkTitle =
                getOptionById(pivot.signatureLandmarkId)?.title.split('·')[0].trim() ??
                'Unique Structure';
              return (
                <button
                  key={pivot.id}
                  type="button"
                  role="radio"
                  aria-checked={active}
                  onClick={() => setSelectedPivot(pivot.id)}
                  className={`w-full rounded-2xl border p-3.5 text-left transition-transform duration-150 active:scale-[0.985] motion-reduce:active:scale-100 ${
                    active
                      ? isDarkSky
                        ? 'bg-emerald-500/18 border-emerald-400 text-slate-50'
                        : 'bg-emerald-50 border-emerald-600 text-slate-950'
                      : isDarkSky
                        ? 'bg-slate-800/75 border-white/10 text-slate-200 hover:bg-slate-800'
                        : 'bg-slate-50 border-slate-200 text-slate-800 hover:bg-slate-100'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span
                          aria-hidden="true"
                          className="h-3 w-3 rounded-sm shrink-0 border border-black/15"
                          style={{ backgroundColor: pivot.accentHex }}
                        />
                        <span className="font-display text-sm font-semibold leading-snug">
                          {pivot.name}
                        </span>
                        <span className="text-[11px] opacity-70 truncate">{pivot.tagline}</span>
                      </div>
                      <p className="mt-1 text-xs opacity-85 leading-snug">{pivot.description}</p>
                    </div>
                    <span
                      className={`h-5 w-5 rounded-full flex items-center justify-center shrink-0 mt-0.5 border ${
                        active
                          ? isDarkSky
                            ? 'bg-emerald-400 border-emerald-300 text-slate-950'
                            : 'bg-emerald-600 border-emerald-600 text-white'
                          : 'border-current/25'
                      }`}
                      aria-hidden="true"
                    >
                      {active && <Check className="h-3 w-3" />}
                    </span>
                  </div>

                  <div className="mt-2.5 space-y-1.5 pt-2 border-t border-current/10">
                    <MiniBandRow
                      label="Water"
                      min={pivot.optimalBands.moisture.min}
                      max={pivot.optimalBands.moisture.max}
                      isDarkSky={isDarkSky}
                    />
                    <MiniBandRow
                      label="Shelter"
                      min={pivot.optimalBands.shelter.min}
                      max={pivot.optimalBands.shelter.max}
                      isDarkSky={isDarkSky}
                    />
                    <MiniBandRow
                      label="Soil"
                      min={pivot.optimalBands.fertility.min}
                      max={pivot.optimalBands.fertility.max}
                      isDarkSky={isDarkSky}
                    />
                  </div>

                  <div className="mt-2 flex flex-wrap items-center justify-between gap-1.5 text-[11px] opacity-75">
                    <span>{pivot.starterVisualHint}</span>
                    <span
                      className={`inline-flex items-center gap-1 font-medium ${
                        isDarkSky ? 'text-emerald-300' : 'text-emerald-700'
                      }`}
                    >
                      <Sparkles className="h-3 w-3 shrink-0" aria-hidden="true" />
                      {landmarkTitle}
                    </span>
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        <div className="px-5 py-3.5 pb-[max(0.9rem,env(safe-area-inset-bottom))] border-t border-current/10 shrink-0">
          <button
            ref={confirmBtnRef}
            type="button"
            onClick={() => onConfirm(selectedPivot, nameDraft.trim() || undefined)}
            className={`w-full min-h-[48px] px-5 rounded-2xl font-display text-sm font-semibold transition-transform active:scale-[0.98] motion-reduce:active:scale-100 ${
              isDarkSky
                ? 'bg-emerald-500 text-slate-950 hover:bg-emerald-400'
                : 'bg-emerald-700 text-white hover:bg-emerald-800'
            }`}
          >
            Begin with {activePivotDef.name}
          </button>
        </div>
      </div>
    </div>
  );
}
