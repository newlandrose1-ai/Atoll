import {
  BIOME_DEFS,
  getCompatibleOptionsForSlot,
  getOptionById,
  inferBiomeFromConditions,
  LAYER_CATALOG,
  LAYER_SLOTS,
  LAYER_THRESHOLDS,
  MAX_LAYER,
  MIN_LAYER,
  resolveOptionForSlot,
  STACK_DEFS,
} from './layerCatalog';
import {
  BiomeId,
  ChronicleEntry,
  ConditionSnapshot,
  IslandHealthSummary,
  LayerOptionDef,
  LayerSlot,
  StabilityPhase,
  StackId,
  TendAction,
  TerrariumAppState,
  TerrariumIslandState,
  WeatherState,
} from '../types/world';

const ISLAND_NAMES = [
  'Vesper Isle',
  'Linden Key',
  'Sable Shoal',
  'Briar Cay',
  'Halcyon Holm',
  'Cairn Ait',
  'Marigold Atoll',
  'Tarn Haven',
];

function clampStat(val: number): number {
  return Math.max(5, Math.min(98, Math.round(val * 10) / 10));
}

export function layerForGrowthPoints(points: number): LayerSlot {
  let reached: LayerSlot = MIN_LAYER;
  for (let i = 0; i < LAYER_THRESHOLDS.length; i++) {
    if (points >= LAYER_THRESHOLDS[i]) {
      reached = (i + 1) as LayerSlot;
    }
  }
  return reached;
}

export function nextThresholdForLayer(layer: LayerSlot): number | null {
  if (layer >= MAX_LAYER) return null;
  return LAYER_THRESHOLDS[layer];
}

export function computeGrowthRatePerMinute(
  conditions: ConditionSnapshot,
  stackId: StackId = 'stillwater',
  recoveryActive = false,
): number {
  const mFit = 1 - Math.min(1, Math.abs(conditions.moisture - 58) / 72);
  const sFit = 1 - Math.min(1, Math.abs(conditions.shelter - 58) / 72);
  const fFit = 0.45 + 0.55 * (conditions.fertility / 100);
  const synergy = mFit * 0.35 + sFit * 0.33 + fFit * 0.32;
  const baseRate = Math.max(0.28, 0.36 + synergy * 1.12);
  const stackMult = STACK_DEFS[stackId].growthMultiplier;
  const recoveryMult = recoveryActive ? (stackId === 'wildfire' ? 1.16 : 0.88) : 1.0;
  return Math.round(baseRate * stackMult * recoveryMult * 1000) / 1000;
}

export function deriveWeatherState(
  conditions: ConditionSnapshot,
  biomeId: BiomeId | null,
  weatherBoostUntilMs: number | null,
  recoveryUntilMs: number | null,
  nowMs: number,
): WeatherState {
  if (weatherBoostUntilMs !== null && nowMs < weatherBoostUntilMs) {
    return 'rain';
  }
  if (conditions.moisture < 24) {
    return 'drought';
  }
  if (recoveryUntilMs !== null && nowMs < recoveryUntilMs) {
    if (biomeId === 'volcanic_ashland') return 'ash_wind';
    if (biomeId === 'fungal_hollow') return 'spores';
    if (biomeId === 'dry_steppe') return 'drought';
    if (biomeId === 'coastal_marsh') return 'rain';
    return 'mist';
  }
  if (biomeId === 'volcanic_ashland' && conditions.shelter < 42) {
    return 'ash_wind';
  }
  if (biomeId === 'fungal_hollow' && conditions.moisture > 58 && conditions.shelter > 62) {
    return 'spores';
  }
  if (biomeId === 'coastal_marsh') {
    if (conditions.moisture > 82 && conditions.shelter < 54) return 'mist';
    return 'breeze';
  }
  if (biomeId === 'dry_steppe') {
    if (conditions.moisture < 32) return 'drought';
    if (conditions.shelter < 48) return 'breeze';
  }
  if (conditions.moisture > 80 && conditions.shelter > 60) {
    return 'mist';
  }
  return 'clear';
}

function getAmbientTargets(biomeId: BiomeId | null): ConditionSnapshot {
  switch (biomeId) {
    case 'coastal_marsh':
      return { moisture: 74, shelter: 52, fertility: 52 };
    case 'volcanic_ashland':
      return { moisture: 38, shelter: 36, fertility: 64 };
    case 'dry_steppe':
      return { moisture: 30, shelter: 44, fertility: 42 };
    case 'fungal_hollow':
      return { moisture: 70, shelter: 76, fertility: 70 };
    case 'temperate_grove':
    default:
      return { moisture: 58, shelter: 62, fertility: 58 };
  }
}

function createBiomePressure(
  biomeId: BiomeId | null,
  stackId: StackId,
): {
  label: string;
  detail: string;
  deltaMoisture: number;
  deltaShelter: number;
  deltaFertility: number;
} {
  const effective = biomeId ?? 'temperate_grove';
  if (effective === 'volcanic_ashland') {
    return {
      label: stackId === 'wildfire' ? 'Ember Gust' : 'Warm Ash Drift',
      detail: 'Warm ash winds swept the ridge, enriching mineral soil while thinning cover.',
      deltaMoisture: -6,
      deltaShelter: -9,
      deltaFertility: 7,
    };
  }
  if (effective === 'coastal_marsh') {
    return {
      label: 'Tidal Surge',
      detail: 'Salt spray and high water flooded the flats, testing reed root shelter.',
      deltaMoisture: 10,
      deltaShelter: -7,
      deltaFertility: 2,
    };
  }
  if (effective === 'dry_steppe') {
    return {
      label: 'Dry Gale',
      detail: 'Sun-baked winds parched the steppe mesas and stirred pioneer growth.',
      deltaMoisture: -11,
      deltaShelter: -5,
      deltaFertility: 1,
    };
  }
  if (effective === 'fungal_hollow') {
    return {
      label: 'Spore Haze',
      detail: 'Dense twilight spores and cool damp fog settled through the hollow.',
      deltaMoisture: 8,
      deltaShelter: 4,
      deltaFertility: 6,
    };
  }
  return {
    label: stackId === 'wildfire' ? 'Brisk Squall' : 'Morning Mist',
    detail:
      stackId === 'wildfire'
        ? 'A brisk squall cleared weak stems and opened fresh sunlit ground.'
        : 'Soft mist draped the grove, refreshing moss and tender shoots.',
    deltaMoisture: 6,
    deltaShelter: stackId === 'wildfire' ? -6 : 3,
    deltaFertility: 3,
  };
}

export function createIsland(options?: {
  stackId?: StackId;
  preferredBiome?: BiomeId | null;
  name?: string;
  seed?: number;
  nowMs?: number;
  indexHint?: number;
}): TerrariumIslandState {
  const nowMs = options?.nowMs ?? Date.now();
  const seed =
    options?.seed ?? Math.floor((nowMs % 100000) + Math.random() * 90000);
  const stackId: StackId = options?.stackId ?? 'stillwater';
  const preferredBiome: BiomeId | null = options?.preferredBiome ?? null;
  const idx = (options?.indexHint ?? Math.abs(seed)) % ISLAND_NAMES.length;
  const islandName = options?.name?.trim() || ISLAND_NAMES[idx];

  let conditions: ConditionSnapshot = {
    moisture: 56,
    shelter: 58,
    fertility: 54,
  };
  if (preferredBiome === 'coastal_marsh') {
    conditions = { moisture: 78, shelter: 50, fertility: 50 };
  } else if (preferredBiome === 'volcanic_ashland') {
    conditions = { moisture: 36, shelter: 34, fertility: 66 };
  } else if (preferredBiome === 'dry_steppe') {
    conditions = { moisture: 28, shelter: 44, fertility: 38 };
  } else if (preferredBiome === 'fungal_hollow') {
    conditions = { moisture: 70, shelter: 78, fertility: 72 };
  } else if (preferredBiome === 'temperate_grove') {
    conditions = { moisture: 60, shelter: 64, fertility: 62 };
  }

  const foundation = LAYER_CATALOG.find((o) => o.id === 'foundation_basalt')!;

  return {
    islandId: `isle_${nowMs.toString(36)}_${(seed % 9973).toString(36)}`,
    islandName,
    seed,
    stackId,
    preferredBiome,
    biomeId: null,
    unlockedLayer: 1,
    growthPoints: 0,
    selectedOptions: {
      1: foundation.id,
    },
    queuedBranchChoices: {},
    conditions,
    weather: 'clear',
    weatherBoostUntilMs: null,
    recoveryUntilMs: null,
    activePressureLabel: null,
    createdAt: nowMs,
    lastSimulatedAt: nowMs,
    lastTendedAt: null,
    lastLayerAdvancedAt: nowMs,
    totalTends: 0,
    chronicle: [
      {
        id: `ev_${nowMs}_1`,
        timestampMs: nowMs,
        slot: 1,
        title: `${foundation.title} Adrift`,
        detail: `${islandName} began on the ${STACK_DEFS[stackId].name} route.`,
        kind: 'emerge',
      },
    ],
  };
}

/**
 * Resolves any unlocked layers up to `targetLayer` deterministically through the catalog.
 */
function unlockLayersUpTo(
  island: TerrariumIslandState,
  targetLayer: LayerSlot,
  eventTimeMs: number,
): TerrariumIslandState {
  if (targetLayer <= island.unlockedLayer && island.selectedOptions[targetLayer]) {
    return island;
  }

  let nextBiomeId = island.biomeId;
  const nextSelected: Partial<Record<LayerSlot, string>> = { ...island.selectedOptions };
  const nextQueued: Partial<Record<LayerSlot, string>> = { ...island.queuedBranchChoices };
  const nextChronicle = [...island.chronicle];
  let didAdvance = false;

  for (let s = 1; s <= targetLayer; s++) {
    const slot = s as LayerSlot;
    if (nextSelected[slot]) continue;

    const chosen = resolveOptionForSlot(
      slot,
      island.stackId,
      nextBiomeId,
      island.preferredBiome,
      island.conditions,
      nextSelected,
      island.seed,
      nextQueued[slot],
    );
    nextSelected[slot] = chosen.id;
    delete nextQueued[slot];
    didAdvance = true;

    if (slot === 3 && chosen.biomeForkId) {
      nextBiomeId = chosen.biomeForkId;
    }

    const slotMeta = LAYER_SLOTS[slot - 1];
    nextChronicle.unshift({
      id: `ev_${eventTimeMs}_${slot}`,
      timestampMs: eventTimeMs,
      slot,
      title: `${slotMeta.name}: ${chosen.title}`,
      detail: `${chosen.ecologyNote} ${chosen.enablesNote}`,
      kind: slot === 3 ? 'biome' : 'emerge',
    });
  }

  return {
    ...island,
    biomeId: nextBiomeId,
    unlockedLayer: Math.max(island.unlockedLayer, targetLayer) as LayerSlot,
    selectedOptions: nextSelected,
    queuedBranchChoices: nextQueued,
    lastLayerAdvancedAt: didAdvance ? eventTimeMs : island.lastLayerAdvancedAt,
    chronicle: nextChronicle.slice(0, 40),
  };
}

/**
 * Advances an island across real elapsed time (safe on load, ticks, or simulated jumps).
 */
export function advanceIslandByTime(
  island: TerrariumIslandState,
  nowMs: number,
): TerrariumIslandState {
  const dtMs = Math.max(0, nowMs - island.lastSimulatedAt);
  if (dtMs < 1000) {
    const derivedWeather = deriveWeatherState(
      island.conditions,
      island.biomeId,
      island.weatherBoostUntilMs,
      island.recoveryUntilMs,
      nowMs,
    );
    const expiredRecovery =
      island.recoveryUntilMs !== null && nowMs >= island.recoveryUntilMs;
    if (derivedWeather !== island.weather || expiredRecovery) {
      return {
        ...island,
        weather: derivedWeather,
        recoveryUntilMs: expiredRecovery ? null : island.recoveryUntilMs,
        activePressureLabel: expiredRecovery ? null : island.activePressureLabel,
      };
    }
    return island;
  }

  const dtMinutes = dtMs / 60000;
  const driftMinutes = Math.min(dtMinutes, 720);
  const ambient = getAmbientTargets(island.biomeId ?? island.preferredBiome);
  const driftRate = 1 - Math.exp(-driftMinutes / 240);

  let nextConditions: ConditionSnapshot = {
    moisture: clampStat(
      island.conditions.moisture + (ambient.moisture - island.conditions.moisture) * driftRate,
    ),
    shelter: clampStat(
      island.conditions.shelter + (ambient.shelter - island.conditions.shelter) * driftRate,
    ),
    fertility: clampStat(
      island.conditions.fertility + (ambient.fertility - island.conditions.fertility) * driftRate * 0.65,
    ),
  };

  let recoveryUntilMs =
    island.recoveryUntilMs !== null && nowMs < island.recoveryUntilMs
      ? island.recoveryUntilMs
      : null;
  let activePressureLabel = recoveryUntilMs !== null ? island.activePressureLabel : null;
  let nextChronicle = island.chronicle;

  // Trigger occasional biome/stack disturbance phases over longer elapsed spans
  if (dtMinutes >= 25 && recoveryUntilMs === null && island.unlockedLayer >= 3) {
    const hourBucket = Math.floor(nowMs / 3_600_000);
    const roll = ((island.seed * 37 + hourBucket * 101) % 100) / 100;
    const threshold = STACK_DEFS[island.stackId].disturbanceRate;
    if (roll < threshold * 0.68) {
      const pressure = createBiomePressure(island.biomeId, island.stackId);
      recoveryUntilMs = nowMs + 30 * 60_000;
      activePressureLabel = pressure.label;
      nextConditions = {
        moisture: clampStat(nextConditions.moisture + pressure.deltaMoisture),
        shelter: clampStat(nextConditions.shelter + pressure.deltaShelter),
        fertility: clampStat(nextConditions.fertility + pressure.deltaFertility),
      };
      nextChronicle = [
        {
          id: `press_${nowMs}`,
          timestampMs: nowMs,
          slot: island.unlockedLayer,
          title: pressure.label,
          detail: pressure.detail,
          kind: 'event' as const,
        },
        ...nextChronicle,
      ].slice(0, 40);
    }
  }

  const avgRate = computeGrowthRatePerMinute(
    nextConditions,
    island.stackId,
    recoveryUntilMs !== null,
  );
  const maxGrowth = LAYER_THRESHOLDS[MAX_LAYER - 1] + 24;
  const nextGrowth = Math.min(maxGrowth, island.growthPoints + dtMinutes * avgRate);
  const targetLayer = layerForGrowthPoints(nextGrowth);

  const clearedBoost =
    island.weatherBoostUntilMs !== null && nowMs >= island.weatherBoostUntilMs
      ? null
      : island.weatherBoostUntilMs;

  const nextWeather = deriveWeatherState(
    nextConditions,
    island.biomeId,
    clearedBoost,
    recoveryUntilMs,
    nowMs,
  );

  let updated: TerrariumIslandState = {
    ...island,
    growthPoints: Math.round(nextGrowth * 100) / 100,
    conditions: nextConditions,
    weather: nextWeather,
    weatherBoostUntilMs: clearedBoost,
    recoveryUntilMs,
    activePressureLabel,
    lastSimulatedAt: nowMs,
    chronicle: nextChronicle,
  };

  if (targetLayer > updated.unlockedLayer) {
    updated = unlockLayersUpTo(updated, targetLayer, nowMs);
  }

  return updated;
}

/**
 * Returns the compatible branch choices for the currently developing layer (Layer `unlockedLayer + 1`).
 */
export function getDevelopingBranchChoices(island: TerrariumIslandState): {
  slot: LayerSlot | null;
  options: LayerOptionDef[];
  selectedId: string | null;
} {
  if (island.unlockedLayer >= MAX_LAYER) {
    return { slot: null, options: [], selectedId: null };
  }
  const nextSlot = (island.unlockedLayer + 1) as LayerSlot;

  if (nextSlot === 3) {
    const biomeOpts = LAYER_CATALOG.filter((o) => o.slot === 3);
    const activeChoice =
      island.queuedBranchChoices[3] ??
      (island.preferredBiome
        ? biomeOpts.find((o) => o.biomeForkId === island.preferredBiome)?.id ?? null
        : null);
    return { slot: 3, options: biomeOpts, selectedId: activeChoice };
  }

  const effectiveBiome = getEffectiveBiome(island);
  const compatible = getCompatibleOptionsForSlot(
    nextSlot,
    island.stackId,
    effectiveBiome,
    island.selectedOptions,
  );
  const selectedId = island.queuedBranchChoices[nextSlot] ?? null;
  return { slot: nextSlot, options: compatible.slice(0, 2), selectedId };
}

/**
 * Lets the player choose between compatible branch options for a developing or upcoming layer.
 */
export function setBranchChoice(
  island: TerrariumIslandState,
  slot: LayerSlot,
  optionId: string,
): TerrariumIslandState {
  if (slot <= island.unlockedLayer) return island;
  const opt = getOptionById(optionId);
  if (!opt || opt.slot !== slot) return island;

  const nextQueued: Partial<Record<LayerSlot, string>> = {
    ...island.queuedBranchChoices,
    [slot]: optionId,
  };

  return {
    ...island,
    preferredBiome: slot === 3 && opt.biomeForkId ? opt.biomeForkId : island.preferredBiome,
    queuedBranchChoices: nextQueued,
  };
}

/**
 * Player tending actions shape Moisture, Shelter, Soil Fertility, or directly nurture the developing layer.
 */
export function tendIsland(
  island: TerrariumIslandState,
  action: TendAction,
  nowMs: number,
): TerrariumIslandState {
  const settled = advanceIslandByTime(island, nowMs);
  const nextCond: ConditionSnapshot = { ...settled.conditions };
  let weatherBoostUntilMs = settled.weatherBoostUntilMs;
  let recoveryUntilMs = settled.recoveryUntilMs;
  let activePressureLabel = settled.activePressureLabel;
  let tendSummary = '';
  let tendTitle = '';
  let bonusGrowth = 2.6;

  if (action === 'moisture') {
    nextCond.moisture = clampStat(nextCond.moisture + 20);
    nextCond.shelter = clampStat(nextCond.shelter - 2);
    weatherBoostUntilMs = nowMs + 35_000;
    tendTitle = 'Misted Island';
    tendSummary = 'Gentle rain shower replenished ground moisture and cooled dry air.';
  } else if (action === 'shelter') {
    nextCond.shelter = clampStat(nextCond.shelter + 20);
    nextCond.fertility = clampStat(nextCond.fertility + 4);
    weatherBoostUntilMs = null;
    if (recoveryUntilMs !== null) {
      recoveryUntilMs = null;
      activePressureLabel = null;
    }
    tendTitle = 'Settled Shelter';
    tendSummary = 'Woven windbreaks and canopy calm steadied micro-climate shelter.';
  } else if (action === 'soil') {
    nextCond.fertility = clampStat(nextCond.fertility + 22);
    nextCond.moisture = clampStat(nextCond.moisture + 4);
    bonusGrowth = 2.9;
    tendTitle = 'Enriched Soil';
    tendSummary = 'Leaf litter and mineral humus nourished the living soil.';
  } else {
    // 'nurture': gently steers conditions toward the developing layer and boosts emergence
    const developing = getDevelopingBranchChoices(settled);
    const targetOpt =
      (developing.selectedId ? getOptionById(developing.selectedId) : null) ??
      developing.options[0] ??
      null;
    if (targetOpt?.conditionPreference) {
      const p = targetOpt.conditionPreference;
      if (p.idealMoisture !== undefined) {
        nextCond.moisture = clampStat(
          nextCond.moisture + (p.idealMoisture - nextCond.moisture) * 0.32,
        );
      }
      if (p.idealShelter !== undefined) {
        nextCond.shelter = clampStat(
          nextCond.shelter + (p.idealShelter - nextCond.shelter) * 0.32,
        );
      }
      if (p.idealFertility !== undefined) {
        nextCond.fertility = clampStat(
          nextCond.fertility + (p.idealFertility - nextCond.fertility) * 0.32,
        );
      }
    } else {
      nextCond.fertility = clampStat(nextCond.fertility + 8);
      nextCond.shelter = clampStat(nextCond.shelter + 6);
    }
    recoveryUntilMs = null;
    activePressureLabel = null;
    bonusGrowth = 4.6;
    const nextSlotMeta =
      settled.unlockedLayer < MAX_LAYER
        ? LAYER_SLOTS[settled.unlockedLayer]
        : LAYER_SLOTS[MAX_LAYER - 1];
    tendTitle = `Nurtured ${nextSlotMeta.name}`;
    tendSummary = `Tended habitat conditions to encourage ${nextSlotMeta.name} emergence.`;
  }

  const nextGrowth = Math.min(
    LAYER_THRESHOLDS[MAX_LAYER - 1] + 24,
    settled.growthPoints + bonusGrowth,
  );
  const targetLayer = layerForGrowthPoints(nextGrowth);
  const nextWeather = deriveWeatherState(
    nextCond,
    settled.biomeId,
    weatherBoostUntilMs,
    recoveryUntilMs,
    nowMs,
  );

  const tendLog: ChronicleEntry = {
    id: `tend_${nowMs}_${settled.totalTends + 1}`,
    timestampMs: nowMs,
    slot: settled.unlockedLayer,
    title: tendTitle,
    detail: tendSummary,
    kind: 'tend',
  };

  let next: TerrariumIslandState = {
    ...settled,
    growthPoints: Math.round(nextGrowth * 100) / 100,
    conditions: nextCond,
    weather: nextWeather,
    weatherBoostUntilMs,
    recoveryUntilMs,
    activePressureLabel,
    lastTendedAt: nowMs,
    lastSimulatedAt: nowMs,
    totalTends: settled.totalTends + 1,
    chronicle: [tendLog, ...settled.chronicle].slice(0, 40),
  };

  if (targetLayer > next.unlockedLayer) {
    next = unlockLayersUpTo(next, targetLayer, nowMs);
  }

  return next;
}

/**
 * Produces an organic health/stability summary for living terrarium presentation.
 */
export function getIslandHealthSummary(
  island: TerrariumIslandState,
  nowMs: number = Date.now(),
): IslandHealthSummary {
  const { moisture, shelter, fertility } = island.conditions;
  const ambient = getAmbientTargets(island.biomeId ?? island.preferredBiome);

  const mFit = 100 - Math.min(100, Math.abs(moisture - ambient.moisture) * 1.45);
  const sFit = 100 - Math.min(100, Math.abs(shelter - ambient.shelter) * 1.45);
  const fFit = 0.4 * 100 + 0.6 * fertility;
  const score = Math.round(Math.max(15, Math.min(99, mFit * 0.34 + sFit * 0.33 + fFit * 0.33)));

  if (island.recoveryUntilMs !== null && nowMs < island.recoveryUntilMs) {
    return {
      label: 'Recovering',
      detail: island.activePressureLabel ?? 'Adapting to weather',
      phase: 'recovering',
      score,
    };
  }

  if (island.weather === 'drought' || moisture < 24 || shelter < 22 || fertility < 24) {
    const cue =
      moisture < 24
        ? 'Needs moisture'
        : shelter < 22
          ? 'Exposed to wind'
          : 'Soil wearing thin';
    return {
      label: 'Stressed',
      detail: cue,
      phase: 'stressed',
      score,
    };
  }

  if (score >= 76) {
    return {
      label: 'Thriving',
      detail:
        island.stackId === 'stillwater'
          ? 'Rich symbiosis'
          : 'Vigorous succession',
      phase: 'thriving',
      score,
    };
  }

  const phase: StabilityPhase = 'steady';
  return {
    label: 'Steady',
    detail:
      island.weather === 'rain'
        ? 'Gentle rain'
        : island.weather === 'spores'
          ? 'Spore drift'
          : island.weather === 'ash_wind'
            ? 'Warm ash breeze'
            : island.weather === 'mist'
              ? 'Soft mist'
              : 'Quiet balance',
    phase,
    score,
  };
}

/**
 * Allows steering the Layer 3 Biome fork before Layer 3 locks in.
 */
export function setPreferredBiome(
  island: TerrariumIslandState,
  preferredBiome: BiomeId | null,
): TerrariumIslandState {
  if (island.unlockedLayer >= 3 && island.biomeId) return island;
  const nextQueued = { ...island.queuedBranchChoices };
  if (preferredBiome) {
    const match = LAYER_CATALOG.find((o) => o.slot === 3 && o.biomeForkId === preferredBiome);
    if (match) nextQueued[3] = match.id;
  } else {
    delete nextQueued[3];
  }
  return { ...island, preferredBiome, queuedBranchChoices: nextQueued };
}

/**
 * Returns the active or currently forming biome for an island.
 */
export function getEffectiveBiome(island: TerrariumIslandState): BiomeId {
  return (
    island.biomeId ??
    inferBiomeFromConditions(island.conditions, island.preferredBiome, island.seed)
  );
}

/**
 * Jumps simulation time forward by `hours` to inspect real growth, disturbances, and emergence.
 */
export function debugAdvanceHours(
  island: TerrariumIslandState,
  hours: number,
  nowMs: number,
): TerrariumIslandState {
  const virtualLast = island.lastSimulatedAt - hours * 3_600_000;
  return advanceIslandByTime({ ...island, lastSimulatedAt: virtualLast }, nowMs);
}

/**
 * Immediately resolves an island up to `targetLayer` for route/preview inspection.
 */
export function debugSetLayer(
  island: TerrariumIslandState,
  targetLayer: LayerSlot,
  nowMs: number,
): TerrariumIslandState {
  const threshold = LAYER_THRESHOLDS[targetLayer - 1];
  if (targetLayer >= island.unlockedLayer) {
    const grown: TerrariumIslandState = {
      ...island,
      growthPoints: Math.max(island.growthPoints, threshold),
      lastSimulatedAt: nowMs,
    };
    return unlockLayersUpTo(grown, targetLayer, nowMs);
  }

  const trimmedSelected: Partial<Record<LayerSlot, string>> = {};
  for (let s = 1; s <= targetLayer; s++) {
    const slot = s as LayerSlot;
    if (island.selectedOptions[slot]) {
      trimmedSelected[slot] = island.selectedOptions[slot];
    }
  }
  return {
    ...island,
    unlockedLayer: targetLayer,
    biomeId: targetLayer < 3 ? null : island.biomeId,
    growthPoints: threshold,
    selectedOptions: trimmedSelected,
    lastSimulatedAt: nowMs,
  };
}

export function createInitialAppState(nowMs: number = Date.now()): TerrariumAppState {
  const firstIsland = createIsland({
    stackId: 'stillwater',
    preferredBiome: null,
    name: 'Vesper Isle',
    nowMs,
    indexHint: 0,
  });
  return {
    activeIslandId: firstIsland.islandId,
    islands: [firstIsland],
  };
}

export function getActiveIsland(state: TerrariumAppState): TerrariumIslandState {
  return (
    state.islands.find((i) => i.islandId === state.activeIslandId) ??
    state.islands[0]
  );
}

export function advanceAppState(
  state: TerrariumAppState,
  nowMs: number,
): TerrariumAppState {
  let nextIslands: TerrariumIslandState[] | null = null;
  for (let i = 0; i < state.islands.length; i++) {
    const isle = state.islands[i];
    const updated = advanceIslandByTime(isle, nowMs);
    if (updated !== isle) {
      if (!nextIslands) {
        nextIslands = state.islands.slice();
      }
      nextIslands[i] = updated;
    }
  }
  return nextIslands ? { ...state, islands: nextIslands } : state;
}

export function startNewIslandInApp(
  state: TerrariumAppState,
  params: {
    stackId?: StackId;
    preferredBiome?: BiomeId | null;
    name?: string;
  },
  nowMs: number,
): TerrariumAppState {
  const current = getActiveIsland(state);
  const altStack: StackId = current.stackId === 'stillwater' ? 'wildfire' : 'stillwater';
  const stackId = params.stackId ?? altStack;

  const newIsland = createIsland({
    stackId,
    preferredBiome: params.preferredBiome ?? null,
    name: params.name,
    nowMs,
    indexHint: state.islands.length,
  });

  const nextIslands = [newIsland, ...state.islands].slice(0, 6);
  return {
    activeIslandId: newIsland.islandId,
    islands: nextIslands,
  };
}

export function switchActiveIsland(
  state: TerrariumAppState,
  islandId: string,
  nowMs: number,
): TerrariumAppState {
  if (!state.islands.some((i) => i.islandId === islandId)) return state;
  const advanced = advanceAppState(state, nowMs);
  return {
    ...advanced,
    activeIslandId: islandId,
  };
}

export function deleteIslandInApp(
  state: TerrariumAppState,
  islandId: string,
  nowMs: number,
): TerrariumAppState {
  if (!state.islands.some((i) => i.islandId === islandId)) return state;

  const remaining = state.islands.filter((i) => i.islandId !== islandId);
  if (remaining.length === 0) {
    const fresh = createIsland({ nowMs, indexHint: 0 });
    return {
      activeIslandId: fresh.islandId,
      islands: [fresh],
    };
  }

  const nextActiveId =
    state.activeIslandId === islandId ? remaining[0].islandId : state.activeIslandId;

  return advanceAppState(
    {
      activeIslandId: nextActiveId,
      islands: remaining,
    },
    nowMs,
  );
}

export function updateActiveIsland(
  state: TerrariumAppState,
  updater: (island: TerrariumIslandState) => TerrariumIslandState,
): TerrariumAppState {
  for (let i = 0; i < state.islands.length; i++) {
    const isle = state.islands[i];
    if (isle.islandId !== state.activeIslandId) continue;
    const next = updater(isle);
    if (next === isle) return state;
    const nextIslands = state.islands.slice();
    nextIslands[i] = next;
    return { ...state, islands: nextIslands };
  }
  return state;
}

export function formatBiomeName(biomeId: BiomeId | null): string {
  if (!biomeId) return 'Forming';
  return BIOME_DEFS[biomeId].name;
}
