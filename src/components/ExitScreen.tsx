import { ArrowRight, CheckCircle2, LogOut, X } from 'lucide-react';
import { useEffect, useRef } from 'react';
import { BIOME_DEFS } from '../game/layerCatalog';
import { getEffectiveBiome, getIslandHarmonyRank } from '../game/terrariumEngine';
import { TerrariumIslandState } from '../types/world';
import { useModalFocusTrap } from './useModalFocusTrap';

interface ExitConfirmDialogProps {
  open: boolean;
  isDarkSky: boolean;
  island: TerrariumIslandState;
  islandCount: number;
  onConfirmExit: () => void;
  onCancel: () => void;
}

export function ExitConfirmDialog({
  open,
  isDarkSky,
  island,
  islandCount,
  onConfirmExit,
  onCancel,
}: ExitConfirmDialogProps) {
  const dialogRef = useRef<HTMLDivElement | null>(null);
  const cancelBtnRef = useRef<HTMLButtonElement | null>(null);

  useModalFocusTrap(open, dialogRef, cancelBtnRef);

  if (!open) return null;

  const surface = isDarkSky
    ? 'bg-slate-900/96 text-slate-100 border-white/12 shadow-2xl shadow-black/50'
    : 'bg-white/96 text-slate-900 border-slate-900/10 shadow-2xl shadow-slate-900/20';

  const rowSurface = isDarkSky
    ? 'bg-slate-800/75 border-white/10'
    : 'bg-slate-50 border-slate-200/80';

  const effectiveBiome = getEffectiveBiome(island);
  const biomeLabel = island.biomeId
    ? BIOME_DEFS[island.biomeId].name
    : `Shaping ${BIOME_DEFS[effectiveBiome].name}`;
  const harmonyRank = getIslandHarmonyRank(island);

  return (
    <div
      className="fixed inset-0 z-30 flex items-end sm:items-center justify-center bg-slate-950/45 p-0 sm:p-4"
      onClick={onCancel}
      role="presentation"
    >
      <div
        ref={dialogRef}
        tabIndex={-1}
        role="dialog"
        aria-modal="true"
        aria-labelledby="exit-dialog-title"
        onClick={(e) => e.stopPropagation()}
        className={`atoll-enter relative w-full sm:max-w-md max-h-[88dvh] flex flex-col overflow-hidden rounded-t-3xl sm:rounded-3xl border select-text ${surface}`}
      >
        <div className="flex items-start justify-between gap-3 p-5 pb-3 border-b border-current/10 shrink-0">
          <div className="min-w-0">
            <h2 id="exit-dialog-title" className="font-display text-xl font-semibold tracking-tight leading-snug">
              Leave Atoll?
            </h2>
            <p className="mt-1 text-xs opacity-80 leading-snug">
              Your islands are saved automatically in this browser.
            </p>
          </div>
          <button
            type="button"
            onClick={onCancel}
            aria-label="Close"
            className={`min-h-[44px] min-w-[44px] flex items-center justify-center rounded-2xl shrink-0 transition-colors ${
              isDarkSky ? 'text-slate-200 hover:bg-slate-800' : 'text-slate-600 hover:bg-slate-100'
            }`}
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="p-5 space-y-3 overflow-y-auto min-h-0">
          <div className={`rounded-2xl border p-3.5 ${rowSurface}`}>
            <div className="flex flex-wrap items-baseline justify-between gap-x-2 gap-y-0.5">
              <span className="font-display text-sm font-semibold">{island.islandName}</span>
              <span className="text-xs opacity-75 tabular-nums">
                Layer {island.unlockedLayer}/10
              </span>
            </div>
            <p className="mt-0.5 text-xs opacity-80 leading-snug tabular-nums">
              {biomeLabel} · {harmonyRank} · {island.discoveredMilestones.length}/3 discoveries ·{' '}
              {islandCount === 1 ? '1 saved island' : `${islandCount} saved islands`}
            </p>
          </div>
          <p className="text-xs opacity-80 leading-relaxed">
            Exiting saves your current progress, pauses the 3D scene to rest your device, and lets you safely close this tab or resume later.
          </p>
        </div>

        <div className="px-5 py-4 pb-[max(1rem,env(safe-area-inset-bottom))] border-t border-current/10 flex flex-wrap items-center justify-end gap-2 shrink-0">
          <button
            ref={cancelBtnRef}
            type="button"
            onClick={onCancel}
            className={`min-h-[44px] px-4 rounded-xl text-xs font-medium transition-colors ${
              isDarkSky
                ? 'bg-slate-800 text-slate-200 hover:bg-slate-700'
                : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
            }`}
          >
            Keep Tending
          </button>
          <button
            type="button"
            onClick={onConfirmExit}
            className={`min-h-[48px] px-4 inline-flex items-center justify-center gap-1.5 rounded-xl font-display text-sm font-semibold transition-transform active:scale-95 motion-reduce:active:scale-100 ${
              isDarkSky
                ? 'bg-emerald-500 text-slate-950 hover:bg-emerald-400'
                : 'bg-emerald-700 text-white hover:bg-emerald-800'
            }`}
          >
            <LogOut className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>Save &amp; Exit</span>
          </button>
        </div>
      </div>
    </div>
  );
}

interface ExitedRestingScreenProps {
  isDarkSky: boolean;
  island: TerrariumIslandState;
  islandCount: number;
  exitedAtMs: number;
  onResume: () => void;
}

export function ExitedRestingScreen({
  isDarkSky,
  island,
  islandCount,
  exitedAtMs,
  onResume,
}: ExitedRestingScreenProps) {
  const resumeBtnRef = useRef<HTMLButtonElement | null>(null);

  useEffect(() => {
    const id = window.requestAnimationFrame(() => {
      resumeBtnRef.current?.focus();
    });
    return () => window.cancelAnimationFrame(id);
  }, []);

  const effectiveBiome = getEffectiveBiome(island);
  const biomeLabel = island.biomeId
    ? BIOME_DEFS[island.biomeId].name
    : `Shaping ${BIOME_DEFS[effectiveBiome].name}`;
  const harmonyRank = getIslandHarmonyRank(island);
  const formattedExitTime = new Date(exitedAtMs).toLocaleTimeString([], {
    hour: 'numeric',
    minute: '2-digit',
  });

  return (
    <section
      aria-labelledby="exited-screen-title"
      className={`fixed inset-0 z-40 flex items-center justify-center p-6 select-text ${
        isDarkSky
          ? 'bg-gradient-to-b from-slate-950 via-slate-900 to-slate-800 text-slate-100'
          : 'bg-gradient-to-b from-sky-100 via-teal-50 to-emerald-50 text-slate-900'
      }`}
    >
      <div
        className={`w-full max-w-md rounded-3xl border p-6 sm:p-8 shadow-xl ${
          isDarkSky
            ? 'bg-slate-900/92 border-white/12 shadow-black/40'
            : 'bg-white/94 border-slate-900/10 shadow-slate-900/10'
        }`}
      >
        <div
          className={`inline-flex h-11 w-11 items-center justify-center rounded-2xl ${
            isDarkSky ? 'bg-emerald-500/20 text-emerald-300' : 'bg-emerald-100 text-emerald-700'
          }`}
        >
          <CheckCircle2 className="h-5 w-5" aria-hidden="true" />
        </div>

        <h1
          id="exited-screen-title"
          className="mt-4 font-display text-2xl font-semibold tracking-tight leading-snug"
        >
          Atoll is resting
        </h1>
        <p className="mt-2 text-sm opacity-85 leading-relaxed">
          {islandCount === 1
            ? `${island.islandName} is saved locally.`
            : `${island.islandName} and all ${islandCount} islands are saved locally.`}{' '}
          The 3D scene is paused to save battery—you can safely close this tab or window now.
        </p>

        <div
          className={`mt-4 rounded-2xl border p-3.5 ${
            isDarkSky
              ? 'bg-slate-800/75 border-white/10'
              : 'bg-slate-50 border-slate-200/80'
          }`}
        >
          <div className="flex flex-wrap items-baseline justify-between gap-x-2 gap-y-0.5">
            <span className="font-display text-sm font-semibold">{island.islandName}</span>
            <span className="text-xs opacity-75 tabular-nums">
              Saved at {formattedExitTime}
            </span>
          </div>
          <p className="mt-0.5 text-xs opacity-80 leading-snug tabular-nums">
            Layer {island.unlockedLayer}/10 · {biomeLabel} · {harmonyRank} · {island.discoveredMilestones.length}/3 discoveries
          </p>
        </div>

        <div className="mt-6 flex items-center justify-end">
          <button
            ref={resumeBtnRef}
            type="button"
            onClick={onResume}
            className={`w-full sm:w-auto min-h-[48px] px-5 inline-flex items-center justify-center gap-2 rounded-2xl font-display text-sm font-semibold transition-transform active:scale-95 motion-reduce:active:scale-100 ${
              isDarkSky
                ? 'bg-emerald-500 text-slate-950 hover:bg-emerald-400'
                : 'bg-emerald-700 text-white hover:bg-emerald-800'
            }`}
          >
            <span>Resume Island</span>
            <ArrowRight className="h-4 w-4 shrink-0" aria-hidden="true" />
          </button>
        </div>
      </div>
    </section>
  );
}
