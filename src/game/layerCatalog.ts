import {
  ArchipelagoPerkDef,
  BiomeDef,
  BiomeId,
  ConditionSnapshot,
  ExcavationTreasureDef,
  LayerOptionDef,
  LayerSlot,
  LayerSlotMeta,
  MilestoneDef,
  MoonTideInfo,
  NurtureStage,
  PrimaryPivotDef,
  PrimaryPivotId,
  SpeciesDef,
  StackDef,
  StackId,
  StartingRelicDef,
  StartingRelicId,
  SubIslandDef,
  VillageBuildDef,
  VillageBuildId,
} from '../types/world';

export const EXCAVATION_INITIAL_DELAY_MS = 18_000;
export const EXCAVATION_REVEAL_INTERVAL_MS = 2 * 3_600_000; // Every 2 hours of island time

export const EXCAVATION_TREASURE_CATALOG: readonly ExcavationTreasureDef[] = [
  {
    id: 'amber_seal',
    name: 'Sun-Pressed Amber Seal',
    detail: 'Warm resin half-emerged beneath soft topsoil, holding tiny ancient pine needles.',
    x: -1.42,
    z: 2.35,
    kind: 'dial',
  },
  {
    id: 'celadon_shard',
    name: 'Sea-Glazed Celadon Vessel',
    detail: 'A smooth pastel-glazed jar rim emerging peacefully from the southern loam.',
    x: 0.45,
    z: 3.15,
    kind: 'amphora',
  },
  {
    id: 'basalt_dial',
    name: 'Carved Lunar Tide-Dial',
    detail: 'A weathered stone ring scored with twenty-nine gentle crescent notches.',
    x: 2.85,
    z: -0.55,
    kind: 'compass',
  },
  {
    id: 'bronze_compass',
    name: 'Verdigris Offering Bowl',
    detail: 'A patina-softened bronze bowl resting undisturbed in the western meadow.',
    x: -3.65,
    z: 0.25,
    kind: 'bowl',
  },
  {
    id: 'spiral_ammonite',
    name: 'Opaline Spiral Fossil',
    detail: 'An ancient pearled spiral shell revealed along the eastern terrace edge.',
    x: 3.45,
    z: 2.45,
    kind: 'ammonite',
  },
  {
    id: 'quartz_prism',
    name: 'Sunglow Quartz Stone',
    detail: 'A tranquil faceted crystal wedge resting beside northern roots.',
    x: -0.45,
    z: -2.95,
    kind: 'prism',
  },
];

export const MIN_LAYER: LayerSlot = 1;
export const MAX_LAYER: LayerSlot = 10;

export const VILLAGE_BUILD_LIMIT = 3;
export const MOSS_LIBRARY_BONUS_SLOTS = 1;
export const UNIQUE_MONUMENT_LIMIT = 1;

export function getVillageBuildLimit(villageBuilds: readonly VillageBuildId[] = []): number {
  return villageBuilds.includes('moss_library')
    ? VILLAGE_BUILD_LIMIT + MOSS_LIBRARY_BONUS_SLOTS
    : VILLAGE_BUILD_LIMIT;
}

const SYNODIC_MONTH_DAYS = 29.53058867;
const NEW_MOON_EPOCH_MS = Date.UTC(2000, 0, 6, 18, 14, 0);

/**
 * Deterministic astronomical moon phase and semi-diurnal tidal level derived from device time
 * (and optional time-scrubber hour offset for smooth day/night previewing).
 */
export function getMoonTideInfo(
  nowMs: number = Date.now(),
  overrideHours: number | null = null,
): MoonTideInfo {
  let effectiveMs = nowMs;
  let localHours: number;
  if (overrideHours !== null) {
    const d = new Date(nowMs);
    const curLocal = d.getHours() + d.getMinutes() / 60 + d.getSeconds() / 3600;
    const normOverride = ((overrideHours % 24) + 24) % 24;
    effectiveMs += (normOverride - curLocal) * 3_600_000;
    localHours = normOverride;
  } else {
    const d = new Date(nowMs);
    localHours = d.getHours() + d.getMinutes() / 60 + d.getSeconds() / 3600;
  }

  const daysSinceEpoch = (effectiveMs - NEW_MOON_EPOCH_MS) / 86_400_000;
  const rawFrac = (daysSinceEpoch / SYNODIC_MONTH_DAYS) % 1;
  const phaseFraction = rawFrac < 0 ? rawFrac + 1 : rawFrac;
  const illumination = 0.5 * (1 - Math.cos(phaseFraction * Math.PI * 2));

  let phaseName = 'New Moon';
  if (phaseFraction < 0.0625 || phaseFraction >= 0.9375) phaseName = 'New Moon';
  else if (phaseFraction < 0.1875) phaseName = 'Waxing Crescent';
  else if (phaseFraction < 0.3125) phaseName = 'First Quarter';
  else if (phaseFraction < 0.4375) phaseName = 'Waxing Gibbous';
  else if (phaseFraction < 0.5625) phaseName = 'Full Moon';
  else if (phaseFraction < 0.6875) phaseName = 'Waning Gibbous';
  else if (phaseFraction < 0.8125) phaseName = 'Last Quarter';
  else phaseName = 'Waning Crescent';

  // Spring/neap harmonic modulation from lunar alignment + 12.42h lunar tidal period
  const springFactor = 0.5 + 0.5 * Math.cos(phaseFraction * Math.PI * 4); // 1 near New & Full Moon
  const isSpringTide = springFactor > 0.72;
  const tidalPeriodMs = 12.4206 * 3_600_000;
  const tideAngle = ((effectiveMs % tidalPeriodMs) / tidalPeriodMs) * Math.PI * 2;
  // Blend gentle daily coastal rhythm when scrubbing hours interactively
  const previewShift = overrideHours !== null ? Math.sin((localHours / 12.42) * Math.PI * 2) * 0.18 : 0;
  const amp = 0.34 + springFactor * 0.14;
  const tideLevel = Math.max(0.06, Math.min(0.98, 0.5 + amp * Math.sin(tideAngle) + previewShift));
  const tideDeriv = Math.cos(tideAngle);

  let tideStateLabel: MoonTideInfo['tideStateLabel'];
  if (tideLevel >= 0.74) tideStateLabel = 'High Tide';
  else if (tideLevel <= 0.28) tideStateLabel = 'Low Tide';
  else tideStateLabel = tideDeriv >= 0 ? 'Rising Tide' : 'Ebbing Tide';

  return {
    phaseFraction,
    phaseName,
    illumination,
    tideLevel,
    tideStateLabel,
    isSpringTide,
  };
}

export const SUB_ISLAND_UNLOCK_HOURS = 48; // 2 in-game days thriving at Layer 10
export const SUB_ISLAND_UNLOCK_MS = SUB_ISLAND_UNLOCK_HOURS * 3_600_000;
export const MAX_SUB_ISLANDS = 3;
export const OBSERVATORY_BONUS_SUB_ISLANDS = 1;

export function getMaxSubIslands(
  island?: {
    unlockedLayer: LayerSlot;
    selectedOptions: Partial<Record<LayerSlot, string>>;
  } | null,
): number {
  if (
    island &&
    island.unlockedLayer >= 10 &&
    island.selectedOptions[10] === 'legacy_stone_observatory'
  ) {
    return MAX_SUB_ISLANDS + OBSERVATORY_BONUS_SUB_ISLANDS;
  }
  return MAX_SUB_ISLANDS;
}

export const SUB_ISLAND_CATALOG: readonly SubIslandDef[] = [
  {
    id: 'infinite_river',
    name: 'Impossible Loop River',
    subtitle: 'Tiered limestone aqueduct cycling a closed water stream without end',
    station: {
      angleRad: 0.72,
      radius: 12.35,
      yOffset: 0.34,
      accentHex: '#67d4dc',
    },
  },
  {
    id: 'lava_caldera',
    name: 'Ember Caldera & Drake',
    subtitle: 'Glowing basalt crater tended by a wandering crested cinder drake',
    station: {
      angleRad: 2.38,
      radius: 12.7,
      yOffset: 0.14,
      accentHex: '#f5844c',
    },
  },
  {
    id: 'luminescent_relic',
    name: 'Luminescent Relic',
    subtitle: 'Ancient carved monolith that awakens in radiance on touch or hover',
    station: {
      angleRad: -0.92,
      radius: 12.25,
      yOffset: 0.48,
      accentHex: '#7de8d6',
    },
  },
  {
    id: 'astral_geode',
    name: 'Resonant Geode Islet',
    subtitle: 'Split quartz cavern with floating chime prisms that brighten on touch',
    station: {
      angleRad: -2.52,
      radius: 12.55,
      yOffset: 0.24,
      accentHex: '#c69df2',
    },
  },
];

export const STARTING_RELIC_CATALOG: readonly StartingRelicDef[] = [
  {
    id: 'golden_crescent',
    name: 'Golden Crescent & Altar',
    shortName: 'Golden Crescent',
    subtitle: 'Sunlit golden crescent moon poised above a carved stone altar',
    accentHex: '#f4c563',
  },
  {
    id: 'crystal_geode',
    name: 'Geode & Crystal Structure',
    shortName: 'Crystal Geode',
    subtitle: 'Split mineral geode housing luminous faceted quartz spires',
    accentHex: '#7de8dc',
  },
  {
    id: 'copper_monolith',
    name: 'Primeval Copper Relic',
    shortName: 'Copper Relic',
    subtitle: 'Ancient humming bronze-copper rings with warm rune resonance',
    accentHex: '#e3905a',
  },
];

export function getStartingRelicDef(id: StartingRelicId): StartingRelicDef {
  return STARTING_RELIC_CATALOG.find((r) => r.id === id) ?? STARTING_RELIC_CATALOG[0];
}

export function pickRandomStartingRelic(): StartingRelicId {
  const idx = Math.floor(Math.random() * STARTING_RELIC_CATALOG.length);
  return STARTING_RELIC_CATALOG[idx].id;
}

export const VILLAGE_BUILD_CATALOG: readonly VillageBuildDef[] = [
  {
    id: 'cottages',
    name: 'Timber Cottages',
    subtitle: 'Pair of warm plaster & timber homes along stone footpaths',
  },
  {
    id: 'campfire',
    name: 'Commons Campfires',
    subtitle: 'Stone-ring hearths with crackling logs and rising smoke',
  },
  {
    id: 'hunting_tents',
    name: 'Hunting Tents',
    subtitle: 'Pitched canvas expedition tents with bow rack & timber stake screen',
  },
  {
    id: 'anvil',
    name: 'Smithy & Anvil',
    subtitle: 'Covered coal forge, heavy iron anvil block, and tool bench',
  },
  {
    id: 'stable',
    name: 'Timber Stable',
    subtitle: 'Hayloft barn shelter, fenced paddock rails, hay bales, and trough',
  },
  {
    id: 'market_stall',
    name: 'Market & Well',
    subtitle: 'Roofed stone draw-well alongside a striped provision stall',
  },
  {
    id: 'reed_docks',
    name: 'Reed Pier & Boat',
    subtitle: 'Waterside timber pilings, moored oar boat, and stilt hut',
  },
  {
    id: 'herb_gardens',
    name: 'Herb Terraces',
    subtitle: 'Raised wooden planter beds brimming with culinary & dye greens',
  },
  {
    id: 'bell_tower',
    name: 'Bell Tower',
    subtitle: 'Tall stone & timber belfry with glowing bronze bells',
    effectNote: 'Gentle ambient chimes on the hour + +25% peaceful tend recharge window',
  },
  {
    id: 'moss_library',
    name: 'Moss Library',
    subtitle: 'Low, ivy-draped stone sanctuary with open reading alcoves',
    effectNote: 'Unlocks Quiet Memory Chronicle view +1 extra village build slot',
  },
  {
    id: 'tide_gate',
    name: 'Tide Gate Pool',
    subtitle: 'Circular stone tidal basin filling and ebbing with real-time moon & tide',
    effectNote: 'Moisture buffer (+target humidity) + night bioluminescence',
  },
];

export const DEFAULT_SETTLEMENT_BUILDS: Record<string, readonly VillageBuildId[]> = {
  settle_garden_hall: ['cottages', 'market_stall', 'herb_gardens'],
  settle_marsh_docks: ['reed_docks', 'campfire', 'cottages'],
  settle_palisade_camp: ['hunting_tents', 'campfire', 'anvil'],
  settle_stone_bastion: ['cottages', 'market_stall', 'campfire'],
  settle_hunter_outpost: ['hunting_tents', 'campfire', 'stable'],
  settle_smithy_hamlet: ['anvil', 'stable', 'cottages'],
};

export function getDefaultVillageBuilds(
  settlementOptionId: string | undefined,
  seed: number,
): VillageBuildId[] {
  if (settlementOptionId && DEFAULT_SETTLEMENT_BUILDS[settlementOptionId]) {
    return [...DEFAULT_SETTLEMENT_BUILDS[settlementOptionId]];
  }
  const presets = Object.values(DEFAULT_SETTLEMENT_BUILDS);
  const picked = presets[Math.abs(seed) % presets.length];
  return [...picked];
}

export function getPresetBuildNames(settlementOptionId: string): string[] {
  const ids = DEFAULT_SETTLEMENT_BUILDS[settlementOptionId] ?? [];
  return ids.map(
    (id) => VILLAGE_BUILD_CATALOG.find((item) => item.id === id)?.name ?? id,
  );
}

export interface SettlementIdentitySummary {
  matchedPresetId: string | null;
  matchedPresetTitle: string | null;
  motifPresetId: string | null;
  motifTitle: string;
  isCustomBlend: boolean;
  activeBuildNames: string[];
  materialCraftNote: string;
  cohesionNote: string;
}

export function describeSettlementIdentity(island: {
  biomeId: BiomeId | null;
  selectedOptions: Partial<Record<LayerSlot, string>>;
  villageBuilds: readonly VillageBuildId[];
}): SettlementIdentitySummary {
  const activeBuilds = island.villageBuilds ?? [];
  let matchedPresetId: string | null = null;
  let matchedPresetTitle: string | null = null;

  for (const [presetId, presetBuilds] of Object.entries(DEFAULT_SETTLEMENT_BUILDS)) {
    if (
      activeBuilds.length === presetBuilds.length &&
      presetBuilds.every((id) => activeBuilds.includes(id))
    ) {
      matchedPresetId = presetId;
      matchedPresetTitle = getOptionById(presetId)?.title ?? null;
      break;
    }
  }

  const motifPresetId = island.selectedOptions[9] ?? matchedPresetId;
  const motifOpt = getOptionById(motifPresetId ?? undefined);
  const motifTitle = motifOpt?.identityTag ?? motifOpt?.title ?? 'Commons Hamlet';
  const isCustomBlend = matchedPresetId === null && activeBuilds.length > 0;

  const activeBuildNames = activeBuilds.map(
    (id) => VILLAGE_BUILD_CATALOG.find((item) => item.id === id)?.name ?? id,
  );

  const foundationId = island.selectedOptions[1] ?? 'foundation_basalt';
  const soilId = island.selectedOptions[2] ?? 'soil_loam';
  const stonePhrase =
    foundationId === 'foundation_limestone'
      ? 'Pale limestone flagstones'
      : foundationId === 'foundation_sandstone'
        ? 'Warm ochre sandstone plinths'
        : 'Dark basalt stonework';
  const timberPhrase =
    soilId === 'soil_peat'
      ? 'peat-weathered timber & sedge thatch'
      : soilId === 'soil_mineral_ash'
        ? 'mineral-warmed cedar & ash-toned beds'
        : 'loam-warmed timber & honey thatch';
  const biomeName = island.biomeId ? BIOME_DEFS[island.biomeId].name : 'early terrain';
  const materialCraftNote = `${stonePhrase} paired with ${timberPhrase} across the ${biomeName}.`;

  let cohesionNote =
    'Stepping-stone spurs and crossroads lanterns link each active plot around the central commons hearthstone.';
  if (activeBuilds.includes('cottages') && activeBuilds.includes('herb_gardens')) {
    cohesionNote =
      'Window flower-boxes, rain barrels, and terraced herb beds share the quiet western garden lanes.';
  } else if (activeBuilds.includes('anvil') && activeBuilds.includes('stable')) {
    cohesionNote =
      'The stone forge and fenced paddock anchor a shared craft yard along the eastern lane.';
  } else if (activeBuilds.includes('reed_docks') && activeBuilds.includes('campfire')) {
    cohesionNote =
      'Shoreline pier pilings and stilt steps lead straight back to the warm commons hearth circle.';
  } else if (activeBuilds.includes('market_stall') && activeBuilds.includes('hunting_tents')) {
    cohesionNote =
      'Expedition trails curve past the draw-well straight into the striped village market square.';
  } else if (activeBuilds.includes('cottages') && activeBuilds.includes('market_stall')) {
    cohesionNote =
      'Porch cottages overlook the central crossroads lantern, stone draw-well, and provision stall.';
  }

  return {
    matchedPresetId,
    matchedPresetTitle,
    motifPresetId,
    motifTitle,
    isCustomBlend,
    activeBuildNames,
    materialCraftNote,
    cohesionNote,
  };
}

export const LAYER_THRESHOLDS: readonly number[] = [0, 5, 11, 17, 23, 28, 33, 44, 66, 100];
export const PRIMAL_SETTLEMENT_GROWTH_PCT = 54;
export const NURTURE_MILESTONE_PCTS: Readonly<Record<0 | 1 | 2, 33 | 66 | 100>> = {
  0: 33,
  1: 66,
  2: 100,
};

export const LAYER_SLOTS: readonly LayerSlotMeta[] = [
  {
    slot: 1,
    name: 'Foundation',
    purpose: 'Choose the mineral bedrock that shapes cliffs, drainage, and early character',
    enablesSummary: 'Sets cliff tone and anchors Living Soil at Layer 2',
    visualSign: 'Basalt pillars, limestone shelves, or ochre sandstone strata emerge',
  },
  {
    slot: 2,
    name: 'Living Soil',
    purpose: 'Choose the first living mantle softening bare stone into roots and humus',
    enablesSummary: 'Enriches topsoil and guides the Layer 3 biome fork',
    visualSign: 'Moss loam, tidal peat, or mineral ash-mold blankets the island',
  },
  {
    slot: 3,
    name: 'Biome',
    purpose: 'Commit the island to a distinct climate and terrain route',
    enablesSummary: 'Gates compatible flora, fauna, and settlements for Layers 4–10',
    visualSign: 'Water basins, sandbars, ash vents, mesas, or fungal caps reshape the island',
  },
  {
    slot: 4,
    name: 'Plant',
    purpose: 'Establish primary ground flora adapted to the biome',
    enablesSummary: 'Creates food and cover for small life and pollinators',
    visualSign: 'Wildflowers, reeds, cinder scrub, steppe grass, or spore caps cover the soil',
  },
  {
    slot: 5,
    name: 'Small Life',
    purpose: 'Populate water edges and soil crevices with micro-fauna',
    enablesSummary: 'Supports insect predators and birds at Layers 6–7',
    visualSign: 'Fish, crabs, newts, skinks, or salamanders begin moving across the island',
  },
  {
    slot: 6,
    name: 'Pollinator',
    purpose: 'Bring winged insects to sustain blooming plants',
    enablesSummary: 'Enables fruiting trees and nesting birds at Layer 7',
    visualSign: 'Butterflies, dragonflies, moths, bees, or midges flutter above flora',
  },
  {
    slot: 7,
    name: 'Bird & Tree-Life',
    purpose: 'Raise canopies, roosts, and circling island birds',
    enablesSummary: 'Provides wind shelter and browse for larger wildlife',
    visualSign: 'Canopies rise and birds wheel overhead or perch in boughs',
  },
  {
    slot: 8,
    name: 'Larger Creature',
    purpose: 'Support grazing or basking anchor fauna',
    enablesSummary: 'Signals ecosystem maturity ready for human settlement',
    visualSign: 'Deer, elk, turtles, foxes, or stone ibex roam the terrain',
  },
  {
    slot: 9,
    name: 'Settlement',
    purpose: 'Establish village buildings up to the island build limit (3 plots, or 4 with Moss Library)',
    enablesSummary: 'Unlocks 1 unique late-game landmark at Layer 10',
    visualSign: 'Cottages, campfires, bell towers, moss libraries, tide pools, and folk settle in',
  },
  {
    slot: 10,
    name: 'Unique Landmark',
    purpose: 'Crown the mature island with 1 of 6 late-game landmarks',
    enablesSummary: 'Choose Windmill, Observatory, Sanctuary Temple, Excavation, Bell Tower, or Tide Gate (1 per island)',
    visualSign: 'Farmlands, starry orbits, cloister aura, buried monolith, carillon spire, or moon tidal pool appear',
  },
];

/**
 * Provisional stack definitions — clearly marked as replaceable content.
 */
export const STACK_DEFS: Record<StackId, StackDef> = {
  stillwater: {
    id: 'stillwater',
    name: 'Stillwater',
    subtitle: 'Provisional Route · Steady Symbiosis',
    description:
      'Slower, steadier growth with gentle weather, dense wetland & grove flora, strong pollinator/bird symbiosis, and docks, gardens, shrines, and craft halls.',
    growthMultiplier: 0.86,
    disturbanceRate: 0.14,
    isProvisional: true,
  },
  wildfire: {
    id: 'wildfire',
    name: 'Wildfire',
    subtitle: 'Provisional Route · Succession & Recovery',
    description:
      'Faster succession shaped by gusts, ash, and recovery phases—favoring resilient pioneer species, ruins, fortified villages, salvage, and hardy crafts.',
    growthMultiplier: 1.28,
    disturbanceRate: 0.44,
    isProvisional: true,
  },
};

/**
 * Provisional 5-biome fork catalog — clearly marked as replaceable content.
 */
export const BIOME_DEFS: Record<BiomeId, BiomeDef> = {
  temperate_grove: {
    id: 'temperate_grove',
    name: 'Temperate Grove',
    subtitle: 'Spring Pond & Meadow',
    description:
      'Soft clover basin fed by a clear spring and cascade; favors wildflowers, songbirds, deer, garden halls, and timber windmills.',
    pressuresLabel: 'Morning mist & gentle spring rain',
    comfortBandLabel: 'Water 46–74% · Shelter 50–76% · Balanced Loam',
    floraSignature: 'Clover wildflowers, songbird oaks & meadow deer',
    droughtThreshold: 24,
    skyTint: '#8ac9ea',
    accentHex: '#63b384',
    isProvisional: true,
  },
  coastal_marsh: {
    id: 'coastal_marsh',
    name: 'Coastal Marsh',
    subtitle: 'Tidal Flats & Reeds',
    description:
      'Pale shell-sand apron and brackish reed pools; favors marsh reeds, crabs, herons, terrapins, stilt docks, and tide pools.',
    pressuresLabel: 'Tidal surges & salt spray breezes',
    comfortBandLabel: 'Water 64–88% · Shelter 42–68% · Tidal Brine',
    floraSignature: 'Water reeds, tidal crabs, wading herons & terrapins',
    droughtThreshold: 32,
    skyTint: '#78d2dc',
    accentHex: '#4ea7b8',
    isProvisional: true,
  },
  volcanic_ashland: {
    id: 'volcanic_ashland',
    name: 'Volcanic Ashland',
    subtitle: 'Cinder Cone & Warm Springs',
    description:
      'Charcoal ash ridges and a steaming mineral basin; favors cinder scrub, ash beetles, resilient pines, ibex, basalt bastions, and beacons.',
    pressuresLabel: 'Ashfall drifts & warm ember gusts',
    comfortBandLabel: 'Water 24–54% · Shelter 28–56% · Mineral Warmth',
    floraSignature: 'Cinder scrub, ash beetles, charred pines & stone ibex',
    droughtThreshold: 20,
    skyTint: '#c9a69d',
    accentHex: '#c27c63',
    isProvisional: true,
  },
  dry_steppe: {
    id: 'dry_steppe',
    name: 'Dry Steppe',
    subtitle: 'Sandstone Mesas & Oasis',
    description:
      'Sunlit ochre terraces around a sunken spring; favors feathergrass, burrowing skinks, palms, palisade camps, and stone observatories.',
    pressuresLabel: 'Sun-baked dry gales & crisp dust haze',
    comfortBandLabel: 'Water 20–48% · Shelter 36–62% · Sunlit Mesas',
    floraSignature: 'Feathergrass, terrace skinks, shore palms & foxes',
    droughtThreshold: 17,
    skyTint: '#e2c99d',
    accentHex: '#c99c58',
    isProvisional: true,
  },
  fungal_hollow: {
    id: 'fungal_hollow',
    name: 'Fungal Hollow',
    subtitle: 'Spore Grotto & Toadstools',
    description:
      'Cool moss-lavender hollow crowned with giant pastel fungi; favors glow ferns, moss newts, lantern boughs, and quiet cloisters.',
    pressuresLabel: 'Twilight spore blooms & damp fog',
    comfortBandLabel: 'Water 58–86% · Shelter 64–90% · Twilight Shade',
    floraSignature: 'Glow ferns, moss newts, lantern boughs & spore caps',
    droughtThreshold: 28,
    skyTint: '#a69cd6',
    accentHex: '#8d7cc4',
    isProvisional: true,
  },
};

export function getBiomeDroughtThreshold(biomeId: BiomeId | null | undefined): number {
  return biomeId ? BIOME_DEFS[biomeId].droughtThreshold : 24;
}

export const PRIMARY_PIVOT_CATALOG: readonly PrimaryPivotDef[] = [
  {
    id: 'temperate_grove',
    name: 'Meadow Spring',
    tagline: 'Balanced Loam & Clover',
    description:
      'Clear spring basin, wildflowers, koi, songbirds, grazing stags, and sunlit timber harvest.',
    biomeId: 'temperate_grove',
    defaultStackId: 'stillwater',
    defaultFoundationId: 'foundation_limestone',
    defaultSoilId: 'soil_loam',
    starterVisualHint: 'Wildflowers, koi, butterflies & meadow stags',
    signatureLandmarkId: 'legacy_windmill_festival',
    accentHex: '#63b384',
    optimalBands: {
      moisture: { min: 46, max: 74 },
      shelter: { min: 50, max: 76 },
      fertility: { min: 52, max: 82 },
    },
  },
  {
    id: 'coastal_marsh',
    name: 'Tidal Lagoon',
    tagline: 'High Moisture & Brine',
    description:
      'Shallow reed flats, shore crabs, wading herons, basking terrapins, and moonlit tide gates.',
    biomeId: 'coastal_marsh',
    defaultStackId: 'stillwater',
    defaultFoundationId: 'foundation_limestone',
    defaultSoilId: 'soil_peat',
    starterVisualHint: 'Water reeds, shore crabs, dragonflies & white herons',
    signatureLandmarkId: 'legacy_tide_gate',
    accentHex: '#4ea7b8',
    optimalBands: {
      moisture: { min: 64, max: 88 },
      shelter: { min: 42, max: 68 },
      fertility: { min: 46, max: 76 },
    },
  },
  {
    id: 'volcanic_ashland',
    name: 'Cinder Caldera',
    tagline: 'Warm Mineral Soil',
    description:
      'Steaming basalt springs, fireweed scrub, ash beetles, ridge falcons, and ancient monoliths.',
    biomeId: 'volcanic_ashland',
    defaultStackId: 'wildfire',
    defaultFoundationId: 'foundation_basalt',
    defaultSoilId: 'soil_mineral_ash',
    starterVisualHint: 'Fireweed scrub, cinder beetles, mason bees & stone ibex',
    signatureLandmarkId: 'legacy_excavation',
    accentHex: '#c27c63',
    optimalBands: {
      moisture: { min: 24, max: 54 },
      shelter: { min: 28, max: 56 },
      fertility: { min: 54, max: 84 },
    },
  },
  {
    id: 'dry_steppe',
    name: 'Sunlit Mesas',
    tagline: 'Crisp Winds & Clear Skies',
    description:
      'Ochre sandstone terraces, oasis water, burrowing skinks, shore palms, and starlit observatories.',
    biomeId: 'dry_steppe',
    defaultStackId: 'wildfire',
    defaultFoundationId: 'foundation_sandstone',
    defaultSoilId: 'soil_loam',
    starterVisualHint: 'Feathergrass, terrace skinks, shore gulls & red foxes',
    signatureLandmarkId: 'legacy_stone_observatory',
    accentHex: '#c99c58',
    optimalBands: {
      moisture: { min: 20, max: 48 },
      shelter: { min: 36, max: 62 },
      fertility: { min: 42, max: 72 },
    },
  },
  {
    id: 'fungal_hollow',
    name: 'Twilight Hollow',
    tagline: 'Sheltered Mist & Spores',
    description:
      'Pastel toadstools, luminous glow ferns, brook newts, dusk moths, and serene temple cloisters.',
    biomeId: 'fungal_hollow',
    defaultStackId: 'stillwater',
    defaultFoundationId: 'foundation_basalt',
    defaultSoilId: 'soil_peat',
    starterVisualHint: 'Glow ferns, brook newts, dusk moths & barn owls',
    signatureLandmarkId: 'legacy_temple',
    accentHex: '#8d7cc4',
    optimalBands: {
      moisture: { min: 58, max: 86 },
      shelter: { min: 64, max: 90 },
      fertility: { min: 54, max: 84 },
    },
  },
];

export const PRIMARY_PIVOTS: Record<PrimaryPivotId, PrimaryPivotDef> = {
  temperate_grove: PRIMARY_PIVOT_CATALOG[0],
  coastal_marsh: PRIMARY_PIVOT_CATALOG[1],
  volcanic_ashland: PRIMARY_PIVOT_CATALOG[2],
  dry_steppe: PRIMARY_PIVOT_CATALOG[3],
  fungal_hollow: PRIMARY_PIVOT_CATALOG[4],
};

export function getPrimaryPivotDef(pivotId: PrimaryPivotId | BiomeId | null | undefined): PrimaryPivotDef {
  if (pivotId && PRIMARY_PIVOTS[pivotId]) return PRIMARY_PIVOTS[pivotId];
  return PRIMARY_PIVOTS.temperate_grove;
}

export const SPECIES_CATALOG: readonly SpeciesDef[] = [
  // ============================================================================
  // TIER 1 SPECIES (Active from 5% -> 28%, unlocks Nurture 1 at 33%)
  // ============================================================================
  // Layer 2 Insects (5%)
  {
    id: 'sp_loam_ant',
    name: 'Meadow Loam Ant',
    category: 'insect',
    tier: 1,
    pivotIds: ['temperate_grove'],
    layerSlot: 2,
    minGrowthPct: 5,
    subLayerLabel: 'Layer 2 · Living Soil',
    hint: 'Patrolling trails near the central earth colony',
    note: 'Small reddish-brown workers aerating soft clover loam.',
    worldAnchor: { x: -0.18, yOffset: 0.14, z: 0.64, radius: 0.72 },
  },
  {
    id: 'sp_peat_ant',
    name: 'Tidal Sand Ant',
    category: 'insect',
    tier: 1,
    pivotIds: ['coastal_marsh'],
    layerSlot: 2,
    minGrowthPct: 5,
    subLayerLabel: 'Layer 2 · Living Soil',
    hint: 'Foraging across warm central shell-sand trails',
    note: 'Quick coastal workers carrying shell crumbs beneath damp peat.',
    worldAnchor: { x: -0.18, yOffset: 0.14, z: 0.64, radius: 0.72 },
  },
  {
    id: 'sp_cinder_ant',
    name: 'Ashland Miner Ant',
    category: 'insect',
    tier: 1,
    pivotIds: ['volcanic_ashland'],
    layerSlot: 2,
    minGrowthPct: 5,
    subLayerLabel: 'Layer 2 · Living Soil',
    hint: 'Carrying warm mineral grains near the earth mound',
    note: 'Heat-tolerant ants nesting beneath porous basalt soil.',
    worldAnchor: { x: -0.18, yOffset: 0.14, z: 0.64, radius: 0.72 },
  },
  {
    id: 'sp_steppe_ant',
    name: 'Steppe Harvester Ant',
    category: 'insect',
    tier: 1,
    pivotIds: ['dry_steppe'],
    layerSlot: 2,
    minGrowthPct: 5,
    subLayerLabel: 'Layer 2 · Living Soil',
    hint: 'Harvesting seeds along the sunlit earth trails',
    note: 'Amber desert workers storing grass seeds deep below the crust.',
    worldAnchor: { x: -0.18, yOffset: 0.14, z: 0.64, radius: 0.72 },
  },
  {
    id: 'sp_spore_ant',
    name: 'Spore Nurse Ant',
    category: 'insect',
    tier: 1,
    pivotIds: ['fungal_hollow'],
    layerSlot: 2,
    minGrowthPct: 5,
    subLayerLabel: 'Layer 2 · Living Soil',
    hint: 'Tending pale brood chambers at the hollow center',
    note: 'Lavender-tinted workers cultivating delicate fungal threads.',
    worldAnchor: { x: -0.18, yOffset: 0.14, z: 0.64, radius: 0.72 },
  },

  // Layer 4 Plants (17%)
  {
    id: 'sp_wildflowers',
    name: 'Meadow Clover & Petals',
    category: 'plant',
    tier: 1,
    pivotIds: ['temperate_grove'],
    layerSlot: 4,
    minGrowthPct: 17,
    subLayerLabel: 'Layer 4 · Ground Flora',
    hint: 'Blooming across the sunny western meadow grass',
    note: 'Buttercup, rose, and periwinkle petals carpeting fresh topsoil.',
    worldAnchor: { x: -1.15, yOffset: 0.22, z: 1.45, radius: 1.15 },
  },
  {
    id: 'sp_water_reeds',
    name: 'Cattails & Water Lotus',
    category: 'plant',
    tier: 1,
    pivotIds: ['coastal_marsh'],
    layerSlot: 4,
    minGrowthPct: 17,
    subLayerLabel: 'Layer 4 · Ground Flora',
    hint: 'Swaying in tall clumps along the spring pond edge',
    note: 'Sturdy marsh reeds anchoring tidal flats with floating lotus pads.',
    worldAnchor: { x: 0.55, yOffset: 0.26, z: 0.95, radius: 1.05 },
  },
  {
    id: 'sp_cinder_scrub',
    name: 'Violet Fireweed Scrub',
    category: 'plant',
    tier: 1,
    pivotIds: ['volcanic_ashland'],
    layerSlot: 4,
    minGrowthPct: 17,
    subLayerLabel: 'Layer 4 · Ground Flora',
    hint: 'Rooted in warm basalt ridges west of the spring',
    note: 'First violet pioneer spires stabilizing fresh volcanic ash.',
    worldAnchor: { x: -2.45, yOffset: 0.24, z: -1.15, radius: 1.15 },
  },
  {
    id: 'sp_steppe_grass',
    name: 'Golden Feathergrass',
    category: 'plant',
    tier: 1,
    pivotIds: ['dry_steppe'],
    layerSlot: 4,
    minGrowthPct: 17,
    subLayerLabel: 'Layer 4 · Ground Flora',
    hint: 'Sun-bleached tufts swaying near the western mesas',
    note: 'Resilient sage and feathergrass catching morning dew in dry winds.',
    worldAnchor: { x: -2.2, yOffset: 0.22, z: 0.95, radius: 1.15 },
  },
  {
    id: 'sp_glow_ferns',
    name: 'Luminous Glow Ferns',
    category: 'plant',
    tier: 1,
    pivotIds: ['fungal_hollow'],
    layerSlot: 4,
    minGrowthPct: 17,
    subLayerLabel: 'Layer 4 · Ground Flora',
    hint: 'Unfurling softly across damp moss clearings',
    note: 'Fronds holding tiny glowing spore-buds inside sheltered shade.',
    worldAnchor: { x: -1.45, yOffset: 0.24, z: 1.55, radius: 1.15 },
  },

  // Layer 5 Creatures (23%)
  {
    id: 'sp_pond_koi',
    name: 'Spring Koi',
    category: 'creature',
    tier: 1,
    pivotIds: ['temperate_grove'],
    layerSlot: 5,
    minGrowthPct: 23,
    subLayerLabel: 'Layer 5 · Pond Life',
    hint: 'Gliding slowly in circles beneath the spring lilypads',
    note: 'Coral and pearl carp thriving in calm freshwater shallows.',
    worldAnchor: { x: 1.48, yOffset: 0.14, z: 0.92, radius: 1.25 },
  },
  {
    id: 'sp_marsh_crab',
    name: 'Tidepool Coral Crab',
    category: 'creature',
    tier: 1,
    pivotIds: ['coastal_marsh'],
    layerSlot: 5,
    minGrowthPct: 23,
    subLayerLabel: 'Layer 5 · Shore Life',
    hint: 'Scuttling over wet sandbars southeast of the pond',
    note: 'Bright coral shell-crabs sharing tidal flats with sea stars.',
    worldAnchor: { x: 2.75, yOffset: 0.14, z: 1.95, radius: 1.05 },
  },
  {
    id: 'sp_ash_beetle',
    name: 'Ember Ridge Beetle',
    category: 'creature',
    tier: 1,
    pivotIds: ['volcanic_ashland'],
    layerSlot: 5,
    minGrowthPct: 23,
    subLayerLabel: 'Layer 5 · Stone Life',
    hint: 'Patrolling dark warm stones near the western crater',
    note: 'Armored mineral beetles warmed by geothermal stone crevices.',
    worldAnchor: { x: -3.65, yOffset: 0.14, z: -0.45, radius: 1.05 },
  },
  {
    id: 'sp_steppe_skink',
    name: 'Collared Terrace Skink',
    category: 'creature',
    tier: 1,
    pivotIds: ['dry_steppe'],
    layerSlot: 5,
    minGrowthPct: 23,
    subLayerLabel: 'Layer 5 · Terrace Life',
    hint: 'Sunning along warm ochre stones near the western bluffs',
    note: 'Nimble desert lizards resting near tussock burrows.',
    worldAnchor: { x: -3.55, yOffset: 0.14, z: -1.15, radius: 1.05 },
  },
  {
    id: 'sp_moss_newt',
    name: 'Amber Brook Newt',
    category: 'creature',
    tier: 1,
    pivotIds: ['fungal_hollow'],
    layerSlot: 5,
    minGrowthPct: 23,
    subLayerLabel: 'Layer 5 · Moss Shallows',
    hint: 'Slipping across damp stones near the mossy pool rim',
    note: 'Gentle amber-bellied amphibians sheltered beneath soft ferns.',
    worldAnchor: { x: 0.68, yOffset: 0.14, z: 0.25, radius: 0.95 },
  },

  // Layer 6 Pollinators / Insects (28%)
  {
    id: 'sp_butterfly',
    name: 'Pastel Meadow Butterfly',
    category: 'insect',
    tier: 1,
    pivotIds: ['temperate_grove'],
    layerSlot: 6,
    minGrowthPct: 28,
    subLayerLabel: 'Layer 6 · Pollinators',
    hint: 'Fluttering gently above open clover near the pond',
    note: 'Soft-winged pollinators drifting calmly across calm meadow air.',
    worldAnchor: { x: 1.5, yOffset: 0.65, z: 0.75, radius: 1.05 },
  },
  {
    id: 'sp_dragonfly',
    name: 'Marsh Teal Dragonfly',
    category: 'insect',
    tier: 1,
    pivotIds: ['coastal_marsh'],
    layerSlot: 6,
    minGrowthPct: 28,
    subLayerLabel: 'Layer 6 · Pollinators',
    hint: 'Skimming swiftly over water reeds and tidal pools',
    note: 'Iridescent marsh flyers hovering above cattail stalks.',
    worldAnchor: { x: 1.5, yOffset: 0.65, z: 0.75, radius: 1.05 },
  },
  {
    id: 'sp_mason_bee',
    name: 'Hardy Stone Mason Bee',
    category: 'insect',
    tier: 1,
    pivotIds: ['volcanic_ashland'],
    layerSlot: 6,
    minGrowthPct: 28,
    subLayerLabel: 'Layer 6 · Pollinators',
    hint: 'Buzzing between violet fireweed blooms and warm stone',
    note: 'Sturdy bees pollinating pioneer scrub even in brisk ember gusts.',
    worldAnchor: { x: -1.1, yOffset: 0.62, z: 0.25, radius: 1.05 },
  },
  {
    id: 'sp_hoverfly',
    name: 'Steppe Hoverfly',
    category: 'insect',
    tier: 1,
    pivotIds: ['dry_steppe'],
    layerSlot: 6,
    minGrowthPct: 28,
    subLayerLabel: 'Layer 6 · Pollinators',
    hint: 'Darting above windswept tussocks and oasis reeds',
    note: 'Quick sunlit flyers riding dry canyon breezes between blooms.',
    worldAnchor: { x: -1.1, yOffset: 0.62, z: 0.25, radius: 1.05 },
  },
  {
    id: 'sp_glow_moth',
    name: 'Twilight Glow Moth',
    category: 'insect',
    tier: 1,
    pivotIds: ['fungal_hollow'],
    layerSlot: 6,
    minGrowthPct: 28,
    subLayerLabel: 'Layer 6 · Pollinators',
    hint: 'Drifting near misty toadstools and glowing fern fronds',
    note: 'Softly luminescent pollinators guiding spore blooms after dusk.',
    worldAnchor: { x: 1.5, yOffset: 0.65, z: 0.75, radius: 1.05 },
  },

  // ============================================================================
  // TIER 2 SPECIES (Unlocked via Nurture 1 at 33%, active 33% -> 54%, gates 66%)
  // ============================================================================
  // Layer 7 Trees (33%)
  {
    id: 'sp_blossom_tree',
    name: 'Blossom Broadleaf Oak',
    category: 'plant',
    tier: 2,
    pivotIds: ['temperate_grove'],
    layerSlot: 7,
    minGrowthPct: 33,
    subLayerLabel: 'Layer 7 · Canopy Trees',
    hint: 'Spreading pastel blossom crowns along the northeast grove',
    note: 'Flowering canopies giving shade to songbirds and woodland deer.',
    worldAnchor: { x: 3.45, yOffset: 1.1, z: -3.45, radius: 1.15 },
  },
  {
    id: 'sp_wetland_pine',
    name: 'Waterside Marsh Pine',
    category: 'plant',
    tier: 2,
    pivotIds: ['coastal_marsh'],
    layerSlot: 7,
    minGrowthPct: 33,
    subLayerLabel: 'Layer 7 · Canopy Trees',
    hint: 'Tall layered evergreens standing over the northern ridge',
    note: 'Salt-tolerant coastal trees offering high lookouts for herons.',
    worldAnchor: { x: 0.75, yOffset: 1.15, z: -3.95, radius: 1.15 },
  },
  {
    id: 'sp_charred_pine',
    name: 'Fire-Resilient Pine',
    category: 'plant',
    tier: 2,
    pivotIds: ['volcanic_ashland'],
    layerSlot: 7,
    minGrowthPct: 33,
    subLayerLabel: 'Layer 7 · Canopy Trees',
    hint: 'Thick-barked conifers crowning the dark outer ridges',
    note: 'Heat-hardened pines protecting young seedlings beneath steep rock.',
    worldAnchor: { x: 0.75, yOffset: 1.15, z: -3.95, radius: 1.15 },
  },
  {
    id: 'sp_shore_palm',
    name: 'Wind-Bent Steppe Palm',
    category: 'plant',
    tier: 2,
    pivotIds: ['dry_steppe'],
    layerSlot: 7,
    minGrowthPct: 33,
    subLayerLabel: 'Layer 7 · Canopy Trees',
    hint: 'Curved leaning trunks swaying near the southern terrace cliff',
    note: 'Flexible trunks bending cleanly with canyon gusts.',
    worldAnchor: { x: -1.65, yOffset: 1.1, z: 4.75, radius: 1.15 },
  },
  {
    id: 'sp_lantern_cypress',
    name: 'Moss Spire Cypress',
    category: 'plant',
    tier: 2,
    pivotIds: ['fungal_hollow'],
    layerSlot: 7,
    minGrowthPct: 33,
    subLayerLabel: 'Layer 7 · Canopy Trees',
    hint: 'Slender cypress spires glowing gently along the northwest ridge',
    note: 'Quiet spire boughs cradling luminous twilight spore-orbs.',
    worldAnchor: { x: -2.15, yOffset: 1.1, z: -4.45, radius: 1.15 },
  },

  // Layer 7 Birds (33%)
  {
    id: 'sp_songbird',
    name: 'Meadow Songbird',
    category: 'creature',
    tier: 2,
    pivotIds: ['temperate_grove'],
    layerSlot: 7,
    minGrowthPct: 33,
    subLayerLabel: 'Layer 7 · Island Birds',
    hint: 'Perched atop blossom boughs and wheeling overhead',
    note: 'Cheerful blue and amber songbirds nesting in fresh blossom trees.',
    worldAnchor: { x: -1.65, yOffset: 1.38, z: 4.75, radius: 1.0 },
  },
  {
    id: 'sp_white_heron',
    name: 'Wading White Heron',
    category: 'creature',
    tier: 2,
    pivotIds: ['coastal_marsh'],
    layerSlot: 7,
    minGrowthPct: 33,
    subLayerLabel: 'Layer 7 · Island Birds',
    hint: 'Standing poised along the quiet western pond margin',
    note: 'Long-legged marsh birds watching patiently over tidal crabs.',
    worldAnchor: { x: 0.72, yOffset: 0.35, z: 1.15, radius: 0.85 },
  },
  {
    id: 'sp_ridge_falcon',
    name: 'Cinder Ridge Falcon',
    category: 'creature',
    tier: 2,
    pivotIds: ['volcanic_ashland'],
    layerSlot: 7,
    minGrowthPct: 33,
    subLayerLabel: 'Layer 7 · Island Birds',
    hint: 'Roosting on high pine tips near the western cliff edge',
    note: 'Sharp-eyed ridge flyers riding warm thermal updrafts.',
    worldAnchor: { x: -5.55, yOffset: 1.84, z: 0.45, radius: 1.05 },
  },
  {
    id: 'sp_sea_gull',
    name: 'White Sea Gull',
    category: 'creature',
    tier: 2,
    pivotIds: ['dry_steppe'],
    layerSlot: 7,
    minGrowthPct: 33,
    subLayerLabel: 'Layer 7 · Island Birds',
    hint: 'Resting atop coastal palm crowns above the cliff',
    note: 'Crisp white gliders banking smoothly across sunny updrafts.',
    worldAnchor: { x: 5.15, yOffset: 1.25, z: -1.75, radius: 1.05 },
  },
  {
    id: 'sp_barn_owl',
    name: 'Twilight Barn Owl',
    category: 'creature',
    tier: 2,
    pivotIds: ['fungal_hollow'],
    layerSlot: 7,
    minGrowthPct: 33,
    subLayerLabel: 'Layer 7 · Island Birds',
    hint: 'Watching calmly from high eastern cypress boughs',
    note: 'Cream-feathered owls keeping silent watch over spore clearings.',
    worldAnchor: { x: 5.15, yOffset: 1.65, z: -1.75, radius: 1.05 },
  },

  // Layer 8 Larger Fauna (44%)
  {
    id: 'sp_meadow_stag',
    name: 'Grazing Meadow Stag',
    category: 'creature',
    tier: 2,
    pivotIds: ['temperate_grove', 'fungal_hollow'],
    layerSlot: 8,
    minGrowthPct: 44,
    subLayerLabel: 'Layer 8 · Anchor Fauna',
    hint: 'Browsing calmly across the eastern meadow glade',
    note: 'Gentle antlered deer signaling a lush balanced grove.',
    worldAnchor: { x: 2.35, yOffset: 0.42, z: -0.85, radius: 0.95 },
  },
  {
    id: 'sp_marsh_terrapin',
    name: 'Basking Marsh Terrapin',
    category: 'creature',
    tier: 2,
    pivotIds: ['coastal_marsh'],
    layerSlot: 8,
    minGrowthPct: 44,
    subLayerLabel: 'Layer 8 · Anchor Fauna',
    hint: 'Resting along warm reed banks east of the pool',
    note: 'Smooth green-shelled turtles thriving in quiet shallows.',
    worldAnchor: { x: 2.85, yOffset: 0.2, z: 1.35, radius: 0.95 },
  },
  {
    id: 'sp_stone_ibex',
    name: 'Highland Stone Ibex',
    category: 'creature',
    tier: 2,
    pivotIds: ['volcanic_ashland'],
    layerSlot: 8,
    minGrowthPct: 44,
    subLayerLabel: 'Layer 8 · Anchor Fauna',
    hint: 'Perched atop the rocky northwestern stone cairn',
    note: 'Curved-horn climbers sure-footed across rugged ash ridges.',
    worldAnchor: { x: -4.95, yOffset: 0.48, z: -2.15, radius: 1.0 },
  },
  {
    id: 'sp_woodland_fox',
    name: 'Woodland Red Fox',
    category: 'creature',
    tier: 2,
    pivotIds: ['dry_steppe'],
    layerSlot: 8,
    minGrowthPct: 44,
    subLayerLabel: 'Layer 8 · Anchor Fauna',
    hint: 'Trotting lightly along the eastern sandstone glade',
    note: 'Rust-coated foragers thriving across breezy sunlit terraces.',
    worldAnchor: { x: 2.55, yOffset: 0.3, z: -0.62, radius: 0.95 },
  },

  // ============================================================================
  // TIER 3 SPECIES (Unlocked via Nurture 2 at 66%, active 66% -> 78%, gates 100%)
  // ============================================================================
  // Layer 9A Settlement Pollinators & Cultivated Herbs (66%)
  {
    id: 'sp_orchard_honeybee',
    name: 'Village Orchard Honeybee',
    category: 'insect',
    tier: 3,
    pivotIds: ['temperate_grove', 'coastal_marsh', 'volcanic_ashland', 'dry_steppe', 'fungal_hollow'],
    layerSlot: 9,
    minGrowthPct: 66,
    subLayerLabel: 'Layer 9A · Village Craft & Gardens',
    hint: 'Hovering softly around the warm crossroads lantern & planters',
    note: 'Domesticated hive bees tending hearthside herb boxes and blooms.',
    worldAnchor: { x: -0.06, yOffset: 0.56, z: -0.26, radius: 0.85 },
  },
  {
    id: 'sp_hearth_thyme',
    name: 'Cultivated Hearth Thyme',
    category: 'plant',
    tier: 3,
    pivotIds: ['temperate_grove', 'coastal_marsh', 'volcanic_ashland', 'dry_steppe', 'fungal_hollow'],
    layerSlot: 9,
    minGrowthPct: 66,
    subLayerLabel: 'Layer 9A · Village Craft & Gardens',
    hint: 'Tucked into timber planter borders around the village plaza',
    note: 'Fragrant culinary and medicinal herbs tended beside stone paths.',
    worldAnchor: { x: -0.92, yOffset: 0.22, z: -0.35, radius: 0.85 },
  },

  // Layer 9B Village Companions (78%)
  {
    id: 'sp_roof_finch',
    name: 'Lantern Finches',
    category: 'creature',
    tier: 3,
    pivotIds: ['temperate_grove', 'coastal_marsh', 'volcanic_ashland', 'dry_steppe', 'fungal_hollow'],
    layerSlot: 9,
    minGrowthPct: 78,
    subLayerLabel: 'Layer 9B · Settlement Companions',
    hint: 'Perched beside the welcoming commons lantern post',
    note: 'Gentle village sparrows keeping friendly company near footpaths.',
    worldAnchor: { x: -0.1, yOffset: 0.72, z: -0.26, radius: 0.85 },
  },
];

export function isSpeciesActiveOnIsland(
  species: SpeciesDef,
  pivotId: PrimaryPivotId,
  unlockedLayer: LayerSlot,
  growthPoints: number,
): boolean {
  if (!species.pivotIds.includes(pivotId)) return false;
  if (species.layerSlot > unlockedLayer) return false;
  if (growthPoints + 1e-6 < species.minGrowthPct) return false;
  return true;
}

export function getActiveSpeciesForIsland(
  pivotId: PrimaryPivotId,
  unlockedLayer: LayerSlot,
  growthPoints: number,
): SpeciesDef[] {
  return SPECIES_CATALOG.filter((sp) =>
    isSpeciesActiveOnIsland(sp, pivotId, unlockedLayer, growthPoints),
  );
}

export function getRequiredTierSpecies(
  pivotId: PrimaryPivotId,
  tier: 1 | 2 | 3,
): SpeciesDef[] {
  return SPECIES_CATALOG.filter(
    (sp) => sp.tier === tier && sp.pivotIds.includes(pivotId),
  );
}

export function getCurrentNurtureTierTarget(nurtureStage: NurtureStage): 1 | 2 | 3 | null {
  if (nurtureStage === 0) return 1;
  if (nurtureStage === 1) return 2;
  if (nurtureStage === 2) return 3;
  return null;
}

export function getSubLayerSummaryLabel(
  nurtureStage: NurtureStage,
  unlockedLayer: LayerSlot,
  growthPct: number,
): string {
  if (nurtureStage >= 3 || unlockedLayer >= 10) {
    return 'Layer 10 · Unique Landmark';
  }
  if (nurtureStage === 2 || unlockedLayer >= 9) {
    return growthPct >= 78
      ? 'Tier 3 · Village Companions'
      : 'Tier 3 · Structures & Gardens';
  }
  if (nurtureStage === 1 || unlockedLayer >= 7) {
    if (growthPct >= PRIMAL_SETTLEMENT_GROWTH_PCT) {
      return 'Tier 2 · Primal Villagers';
    }
    if (unlockedLayer >= 8 || growthPct >= 44) {
      return 'Tier 2 · Anchor Fauna';
    }
    return 'Tier 2 · Canopy & Birds';
  }
  return `Tier 1 · ${LAYER_SLOTS[unlockedLayer - 1]?.name ?? 'Foundation'}`;
}

export const LAYER_CATALOG: readonly LayerOptionDef[] = [
  // SLOT 1: FOUNDATION (3 distinct bedrock choices)
  {
    id: 'foundation_basalt',
    slot: 1,
    stack: 'shared',
    allowedBiomes: 'all',
    conditionPreference: { idealMoisture: 50, idealShelter: 52, idealFertility: 64 },
    title: 'Basalt Core',
    identityTag: 'Volcanic Bedrock',
    subtitle: 'Dark hexagonal volcanic columns rich in trace earth minerals',
    ecologyNote: 'Dense dark stone holds gentle warmth and mineral fertility.',
    enablesNote: 'Tints cliffs slate-charcoal and supports lush or ashland roots.',
    leansToward: 'Mineral richness · Volcanic Ashland or Temperate Grove',
    visualModuleId: 'foundation_basalt',
    techEra: 'natural',
  },
  {
    id: 'foundation_limestone',
    slot: 1,
    stack: 'shared',
    allowedBiomes: 'all',
    conditionPreference: { idealMoisture: 72, idealShelter: 58, idealFertility: 54 },
    title: 'Tidal Limestone Shelf',
    identityTag: 'Porous Reef Stone',
    subtitle: 'Pale weathered coral-limestone ledges veined with cool water pockets',
    ecologyNote: 'Porous reef strata cradle dampness and soften shoreline ledges.',
    enablesNote: 'Tints cliffs pale silver-cream and nourishes damp spring basins.',
    leansToward: 'Cool moisture retention · Coastal Marsh or Fungal Hollow',
    visualModuleId: 'foundation_limestone',
    techEra: 'natural',
  },
  {
    id: 'foundation_sandstone',
    slot: 1,
    stack: 'shared',
    allowedBiomes: 'all',
    conditionPreference: { idealMoisture: 36, idealShelter: 56, idealFertility: 46 },
    title: 'Ochre Sandstone Table',
    identityTag: 'Sunlit Strata',
    subtitle: 'Warm layered sandstone slabs stepped gently against brisk winds',
    ecologyNote: 'Drains rain cleanly while sheltering deep pioneer taproots.',
    enablesNote: 'Tints cliffs warm sandstone and frames breezy terraced meadows.',
    leansToward: 'Swift drainage & warmth · Dry Steppe or Temperate Grove',
    visualModuleId: 'foundation_sandstone',
    techEra: 'natural',
  },

  // SLOT 2: LIVING SOIL (3 distinct soil mantle choices)
  {
    id: 'soil_loam',
    slot: 2,
    stack: 'shared',
    allowedBiomes: 'all',
    requiresAny: ['foundation_basalt', 'foundation_limestone', 'foundation_sandstone'],
    conditionPreference: { idealMoisture: 58, idealShelter: 64, idealFertility: 62 },
    title: 'Living Moss & Loam',
    identityTag: 'Verdant Humus',
    subtitle: 'Soft forest humus, moss cushions, and tender green shoots',
    ecologyNote: 'Balanced woodland loam cushions moisture and welcomes delicate roots.',
    enablesNote: 'Sets lush meadow turf and leans gently toward groves or hollows.',
    leansToward: 'Balanced moisture & shelter · Groves, Blooms & Songbirds',
    visualModuleId: 'soil_loam',
    techEra: 'natural',
  },
  {
    id: 'soil_peat',
    slot: 2,
    stack: 'shared',
    allowedBiomes: 'all',
    requiresAny: ['foundation_basalt', 'foundation_limestone', 'foundation_sandstone'],
    conditionPreference: { idealMoisture: 76, idealShelter: 54, idealFertility: 54 },
    title: 'Tidal Silt & Peat',
    identityTag: 'Dewy Marsh Sponge',
    subtitle: 'Shell-flecked silt, cool peat cushions, and supple sedge sprouts',
    ecologyNote: 'Spongy shoreline peat holds standing dew and buffers dry spells.',
    enablesNote: 'Cools topsoil and favors marshes, reed banks, and tidepool life.',
    leansToward: 'High dampness · Coastal Marsh, Reeds & Wading Herons',
    visualModuleId: 'soil_peat',
    techEra: 'natural',
  },
  {
    id: 'soil_mineral_ash',
    slot: 2,
    stack: 'shared',
    allowedBiomes: 'all',
    requiresAny: ['foundation_basalt', 'foundation_limestone', 'foundation_sandstone'],
    conditionPreference: { idealMoisture: 38, idealShelter: 44, idealFertility: 64 },
    title: 'Warm Mineral Ash-Mold',
    identityTag: 'Sun-Warmed Loam',
    subtitle: 'Gritty mineral ash bound by golden lichen crusts and dryland shoots',
    ecologyNote: 'Porous mineral grit channels trace nutrients straight to hardy pioneers.',
    enablesNote: 'Warms ground tone and favors ash ridges, steppe tufts, and pines.',
    leansToward: 'Mineral vigor & airflow · Volcanic Ashland or Dry Steppe',
    visualModuleId: 'soil_mineral_ash',
    techEra: 'natural',
  },

  // SLOT 3: PROVISIONAL BIOME FORKS (5 Biomes)
  {
    id: 'biome_temperate_grove',
    slot: 3,
    stack: 'shared',
    allowedBiomes: ['temperate_grove'],
    biomeForkId: 'temperate_grove',
    requiresAny: ['soil_loam', 'soil_peat', 'soil_mineral_ash'],
    conditionPreference: { idealMoisture: 60, idealShelter: 64, idealFertility: 62 },
    title: 'Temperate Grove Basin',
    identityTag: 'Spring & Meadow',
    subtitle: 'Freshwater spring pond, mossy stream, and soft waterfall',
    ecologyNote: 'Warm damp shelter forms a balanced inland grove.',
    enablesNote: 'Unlocks meadow blooms, koi, songbirds, deer, and garden halls.',
    leansToward: 'Even moisture & calm cover · Wildflowers & Blossom Canopies',
    visualModuleId: 'biome_temperate_grove',
    techEra: 'natural',
    isProvisional: true,
  },
  {
    id: 'biome_coastal_marsh',
    slot: 3,
    stack: 'shared',
    allowedBiomes: ['coastal_marsh'],
    biomeForkId: 'coastal_marsh',
    requiresAny: ['soil_loam', 'soil_peat', 'soil_mineral_ash'],
    conditionPreference: { idealMoisture: 80, idealShelter: 50, idealFertility: 50 },
    title: 'Coastal Marsh Flats',
    identityTag: 'Tidal Lagoon',
    subtitle: 'Shell-sand apron, turquoise tidal lagoon, and driftwood',
    ecologyNote: 'High moisture floods the basin into sheltered tidal flats.',
    enablesNote: 'Unlocks marsh reeds, crabs, herons, terrapins, and stilt docks.',
    leansToward: 'High moisture · Tidal Flora, Sea Life & Reed Piers',
    visualModuleId: 'biome_coastal_marsh',
    techEra: 'natural',
    isProvisional: true,
  },
  {
    id: 'biome_volcanic_ashland',
    slot: 3,
    stack: 'shared',
    allowedBiomes: ['volcanic_ashland'],
    biomeForkId: 'volcanic_ashland',
    requiresAny: ['soil_loam', 'soil_peat', 'soil_mineral_ash'],
    conditionPreference: { idealMoisture: 36, idealShelter: 34, idealFertility: 65 },
    title: 'Volcanic Ashland Ridge',
    identityTag: 'Mineral Caldera',
    subtitle: 'Smoldering cinder vent, obsidian crags, and warm mineral spring',
    ecologyNote: 'Mineral-rich stone and open breezes awaken an ashland ridge.',
    enablesNote: 'Unlocks fireweed, ash beetles, resilient pines, ibex, and stone crofts.',
    leansToward: 'High mineral fertility · Pioneer Scrub & Ridge Wildlife',
    visualModuleId: 'biome_volcanic_ashland',
    techEra: 'natural',
    isProvisional: true,
  },
  {
    id: 'biome_dry_steppe',
    slot: 3,
    stack: 'shared',
    allowedBiomes: ['dry_steppe'],
    biomeForkId: 'dry_steppe',
    requiresAny: ['soil_loam', 'soil_peat', 'soil_mineral_ash'],
    conditionPreference: { idealMoisture: 28, idealShelter: 44, idealFertility: 38 },
    title: 'Dry Steppe Mesas',
    identityTag: 'Sunlit Terraces',
    subtitle: 'Stepped ochre sandstone ledges around a sunken spring oasis',
    ecologyNote: 'Sun-baked dry air shapes wind-carved steppe terraces.',
    enablesNote: 'Unlocks feathergrass, skinks, wind-bent palms, foxes, and camps.',
    leansToward: 'Low moisture & open air · Steppe Tussocks & Mesa Trails',
    visualModuleId: 'biome_dry_steppe',
    techEra: 'natural',
    isProvisional: true,
  },
  {
    id: 'biome_fungal_hollow',
    slot: 3,
    stack: 'shared',
    allowedBiomes: ['fungal_hollow'],
    biomeForkId: 'fungal_hollow',
    requiresAny: ['soil_loam', 'soil_peat', 'soil_mineral_ash'],
    conditionPreference: { idealMoisture: 70, idealShelter: 78, idealFertility: 72 },
    title: 'Fungal Hollow Grotto',
    identityTag: 'Spore Sanctuary',
    subtitle: 'Giant pastel toadstools, sunken tarn, and drifting twilight spores',
    ecologyNote: 'Deep shelter and damp fertile soil foster a glowing fungal canopy.',
    enablesNote: 'Unlocks shade ferns, newts, glow-moths, owls, and quiet cloisters.',
    leansToward: 'Deep shelter & damp shade · Twilight Moths & Owls',
    visualModuleId: 'biome_fungal_hollow',
    techEra: 'natural',
    isProvisional: true,
  },

  // SLOT 4: PLANT
  {
    id: 'plant_wildflowers',
    slot: 4,
    stack: 'stillwater',
    allowedBiomes: ['temperate_grove', 'coastal_marsh', 'dry_steppe'],
    requiresAny: ['biome_temperate_grove', 'biome_coastal_marsh', 'biome_dry_steppe'],
    conditionPreference: { idealMoisture: 58, idealShelter: 60 },
    title: 'Pastel Wildflowers',
    identityTag: 'Nectar Meadow',
    subtitle: 'Clover blooms, buttercups, and dense meadow turf',
    ecologyNote: 'Thick nectar mats stabilize topsoil against washouts.',
    enablesNote: 'Draws pastel butterflies and pond koi.',
    leansToward: 'Flowering pollinators & sunlit meadow songbirds',
    visualModuleId: 'plant_wildflowers',
    techEra: 'natural',
  },
  {
    id: 'plant_water_reeds',
    slot: 4,
    stack: 'stillwater',
    allowedBiomes: ['coastal_marsh', 'temperate_grove', 'fungal_hollow'],
    requiresAny: ['biome_coastal_marsh', 'biome_temperate_grove', 'biome_fungal_hollow'],
    conditionPreference: { idealMoisture: 76, idealFertility: 55 },
    title: 'Marsh Reeds & Lotus',
    identityTag: 'Shoreline Nursery',
    subtitle: 'Swaying cattails and broadleaf shore plants',
    ecologyNote: 'Submerged root tangles shelter tidal nurseries.',
    enablesNote: 'Supports tidepool crabs, snails, and marsh dragonflies.',
    leansToward: 'Water-edge fauna, wading herons & reed docks',
    visualModuleId: 'plant_water_reeds',
    techEra: 'natural',
  },
  {
    id: 'plant_glow_ferns',
    slot: 4,
    stack: 'stillwater',
    allowedBiomes: ['fungal_hollow', 'temperate_grove', 'volcanic_ashland'],
    requiresAny: ['biome_fungal_hollow', 'biome_temperate_grove', 'biome_volcanic_ashland'],
    conditionPreference: { idealShelter: 72, idealMoisture: 66 },
    title: 'Shade Ferns & Moss Cushions',
    identityTag: 'Dusk Understory',
    subtitle: 'Layered bracken fronds beneath sheltered canopies',
    ecologyNote: 'Retains cool moisture beneath toadstools and crags.',
    enablesNote: 'Sustains luminous newts and twilight moths.',
    leansToward: 'Cool sheltered amphibians, moths & night-roosting owls',
    visualModuleId: 'plant_glow_ferns',
    techEra: 'natural',
  },
  {
    id: 'plant_cinder_scrub',
    slot: 4,
    stack: 'wildfire',
    allowedBiomes: ['volcanic_ashland', 'dry_steppe', 'temperate_grove'],
    requiresAny: ['biome_volcanic_ashland', 'biome_dry_steppe', 'biome_temperate_grove'],
    conditionPreference: { idealFertility: 60, idealShelter: 38 },
    title: 'Fireweed & Cinder Scrub',
    identityTag: 'Mineral Pioneer',
    subtitle: 'Hardy violet spires sprouting first after disturbance',
    ecologyNote: 'Deep pioneer roots bind loose volcanic ash and scorched earth.',
    enablesNote: 'Feeds ash beetles and resilient orchard bees.',
    leansToward: 'Hardy ridge insects, fire pines & mountain ibex',
    visualModuleId: 'plant_cinder_scrub',
    techEra: 'natural',
  },
  {
    id: 'plant_steppe_grass',
    slot: 4,
    stack: 'wildfire',
    allowedBiomes: ['dry_steppe', 'coastal_marsh', 'temperate_grove'],
    requiresAny: ['biome_dry_steppe', 'biome_coastal_marsh', 'biome_temperate_grove'],
    conditionPreference: { idealMoisture: 36, idealShelter: 48 },
    title: 'Feathergrass & Salt Sage',
    identityTag: 'Wind-Swept Tussocks',
    subtitle: 'Windswept golden tussocks built for dry gusts',
    ecologyNote: 'Tough blades trap drifting dust and morning dew.',
    enablesNote: 'Shelters terrace skinks and steppe hoverflies.',
    leansToward: 'Burrowing skinks, coastal palms & wide-ranging foxes',
    visualModuleId: 'plant_steppe_grass',
    techEra: 'natural',
  },
  {
    id: 'plant_spore_caps',
    slot: 4,
    stack: 'wildfire',
    allowedBiomes: ['fungal_hollow', 'volcanic_ashland'],
    requiresAny: ['biome_fungal_hollow', 'biome_volcanic_ashland'],
    conditionPreference: { idealMoisture: 62, idealFertility: 66 },
    title: 'Shelf Fungi & Puffballs',
    identityTag: 'Mineral Decomposer',
    subtitle: 'Clustered spore-caps breaking down charred wood',
    ecologyNote: 'Rapid decomposers recycle mineral ash into rich soil.',
    enablesNote: 'Feeds cinder beetles and lantern midges.',
    leansToward: 'Glow-rich soil, nocturnal insects & ridge roosts',
    visualModuleId: 'plant_spore_caps',
    techEra: 'natural',
  },

  // SLOT 5: SMALL LIFE
  {
    id: 'small_pond_koi',
    slot: 5,
    stack: 'stillwater',
    allowedBiomes: ['temperate_grove', 'coastal_marsh'],
    requiresAny: ['plant_wildflowers', 'plant_water_reeds', 'plant_glow_ferns'],
    conditionPreference: { idealMoisture: 64, idealShelter: 60 },
    title: 'Spring Koi & Pond Snails',
    identityTag: 'Freshwater Shallows',
    subtitle: 'Pastel fish circling beneath calm lilypads',
    ecologyNote: 'Clean shaded spring water sustains gentle freshwater fish.',
    enablesNote: 'Attracts herons and meadow songbirds.',
    leansToward: 'Calm water reflections, butterflies & songbirds',
    visualModuleId: 'small_pond_koi',
    techEra: 'natural',
  },
  {
    id: 'small_marsh_crabs',
    slot: 5,
    stack: 'stillwater',
    allowedBiomes: ['coastal_marsh', 'dry_steppe'],
    requiresAny: ['plant_water_reeds', 'plant_wildflowers'],
    conditionPreference: { idealMoisture: 74, idealShelter: 52 },
    title: 'Tidepool Crabs & Sea Stars',
    identityTag: 'Tidal Bank Life',
    subtitle: 'Coral crabs scuttling beside shallow starfish',
    ecologyNote: 'Reed banks enrich tidal flats for bottom dwellers.',
    enablesNote: 'Supports wading herons and marsh terrapins.',
    leansToward: 'Dragonflies, wetland pines & basking terrapins',
    visualModuleId: 'small_marsh_crabs',
    techEra: 'natural',
  },
  {
    id: 'small_moss_newts',
    slot: 5,
    stack: 'stillwater',
    allowedBiomes: ['fungal_hollow', 'temperate_grove', 'volcanic_ashland'],
    requiresAny: ['plant_glow_ferns', 'plant_water_reeds', 'plant_wildflowers'],
    conditionPreference: { idealShelter: 68, idealMoisture: 66 },
    title: 'Brook Newts & Moss Beetles',
    identityTag: 'Damp Stone Dwellers',
    subtitle: 'Amber-bellied newts slipping between cool stones',
    ecologyNote: 'Moist fern shelter protects delicate amphibians.',
    enablesNote: 'Pairs with glow-moths and forest owls.',
    leansToward: 'Twilight pollinators, moss cypress & watchful owls',
    visualModuleId: 'small_moss_newts',
    techEra: 'natural',
  },
  {
    id: 'small_ash_beetles',
    slot: 5,
    stack: 'wildfire',
    allowedBiomes: ['volcanic_ashland', 'dry_steppe', 'fungal_hollow'],
    requiresAny: ['plant_cinder_scrub', 'plant_spore_caps', 'plant_steppe_grass'],
    conditionPreference: { idealFertility: 58, idealMoisture: 40 },
    title: 'Cinder Beetles & Warm Skinks',
    identityTag: 'Sun-Warmed Stones',
    subtitle: 'Quick sun-basking lizards and dark mineral beetles',
    ecologyNote: 'Pioneer scrub harbors hardy insects among warm stones.',
    enablesNote: 'Feeds hardy bees, ash falcons, and ibex.',
    leansToward: 'Mason bees, fire-resilient pines & highland ibex',
    visualModuleId: 'small_ash_beetles',
    techEra: 'natural',
  },
  {
    id: 'small_steppe_skinks',
    slot: 5,
    stack: 'wildfire',
    allowedBiomes: ['dry_steppe', 'coastal_marsh', 'temperate_grove'],
    requiresAny: ['plant_steppe_grass', 'plant_cinder_scrub'],
    conditionPreference: { idealMoisture: 42, idealShelter: 46 },
    title: 'Terrace Skinks & Shore Crabs',
    identityTag: 'Breezy Burrows',
    subtitle: 'Agile burrowers darting across sunlit sandstone',
    ecologyNote: 'Tussock roots form cool burrows under dry winds.',
    enablesNote: 'Attracts hovering midges and steppe hawks.',
    leansToward: 'Hoverflies, wind-bent palms & roaming woodland foxes',
    visualModuleId: 'small_steppe_skinks',
    techEra: 'natural',
  },

  // SLOT 6: POLLINATOR
  {
    id: 'poll_butterflies',
    slot: 6,
    stack: 'stillwater',
    allowedBiomes: ['temperate_grove', 'dry_steppe'],
    requiresAny: ['small_pond_koi', 'small_moss_newts', 'small_marsh_crabs'],
    conditionPreference: { idealShelter: 62, idealMoisture: 56 },
    title: 'Pastel Butterflies',
    identityTag: 'Sunlit Pollinators',
    subtitle: 'Bright wings drifting between meadow petals',
    ecologyNote: 'Calm air lets broad-winged butterflies thrive.',
    enablesNote: 'Pollinates blossom trees and draws songbirds.',
    leansToward: 'Blossom Grove & Songbirds at Layer 7',
    visualModuleId: 'poll_butterflies',
    techEra: 'natural',
  },
  {
    id: 'poll_dragonflies',
    slot: 6,
    stack: 'stillwater',
    allowedBiomes: ['coastal_marsh', 'temperate_grove'],
    requiresAny: ['small_marsh_crabs', 'small_pond_koi'],
    conditionPreference: { idealMoisture: 74, idealShelter: 55 },
    title: 'Marsh Dragonflies',
    identityTag: 'Pond Skimmers',
    subtitle: 'Teal skimmers patrolling over reeds and pools',
    ecologyNote: 'Still water reeds anchor dragonfly nymphs.',
    enablesNote: 'Supports wading herons and marsh life.',
    leansToward: 'Wetland Pines & White Herons at Layer 7',
    visualModuleId: 'poll_dragonflies',
    techEra: 'natural',
  },
  {
    id: 'poll_glow_moths',
    slot: 6,
    stack: 'stillwater',
    allowedBiomes: ['fungal_hollow', 'volcanic_ashland', 'coastal_marsh'],
    requiresAny: ['small_moss_newts', 'small_pond_koi', 'small_marsh_crabs'],
    conditionPreference: { idealShelter: 70, idealMoisture: 64 },
    title: 'Dusk Moths & Fireflies',
    identityTag: 'Twilight Glow',
    subtitle: 'Warm glowing pollinators rising at twilight',
    ecologyNote: 'Sheltered hollows glow softly after sunset.',
    enablesNote: 'Pollinates moss cypress and draws night owls.',
    leansToward: 'Moss Cypress & Barn Owls at Layer 7',
    visualModuleId: 'poll_glow_moths',
    techEra: 'natural',
  },
  {
    id: 'poll_mason_bees',
    slot: 6,
    stack: 'wildfire',
    allowedBiomes: ['volcanic_ashland', 'temperate_grove', 'dry_steppe'],
    requiresAny: ['small_ash_beetles', 'small_steppe_skinks'],
    conditionPreference: { idealFertility: 56, idealShelter: 46 },
    title: 'Hardy Mason Bees',
    identityTag: 'Stone-Nesting Bees',
    subtitle: 'Sturdy bees nesting inside stone cracks and scrub',
    ecologyNote: 'Wind-tolerant bees pollinate fireweed even in gusts.',
    enablesNote: 'Supports resilient pines and orchard falcons.',
    leansToward: 'Fire-Resilient Pines & Falcons at Layer 7',
    visualModuleId: 'poll_mason_bees',
    techEra: 'natural',
  },
  {
    id: 'poll_wind_midges',
    slot: 6,
    stack: 'wildfire',
    allowedBiomes: ['dry_steppe', 'coastal_marsh', 'fungal_hollow'],
    requiresAny: ['small_steppe_skinks', 'small_ash_beetles'],
    conditionPreference: { idealMoisture: 52, idealShelter: 42 },
    title: 'Hoverflies & Lantern Midges',
    identityTag: 'Gale Flyers',
    subtitle: 'Swift flyers darting through gusts and spore haze',
    ecologyNote: 'Rapid lifecycles rebound quickly after disturbance.',
    enablesNote: 'Sustains gulls, hawks, and cliff roosts.',
    leansToward: 'Wind-Bent Palms & Sea Gulls at Layer 7',
    visualModuleId: 'poll_wind_midges',
    techEra: 'natural',
  },

  // SLOT 7: BIRD & TREE-LIFE
  {
    id: 'tree_grove_songbirds',
    slot: 7,
    stack: 'stillwater',
    allowedBiomes: ['temperate_grove', 'fungal_hollow', 'dry_steppe'],
    requiresAny: ['poll_butterflies', 'poll_glow_moths'],
    conditionPreference: { idealShelter: 64, idealFertility: 60 },
    title: 'Blossom Grove & Songbirds',
    identityTag: 'Flowering Canopy',
    subtitle: 'Round pastel trees, pines, and circling songbirds',
    ecologyNote: 'Symbiotic pollination grows lush broadleaf canopies.',
    enablesNote: 'Offers shade and forage for grazing meadow deer.',
    leansToward: 'Grazing Meadow Stag at Layer 8',
    visualModuleId: 'tree_grove_songbirds',
    techEra: 'natural',
  },
  {
    id: 'tree_willow_herons',
    slot: 7,
    stack: 'stillwater',
    allowedBiomes: ['coastal_marsh', 'temperate_grove'],
    requiresAny: ['poll_dragonflies', 'poll_butterflies'],
    conditionPreference: { idealMoisture: 74, idealShelter: 58 },
    title: 'Wetland Pines & White Herons',
    identityTag: 'Waterside Roosts',
    subtitle: 'Tall waterside evergreens and poised wading herons',
    ecologyNote: 'Abundant pond life supports tall marsh birds.',
    enablesNote: 'Stabilizes banks for basking marsh terrapins.',
    leansToward: 'Basking Marsh Terrapins at Layer 8',
    visualModuleId: 'tree_willow_herons',
    techEra: 'natural',
  },
  {
    id: 'tree_lantern_boughs',
    slot: 7,
    stack: 'stillwater',
    allowedBiomes: ['fungal_hollow', 'volcanic_ashland'],
    requiresAny: ['poll_glow_moths', 'poll_dragonflies'],
    conditionPreference: { idealShelter: 72, idealMoisture: 65 },
    title: 'Moss Cypress & Barn Owls',
    identityTag: 'Quiet Spire Roost',
    subtitle: 'Quiet spire canopies with watchful twilight owls',
    ecologyNote: 'Deep hollow shelter nurtures nocturnal roosts.',
    enablesNote: 'Frames woodland paths for grazing deer or terrapins.',
    leansToward: 'Meadow Stag or Marsh Terrapins at Layer 8',
    visualModuleId: 'tree_lantern_boughs',
    techEra: 'natural',
  },
  {
    id: 'tree_charred_pines',
    slot: 7,
    stack: 'wildfire',
    allowedBiomes: ['volcanic_ashland', 'temperate_grove', 'fungal_hollow'],
    requiresAny: ['poll_mason_bees', 'poll_wind_midges'],
    conditionPreference: { idealFertility: 56, idealShelter: 44 },
    title: 'Fire-Resilient Pines & Falcons',
    identityTag: 'Ridge Conifers',
    subtitle: 'Thick-barked conifers and sharp-eyed ridge birds',
    ecologyNote: 'Heat-hardy cones open swiftly after ember winds.',
    enablesNote: 'Anchors upper ledges for ibex and woodland foxes.',
    leansToward: 'Highland Stone Ibex & Red Foxes at Layer 8',
    visualModuleId: 'tree_charred_pines',
    techEra: 'natural',
  },
  {
    id: 'tree_palm_gulls',
    slot: 7,
    stack: 'wildfire',
    allowedBiomes: ['coastal_marsh', 'dry_steppe'],
    requiresAny: ['poll_wind_midges', 'poll_mason_bees'],
    conditionPreference: { idealMoisture: 50, idealShelter: 42 },
    title: 'Wind-Bent Palms & Sea Gulls',
    identityTag: 'Shoreline Palms',
    subtitle: 'Flexible leaning trunks and wheeling white gulls',
    ecologyNote: 'Bending trunks survive gales and tidal surges.',
    enablesNote: 'Marks shore coves for foxes and ridge ibex.',
    leansToward: 'Woodland Red Fox & Stone Ibex at Layer 8',
    visualModuleId: 'tree_palm_gulls',
    techEra: 'natural',
  },

  // SLOT 8: LARGER CREATURE
  {
    id: 'creature_meadow_deer',
    slot: 8,
    stack: 'stillwater',
    allowedBiomes: ['temperate_grove', 'fungal_hollow', 'dry_steppe'],
    requiresAny: ['tree_grove_songbirds', 'tree_lantern_boughs'],
    conditionPreference: { idealShelter: 64, idealFertility: 60 },
    title: 'Grazing Meadow Stag',
    identityTag: 'Calm Grazer',
    subtitle: 'A gentle antlered deer browsing beneath the trees',
    ecologyNote: 'Balanced grove forage welcomes larger peaceful grazers.',
    enablesNote: 'Signals rich timber and pasture for village settlements.',
    leansToward: 'Craft Halls, Herb Gardens & Village Settlements',
    visualModuleId: 'creature_meadow_deer',
    techEra: 'natural',
  },
  {
    id: 'creature_marsh_turtles',
    slot: 8,
    stack: 'stillwater',
    allowedBiomes: ['coastal_marsh', 'temperate_grove', 'volcanic_ashland'],
    requiresAny: ['tree_willow_herons', 'tree_grove_songbirds', 'tree_lantern_boughs'],
    conditionPreference: { idealMoisture: 72, idealShelter: 58 },
    title: 'Basking Marsh Terrapins',
    identityTag: 'Sunlit Banks',
    subtitle: 'Green-shelled turtles resting along warm banks',
    ecologyNote: 'Quiet sheltered shallows invite long-lived reptiles.',
    enablesNote: 'Coexists peacefully with stilted reed docks.',
    leansToward: 'Reed Docks, Hearths & Lakeside Settlements',
    visualModuleId: 'creature_marsh_turtles',
    techEra: 'natural',
  },
  {
    id: 'creature_steppe_ibex',
    slot: 8,
    stack: 'wildfire',
    allowedBiomes: ['volcanic_ashland', 'dry_steppe', 'fungal_hollow'],
    requiresAny: ['tree_charred_pines', 'tree_palm_gulls'],
    conditionPreference: { idealShelter: 44, idealFertility: 54 },
    title: 'Highland Stone Ibex',
    identityTag: 'Cliff Climber',
    subtitle: 'Curved-horn mountain goat perched on rocky ledges',
    ecologyNote: 'Sure-footed grazers thrive across steep exposed stone.',
    enablesNote: 'Guides mountain trails for stone crofts and camps.',
    leansToward: 'Stone Crofts, Markets & Ridge Settlements',
    visualModuleId: 'creature_steppe_ibex',
    techEra: 'natural',
  },
  {
    id: 'creature_woodland_fox',
    slot: 8,
    stack: 'wildfire',
    allowedBiomes: ['temperate_grove', 'coastal_marsh', 'dry_steppe'],
    requiresAny: ['tree_charred_pines', 'tree_palm_gulls'],
    conditionPreference: { idealMoisture: 52, idealShelter: 48 },
    title: 'Woodland Red Fox',
    identityTag: 'Agile Forager',
    subtitle: 'A quick rust-coated fox roaming clearings and dunes',
    ecologyNote: 'Adaptable foragers flourish in shifting succession.',
    enablesNote: 'Accompanies frontier camps, tents, and forges.',
    leansToward: 'Hunting Camps, Stables & Smithy Hamlets',
    visualModuleId: 'creature_woodland_fox',
    techEra: 'natural',
  },

  // SLOT 9: SETTLEMENT (Build-limit governed village sets, 6 variations)
  {
    id: 'settle_garden_hall',
    slot: 9,
    stack: 'stillwater',
    allowedBiomes: ['temperate_grove', 'fungal_hollow', 'dry_steppe'],
    requiresAny: ['creature_meadow_deer', 'creature_marsh_turtles'],
    conditionPreference: { idealFertility: 66, idealShelter: 62 },
    title: 'Craft Hall & Herb Gardens',
    identityTag: 'Garden Hamlet',
    subtitle: 'Timber cottages, draw-well market, herb terraces, and settlers',
    ecologyNote: 'Rich soil and calm groves foster terraced gardens and guilds.',
    enablesNote: 'Opens the village plots (3 base, 4 with Moss Library) and Layer 10 landmarks.',
    leansToward: 'Windmills, Moss Libraries & Quiet Contemplation',
    visualModuleId: 'settle_garden_hall',
    techEra: 'medieval',
  },
  {
    id: 'settle_marsh_docks',
    slot: 9,
    stack: 'stillwater',
    allowedBiomes: ['coastal_marsh', 'temperate_grove', 'volcanic_ashland'],
    requiresAny: ['creature_marsh_turtles', 'creature_meadow_deer'],
    conditionPreference: { idealMoisture: 72, idealShelter: 56 },
    title: 'Reed Docks & Hearths',
    identityTag: 'Waterside Pier',
    subtitle: 'Wooden piling pier, moored oar boat, campfires, and cottages',
    ecologyNote: 'Calm pools allow timber pilings, boatcraft, and warm lakeside fires.',
    enablesNote: 'Opens the village plots (3 base, 4 with Moss Library) and Layer 10 landmarks.',
    leansToward: 'Tide Gates, Waterside Hearths & Bell Towers',
    visualModuleId: 'settle_marsh_docks',
    techEra: 'medieval',
  },
  {
    id: 'settle_hunter_outpost',
    slot: 9,
    stack: 'shared',
    allowedBiomes: 'all',
    requiresAny: [
      'creature_meadow_deer',
      'creature_marsh_turtles',
      'creature_steppe_ibex',
      'creature_woodland_fox',
    ],
    conditionPreference: { idealShelter: 52, idealMoisture: 48 },
    title: "Hunters' Tents & Stables",
    identityTag: 'Field Encampment',
    subtitle: 'Hunting tents, crackling campfires, and a fenced timber stable',
    ecologyNote: 'Open clearings welcome canvas camps and sturdy mounts.',
    enablesNote: 'Opens the village plots (3 base, 4 with Moss Library) and Layer 10 landmarks.',
    leansToward: 'Observatories, Excavations & Frontier Paths',
    visualModuleId: 'settle_hunter_outpost',
    techEra: 'medieval',
  },
  {
    id: 'settle_smithy_hamlet',
    slot: 9,
    stack: 'shared',
    allowedBiomes: 'all',
    requiresAny: [
      'creature_meadow_deer',
      'creature_marsh_turtles',
      'creature_steppe_ibex',
      'creature_woodland_fox',
    ],
    conditionPreference: { idealFertility: 60, idealShelter: 54 },
    title: 'Anvil Forge & Stables',
    identityTag: 'Artisan Hearth',
    subtitle: 'Coal-hearth anvil smithy, paddock stable, and timber cottages',
    ecologyNote: 'Forged ironwork and draft stables anchor industrious hamlets.',
    enablesNote: 'Opens the village plots (3 base, 4 with Moss Library) and Layer 10 landmarks.',
    leansToward: 'Carillon Bell Towers, Windmills & Craftwork',
    visualModuleId: 'settle_smithy_hamlet',
    techEra: 'medieval',
  },
  {
    id: 'settle_palisade_camp',
    slot: 9,
    stack: 'wildfire',
    allowedBiomes: ['temperate_grove', 'dry_steppe', 'coastal_marsh'],
    requiresAny: ['creature_woodland_fox', 'creature_steppe_ibex'],
    conditionPreference: { idealShelter: 46, idealMoisture: 48 },
    title: 'Hunting Camp & Anvil Yard',
    identityTag: 'Pioneer Camp',
    subtitle: 'Hunting tents, commons campfires, smithy anvil, and folk',
    ecologyNote: 'Gusts and shifting wilds inspire agile tents, fires, and forgecraft.',
    enablesNote: 'Opens the village plots (3 base, 4 with Moss Library) and Layer 10 landmarks.',
    leansToward: 'Monolith Excavations & Ridge Observatories',
    visualModuleId: 'settle_palisade_camp',
    techEra: 'medieval',
  },
  {
    id: 'settle_stone_bastion',
    slot: 9,
    stack: 'wildfire',
    allowedBiomes: ['volcanic_ashland', 'dry_steppe', 'fungal_hollow'],
    requiresAny: ['creature_steppe_ibex', 'creature_woodland_fox'],
    conditionPreference: { idealFertility: 55, idealShelter: 42 },
    title: 'Stone Croft & Market',
    identityTag: 'Terrace Market',
    subtitle: 'Warm cottages, striped market & well, and commons campfires',
    ecologyNote: 'Exposed stone and clearings foster sturdy trading crofts.',
    enablesNote: 'Opens the village plots (3 base, 4 with Moss Library) and Layer 10 landmarks.',
    leansToward: 'Sanctuary Temples, Bell Towers & Starlit Terraces',
    visualModuleId: 'settle_stone_bastion',
    techEra: 'medieval',
  },

  // SLOT 10: LATE-GAME UNIQUE BUILDINGS (1 of 6 per island)
  {
    id: 'legacy_windmill_festival',
    slot: 10,
    stack: 'shared',
    allowedBiomes: 'all',
    requiresAny: [
      'settle_garden_hall',
      'settle_marsh_docks',
      'settle_palisade_camp',
      'settle_stone_bastion',
      'settle_hunter_outpost',
      'settle_smithy_hamlet',
    ],
    conditionPreference: { idealShelter: 60, idealMoisture: 56 },
    title: 'Windmill · Farmland & Creek',
    identityTag: 'Pastoral Harvest',
    subtitle:
      'Timber windmill with turning sails, biome-tuned farmlands, and a clear creek that gently steadies soil & water',
    ecologyNote:
      'Unique Landmark (1/1): Sculpted timber sails turn in the breeze beside terraced biome crops and a meandering stream.',
    enablesNote:
      'Adds permanent biome-blended farmlands, arched creek bridge, and light passive moisture/fertility stabilization.',
    leansToward: 'Quiet agricultural rhythm & passive soil-water balance',
    visualModuleId: 'legacy_windmill_festival',
    techEra: 'medieval',
  },
  {
    id: 'legacy_stone_observatory',
    slot: 10,
    stack: 'shared',
    allowedBiomes: 'all',
    requiresAny: [
      'settle_garden_hall',
      'settle_marsh_docks',
      'settle_palisade_camp',
      'settle_stone_bastion',
      'settle_hunter_outpost',
      'settle_smithy_hamlet',
    ],
    conditionPreference: { idealShelter: 48, idealFertility: 56 },
    title: 'Observatory · Starry Sky & Orbits',
    identityTag: 'Celestial Watch',
    subtitle:
      'Stone & timber viewing dome raising orbital sub-island capacity to 4 and awakening night starlight particles',
    ecologyNote:
      'Unique Landmark (1/1): Cantilevered timber gallery, brass armillary, and night-lit celestial accents.',
    enablesNote:
      'Raises orbital sub-island limit to 4 and strengthens Starry Night sky & soft celestial particles at night.',
    leansToward: 'Stargazing nights & expanded orbital sub-islands',
    visualModuleId: 'legacy_stone_observatory',
    techEra: 'medieval',
  },
  {
    id: 'legacy_temple',
    slot: 10,
    stack: 'shared',
    allowedBiomes: 'all',
    requiresAny: [
      'settle_garden_hall',
      'settle_marsh_docks',
      'settle_palisade_camp',
      'settle_stone_bastion',
      'settle_hunter_outpost',
      'settle_smithy_hamlet',
    ],
    conditionPreference: { idealShelter: 66, idealMoisture: 60 },
    title: 'Sanctuary Temple · Aura & Elder',
    identityTag: 'Contemplative Cloister',
    subtitle:
      'Serene arched pastel cloister radiating a gentle luminous aura with a robed elder walking its courtyard',
    ecologyNote:
      'Unique Landmark (1/1): Graceful stone arches frame a glowing lotus sanctuary overlooking the quiet atoll.',
    enablesNote:
      'Emits a persistent soft aura (deepening at dusk and night) and welcomes the unique elder villager with cane and beard.',
    leansToward: 'Luminous dusk stillness & elder stewardship',
    visualModuleId: 'legacy_temple',
    techEra: 'medieval',
  },
  {
    id: 'legacy_excavation',
    slot: 10,
    stack: 'shared',
    allowedBiomes: 'all',
    requiresAny: [
      'settle_garden_hall',
      'settle_marsh_docks',
      'settle_palisade_camp',
      'settle_stone_bastion',
      'settle_hunter_outpost',
      'settle_smithy_hamlet',
    ],
    conditionPreference: { idealShelter: 54, idealFertility: 58 },
    title: 'Excavation · Monolith & Relics',
    identityTag: 'Ancient Strata',
    subtitle:
      'Partially buried ancient monolith rising from calm dig mounds, slowly uncovering half-buried island treasures',
    ecologyNote:
      'Unique Landmark (1/1): Quiet monolithic stela anchored by survey twine and weathered earth mounds.',
    enablesNote:
      'Periodically uncovers small half-buried ancient objects across the island with peaceful Chronicle notes.',
    leansToward: 'Slow geological discovery & buried island relics',
    visualModuleId: 'legacy_excavation',
    techEra: 'medieval',
  },
  {
    id: 'legacy_bell_tower',
    slot: 10,
    stack: 'shared',
    allowedBiomes: 'all',
    requiresAny: [
      'settle_garden_hall',
      'settle_marsh_docks',
      'settle_palisade_camp',
      'settle_stone_bastion',
      'settle_hunter_outpost',
      'settle_smithy_hamlet',
    ],
    conditionPreference: { idealShelter: 62, idealMoisture: 55 },
    title: 'Bell Tower · Carillon & Calm',
    identityTag: 'Unhurried Cadence',
    subtitle:
      'Tall stone & timber spire housing soft-glowing carillon bells that sway in the breeze and chime quietly each hour',
    ecologyNote:
      'Unique Landmark (1/1): Slender skyline belfry with warm dusk lantern light and five gentle bronze bells.',
    enablesNote:
      'Rings muted ambient chimes on the hour and lengthens tend recharge intervals by 25% for unhurried pacing.',
    leansToward: 'Hourly soft chimes & calm unhurried tending rhythm',
    visualModuleId: 'legacy_bell_tower',
    techEra: 'medieval',
  },
  {
    id: 'legacy_tide_gate',
    slot: 10,
    stack: 'shared',
    allowedBiomes: 'all',
    requiresAny: [
      'settle_garden_hall',
      'settle_marsh_docks',
      'settle_palisade_camp',
      'settle_stone_bastion',
      'settle_hunter_outpost',
      'settle_smithy_hamlet',
    ],
    conditionPreference: { idealMoisture: 72, idealShelter: 56 },
    title: 'Tide Gate · Moon Tidal Pool',
    identityTag: 'Lunar Rhythm',
    subtitle:
      'Circular stone moon basin rising and ebbing with real-time lunar tides and glowing with night bioluminescence',
    ecologyNote:
      'Unique Landmark (1/1): Wide stepped stone basin framed by a crescent arch tuned to your device moon phase.',
    enablesNote:
      'Adds a gentle real-time moisture buffer (strongest in coastal marshes) and bioluminescent night glow.',
    leansToward: 'Real-time moon tides & soft night bioluminescence',
    visualModuleId: 'legacy_tide_gate',
    techEra: 'medieval',
  },
];

export function formatConditionPreferenceNote(opt: LayerOptionDef): string | null {
  const pref = opt.conditionPreference;
  if (!pref) return null;
  const parts: string[] = [];
  if (pref.idealMoisture !== undefined) parts.push(`Mist ~${pref.idealMoisture}%`);
  if (pref.idealShelter !== undefined) parts.push(`Shelter ~${pref.idealShelter}%`);
  if (pref.idealFertility !== undefined) parts.push(`Fertility ~${pref.idealFertility}%`);
  return parts.length > 0 ? parts.join(' · ') : null;
}

export function getIslandIdentityPath(
  selectedOptions: Partial<Record<LayerSlot, string>>,
  unlockedLayer: LayerSlot,
  slots: readonly LayerSlot[] = [1, 2, 3, 4, 8, 9, 10],
): Array<{ slot: LayerSlot; slotName: string; title: string }> {
  const path: Array<{ slot: LayerSlot; slotName: string; title: string }> = [];
  for (let i = 0; i < slots.length; i++) {
    const slot = slots[i];
    if (slot > unlockedLayer) continue;
    const opt = getOptionById(selectedOptions[slot]);
    if (!opt) continue;
    path.push({
      slot,
      slotName: LAYER_SLOTS[slot - 1].name,
      title: opt.biomeForkId ? BIOME_DEFS[opt.biomeForkId].name : opt.title,
    });
  }
  return path;
}

export function getOptionById(optionId: string | undefined | null): LayerOptionDef | null {
  if (!optionId) return null;
  return LAYER_CATALOG.find((opt) => opt.id === optionId) ?? null;
}

export function getOptionsForSlot(slot: LayerSlot): LayerOptionDef[] {
  return LAYER_CATALOG.filter((opt) => opt.slot === slot);
}

function scoreConditionMatch(opt: LayerOptionDef, conditions: ConditionSnapshot): number {
  const pref = opt.conditionPreference;
  if (!pref) return 0;
  let score = 0;
  if (pref.idealMoisture !== undefined) {
    score -= Math.abs(conditions.moisture - pref.idealMoisture) * 0.4;
  }
  if (pref.idealShelter !== undefined) {
    score -= Math.abs(conditions.shelter - pref.idealShelter) * 0.4;
  }
  if (pref.idealFertility !== undefined) {
    score -= Math.abs(conditions.fertility - pref.idealFertility) * 0.35;
  }
  if (pref.minMoisture !== undefined && conditions.moisture < pref.minMoisture) {
    score -= (pref.minMoisture - conditions.moisture) * 0.65;
  }
  if (pref.maxMoisture !== undefined && conditions.moisture > pref.maxMoisture) {
    score -= (conditions.moisture - pref.maxMoisture) * 0.65;
  }
  if (pref.minShelter !== undefined && conditions.shelter < pref.minShelter) {
    score -= (pref.minShelter - conditions.shelter) * 0.65;
  }
  if (pref.maxShelter !== undefined && conditions.shelter > pref.maxShelter) {
    score -= (conditions.shelter - pref.maxShelter) * 0.65;
  }
  if (pref.minFertility !== undefined && conditions.fertility < pref.minFertility) {
    score -= (pref.minFertility - conditions.fertility) * 0.65;
  }
  if (pref.maxFertility !== undefined && conditions.fertility > pref.maxFertility) {
    score -= (conditions.fertility - pref.maxFertility) * 0.65;
  }
  return score;
}

export const MILESTONE_CATALOG: readonly MilestoneDef[] = [
  // Temperate Grove (3)
  {
    id: 'grove_nectar_bloom',
    biomeId: 'temperate_grove',
    minLayer: 4,
    title: 'Morning Nectar Drift',
    subtitle: 'Wildflowers and meadow skimmers thrive in soft damp air',
    hint: 'Temperate Grove · Layer 4+ · Moisture ≥ 60% & Fertility ≥ 58%',
    minMoisture: 60,
    minFertility: 58,
  },
  {
    id: 'grove_dawn_chorus',
    biomeId: 'temperate_grove',
    minLayer: 7,
    title: 'Canopy Chorus',
    subtitle: 'Songbirds wheel over teeming koi and calm sunlit trees',
    hint: 'Temperate Grove · Layer 7+ · Clear or Mist · Thriving (Score ≥ 76%)',
    weatherAny: ['clear', 'mist', 'breeze'],
    minHealthScore: 76,
    requireRecovered: true,
  },
  {
    id: 'grove_lantern_aurora',
    biomeId: 'temperate_grove',
    minLayer: 10,
    title: 'Harvest Aurora',
    subtitle: 'Festival lanterns answer the night sky above a balanced grove',
    hint: 'Temperate Grove · Layer 10 · Golden Hour, Dusk, or Night · Score ≥ 78%',
    phasesAny: ['Golden Hour', 'Dusk', 'Night'],
    minHealthScore: 78,
  },

  // Coastal Marsh (3)
  {
    id: 'marsh_tidepool_teeming',
    biomeId: 'coastal_marsh',
    minLayer: 5,
    title: 'Living Tidepools',
    subtitle: 'Crabs, starfish, and striders crowd the sheltered flats',
    hint: 'Coastal Marsh · Layer 5+ · Moisture ≥ 72% & Shelter ≥ 48%',
    minMoisture: 72,
    minShelter: 48,
  },
  {
    id: 'marsh_heron_tide',
    biomeId: 'coastal_marsh',
    minLayer: 7,
    title: "Heron's Tide",
    subtitle: 'White herons wade the reeds through sea breeze or mist',
    hint: 'Coastal Marsh · Layer 7+ · Breeze or Mist · Moisture ≥ 70%',
    weatherAny: ['breeze', 'mist'],
    minMoisture: 70,
    minShelter: 50,
  },
  {
    id: 'marsh_saltwind_watch',
    biomeId: 'coastal_marsh',
    minLayer: 9,
    title: 'Saltwind Watch',
    subtitle: 'Stilt-dock lanterns reflect across firefly-lit reeds at dusk',
    hint: 'Coastal Marsh · Layer 9+ · Dusk or Night · Thriving (Score ≥ 76%)',
    phasesAny: ['Dusk', 'Night'],
    minHealthScore: 76,
  },

  // Volcanic Ashland (3)
  {
    id: 'ash_ember_pioneers',
    biomeId: 'volcanic_ashland',
    minLayer: 4,
    title: 'Cinder Pioneers',
    subtitle: 'Fireweed and ember-ants colonize rich basalt around the spring',
    hint: 'Volcanic Ashland · Layer 4+ · Fertility ≥ 62% & Moisture 26–48%',
    minFertility: 62,
    minMoisture: 26,
    maxMoisture: 48,
  },
  {
    id: 'ash_caldera_recovery',
    biomeId: 'volcanic_ashland',
    minLayer: 6,
    title: 'Tempered by Ash',
    subtitle: 'Bees and beetles forage steadily beside warm caldera vents',
    hint: 'Volcanic Ashland · Layer 6+ · Health ≥ 68% with steady Fertility ≥ 64%',
    minHealthScore: 68,
    minFertility: 64,
    requireRecovered: true,
  },
  {
    id: 'ash_caldera_equilibrium',
    biomeId: 'volcanic_ashland',
    minLayer: 10,
    title: 'Caldera Equilibrium',
    subtitle: 'Steam plumes and glowing vents illuminate an enduring stronghold',
    hint: 'Volcanic Ashland · Layer 10 · Dusk, Night, or Golden Hour · Score ≥ 78%',
    phasesAny: ['Golden Hour', 'Dusk', 'Night'],
    minHealthScore: 78,
  },

  // Dry Steppe (3)
  {
    id: 'steppe_oasis_pulse',
    biomeId: 'dry_steppe',
    minLayer: 5,
    title: 'Oasis Sanctuary',
    subtitle: 'Steppe skinks and sand-fleas cluster near the shimmering spring',
    hint: 'Dry Steppe · Layer 5+ · Moisture 26–44% & Fertility ≥ 46%',
    minMoisture: 26,
    maxMoisture: 44,
    minFertility: 46,
  },
  {
    id: 'steppe_oasis_dusk',
    biomeId: 'dry_steppe',
    minLayer: 7,
    title: 'Oasis Golden Hour',
    subtitle: 'Warm sandstone shadows cool the mesas while birds wheel above',
    hint: 'Dry Steppe · Layer 7+ · Clear or Breeze · Shelter ≥ 46% · Score ≥ 72%',
    weatherAny: ['clear', 'breeze'],
    minShelter: 46,
    minHealthScore: 72,
  },
  {
    id: 'steppe_star_vigil',
    biomeId: 'dry_steppe',
    minLayer: 9,
    title: 'Mesas Under Stars',
    subtitle: 'Crisp desert night air reveals constellations over the keep',
    hint: 'Dry Steppe · Layer 9+ · Night · Clear · Thriving (Score ≥ 76%)',
    phasesAny: ['Night'],
    weatherAny: ['clear'],
    minHealthScore: 76,
  },

  // Fungal Hollow (3)
  {
    id: 'hollow_damp_cap',
    biomeId: 'fungal_hollow',
    minLayer: 5,
    title: 'Symbiotic Grotto',
    subtitle: 'Newts and cave-mites flourish under giant pastel toadstools',
    hint: 'Fungal Hollow · Layer 5+ · Shelter ≥ 68% & Moisture ≥ 64%',
    minShelter: 68,
    minMoisture: 64,
  },
  {
    id: 'hollow_twilight_lanterns',
    biomeId: 'fungal_hollow',
    minLayer: 6,
    title: 'Twilight Lanterns',
    subtitle: 'Glow-moths and swarmers brighten drifting spores at dusk or night',
    hint: 'Fungal Hollow · Layer 6+ · Spores or Mist · Dusk or Night',
    weatherAny: ['spores', 'mist'],
    phasesAny: ['Dusk', 'Night'],
  },
  {
    id: 'hollow_deep_reverence',
    biomeId: 'fungal_hollow',
    minLayer: 10,
    title: 'Luminous Sanctuary',
    subtitle: 'Barn owls watch over glowing spores beneath calm aurora ribbons',
    hint: 'Fungal Hollow · Layer 10 · Night · Thriving (Score ≥ 78%)',
    phasesAny: ['Night'],
    minHealthScore: 78,
  },
];

export const ARCHIPELAGO_PERKS: readonly ArchipelagoPerkDef[] = [
  {
    id: 'perk_seeded_resilience',
    requiredCount: 1,
    title: 'Seeded Resilience',
    detail: 'New islands begin with +6 Soil Fertility and full 6 Tending Charges.',
  },
  {
    id: 'perk_swift_awakening',
    requiredCount: 3,
    title: 'Swift Awakening',
    detail: '25% faster Tending Charge recharge and +18% Layer 1–3 emergence speed.',
  },
  {
    id: 'perk_weather_attunement',
    requiredCount: 6,
    title: 'Weather Attunement',
    detail: 'Islands recover 35% faster from climate disturbances and gain +2 growth per discovery.',
  },
  {
    id: 'perk_micro_sanctuary',
    requiredCount: 10,
    title: 'Sanctuary Harmony',
    detail: '+12% passive growth rate across all mature habitats and enriched micro-life vitality.',
  },
];

export function inferBiomeFromConditions(
  conditions: ConditionSnapshot,
  preferredBiome: BiomeId | null,
  seed: number,
): BiomeId {
  if (preferredBiome) return preferredBiome;
  const biomeOpts = LAYER_CATALOG.filter((o) => o.slot === 3 && o.biomeForkId);
  let bestBiome: BiomeId = 'temperate_grove';
  let bestScore = -Infinity;
  biomeOpts.forEach((opt, idx) => {
    const tiebreak = (((seed >> (idx * 3)) & 7) - 3.5) * 0.45;
    const sc = scoreConditionMatch(opt, conditions) + tiebreak;
    if (sc > bestScore && opt.biomeForkId) {
      bestScore = sc;
      bestBiome = opt.biomeForkId;
    }
  });
  return bestBiome;
}

export function getCompatibleOptionsForSlot(
  slot: LayerSlot,
  stackId: StackId,
  biomeId: BiomeId | null,
  selectedOptions: Partial<Record<LayerSlot, string>>,
): LayerOptionDef[] {
  const chosenIds = new Set(Object.values(selectedOptions).filter(Boolean) as string[]);
  const matches = LAYER_CATALOG.filter((opt) => {
    if (opt.slot !== slot) return false;
    if (opt.stack !== 'shared' && opt.stack !== stackId) return false;
    if (biomeId && opt.allowedBiomes !== 'all' && !opt.allowedBiomes.includes(biomeId)) {
      return false;
    }
    if (opt.requiresAny && opt.requiresAny.length > 0) {
      const hasAny = opt.requiresAny.some((reqId) => chosenIds.has(reqId));
      if (!hasAny) return false;
    }
    return true;
  });

  if (matches.length > 0) return matches;

  // Fallback without strict requiresAny if an earlier slot was migrated/edited
  return LAYER_CATALOG.filter(
    (opt) =>
      opt.slot === slot &&
      (opt.stack === 'shared' || opt.stack === stackId) &&
      (!biomeId || opt.allowedBiomes === 'all' || opt.allowedBiomes.includes(biomeId)),
  );
}

export function resolveOptionForSlot(
  slot: LayerSlot,
  stackId: StackId,
  biomeId: BiomeId | null,
  preferredBiome: BiomeId | null,
  conditions: ConditionSnapshot,
  selectedOptions: Partial<Record<LayerSlot, string>>,
  seed: number,
  queuedChoiceId?: string,
): LayerOptionDef {
  if (slot === 3) {
    const resolvedBiome = biomeId ?? inferBiomeFromConditions(conditions, preferredBiome, seed);
    return (
      LAYER_CATALOG.find((o) => o.slot === 3 && o.biomeForkId === resolvedBiome) ??
      LAYER_CATALOG.find((o) => o.slot === 3)!
    );
  }

  let candidates = getCompatibleOptionsForSlot(slot, stackId, biomeId, selectedOptions);
  if (candidates.length === 0) {
    candidates = LAYER_CATALOG.filter((opt) => opt.slot === slot);
  }

  if (queuedChoiceId) {
    const explicit = candidates.find((c) => c.id === queuedChoiceId);
    if (explicit) return explicit;
  }

  let best = candidates[0];
  let bestScore = -Infinity;
  candidates.forEach((opt, idx) => {
    const seedNudge = (((seed + slot * 31 + idx * 17) % 11) - 5) * 0.25;
    const score = scoreConditionMatch(opt, conditions) + seedNudge;
    if (score > bestScore) {
      bestScore = score;
      best = opt;
    }
  });
  return best;
}
