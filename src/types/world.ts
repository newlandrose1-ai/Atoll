export type LayerSlot = 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10;

export type StackId = 'stillwater' | 'wildfire';

export type BiomeId =
  | 'temperate_grove'
  | 'coastal_marsh'
  | 'volcanic_ashland'
  | 'dry_steppe'
  | 'fungal_hollow';

export type PrimaryPivotId = BiomeId;

export type NurtureStage = 0 | 1 | 2 | 3;

export type SpeciesCategory = 'insect' | 'plant' | 'creature';

export interface OptimalBand {
  min: number;
  max: number;
}

export interface PrimaryPivotOptimalBands {
  moisture: OptimalBand;
  shelter: OptimalBand;
  fertility: OptimalBand;
}

export interface PrimaryPivotDef {
  id: PrimaryPivotId;
  name: string;
  tagline: string;
  description: string;
  biomeId: BiomeId;
  defaultStackId: StackId;
  defaultFoundationId: string;
  defaultSoilId: string;
  starterVisualHint: string;
  signatureLandmarkId: string;
  accentHex: string;
  optimalBands: PrimaryPivotOptimalBands;
}

export interface SpeciesDef {
  id: string;
  name: string;
  category: SpeciesCategory;
  tier: 1 | 2 | 3;
  pivotIds: PrimaryPivotId[];
  layerSlot: LayerSlot;
  minGrowthPct: number;
  subLayerLabel: string;
  hint: string;
  note: string;
  worldAnchor: {
    x: number;
    yOffset: number;
    z: number;
    radius: number;
  };
}

export interface NurtureGateStatus {
  stage: NurtureStage;
  targetPct: 33 | 66 | 100 | null;
  currentPct: number;
  thresholdMet: boolean;
  checklistComplete: boolean;
  discoveredCount: number;
  requiredCount: number;
  remainingCount: number;
  readyToNurture: boolean;
  ctaLabel: string;
  hintText: string;
}

export type WeatherState =
  | 'clear'
  | 'rain'
  | 'mist'
  | 'drought'
  | 'breeze'
  | 'ash_wind'
  | 'spores';

export type WeatherCyclePhase = 'sunny' | 'misty' | 'light_rain';

export interface WeatherCycleSample {
  weather: WeatherState;
  phase: WeatherCyclePhase;
  label: string;
  cycleProgress: number; // 0 - 1 across sunny -> misty -> light rain
  sunFactor: number; // 0 - 1
  mistFactor: number; // 0 - 1
  rainFactor: number; // 0 - 1
  breezeFactor: number; // 0 - 1
  droughtFactor: number; // 0 - 1
  ashFactor: number; // 0 - 1
  sporeFactor: number; // 0 - 1
}

export type DayPhase = 'Night' | 'Dawn' | 'Daylight' | 'Golden Hour' | 'Dusk';

export type TendAction = 'moisture' | 'shelter' | 'soil' | 'nurture';

export type StabilityPhase = 'steady' | 'thriving' | 'recovering' | 'stressed';

export type VillageBuildId =
  | 'cottages'
  | 'campfire'
  | 'hunting_tents'
  | 'anvil'
  | 'stable'
  | 'market_stall'
  | 'reed_docks'
  | 'herb_gardens'
  | 'bell_tower'
  | 'moss_library'
  | 'tide_gate';

export interface VillageBuildDef {
  id: VillageBuildId;
  name: string;
  subtitle: string;
  effectNote?: string;
}

export interface MoonTideInfo {
  phaseFraction: number; // 0 = New Moon, 0.5 = Full Moon
  phaseName: string;
  illumination: number; // 0..1
  tideLevel: number; // 0..1 water height inside tidal basin
  tideStateLabel: 'Low Tide' | 'Rising Tide' | 'High Tide' | 'Ebbing Tide';
  isSpringTide: boolean;
}

export type SubIslandId =
  | 'infinite_river'
  | 'lava_caldera'
  | 'luminescent_relic'
  | 'astral_geode';

export interface SubIslandDef {
  id: SubIslandId;
  name: string;
  subtitle: string;
  station: {
    angleRad: number;
    radius: number;
    yOffset: number;
    accentHex: string;
  };
}

export type StartingRelicId =
  | 'golden_crescent'
  | 'crystal_geode'
  | 'copper_monolith';

export interface StartingRelicDef {
  id: StartingRelicId;
  name: string;
  shortName: string;
  subtitle: string;
  accentHex: string;
}

export interface RelicPosition {
  x: number;
  z: number;
}

export interface TimeInfo {
  hoursFloat: number;
  formattedTime: string;
  phase: DayPhase;
  nightAmount: number; // 0 = full day, 1 = full night
}

export interface ConditionSnapshot {
  moisture: number; // 0 - 100
  shelter: number; // 0 - 100 (canopy / windbreak / micro-climate stability)
  fertility: number; // 0 - 100
}

export interface ConditionPreference {
  idealMoisture?: number;
  idealShelter?: number;
  idealFertility?: number;
  minMoisture?: number;
  maxMoisture?: number;
  minShelter?: number;
  maxShelter?: number;
  minFertility?: number;
  maxFertility?: number;
}

export interface GateRequirementItem {
  id: string;
  label: string;
  met: boolean;
  stat?: 'moisture' | 'shelter' | 'fertility' | 'health' | 'calm' | 'discovery';
  currentValue?: string;
  tendHint?: TendAction;
}

export interface LayerGateStatus {
  nextSlot: LayerSlot | null;
  thresholdPoints: number | null;
  growthReady: boolean;
  gateMet: boolean;
  blockedByThreshold: boolean;
  requirements: GateRequirementItem[];
  summaryText: string;
}

export interface MilestoneDef {
  id: string;
  biomeId: BiomeId;
  minLayer: LayerSlot;
  title: string;
  subtitle: string;
  hint: string;
  weatherAny?: WeatherState[];
  phasesAny?: DayPhase[];
  minMoisture?: number;
  maxMoisture?: number;
  minShelter?: number;
  minFertility?: number;
  minHealthScore?: number;
  requireRecovered?: boolean;
}

export interface ArchipelagoPerkDef {
  id: string;
  requiredCount: number;
  title: string;
  detail: string;
}

export interface LayerSlotMeta {
  slot: LayerSlot;
  name: string;
  purpose: string;
  enablesSummary: string;
  visualSign: string;
}

export interface StackDef {
  id: StackId;
  name: string;
  subtitle: string;
  description: string;
  growthMultiplier: number;
  disturbanceRate: number;
  isProvisional: boolean;
}

export interface BiomeDef {
  id: BiomeId;
  name: string;
  subtitle: string;
  description: string;
  pressuresLabel: string;
  comfortBandLabel: string;
  floraSignature: string;
  droughtThreshold: number;
  skyTint: string;
  accentHex: string;
  isProvisional: boolean;
}

export interface LayerOptionDef {
  id: string;
  slot: LayerSlot;
  stack: 'shared' | StackId;
  allowedBiomes: BiomeId[] | 'all';
  biomeForkId?: BiomeId;
  requiresAny?: string[];
  conditionPreference?: ConditionPreference;
  title: string;
  identityTag?: string;
  subtitle: string;
  ecologyNote: string;
  enablesNote: string;
  leansToward?: string;
  visualModuleId: string;
  techEra: 'natural' | 'medieval';
  isProvisional?: boolean;
}

export interface ChronicleEntry {
  id: string;
  timestampMs: number;
  slot: LayerSlot;
  title: string;
  detail: string;
  kind: 'emerge' | 'biome' | 'tend' | 'event' | 'milestone';
}

export interface IslandHealthSummary {
  label: string;
  detail: string;
  phase: StabilityPhase;
  score: number; // 0 - 100
  alignmentPct?: number;
  comfortSummary?: string;
}

export interface ExcavationTreasureDef {
  id: string;
  name: string;
  detail: string;
  x: number;
  z: number;
  kind: 'amphora' | 'dial' | 'bowl' | 'compass' | 'ammonite' | 'prism';
}

export interface IslandExcavationState {
  lastRevealAtMs: number;
  revealedIds: string[];
}

export interface TerrariumIslandState {
  islandId: string;
  islandName: string;
  seed: number;
  primaryPivotId: PrimaryPivotId;
  pivotChosen: boolean;
  nurtureStage: NurtureStage;
  discoveredSpecies: string[];
  startingRelic: StartingRelicId;
  relicPosition: RelicPosition;
  stackId: StackId;
  preferredBiome: BiomeId | null;
  biomeId: BiomeId | null;
  unlockedLayer: LayerSlot;
  growthPoints: number; // 0 - 100 (% progression)
  tendCharges: number;
  lastTendChargeAt: number;
  discoveredMilestones: string[];
  selectedOptions: Partial<Record<LayerSlot, string>>;
  queuedBranchChoices: Partial<Record<LayerSlot, string>>;
  villageBuilds: VillageBuildId[];
  starryNightFx: boolean;
  maxLayerThrivingMs: number;
  grownSubIslands: SubIslandId[];
  excavationState?: IslandExcavationState;
  conditions: ConditionSnapshot;
  weather: WeatherState;
  weatherBoostUntilMs: number | null;
  weatherClockOffsetMs?: number;
  recoveryUntilMs: number | null;
  activePressureLabel: string | null;
  createdAt: number;
  lastSimulatedAt: number;
  lastTendedAt: number | null;
  lastLayerAdvancedAt: number | null;
  totalTends: number;
  chronicle: ChronicleEntry[];
}

export interface TerrariumAppState {
  activeIslandId: string;
  archipelagoMilestones: string[];
  unlockedUniqueStructures: string[];
  islands: TerrariumIslandState[];
}
