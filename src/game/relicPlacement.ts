import { BiomeId, LayerSlot, RelicPosition, VillageBuildId } from '../types/world';

export const ISLAND_RADIUS = 6.95;
export const POND_CENTER_X = 1.65;
export const POND_CENTER_Z = 0.85;
export const POND_RADIUS = 1.08;

export const DEFAULT_RELIC_POSITION: RelicPosition = { x: 0.85, z: 2.55 };
export const RELIC_CLEARANCE_RADIUS = 0.44;
export const RELIC_RIM_MARGIN = 0.62;

function clamp(val: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, val));
}

function smoothstep(x: number, min: number, max: number): number {
  if (x <= min) return 0;
  if (x >= max) return 1;
  const t = (x - min) / (max - min);
  return t * t * (3 - 2 * t);
}

function shortestAngleDiff(a: number, b: number): number {
  let d = (a - b) % (Math.PI * 2);
  if (d > Math.PI) d -= Math.PI * 2;
  if (d < -Math.PI) d += Math.PI * 2;
  return d;
}

/**
 * Deterministic organic coastline radius at polar angle `angle` (radians).
 * Produces gentle coves, rocky promontories, and a carved SE waterfall notch.
 */
export function islandRadiusAt(angle: number): number {
  const lobeA = 0.068 * Math.sin(angle * 3 - 0.45);
  const lobeB = 0.044 * Math.cos(angle * 5 + 1.15);
  const lobeC = 0.028 * Math.sin(angle * 2 + 0.85);
  const notchDist = Math.abs(shortestAngleDiff(angle, 0.69));
  const notchDip = Math.exp(-(notchDist * notchDist) / (0.16 * 0.16)) * 0.38;
  return ISLAND_RADIUS * (1 + lobeA + lobeB + lobeC) - notchDip;
}

export const WATERFALL_CLIFF_ANGLE = 0.69;
export const WATERFALL_EDGE_RADIUS = islandRadiusAt(WATERFALL_CLIFF_ANGLE) - 0.14;
export const WATERFALL_EDGE_X = Math.cos(WATERFALL_CLIFF_ANGLE) * WATERFALL_EDGE_RADIUS;
export const WATERFALL_EDGE_Z = Math.sin(WATERFALL_CLIFF_ANGLE) * WATERFALL_EDGE_RADIUS;

export function normalizedIslandRadius(x: number, z: number): number {
  const r = Math.hypot(x, z);
  if (r < 1e-5) return 0;
  const edge = islandRadiusAt(Math.atan2(z, x));
  return r / Math.max(0.5, edge);
}

export function distanceToPond(x: number, z: number): number {
  return Math.hypot(x - POND_CENTER_X, z - POND_CENTER_Z);
}

/**
 * Exact height of the island's sculpted top surface at (x, z).
 */
export function groundHeightAt(x: number, z: number): number {
  const normR = Math.min(1.06, normalizedIslandRadius(x, z));
  const dome = (1 - Math.min(1, normR * normR)) * 0.28;
  const rimBevel = normR > 0.85 ? Math.pow((normR - 0.85) / 0.21, 1.6) * 0.085 : 0;

  const nwDist = Math.hypot(x + 2.75, z + 2.05);
  const nwTerrace = (1 - smoothstep(nwDist, 1.0, 4.1)) * 0.25;

  const westDist = Math.hypot(x + 4.65, z + 0.75);
  const westRise = (1 - smoothstep(westDist, 0.7, 2.8)) * 0.14;

  const eastDist2 = (x - 4.15) * (x - 4.15) + (z + 1.75) * (z + 1.75);
  const eastRidge = Math.max(0, 1 - eastDist2 / 10.5) * 0.14;

  const swDist2 = (x + 3.15) * (x + 3.15) + (z - 2.65) * (z - 2.65);
  const swKnoll = Math.max(0, 1 - swDist2 / 9.8) * 0.11;

  const pDist = Math.hypot(x - POND_CENTER_X, z - POND_CENTER_Z);
  const pondDip =
    pDist < POND_RADIUS * 1.28
      ? (1 - smoothstep(pDist, POND_RADIUS * 0.45, POND_RADIUS * 1.28)) * 0.1
      : 0;

  let channelDip = 0;
  if (x > POND_CENTER_X + 0.3 && z > POND_CENTER_Z + 0.15) {
    const dirX = WATERFALL_EDGE_X - POND_CENTER_X;
    const dirZ = WATERFALL_EDGE_Z - POND_CENTER_Z;
    const len2 = dirX * dirX + dirZ * dirZ;
    const proj = clamp(((x - POND_CENTER_X) * dirX + (z - POND_CENTER_Z) * dirZ) / len2, 0, 1);
    const px = POND_CENTER_X + dirX * proj;
    const pz = POND_CENTER_Z + dirZ * proj;
    const perp = Math.hypot(x - px, z - pz);
    if (proj > 0.18 && perp < 0.52) {
      channelDip = (1 - smoothstep(perp, 0.08, 0.52)) * 0.055;
    }
  }

  return (
    0.26 +
    dome +
    nwTerrace +
    westRise +
    eastRidge +
    swKnoll -
    rimBevel -
    pondDip -
    channelDip
  );
}

export interface RelicPlacementContext {
  layer: number;
  biomeId: BiomeId | null;
  villageBuilds: readonly VillageBuildId[];
  monumentOptionId?: string;
}

const LAYER1_CRAGS: ReadonlyArray<readonly [number, number, number]> = [
  [-1.85, -3.55, 0.28],
  [2.85, -2.95, 0.24],
  [-4.15, 2.05, 0.28],
  [1.25, 3.15, 0.24],
  [-0.25, -4.25, 0.3],
  [-5.15, -2.55, 0.32],
  [4.85, -2.35, 0.28],
  [4.25, 3.95, 0.26],
  [-3.85, 4.15, 0.3],
  [1.45, -5.15, 0.28],
  [5.55, 0.65, 0.26],
  [-5.45, 0.95, 0.26],
];

const TREE_LOCATIONS: ReadonlyArray<readonly [number, number, number]> = [
  [0.75, -3.95, 0.36],
  [-2.15, -4.45, 0.34],
  [3.45, -3.45, 0.36],
  [5.15, -1.75, 0.36],
  [5.35, 2.15, 0.34],
  [2.25, 4.35, 0.36],
  [-1.65, 4.75, 0.34],
  [-4.85, 2.95, 0.36],
  [-5.55, 0.45, 0.36],
  [1.85, -4.75, 0.34],
];

const VILLAGE_OBSTACLES: Record<VillageBuildId, ReadonlyArray<readonly [number, number, number]>> = {
  cottages: [
    [-0.75, -2.85, 0.6],
    [1.85, -2.35, 0.6],
  ],
  campfire: [
    [-0.35, 1.85, 0.56],
    [0.62, -1.35, 0.44],
  ],
  hunting_tents: [
    [-3.75, 1.55, 0.54],
    [-4.75, 1.15, 0.54],
    [-3.08, 0.98, 0.28],
  ],
  anvil: [[3.25, -1.65, 0.6]],
  stable: [[4.55, -0.1, 0.72]],
  market_stall: [[-1.78, 0.68, 0.46]],
  reed_docks: [[-0.95, 3.05, 0.5]],
  herb_gardens: [
    [-2.75, 0.42, 0.42],
    [-2.35, -0.38, 0.42],
  ],
  bell_tower: [[0.42, -2.96, 0.56]],
  moss_library: [[-2.15, 3.78, 0.64]],
  tide_gate: [[2.18, 3.08, 0.64]],
};

function pushOutOfDisk(
  x: number,
  z: number,
  ox: number,
  oz: number,
  minDist: number,
): [number, number] {
  const dx = x - ox;
  const dz = z - oz;
  const dist = Math.hypot(dx, dz);
  if (dist >= minDist) return [x, z];
  if (dist < 1e-4) {
    // Deterministic fallback push direction toward central-south meadow
    return [ox + minDist * 0.5, oz + minDist * 0.866];
  }
  const scale = minDist / dist;
  return [ox + dx * scale, oz + dz * scale];
}

function pushOutOfSegment(
  x: number,
  z: number,
  ax: number,
  az: number,
  bx: number,
  bz: number,
  minPerpDist: number,
): [number, number] {
  const abx = bx - ax;
  const abz = bz - az;
  const abLen2 = abx * abx + abz * abz;
  if (abLen2 < 1e-5) return [x, z];
  const t = clamp(((x - ax) * abx + (z - az) * abz) / abLen2, 0, 1);
  const px = ax + abx * t;
  const pz = az + abz * t;
  return pushOutOfDisk(x, z, px, pz, minPerpDist);
}

function clampInsideRim(x: number, z: number): [number, number] {
  const r = Math.hypot(x, z);
  if (r < 1e-5) return [x, z];
  const angle = Math.atan2(z, x);
  const maxR = Math.max(0.5, islandRadiusAt(angle) - RELIC_RIM_MARGIN);
  if (r <= maxR) return [x, z];
  const s = maxR / r;
  return [x * s, z * s];
}

/**
 * Snaps any world (x, z) position strictly inside the sculpted island map
 * and clears active rocks, pond/lagoon, waterfall channel, biome formations,
 * trees, village plots, and Layer 10 monuments so the Relic sits cleanly without clipping.
 */
export function resolveRelicPosition(
  rawX: number,
  rawZ: number,
  ctx: RelicPlacementContext,
): RelicPosition {
  let x = Number.isFinite(rawX) ? rawX : DEFAULT_RELIC_POSITION.x;
  let z = Number.isFinite(rawZ) ? rawZ : DEFAULT_RELIC_POSITION.z;

  const disks: Array<readonly [number, number, number]> = [...LAYER1_CRAGS];

  // Pond / Lagoon basin
  const pondObsRadius =
    ctx.layer >= 3 && ctx.biomeId === 'coastal_marsh' ? POND_RADIUS + 0.34 : POND_RADIUS + 0.16;
  disks.push([POND_CENTER_X, POND_CENTER_Z, pondObsRadius]);

  // Biome formations (Layer 3+)
  if (ctx.layer >= 3) {
    if (ctx.biomeId === 'volcanic_ashland') {
      disks.push(
        [-4.65, -0.75, 1.2],
        [-3.85, -3.55, 0.72],
        [-2.25, -4.15, 0.32],
        [0.65, -3.85, 0.3],
        [3.55, -2.75, 0.34],
        [-4.95, 2.15, 0.32],
        [4.85, 1.15, 0.3],
      );
    } else if (ctx.biomeId === 'dry_steppe') {
      disks.push(
        [-4.65, -0.72, 1.44],
        [3.85, -2.55, 0.44],
        [4.85, 1.25, 0.38],
        [-4.05, 3.35, 0.4],
      );
    } else if (ctx.biomeId === 'fungal_hollow') {
      disks.push(
        [-4.65, -0.75, 0.52],
        [-4.95, -0.15, 0.36],
        [2.95, -2.65, 0.4],
        [-1.25, 3.85, 0.34],
        [-4.25, 2.45, 0.44],
        [4.25, -1.65, 0.4],
        [-0.45, -4.35, 0.42],
      );
    }
  }

  // Trees (Layer 7+)
  if (ctx.layer >= 7) {
    disks.push(...TREE_LOCATIONS);
  }

  // Settlement commons & active Village Builds (Layer 9+)
  if (ctx.layer >= 9) {
    disks.push([-1.45, 1.55, 0.36]); // Draw-well
    for (let i = 0; i < ctx.villageBuilds.length; i++) {
      const obs = VILLAGE_OBSTACLES[ctx.villageBuilds[i]];
      if (obs) disks.push(...obs);
    }
  }

  // Layer 10 Monument Sanctuary + Windmill Farmlands/Creek + Excavation Dig Spots
  const hasWindmill = ctx.layer >= 10 && ctx.monumentOptionId === 'legacy_windmill_festival';
  const hasExcavation = ctx.layer >= 10 && ctx.monumentOptionId === 'legacy_excavation';
  if (ctx.layer >= 10) {
    disks.push([-2.75, -2.05, 1.12]);
    if (hasWindmill) {
      disks.push([-2.72, 2.65, 0.78], [0.32, 3.65, 0.78], [-1.85, -1.28, 0.36]);
    }
    if (hasExcavation) {
      disks.push(
        [-1.42, 2.35, 0.34],
        [0.45, 3.15, 0.34],
        [2.85, -0.55, 0.34],
        [-3.65, 0.25, 0.34],
        [3.45, 2.45, 0.34],
        [-0.45, -2.95, 0.34],
      );
    }
  }

  const hasStreamChannel = ctx.layer >= 3 && ctx.biomeId === 'temperate_grove';

  for (let pass = 0; pass < 4; pass++) {
    [x, z] = clampInsideRim(x, z);

    for (let i = 0; i < disks.length; i++) {
      const [ox, oz, orad] = disks[i];
      [x, z] = pushOutOfDisk(x, z, ox, oz, orad + RELIC_CLEARANCE_RADIUS);
    }

    if (hasStreamChannel) {
      [x, z] = pushOutOfSegment(
        x,
        z,
        POND_CENTER_X,
        POND_CENTER_Z,
        WATERFALL_EDGE_X,
        WATERFALL_EDGE_Z,
        0.34 + RELIC_CLEARANCE_RADIUS,
      );
    }

    if (hasWindmill) {
      [x, z] = pushOutOfSegment(
        x,
        z,
        -1.85,
        -1.28,
        -0.38,
        -0.18,
        0.32 + RELIC_CLEARANCE_RADIUS,
      );
      [x, z] = pushOutOfSegment(
        x,
        z,
        -0.38,
        -0.18,
        1.32,
        0.72,
        0.32 + RELIC_CLEARANCE_RADIUS,
      );
    }
  }

  // Final authoritative clamp against rim & pond so it never settles over water or off-cliff
  [x, z] = clampInsideRim(x, z);
  [x, z] = pushOutOfDisk(x, z, POND_CENTER_X, POND_CENTER_Z, pondObsRadius + RELIC_CLEARANCE_RADIUS);
  [x, z] = clampInsideRim(x, z);

  return {
    x: Math.round(x * 1000) / 1000,
    z: Math.round(z * 1000) / 1000,
  };
}

export function getRelicPlacementContextForIsland(island: {
  unlockedLayer: LayerSlot;
  biomeId: BiomeId | null;
  villageBuilds: readonly VillageBuildId[];
  selectedOptions: Partial<Record<LayerSlot, string>>;
}): RelicPlacementContext {
  return {
    layer: island.unlockedLayer,
    biomeId: island.biomeId,
    villageBuilds: island.villageBuilds,
    monumentOptionId: island.selectedOptions[10],
  };
}
