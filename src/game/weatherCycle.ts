import { getBiomeDroughtThreshold } from './layerCatalog';
import {
  BiomeId,
  ConditionSnapshot,
  WeatherCyclePhase,
  WeatherCycleSample,
  WeatherState,
} from '../types/world';

/**
 * Full real-time dynamic weather loop duration (4.5 minutes: Sunny -> Misty -> Light Rain -> Sunny).
 */
export const WEATHER_CYCLE_DURATION_MS = 270_000;

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = Math.max(0, Math.min(1, (x - edge0) / (edge1 - edge0)));
  return t * t * (3 - 2 * t);
}

function clamp01(v: number): number {
  return Math.max(0, Math.min(1, v));
}

/**
 * Smooth periodic raised envelope on cyclic u in [0, 1) that wraps seamlessly around 0/1.
 */
function cyclicWindow(
  u: number,
  riseStart: number,
  plateauStart: number,
  plateauEnd: number,
  fallEnd: number,
): number {
  // Handle wrap-around cleanly when riseStart > plateauStart or fallEnd > 1
  if (fallEnd > 1 && u < fallEnd - 1) {
    return 1 - smoothstep(plateauEnd - 1, fallEnd - 1, u);
  }
  if (riseStart < 0 && u > 1 + riseStart) {
    return smoothstep(1 + riseStart, 1 + plateauStart, u);
  }
  if (u < riseStart || u > fallEnd) return 0;
  if (u < plateauStart) return smoothstep(riseStart, plateauStart, u);
  if (u <= plateauEnd) return 1;
  return 1 - smoothstep(plateauEnd, fallEnd, u);
}

export interface WeatherCycleInput {
  conditions: ConditionSnapshot;
  biomeId: BiomeId | null;
  nowMs: number;
  seed?: number;
  weatherBoostUntilMs?: number | null;
  recoveryUntilMs?: number | null;
  weatherClockOffsetMs?: number;
  overrideWeather?: WeatherState | null;
}

/**
 * Evaluates both the discrete WeatherState and continuous blended atmospheric weights
 * for smooth real-time transitions between Sunny, Misty, and Light Rain phases.
 */
export function evaluateWeatherCycle(
  input: WeatherCycleInput,
  out?: WeatherCycleSample,
): WeatherCycleSample {
  const target: WeatherCycleSample = out ?? {
    weather: 'clear',
    phase: 'sunny',
    label: 'Sunny',
    cycleProgress: 0,
    sunFactor: 1,
    mistFactor: 0,
    rainFactor: 0,
    breezeFactor: 0,
    droughtFactor: 0,
    ashFactor: 0,
    sporeFactor: 0,
  };

  const {
    conditions,
    biomeId,
    nowMs,
    seed = 0,
    weatherBoostUntilMs = null,
    recoveryUntilMs = null,
    weatherClockOffsetMs = 0,
    overrideWeather = null,
  } = input;

  // Deterministic per-island offset so each island progresses through its own cycle timing
  const seedFrac = ((Math.abs(Math.floor(seed)) * 137) % 997) / 997;
  const cycleMs =
    nowMs + weatherClockOffsetMs + Math.round(seedFrac * WEATHER_CYCLE_DURATION_MS);
  const rawMod =
    ((cycleMs % WEATHER_CYCLE_DURATION_MS) + WEATHER_CYCLE_DURATION_MS) %
    WEATHER_CYCLE_DURATION_MS;
  const u = rawMod / WEATHER_CYCLE_DURATION_MS;
  target.cycleProgress = u;

  // Explicit Preview override takes precedence
  if (overrideWeather !== null) {
    target.weather = overrideWeather;
    target.sunFactor = overrideWeather === 'clear' ? 1 : overrideWeather === 'breeze' ? 0.55 : 0;
    target.mistFactor =
      overrideWeather === 'mist' ? 1 : overrideWeather === 'rain' ? 0.25 : 0;
    target.rainFactor = overrideWeather === 'rain' ? 0.72 : 0;
    target.breezeFactor = overrideWeather === 'breeze' ? 1 : 0;
    target.droughtFactor = overrideWeather === 'drought' ? 1 : 0;
    target.ashFactor = overrideWeather === 'ash_wind' ? 1 : 0;
    target.sporeFactor = overrideWeather === 'spores' ? 1 : 0;
    target.phase =
      overrideWeather === 'rain'
        ? 'light_rain'
        : overrideWeather === 'mist' || overrideWeather === 'spores'
          ? 'misty'
          : 'sunny';
    target.label = formatWeatherCycleLabel(overrideWeather, target.phase);
    return target;
  }

  // Player-triggered Mist boost creates a crisp passing shower with smooth 6s fade-out
  if (weatherBoostUntilMs !== null && nowMs < weatherBoostUntilMs) {
    const remaining = weatherBoostUntilMs - nowMs;
    const boostStrength = Math.min(1, remaining / 6000);
    target.weather = 'rain';
    target.phase = 'light_rain';
    target.label = 'Light Rain';
    target.sunFactor = 0;
    target.rainFactor = clamp01(0.35 + boostStrength * 0.5);
    target.mistFactor = clamp01(0.32 * boostStrength);
    target.breezeFactor = 0;
    target.droughtFactor = 0;
    target.ashFactor = 0;
    target.sporeFactor = 0;
    return target;
  }

  // Biome-adapted drought threshold overrides natural rain when ground moisture falls critically low
  const droughtThreshold = getBiomeDroughtThreshold(biomeId);
  if (conditions.moisture < droughtThreshold) {
    const drySeverity = clamp01((droughtThreshold + 3 - conditions.moisture) / 14);
    target.weather = 'drought';
    target.phase = 'sunny';
    target.label = 'Dry Sun';
    target.sunFactor = 0.65;
    target.mistFactor = 0;
    target.rainFactor = 0;
    target.breezeFactor = biomeId === 'dry_steppe' ? 0.22 : 0.15;
    target.droughtFactor = clamp01(0.62 + drySeverity * 0.38);
    target.ashFactor = biomeId === 'volcanic_ashland' ? 0.28 : 0;
    target.sporeFactor = 0;
    return target;
  }

  // Active disturbance recovery phase
  if (recoveryUntilMs !== null && nowMs < recoveryUntilMs) {
    const recWeather: WeatherState =
      biomeId === 'volcanic_ashland'
        ? 'ash_wind'
        : biomeId === 'fungal_hollow'
          ? 'spores'
          : biomeId === 'dry_steppe'
            ? 'drought'
            : biomeId === 'coastal_marsh'
              ? 'rain'
              : 'mist';
    target.weather = recWeather;
    target.phase =
      recWeather === 'rain'
        ? 'light_rain'
        : recWeather === 'mist' || recWeather === 'spores'
          ? 'misty'
          : 'sunny';
    target.label = formatWeatherCycleLabel(recWeather, target.phase);
    target.sunFactor = recWeather === 'drought' ? 0.42 : 0;
    target.mistFactor = recWeather === 'mist' ? 0.92 : recWeather === 'rain' ? 0.35 : 0;
    target.rainFactor = recWeather === 'rain' ? 0.72 : 0;
    target.breezeFactor = recWeather === 'ash_wind' ? 0.34 : recWeather === 'drought' ? 0.26 : 0;
    target.droughtFactor = recWeather === 'drought' ? 0.84 : 0;
    target.ashFactor = recWeather === 'ash_wind' ? 0.95 : 0;
    target.sporeFactor = recWeather === 'spores' ? 0.95 : 0;
    return target;
  }

  // Smooth real-time Sunny -> Misty -> Light Rain -> Sunny envelopes
  const rawSun = cyclicWindow(u, -0.12, 0.02, 0.36, 0.5);
  const rawMistPeak = cyclicWindow(u, 0.36, 0.5, 0.65, 0.78);
  const rawMistTail = cyclicWindow(u, 0.64, 0.72, 0.87, 0.98) * 0.36;
  const rawRain = cyclicWindow(u, 0.64, 0.75, 0.87, 0.96);

  // Biome-distinct climate modulation while keeping all three phases smoothly present
  const rainCap =
    biomeId === 'coastal_marsh'
      ? 0.74
      : biomeId === 'fungal_hollow'
        ? 0.66
        : biomeId === 'dry_steppe'
          ? 0.44
          : biomeId === 'volcanic_ashland'
            ? 0.5
            : 0.64;
  const mistCap =
    biomeId === 'coastal_marsh'
      ? 1.0
      : biomeId === 'fungal_hollow'
        ? 0.98
        : biomeId === 'volcanic_ashland'
          ? 0.84
          : biomeId === 'dry_steppe'
            ? 0.74
            : 0.94;

  const sunFactor = clamp01(rawSun);
  const mistFactor = clamp01(Math.max(rawMistPeak, rawMistTail) * mistCap);
  const rainFactor = clamp01(rawRain * rainCap);

  // Biome secondary atmospheres respond dynamically to shelter and moisture conditions
  const breezeFactor =
    biomeId === 'coastal_marsh'
      ? clamp01(0.26 + sunFactor * 0.26 + (conditions.shelter < 46 ? 0.14 : 0))
      : biomeId === 'dry_steppe'
        ? clamp01(sunFactor * 0.34 + (conditions.shelter < 54 ? 0.22 : 0.06))
        : biomeId === 'volcanic_ashland'
          ? clamp01(sunFactor * 0.22 + (conditions.shelter < 46 ? 0.22 : 0.04))
          : conditions.shelter < 50
            ? clamp01(sunFactor * 0.35)
            : 0;

  const ashFactor =
    biomeId === 'volcanic_ashland'
      ? clamp01(
          (1 - rainFactor * 0.9) *
            (conditions.shelter < 48 ? 0.48 : 0.18) *
            (0.45 + sunFactor * 0.45 + (conditions.moisture < 36 ? 0.25 : 0)),
        )
      : 0;

  const sporeFactor =
    biomeId === 'fungal_hollow'
      ? clamp01(
          mistFactor * 0.78 +
            (conditions.moisture >= 58 && conditions.shelter >= 58 ? 0.22 : 0.06),
        )
      : 0;

  const droughtFactor =
    biomeId === 'dry_steppe' && conditions.moisture < 24
      ? clamp01(sunFactor * ((24 - conditions.moisture) / 7) * 0.5)
      : biomeId === 'coastal_marsh' && conditions.moisture < 40
        ? clamp01(sunFactor * ((40 - conditions.moisture) / 8) * 0.42)
        : 0;

  // Determine dominant cycle phase & compatible WeatherState
  let phase: WeatherCyclePhase = 'sunny';
  let weather: WeatherState = 'clear';

  if (rainFactor >= 0.28) {
    phase = 'light_rain';
    weather = 'rain';
  } else if (mistFactor >= 0.34) {
    phase = 'misty';
    weather = biomeId === 'fungal_hollow' && sporeFactor >= 0.5 ? 'spores' : 'mist';
  } else {
    phase = 'sunny';
    if (biomeId === 'coastal_marsh' && sunFactor < 0.75 && breezeFactor >= 0.3) {
      weather = 'breeze';
    } else if (biomeId === 'dry_steppe' && sunFactor < 0.78 && breezeFactor >= 0.28) {
      weather = 'breeze';
    } else if (biomeId === 'volcanic_ashland' && ashFactor >= 0.36 && sunFactor < 0.65) {
      weather = 'ash_wind';
    } else {
      weather = 'clear';
    }
  }

  target.weather = weather;
  target.phase = phase;
  target.label = formatWeatherCycleLabel(weather, phase);
  target.sunFactor = sunFactor;
  target.mistFactor = mistFactor;
  target.rainFactor = rainFactor;
  target.breezeFactor = breezeFactor;
  target.droughtFactor = droughtFactor;
  target.ashFactor = ashFactor;
  target.sporeFactor = sporeFactor;
  return target;
}

export function formatWeatherCycleLabel(
  weather: WeatherState,
  phase?: WeatherCyclePhase,
): string {
  if (weather === 'rain' || phase === 'light_rain') return 'Light Rain';
  if (weather === 'mist') return 'Misty';
  if (weather === 'spores') return 'Spore Mist';
  if (weather === 'ash_wind') return 'Ash Drift';
  if (weather === 'drought') return 'Dry Sun';
  if (weather === 'breeze') return 'Sun & Breeze';
  return 'Sunny';
}
