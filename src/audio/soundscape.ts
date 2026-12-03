import { LayerSlot, StartingRelicId, TendAction, WeatherCyclePhase } from '../types/world';

const SOUND_MUTED_KEY = 'atoll_sound_muted_v1';

// Soft C-major / F-lydian inspired pentatonic palette (warm acoustic bell/marimba range)
const PENTATONIC_HZ = [
  261.63, // C4
  293.66, // D4
  329.63, // E4
  392.0, // G4
  440.0, // A4
  523.25, // C5
  587.33, // D5
  659.25, // E5
  783.99, // G5
  880.0, // A5
  1046.5, // C6
];

let audioCtx: AudioContext | null = null;
let masterGain: GainNode | null = null;
let cachedMuted: boolean | null = null;
let cachedAirSwellBuffer: AudioBuffer | null = null;
let cachedAirSwellSampleRate = 0;

function readInitialMuted(): boolean {
  if (cachedMuted !== null) return cachedMuted;
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      cachedMuted = window.localStorage.getItem(SOUND_MUTED_KEY) === '1';
      return cachedMuted;
    }
  } catch {
    // Ignore storage restriction errors
  }
  cachedMuted = false;
  return false;
}

export function isSoundMuted(): boolean {
  return readInitialMuted();
}

export function setSoundMuted(muted: boolean): boolean {
  cachedMuted = muted;
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      window.localStorage.setItem(SOUND_MUTED_KEY, muted ? '1' : '0');
    }
  } catch {
    // Ignore storage restriction errors
  }
  if (!muted) {
    getReadyAudio();
  }
  if (masterGain && audioCtx) {
    try {
      masterGain.gain.setTargetAtTime(muted ? 0 : 0.24, audioCtx.currentTime, 0.03);
    } catch {
      // Ignore audio state errors
    }
  }
  return muted;
}

export function toggleSoundMuted(): boolean {
  return setSoundMuted(!isSoundMuted());
}

function getReadyAudio(): { ctx: AudioContext; out: GainNode } | null {
  if (isSoundMuted()) return null;
  if (typeof window === 'undefined') return null;

  const AudioCtx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!AudioCtx) return null;

  try {
    if (!audioCtx) {
      audioCtx = new AudioCtx();
      masterGain = audioCtx.createGain();
      masterGain.gain.value = 0.24;
      masterGain.connect(audioCtx.destination);
    }
    if (audioCtx.state === 'suspended') {
      void audioCtx.resume().catch(() => undefined);
    }
    if (!masterGain) return null;
    return { ctx: audioCtx, out: masterGain };
  } catch {
    return null;
  }
}

export function unlockAudioContext(): void {
  if (isSoundMuted()) return;
  getReadyAudio();
}

// --- Subtle Continuous Weather Ambient Bed & Phase Transition Triggers ---
let ambientStarted = false;
let mistBedGain: GainNode | null = null;
let rainBedGain: GainNode | null = null;
let lastWeatherSfxAt = 0;

function ensureAmbientBed(): boolean {
  if (ambientStarted && mistBedGain && rainBedGain) return true;
  const ready = getReadyAudio();
  if (!ready || ready.ctx.state !== 'running') return false;

  const { ctx, out } = ready;
  try {
    // 2.5s seamless pink-tinted noise buffer for organic wind/mist & light drizzle texture
    const length = Math.floor(ctx.sampleRate * 2.5);
    const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    let b0 = 0;
    let b1 = 0;
    let b2 = 0;
    for (let i = 0; i < length; i++) {
      const white = Math.random() * 2 - 1;
      b0 = 0.99765 * b0 + white * 0.099046;
      b1 = 0.963 * b1 + white * 0.2965164;
      b2 = 0.57 * b2 + white * 1.0526913;
      const pink = (b0 + b1 + b2 + white * 0.1848) * 0.11;
      data[i] = Math.max(-1, Math.min(1, pink));
    }
    // Crossfade start/end 400 samples for seamless loop
    const fadeSamples = Math.min(400, Math.floor(length * 0.05));
    for (let i = 0; i < fadeSamples; i++) {
      const w = i / fadeSamples;
      const endIdx = length - fadeSamples + i;
      data[i] = data[i] * w + data[endIdx] * (1 - w);
    }

    const src = ctx.createBufferSource();
    src.buffer = buffer;
    src.loop = true;

    // Warm coastal mist air bed
    const mistFilter = ctx.createBiquadFilter();
    mistFilter.type = 'lowpass';
    mistFilter.frequency.value = 380;
    mistFilter.Q.value = 0.7;
    const mGain = ctx.createGain();
    mGain.gain.value = 0;
    src.connect(mistFilter);
    mistFilter.connect(mGain);
    mGain.connect(out);

    // Light rain drizzle shimmer bed
    const rainBand = ctx.createBiquadFilter();
    rainBand.type = 'bandpass';
    rainBand.frequency.value = 1420;
    rainBand.Q.value = 0.58;
    const rainSoftener = ctx.createBiquadFilter();
    rainSoftener.type = 'lowpass';
    rainSoftener.frequency.value = 3100;
    const rGain = ctx.createGain();
    rGain.gain.value = 0;
    src.connect(rainBand);
    rainBand.connect(rainSoftener);
    rainSoftener.connect(rGain);
    rGain.connect(out);

    src.start();
    mistBedGain = mGain;
    rainBedGain = rGain;
    ambientStarted = true;
    return true;
  } catch {
    return false;
  }
}

function getSharedAirSwellBuffer(ctx: AudioContext): AudioBuffer {
  if (cachedAirSwellBuffer && cachedAirSwellSampleRate === ctx.sampleRate) {
    return cachedAirSwellBuffer;
  }
  const length = Math.max(4096, Math.floor(ctx.sampleRate * 2.0));
  const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
  const ch = buffer.getChannelData(0);
  let last = 0;
  for (let i = 0; i < length; i++) {
    const white = Math.random() * 2 - 1;
    last = (last + 0.04 * white) / 1.04;
    ch[i] = last * 2.4;
  }
  cachedAirSwellBuffer = buffer;
  cachedAirSwellSampleRate = ctx.sampleRate;
  return buffer;
}

function playFilteredAirSwell(
  centerHz: number,
  q: number,
  durationSec: number,
  peakGain: number,
): void {
  const ready = getReadyAudio();
  if (!ready || ready.ctx.state !== 'running') return;
  const { ctx, out } = ready;

  try {
    const buffer = getSharedAirSwellBuffer(ctx);
    const src = ctx.createBufferSource();
    src.buffer = buffer;
    src.loop = true;

    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = centerHz;
    filter.Q.value = q;

    const gain = ctx.createGain();
    const t0 = ctx.currentTime;
    gain.gain.setValueAtTime(0.0001, t0);
    gain.gain.linearRampToValueAtTime(peakGain, t0 + durationSec * 0.36);
    gain.gain.exponentialRampToValueAtTime(0.0001, t0 + durationSec);

    src.connect(filter);
    filter.connect(gain);
    gain.connect(out);
    const offsetSec = Math.random() * Math.max(0.1, buffer.duration - 0.1);
    src.start(t0, offsetSec);
    src.stop(t0 + durationSec + 0.04);
    src.onended = () => {
      try {
        src.disconnect();
        filter.disconnect();
        gain.disconnect();
      } catch {
        // Ignore teardown race
      }
    };
  } catch {
    // Ignore audio buffer errors
  }
}

export function updateWeatherAmbientAudio(
  mistAmount: number,
  rainAmount: number,
  active: boolean,
): void {
  if (!active || isSoundMuted()) {
    pauseWeatherAmbientAudio();
    return;
  }
  if (!ambientStarted) {
    if (mistAmount < 0.08 && rainAmount < 0.08) return;
    if (!ensureAmbientBed()) return;
  }
  if (!audioCtx || audioCtx.state !== 'running' || !mistBedGain || !rainBedGain) return;

  try {
    const now = audioCtx.currentTime;
    const targetMist = Math.max(0, Math.min(1, mistAmount)) * 0.032;
    const targetRain = Math.max(0, Math.min(1, rainAmount)) * 0.052;
    mistBedGain.gain.setTargetAtTime(targetMist, now, 0.85);
    rainBedGain.gain.setTargetAtTime(targetRain, now, 0.85);
  } catch {
    // Ignore audio context state races
  }
}

export function pauseWeatherAmbientAudio(): void {
  if (!ambientStarted || !audioCtx || !mistBedGain || !rainBedGain) return;
  try {
    const now = audioCtx.currentTime;
    mistBedGain.gain.setTargetAtTime(0, now, 0.18);
    rainBedGain.gain.setTargetAtTime(0, now, 0.18);
  } catch {
    // Ignore teardown race
  }
}

// --- Subtle Continuous Harmonic Relic Hum ---
let relicHumStarted = false;
let relicHumGain: GainNode | null = null;
let relicHumOscA: OscillatorNode | null = null;
let relicHumOscB: OscillatorNode | null = null;
let relicHumFilter: BiquadFilterNode | null = null;
let activeHumRelicId: StartingRelicId | null = null;

function ensureRelicHumNodes(): boolean {
  if (relicHumStarted && relicHumGain && relicHumOscA && relicHumOscB && relicHumFilter) {
    return true;
  }
  const ready = getReadyAudio();
  if (!ready || ready.ctx.state !== 'running') return false;
  const { ctx, out } = ready;

  try {
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 520;
    filter.Q.value = 0.7;

    const gain = ctx.createGain();
    gain.gain.value = 0;

    const oscA = ctx.createOscillator();
    oscA.type = 'sine';
    oscA.frequency.value = 220;

    const oscB = ctx.createOscillator();
    oscB.type = 'sine';
    oscB.frequency.value = 329.63;

    const bGain = ctx.createGain();
    bGain.gain.value = 0.42;

    oscA.connect(filter);
    oscB.connect(bGain);
    bGain.connect(filter);
    filter.connect(gain);
    gain.connect(out);

    oscA.start();
    oscB.start();

    relicHumFilter = filter;
    relicHumGain = gain;
    relicHumOscA = oscA;
    relicHumOscB = oscB;
    relicHumStarted = true;
    return true;
  } catch {
    return false;
  }
}

export function updateRelicHumAudio(
  relicId: StartingRelicId,
  hovered: boolean,
  expanded: boolean,
  active: boolean,
): void {
  if (!active || isSoundMuted()) {
    pauseRelicHumAudio();
    return;
  }
  if (!relicHumStarted && !ensureRelicHumNodes()) return;
  if (!audioCtx || audioCtx.state !== 'running' || !relicHumGain || !relicHumOscA || !relicHumOscB || !relicHumFilter) {
    return;
  }

  try {
    const now = audioCtx.currentTime;
    if (activeHumRelicId !== relicId) {
      activeHumRelicId = relicId;
      if (relicId === 'golden_crescent') {
        relicHumOscA.type = 'sine';
        relicHumOscB.type = 'sine';
        relicHumOscA.frequency.setTargetAtTime(220.0, now, 0.15); // A3 warm sunlit hum
        relicHumOscB.frequency.setTargetAtTime(329.63, now, 0.15); // E4 fifth
        relicHumFilter.frequency.setTargetAtTime(620, now, 0.2);
      } else if (relicId === 'crystal_geode') {
        relicHumOscA.type = 'sine';
        relicHumOscB.type = 'sine';
        relicHumOscA.frequency.setTargetAtTime(392.0, now, 0.15); // G4 crystalline
        relicHumOscB.frequency.setTargetAtTime(587.33, now, 0.15); // D5 shimmer
        relicHumFilter.frequency.setTargetAtTime(920, now, 0.2);
      } else {
        relicHumOscA.type = 'triangle';
        relicHumOscB.type = 'sine';
        relicHumOscA.frequency.setTargetAtTime(146.83, now, 0.15); // D3 primeval copper hum
        relicHumOscB.frequency.setTargetAtTime(221.2, now, 0.15); // Gentle 1.2Hz copper beat
        relicHumFilter.frequency.setTargetAtTime(380, now, 0.2);
      }
    }

    const baseGain = hovered ? 0.024 : expanded ? 0.017 : 0.01;
    relicHumGain.gain.setTargetAtTime(baseGain, now, 0.45);
  } catch {
    // Ignore audio context state races
  }
}

export function pauseRelicHumAudio(): void {
  if (!relicHumStarted || !audioCtx || !relicHumGain) return;
  try {
    relicHumGain.gain.setTargetAtTime(0, audioCtx.currentTime, 0.18);
  } catch {
    // Ignore teardown race
  }
}

export function playRelicTapSound(relicId: StartingRelicId, opening: boolean): void {
  if (isSoundMuted()) return;
  if (relicId === 'golden_crescent') {
    const notes = opening ? [440.0, 554.37, 659.25, 880.0] : [659.25, 440.0];
    notes.forEach((hz, idx) => {
      playTone(hz, {
        type: 'sine',
        overtoneType: 'triangle',
        overtoneLevel: 0.16,
        delay: idx * 0.06,
        attack: 0.012,
        decay: opening ? 0.65 : 0.36,
        peak: opening ? 0.08 : 0.06,
      });
    });
  } else if (relicId === 'crystal_geode') {
    const notes = opening ? [587.33, 783.99, 1046.5] : [783.99, 587.33];
    notes.forEach((hz, idx) => {
      playTone(hz, {
        type: 'sine',
        overtoneType: 'sine',
        overtoneRatio: 2.004,
        overtoneLevel: 0.2,
        delay: idx * 0.055,
        attack: 0.008,
        decay: opening ? 0.72 : 0.34,
        peak: opening ? 0.075 : 0.055,
      });
    });
  } else {
    // Primeval copper bell-gong harmonic
    const notes = opening ? [220.0, 329.63, 440.0] : [329.63, 220.0];
    notes.forEach((hz, idx) => {
      playTone(hz, {
        type: 'triangle',
        overtoneType: 'sine',
        overtoneRatio: 2.0,
        overtoneLevel: 0.18,
        delay: idx * 0.07,
        attack: 0.014,
        decay: opening ? 0.85 : 0.42,
        peak: opening ? 0.085 : 0.06,
      });
    });
  }
}

export function playRelicMoveSound(
  relicId: StartingRelicId,
  stage: 'pickup' | 'place',
): void {
  if (isSoundMuted()) return;
  const baseHz =
    relicId === 'golden_crescent' ? 440 : relicId === 'crystal_geode' ? 587.33 : 293.66;
  if (stage === 'pickup') {
    playTone(baseHz, {
      type: 'sine',
      overtoneLevel: 0.14,
      attack: 0.014,
      decay: 0.28,
      peak: 0.065,
      glideTo: baseHz * 1.12,
    });
  } else {
    playTone(baseHz * 1.12, {
      type: 'triangle',
      overtoneLevel: 0.12,
      attack: 0.008,
      decay: 0.24,
      peak: 0.07,
      glideTo: baseHz * 0.75,
    });
    playTone(baseHz * 1.5, {
      type: 'sine',
      overtoneLevel: 0.1,
      delay: 0.045,
      attack: 0.01,
      decay: 0.36,
      peak: 0.055,
    });
  }
}

export function playWeatherTransitionSound(phase: WeatherCyclePhase): void {
  if (isSoundMuted()) return;
  const ready = getReadyAudio();
  if (!ready || ready.ctx.state !== 'running') return;

  const nowMs = Date.now();
  if (nowMs - lastWeatherSfxAt < 2500) return;
  lastWeatherSfxAt = nowMs;

  if (phase === 'sunny') {
    // Warm sunlit clearing: soft airy breeze swell + gentle open-fifth chime
    playFilteredAirSwell(620, 0.9, 1.5, 0.032);
    playTone(523.25, {
      type: 'sine',
      overtoneLevel: 0.14,
      delay: 0.06,
      attack: 0.025,
      decay: 0.72,
      peak: 0.065,
    });
    playTone(783.99, {
      type: 'sine',
      overtoneLevel: 0.12,
      delay: 0.18,
      attack: 0.025,
      decay: 0.88,
      peak: 0.055,
    });
  } else if (phase === 'misty') {
    // Soft coastal mist roll-in: low-passed mist swell + muted dreamy harmonic
    playFilteredAirSwell(340, 0.75, 2.1, 0.045);
    playTone(293.66, {
      type: 'sine',
      overtoneLevel: 0.08,
      delay: 0.12,
      attack: 0.05,
      decay: 0.9,
      peak: 0.05,
    });
    playTone(440.0, {
      type: 'sine',
      overtoneLevel: 0.06,
      delay: 0.28,
      attack: 0.05,
      decay: 1.05,
      peak: 0.042,
    });
  } else {
    // Light rain onset: gentle drizzle air + organic staggered droplet plinks
    playFilteredAirSwell(1180, 0.65, 1.9, 0.038);
    const drops = [659.25, 880.0, 587.33, 1046.5, 783.99];
    drops.forEach((hz, idx) => {
      playTone(hz, {
        type: 'sine',
        overtoneLevel: 0.05,
        delay: 0.08 + idx * 0.145,
        attack: 0.006,
        decay: 0.26,
        peak: 0.045 - idx * 0.004,
        glideTo: hz * 1.18,
      });
    });
  }
}

function playTone(
  freq: number,
  options: {
    type?: OscillatorType;
    overtoneType?: OscillatorType;
    overtoneRatio?: number;
    overtoneLevel?: number;
    delay?: number;
    attack?: number;
    decay?: number;
    peak?: number;
    glideTo?: number;
  } = {},
): void {
  const ready = getReadyAudio();
  if (!ready) return;

  const { ctx, out } = ready;
  const {
    type = 'sine',
    overtoneType = 'triangle',
    overtoneRatio = 2.0,
    overtoneLevel = 0.16,
    delay = 0,
    attack = 0.014,
    decay = 0.55,
    peak = 0.11,
    glideTo,
  } = options;

  try {
    const t0 = ctx.currentTime + delay;
    const tStop = t0 + attack + decay + 0.04;

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, t0);
    gain.gain.linearRampToValueAtTime(Math.min(0.16, peak), t0 + attack);
    gain.gain.exponentialRampToValueAtTime(0.0001, t0 + attack + decay);

    const osc = ctx.createOscillator();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t0);
    if (glideTo !== undefined) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(40, glideTo), t0 + attack + decay * 0.45);
    }
    osc.connect(gain);

    let overtone: OscillatorNode | null = null;
    let overtoneGain: GainNode | null = null;
    if (overtoneLevel > 0.01) {
      overtone = ctx.createOscillator();
      overtone.type = overtoneType;
      overtone.frequency.setValueAtTime(freq * overtoneRatio, t0);
      overtoneGain = ctx.createGain();
      overtoneGain.gain.value = overtoneLevel;
      overtone.connect(overtoneGain);
      overtoneGain.connect(gain);
    }

    gain.connect(out);
    osc.start(t0);
    osc.stop(tStop);
    if (overtone) {
      overtone.start(t0);
      overtone.stop(tStop);
    }

    osc.onended = () => {
      try {
        osc.disconnect();
        overtone?.disconnect();
        overtoneGain?.disconnect();
        gain.disconnect();
      } catch {
        // Ignore teardown race
      }
    };
  } catch {
    // Audio playback should never throw into UI handlers
  }
}

export function playTendSound(action: TendAction): void {
  if (action === 'moisture') {
    // Soft mist hush + cascading raindrop chimes
    playFilteredAirSwell(920, 0.45, 0.85, 0.032);
    playTone(587.33, {
      type: 'sine',
      overtoneLevel: 0.08,
      attack: 0.008,
      decay: 0.34,
      peak: 0.082,
      glideTo: 783.99,
    });
    playTone(880.0, {
      type: 'sine',
      overtoneLevel: 0.05,
      delay: 0.075,
      attack: 0.009,
      decay: 0.4,
      peak: 0.062,
    });
    playTone(1046.5, {
      type: 'sine',
      overtoneLevel: 0,
      delay: 0.16,
      attack: 0.01,
      decay: 0.46,
      peak: 0.044,
    });
  } else if (action === 'shelter') {
    // Calming cedar windbreak hush + warm settled triad
    playFilteredAirSwell(310, 0.65, 0.95, 0.036);
    playTone(261.63, { type: 'triangle', overtoneLevel: 0.07, attack: 0.014, decay: 0.44, peak: 0.08 });
    playTone(329.63, {
      type: 'sine',
      overtoneLevel: 0.05,
      delay: 0.035,
      attack: 0.016,
      decay: 0.48,
      peak: 0.068,
    });
    playTone(392.0, {
      type: 'sine',
      overtoneLevel: 0.06,
      delay: 0.075,
      attack: 0.016,
      decay: 0.54,
      peak: 0.066,
    });
  } else if (action === 'soil') {
    // Gentle loamy brush swell + grounded humus fifth & warm harmonic
    playFilteredAirSwell(420, 0.8, 0.72, 0.032);
    playTone(220.0, { type: 'triangle', overtoneLevel: 0.05, attack: 0.016, decay: 0.4, peak: 0.07 });
    playTone(293.66, {
      type: 'triangle',
      overtoneLevel: 0.07,
      delay: 0.035,
      attack: 0.015,
      decay: 0.44,
      peak: 0.078,
    });
    playTone(440.0, {
      type: 'sine',
      overtoneLevel: 0.08,
      delay: 0.085,
      attack: 0.018,
      decay: 0.5,
      peak: 0.064,
    });
  } else {
    // Luminous rising nurture blossom: 4 ascending bell voices + airy shimmer
    playFilteredAirSwell(1100, 0.7, 0.85, 0.024);
    playTone(523.25, { type: 'sine', overtoneLevel: 0.14, attack: 0.012, decay: 0.52, peak: 0.088 });
    playTone(659.25, {
      type: 'sine',
      overtoneLevel: 0.12,
      delay: 0.06,
      attack: 0.012,
      decay: 0.58,
      peak: 0.078,
    });
    playTone(783.99, {
      type: 'sine',
      overtoneLevel: 0.1,
      delay: 0.125,
      attack: 0.014,
      decay: 0.64,
      peak: 0.068,
    });
    playTone(1046.5, {
      type: 'sine',
      overtoneLevel: 0.06,
      delay: 0.195,
      attack: 0.016,
      decay: 0.72,
      peak: 0.048,
    });
  }
}

export function playRechargeTapSound(): void {
  // Calm, non-punishing hollow wooden breath when tends are resting
  playFilteredAirSwell(360, 0.8, 0.35, 0.018);
  playTone(196.0, {
    type: 'sine',
    overtoneLevel: 0.04,
    attack: 0.012,
    decay: 0.22,
    peak: 0.04,
    glideTo: 174.61,
  });
}

export function playEmergeChime(slot: LayerSlot, isBiome = false): void {
  const baseIdx = Math.min(PENTATONIC_HZ.length - 4, Math.max(0, slot - 1));
  if (isBiome) {
    playTone(196.0, { type: 'triangle', overtoneLevel: 0.08, attack: 0.03, decay: 0.85, peak: 0.08 });
  }
  playTone(PENTATONIC_HZ[baseIdx], { attack: 0.014, decay: 0.65, peak: 0.095 });
  playTone(PENTATONIC_HZ[baseIdx + 1], { delay: 0.085, attack: 0.014, decay: 0.7, peak: 0.085 });
  playTone(PENTATONIC_HZ[baseIdx + 3], { delay: 0.17, attack: 0.014, decay: 0.9, peak: 0.09 });
}

export function playMilestoneChime(): void {
  const notes = [587.33, 659.25, 880.0, 1046.5];
  notes.forEach((hz, idx) => {
    playTone(hz, {
      type: 'sine',
      overtoneType: 'triangle',
      overtoneRatio: 2.005,
      overtoneLevel: 0.18,
      delay: idx * 0.085,
      attack: 0.014,
      decay: 0.85 + idx * 0.12,
      peak: 0.09,
    });
  });
}

export function playBuildPlotSound(kind: 'add' | 'remove' | 'limit'): void {
  if (kind === 'add') {
    playTone(329.63, { type: 'triangle', overtoneLevel: 0.1, attack: 0.008, decay: 0.28, peak: 0.085 });
    playTone(523.25, { delay: 0.06, attack: 0.01, decay: 0.36, peak: 0.08 });
  } else if (kind === 'remove') {
    playTone(440.0, { type: 'sine', overtoneLevel: 0.05, attack: 0.008, decay: 0.24, peak: 0.07 });
    playTone(329.63, { delay: 0.055, attack: 0.008, decay: 0.26, peak: 0.06 });
  } else {
    playTone(220.0, { type: 'triangle', overtoneLevel: 0, attack: 0.008, decay: 0.14, peak: 0.06 });
    playTone(196.0, { type: 'triangle', overtoneLevel: 0, delay: 0.09, attack: 0.008, decay: 0.16, peak: 0.055 });
  }
}

export function playObservatoryToggleSound(enabled: boolean): void {
  if (enabled) {
    [523.25, 783.99, 1046.5].forEach((hz, i) => {
      playTone(hz, {
        type: 'sine',
        overtoneLevel: 0.2,
        overtoneRatio: 2.0,
        delay: i * 0.075,
        attack: 0.018,
        decay: 0.95,
        peak: 0.085,
      });
    });
  } else {
    [783.99, 587.33, 392.0].forEach((hz, i) => {
      playTone(hz, {
        type: 'sine',
        overtoneLevel: 0.08,
        delay: i * 0.07,
        attack: 0.014,
        decay: 0.55,
        peak: 0.07,
      });
    });
  }
}

export function playUiSteerSound(): void {
  playTone(659.25, {
    type: 'sine',
    overtoneLevel: 0.08,
    attack: 0.008,
    decay: 0.24,
    peak: 0.06,
  });
}

export function playSubIslandSound(kind: 'unlock' | 'grow' | 'remove' | 'relic' | 'interact'): void {
  if (kind === 'unlock') {
    const chord = [392.0, 523.25, 659.25, 783.99, 1046.5];
    chord.forEach((hz, i) => {
      playTone(hz, {
        type: 'sine',
        overtoneType: 'triangle',
        overtoneRatio: 2.0,
        overtoneLevel: 0.22,
        delay: i * 0.085,
        attack: 0.016,
        decay: 0.95 + i * 0.1,
        peak: 0.085,
      });
    });
  } else if (kind === 'grow') {
    playTone(392.0, { type: 'triangle', overtoneLevel: 0.12, attack: 0.012, decay: 0.48, peak: 0.085 });
    playTone(587.33, { delay: 0.075, attack: 0.014, decay: 0.62, peak: 0.085 });
    playTone(880.0, { delay: 0.16, attack: 0.014, decay: 0.78, peak: 0.075 });
  } else if (kind === 'remove') {
    playTone(523.25, { type: 'sine', overtoneLevel: 0.06, attack: 0.01, decay: 0.3, peak: 0.07 });
    playTone(392.0, { delay: 0.06, attack: 0.01, decay: 0.34, peak: 0.06 });
  } else if (kind === 'relic') {
    // Ethereal glowing fifth shimmer for Luminescent Relic / Geode
    playTone(523.25, {
      type: 'sine',
      overtoneType: 'triangle',
      overtoneRatio: 2.005,
      overtoneLevel: 0.24,
      attack: 0.018,
      decay: 0.95,
      peak: 0.085,
    });
    playTone(783.99, {
      type: 'sine',
      overtoneLevel: 0.18,
      delay: 0.06,
      attack: 0.018,
      decay: 1.05,
      peak: 0.075,
    });
    playTone(1046.5, {
      type: 'sine',
      overtoneLevel: 0.08,
      delay: 0.14,
      attack: 0.02,
      decay: 1.15,
      peak: 0.06,
    });
  } else {
    playTone(587.33, { type: 'sine', overtoneLevel: 0.14, attack: 0.01, decay: 0.45, peak: 0.075 });
    playTone(880.0, { delay: 0.065, attack: 0.012, decay: 0.52, peak: 0.065 });
  }
}

export function playBellTowerChime(hourChimeCount = 1, isCarillon = false): void {
  if (isSoundMuted()) return;
  const tolls = Math.max(1, Math.min(isCarillon ? 4 : 3, Math.round(hourChimeCount + (isCarillon ? 1 : 0))));
  // Warm bronze belfry bells: fifth-octave partial + gentle overtone shimmer
  const baseNotes = isCarillon
    ? [392.0, 493.88, 587.33, 659.25, 783.99]
    : [392.0, 523.25, 587.33];
  const peakGain = isCarillon ? 0.056 : 0.072;
  const decaySec = isCarillon ? 1.85 : 1.55;
  for (let i = 0; i < tolls; i++) {
    const hz = baseNotes[i % baseNotes.length];
    const delay = i * (isCarillon ? 0.42 : 0.48);
    playTone(hz, {
      type: 'sine',
      overtoneType: 'triangle',
      overtoneRatio: 2.008,
      overtoneLevel: isCarillon ? 0.12 : 0.14,
      delay,
      attack: 0.02,
      decay: decaySec,
      peak: peakGain,
    });
    playTone(hz * 1.498, {
      type: 'sine',
      overtoneLevel: 0,
      delay: delay + 0.01,
      attack: 0.014,
      decay: 0.95,
      peak: isCarillon ? 0.022 : 0.028,
    });
  }
}

let personGreetingPhase = 0;

export function playWorldTouchSound(
  kind:
    | 'tent'
    | 'person'
    | 'chimney'
    | 'campfire'
    | 'anvil'
    | 'building'
    | 'windmill'
    | 'bell'
    | 'water'
    | 'monolith'
    | 'temple'
    | 'observatory',
  bellKind?: 'pod' | 'carillon',
): void {
  if (isSoundMuted()) return;
  if (kind === 'tent') {
    // Soft canvas breeze rustle
    playFilteredAirSwell(760, 1.1, 0.42, 0.028);
    playTone(329.63, { type: 'sine', overtoneLevel: 0.04, delay: 0.03, attack: 0.014, decay: 0.24, peak: 0.032 });
  } else if (kind === 'person') {
    const pairs: Array<[number, number]> = [
      [523.25, 659.25],
      [587.33, 783.99],
      [659.25, 880.0],
    ];
    const [a, b] = pairs[personGreetingPhase % pairs.length];
    personGreetingPhase++;
    playTone(a, { type: 'sine', overtoneLevel: 0.08, attack: 0.008, decay: 0.22, peak: 0.055 });
    playTone(b, { type: 'sine', overtoneLevel: 0.06, delay: 0.065, attack: 0.008, decay: 0.3, peak: 0.052 });
  } else if (kind === 'chimney') {
    // Warm rising chimney puff
    playFilteredAirSwell(440, 0.9, 0.4, 0.024);
    playTone(293.66, { type: 'triangle', overtoneLevel: 0.05, attack: 0.012, decay: 0.32, peak: 0.045 });
    playTone(440.0, { type: 'sine', overtoneLevel: 0.04, delay: 0.05, attack: 0.014, decay: 0.36, peak: 0.038 });
  } else if (kind === 'campfire') {
    playFilteredAirSwell(520, 0.8, 0.44, 0.028);
    playTone(261.63, { type: 'triangle', overtoneLevel: 0.06, attack: 0.012, decay: 0.34, peak: 0.048 });
    playTone(392.0, { type: 'sine', overtoneLevel: 0.06, delay: 0.055, attack: 0.014, decay: 0.4, peak: 0.042 });
  } else if (kind === 'anvil') {
    // Soft metallic forge ring + bellows puff
    playFilteredAirSwell(620, 0.9, 0.35, 0.022);
    playTone(880.0, { type: 'sine', overtoneType: 'triangle', overtoneRatio: 2.01, overtoneLevel: 0.2, attack: 0.004, decay: 0.72, peak: 0.052 });
    playTone(1318.51, { type: 'sine', overtoneLevel: 0.08, delay: 0.015, attack: 0.004, decay: 0.45, peak: 0.026 });
  } else if (kind === 'windmill') {
    playFilteredAirSwell(740, 0.75, 0.62, 0.03);
    playTone(392.0, { type: 'triangle', overtoneLevel: 0.06, delay: 0.04, attack: 0.014, decay: 0.42, peak: 0.044 });
  } else if (kind === 'bell') {
    playBellTowerChime(1, bellKind === 'carillon');
  } else if (kind === 'water') {
    playFilteredAirSwell(900, 1.3, 0.34, 0.02);
    playTone(587.33, { type: 'sine', overtoneLevel: 0.04, attack: 0.008, decay: 0.36, peak: 0.05, glideTo: 659.25 });
    playTone(880.0, { type: 'sine', overtoneLevel: 0.04, delay: 0.085, attack: 0.01, decay: 0.42, peak: 0.036 });
  } else if (kind === 'monolith') {
    playTone(293.66, { type: 'sine', overtoneLevel: 0.14, attack: 0.02, decay: 0.85, peak: 0.055 });
    playTone(440.0, { type: 'sine', overtoneLevel: 0.1, delay: 0.06, attack: 0.02, decay: 0.9, peak: 0.048 });
  } else if (kind === 'temple') {
    playTone(392.0, { type: 'sine', overtoneLevel: 0.12, attack: 0.018, decay: 0.88, peak: 0.056 });
    playTone(587.33, { type: 'sine', overtoneLevel: 0.12, delay: 0.07, attack: 0.018, decay: 0.96, peak: 0.052 });
  } else if (kind === 'building') {
    playTone(329.63, { type: 'triangle', overtoneLevel: 0.06, attack: 0.01, decay: 0.28, peak: 0.046 });
    playTone(493.88, { type: 'sine', overtoneLevel: 0.05, delay: 0.05, attack: 0.012, decay: 0.34, peak: 0.04 });
  } else {
    playObservatoryToggleSound(true);
  }
}

export function playSpeciesSpottedSound(): void {
  if (isSoundMuted()) return;
  playTone(587.33, { type: 'sine', overtoneLevel: 0.08, attack: 0.01, decay: 0.28, peak: 0.058 });
  playTone(880.0, {
    type: 'sine',
    overtoneType: 'triangle',
    overtoneRatio: 2.0,
    overtoneLevel: 0.14,
    delay: 0.07,
    attack: 0.012,
    decay: 0.54,
    peak: 0.062,
  });
}

export function playNurtureAscendSound(): void {
  if (isSoundMuted()) return;
  const chord = [392.0, 493.88, 587.33, 783.99];
  chord.forEach((hz, i) => {
    playTone(hz, {
      type: 'sine',
      overtoneType: 'triangle',
      overtoneRatio: 2.0,
      overtoneLevel: 0.16,
      delay: i * 0.08,
      attack: 0.016,
      decay: 0.85 + i * 0.08,
      peak: 0.072,
    });
  });
}
