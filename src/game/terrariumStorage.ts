import {
  EXCAVATION_TREASURE_CATALOG,
  getDefaultVillageBuilds,
  getMaxSubIslands,
  getOptionById,
  MILESTONE_CATALOG,
  MOSS_LIBRARY_BONUS_SLOTS,
  PRIMARY_PIVOT_CATALOG,
  SPECIES_CATALOG,
  STARTING_RELIC_CATALOG,
  SUB_ISLAND_CATALOG,
  SUB_ISLAND_UNLOCK_MS,
  VILLAGE_BUILD_CATALOG,
  VILLAGE_BUILD_LIMIT,
} from './layerCatalog';
import {
  DEFAULT_RELIC_POSITION,
  resolveRelicPosition,
} from './relicPlacement';
import {
  advanceAppState,
  createInitialAppState,
  createIsland,
  MAX_TEND_CHARGES,
  mergeUnlockedUniqueStructures,
} from './terrariumEngine';
import {
  BiomeId,
  ConditionSnapshot,
  IslandExcavationState,
  LayerSlot,
  NurtureStage,
  PrimaryPivotId,
  StackId,
  StartingRelicId,
  SubIslandId,
  TerrariumAppState,
  TerrariumIslandState,
  VillageBuildId,
  WeatherState,
} from '../types/world';

const TERRARIUM_STORAGE_KEY = 'atoll_terrarium_state_v1';

const VALID_BIOMES = new Set<BiomeId>([
  'temperate_grove',
  'coastal_marsh',
  'volcanic_ashland',
  'dry_steppe',
  'fungal_hollow',
]);

const LEGACY_OPTION_MAP: Record<string, string> = {
  biome_meadow: 'biome_temperate_grove',
  biome_coast: 'biome_coastal_marsh',
  biome_highland: 'biome_volcanic_ashland',
  plant_clover_ferns: 'plant_glow_ferns',
  plant_sea_reeds: 'plant_water_reeds',
  plant_heather_lichen: 'plant_cinder_scrub',
  small_brook_newts: 'small_moss_newts',
  small_tidepool_crabs: 'small_marsh_crabs',
  small_terrace_lizards: 'small_ash_beetles',
  poll_bumblebees: 'poll_mason_bees',
  tree_cypress_owls: 'tree_lantern_boughs',
  creature_sea_turtles: 'creature_marsh_turtles',
  creature_highland_ibex: 'creature_steppe_ibex',
  settle_cottages: 'settle_garden_hall',
  settle_croft_well: 'settle_garden_hall',
  settle_harbor_pier: 'settle_marsh_docks',
  settle_slate_croft: 'settle_stone_bastion',
  legacy_sky_shrine: 'legacy_temple',
  legacy_fire_beacon: 'legacy_stone_observatory',
};

function migrateStackId(rawStack: unknown, fallback: StackId): StackId {
  if (rawStack === 'stillwater' || rawStack === 'wildfire') return rawStack;
  if (rawStack === 'pastoral_grove') return 'stillwater';
  if (rawStack === 'coastal_haven') return 'wildfire';
  return fallback;
}

function migrateBiomeId(rawBiome: unknown): BiomeId | null {
  if (typeof rawBiome !== 'string') return null;
  if (VALID_BIOMES.has(rawBiome as BiomeId)) return rawBiome as BiomeId;
  if (rawBiome === 'meadow') return 'temperate_grove';
  if (rawBiome === 'coast') return 'coastal_marsh';
  if (rawBiome === 'highland') return 'volcanic_ashland';
  return null;
}

function migrateSelectedOptions(
  rawSelected: unknown,
  fallback: Partial<Record<LayerSlot, string>>,
): Partial<Record<LayerSlot, string>> {
  if (!rawSelected || typeof rawSelected !== 'object') return fallback;
  const out: Partial<Record<LayerSlot, string>> = {};
  for (const [k, v] of Object.entries(rawSelected as Record<string, unknown>)) {
    const slotNum = Number(k);
    if (!Number.isInteger(slotNum) || slotNum < 1 || slotNum > 10 || typeof v !== 'string') {
      continue;
    }
    const mapped = LEGACY_OPTION_MAP[v] ?? v;
    if (getOptionById(mapped)) {
      out[slotNum as LayerSlot] = mapped;
    }
  }
  if (!out[1]) out[1] = 'foundation_basalt';
  return out;
}

function sanitizeConditions(rawCond: unknown, fallback: ConditionSnapshot): ConditionSnapshot {
  if (!rawCond || typeof rawCond !== 'object') return fallback;
  const c = rawCond as Record<string, unknown>;
  const moisture = typeof c.moisture === 'number' ? c.moisture : fallback.moisture;
  const shelter =
    typeof c.shelter === 'number'
      ? c.shelter
      : typeof c.warmth === 'number'
        ? c.warmth
        : fallback.shelter;
  const fertility = typeof c.fertility === 'number' ? c.fertility : fallback.fertility;
  return { moisture, shelter, fertility };
}

function sanitizeWeather(rawWeather: unknown): WeatherState {
  if (
    rawWeather === 'clear' ||
    rawWeather === 'rain' ||
    rawWeather === 'mist' ||
    rawWeather === 'drought' ||
    rawWeather === 'breeze' ||
    rawWeather === 'ash_wind' ||
    rawWeather === 'spores'
  ) {
    return rawWeather;
  }
  return 'clear';
}

const VALID_MILESTONES = new Set(MILESTONE_CATALOG.map((m) => m.id));

function sanitizeMilestones(raw: unknown): string[] {
  if (!Array.isArray(raw)) return [];
  const out: string[] = [];
  for (let i = 0; i < raw.length; i++) {
    const id = raw[i];
    if (typeof id === 'string' && VALID_MILESTONES.has(id) && !out.includes(id)) {
      out.push(id);
    }
  }
  return out;
}

const VALID_VILLAGE_BUILDS = new Set<VillageBuildId>(
  VILLAGE_BUILD_CATALOG.map((b) => b.id),
);

const VALID_SUB_ISLANDS = new Set<SubIslandId>(
  SUB_ISLAND_CATALOG.map((s) => s.id),
);

const VALID_STARTING_RELICS = new Set<StartingRelicId>(
  STARTING_RELIC_CATALOG.map((r) => r.id),
);

const VALID_SPECIES_IDS = new Set(SPECIES_CATALOG.map((s) => s.id));

function sanitizePrimaryPivotId(
  rawPivot: unknown,
  biomeId: BiomeId | null,
  preferredBiome: BiomeId | null,
): PrimaryPivotId {
  if (typeof rawPivot === 'string' && PRIMARY_PIVOT_CATALOG.some((p) => p.id === rawPivot)) {
    return rawPivot as PrimaryPivotId;
  }
  return biomeId ?? preferredBiome ?? 'temperate_grove';
}

function sanitizeDiscoveredSpecies(
  raw: unknown,
  primaryPivotId: PrimaryPivotId,
  nurtureStage: NurtureStage,
): string[] {
  const out: string[] = [];
  if (Array.isArray(raw)) {
    for (let i = 0; i < raw.length; i++) {
      const id = raw[i];
      if (typeof id === 'string' && VALID_SPECIES_IDS.has(id) && !out.includes(id)) {
        out.push(id);
      }
    }
    return out;
  }
  // Backfill earlier-tier species for migrated legacy saves so they aren't locked behind already-passed gates
  if (nurtureStage >= 1) {
    for (const sp of SPECIES_CATALOG) {
      if (!sp.pivotIds.includes(primaryPivotId)) continue;
      if (sp.tier <= nurtureStage && !out.includes(sp.id)) {
        out.push(sp.id);
      }
    }
  }
  return out;
}

function sanitizeStartingRelic(rawRelic: unknown, seed: number): StartingRelicId {
  if (typeof rawRelic === 'string' && VALID_STARTING_RELICS.has(rawRelic as StartingRelicId)) {
    return rawRelic as StartingRelicId;
  }
  return STARTING_RELIC_CATALOG[Math.abs(seed) % STARTING_RELIC_CATALOG.length].id;
}

const VALID_EXCAVATION_IDS = new Set(EXCAVATION_TREASURE_CATALOG.map((t) => t.id));

function sanitizeExcavationState(
  raw: unknown,
  nowMs: number,
  selectedMonument?: string,
): IslandExcavationState {
  if (!raw || typeof raw !== 'object') {
    return {
      lastRevealAtMs: selectedMonument === 'legacy_excavation' ? nowMs : 0,
      revealedIds: [],
    };
  }
  const obj = raw as { lastRevealAtMs?: unknown; revealedIds?: unknown };
  const lastRevealAtMs =
    typeof obj.lastRevealAtMs === 'number' && Number.isFinite(obj.lastRevealAtMs) && obj.lastRevealAtMs >= 0
      ? obj.lastRevealAtMs
      : selectedMonument === 'legacy_excavation'
        ? nowMs
        : 0;
  const revealedIds: string[] = [];
  if (Array.isArray(obj.revealedIds)) {
    for (let i = 0; i < obj.revealedIds.length; i++) {
      const id = obj.revealedIds[i];
      if (typeof id === 'string' && VALID_EXCAVATION_IDS.has(id) && !revealedIds.includes(id)) {
        revealedIds.push(id);
      }
    }
  }
  return { lastRevealAtMs, revealedIds };
}

function sanitizeSubIslands(
  rawSubs: unknown,
  unlockedLayer: LayerSlot,
  maxLayerThrivingMs: number,
  selectedOptions: Partial<Record<LayerSlot, string>>,
): SubIslandId[] {
  if (unlockedLayer < 10 || maxLayerThrivingMs < SUB_ISLAND_UNLOCK_MS || !Array.isArray(rawSubs)) {
    return [];
  }
  const maxAllowed = getMaxSubIslands({ unlockedLayer, selectedOptions });
  const out: SubIslandId[] = [];
  for (let i = 0; i < rawSubs.length && out.length < maxAllowed; i++) {
    const id = rawSubs[i];
    if (
      typeof id === 'string' &&
      VALID_SUB_ISLANDS.has(id as SubIslandId) &&
      !out.includes(id as SubIslandId)
    ) {
      out.push(id as SubIslandId);
    }
  }
  return out;
}

function sanitizeVillageBuilds(
  rawBuilds: unknown,
  unlockedLayer: LayerSlot,
  settlementOptId: string | undefined,
  seed: number,
): VillageBuildId[] {
  if (Array.isArray(rawBuilds)) {
    const hasMossLibrary = rawBuilds.includes('moss_library');
    const maxAllowed = hasMossLibrary
      ? VILLAGE_BUILD_LIMIT + MOSS_LIBRARY_BONUS_SLOTS
      : VILLAGE_BUILD_LIMIT;
    const out: VillageBuildId[] = [];
    for (let i = 0; i < rawBuilds.length && out.length < maxAllowed; i++) {
      const id = rawBuilds[i];
      if (
        typeof id === 'string' &&
        VALID_VILLAGE_BUILDS.has(id as VillageBuildId) &&
        !out.includes(id as VillageBuildId)
      ) {
        out.push(id as VillageBuildId);
      }
    }
    if (out.length > 0 || unlockedLayer < 9) return out;
  }
  if (unlockedLayer >= 9) {
    return getDefaultVillageBuilds(settlementOptId, seed).slice(0, VILLAGE_BUILD_LIMIT);
  }
  return [];
}

function sanitizeIsland(
  raw: Partial<TerrariumIslandState> & { conditions?: unknown },
  nowMs: number,
): TerrariumIslandState {
  const fallback = createIsland({ nowMs });
  const stackId = migrateStackId(raw.stackId, fallback.stackId);
  const preferredBiome = migrateBiomeId(raw.preferredBiome);
  const biomeId = migrateBiomeId(raw.biomeId);
  const unlockedLayer =
    typeof raw.unlockedLayer === 'number' && raw.unlockedLayer >= 1 && raw.unlockedLayer <= 10
      ? (Math.round(raw.unlockedLayer) as LayerSlot)
      : fallback.unlockedLayer;

  const seed = typeof raw.seed === 'number' ? raw.seed : fallback.seed;
  const selectedOptions = migrateSelectedOptions(raw.selectedOptions, fallback.selectedOptions);
  const queuedBranchChoices =
    raw.queuedBranchChoices && typeof raw.queuedBranchChoices === 'object'
      ? migrateSelectedOptions(raw.queuedBranchChoices, {})
      : {};
  const villageBuilds = sanitizeVillageBuilds(
    raw.villageBuilds,
    unlockedLayer,
    selectedOptions[9],
    seed,
  );
  const starryNightFx =
    typeof raw.starryNightFx === 'boolean' &&
    selectedOptions[10] === 'legacy_stone_observatory'
      ? raw.starryNightFx
      : false;
  const maxLayerThrivingMs =
    typeof raw.maxLayerThrivingMs === 'number' &&
    Number.isFinite(raw.maxLayerThrivingMs) &&
    raw.maxLayerThrivingMs >= 0
      ? raw.maxLayerThrivingMs
      : 0;
  const grownSubIslands = sanitizeSubIslands(
    raw.grownSubIslands,
    unlockedLayer,
    maxLayerThrivingMs,
    selectedOptions,
  );

  const tendCharges =
    typeof raw.tendCharges === 'number' && Number.isFinite(raw.tendCharges)
      ? Math.max(0, Math.min(MAX_TEND_CHARGES, Math.floor(raw.tendCharges)))
      : MAX_TEND_CHARGES;

  const rawPos = raw.relicPosition as { x?: unknown; z?: unknown } | undefined;
  const relicPosX =
    rawPos && typeof rawPos.x === 'number' && Number.isFinite(rawPos.x)
      ? rawPos.x
      : DEFAULT_RELIC_POSITION.x;
  const relicPosZ =
    rawPos && typeof rawPos.z === 'number' && Number.isFinite(rawPos.z)
      ? rawPos.z
      : DEFAULT_RELIC_POSITION.z;
  const relicPosition = resolveRelicPosition(relicPosX, relicPosZ, {
    layer: unlockedLayer,
    biomeId,
    villageBuilds,
    monumentOptionId: selectedOptions[10],
  });

  const excavationState = sanitizeExcavationState(
    (raw as { excavationState?: unknown }).excavationState,
    nowMs,
    selectedOptions[10],
  );

  const rawNurtureStage = (raw as { nurtureStage?: unknown }).nurtureStage;
  const nurtureStage: NurtureStage =
    rawNurtureStage === 0 || rawNurtureStage === 1 || rawNurtureStage === 2 || rawNurtureStage === 3
      ? rawNurtureStage
      : unlockedLayer >= 10
        ? 3
        : unlockedLayer >= 9
          ? 2
          : unlockedLayer >= 7
            ? 1
            : 0;

  const primaryPivotId = sanitizePrimaryPivotId(
    (raw as { primaryPivotId?: unknown }).primaryPivotId,
    biomeId,
    preferredBiome,
  );
  const rawPivotChosen = (raw as { pivotChosen?: unknown }).pivotChosen;
  const pivotChosen = typeof rawPivotChosen === 'boolean' ? rawPivotChosen : true;

  const rawGp =
    typeof raw.growthPoints === 'number' && Number.isFinite(raw.growthPoints) && raw.growthPoints >= 0
      ? raw.growthPoints
      : fallback.growthPoints;
  const migratedGrowthPoints =
    typeof rawNurtureStage !== 'number' && rawGp > 100
      ? Math.min(100, Math.round(((rawGp / 108) * 100) * 100) / 100)
      : Math.min(100, rawGp);

  const discoveredSpecies = sanitizeDiscoveredSpecies(
    (raw as { discoveredSpecies?: unknown }).discoveredSpecies,
    primaryPivotId,
    nurtureStage,
  );

  return {
    islandId: typeof raw.islandId === 'string' && raw.islandId ? raw.islandId : fallback.islandId,
    islandName:
      typeof raw.islandName === 'string' && raw.islandName.trim()
        ? raw.islandName
        : fallback.islandName,
    seed,
    startingRelic: sanitizeStartingRelic(raw.startingRelic, seed),
    relicPosition,
    stackId,
    primaryPivotId,
    pivotChosen,
    preferredBiome,
    biomeId,
    unlockedLayer,
    nurtureStage,
    growthPoints: migratedGrowthPoints,
    discoveredSpecies,
    tendCharges,
    lastTendChargeAt:
      typeof raw.lastTendChargeAt === 'number' ? raw.lastTendChargeAt : nowMs,
    discoveredMilestones: sanitizeMilestones(raw.discoveredMilestones),
    selectedOptions,
    queuedBranchChoices,
    villageBuilds,
    starryNightFx,
    maxLayerThrivingMs,
    grownSubIslands,
    excavationState,
    conditions: sanitizeConditions(raw.conditions, fallback.conditions),
    weather: sanitizeWeather(raw.weather),
    weatherBoostUntilMs:
      typeof raw.weatherBoostUntilMs === 'number' ? raw.weatherBoostUntilMs : null,
    weatherClockOffsetMs:
      typeof raw.weatherClockOffsetMs === 'number' ? raw.weatherClockOffsetMs : 0,
    recoveryUntilMs:
      typeof raw.recoveryUntilMs === 'number' ? raw.recoveryUntilMs : null,
    activePressureLabel:
      typeof raw.activePressureLabel === 'string' ? raw.activePressureLabel : null,
    createdAt: typeof raw.createdAt === 'number' ? raw.createdAt : nowMs,
    lastSimulatedAt: typeof raw.lastSimulatedAt === 'number' ? raw.lastSimulatedAt : nowMs,
    lastTendedAt: typeof raw.lastTendedAt === 'number' ? raw.lastTendedAt : null,
    lastLayerAdvancedAt:
      typeof raw.lastLayerAdvancedAt === 'number' ? raw.lastLayerAdvancedAt : nowMs,
    totalTends: typeof raw.totalTends === 'number' ? raw.totalTends : 0,
    chronicle: Array.isArray(raw.chronicle) ? raw.chronicle : fallback.chronicle,
  };
}

export function loadTerrariumState(nowMs: number = Date.now()): TerrariumAppState {
  try {
    const raw = localStorage.getItem(TERRARIUM_STORAGE_KEY);
    if (!raw) {
      return createInitialAppState(nowMs);
    }

    const parsed = JSON.parse(raw) as Partial<TerrariumAppState>;
    if (!Array.isArray(parsed.islands) || parsed.islands.length === 0) {
      return createInitialAppState(nowMs);
    }

    const islands = parsed.islands.map((isle) => sanitizeIsland(isle, nowMs));
    const archipelagoSet = new Set<string>(sanitizeMilestones(parsed.archipelagoMilestones));
    islands.forEach((isle) => isle.discoveredMilestones.forEach((m) => archipelagoSet.add(m)));

    const rawUnlockedStructures = Array.isArray(parsed.unlockedUniqueStructures)
      ? parsed.unlockedUniqueStructures.filter(
          (id): id is string => typeof id === 'string' && Boolean(getOptionById(id)),
        )
      : [];
    const unlockedUniqueStructures = mergeUnlockedUniqueStructures(
      rawUnlockedStructures,
      islands,
    );

    const activeIslandId =
      typeof parsed.activeIslandId === 'string' &&
      islands.some((i) => i.islandId === parsed.activeIslandId)
        ? parsed.activeIslandId
        : islands[0].islandId;

    const restored: TerrariumAppState = {
      activeIslandId,
      archipelagoMilestones: Array.from(archipelagoSet),
      unlockedUniqueStructures,
      islands,
    };
    const advanced = advanceAppState(restored, nowMs);
    if (advanced !== restored) {
      saveTerrariumState(advanced);
    }
    return advanced;
  } catch {
    return createInitialAppState(nowMs);
  }
}

export function saveTerrariumState(state: TerrariumAppState): void {
  try {
    localStorage.setItem(TERRARIUM_STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Ignore storage quota errors silently
  }
}

export function clearTerrariumState(): void {
  try {
    localStorage.removeItem(TERRARIUM_STORAGE_KEY);
  } catch {
    // Ignore silently
  }
}
