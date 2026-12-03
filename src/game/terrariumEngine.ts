import {
  ARCHIPELAGO_PERKS,
  BIOME_DEFS,
  EXCAVATION_INITIAL_DELAY_MS,
  EXCAVATION_REVEAL_INTERVAL_MS,
  EXCAVATION_TREASURE_CATALOG,
  getActiveSpeciesForIsland,
  getBiomeDroughtThreshold,
  getCompatibleOptionsForSlot,
  getCurrentNurtureTierTarget,
  getDefaultVillageBuilds,
  getMaxSubIslands,
  getMoonTideInfo,
  getOptionById,
  getPrimaryPivotDef,
  getRequiredTierSpecies,
  getSubLayerSummaryLabel,
  getVillageBuildLimit,
  inferBiomeFromConditions,
  isSpeciesActiveOnIsland,
  LAYER_CATALOG,
  LAYER_SLOTS,
  LAYER_THRESHOLDS,
  MAX_LAYER,
  MILESTONE_CATALOG,
  MIN_LAYER,
  MOSS_LIBRARY_BONUS_SLOTS,
  NURTURE_MILESTONE_PCTS,
  pickRandomStartingRelic,
  PRIMAL_SETTLEMENT_GROWTH_PCT,
  resolveOptionForSlot,
  SPECIES_CATALOG,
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
  NurtureGateStatus,
  NurtureStage,
  OptimalBand,
  PrimaryPivotId,
  PrimaryPivotOptimalBands,
  SpeciesDef,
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
export const MAX_SAVED_ISLANDS = 6;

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

function pickDistinctIslandName(
  indexHint: number | undefined,
  seed: number,
  existingNames: readonly string[] = [],
): string {
  const taken = new Set(existingNames.map((n) => n.trim().toLowerCase()));
  const start = Math.abs(indexHint ?? seed) % ISLAND_NAMES.length;
  for (let offset = 0; offset < ISLAND_NAMES.length; offset++) {
    const candidate = ISLAND_NAMES[(start + offset) % ISLAND_NAMES.length];
    if (!taken.has(candidate.toLowerCase())) {
      return candidate;
    }
  }
  const base = ISLAND_NAMES[start];
  let suffix = 2;
  while (taken.has(`${base} ${suffix}`.toLowerCase())) {
    suffix++;
  }
  return `${base} ${suffix}`;
}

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

export interface TendRechargeDetails {
  charges: number;
  maxCharges: number;
  intervalMs: number;
  intervalSeconds: number;
  nextWaitSeconds: number;
  fullInSeconds: number;
  nextChargeProgress: number;
  bellTowerSlowdown: boolean;
  swiftAwakeningBoost: boolean;
  paceNote: string | null;
}

export function getTendRechargeDetails(
  island: TerrariumIslandState,
  nowMs: number,
  archipelagoMilestones: readonly string[] = [],
): TendRechargeDetails {
  const charges = Math.max(0, Math.min(MAX_TEND_CHARGES, Math.floor(island.tendCharges)));
  const swiftAwakeningBoost = hasPerk(archipelagoMilestones, 'perk_swift_awakening');
  const bellTowerSlowdown =
    (island.unlockedLayer >= 9 && island.villageBuilds.includes('bell_tower')) ||
    (island.unlockedLayer >= 10 && island.selectedOptions?.[10] === 'legacy_bell_tower');
  const intervalMs = getTendRechargeIntervalMs(
    archipelagoMilestones,
    island.villageBuilds,
    island.unlockedLayer,
    island.selectedOptions,
  );
  const intervalSeconds = Math.round(intervalMs / 1000);

  const paceNotes: string[] = [];
  if (bellTowerSlowdown) paceNotes.push('Bell Tower +25% calm pace');
  if (swiftAwakeningBoost) paceNotes.push('Swift Awakening -25%');
  const paceNote = paceNotes.length > 0 ? paceNotes.join(' · ') : null;

  if (charges >= MAX_TEND_CHARGES) {
    return {
      charges: MAX_TEND_CHARGES,
      maxCharges: MAX_TEND_CHARGES,
      intervalMs,
      intervalSeconds,
      nextWaitSeconds: 0,
      fullInSeconds: 0,
      nextChargeProgress: 1,
      bellTowerSlowdown,
      swiftAwakeningBoost,
      paceNote,
    };
  }

  const elapsed = Math.max(0, nowMs - (island.lastTendChargeAt ?? nowMs));
  const intoCurrent = elapsed % intervalMs;
  const remainingMs = Math.max(0, intervalMs - intoCurrent);
  const nextWaitSeconds = Math.ceil(remainingMs / 1000);
  const missingAfterNext = Math.max(0, MAX_TEND_CHARGES - charges - 1);
  const fullInSeconds = Math.ceil((remainingMs + missingAfterNext * intervalMs) / 1000);

  return {
    charges,
    maxCharges: MAX_TEND_CHARGES,
    intervalMs,
    intervalSeconds,
    nextWaitSeconds,
    fullInSeconds,
    nextChargeProgress: Math.max(0, Math.min(1, intoCurrent / intervalMs)),
    bellTowerSlowdown,
    swiftAwakeningBoost,
    paceNote,
  };
}

export function getNextChargeWaitSeconds(
  island: TerrariumIslandState,
  nowMs: number,
  archipelagoMilestones: readonly string[] = [],
): number {
  return getTendRechargeDetails(island, nowMs, archipelagoMilestones).nextWaitSeconds;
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

export function getPivotOptimalBands(
  island: Pick<TerrariumIslandState, 'primaryPivotId' | 'biomeId' | 'preferredBiome'>,
): PrimaryPivotOptimalBands {
  const pivotId = island.primaryPivotId ?? island.biomeId ?? island.preferredBiome ?? 'temperate_grove';
  return getPrimaryPivotDef(pivotId).optimalBands;
}

export function isValueInOptimalBand(value: number, band: OptimalBand): boolean {
  const rounded = Math.round(value);
  return rounded >= band.min && rounded <= band.max;
}

export function getMaxGrowthForStage(stage: NurtureStage): number {
  if (stage === 0) return 33;
  if (stage === 1) return 66;
  return 100;
}

export function isPrimalSettlementActive(island: TerrariumIslandState): boolean {
  return (
    island.nurtureStage >= 1 &&
    island.nurtureStage < 2 &&
    island.unlockedLayer >= 7 &&
    island.unlockedLayer < 9 &&
    island.growthPoints >= PRIMAL_SETTLEMENT_GROWTH_PCT
  );
}

export function getIslandGrowthPct(island: TerrariumIslandState): number {
  return Math.max(0, Math.min(100, Math.round(island.growthPoints)));
}

export function getNurtureGateStatus(island: TerrariumIslandState): NurtureGateStatus {
  const stage = island.nurtureStage ?? 0;
  const pivotId = island.primaryPivotId ?? island.biomeId ?? island.preferredBiome ?? 'temperate_grove';
  const currentPct = getIslandGrowthPct(island);

  if (stage >= 3 || island.unlockedLayer >= MAX_LAYER) {
    const activeAll = getActiveSpeciesForIsland(pivotId, island.unlockedLayer, island.growthPoints);
    const loggedCount = activeAll.filter((s) => island.discoveredSpecies?.includes(s.id)).length;
    return {
      stage: 3,
      targetPct: null,
      currentPct: 100,
      thresholdMet: true,
      checklistComplete: true,
      discoveredCount: loggedCount,
      requiredCount: activeAll.length,
      remainingCount: 0,
      readyToNurture: false,
      ctaLabel: 'Unique Structure Awakened',
      hintText: 'All tiers complete · Swap unique structures anytime',
    };
  }

  const activeStage = (stage >= 3 ? 2 : stage) as 0 | 1 | 2;
  const targetPct = NURTURE_MILESTONE_PCTS[activeStage];
  const tierNum = (activeStage + 1) as 1 | 2 | 3;
  const requiredSpecies = getRequiredTierSpecies(pivotId, tierNum);
  const discoveredSet = new Set(island.discoveredSpecies ?? []);
  const discoveredCount = requiredSpecies.filter((s) => discoveredSet.has(s.id)).length;
  const requiredCount = requiredSpecies.length;
  const remainingCount = Math.max(0, requiredCount - discoveredCount);
  const thresholdMet = island.growthPoints + 1e-6 >= targetPct;
  const checklistComplete = remainingCount === 0;
  const readyToNurture = thresholdMet && checklistComplete;

  const ctaLabel =
    stage === 0
      ? 'Nurture · Tier 2'
      : stage === 1
        ? 'Nurture · Tier 3'
        : 'Final Nurture';

  let hintText = '';
  if (readyToNurture) {
    hintText =
      stage === 0
        ? '33% & Tier 1 Notebook complete — awaken Tier 2 animals & primal villagers'
        : stage === 1
          ? '66% & Tier 2 Notebook complete — awaken Tier 3 structures & buildings'
          : '100% & Tier 3 Notebook complete — awaken Unique Village Structure';
  } else if (checklistComplete && !thresholdMet) {
    hintText = `Checklist ready (${discoveredCount}/${requiredCount}) · Grow to ${targetPct}% for ${ctaLabel}`;
  } else if (thresholdMet && !checklistComplete) {
    hintText = `Held at ${targetPct}% · Log ${remainingCount} more ${remainingCount === 1 ? 'species' : 'species'} in Notebook`;
  } else {
    hintText = `${getSubLayerSummaryLabel(stage, island.unlockedLayer, island.growthPoints)} · Next gate ${targetPct}%`;
  }

  return {
    stage,
    targetPct,
    currentPct,
    thresholdMet,
    checklistComplete,
    discoveredCount,
    requiredCount,
    remainingCount,
    readyToNurture,
    ctaLabel,
    hintText,
  };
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
  let shelter = base.shelter;
  let fertility = base.fertility;

  const foundationId = selectedOptions?.[1];
  if (foundationId === 'foundation_limestone') {
    moisture = clampStat(moisture + 3);
  } else if (foundationId === 'foundation_sandstone') {
    moisture = clampStat(moisture - 4);
    shelter = clampStat(shelter + 2);
  } else if (foundationId === 'foundation_basalt') {
    fertility = clampStat(fertility + 3);
  }

  const soilId = selectedOptions?.[2];
  if (soilId === 'soil_peat') {
    moisture = clampStat(moisture + 5);
  } else if (soilId === 'soil_mineral_ash') {
    moisture = clampStat(moisture - 4);
    fertility = clampStat(fertility + 4);
  } else if (soilId === 'soil_loam') {
    shelter = clampStat(shelter + 2);
    fertility = clampStat(fertility + 2);
  }

  const plantId = selectedOptions?.[4];
  if (plantId === 'plant_water_reeds') {
    moisture = clampStat(moisture + 2);
  } else if (plantId === 'plant_glow_ferns') {
    shelter = clampStat(shelter + 2);
  } else if (plantId === 'plant_cinder_scrub') {
    fertility = clampStat(fertility + 2);
  } else if (plantId === 'plant_steppe_grass') {
    shelter = clampStat(shelter + 1);
  } else if (plantId === 'plant_spore_caps') {
    moisture = clampStat(moisture + 2);
    fertility = clampStat(fertility + 1);
  } else if (plantId === 'plant_wildflowers') {
    fertility = clampStat(fertility + 1);
    shelter = clampStat(shelter + 1);
  }

  const treeId = selectedOptions?.[7];
  if (treeId === 'tree_lantern_boughs') {
    shelter = clampStat(shelter + 3);
  } else if (treeId === 'tree_willow_herons') {
    moisture = clampStat(moisture + 2);
    shelter = clampStat(shelter + 1);
  } else if (treeId === 'tree_charred_pines') {
    shelter = clampStat(shelter + 2);
    fertility = clampStat(fertility + 1);
  } else if (treeId === 'tree_grove_songbirds') {
    shelter = clampStat(shelter + 2);
    moisture = clampStat(moisture + 1);
  } else if (treeId === 'tree_palm_gulls') {
    moisture = clampStat(moisture + 1);
    shelter = clampStat(shelter + 1);
  }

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
    shelter,
    fertility,
  };
}

export function computeConditionPreferenceAlignment(
  conditions: ConditionSnapshot,
  selectedOptions?: Partial<Record<LayerSlot, string>>,
): { fit01: number; pct: number; count: number } {
  if (!selectedOptions) return { fit01: 0.75, pct: 75, count: 0 };
  let totalFit = 0;
  let count = 0;

  for (let s = 1; s <= MAX_LAYER; s++) {
    const opt = getOptionById(selectedOptions[s as LayerSlot]);
    const pref = opt?.conditionPreference;
    if (!pref) continue;
    let checks = 0;
    let slotSum = 0;
    if (pref.idealMoisture !== undefined) {
      slotSum += 1 - Math.min(1, Math.abs(conditions.moisture - pref.idealMoisture) / 48);
      checks++;
    }
    if (pref.idealShelter !== undefined) {
      slotSum += 1 - Math.min(1, Math.abs(conditions.shelter - pref.idealShelter) / 48);
      checks++;
    }
    if (pref.idealFertility !== undefined) {
      slotSum += 1 - Math.min(1, Math.abs(conditions.fertility - pref.idealFertility) / 48);
      checks++;
    }
    if (pref.minMoisture !== undefined && conditions.moisture < pref.minMoisture) {
      slotSum -= Math.min(0.4, (pref.minMoisture - conditions.moisture) / 40);
    }
    if (pref.maxMoisture !== undefined && conditions.moisture > pref.maxMoisture) {
      slotSum -= Math.min(0.4, (conditions.moisture - pref.maxMoisture) / 40);
    }
    if (pref.minShelter !== undefined && conditions.shelter < pref.minShelter) {
      slotSum -= Math.min(0.4, (pref.minShelter - conditions.shelter) / 40);
    }
    if (pref.maxShelter !== undefined && conditions.shelter > pref.maxShelter) {
      slotSum -= Math.min(0.4, (conditions.shelter - pref.maxShelter) / 40);
    }
    if (pref.minFertility !== undefined && conditions.fertility < pref.minFertility) {
      slotSum -= Math.min(0.4, (pref.minFertility - conditions.fertility) / 40);
    }
    if (pref.maxFertility !== undefined && conditions.fertility > pref.maxFertility) {
      slotSum -= Math.min(0.4, (conditions.fertility - pref.maxFertility) / 40);
    }

    if (checks > 0) {
      totalFit += Math.max(0.15, Math.min(1, slotSum / checks));
      count++;
    }
  }

  if (count === 0) return { fit01: 0.75, pct: 75, count: 0 };
  const fit01 = Math.max(0.15, Math.min(1, totalFit / count));
  return { fit01, pct: Math.round(fit01 * 100), count };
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
  primaryPivotId?: PrimaryPivotId,
): number {
  const pivotDef = getPrimaryPivotDef(primaryPivotId ?? biomeId ?? 'temperate_grove');
  const bands = pivotDef.optimalBands;
  const targets = getAmbientTargets(
    biomeId ?? pivotDef.biomeId,
    villageBuilds,
    unlockedLayer,
    Date.now(),
    null,
    selectedOptions,
  );
  const mFit = 1 - Math.min(1, Math.abs(conditions.moisture - targets.moisture) / 58);
  const sFit = 1 - Math.min(1, Math.abs(conditions.shelter - targets.shelter) / 58);
  const fFit = 0.44 + 0.56 * (conditions.fertility / 100);
  const inBandCount =
    (isValueInOptimalBand(conditions.moisture, bands.moisture) ? 1 : 0) +
    (isValueInOptimalBand(conditions.shelter, bands.shelter) ? 1 : 0) +
    (isValueInOptimalBand(conditions.fertility, bands.fertility) ? 1 : 0);
  const bandMult = 1 + inBandCount * 0.1;

  const alignment = computeConditionPreferenceAlignment(conditions, selectedOptions);
  const alignmentWeight = alignment.count > 0 ? 0.12 : 0;
  const synergy =
    (mFit * 0.35 + sFit * 0.33 + fFit * 0.32) * (1 - alignmentWeight) +
    alignment.fit01 * alignmentWeight;
  const baseRate = Math.max(0.45, 0.58 + synergy * 1.45);
  const stackMult = STACK_DEFS[stackId].growthMultiplier;
  const recoveryMult = recoveryActive ? (stackId === 'wildfire' ? 1.14 : 0.9) : 1.0;

  let perkMult = 1.0;
  if (unlockedLayer < 3 && hasPerk(archipelagoMilestones, 'perk_swift_awakening')) {
    perkMult *= 1.18;
  }
  if (hasPerk(archipelagoMilestones, 'perk_micro_sanctuary')) {
    perkMult *= 1.12;
  }

  const harmonyMult =
    !recoveryActive && inBandCount === 3
      ? 1.18
      : !recoveryActive && mFit >= 0.72 && sFit >= 0.72 && conditions.fertility >= 68
        ? 1.12
        : 1.0;
  const alignmentMult =
    !recoveryActive && alignment.count >= 2 && alignment.fit01 >= 0.74 ? 1.08 : 1.0;
  const villageMult =
    unlockedLayer >= 9 && villageBuilds.length > 0
      ? 1 + Math.min(4, villageBuilds.length) * 0.03
      : 1.0;

  return (
    Math.round(
      baseRate *
        bandMult *
        stackMult *
        recoveryMult *
        perkMult *
        harmonyMult *
        alignmentMult *
        villageMult *
        1000,
    ) / 1000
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
  selectedOptions?: Partial<Record<LayerSlot, string>>,
): {
  label: string;
  detail: string;
  deltaMoisture: number;
  deltaShelter: number;
  deltaFertility: number;
} {
  const effective = biomeId ?? 'temperate_grove';
  const plantId = selectedOptions?.[4];
  const treeId = selectedOptions?.[7];

  if (effective === 'volcanic_ashland') {
    const hardyAsh =
      plantId === 'plant_cinder_scrub' || treeId === 'tree_charred_pines';
    return {
      label: stackId === 'wildfire' ? 'Ember Gust' : 'Warm Ash Drift',
      detail: hardyAsh
        ? 'Warm ash winds swept the ridge, enriching mineral soil while resilient scrub and pines held cover.'
        : 'Warm ash winds swept the ridge, enriching mineral soil while thinning cover.',
      deltaMoisture: hardyAsh ? -4 : -6,
      deltaShelter: hardyAsh ? -6 : -9,
      deltaFertility: 7,
    };
  }
  if (effective === 'coastal_marsh') {
    const hardyMarsh =
      plantId === 'plant_water_reeds' ||
      treeId === 'tree_willow_herons' ||
      treeId === 'tree_palm_gulls';
    return {
      label: 'Tidal Surge',
      detail: hardyMarsh
        ? 'Salt spray rolled over the flats; rooted reeds and coastal trunks steadied the banks.'
        : 'Salt spray and high water flooded the flats, testing reed root shelter.',
      deltaMoisture: 10,
      deltaShelter: hardyMarsh ? -4 : -7,
      deltaFertility: 2,
    };
  }
  if (effective === 'dry_steppe') {
    const hardySteppe =
      plantId === 'plant_steppe_grass' || treeId === 'tree_palm_gulls';
    return {
      label: 'Dry Gale',
      detail: hardySteppe
        ? 'Sun-baked winds swept the mesas; deep feathergrass roots preserved moisture below.'
        : 'Sun-baked winds parched the steppe mesas and stirred pioneer growth.',
      deltaMoisture: hardySteppe ? -7 : -11,
      deltaShelter: hardySteppe ? -3 : -5,
      deltaFertility: 2,
    };
  }
  if (effective === 'fungal_hollow') {
    const hardyHollow =
      plantId === 'plant_glow_ferns' ||
      plantId === 'plant_spore_caps' ||
      treeId === 'tree_lantern_boughs';
    return {
      label: 'Spore Haze',
      detail: hardyHollow
        ? 'Dense twilight spores and cool damp fog settled cleanly beneath the lantern canopy.'
        : 'Dense twilight spores and cool damp fog settled through the hollow.',
      deltaMoisture: 8,
      deltaShelter: hardyHollow ? 5 : 4,
      deltaFertility: 6,
    };
  }
  const hardyGrove =
    plantId === 'plant_wildflowers' || treeId === 'tree_grove_songbirds';
  return {
    label: stackId === 'wildfire' ? 'Brisk Squall' : 'Morning Mist',
    detail:
      stackId === 'wildfire'
        ? 'A brisk squall cleared weak stems and opened fresh sunlit ground.'
        : hardyGrove
          ? 'Soft mist draped the grove, refreshing wildflower clover and canopy moss.'
          : 'Soft mist draped the grove, refreshing moss and tender shoots.',
    deltaMoisture: 6,
    deltaShelter: stackId === 'wildfire' ? (hardyGrove ? -4 : -6) : 3,
    deltaFertility: 3,
  };
}

export function getLayerGateStatus(
  island: TerrariumIslandState,
  _nowMs: number = Date.now(),
): LayerGateStatus {
  const nurtureGate = getNurtureGateStatus(island);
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

  // Tier Nurture Gates at 33% (before Layer 7 / Tier 2), 66% (before Layer 9 / Tier 3), and 100% (before Layer 10 / Unique Structure)
  const isTierNurtureBoundary =
    (nextSlot === 7 && island.nurtureStage < 1) ||
    (nextSlot === 9 && island.nurtureStage < 2) ||
    (nextSlot === 10 && island.nurtureStage < 3);

  const requirements: GateRequirementItem[] = [];
  if (isTierNurtureBoundary) {
    requirements.push(
      {
        id: 'nurture_pct',
        label: `Reach ${nurtureGate.targetPct ?? thresholdPoints}% growth`,
        met: nurtureGate.thresholdMet,
        stat: 'health',
        currentValue: `${nurtureGate.currentPct}%`,
      },
      {
        id: 'nurture_species',
        label: `Log ${nurtureGate.requiredCount} active species in Notebook`,
        met: nurtureGate.checklistComplete,
        stat: 'discovery',
        currentValue: `${nurtureGate.discoveredCount}/${nurtureGate.requiredCount}`,
        tendHint: 'nurture',
      },
    );
    const gateMet = false; // Explicitly unlocked by triggering Nurture button
    const blockedByThreshold = growthReady && !nurtureGate.checklistComplete;
    return {
      nextSlot,
      thresholdPoints,
      growthReady,
      gateMet,
      blockedByThreshold,
      requirements,
      summaryText: nurtureGate.hintText,
    };
  }

  // Within-tier sub-layers emerge smoothly as percentage advances
  return {
    nextSlot,
    thresholdPoints,
    growthReady,
    gateMet: true,
    blockedByThreshold: false,
    requirements,
    summaryText: growthReady
      ? 'Threshold met — emerging'
      : `Growing toward ${thresholdPoints}% (${LAYER_SLOTS[nextSlot - 1].name})`,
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
  const maxAllowedGrowth = getMaxGrowthForStage(island.nurtureStage ?? 0);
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
  primaryPivotId?: PrimaryPivotId;
  pivotChosen?: boolean;
  stackId?: StackId;
  preferredBiome?: BiomeId | null;
  foundationId?: string;
  startingRelic?: StartingRelicId;
  name?: string;
  seed?: number;
  nowMs?: number;
  indexHint?: number;
  existingNames?: readonly string[];
  archipelagoMilestones?: readonly string[];
}): TerrariumIslandState {
  const nowMs = options?.nowMs ?? Date.now();
  const seed =
    options?.seed ?? Math.floor((nowMs % 100000) + Math.random() * 90000);
  const resolvedPivotId: PrimaryPivotId =
    options?.primaryPivotId ?? options?.preferredBiome ?? 'temperate_grove';
  const pivotDef = getPrimaryPivotDef(resolvedPivotId);
  const stackId: StackId = options?.stackId ?? pivotDef.defaultStackId;
  const preferredBiome: BiomeId | null = options?.preferredBiome ?? pivotDef.biomeId;
  const pivotChosen = options?.pivotChosen ?? false;
  const startingRelic: StartingRelicId = options?.startingRelic ?? pickRandomStartingRelic();
  const islandName =
    options?.name?.trim() ||
    pickDistinctIslandName(options?.indexHint, seed, options?.existingNames);
  const perks = options?.archipelagoMilestones ?? [];

  const validFoundation =
    options?.foundationId &&
    LAYER_CATALOG.find((o) => o.slot === 1 && o.id === options.foundationId);
  const foundation =
    validFoundation ||
    LAYER_CATALOG.find((o) => o.slot === 1 && o.id === pivotDef.defaultFoundationId) ||
    LAYER_CATALOG.find((o) => o.id === 'foundation_basalt')!;

  const bands = pivotDef.optimalBands;
  let conditions: ConditionSnapshot = {
    moisture: Math.round((bands.moisture.min + bands.moisture.max) * 0.5),
    shelter: Math.round((bands.shelter.min + bands.shelter.max) * 0.5),
    fertility: Math.round((bands.fertility.min + bands.fertility.max) * 0.5),
  };

  if (hasPerk(perks, 'perk_seeded_resilience')) {
    conditions = {
      ...conditions,
      fertility: clampStat(conditions.fertility + 4),
    };
  }

  const startCharges = MAX_TEND_CHARGES;
  const biomeOpt = LAYER_CATALOG.find((o) => o.slot === 3 && o.biomeForkId === pivotDef.biomeId);

  return {
    islandId: `isle_${nowMs.toString(36)}_${(seed % 9973).toString(36)}`,
    islandName,
    seed,
    primaryPivotId: resolvedPivotId,
    pivotChosen,
    nurtureStage: 0,
    discoveredSpecies: [],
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
    queuedBranchChoices: {
      2: pivotDef.defaultSoilId,
      ...(biomeOpt ? { 3: biomeOpt.id } : {}),
      10: pivotDef.signatureLandmarkId,
    },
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
        detail: `${islandName} rose on ${foundation.title} (${pivotDef.name}). Tend its meters inside the green bands and log living species as they appear.`,
        kind: 'emerge',
      },
    ],
  };
}

/**
 * Lets a player pick or confirm their Primary Pivot cleanly during onboarding (NPE).
 */
export function choosePrimaryPivot(
  island: TerrariumIslandState,
  pivotId: PrimaryPivotId,
  nowMs: number = Date.now(),
): TerrariumIslandState {
  const pivotDef = getPrimaryPivotDef(pivotId);
  const bands = pivotDef.optimalBands;
  const foundationId =
    island.unlockedLayer <= 1 ? pivotDef.defaultFoundationId : (island.selectedOptions[1] ?? pivotDef.defaultFoundationId);
  const biomeOpt = LAYER_CATALOG.find((o) => o.slot === 3 && o.biomeForkId === pivotDef.biomeId);

  const nextSelected: Partial<Record<LayerSlot, string>> = {
    ...island.selectedOptions,
    1: foundationId,
  };
  if (island.unlockedLayer >= 3 && biomeOpt) {
    nextSelected[3] = biomeOpt.id;
  }

  const conditions: ConditionSnapshot = {
    moisture: Math.round((bands.moisture.min + bands.moisture.max) * 0.5),
    shelter: Math.round((bands.shelter.min + bands.shelter.max) * 0.5),
    fertility: Math.round((bands.fertility.min + bands.fertility.max) * 0.5),
  };

  const entry: ChronicleEntry = {
    id: `pivot_${nowMs}_${pivotId}`,
    timestampMs: nowMs,
    slot: island.unlockedLayer,
    title: `Primary Pivot · ${pivotDef.name}`,
    detail: `${pivotDef.description} Green optimal bands set for Moisture, Shelter, and Soil.`,
    kind: 'biome',
  };

  return {
    ...island,
    primaryPivotId: pivotId,
    pivotChosen: true,
    stackId: pivotDef.defaultStackId,
    preferredBiome: pivotDef.biomeId,
    biomeId: island.unlockedLayer >= 3 ? pivotDef.biomeId : null,
    selectedOptions: nextSelected,
    queuedBranchChoices: {
      ...island.queuedBranchChoices,
      2: pivotDef.defaultSoilId,
      ...(biomeOpt ? { 3: biomeOpt.id } : {}),
      10: pivotDef.signatureLandmarkId,
    },
    conditions,
    weather: deriveWeatherState(conditions, island.biomeId, null, null, nowMs, island.seed, island.weatherClockOffsetMs ?? 0),
    chronicle: [entry, ...island.chronicle].slice(0, 40),
  };
}

/**
 * Advances unlocked layers smoothly within the current Tier while holding at Tier Nurture boundaries (33% / 66% / 100%).
 */
function unlockGatedLayers(
  island: TerrariumIslandState,
  eventTimeMs: number,
  bypassGates = false,
): TerrariumIslandState {
  let current = island;
  const maxGrowthForStage = bypassGates ? 100 : getMaxGrowthForStage(current.nurtureStage);
  if (!bypassGates && current.growthPoints > maxGrowthForStage) {
    current = { ...current, growthPoints: maxGrowthForStage };
  }

  const maxLayerForStage: LayerSlot = bypassGates
    ? MAX_LAYER
    : current.nurtureStage === 0
      ? 6
      : current.nurtureStage === 1
        ? 8
        : current.nurtureStage === 2
          ? 9
          : 10;

  while (current.unlockedLayer < maxLayerForStage) {
    const nextSlot = (current.unlockedLayer + 1) as LayerSlot;
    const threshold = LAYER_THRESHOLDS[nextSlot - 1];
    if (current.growthPoints + 1e-6 < threshold) break;

    const nextSelected: Partial<Record<LayerSlot, string>> = { ...current.selectedOptions };
    const nextQueued: Partial<Record<LayerSlot, string>> = { ...current.queuedBranchChoices };
    const chosen = resolveOptionForSlot(
      nextSlot,
      current.stackId,
      current.biomeId,
      current.preferredBiome ?? getPrimaryPivotDef(current.primaryPivotId).biomeId,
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
    const foundationOpt = getOptionById(nextSelected[1]);
    const soilOpt = getOptionById(nextSelected[2]);
    let continuityLead = '';
    if (nextSlot === 2 && foundationOpt) {
      continuityLead = `Rooted upon ${foundationOpt.title}: `;
    } else if (nextSlot === 3 && soilOpt) {
      continuityLead = `Shaped over ${soilOpt.title}: `;
    }
    const monumentDetail =
      nextSlot === MAX_LAYER ? MONUMENT_CHRONICLE_DETAIL[chosen.id] : undefined;
    const nextChronicle: ChronicleEntry[] = [
      {
        id: `ev_${eventTimeMs}_${nextSlot}`,
        timestampMs: eventTimeMs,
        slot: nextSlot,
        title:
          nextSlot === MAX_LAYER
            ? `Unique Structure: ${chosen.title}`
            : `${slotMeta.name}: ${chosen.title}`,
        detail: monumentDetail ?? `${continuityLead}${chosen.ecologyNote} ${chosen.enablesNote}`,
        kind: (nextSlot === 3 ? 'biome' : 'emerge') as ChronicleEntry['kind'],
      },
      ...current.chronicle,
    ].slice(0, 40);

    const nextVillageBuilds =
      nextSlot === 9 && current.villageBuilds.length === 0
        ? getDefaultVillageBuilds(chosen.id, current.seed).slice(0, VILLAGE_BUILD_LIMIT)
        : current.villageBuilds;

    const existingExcavReveal = current.excavationState?.lastRevealAtMs ?? 0;
    const nextExcavationState =
      nextSlot === MAX_LAYER && chosen.id === 'legacy_excavation' && existingExcavReveal === 0
        ? {
            lastRevealAtMs: eventTimeMs,
            revealedIds: current.excavationState?.revealedIds ?? [],
          }
        : current.excavationState;

    const nextNurtureStage: NurtureStage = bypassGates
      ? nextSlot >= 10
        ? 3
        : nextSlot >= 9
          ? 2
          : nextSlot >= 7
            ? 1
            : 0
      : current.nurtureStage;

    current = {
      ...current,
      biomeId: nextBiomeId,
      unlockedLayer: nextSlot,
      nurtureStage: nextNurtureStage,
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

export interface LogSpeciesOutcome {
  island: TerrariumIslandState;
  logged: boolean;
  alreadyLogged: boolean;
  species: SpeciesDef | null;
  completedTierChecklist: boolean;
  growthAdded: number;
}

/**
 * Logs an observed species into the island's Notebook at any time once its layer/sub-layer is active.
 */
export function logDiscoveredSpecies(
  island: TerrariumIslandState,
  speciesId: string,
  nowMs: number = Date.now(),
): LogSpeciesOutcome {
  const species = SPECIES_CATALOG.find((s) => s.id === speciesId) ?? null;
  if (!species) {
    return { island, logged: false, alreadyLogged: false, species: null, completedTierChecklist: false, growthAdded: 0 };
  }
  const pivotId = island.primaryPivotId ?? island.biomeId ?? island.preferredBiome ?? 'temperate_grove';
  if (!isSpeciesActiveOnIsland(species, pivotId, island.unlockedLayer, island.growthPoints)) {
    return { island, logged: false, alreadyLogged: false, species, completedTierChecklist: false, growthAdded: 0 };
  }
  const existing = island.discoveredSpecies ?? [];
  if (existing.includes(species.id)) {
    return { island, logged: false, alreadyLogged: true, species, completedTierChecklist: false, growthAdded: 0 };
  }

  const nextDiscovered = [...existing, species.id];
  const stageCap = getMaxGrowthForStage(island.nurtureStage);
  const nextGrowth = Math.min(stageCap, Math.round((island.growthPoints + 1.5) * 100) / 100);
  const growthAdded = Math.max(0, Math.round((nextGrowth - island.growthPoints) * 10) / 10);

  const entry: ChronicleEntry = {
    id: `spec_${nowMs}_${species.id}`,
    timestampMs: nowMs,
    slot: species.layerSlot,
    title: `Spotted · ${species.name}`,
    detail: `${species.note} Logged in Notebook (${species.subLayerLabel}).`,
    kind: 'milestone',
  };

  let nextIsland: TerrariumIslandState = {
    ...island,
    discoveredSpecies: nextDiscovered,
    growthPoints: nextGrowth,
    chronicle: [entry, ...island.chronicle].slice(0, 40),
  };

  nextIsland = unlockGatedLayers(nextIsland, nowMs);
  const targetTier = getCurrentNurtureTierTarget(nextIsland.nurtureStage);
  const gateAfter = getNurtureGateStatus(nextIsland);
  const completedTierChecklist =
    targetTier !== null &&
    species.tier === targetTier &&
    gateAfter.checklistComplete;

  return {
    island: nextIsland,
    logged: true,
    alreadyLogged: false,
    species,
    completedTierChecklist,
    growthAdded,
  };
}

export interface NurtureMilestoneOutcome {
  state: TerrariumAppState;
  triggered: boolean;
  stageAwarded: 1 | 2 | 3 | null;
  awardedUniqueStructureId: string | null;
  title: string;
  detail: string;
}

/**
 * Triggers the gated 33% / 66% / 100% Nurture milestone once both percentage AND active Notebook checklist are met.
 */
export function triggerNurtureMilestoneInApp(
  state: TerrariumAppState,
  nowMs: number = Date.now(),
): NurtureMilestoneOutcome {
  const island = getActiveIsland(state);
  const gate = getNurtureGateStatus(island);
  if (!gate.readyToNurture || gate.stage >= 3) {
    return {
      state,
      triggered: false,
      stageAwarded: null,
      awardedUniqueStructureId: null,
      title: 'Nurture Not Ready',
      detail: gate.hintText,
    };
  }

  const nextStage = (gate.stage + 1) as 1 | 2 | 3;
  const pivotDef = getPrimaryPivotDef(island.primaryPivotId);
  let nextQueued = { ...island.queuedBranchChoices };
  let awardedUniqueStructureId: string | null = null;

  // On Final Nurture (100%), award this Pivot's signature Unique Structure (or the next unowned landmark if already unlocked globally)
  if (nextStage === 3) {
    const ownedSet = new Set(state.unlockedUniqueStructures ?? []);
    const allMonuments = LAYER_CATALOG.filter((o) => o.slot === 10).map((o) => o.id);
    const preferredMonument = nextQueued[10] ?? pivotDef.signatureLandmarkId;
    awardedUniqueStructureId =
      !ownedSet.has(preferredMonument)
        ? preferredMonument
        : (allMonuments.find((id) => !ownedSet.has(id)) ?? preferredMonument);
    nextQueued[10] = awardedUniqueStructureId;
  }

  let promoted: TerrariumIslandState = {
    ...island,
    nurtureStage: nextStage,
    queuedBranchChoices: nextQueued,
    lastTendedAt: nowMs,
    lastSimulatedAt: nowMs,
  };
  promoted = unlockGatedLayers(promoted, nowMs);

  const nextIslands = state.islands.map((i) =>
    i.islandId === promoted.islandId ? promoted : i,
  );
  const nextUnlockedStructures = mergeUnlockedUniqueStructures(
    state.unlockedUniqueStructures ?? [],
    nextIslands,
  );
  if (awardedUniqueStructureId && !nextUnlockedStructures.includes(awardedUniqueStructureId)) {
    nextUnlockedStructures.push(awardedUniqueStructureId);
  }

  const nextApp: TerrariumAppState = {
    ...state,
    unlockedUniqueStructures: nextUnlockedStructures,
    islands: nextIslands,
  };

  if (nextStage === 1) {
    return {
      state: nextApp,
      triggered: true,
      stageAwarded: 1,
      awardedUniqueStructureId: null,
      title: 'Tier 2 Awakened',
      detail: 'Canopy trees, island birds, anchor fauna & primal villagers emerge as the island grows toward 66%.',
    };
  }
  if (nextStage === 2) {
    return {
      state: nextApp,
      triggered: true,
      stageAwarded: 2,
      awardedUniqueStructureId: null,
      title: 'Tier 3 Awakened',
      detail: 'Village structures, craft plots & garden companions awaken as the settlement grows toward 100%.',
    };
  }
  const landmarkTitle = getOptionById(awardedUniqueStructureId)?.title ?? 'Unique Village Structure';
  return {
    state: nextApp,
    triggered: true,
    stageAwarded: 3,
    awardedUniqueStructureId,
    title: `Awakened · ${landmarkTitle}`,
    detail: 'Saved to your Archipelago Pool — you can swap unique structures across matured islands anytime.',
  };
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

  // Trigger occasional biome/stack disturbance phases over elapsed spans
  if (dtMinutes >= 15 && recoveryUntilMs === null && chargeSynced.unlockedLayer >= 3) {
    const hourBucket = Math.floor(nowMs / 3_600_000);
    const roll = ((chargeSynced.seed * 37 + hourBucket * 101) % 100) / 100;
    const threshold = STACK_DEFS[chargeSynced.stackId].disturbanceRate;
    if (roll < threshold * 0.68) {
      const pressure = createBiomePressure(
        chargeSynced.biomeId,
        chargeSynced.stackId,
        chargeSynced.selectedOptions,
      );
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
    chargeSynced.primaryPivotId,
  );
  const stageCap = getMaxGrowthForStage(chargeSynced.nurtureStage ?? 0);
  const nextGrowth = Math.min(stageCap, chargeSynced.growthPoints + dtMinutes * avgRate);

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
  const maxShown = 6;
  return { slot: nextSlot, options: compatible.slice(0, maxShown), selectedId };
}

/**
 * Lets the player choose between compatible branch options for a developing or upcoming layer,
 * or refine Foundation (Layer 1) / Living Soil (Layer 2) before Layer 3 biome locks in.
 */
export function setBranchChoice(
  island: TerrariumIslandState,
  slot: LayerSlot,
  optionId: string,
): TerrariumIslandState {
  const opt = getOptionById(optionId);
  if (!opt || opt.slot !== slot) return island;

  const canReshapeEarlySlot =
    (slot === 1 && island.unlockedLayer === 1) ||
    (slot === 2 && island.unlockedLayer === 2);

  if (slot <= island.unlockedLayer && !canReshapeEarlySlot) {
    return island;
  }

  if (canReshapeEarlySlot) {
    if (island.selectedOptions[slot] === optionId) return island;
    const slotMeta = LAYER_SLOTS[slot - 1];
    const now = Date.now();
    const entry: ChronicleEntry = {
      id: `shape_${now}_${slot}_${optionId}`,
      timestampMs: now,
      slot,
      title: `${slotMeta.name} Shaped · ${opt.title}`,
      detail: `${opt.ecologyNote} ${opt.enablesNote}`,
      kind: 'emerge',
    };
    return {
      ...island,
      selectedOptions: {
        ...island.selectedOptions,
        [slot]: optionId,
      },
      chronicle: [entry, ...island.chronicle].slice(0, 40),
    };
  }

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

const MONUMENT_CHRONICLE_DETAIL: Record<string, string> = {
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

/**
 * Selects the island's single unique late-game landmark (1 per island at Layer 10).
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

  const entry: ChronicleEntry = {
    id: `monument_${nowMs}_${optionId}`,
    timestampMs: nowMs,
    slot: MAX_LAYER,
    title: `Unique Landmark: ${opt.title}`,
    detail: MONUMENT_CHRONICLE_DETAIL[optionId] ?? `${opt.ecologyNote} ${opt.enablesNote}`,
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

  const nextSelected: Partial<Record<LayerSlot, string>> = {
    ...island.selectedOptions,
    10: optionId,
  };
  const nextMaxSubs = getMaxSubIslands({
    unlockedLayer: island.unlockedLayer,
    selectedOptions: nextSelected,
  });
  const nextSubIslands =
    island.grownSubIslands.length > nextMaxSubs
      ? island.grownSubIslands.slice(0, nextMaxSubs)
      : island.grownSubIslands;

  return ensureValidRelicPosition({
    ...island,
    selectedOptions: nextSelected,
    grownSubIslands: nextSubIslands,
    starryNightFx: optionId === 'legacy_stone_observatory' ? island.starryNightFx : false,
    excavationState: nextExcav,
    chronicle: nextChronicle,
  });
}

/**
 * Swaps an island's Layer 10 Unique Village Structure strictly among structures unlocked
 * via Final Nurture across the archipelago (or queues preference prior to Layer 10).
 */
export function swapUniqueStructureInApp(
  state: TerrariumAppState,
  optionId: string,
  nowMs: number = Date.now(),
): TerrariumAppState {
  const opt = getOptionById(optionId);
  if (!opt || opt.slot !== 10) return state;

  const active = getActiveIsland(state);
  if (active.unlockedLayer < MAX_LAYER) {
    return updateActiveIsland(state, (isle) => setBranchChoice(isle, 10, optionId));
  }

  const unlockedSet = new Set(mergeUnlockedUniqueStructures(state.unlockedUniqueStructures ?? [], state.islands));
  if (!unlockedSet.has(optionId)) {
    return state;
  }

  return updateActiveIsland(state, (isle) => selectUniqueMonument(isle, optionId, nowMs));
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

export interface TendOutcomeReport {
  island: TerrariumIslandState;
  spentCharge: boolean;
  action: TendAction;
  recharge: TendRechargeDetails;
  deltaMoisture: number;
  deltaShelter: number;
  deltaFertility: number;
  growthAdded: number;
  unlockedLayerBefore: LayerSlot;
  unlockedLayerAfter: LayerSlot;
  unlockedNewLayer: boolean;
  gateAfter: LayerGateStatus;
  newlyDiscoveredCount: number;
  cueTitle: string;
  cueDetail: string;
}

function formatSignedDelta(delta: number): string {
  const rounded = Math.round(delta);
  if (rounded > 0) return `+${rounded}%`;
  if (rounded < 0) return `${rounded}%`;
  return 'steady';
}

function formatShortSeconds(sec: number): string {
  if (sec < 60) return `${sec}s`;
  const m = Math.floor(sec / 60);
  const rem = sec % 60;
  return rem > 0 ? `${m}m ${rem}s` : `${m}m`;
}

/**
 * Player tending actions consume 1 Tending Charge to shape Moisture, Shelter, Soil Fertility,
 * or encourage emergence while respecting threshold-gated layers and returning clear diagnostics.
 */
export function tendIslandWithReport(
  island: TerrariumIslandState,
  action: TendAction,
  nowMs: number,
  archipelagoMilestones: readonly string[] = [],
  overrideHours: number | null = null,
): TendOutcomeReport {
  const settled = advanceIslandByTime(island, nowMs, archipelagoMilestones, overrideHours);
  const rechargeBefore = getTendRechargeDetails(settled, nowMs, archipelagoMilestones);
  if (settled.tendCharges < 1) {
    const gateNow = getLayerGateStatus(settled, nowMs);
    return {
      island: settled,
      spentCharge: false,
      action,
      recharge: rechargeBefore,
      deltaMoisture: 0,
      deltaShelter: 0,
      deltaFertility: 0,
      growthAdded: 0,
      unlockedLayerBefore: settled.unlockedLayer,
      unlockedLayerAfter: settled.unlockedLayer,
      unlockedNewLayer: false,
      gateAfter: gateNow,
      newlyDiscoveredCount: 0,
      cueTitle: `Tends Resting · 0/${MAX_TEND_CHARGES}`,
      cueDetail: `Next in ${rechargeBefore.nextWaitSeconds}s · Full in ${formatShortSeconds(rechargeBefore.fullInSeconds)}${rechargeBefore.paceNote ? ` · ${rechargeBefore.paceNote}` : ''}`,
    };
  }

  const nextCond: ConditionSnapshot = { ...settled.conditions };
  let weatherBoostUntilMs = settled.weatherBoostUntilMs;
  let recoveryUntilMs = settled.recoveryUntilMs;
  let activePressureLabel = settled.activePressureLabel;
  let clearedSurge = false;
  let tendSummary = '';
  let tendTitle = '';
  let bonusGrowth = 3.0;
  let nurturedTargetName: string | null = null;

  if (action === 'moisture') {
    nextCond.moisture = clampStat(nextCond.moisture + 14);
    nextCond.shelter = clampStat(nextCond.shelter - 2);
    weatherBoostUntilMs = nowMs + 35_000;
    tendTitle = 'Misted Island';
    tendSummary = 'Gentle rain shower replenished ground moisture and cooled dry air.';
  } else if (action === 'shelter') {
    nextCond.shelter = clampStat(nextCond.shelter + 14);
    nextCond.fertility = clampStat(nextCond.fertility + 3);
    weatherBoostUntilMs = null;
    if (recoveryUntilMs !== null) {
      recoveryUntilMs = null;
      activePressureLabel = null;
      clearedSurge = true;
    }
    tendTitle = 'Settled Shelter';
    tendSummary = 'Woven windbreaks and canopy calm steadied micro-climate shelter.';
  } else if (action === 'soil') {
    nextCond.fertility = clampStat(nextCond.fertility + 15);
    nextCond.moisture = clampStat(nextCond.moisture + 2);
    bonusGrowth = 3.2;
    tendTitle = 'Enriched Soil';
    tendSummary = 'Leaf litter and mineral humus nourished the living soil.';
  } else {
    const developing = getDevelopingBranchChoices(settled);
    const targetOpt =
      (developing.selectedId ? getOptionById(developing.selectedId) : null) ??
      developing.options[0] ??
      null;
    nurturedTargetName = targetOpt
      ? targetOpt.biomeForkId
        ? BIOME_DEFS[targetOpt.biomeForkId].name
        : targetOpt.title
      : null;
    const pivotDef = getPrimaryPivotDef(settled.primaryPivotId);
    const bands = pivotDef.optimalBands;
    nextCond.moisture = clampStat(
      nextCond.moisture + ((bands.moisture.min + bands.moisture.max) * 0.5 - nextCond.moisture) * 0.35,
    );
    nextCond.shelter = clampStat(
      nextCond.shelter + ((bands.shelter.min + bands.shelter.max) * 0.5 - nextCond.shelter) * 0.35,
    );
    nextCond.fertility = clampStat(
      nextCond.fertility + ((bands.fertility.min + bands.fertility.max) * 0.5 - nextCond.fertility) * 0.35,
    );
    if (recoveryUntilMs !== null) {
      clearedSurge = true;
    }
    recoveryUntilMs = null;
    activePressureLabel = null;
    bonusGrowth = 4.5;
    tendTitle = `Nurtured ${pivotDef.name}`;
    tendSummary = `Balanced Moisture, Shelter & Soil inside ${pivotDef.name}'s green bands.`;
  }

  const stageCap = getMaxGrowthForStage(settled.nurtureStage ?? 0);
  const nextGrowth = Math.min(stageCap, settled.growthPoints + bonusGrowth);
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

  const growthAdded = Math.max(0, Math.round((next.growthPoints - settled.growthPoints) * 10) / 10);
  next = unlockGatedLayers(next, nowMs);
  const msEval = evaluateIslandMilestones(next, archipelagoMilestones, nowMs, overrideHours);
  next = msEval.island;

  const deltaMoisture = Math.round(next.conditions.moisture - settled.conditions.moisture);
  const deltaShelter = Math.round(next.conditions.shelter - settled.conditions.shelter);
  const deltaFertility = Math.round(next.conditions.fertility - settled.conditions.fertility);
  const unlockedNewLayer = next.unlockedLayer > settled.unlockedLayer;
  const gateAfter = getLayerGateStatus(next, nowMs);
  const rechargeAfter = getTendRechargeDetails(next, nowMs, archipelagoMilestones);

  let cueTitle = tendTitle;
  let cueDetail = '';

  const developingSlot = (
    next.unlockedLayer < MAX_LAYER ? next.unlockedLayer + 1 : MAX_LAYER
  ) as LayerSlot;
  const nextSlotName = LAYER_SLOTS[developingSlot - 1].name;
  const unmet = gateAfter.requirements.filter((r) => !r.met);

  const primaryStatText =
    action === 'moisture'
      ? `Water ${Math.round(next.conditions.moisture)}% (${formatSignedDelta(deltaMoisture)})`
      : action === 'shelter'
        ? `Cover ${Math.round(next.conditions.shelter)}% (${formatSignedDelta(deltaShelter)})${clearedSurge ? ' · Surge calmed' : ''}`
        : action === 'soil'
          ? `Soil ${Math.round(next.conditions.fertility)}% (${formatSignedDelta(deltaFertility)})`
          : nurturedTargetName
            ? `Aligned toward ${nurturedTargetName}`
            : `Steadied ${nextSlotName}`;

  if (gateAfter.blockedByThreshold && !unlockedNewLayer) {
    cueTitle =
      action === 'moisture'
        ? `Water ${Math.round(next.conditions.moisture)}% · Held at Gate`
        : action === 'shelter'
          ? `Shelter ${Math.round(next.conditions.shelter)}% · Held at Gate`
          : action === 'soil'
            ? `Soil ${Math.round(next.conditions.fertility)}% · Held at Gate`
            : 'Explore Notebook to Unlock Nurture';
    cueDetail = gateAfter.summaryText;
  } else if (next.unlockedLayer >= MAX_LAYER) {
    cueTitle =
      action === 'moisture'
        ? 'Mist Settled'
        : action === 'shelter'
          ? 'Shelter Steadied'
          : action === 'soil'
            ? 'Soil Enriched'
            : 'Harmony Deepened';
    const healthAfter = getIslandHealthSummary(next, nowMs);
    cueDetail = `${primaryStatText} · Vitality ${healthAfter.score}%`;
  } else {
    cueTitle =
      action === 'moisture'
        ? 'Mist Settled'
        : action === 'shelter'
          ? 'Shelter Steadied'
          : action === 'soil'
            ? 'Soil Enriched'
            : `Nurtured ${nextSlotName}`;
    const pctNow = Math.round(next.growthPoints);
    const ng = getNurtureGateStatus(next);
    cueDetail = `${primaryStatText} · +${growthAdded.toFixed(1)}% (${pctNow}% / ${ng.targetPct ?? 100}%)`;
  }

  return {
    island: next,
    spentCharge: true,
    action,
    recharge: rechargeAfter,
    deltaMoisture,
    deltaShelter,
    deltaFertility,
    growthAdded,
    unlockedLayerBefore: settled.unlockedLayer,
    unlockedLayerAfter: next.unlockedLayer,
    unlockedNewLayer,
    gateAfter,
    newlyDiscoveredCount: msEval.newlyDiscovered.length,
    cueTitle,
    cueDetail,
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
  return tendIslandWithReport(
    island,
    action,
    nowMs,
    archipelagoMilestones,
    overrideHours,
  ).island;
}

/**
 * Produces an organic health/stability summary for living terrarium presentation.
 */
export function getIslandHealthSummary(
  island: TerrariumIslandState,
  nowMs: number = Date.now(),
): IslandHealthSummary {
  const { moisture, shelter, fertility } = island.conditions;
  const effectiveBiome = getEffectiveBiome(island);
  const biomeDef = BIOME_DEFS[effectiveBiome];
  const droughtThresh = getBiomeDroughtThreshold(effectiveBiome);
  const ambient = getAmbientTargets(
    island.biomeId ?? island.preferredBiome,
    island.villageBuilds,
    island.unlockedLayer,
    nowMs,
    null,
    island.selectedOptions,
  );

  const mFit = 100 - Math.min(100, Math.abs(moisture - ambient.moisture) * 1.42);
  const sFit = 100 - Math.min(100, Math.abs(shelter - ambient.shelter) * 1.42);
  const fFit = 0.4 * 100 + 0.6 * fertility;
  const biomeScore = mFit * 0.34 + sFit * 0.33 + fFit * 0.33;
  const alignment = computeConditionPreferenceAlignment(
    island.conditions,
    island.selectedOptions,
  );
  const blended =
    alignment.count > 0 ? biomeScore * 0.84 + alignment.pct * 0.16 : biomeScore;
  const score = Math.round(Math.max(15, Math.min(99, blended)));

  if (island.recoveryUntilMs !== null && nowMs < island.recoveryUntilMs) {
    return {
      label: 'Recovering',
      detail: island.activePressureLabel ?? 'Adapting to weather',
      phase: 'recovering',
      score,
      alignmentPct: alignment.pct,
      comfortSummary: biomeDef.comfortBandLabel,
    };
  }

  if (island.weather === 'drought' || moisture < droughtThresh || shelter < 22 || fertility < 24) {
    const cue =
      moisture < droughtThresh
        ? effectiveBiome === 'coastal_marsh'
          ? 'Tidal reed flats drying'
          : 'Needs moisture'
        : shelter < 22
          ? 'Exposed to wind'
          : 'Soil wearing thin';
    return {
      label: 'Stressed',
      detail: cue,
      phase: 'stressed',
      score,
      alignmentPct: alignment.pct,
      comfortSummary: biomeDef.comfortBandLabel,
    };
  }

  if (score >= 76) {
    const inHarmony = isHarmonicEquilibrium(island, nowMs);
    return {
      label: 'Thriving',
      detail: inHarmony
        ? 'Harmonic balance · +15% growth'
        : alignment.count >= 2 && alignment.pct >= 80
          ? 'Aligned with chosen ecology'
          : island.stackId === 'stillwater'
            ? 'Rich symbiosis'
            : 'Vigorous succession',
      phase: 'thriving',
      score,
      alignmentPct: alignment.pct,
      comfortSummary: biomeDef.comfortBandLabel,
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
    alignmentPct: alignment.pct,
    comfortSummary: biomeDef.comfortBandLabel,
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
      pivotChosen: true,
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
  const nextStage: NurtureStage =
    targetLayer >= 10 ? 3 : targetLayer >= 9 ? 2 : targetLayer >= 7 ? 1 : 0;
  return ensureValidRelicPosition({
    ...island,
    pivotChosen: true,
    unlockedLayer: targetLayer,
    nurtureStage: nextStage,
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

export function mergeUnlockedUniqueStructures(
  existing: readonly string[],
  islands: readonly TerrariumIslandState[],
): string[] {
  const set = new Set<string>(existing);
  for (let i = 0; i < islands.length; i++) {
    const isle = islands[i];
    if (isle.unlockedLayer >= MAX_LAYER && isle.selectedOptions[10]) {
      set.add(isle.selectedOptions[10]);
    }
  }
  return Array.from(set);
}

export function createInitialAppState(nowMs: number = Date.now()): TerrariumAppState {
  const firstIsland = createIsland({
    primaryPivotId: 'temperate_grove',
    pivotChosen: false,
    name: 'Vesper Isle',
    nowMs,
    indexHint: 0,
  });
  return {
    activeIslandId: firstIsland.islandId,
    archipelagoMilestones: [],
    unlockedUniqueStructures: [],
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
  const nextStructures = mergeUnlockedUniqueStructures(
    state.unlockedUniqueStructures ?? [],
    nextIslands,
  );
  return {
    ...state,
    archipelagoMilestones: nextMilestones,
    unlockedUniqueStructures: nextStructures,
    islands: nextIslands,
  };
}

export function startNewIslandInApp(
  state: TerrariumAppState,
  params: {
    primaryPivotId?: PrimaryPivotId;
    pivotChosen?: boolean;
    stackId?: StackId;
    preferredBiome?: BiomeId | null;
    foundationId?: string;
    name?: string;
  },
  nowMs: number,
): TerrariumAppState {
  if (state.islands.length >= MAX_SAVED_ISLANDS) {
    return state;
  }
  const pivotId: PrimaryPivotId =
    params.primaryPivotId ?? params.preferredBiome ?? 'temperate_grove';
  const pivotDef = getPrimaryPivotDef(pivotId);

  const newIsland = createIsland({
    primaryPivotId: pivotId,
    pivotChosen: params.pivotChosen ?? true,
    stackId: params.stackId ?? pivotDef.defaultStackId,
    preferredBiome: params.preferredBiome ?? pivotDef.biomeId,
    foundationId: params.foundationId ?? pivotDef.defaultFoundationId,
    name: params.name,
    nowMs,
    indexHint: state.islands.length,
    existingNames: state.islands.map((i) => i.islandName),
    archipelagoMilestones: state.archipelagoMilestones,
  });

  const nextIslands = [newIsland, ...state.islands].slice(0, MAX_SAVED_ISLANDS);
  return {
    ...state,
    activeIslandId: newIsland.islandId,
    unlockedUniqueStructures: mergeUnlockedUniqueStructures(
      state.unlockedUniqueStructures ?? [],
      nextIslands,
    ),
    islands: nextIslands,
  };
}

export function renameIslandInApp(
  state: TerrariumAppState,
  islandId: string,
  nextName: string,
): TerrariumAppState {
  const trimmed = nextName.trim().slice(0, 28);
  if (!trimmed) return state;
  let changed = false;
  const nextIslands = state.islands.map((isle) => {
    if (isle.islandId !== islandId || isle.islandName === trimmed) return isle;
    changed = true;
    return { ...isle, islandName: trimmed };
  });
  if (!changed) return state;
  return { ...state, islands: nextIslands };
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
      primaryPivotId: 'temperate_grove',
      pivotChosen: false,
      nowMs,
      indexHint: 0,
      archipelagoMilestones: state.archipelagoMilestones,
    });
    return {
      activeIslandId: fresh.islandId,
      archipelagoMilestones: state.archipelagoMilestones,
      unlockedUniqueStructures: state.unlockedUniqueStructures ?? [],
      islands: [fresh],
    };
  }

  const nextActiveId =
    state.activeIslandId === islandId ? remaining[0].islandId : state.activeIslandId;

  return advanceAppState(
    {
      activeIslandId: nextActiveId,
      archipelagoMilestones: state.archipelagoMilestones,
      unlockedUniqueStructures: state.unlockedUniqueStructures ?? [],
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
    const nextStructures = mergeUnlockedUniqueStructures(
      state.unlockedUniqueStructures ?? [],
      nextIslands,
    );
    return {
      ...state,
      archipelagoMilestones: nextMilestones,
      unlockedUniqueStructures: nextStructures,
      islands: nextIslands,
    };
  }
  return state;
}

export function formatBiomeName(biomeId: BiomeId | null): string {
  if (!biomeId) return 'Forming';
  return BIOME_DEFS[biomeId].name;
}

export interface IslandCardSummary {
  effectiveBiome: BiomeId;
  biomeLabel: string;
  accentHex: string;
  harmonyRank: string;
  health: IslandHealthSummary;
  charges: number;
  maxCharges: number;
  weatherLabel: string;
  identityLine: string;
  landmarkLabel: string | null;
  statusNote: string | null;
}

export function describeIslandCardSummary(
  island: TerrariumIslandState,
  nowMs: number,
  archipelagoMilestones: readonly string[] = [],
): IslandCardSummary {
  const effectiveBiome = getEffectiveBiome(island);
  const biomeDef = BIOME_DEFS[effectiveBiome];
  const biomeLabel = island.biomeId
    ? biomeDef.name
    : `Shaping ${biomeDef.name}`;
  const health = getIslandHealthSummary(island, nowMs);
  const harmonyRank = getIslandHarmonyRank(island);
  const recharge = getTendRechargeDetails(island, nowMs, archipelagoMilestones);
  const gate = getLayerGateStatus(island, nowMs);

  const weatherSample = evaluateWeatherCycle({
    conditions: island.conditions,
    biomeId: island.biomeId ?? effectiveBiome,
    nowMs,
    seed: island.seed,
    weatherBoostUntilMs: island.weatherBoostUntilMs,
    recoveryUntilMs: island.recoveryUntilMs,
    weatherClockOffsetMs: island.weatherClockOffsetMs ?? 0,
  });

  const foundationTitle = getOptionById(island.selectedOptions[1])?.identityTag
    ?? getOptionById(island.selectedOptions[1])?.title;
  const soilTitle = island.unlockedLayer >= 2
    ? (getOptionById(island.selectedOptions[2])?.identityTag
      ?? getOptionById(island.selectedOptions[2])?.title)
    : null;
  const settleTitle = island.unlockedLayer >= 9
    ? (getOptionById(island.selectedOptions[9])?.identityTag
      ?? getOptionById(island.selectedOptions[9])?.title)
    : null;
  const landmarkOpt = island.unlockedLayer >= 10 ? getOptionById(island.selectedOptions[10]) : null;
  const landmarkLabel = landmarkOpt?.identityTag ?? landmarkOpt?.title ?? null;

  const traits = [foundationTitle, soilTitle, settleTitle].filter(Boolean) as string[];
  const identityLine = traits.join(' · ');

  let statusNote: string | null = null;
  if (gate.blockedByThreshold) {
    statusNote = `Layer ${gate.nextSlot} Gate waiting`;
  } else if (island.unlockedLayer >= MAX_LAYER && island.grownSubIslands.length > 0) {
    const maxSubs = getMaxSubIslands(island);
    statusNote = `${island.grownSubIslands.length}/${maxSubs} companion islets`;
  } else if (recharge.charges >= recharge.maxCharges) {
    statusNote = `All ${recharge.maxCharges} tends ready`;
  } else if (recharge.charges > 0) {
    statusNote = `${recharge.charges}/${recharge.maxCharges} tends ready`;
  }

  return {
    effectiveBiome,
    biomeLabel,
    accentHex: biomeDef.accentHex,
    harmonyRank,
    health,
    charges: recharge.charges,
    maxCharges: recharge.maxCharges,
    weatherLabel: weatherSample.label,
    identityLine,
    landmarkLabel,
    statusNote,
  };
}
