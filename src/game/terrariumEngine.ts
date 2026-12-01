import {
  ARCHIPELAGO_PERKS,
  BIOME_DEFS,
  EXCAVATION_INITIAL_DELAY_MS,
  EXCAVATION_REVEAL_INTERVAL_MS,
  EXCAVATION_TREASURE_CATALOG,
  getCompatibleOptionsForSlot,
  getDefaultVillageBuilds,
  getMaxSubIslands,
  getMoonTideInfo,
  getOptionById,
  getVillageBuildLimit,
  inferBiomeFromConditions,
  LAYER_CATALOG,
  LAYER_SLOTS,
  LAYER_THRESHOLDS,
  MAX_LAYER,
  MILESTONE_CATALOG,
  MIN_LAYER,
  MOSS_LIBRARY_BONUS_SLOTS,
  pickRandomStartingRelic,
  resolveOptionForSlot,
  STACK_DEFS,
  SUB_ISLAND_CATALOG,
  SUB_ISLAND_UNLOCK_MS,
  VILLAGE_BUILD_CATALOG,
  VILLAGE_BUILD_LIMIT,
} from './layerCatalog';
import {
  DEFAULT_RELIC_POSITION,
  getRelicPlacementContextForIsland,
  resolveRelicPosition,
} from './relicPlacement';
import { evaluateWeatherCycle } from './weatherCycle';
import {
  ArchipelagoPerkDef,
  BiomeId,
  ChronicleEntry,
  ConditionSnapshot,
  DayPhase,
  GateRequirementItem,
  IslandHealthSummary,
  LayerGateStatus,
  LayerOptionDef,
  LayerSlot,
  MilestoneDef,
  StabilityPhase,
  StackId,
  StartingRelicId,
  SubIslandId,
  TendAction,
  TerrariumAppState,
  TerrariumIslandState,
  VillageBuildId,
  WeatherState,
} from '../types/world';

export const MAX_TEND_CHARGES = 6;
export const TEND_RECHARGE_MS = 45_000;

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

export function getDayPhaseAt(nowMs: number, overrideHours: number | null = null): DayPhase {
  let hoursFloat: number;
  if (overrideHours !== null) {
    hoursFloat = ((overrideHours % 24) + 24) % 24;
  } else {
    const d = new Date(nowMs);
    hoursFloat = d.getHours() + d.getMinutes() / 60 + d.getSeconds() / 3600;
  }
  if (hoursFloat < 5 || hoursFloat >= 20.5) return 'Night';
  if (hoursFloat < 7.5) return 'Dawn';
  if (hoursFloat < 16.75) return 'Daylight';
  if (hoursFloat < 19.25) return 'Golden Hour';
  return 'Dusk';
}

export function getUnlockedPerks(archipelagoMilestones: readonly string[]): ArchipelagoPerkDef[] {
  const count = archipelagoMilestones.length;
  return ARCHIPELAGO_PERKS.filter((p) => count >= p.requiredCount);
}

export function hasPerk(archipelagoMilestones: readonly string[], perkId: string): boolean {
  const count = archipelagoMilestones.length;
  const def = ARCHIPELAGO_PERKS.find((p) => p.id === perkId);
  return def ? count >= def.requiredCount : false;
}

export function getTendRechargeIntervalMs(
  archipelagoMilestones: readonly string[] = [],
  villageBuilds: readonly VillageBuildId[] = [],
  unlockedLayer: LayerSlot = 1,
  selectedOptions?: Partial<Record<LayerSlot, string>>,
): number {
  let interval = hasPerk(archipelagoMilestones, 'perk_swift_awakening')
    ? Math.round(TEND_RECHARGE_MS * 0.75)
    : TEND_RECHARGE_MS;
  const hasBellTower =
    (unlockedLayer >= 9 && villageBuilds.includes('bell_tower')) ||
    (unlockedLayer >= 10 && selectedOptions?.[10] === 'legacy_bell_tower');
  if (hasBellTower) {
    interval = Math.round(interval * 1.25);
  }
  return interval;
}

export function syncTendCharges(
  island: TerrariumIslandState,
  nowMs: number,
  archipelagoMilestones: readonly string[] = [],
): TerrariumIslandState {
  const curCharges = Math.max(0, Math.min(MAX_TEND_CHARGES, Math.floor(island.tendCharges)));
  const lastAt = island.lastTendChargeAt ?? nowMs;
  if (curCharges >= MAX_TEND_CHARGES) {
    if (island.tendCharges === MAX_TEND_CHARGES && lastAt === nowMs) return island;
    return { ...island, tendCharges: MAX_TEND_CHARGES, lastTendChargeAt: nowMs };
  }

  const interval = getTendRechargeIntervalMs(
    archipelagoMilestones,
    island.villageBuilds,
    island.unlockedLayer,
    island.selectedOptions,
  );
  const elapsed = Math.max(0, nowMs - lastAt);
  const gained = Math.floor(elapsed / interval);
  if (gained <= 0) {
    if (curCharges !== island.tendCharges) {
      return { ...island, tendCharges: curCharges };
    }
    return island;
  }

  const nextCharges = Math.min(MAX_TEND_CHARGES, curCharges + gained);
  const nextLastAt =
    nextCharges >= MAX_TEND_CHARGES ? nowMs : lastAt + gained * interval;
  return {
    ...island,
    tendCharges: nextCharges,
    lastTendChargeAt: nextLastAt,
  };
}

export function getNextChargeWaitSeconds(
  island: TerrariumIslandState,
  nowMs: number,
  archipelagoMilestones: readonly string[] = [],
): number {
  if (island.tendCharges >= MAX_TEND_CHARGES) return 0;
  const interval = getTendRechargeIntervalMs(
    archipelagoMilestones,
    island.villageBuilds,
    island.unlockedLayer,
    island.selectedOptions,
  );
  const elapsed = Math.max(0, nowMs - (island.lastTendChargeAt ?? nowMs));
  const remainingMs = Math.max(0, interval - (elapsed % interval));
  return Math.ceil(remainingMs / 1000);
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

export function getAmbientTargets(
  biomeId: BiomeId | null,
  villageBuilds: readonly VillageBuildId[] = [],
  unlockedLayer: LayerSlot = 1,
  nowMs: number = Date.now(),
  overrideHours: number | null = null,
  selectedOptions?: Partial<Record<LayerSlot, string>>,
): ConditionSnapshot {
  let base: ConditionSnapshot;
  switch (biomeId) {
    case 'coastal_marsh':
      base = { moisture: 76, shelter: 54, fertility: 54 };
      break;
    case 'volcanic_ashland':
      base = { moisture: 36, shelter: 38, fertility: 64 };
      break;
    case 'dry_steppe':
      base = { moisture: 32, shelter: 46, fertility: 46 };
      break;
    case 'fungal_hollow':
      base = { moisture: 70, shelter: 76, fertility: 70 };
      break;
    case 'temperate_grove':
    default:
      base = { moisture: 58, shelter: 62, fertility: 58 };
      break;
  }

  let moisture = base.moisture;
  let fertility = base.fertility;

  const hasTideGate =
    (unlockedLayer >= 9 && villageBuilds.includes('tide_gate')) ||
    (unlockedLayer >= 10 && selectedOptions?.[10] === 'legacy_tide_gate');
  if (hasTideGate) {
    const tide = getMoonTideInfo(nowMs, overrideHours);
    const coastalBonus = biomeId === 'coastal_marsh' ? 1.5 : 0;
    const tideBuffer = 4 + coastalBonus + (tide.tideLevel - 0.5) * 3;
    moisture = clampStat(moisture + tideBuffer);
  }

  if (unlockedLayer >= 10 && selectedOptions?.[10] === 'legacy_windmill_festival') {
    moisture = clampStat(moisture + 4);
    fertility = clampStat(fertility + 5);
  }

  return {
    moisture,
    shelter: base.shelter,
    fertility,
  };
}

export function isHarmonicEquilibrium(
  island: TerrariumIslandState,
  nowMs: number = Date.now(),
): boolean {
  if (island.recoveryUntilMs !== null && nowMs < island.recoveryUntilMs) {
    return false;
  }
  const targets = getAmbientTargets(
    island.biomeId ?? island.preferredBiome,
    island.villageBuilds,
    island.unlockedLayer,
    nowMs,
    null,
    island.selectedOptions,
  );
  const mFit = 1 - Math.min(1, Math.abs(island.conditions.moisture - targets.moisture) / 62);
  const sFit = 1 - Math.min(1, Math.abs(island.conditions.shelter - targets.shelter) / 62);
  return mFit >= 0.72 && sFit >= 0.72 && island.conditions.fertility >= 68;
}

export function computeGrowthRatePerMinute(
  conditions: ConditionSnapshot,
  stackId: StackId = 'stillwater',
  recoveryActive = false,
  biomeId: BiomeId | null = null,
  archipelagoMilestones: readonly string[] = [],
  unlockedLayer: LayerSlot = 1,
  villageBuilds: readonly VillageBuildId[] = [],
  selectedOptions?: Partial<Record<LayerSlot, string>>,
): number {
  const targets = getAmbientTargets(
    biomeId,
    villageBuilds,
    unlockedLayer,
    Date.now(),
    null,
    selectedOptions,
  );
  const mFit = 1 - Math.min(1, Math.abs(conditions.moisture - targets.moisture) / 62);
  const sFit = 1 - Math.min(1, Math.abs(conditions.shelter - targets.shelter) / 62);
  const fFit = 0.42 + 0.58 * (conditions.fertility / 100);
  const synergy = mFit * 0.35 + sFit * 0.33 + fFit * 0.32;
  const baseRate = Math.max(0.24, 0.32 + synergy * 1.18);
  const stackMult = STACK_DEFS[stackId].growthMultiplier;
  const recoveryMult = recoveryActive ? (stackId === 'wildfire' ? 1.16 : 0.88) : 1.0;

  let perkMult = 1.0;
  if (unlockedLayer < 3 && hasPerk(archipelagoMilestones, 'perk_swift_awakening')) {
    perkMult *= 1.18;
  }
  if (hasPerk(archipelagoMilestones, 'perk_micro_sanctuary')) {
    perkMult *= 1.12;
  }

  const harmonyMult =
    !recoveryActive && mFit >= 0.72 && sFit >= 0.72 && conditions.fertility >= 68
      ? 1.15
      : 1.0;
  const villageMult =
    unlockedLayer >= 9 && villageBuilds.length > 0
      ? 1 + Math.min(4, villageBuilds.length) * 0.03
      : 1.0;

  return (
    Math.round(baseRate * stackMult * recoveryMult * perkMult * harmonyMult * villageMult * 1000) /
    1000
  );
}

export function deriveWeatherState(
  conditions: ConditionSnapshot,
  biomeId: BiomeId | null,
  weatherBoostUntilMs: number | null,
  recoveryUntilMs: number | null,
  nowMs: number,
  seed = 0,
  weatherClockOffsetMs = 0,
): WeatherState {
  return evaluateWeatherCycle({
    conditions,
    biomeId,
    nowMs,
    seed,
    weatherBoostUntilMs,
    recoveryUntilMs,
    weatherClockOffsetMs,
  }).weather;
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

/**
 * Computes threshold-gated succession requirements for the island's next developing layer.
 */
export function getLayerGateStatus(
  island: TerrariumIslandState,
  nowMs: number = Date.now(),
): LayerGateStatus {
  if (island.unlockedLayer >= MAX_LAYER) {
    return {
      nextSlot: null,
      thresholdPoints: null,
      growthReady: true,
      gateMet: true,
      blockedByThreshold: false,
      requirements: [],
      summaryText: 'All 10 ecological layers established',
    };
  }

  const nextSlot = (island.unlockedLayer + 1) as LayerSlot;
  const thresholdPoints = LAYER_THRESHOLDS[nextSlot - 1];
  const growthReady = island.growthPoints >= thresholdPoints;
  const { moisture, shelter, fertility } = island.conditions;
  const effectiveBiome = getEffectiveBiome(island);
  const health = getIslandHealthSummary(island, nowMs);
  const recovered = island.recoveryUntilMs === null || nowMs >= island.recoveryUntilMs;
  const noDrought = island.weather !== 'drought';

  const requirements: GateRequirementItem[] = [];

  if (nextSlot === 2) {
    requirements.push(
      { id: 'l2_m', label: 'Moisture ≥ 34%', met: moisture >= 34 },
      { id: 'l2_f', label: 'Fertility ≥ 44%', met: fertility >= 44 },
    );
  } else if (nextSlot === 3) {
    const targetBiome = island.preferredBiome ?? effectiveBiome;
    if (targetBiome === 'coastal_marsh') {
      requirements.push({ id: 'l3_cm', label: 'Moisture ≥ 64%', met: moisture >= 64 });
    } else if (targetBiome === 'volcanic_ashland') {
      requirements.push(
        { id: 'l3_va_f', label: 'Fertility ≥ 56%', met: fertility >= 56 },
        { id: 'l3_va_m', label: 'Moisture ≤ 58%', met: moisture <= 58 },
      );
    } else if (targetBiome === 'dry_steppe') {
      requirements.push(
        { id: 'l3_ds_m', label: 'Moisture ≤ 48%', met: moisture <= 48 },
        { id: 'l3_ds_s', label: 'Shelter ≥ 36%', met: shelter >= 36 },
      );
    } else if (targetBiome === 'fungal_hollow') {
      requirements.push(
        { id: 'l3_fh_s', label: 'Shelter ≥ 62%', met: shelter >= 62 },
        { id: 'l3_fh_m', label: 'Moisture ≥ 58%', met: moisture >= 58 },
      );
    } else {
      requirements.push(
        { id: 'l3_tg_m', label: 'Moisture ≥ 48%', met: moisture >= 48 },
        { id: 'l3_tg_s', label: 'Shelter ≥ 48%', met: shelter >= 48 },
      );
    }
  } else if (nextSlot === 4) {
    requirements.push({ id: 'l4_nodry', label: 'No active drought', met: noDrought });
    if (effectiveBiome === 'dry_steppe') {
      requirements.push(
        { id: 'l4_ds_m', label: 'Moisture 24–56%', met: moisture >= 24 && moisture <= 56 },
        { id: 'l4_ds_f', label: 'Fertility ≥ 40%', met: fertility >= 40 },
      );
    } else if (effectiveBiome === 'coastal_marsh') {
      requirements.push(
        { id: 'l4_cm_m', label: 'Moisture ≥ 62%', met: moisture >= 62 },
        { id: 'l4_cm_s', label: 'Shelter ≥ 40%', met: shelter >= 40 },
      );
    } else if (effectiveBiome === 'volcanic_ashland') {
      requirements.push(
        { id: 'l4_va_f', label: 'Fertility ≥ 56%', met: fertility >= 56 },
        { id: 'l4_va_m', label: 'Moisture ≥ 28%', met: moisture >= 28 },
      );
    } else if (effectiveBiome === 'fungal_hollow') {
      requirements.push(
        { id: 'l4_fh_s', label: 'Shelter ≥ 60%', met: shelter >= 60 },
        { id: 'l4_fh_m', label: 'Moisture ≥ 56%', met: moisture >= 56 },
      );
    } else {
      requirements.push(
        { id: 'l4_tg_m', label: 'Moisture ≥ 48%', met: moisture >= 48 },
        { id: 'l4_tg_f', label: 'Fertility ≥ 50%', met: fertility >= 50 },
      );
    }
  } else if (nextSlot === 5) {
    requirements.push({
      id: 'l5_health',
      label: 'Flora health ≥ 56%',
      met: health.score >= 56,
    });
    if (effectiveBiome === 'coastal_marsh') {
      requirements.push({ id: 'l5_m', label: 'Moisture ≥ 64%', met: moisture >= 64 });
    } else if (effectiveBiome === 'dry_steppe') {
      requirements.push({
        id: 'l5_m',
        label: 'Moisture 24–56%',
        met: moisture >= 24 && moisture <= 56,
      });
    } else if (effectiveBiome === 'volcanic_ashland') {
      requirements.push({ id: 'l5_m', label: 'Moisture ≥ 30%', met: moisture >= 30 });
    } else if (effectiveBiome === 'fungal_hollow') {
      requirements.push({ id: 'l5_m', label: 'Moisture ≥ 58%', met: moisture >= 58 });
    } else {
      requirements.push({ id: 'l5_m', label: 'Moisture ≥ 50%', met: moisture >= 50 });
    }
  } else if (nextSlot === 6) {
    const minShelter =
      effectiveBiome === 'volcanic_ashland'
        ? 38
        : island.stackId === 'wildfire'
          ? 44
          : 52;
    requirements.push(
      { id: 'l6_health', label: 'Ecosystem health ≥ 62%', met: health.score >= 62 },
      { id: 'l6_s', label: `Shelter ≥ ${minShelter}%`, met: shelter >= minShelter },
      { id: 'l6_nodry', label: 'No active drought', met: noDrought },
    );
  } else if (nextSlot === 7) {
    const minFert = effectiveBiome === 'dry_steppe' ? 46 : 54;
    const minShelt =
      effectiveBiome === 'volcanic_ashland' || effectiveBiome === 'dry_steppe' ? 44 : 54;
    requirements.push(
      { id: 'l7_calm', label: 'Calm weather (no active surge)', met: recovered },
      { id: 'l7_f', label: `Fertility ≥ ${minFert}%`, met: fertility >= minFert },
      { id: 'l7_s', label: `Shelter ≥ ${minShelt}%`, met: shelter >= minShelt },
    );
  } else if (nextSlot === 8) {
    const minFert = effectiveBiome === 'dry_steppe' ? 48 : 56;
    requirements.push(
      { id: 'l8_health', label: 'Ecosystem health ≥ 68%', met: health.score >= 68 },
      { id: 'l8_f', label: `Fertility ≥ ${minFert}%`, met: fertility >= minFert },
    );
  } else if (nextSlot === 9) {
    requirements.push(
      { id: 'l9_health', label: 'Thriving health ≥ 74%', met: health.score >= 74 },
      { id: 'l9_calm', label: 'Stable climate', met: noDrought && recovered },
    );
  } else {
    requirements.push(
      { id: 'l10_health', label: 'Thriving health ≥ 78%', met: health.score >= 78 },
      { id: 'l10_f', label: 'Fertility ≥ 62%', met: fertility >= 62 },
      {
        id: 'l10_disc',
        label: '1+ Field Journal discovery',
        met: island.discoveredMilestones.length >= 1,
      },
    );
  }

  const gateMet = requirements.every((r) => r.met);
  const unmet = requirements.filter((r) => !r.met);
  const blockedByThreshold = growthReady && !gateMet;
  const summaryText = gateMet
    ? growthReady
      ? 'Threshold met — emerging'
      : 'Habitat ready for emergence'
    : `Needs ${unmet.map((u) => u.label).join(' & ')}`;

  return {
    nextSlot,
    thresholdPoints,
    growthReady,
    gateMet,
    blockedByThreshold,
    requirements,
    summaryText,
  };
}

/**
 * Evaluates live Field Journal milestones for the island's biome & returns newly discovered IDs.
 */
export function evaluateIslandMilestones(
  island: TerrariumIslandState,
  appMilestones: readonly string[],
  nowMs: number,
  overrideHours: number | null = null,
): { island: TerrariumIslandState; newlyDiscovered: MilestoneDef[] } {
  if (!island.biomeId || island.unlockedLayer < 4) {
    return { island, newlyDiscovered: [] };
  }

  const discoveredSet = new Set(island.discoveredMilestones);
  const health = getIslandHealthSummary(island, nowMs);
  const dayPhase = getDayPhaseAt(nowMs, overrideHours);
  const recovered = island.recoveryUntilMs === null || nowMs >= island.recoveryUntilMs;
  const { moisture, shelter, fertility } = island.conditions;

  const newlyDiscovered: MilestoneDef[] = [];
  for (let i = 0; i < MILESTONE_CATALOG.length; i++) {
    const m = MILESTONE_CATALOG[i];
    if (m.biomeId !== island.biomeId) continue;
    if (discoveredSet.has(m.id)) continue;
    if (island.unlockedLayer < m.minLayer) continue;
    if (m.weatherAny && !m.weatherAny.includes(island.weather)) continue;
    if (m.phasesAny && !m.phasesAny.includes(dayPhase)) continue;
    if (m.minMoisture !== undefined && moisture < m.minMoisture) continue;
    if (m.maxMoisture !== undefined && moisture > m.maxMoisture) continue;
    if (m.minShelter !== undefined && shelter < m.minShelter) continue;
    if (m.minFertility !== undefined && fertility < m.minFertility) continue;
    if (m.minHealthScore !== undefined && health.score < m.minHealthScore) continue;
    if (m.requireRecovered && !recovered) continue;

    newlyDiscovered.push(m);
    discoveredSet.add(m.id);
  }

  if (newlyDiscovered.length === 0) {
    return { island, newlyDiscovered: [] };
  }

  const hasBonusPerk = hasPerk(appMilestones, 'perk_weather_attunement');
  const growthBonusPer = hasBonusPerk ? 2.0 : 1.0;
  const maxAllowedGrowth = LAYER_THRESHOLDS[MAX_LAYER - 1] + 24;
  const nextGrowth = Math.min(
    maxAllowedGrowth,
    island.growthPoints + newlyDiscovered.length * growthBonusPer,
  );

  const newEntries: ChronicleEntry[] = newlyDiscovered.map((m, idx) => ({
    id: `ms_${nowMs}_${idx}_${m.id}`,
    timestampMs: nowMs,
    slot: island.unlockedLayer,
    title: `Discovery · ${m.title}`,
    detail: m.subtitle,
    kind: 'milestone',
  }));

  return {
    island: {
      ...island,
      growthPoints: Math.round(nextGrowth * 100) / 100,
      discoveredMilestones: Array.from(discoveredSet),
      chronicle: [...newEntries, ...island.chronicle].slice(0, 40),
    },
    newlyDiscovered,
  };
}

export function getMilestoneProgressChecklist(
  milestone: MilestoneDef,
  island: TerrariumIslandState,
  nowMs: number = Date.now(),
  overrideHours: number | null = null,
): Array<{ label: string; met: boolean }> {
  const health = getIslandHealthSummary(island, nowMs);
  const phase = getDayPhaseAt(nowMs, overrideHours);
  const recovered = island.recoveryUntilMs === null || nowMs >= island.recoveryUntilMs;
  const { moisture, shelter, fertility } = island.conditions;
  const checks: Array<{ label: string; met: boolean }> = [
    { label: `Layer ${milestone.minLayer}+`, met: island.unlockedLayer >= milestone.minLayer },
  ];
  if (milestone.minMoisture !== undefined && milestone.maxMoisture !== undefined) {
    checks.push({
      label: `Moisture ${milestone.minMoisture}–${milestone.maxMoisture}%`,
      met: moisture >= milestone.minMoisture && moisture <= milestone.maxMoisture,
    });
  } else if (milestone.minMoisture !== undefined) {
    checks.push({ label: `Moisture ≥ ${milestone.minMoisture}%`, met: moisture >= milestone.minMoisture });
  } else if (milestone.maxMoisture !== undefined) {
    checks.push({ label: `Moisture ≤ ${milestone.maxMoisture}%`, met: moisture <= milestone.maxMoisture });
  }
  if (milestone.minShelter !== undefined) {
    checks.push({ label: `Shelter ≥ ${milestone.minShelter}%`, met: shelter >= milestone.minShelter });
  }
  if (milestone.minFertility !== undefined) {
    checks.push({ label: `Fertility ≥ ${milestone.minFertility}%`, met: fertility >= milestone.minFertility });
  }
  if (milestone.minHealthScore !== undefined) {
    checks.push({ label: `Health ≥ ${milestone.minHealthScore}%`, met: health.score >= milestone.minHealthScore });
  }
  if (milestone.weatherAny) {
    checks.push({
      label: milestone.weatherAny.map((w) => w.replace('_', ' ')).join(' / '),
      met: milestone.weatherAny.includes(island.weather),
    });
  }
  if (milestone.phasesAny) {
    checks.push({
      label: milestone.phasesAny.join(' / '),
      met: milestone.phasesAny.includes(phase),
    });
  }
  if (milestone.requireRecovered) {
    checks.push({ label: 'Calm weather', met: recovered });
  }
  return checks;
}

export function getIslandHarmonyRank(island: TerrariumIslandState): string {
  const discoveries = island.discoveredMilestones.length;
  if (island.unlockedLayer >= 10 && discoveries >= 3) return 'Sanctuary';
  if (island.unlockedLayer >= 8 && discoveries >= 2) return 'Harmonious';
  if (island.unlockedLayer >= 5 && discoveries >= 1) return 'Flourishing';
  if (island.unlockedLayer >= 3) return 'Settling';
  return 'Seedling';
}

export function getVitalityFactor(
  island: TerrariumIslandState,
  nowMs: number = Date.now(),
  archipelagoMilestones: readonly string[] = [],
): number {
  const health = getIslandHealthSummary(island, nowMs);
  const base = 0.35 + (health.score / 100) * 0.55;
  const discoveryBoost = Math.min(0.15, island.discoveredMilestones.length * 0.05);
  const perkBoost = hasPerk(archipelagoMilestones, 'perk_micro_sanctuary') ? 0.08 : 0;
  return Math.max(0.28, Math.min(1.0, base + discoveryBoost + perkBoost));
}

export function createIsland(options?: {
  stackId?: StackId;
  preferredBiome?: BiomeId | null;
  startingRelic?: StartingRelicId;
  name?: string;
  seed?: number;
  nowMs?: number;
  indexHint?: number;
  archipelagoMilestones?: readonly string[];
}): TerrariumIslandState {
  const nowMs = options?.nowMs ?? Date.now();
  const seed =
    options?.seed ?? Math.floor((nowMs % 100000) + Math.random() * 90000);
  const stackId: StackId = options?.stackId ?? 'stillwater';
  const preferredBiome: BiomeId | null = options?.preferredBiome ?? null;
  const startingRelic: StartingRelicId = options?.startingRelic ?? pickRandomStartingRelic();
  const idx = (options?.indexHint ?? Math.abs(seed)) % ISLAND_NAMES.length;
  const islandName = options?.name?.trim() || ISLAND_NAMES[idx];
  const perks = options?.archipelagoMilestones ?? [];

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
    conditions = { moisture: 30, shelter: 44, fertility: 40 };
  } else if (preferredBiome === 'fungal_hollow') {
    conditions = { moisture: 70, shelter: 78, fertility: 72 };
  } else if (preferredBiome === 'temperate_grove') {
    conditions = { moisture: 60, shelter: 64, fertility: 62 };
  }

  if (hasPerk(perks, 'perk_seeded_resilience')) {
    conditions = {
      ...conditions,
      fertility: clampStat(conditions.fertility + 6),
    };
  }

  const startCharges = hasPerk(perks, 'perk_seeded_resilience')
    ? MAX_TEND_CHARGES
    : MAX_TEND_CHARGES - 1;
  const foundation = LAYER_CATALOG.find((o) => o.id === 'foundation_basalt')!;

  return {
    islandId: `isle_${nowMs.toString(36)}_${(seed % 9973).toString(36)}`,
    islandName,
    seed,
    startingRelic,
    relicPosition: { ...DEFAULT_RELIC_POSITION },
    stackId,
    preferredBiome,
    biomeId: null,
    unlockedLayer: 1,
    growthPoints: 0,
    tendCharges: startCharges,
    lastTendChargeAt: nowMs,
    discoveredMilestones: [],
    selectedOptions: {
      1: foundation.id,
    },
    queuedBranchChoices: {},
    villageBuilds: [],
    starryNightFx: false,
    maxLayerThrivingMs: 0,
    grownSubIslands: [],
    excavationState: { lastRevealAtMs: 0, revealedIds: [] },
    conditions,
    weather: deriveWeatherState(conditions, null, null, null, nowMs, seed, 0),
    weatherBoostUntilMs: null,
    weatherClockOffsetMs: 0,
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
 * Advances unlocked layers one slot at a time ONLY when both growthPoints and Living Gate thresholds are met.
 */
function unlockGatedLayers(
  island: TerrariumIslandState,
  eventTimeMs: number,
  bypassGates = false,
): TerrariumIslandState {
  let current = island;

  while (current.unlockedLayer < MAX_LAYER) {
    const nextSlot = (current.unlockedLayer + 1) as LayerSlot;
    const threshold = LAYER_THRESHOLDS[nextSlot - 1];
    if (current.growthPoints < threshold) break;

    if (!bypassGates) {
      const gate = getLayerGateStatus(current, eventTimeMs);
      if (!gate.gateMet) {
        // Hold growth at threshold until habitat conditions are met
        if (current.growthPoints > threshold) {
          current = { ...current, growthPoints: threshold };
        }
        break;
      }
    }

    const nextSelected: Partial<Record<LayerSlot, string>> = { ...current.selectedOptions };
    const nextQueued: Partial<Record<LayerSlot, string>> = { ...current.queuedBranchChoices };
    const chosen = resolveOptionForSlot(
      nextSlot,
      current.stackId,
      current.biomeId,
      current.preferredBiome,
      current.conditions,
      nextSelected,
      current.seed,
      nextQueued[nextSlot],
    );
    nextSelected[nextSlot] = chosen.id;
    delete nextQueued[nextSlot];

    const nextBiomeId =
      nextSlot === 3 && chosen.biomeForkId ? chosen.biomeForkId : current.biomeId;
    const slotMeta = LAYER_SLOTS[nextSlot - 1];
    const nextChronicle: ChronicleEntry[] = [
      {
        id: `ev_${eventTimeMs}_${nextSlot}`,
        timestampMs: eventTimeMs,
        slot: nextSlot,
        title: `${slotMeta.name}: ${chosen.title}`,
        detail: `${chosen.ecologyNote} ${chosen.enablesNote}`,
        kind: (nextSlot === 3 ? 'biome' : 'emerge') as ChronicleEntry['kind'],
      },
      ...current.chronicle,
    ].slice(0, 40);

    const nextVillageBuilds =
      nextSlot === 9 && current.villageBuilds.length === 0
        ? getDefaultVillageBuilds(chosen.id, current.seed).slice(0, VILLAGE_BUILD_LIMIT)
        : current.villageBuilds;

    const nextExcavationState =
      nextSlot === MAX_LAYER && chosen.id === 'legacy_excavation' && !current.excavationState
        ? { lastRevealAtMs: eventTimeMs, revealedIds: [] }
        : current.excavationState;

    current = {
      ...current,
      biomeId: nextBiomeId,
      unlockedLayer: nextSlot,
      selectedOptions: nextSelected,
      queuedBranchChoices: nextQueued,
      villageBuilds: nextVillageBuilds,
      excavationState: nextExcavationState,
      lastLayerAdvancedAt: eventTimeMs,
      chronicle: nextChronicle,
    };
  }

  return current !== island ? ensureValidRelicPosition(current) : current;
}

/**
 * Advances an island across real elapsed time (safe on load, ticks, or simulated jumps).
 */
export function advanceIslandByTime(
  island: TerrariumIslandState,
  nowMs: number,
  archipelagoMilestones: readonly string[] = [],
  overrideHours: number | null = null,
): TerrariumIslandState {
  const chargeSynced = syncTendCharges(island, nowMs, archipelagoMilestones);
  const dtMs = Math.max(0, nowMs - chargeSynced.lastSimulatedAt);

  if (dtMs < 1000) {
    const derivedWeather = deriveWeatherState(
      chargeSynced.conditions,
      chargeSynced.biomeId,
      chargeSynced.weatherBoostUntilMs,
      chargeSynced.recoveryUntilMs,
      nowMs,
      chargeSynced.seed,
      chargeSynced.weatherClockOffsetMs ?? 0,
    );
    const expiredRecovery =
      chargeSynced.recoveryUntilMs !== null && nowMs >= chargeSynced.recoveryUntilMs;
    let quickNext = chargeSynced;
    if (derivedWeather !== chargeSynced.weather || expiredRecovery) {
      quickNext = {
        ...chargeSynced,
        weather: derivedWeather,
        recoveryUntilMs: expiredRecovery ? null : chargeSynced.recoveryUntilMs,
        activePressureLabel: expiredRecovery ? null : chargeSynced.activePressureLabel,
      };
    }
    const gated = unlockGatedLayers(quickNext, nowMs);
    const msEval = evaluateIslandMilestones(gated, archipelagoMilestones, nowMs, overrideHours);
    return msEval.island;
  }

  const dtMinutes = dtMs / 60000;
  const driftMinutes = Math.min(dtMinutes, 720);
  const effectiveBiome = chargeSynced.biomeId ?? chargeSynced.preferredBiome;
  const ambient = getAmbientTargets(
    effectiveBiome,
    chargeSynced.villageBuilds,
    chargeSynced.unlockedLayer,
    nowMs,
    overrideHours,
    chargeSynced.selectedOptions,
  );
  const hasTideGate =
    (chargeSynced.unlockedLayer >= 9 && chargeSynced.villageBuilds.includes('tide_gate')) ||
    (chargeSynced.unlockedLayer >= 10 &&
      chargeSynced.selectedOptions[10] === 'legacy_tide_gate');
  const hasWindmill =
    chargeSynced.unlockedLayer >= 10 &&
    chargeSynced.selectedOptions[10] === 'legacy_windmill_festival';
  const driftRate = 1 - Math.exp(-driftMinutes / 240);

  let nextConditions: ConditionSnapshot = {
    moisture: clampStat(
      chargeSynced.conditions.moisture + (ambient.moisture - chargeSynced.conditions.moisture) * driftRate,
    ),
    shelter: clampStat(
      chargeSynced.conditions.shelter + (ambient.shelter - chargeSynced.conditions.shelter) * driftRate,
    ),
    fertility: clampStat(
      chargeSynced.conditions.fertility + (ambient.fertility - chargeSynced.conditions.fertility) * driftRate * 0.65,
    ),
  };

  let recoveryUntilMs =
    chargeSynced.recoveryUntilMs !== null && nowMs < chargeSynced.recoveryUntilMs
      ? chargeSynced.recoveryUntilMs
      : null;
  let activePressureLabel = recoveryUntilMs !== null ? chargeSynced.activePressureLabel : null;
  let nextChronicle = chargeSynced.chronicle;

  // Trigger occasional biome/stack disturbance phases over longer elapsed spans
  if (dtMinutes >= 25 && recoveryUntilMs === null && chargeSynced.unlockedLayer >= 3) {
    const hourBucket = Math.floor(nowMs / 3_600_000);
    const roll = ((chargeSynced.seed * 37 + hourBucket * 101) % 100) / 100;
    const threshold = STACK_DEFS[chargeSynced.stackId].disturbanceRate;
    if (roll < threshold * 0.68) {
      const pressure = createBiomePressure(chargeSynced.biomeId, chargeSynced.stackId);
      const recoverDuration = hasPerk(archipelagoMilestones, 'perk_weather_attunement')
        ? 19.5 * 60_000
        : 30 * 60_000;
      recoveryUntilMs = nowMs + recoverDuration;
      activePressureLabel = pressure.label;
      let bufferedDeltaMoisture =
        hasTideGate && pressure.deltaMoisture < 0
          ? Math.round(pressure.deltaMoisture * 0.6)
          : pressure.deltaMoisture;
      if (hasWindmill && bufferedDeltaMoisture < 0) {
        bufferedDeltaMoisture = Math.round(bufferedDeltaMoisture * 0.8);
      }
      const bufferedDeltaFertility =
        hasWindmill && pressure.deltaFertility < 0
          ? Math.round(pressure.deltaFertility * 0.8)
          : pressure.deltaFertility;
      nextConditions = {
        moisture: clampStat(nextConditions.moisture + bufferedDeltaMoisture),
        shelter: clampStat(nextConditions.shelter + pressure.deltaShelter),
        fertility: clampStat(nextConditions.fertility + bufferedDeltaFertility),
      };
      nextChronicle = [
        {
          id: `press_${nowMs}`,
          timestampMs: nowMs,
          slot: chargeSynced.unlockedLayer,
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
    chargeSynced.stackId,
    recoveryUntilMs !== null,
    effectiveBiome,
    archipelagoMilestones,
    chargeSynced.unlockedLayer,
    chargeSynced.villageBuilds,
    chargeSynced.selectedOptions,
  );
  const maxGrowth = LAYER_THRESHOLDS[MAX_LAYER - 1] + 24;
  const nextGrowth = Math.min(maxGrowth, chargeSynced.growthPoints + dtMinutes * avgRate);

  const clearedBoost =
    chargeSynced.weatherBoostUntilMs !== null && nowMs >= chargeSynced.weatherBoostUntilMs
      ? null
      : chargeSynced.weatherBoostUntilMs;

  const nextWeather = deriveWeatherState(
    nextConditions,
    chargeSynced.biomeId,
    clearedBoost,
    recoveryUntilMs,
    nowMs,
    chargeSynced.seed,
    chargeSynced.weatherClockOffsetMs ?? 0,
  );

  // Track thriving duration once the island reaches Layer 10 (unlocks Sub-Islands at 2 in-game days)
  let nextThrivingMs = chargeSynced.maxLayerThrivingMs ?? 0;
  if (chargeSynced.unlockedLayer >= MAX_LAYER && dtMs > 0) {
    let thrivingCreditMs = 0;
    if (dtMinutes < 25) {
      const liveHealth = getIslandHealthSummary(
        {
          ...chargeSynced,
          conditions: nextConditions,
          weather: nextWeather,
          recoveryUntilMs,
          activePressureLabel,
        },
        nowMs,
      );
      if (liveHealth.phase === 'thriving') {
        thrivingCreditMs = dtMs;
      }
    } else {
      const calmWeather = deriveWeatherState(
        nextConditions,
        chargeSynced.biomeId,
        clearedBoost,
        null,
        nowMs,
        chargeSynced.seed,
        chargeSynced.weatherClockOffsetMs ?? 0,
      );
      const calmHealth = getIslandHealthSummary(
        {
          ...chargeSynced,
          conditions: nextConditions,
          weather: calmWeather,
          recoveryUntilMs: null,
          activePressureLabel: null,
        },
        nowMs,
      );
      if (calmHealth.phase === 'thriving') {
        const hadDisturbance = chargeSynced.recoveryUntilMs !== null || recoveryUntilMs !== null;
        thrivingCreditMs = hadDisturbance ? Math.max(0, dtMs - 30 * 60_000) : dtMs;
      }
    }

    if (thrivingCreditMs > 0) {
      const prevThrivingMs = nextThrivingMs;
      nextThrivingMs = prevThrivingMs + thrivingCreditMs;
      if (prevThrivingMs < SUB_ISLAND_UNLOCK_MS && nextThrivingMs >= SUB_ISLAND_UNLOCK_MS) {
        nextChronicle = [
          {
            id: `subunlock_${nowMs}`,
            timestampMs: nowMs,
            slot: MAX_LAYER,
            title: 'Sub-Islands Awakened',
            detail: `${chargeSynced.islandName} thrived for 2 in-game days at Layer 10 — miniature companion sub-islands can now be grown around the atoll.`,
            kind: 'milestone' as const,
          },
          ...nextChronicle,
        ].slice(0, 40);
      }
    }
  }

  let nextExcavationState = chargeSynced.excavationState;
  if (
    chargeSynced.unlockedLayer >= MAX_LAYER &&
    chargeSynced.selectedOptions[10] === 'legacy_excavation'
  ) {
    const existingIds = nextExcavationState?.revealedIds ?? [];
    const lastRevAt = nextExcavationState?.lastRevealAtMs ?? nowMs;
    if (existingIds.length < EXCAVATION_TREASURE_CATALOG.length) {
      const waitMs =
        existingIds.length === 0 ? EXCAVATION_INITIAL_DELAY_MS : EXCAVATION_REVEAL_INTERVAL_MS;
      if (lastRevAt === 0) {
        nextExcavationState = { lastRevealAtMs: nowMs, revealedIds: existingIds };
      } else if (nowMs - lastRevAt >= waitMs) {
        const nextTreasure = EXCAVATION_TREASURE_CATALOG.find(
          (t) => !existingIds.includes(t.id),
        );
        if (nextTreasure) {
          nextExcavationState = {
            lastRevealAtMs: nowMs,
            revealedIds: [...existingIds, nextTreasure.id],
          };
          const findEntry: ChronicleEntry = {
            id: `excav_${nowMs}_${nextTreasure.id}`,
            timestampMs: nowMs,
            slot: MAX_LAYER,
            title: `Half-Buried Find · ${nextTreasure.name}`,
            detail: nextTreasure.detail,
            kind: 'milestone',
          };
          nextChronicle = [findEntry, ...nextChronicle].slice(0, 40);
        }
      }
    } else if (!nextExcavationState) {
      nextExcavationState = { lastRevealAtMs: nowMs, revealedIds: existingIds };
    }
  }

  let updated: TerrariumIslandState = {
    ...chargeSynced,
    growthPoints: Math.round(nextGrowth * 100) / 100,
    maxLayerThrivingMs: nextThrivingMs,
    excavationState: nextExcavationState,
    conditions: nextConditions,
    weather: nextWeather,
    weatherBoostUntilMs: clearedBoost,
    recoveryUntilMs,
    activePressureLabel,
    lastSimulatedAt: nowMs,
    chronicle: nextChronicle,
  };

  updated = unlockGatedLayers(updated, nowMs);
  updated = evaluateIslandMilestones(updated, archipelagoMilestones, nowMs, overrideHours).island;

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
  const maxShown = nextSlot >= 9 ? 6 : 2;
  return { slot: nextSlot, options: compatible.slice(0, maxShown), selectedId };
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

const VALID_VILLAGE_BUILD_SET = new Set<VillageBuildId>(
  VILLAGE_BUILD_CATALOG.map((b) => b.id),
);

/**
 * Toggles a modular village building while enforcing the island build limit
 * (3 base plots, expanded to 4 when Moss Library is active).
 */
export function toggleVillageBuild(
  island: TerrariumIslandState,
  buildId: VillageBuildId,
): {
  island: TerrariumIslandState;
  status: 'added' | 'removed' | 'limit_reached' | 'locked';
} {
  if (island.unlockedLayer < 9 || !VALID_VILLAGE_BUILD_SET.has(buildId)) {
    return { island, status: 'locked' };
  }

  const current = island.villageBuilds ?? [];
  if (current.includes(buildId)) {
    return {
      island: {
        ...island,
        villageBuilds: current.filter((id) => id !== buildId),
      },
      status: 'removed',
    };
  }

  // Moss Library provides its own +1 bonus slot upon construction
  const effectiveLimit =
    buildId === 'moss_library'
      ? VILLAGE_BUILD_LIMIT + MOSS_LIBRARY_BONUS_SLOTS
      : getVillageBuildLimit(current);

  if (current.length >= effectiveLimit) {
    return { island, status: 'limit_reached' };
  }

  return {
    island: ensureValidRelicPosition({
      ...island,
      villageBuilds: [...current, buildId],
    }),
    status: 'added',
  };
}

/**
 * Applies a curated 3-building Settlement preset or queues it before Layer 9.
 */
export function applySettlementPreset(
  island: TerrariumIslandState,
  settlementOptionId: string,
): TerrariumIslandState {
  const opt = getOptionById(settlementOptionId);
  if (!opt || opt.slot !== 9) return island;
  if (island.unlockedLayer < 9) {
    return setBranchChoice(island, 9, settlementOptionId);
  }
  return ensureValidRelicPosition({
    ...island,
    selectedOptions: {
      ...island.selectedOptions,
      9: settlementOptionId,
    },
    villageBuilds: getDefaultVillageBuilds(settlementOptionId, island.seed).slice(
      0,
      VILLAGE_BUILD_LIMIT,
    ),
  });
}

/**
 * Selects the island's single unique late-game building (1 of 3: Windmill, Observatory, or Temple).
 */
export function selectUniqueMonument(
  island: TerrariumIslandState,
  optionId: string,
  nowMs: number = Date.now(),
): TerrariumIslandState {
  const opt = getOptionById(optionId);
  if (!opt || opt.slot !== 10) return island;

  if (island.unlockedLayer < 10) {
    return setBranchChoice(island, 10, optionId);
  }

  if (island.selectedOptions[10] === optionId) {
    return island;
  }

  const detailByMonument: Record<string, string> = {
    legacy_windmill_festival:
      'A timber windmill now turns above biome-blended farmlands and a clear meandering creek that gently steadies soil and moisture.',
    legacy_stone_observatory:
      'Stone and timber arches now crown the terrace, lifting the orbital sub-island cap to 4 and awakening soft night starlight particles.',
    legacy_temple:
      'An arched pastel cloister now radiates a persistent calm aura while a robed elder walks beside the lotus courtyard.',
    legacy_excavation:
      'A weathered carved monolith now rises from quiet earth mounds, gradually revealing half-buried relics tucked into the island soil.',
    legacy_bell_tower:
      'A slender stone-and-timber carillon spire now marks the turning hour with soft muted bells and unhurried tend pacing.',
    legacy_tide_gate:
      'A circular limestone moon pool now rises and ebbs with the real-world lunar tide, brightening with soft bioluminescence after dusk.',
  };

  const entry: ChronicleEntry = {
    id: `monument_${nowMs}_${optionId}`,
    timestampMs: nowMs,
    slot: MAX_LAYER,
    title: `Unique Landmark: ${opt.title}`,
    detail: detailByMonument[optionId] ?? `${opt.ecologyNote} ${opt.enablesNote}`,
    kind: 'emerge',
  };

  const nextChronicle: ChronicleEntry[] = [entry, ...island.chronicle].slice(0, 40);
  const existingExcav = island.excavationState ?? { lastRevealAtMs: 0, revealedIds: [] };
  const nextExcav =
    optionId === 'legacy_excavation'
      ? {
          lastRevealAtMs: existingExcav.lastRevealAtMs > 0 ? existingExcav.lastRevealAtMs : nowMs,
          revealedIds: existingExcav.revealedIds,
        }
      : island.excavationState;

  return ensureValidRelicPosition({
    ...island,
    selectedOptions: {
      ...island.selectedOptions,
      10: optionId,
    },
    starryNightFx: optionId === 'legacy_stone_observatory' ? island.starryNightFx : false,
    excavationState: nextExcav,
    chronicle: nextChronicle,
  });
}

function ensureValidRelicPosition(island: TerrariumIslandState): TerrariumIslandState {
  const cur = island.relicPosition ?? DEFAULT_RELIC_POSITION;
  const resolved = resolveRelicPosition(
    cur.x,
    cur.z,
    getRelicPlacementContextForIsland(island),
  );
  if (Math.abs(resolved.x - cur.x) < 1e-4 && Math.abs(resolved.z - cur.z) < 1e-4) {
    return island;
  }
  return {
    ...island,
    relicPosition: resolved,
  };
}

/**
 * Repositions the Starting Relic on the island map while enforcing perimeter and obstacle clearance.
 */
export function setStartingRelicPosition(
  island: TerrariumIslandState,
  x: number,
  z: number,
): TerrariumIslandState {
  const resolved = resolveRelicPosition(x, z, getRelicPlacementContextForIsland(island));
  const cur = island.relicPosition ?? DEFAULT_RELIC_POSITION;
  if (Math.abs(resolved.x - cur.x) < 1e-4 && Math.abs(resolved.z - cur.z) < 1e-4) {
    return island;
  }
  return {
    ...island,
    relicPosition: resolved,
  };
}

/**
 * Toggles the Observatory's Starry Night sky FX.
 */
export function toggleStarryNightFx(island: TerrariumIslandState): TerrariumIslandState {
  return {
    ...island,
    starryNightFx: !island.starryNightFx,
  };
}

const VALID_SUB_ISLAND_SET = new Set<SubIslandId>(
  SUB_ISLAND_CATALOG.map((s) => s.id),
);

export interface SubIslandUnlockStatus {
  isMaxLayer: boolean;
  unlocked: boolean;
  thrivingActive: boolean;
  thrivingMs: number;
  requiredMs: number;
  progressPct: number;
  remainingHours: number;
}

/**
 * Evaluates whether the island has thrived for 2 in-game days at Layer 10 to unlock sub-islands.
 */
export function getSubIslandUnlockStatus(
  island: TerrariumIslandState,
  nowMs: number = Date.now(),
): SubIslandUnlockStatus {
  const isMaxLayer = island.unlockedLayer >= MAX_LAYER;
  const thrivingMs = Math.max(0, island.maxLayerThrivingMs ?? 0);
  const unlocked = isMaxLayer && thrivingMs >= SUB_ISLAND_UNLOCK_MS;
  const health = getIslandHealthSummary(island, nowMs);
  const thrivingActive = isMaxLayer && health.phase === 'thriving';
  const progressPct = isMaxLayer
    ? Math.max(0, Math.min(100, (thrivingMs / SUB_ISLAND_UNLOCK_MS) * 100))
    : 0;
  const remainingHours = unlocked
    ? 0
    : Math.max(0, Math.ceil((SUB_ISLAND_UNLOCK_MS - thrivingMs) / 3_600_000));

  return {
    isMaxLayer,
    unlocked,
    thrivingActive,
    thrivingMs,
    requiredMs: SUB_ISLAND_UNLOCK_MS,
    progressPct,
    remainingHours,
  };
}

/**
 * Grows or removes a decorative miniature sub-island once Layer 10 thriving unlock (48h) is reached.
 */
export function toggleSubIsland(
  island: TerrariumIslandState,
  subIslandId: SubIslandId,
  nowMs: number = Date.now(),
): {
  island: TerrariumIslandState;
  status: 'added' | 'removed' | 'limit_reached' | 'locked';
} {
  if (!VALID_SUB_ISLAND_SET.has(subIslandId)) {
    return { island, status: 'locked' };
  }
  const unlock = getSubIslandUnlockStatus(island, nowMs);
  if (!unlock.unlocked) {
    return { island, status: 'locked' };
  }

  const current = island.grownSubIslands ?? [];
  if (current.includes(subIslandId)) {
    return {
      island: {
        ...island,
        grownSubIslands: current.filter((id) => id !== subIslandId),
      },
      status: 'removed',
    };
  }

  const maxSubIslands = getMaxSubIslands(island);
  if (current.length >= maxSubIslands) {
    return { island, status: 'limit_reached' };
  }

  const subDef = SUB_ISLAND_CATALOG.find((s) => s.id === subIslandId);
  const nextChronicle: ChronicleEntry[] = subDef
    ? [
        {
          id: `subgrow_${nowMs}_${subIslandId}`,
          timestampMs: nowMs,
          slot: MAX_LAYER,
          title: `Grew Sub-Island · ${subDef.name}`,
          detail: subDef.subtitle,
          kind: 'emerge' as const,
        },
        ...island.chronicle,
      ].slice(0, 40)
    : island.chronicle;

  return {
    island: {
      ...island,
      grownSubIslands: [...current, subIslandId],
      chronicle: nextChronicle,
    },
    status: 'added',
  };
}

/**
 * Player tending actions consume 1 Tending Charge to shape Moisture, Shelter, Soil Fertility,
 * or encourage emergence while respecting threshold-gated layers.
 */
export function tendIsland(
  island: TerrariumIslandState,
  action: TendAction,
  nowMs: number,
  archipelagoMilestones: readonly string[] = [],
  overrideHours: number | null = null,
): TerrariumIslandState {
  const settled = advanceIslandByTime(island, nowMs, archipelagoMilestones, overrideHours);
  if (settled.tendCharges < 1) {
    return settled;
  }

  const nextCond: ConditionSnapshot = { ...settled.conditions };
  let weatherBoostUntilMs = settled.weatherBoostUntilMs;
  let recoveryUntilMs = settled.recoveryUntilMs;
  let activePressureLabel = settled.activePressureLabel;
  let tendSummary = '';
  let tendTitle = '';
  let bonusGrowth = 2.4;

  if (action === 'moisture') {
    nextCond.moisture = clampStat(nextCond.moisture + 18);
    nextCond.shelter = clampStat(nextCond.shelter - 2);
    weatherBoostUntilMs = nowMs + 35_000;
    tendTitle = 'Misted Island';
    tendSummary = 'Gentle rain shower replenished ground moisture and cooled dry air.';
  } else if (action === 'shelter') {
    nextCond.shelter = clampStat(nextCond.shelter + 18);
    nextCond.fertility = clampStat(nextCond.fertility + 4);
    weatherBoostUntilMs = null;
    if (recoveryUntilMs !== null) {
      recoveryUntilMs = null;
      activePressureLabel = null;
    }
    tendTitle = 'Settled Shelter';
    tendSummary = 'Woven windbreaks and canopy calm steadied micro-climate shelter.';
  } else if (action === 'soil') {
    nextCond.fertility = clampStat(nextCond.fertility + 20);
    nextCond.moisture = clampStat(nextCond.moisture + 3);
    bonusGrowth = 2.7;
    tendTitle = 'Enriched Soil';
    tendSummary = 'Leaf litter and mineral humus nourished the living soil.';
  } else {
    const developing = getDevelopingBranchChoices(settled);
    const targetOpt =
      (developing.selectedId ? getOptionById(developing.selectedId) : null) ??
      developing.options[0] ??
      null;
    if (targetOpt?.conditionPreference) {
      const p = targetOpt.conditionPreference;
      if (p.idealMoisture !== undefined) {
        nextCond.moisture = clampStat(
          nextCond.moisture + (p.idealMoisture - nextCond.moisture) * 0.28,
        );
      }
      if (p.idealShelter !== undefined) {
        nextCond.shelter = clampStat(
          nextCond.shelter + (p.idealShelter - nextCond.shelter) * 0.28,
        );
      }
      if (p.idealFertility !== undefined) {
        nextCond.fertility = clampStat(
          nextCond.fertility + (p.idealFertility - nextCond.fertility) * 0.28,
        );
      }
    } else {
      nextCond.fertility = clampStat(nextCond.fertility + 7);
      nextCond.shelter = clampStat(nextCond.shelter + 5);
    }
    recoveryUntilMs = null;
    activePressureLabel = null;
    bonusGrowth = 4.2;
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
  const nextWeather = deriveWeatherState(
    nextCond,
    settled.biomeId,
    weatherBoostUntilMs,
    recoveryUntilMs,
    nowMs,
    settled.seed,
    settled.weatherClockOffsetMs ?? 0,
  );

  const tendLog: ChronicleEntry = {
    id: `tend_${nowMs}_${settled.totalTends + 1}`,
    timestampMs: nowMs,
    slot: settled.unlockedLayer,
    title: tendTitle,
    detail: tendSummary,
    kind: 'tend',
  };

  const wasFull = settled.tendCharges >= MAX_TEND_CHARGES;
  const nextCharges = Math.max(0, settled.tendCharges - 1);
  const nextLastChargeAt = wasFull ? nowMs : settled.lastTendChargeAt;

  let next: TerrariumIslandState = {
    ...settled,
    growthPoints: Math.round(nextGrowth * 100) / 100,
    tendCharges: nextCharges,
    lastTendChargeAt: nextLastChargeAt,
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

  next = unlockGatedLayers(next, nowMs);
  next = evaluateIslandMilestones(next, archipelagoMilestones, nowMs, overrideHours).island;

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
  const ambient = getAmbientTargets(
    island.biomeId ?? island.preferredBiome,
    island.villageBuilds,
    island.unlockedLayer,
    nowMs,
    null,
    island.selectedOptions,
  );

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
    const inHarmony = isHarmonicEquilibrium(island, nowMs);
    return {
      label: 'Thriving',
      detail: inHarmony
        ? 'Harmonic balance · +15% growth'
        : island.stackId === 'stillwater'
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
 * Jumps simulation time forward by `hours` to inspect growth, charges, thresholds, and discoveries.
 */
export function debugAdvanceHours(
  island: TerrariumIslandState,
  hours: number,
  nowMs: number,
  archipelagoMilestones: readonly string[] = [],
  overrideHours: number | null = null,
): TerrariumIslandState {
  const virtualLast = island.lastSimulatedAt - hours * 3_600_000;
  const virtualChargeAt = (island.lastTendChargeAt ?? nowMs) - hours * 3_600_000;
  const nextWeatherOffset = (island.weatherClockOffsetMs ?? 0) + Math.round(hours * 105_000);
  return advanceIslandByTime(
    {
      ...island,
      lastSimulatedAt: virtualLast,
      lastTendChargeAt: virtualChargeAt,
      weatherClockOffsetMs: nextWeatherOffset,
    },
    nowMs,
    archipelagoMilestones,
    overrideHours,
  );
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
    return unlockGatedLayers(grown, nowMs, true);
  }

  const trimmedSelected: Partial<Record<LayerSlot, string>> = {};
  for (let s = 1; s <= targetLayer; s++) {
    const slot = s as LayerSlot;
    if (island.selectedOptions[slot]) {
      trimmedSelected[slot] = island.selectedOptions[slot];
    }
  }
  return ensureValidRelicPosition({
    ...island,
    unlockedLayer: targetLayer,
    biomeId: targetLayer < 3 ? null : island.biomeId,
    growthPoints: threshold,
    selectedOptions: trimmedSelected,
    villageBuilds: targetLayer < 9 ? [] : island.villageBuilds,
    maxLayerThrivingMs: targetLayer < 10 ? 0 : island.maxLayerThrivingMs,
    grownSubIslands: targetLayer < 10 ? [] : island.grownSubIslands,
    lastSimulatedAt: nowMs,
  });
}

function mergeArchipelagoMilestones(
  existing: readonly string[],
  islands: readonly TerrariumIslandState[],
): string[] {
  const set = new Set<string>(existing);
  for (let i = 0; i < islands.length; i++) {
    const ms = islands[i].discoveredMilestones;
    for (let j = 0; j < ms.length; j++) {
      set.add(ms[j]);
    }
  }
  return Array.from(set);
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
    archipelagoMilestones: [],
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
  overrideHours: number | null = null,
): TerrariumAppState {
  let nextIslands: TerrariumIslandState[] | null = null;
  for (let i = 0; i < state.islands.length; i++) {
    const isle = state.islands[i];
    const updated = advanceIslandByTime(
      isle,
      nowMs,
      state.archipelagoMilestones,
      isle.islandId === state.activeIslandId ? overrideHours : null,
    );
    if (updated !== isle) {
      if (!nextIslands) {
        nextIslands = state.islands.slice();
      }
      nextIslands[i] = updated;
    }
  }
  if (!nextIslands) return state;
  const nextMilestones = mergeArchipelagoMilestones(state.archipelagoMilestones, nextIslands);
  return {
    ...state,
    archipelagoMilestones: nextMilestones,
    islands: nextIslands,
  };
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
    archipelagoMilestones: state.archipelagoMilestones,
  });

  const nextIslands = [newIsland, ...state.islands].slice(0, 6);
  return {
    ...state,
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
    const fresh = createIsland({
      nowMs,
      indexHint: 0,
      archipelagoMilestones: state.archipelagoMilestones,
    });
    return {
      activeIslandId: fresh.islandId,
      archipelagoMilestones: state.archipelagoMilestones,
      islands: [fresh],
    };
  }

  const nextActiveId =
    state.activeIslandId === islandId ? remaining[0].islandId : state.activeIslandId;

  return advanceAppState(
    {
      activeIslandId: nextActiveId,
      archipelagoMilestones: state.archipelagoMilestones,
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
    const nextMilestones = mergeArchipelagoMilestones(state.archipelagoMilestones, nextIslands);
    return { ...state, archipelagoMilestones: nextMilestones, islands: nextIslands };
  }
  return state;
}

export function formatBiomeName(biomeId: BiomeId | null): string {
  if (!biomeId) return 'Forming';
  return BIOME_DEFS[biomeId].name;
}
