import * as THREE from 'three';

export interface AtollMaterialLibrary {
  soil: THREE.MeshStandardMaterial;
  cliffPrimary: THREE.MeshStandardMaterial;
  cliffSecondary: THREE.MeshStandardMaterial;
  rockPrimary: THREE.MeshStandardMaterial;
  rockSecondary: THREE.MeshStandardMaterial;
  rockPebble: THREE.MeshStandardMaterial;
  sandLight: THREE.MeshStandardMaterial;
  sandstoneOchre: THREE.MeshStandardMaterial;
  slateStone: THREE.MeshStandardMaterial;
  ashDark: THREE.MeshStandardMaterial;
  cinderGlow: THREE.MeshStandardMaterial;
  grass: THREE.MeshStandardMaterial;
  sprout: THREE.MeshStandardMaterial;
  steppeGold: THREE.MeshStandardMaterial;
  trunk: THREE.MeshStandardMaterial;
  palmTrunk: THREE.MeshStandardMaterial;
  charredBark: THREE.MeshStandardMaterial;
  leafMint: THREE.MeshStandardMaterial;
  leafSage: THREE.MeshStandardMaterial;
  leafCypress: THREE.MeshStandardMaterial;
  leafBlossom: THREE.MeshStandardMaterial;
  heatherBloom: THREE.MeshStandardMaterial;
  reedBrown: THREE.MeshStandardMaterial;
  fungalCapLavender: THREE.MeshStandardMaterial;
  fungalCapCoral: THREE.MeshStandardMaterial;
  fungalStem: THREE.MeshStandardMaterial;
  sporeGlow: THREE.MeshStandardMaterial;
  flowerColors: THREE.MeshStandardMaterial[];
  flowerCenter: THREE.MeshStandardMaterial;
  water: THREE.MeshPhysicalMaterial;
  waterLagoon: THREE.MeshPhysicalMaterial;
  waterThermal: THREE.MeshPhysicalMaterial;
  waterFoam: THREE.MeshStandardMaterial;
  cloud: THREE.MeshStandardMaterial;
  wood: THREE.MeshStandardMaterial;
  timberDark: THREE.MeshStandardMaterial;
  ember: THREE.MeshStandardMaterial;
  flameOuter: THREE.MeshStandardMaterial;
  flameInner: THREE.MeshStandardMaterial;
  smoke: THREE.MeshStandardMaterial;
  tentPeach: THREE.MeshStandardMaterial;
  tentCream: THREE.MeshStandardMaterial;
  cottageWallCream: THREE.MeshStandardMaterial;
  cottageWallBlush: THREE.MeshStandardMaterial;
  roofTerracotta: THREE.MeshStandardMaterial;
  roofLavender: THREE.MeshStandardMaterial;
  roofRose: THREE.MeshStandardMaterial;
  roofThatch: THREE.MeshStandardMaterial;
  pathStone: THREE.MeshStandardMaterial;
  windowLit: THREE.MeshStandardMaterial;
  lanternGlow: THREE.MeshStandardMaterial;
  lanternTrim: THREE.MeshStandardMaterial;
  brassMetal: THREE.MeshStandardMaterial;
  sailCloth: THREE.MeshStandardMaterial;
  buntingColors: THREE.MeshStandardMaterial[];
  deerBody: THREE.MeshStandardMaterial;
  deerCream: THREE.MeshStandardMaterial;
  deerDark: THREE.MeshStandardMaterial;
  foxCoat: THREE.MeshStandardMaterial;
  turtleShell: THREE.MeshStandardMaterial;
  ibexCoat: THREE.MeshStandardMaterial;
  birdBodies: THREE.MeshStandardMaterial[];
  gullWhite: THREE.MeshStandardMaterial;
  owlCream: THREE.MeshStandardMaterial;
  fishColors: THREE.MeshStandardMaterial[];
  crabCoral: THREE.MeshStandardMaterial;
  starfishColors: THREE.MeshStandardMaterial[];
  butterflyColors: THREE.MeshStandardMaterial[];
  dragonflyColors: THREE.MeshStandardMaterial[];
  fireflyGlow: THREE.MeshStandardMaterial;
  villagerSkin: THREE.MeshStandardMaterial;
  villagerTunics: THREE.MeshStandardMaterial[];
  villagerHair: THREE.MeshStandardMaterial;
  wheatGold: THREE.MeshStandardMaterial;
  plowedSoil: THREE.MeshStandardMaterial;
  ironDark: THREE.MeshStandardMaterial;
  templeMarble: THREE.MeshStandardMaterial;
  templeGold: THREE.MeshStandardMaterial;
  leaderRobeBurgundy: THREE.MeshStandardMaterial;
  leaderRobeCream: THREE.MeshStandardMaterial;
  whiteBeard: THREE.MeshStandardMaterial;
  creekBed: THREE.MeshStandardMaterial;
  bellBronzeGlow: THREE.MeshStandardMaterial;
  mossIvy: THREE.MeshStandardMaterial;
  tidalBiolume: THREE.MeshStandardMaterial;
  glowHaloTexture: THREE.DataTexture;
  updateWaterTime: (elapsed: number) => void;
  updateEnvironmentUniforms: (
    elapsed: number,
    windStrength: number,
    reducedMotion: boolean,
  ) => void;
  updateMicroCutawayUniforms: (fade: number, radius?: number) => void;
  dispose: () => void;
}

export const BARE_SOIL_COLOR = new THREE.Color('#8c929c');
export const TEMPERATE_SOIL_COLOR = new THREE.Color('#8dcf9c');
export const MARSH_SOIL_COLOR = new THREE.Color('#b6c9a3');
export const ASHLAND_SOIL_COLOR = new THREE.Color('#736c70');
export const STEPPE_SOIL_COLOR = new THREE.Color('#d1b88a');
export const FUNGAL_SOIL_COLOR = new THREE.Color('#7d9e94');
export const DROUGHT_SOIL_COLOR = new THREE.Color('#c4aa7e');

export const FOUNDATION_BASALT_CLIFF = new THREE.Color('#6b707d');
export const FOUNDATION_LIMESTONE_CLIFF = new THREE.Color('#c2c7cc');
export const FOUNDATION_SANDSTONE_CLIFF = new THREE.Color('#c99a74');
export const SOIL_LOAM_TINT = new THREE.Color('#8dcf9c');
export const SOIL_PEAT_TINT = new THREE.Color('#89b8a1');
export const SOIL_MINERAL_ASH_TINT = new THREE.Color('#9e8978');
export const TEND_MOISTURE_WATER_TINT = new THREE.Color('#9ceef7');
export const TEND_SOIL_WARMTH_TINT = new THREE.Color('#8fd98a');

export const VILLAGE_STONE_BASALT = new THREE.Color('#6a6f7d');
export const VILLAGE_STONE_LIMESTONE = new THREE.Color('#dde2e6');
export const VILLAGE_STONE_SANDSTONE = new THREE.Color('#d4a67c');
export const VILLAGE_SLATE_BASE = new THREE.Color('#7c8696');
export const VILLAGE_TIMBER_DARK_BASE = new THREE.Color('#63493b');
export const VILLAGE_TENT_CREAM_BASE = new THREE.Color('#f5ebd9');
export const VILLAGE_PLOWED_LOAM = new THREE.Color('#6f5642');
export const VILLAGE_PLOWED_PEAT = new THREE.Color('#5c6359');
export const VILLAGE_PLOWED_ASH = new THREE.Color('#7a6254');
export const VILLAGE_THATCH_PEAT = new THREE.Color('#c2c2a3');
export const VILLAGE_THATCH_ASH = new THREE.Color('#cbb183');
export const VILLAGE_WOOD_PEAT = new THREE.Color('#7c766c');
export const VILLAGE_WOOD_ASH = new THREE.Color('#8c6750');

export const TEMPERATE_CLIFF_PRIMARY = new THREE.Color('#848a96');
export const MARSH_CLIFF_PRIMARY = new THREE.Color('#9ea9b0');
export const ASHLAND_CLIFF_PRIMARY = new THREE.Color('#534f59');
export const STEPPE_CLIFF_PRIMARY = new THREE.Color('#b88966');
export const FUNGAL_CLIFF_PRIMARY = new THREE.Color('#70728c');

export const TEMPERATE_CLIFF_SECONDARY = new THREE.Color('#9ea5b2');
export const MARSH_CLIFF_SECONDARY = new THREE.Color('#b9c4ca');
export const ASHLAND_CLIFF_SECONDARY = new THREE.Color('#6f6873');
export const STEPPE_CLIFF_SECONDARY = new THREE.Color('#cfa47e');
export const FUNGAL_CLIFF_SECONDARY = new THREE.Color('#8e8ea8');

export const TEMPERATE_ROCK_PRIMARY = new THREE.Color('#858b96');
export const MARSH_ROCK_PRIMARY = new THREE.Color('#9ba6ad');
export const ASHLAND_ROCK_PRIMARY = new THREE.Color('#5a5560');
export const STEPPE_ROCK_PRIMARY = new THREE.Color('#bc8f6c');
export const FUNGAL_ROCK_PRIMARY = new THREE.Color('#747591');

export const TEMPERATE_ROCK_SECONDARY = new THREE.Color('#9ea5b0');
export const MARSH_ROCK_SECONDARY = new THREE.Color('#b4bfc7');
export const ASHLAND_ROCK_SECONDARY = new THREE.Color('#726b76');
export const STEPPE_ROCK_SECONDARY = new THREE.Color('#d1a782');
export const FUNGAL_ROCK_SECONDARY = new THREE.Color('#9191ab');

export const TEMPERATE_ROCK_PEBBLE = new THREE.Color('#b5bcc4');
export const MARSH_ROCK_PEBBLE = new THREE.Color('#cdd5d9');
export const ASHLAND_ROCK_PEBBLE = new THREE.Color('#847d87');
export const STEPPE_ROCK_PEBBLE = new THREE.Color('#dfc09e');
export const FUNGAL_ROCK_PEBBLE = new THREE.Color('#aba9c2');

export const TEMPERATE_WATER_COLOR = new THREE.Color('#7cd4dc');
export const STEPPE_WATER_COLOR = new THREE.Color('#76d8d4');
export const DROUGHT_WATER_COLOR = new THREE.Color('#8bb8a8');

export const TEMPERATE_FOAM_COLOR = new THREE.Color('#e6f9fb');
export const ASHLAND_FOAM_COLOR = new THREE.Color('#d8e8e6');
export const FUNGAL_FOAM_COLOR = new THREE.Color('#dfdcf7');

export const HEALTHY_GRASS_COLOR = new THREE.Color('#7dc48d');
export const MARSH_GRASS_COLOR = new THREE.Color('#86ccaa');
export const ASHLAND_GRASS_COLOR = new THREE.Color('#758a7e');
export const STEPPE_GRASS_COLOR = new THREE.Color('#b3ad68');
export const FUNGAL_GRASS_COLOR = new THREE.Color('#6db89e');
export const DROUGHT_GRASS_COLOR = new THREE.Color('#b59862');

export const HEALTHY_SPROUT_COLOR = new THREE.Color('#a6deb0');
export const MARSH_SPROUT_COLOR = new THREE.Color('#a8e3c7');
export const ASHLAND_SPROUT_COLOR = new THREE.Color('#92a699');
export const STEPPE_SPROUT_COLOR = new THREE.Color('#ccb972');
export const FUNGAL_SPROUT_COLOR = new THREE.Color('#90dfc4');
export const DROUGHT_SPROUT_COLOR = new THREE.Color('#c9ae74');

export const HEALTHY_LEAF_MINT_COLOR = new THREE.Color('#98d8aa');
export const MARSH_LEAF_MINT_COLOR = new THREE.Color('#9cdbc4');
export const ASHLAND_LEAF_MINT_COLOR = new THREE.Color('#8aa192');
export const STEPPE_LEAF_MINT_COLOR = new THREE.Color('#b0ba7c');
export const FUNGAL_LEAF_MINT_COLOR = new THREE.Color('#84d6c4');
export const DROUGHT_LEAF_MINT_COLOR = new THREE.Color('#ab9b67');

export const HEALTHY_LEAF_SAGE_COLOR = new THREE.Color('#78bc8e');
export const MARSH_LEAF_SAGE_COLOR = new THREE.Color('#76b8a4');
export const ASHLAND_LEAF_SAGE_COLOR = new THREE.Color('#6b8278');
export const STEPPE_LEAF_SAGE_COLOR = new THREE.Color('#94a66a');
export const FUNGAL_LEAF_SAGE_COLOR = new THREE.Color('#5ea696');
export const DROUGHT_LEAF_SAGE_COLOR = new THREE.Color('#968356');

export const HEALTHY_LEAF_BLOSSOM_COLOR = new THREE.Color('#f3b8c8');
export const ASHLAND_LEAF_BLOSSOM_COLOR = new THREE.Color('#eba494');
export const FUNGAL_LEAF_BLOSSOM_COLOR = new THREE.Color('#d9afe8');
export const DROUGHT_LEAF_BLOSSOM_COLOR = new THREE.Color('#c99d88');

export const CLOUD_DAY_COLOR = new THREE.Color('#fbfaf7');
export const CLOUD_RAIN_COLOR = new THREE.Color('#6f7e94');
export const CLOUD_DROUGHT_COLOR = new THREE.Color('#dfd3be');
export const CLOUD_ASHLAND_COLOR = new THREE.Color('#dcd1d4');
export const CLOUD_FUNGAL_COLOR = new THREE.Color('#ebe4fa');
export const CLOUD_MARSH_COLOR = new THREE.Color('#ebf8fa');
export const CLOUD_STEPPE_COLOR = new THREE.Color('#fcf4e4');

export interface BiomeVisualPalette {
  water: THREE.Color;
  waterLagoon: THREE.Color;
  waterThermal: THREE.Color;
  flowers: [THREE.Color, THREE.Color, THREE.Color, THREE.Color];
  heatherBloom: THREE.Color;
  steppeGold: THREE.Color;
  reedBrown: THREE.Color;
  trunk: THREE.Color;
  palmTrunk: THREE.Color;
  birds: [THREE.Color, THREE.Color, THREE.Color];
  butterflies: [THREE.Color, THREE.Color, THREE.Color, THREE.Color];
  dragonflies: [THREE.Color, THREE.Color];
  deerBody: THREE.Color;
  foxCoat: THREE.Color;
  pathStone: THREE.Color;
  cottageWallCream: THREE.Color;
  cottageWallBlush: THREE.Color;
  roofTerracotta: THREE.Color;
  roofLavender: THREE.Color;
  roofThatch: THREE.Color;
  tentPeach: THREE.Color;
  wood: THREE.Color;
}

export const BIOME_PALETTES: Record<
  'temperate_grove' | 'coastal_marsh' | 'volcanic_ashland' | 'dry_steppe' | 'fungal_hollow',
  BiomeVisualPalette
> = {
  temperate_grove: {
    water: new THREE.Color('#7cd4dc'),
    waterLagoon: new THREE.Color('#6ce2df'),
    waterThermal: new THREE.Color('#88d9c8'),
    flowers: [
      new THREE.Color('#f7a8b8'),
      new THREE.Color('#fae08c'),
      new THREE.Color('#c4b4f0'),
      new THREE.Color('#f5b092'),
    ],
    heatherBloom: new THREE.Color('#b697d8'),
    steppeGold: new THREE.Color('#dec17a'),
    reedBrown: new THREE.Color('#8f694f'),
    trunk: new THREE.Color('#9c7b67'),
    palmTrunk: new THREE.Color('#b38f72'),
    birds: [new THREE.Color('#8ecae6'), new THREE.Color('#f4a6b8'), new THREE.Color('#f6d776')],
    butterflies: [
      new THREE.Color('#f8b4d0'),
      new THREE.Color('#fde28a'),
      new THREE.Color('#a4e3df'),
      new THREE.Color('#cbbbf6'),
    ],
    dragonflies: [new THREE.Color('#7ed9e0'), new THREE.Color('#9be6b8')],
    deerBody: new THREE.Color('#d9ab86'),
    foxCoat: new THREE.Color('#e08b63'),
    pathStone: new THREE.Color('#d8cfc4'),
    cottageWallCream: new THREE.Color('#f7efe2'),
    cottageWallBlush: new THREE.Color('#f4ded8'),
    roofTerracotta: new THREE.Color('#df9682'),
    roofLavender: new THREE.Color('#9ea0c7'),
    roofThatch: new THREE.Color('#d9c28e'),
    tentPeach: new THREE.Color('#f0a894'),
    wood: new THREE.Color('#856351'),
  },
  coastal_marsh: {
    water: new THREE.Color('#72dad9'),
    waterLagoon: new THREE.Color('#64ded9'),
    waterThermal: new THREE.Color('#7ad6ce'),
    flowers: [
      new THREE.Color('#f7c6cf'),
      new THREE.Color('#f2e6a7'),
      new THREE.Color('#9ee0db'),
      new THREE.Color('#c9d9f5'),
    ],
    heatherBloom: new THREE.Color('#9bc2e0'),
    steppeGold: new THREE.Color('#d4cf92'),
    reedBrown: new THREE.Color('#9c7b5c'),
    trunk: new THREE.Color('#968b7c'),
    palmTrunk: new THREE.Color('#b8ab96'),
    birds: [new THREE.Color('#a4dce8'), new THREE.Color('#f2d4c2'), new THREE.Color('#c8e6d8')],
    butterflies: [
      new THREE.Color('#a4e8e3'),
      new THREE.Color('#f7e8b2'),
      new THREE.Color('#c2d6f5'),
      new THREE.Color('#f4c4d4'),
    ],
    dragonflies: [new THREE.Color('#6ee0e6'), new THREE.Color('#8ee6c5')],
    deerBody: new THREE.Color('#cdb092'),
    foxCoat: new THREE.Color('#db9672'),
    pathStone: new THREE.Color('#cfd8db'),
    cottageWallCream: new THREE.Color('#f2f6f5'),
    cottageWallBlush: new THREE.Color('#e3eff0'),
    roofTerracotta: new THREE.Color('#88b4bd'),
    roofLavender: new THREE.Color('#8fa3bf'),
    roofThatch: new THREE.Color('#d8cfa4'),
    tentPeach: new THREE.Color('#9ed4d4'),
    wood: new THREE.Color('#8c8273'),
  },
  volcanic_ashland: {
    water: new THREE.Color('#6ec9c2'),
    waterLagoon: new THREE.Color('#68d1c8'),
    waterThermal: new THREE.Color('#7de0ce'),
    flowers: [
      new THREE.Color('#f09d8b'),
      new THREE.Color('#f5c07d'),
      new THREE.Color('#c794bf'),
      new THREE.Color('#e88b96'),
    ],
    heatherBloom: new THREE.Color('#c78ca6'),
    steppeGold: new THREE.Color('#d1aa73'),
    reedBrown: new THREE.Color('#755952'),
    trunk: new THREE.Color('#736360'),
    palmTrunk: new THREE.Color('#8f7b74'),
    birds: [new THREE.Color('#d99b8c'), new THREE.Color('#c2a8bd'), new THREE.Color('#ebd08d')],
    butterflies: [
      new THREE.Color('#f2a58c'),
      new THREE.Color('#f7cc83'),
      new THREE.Color('#d99cc7'),
      new THREE.Color('#b3c7cc'),
    ],
    dragonflies: [new THREE.Color('#e8a382'), new THREE.Color('#82cfc9')],
    deerBody: new THREE.Color('#b39588'),
    foxCoat: new THREE.Color('#d9795b'),
    pathStone: new THREE.Color('#8c868f'),
    cottageWallCream: new THREE.Color('#ebe2dc'),
    cottageWallBlush: new THREE.Color('#e6cfca'),
    roofTerracotta: new THREE.Color('#bf7467'),
    roofLavender: new THREE.Color('#7f7a8c'),
    roofThatch: new THREE.Color('#b8a484'),
    tentPeach: new THREE.Color('#de8e7a'),
    wood: new THREE.Color('#6e5c59'),
  },
  dry_steppe: {
    water: new THREE.Color('#76d8d4'),
    waterLagoon: new THREE.Color('#70dfd4'),
    waterThermal: new THREE.Color('#84d6c4'),
    flowers: [
      new THREE.Color('#f5bd76'),
      new THREE.Color('#fae289'),
      new THREE.Color('#e89984'),
      new THREE.Color('#d4b887'),
    ],
    heatherBloom: new THREE.Color('#cf9f7a'),
    steppeGold: new THREE.Color('#e8c776'),
    reedBrown: new THREE.Color('#9c7954'),
    trunk: new THREE.Color('#ab8765'),
    palmTrunk: new THREE.Color('#bf9b74'),
    birds: [new THREE.Color('#f2c879'), new THREE.Color('#e3a188'), new THREE.Color('#a4cbd4')],
    butterflies: [
      new THREE.Color('#fae08c'),
      new THREE.Color('#f5b487'),
      new THREE.Color('#e89b92'),
      new THREE.Color('#bce0d9'),
    ],
    dragonflies: [new THREE.Color('#e6c475'), new THREE.Color('#84d4cc')],
    deerBody: new THREE.Color('#deb383'),
    foxCoat: new THREE.Color('#e39762'),
    pathStone: new THREE.Color('#dec59e'),
    cottageWallCream: new THREE.Color('#faf0dc'),
    cottageWallBlush: new THREE.Color('#f5dec6'),
    roofTerracotta: new THREE.Color('#d98b68'),
    roofLavender: new THREE.Color('#b39d86'),
    roofThatch: new THREE.Color('#e3c786'),
    tentPeach: new THREE.Color('#ebb184'),
    wood: new THREE.Color('#997352'),
  },
  fungal_hollow: {
    water: new THREE.Color('#78c9e0'),
    waterLagoon: new THREE.Color('#7ad9de'),
    waterThermal: new THREE.Color('#86e0ce'),
    flowers: [
      new THREE.Color('#c8b0f0'),
      new THREE.Color('#9ee8cc'),
      new THREE.Color('#f0add0'),
      new THREE.Color('#a4c4f5'),
    ],
    heatherBloom: new THREE.Color('#ae95e3'),
    steppeGold: new THREE.Color('#b8cf9c'),
    reedBrown: new THREE.Color('#7b6c7a'),
    trunk: new THREE.Color('#8d838c'),
    palmTrunk: new THREE.Color('#a89ea8'),
    birds: [new THREE.Color('#b6b0e8'), new THREE.Color('#96decc'), new THREE.Color('#ebaec8')],
    butterflies: [
      new THREE.Color('#cbb5f7'),
      new THREE.Color('#a1ebd1'),
      new THREE.Color('#f2b6d9'),
      new THREE.Color('#b5d6fa'),
    ],
    dragonflies: [new THREE.Color('#9be8d0'), new THREE.Color('#b4aef2')],
    deerBody: new THREE.Color('#c2ae9f'),
    foxCoat: new THREE.Color('#d48e87'),
    pathStone: new THREE.Color('#b7b8cc'),
    cottageWallCream: new THREE.Color('#efecf7'),
    cottageWallBlush: new THREE.Color('#e6dcf2'),
    roofTerracotta: new THREE.Color('#b38fc7'),
    roofLavender: new THREE.Color('#888bc2'),
    roofThatch: new THREE.Color('#b8c4ab'),
    tentPeach: new THREE.Color('#cca8e0'),
    wood: new THREE.Color('#786c7a'),
  },
};

function createTileableGrainDataTexture(
  size: number,
  minVal: number,
  maxVal: number,
  seed: number,
  repeatX = 4,
  repeatY = 4,
  srgb = false,
): THREE.DataTexture {
  const data = new Uint8Array(size * size * 4);
  const grid = 16;
  const lattice = new Float32Array(grid * grid);
  let s = seed >>> 0;
  for (let i = 0; i < lattice.length; i++) {
    s = (s * 1664525 + 1013904223) >>> 0;
    lattice[i] = s / 4294967296;
  }

  const samplePeriodic = (u: number, v: number, freq: number): number => {
    const gx = u * freq;
    const gy = v * freq;
    const x0 = Math.floor(gx) % grid;
    const y0 = Math.floor(gy) % grid;
    const x1 = (x0 + 1) % grid;
    const y1 = (y0 + 1) % grid;
    const fx = gx - Math.floor(gx);
    const fy = gy - Math.floor(gy);
    const sx = fx * fx * (3 - 2 * fx);
    const sy = fy * fy * (3 - 2 * fy);
    const n00 = lattice[y0 * grid + x0];
    const n10 = lattice[y0 * grid + x1];
    const n01 = lattice[y1 * grid + x0];
    const n11 = lattice[y1 * grid + x1];
    const nx0 = n00 + (n10 - n00) * sx;
    const nx1 = n01 + (n11 - n01) * sx;
    return nx0 + (nx1 - nx0) * sy;
  };

  for (let y = 0; y < size; y++) {
    const v = y / size;
    for (let x = 0; x < size; x++) {
      const u = x / size;
      const n1 = samplePeriodic(u, v, grid);
      const n2 = samplePeriodic((u * 2) % 1, (v * 2) % 1, grid);
      const n = n1 * 0.68 + n2 * 0.32;
      const byteVal = Math.max(0, Math.min(255, Math.round(minVal + n * (maxVal - minVal))));
      const idx = (y * size + x) * 4;
      data[idx] = byteVal;
      data[idx + 1] = byteVal;
      data[idx + 2] = byteVal;
      data[idx + 3] = 255;
    }
  }

  const tex = new THREE.DataTexture(data, size, size, THREE.RGBAFormat);
  tex.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.magFilter = THREE.LinearFilter;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.generateMipmaps = true;
  tex.needsUpdate = true;
  return tex;
}

function createRadialGlowDataTexture(size = 64): THREE.DataTexture {
  const data = new Uint8Array(size * size * 4);
  const half = (size - 1) * 0.5;
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const dx = (x - half) / half;
      const dy = (y - half) / half;
      const dist = Math.min(1, Math.hypot(dx, dy));
      const falloff = Math.pow(1 - dist, 2.35);
      const alpha = Math.max(0, Math.min(255, Math.round(falloff * 255)));
      const idx = (y * size + x) * 4;
      data[idx] = 255;
      data[idx + 1] = 255;
      data[idx + 2] = 255;
      data[idx + 3] = alpha;
    }
  }
  const tex = new THREE.DataTexture(data, size, size, THREE.RGBAFormat);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.magFilter = THREE.LinearFilter;
  tex.minFilter = THREE.LinearFilter;
  tex.needsUpdate = true;
  return tex;
}

export function createMaterialLibrary(isSoftwareGl: boolean): AtollMaterialLibrary {
  const allMaterials: THREE.Material[] = [];
  const allTextures: THREE.Texture[] = [];
  const waterTimeUniform = { value: 0 };
  const windTimeUniform = { value: 0 };
  const windStrengthUniform = { value: 0.35 };
  const cutawayCenterUniform = { value: new THREE.Vector2(-0.18, 0.64) };
  const cutawayRadiusUniform = { value: 0 };

  const track = <T extends THREE.Material>(mat: T): T => {
    allMaterials.push(mat);
    return mat;
  };

  const trackTex = <T extends THREE.Texture>(tex: T): T => {
    allTextures.push(tex);
    return tex;
  };

  // Subtle procedural micro-grain textures for richer close-up surface definition
  const soilGrainRoughness = trackTex(createTileableGrainDataTexture(64, 185, 245, 1931, 5, 5, false));
  const soilMicroBump = trackTex(createTileableGrainDataTexture(64, 95, 185, 4817, 6, 6, false));
  const stoneRoughness = trackTex(createTileableGrainDataTexture(64, 175, 248, 7213, 4, 4, false));
  const plasterRoughness = trackTex(createTileableGrainDataTexture(64, 200, 242, 9103, 3, 3, false));
  const glowHaloTexture = trackTex(createRadialGlowDataTexture(64));

  const std = (
    color: number | string,
    roughness = 0.85,
    metalness = 0.02,
    extra: Partial<THREE.MeshStandardMaterialParameters> = {},
  ) =>
    track(
      new THREE.MeshStandardMaterial({
        color,
        roughness,
        metalness,
        flatShading: true,
        ...extra,
      }),
    );

  const attachFoliageWindShader = (
    mat: THREE.MeshStandardMaterial,
    ampScale = 1.0,
  ): THREE.MeshStandardMaterial => {
    mat.customProgramCacheKey = () => `atoll_wind_${ampScale.toFixed(2)}`;
    mat.onBeforeCompile = (shader) => {
      shader.uniforms.uWindTime = windTimeUniform;
      shader.uniforms.uWindStrength = windStrengthUniform;
      shader.uniforms.uWindAmp = { value: ampScale };
      shader.vertexShader =
        'uniform float uWindTime;\nuniform float uWindStrength;\nuniform float uWindAmp;\n' +
        shader.vertexShader.replace(
          '#include <begin_vertex>',
          `
          #include <begin_vertex>
          float wHeightMask = smoothstep(0.06, 0.72, max(0.0, transformed.y));
          float wPhase = transformed.x * 1.65 + transformed.z * 1.35;
          float wOscX = sin(uWindTime * 2.05 + wPhase) + 0.35 * sin(uWindTime * 3.7 - wPhase * 1.4);
          float wOscZ = cos(uWindTime * 1.65 + transformed.z * 1.8 - transformed.x * 0.9);
          float wMag = uWindStrength * uWindAmp * 0.015 * wHeightMask;
          transformed.x += wOscX * wMag;
          transformed.z += wOscZ * wMag * 0.72;
          `,
        );
    };
    return mat;
  };

  const attachWaterShader = (mat: THREE.MeshPhysicalMaterial, waveAmp: number, causticBoost: number) => {
    mat.customProgramCacheKey = () => `atoll_water_v2_${waveAmp.toFixed(3)}`;
    mat.onBeforeCompile = (shader) => {
      shader.uniforms.uWaterTime = waterTimeUniform;
      shader.uniforms.uWaveAmp = { value: waveAmp };
      shader.uniforms.uCausticBoost = { value: causticBoost };
      shader.vertexShader =
        'uniform float uWaterTime;\nuniform float uWaveAmp;\nvarying vec3 vAtollWaterPos;\nvarying vec3 vAtollWorldPos;\nvarying vec3 vAtollWorldNormal;\n' +
        shader.vertexShader.replace(
          '#include <begin_vertex>',
          `
          #include <begin_vertex>
          float wRipple = sin(position.x * 6.8 + uWaterTime * 2.15) * cos(position.z * 6.4 - uWaterTime * 1.75)
                        + 0.45 * sin((position.x + position.z) * 10.5 - uWaterTime * 2.8);
          transformed.y += wRipple * uWaveAmp;
          vAtollWaterPos = transformed;
          vAtollWorldPos = (modelMatrix * vec4(transformed, 1.0)).xyz;
          vAtollWorldNormal = normalize(mat3(modelMatrix) * objectNormal);
          `,
        );
      shader.fragmentShader =
        'uniform float uWaterTime;\nuniform float uCausticBoost;\nvarying vec3 vAtollWaterPos;\nvarying vec3 vAtollWorldPos;\nvarying vec3 vAtollWorldNormal;\n' +
        shader.fragmentShader.replace(
          '#include <color_fragment>',
          `
          #include <color_fragment>
          float cBand = sin(vAtollWaterPos.x * 8.2 + uWaterTime * 1.8) * cos(vAtollWaterPos.z * 7.8 - uWaterTime * 1.45);
          float shimmer = smoothstep(0.35, 0.95, abs(cBand)) * uCausticBoost;
          vec3 wViewDir = normalize(cameraPosition - vAtollWorldPos);
          float wFresnel = pow(1.0 - clamp(abs(dot(normalize(vAtollWorldNormal), wViewDir)), 0.0, 1.0), 3.0);
          diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.92, 0.99, 1.0), clamp(shimmer + wFresnel * 0.22, 0.0, 0.55));
          `,
        );
    };
    return mat;
  };

  const soil = std(BARE_SOIL_COLOR.getHex(), 0.92, 0.0, {
    vertexColors: true,
    roughnessMap: soilGrainRoughness,
    bumpMap: soilMicroBump,
    bumpScale: isSoftwareGl ? 0.01 : 0.018,
  });
  soil.customProgramCacheKey = () => 'atoll_soil_micro_cutaway_v1';
  soil.onBeforeCompile = (shader) => {
    shader.uniforms.uCutawayCenter = cutawayCenterUniform;
    shader.uniforms.uCutawayRadius = cutawayRadiusUniform;
    shader.vertexShader =
      'varying vec3 vSoilLocalPos;\n' +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        `
        #include <begin_vertex>
        vSoilLocalPos = transformed;
        `,
      );
    shader.fragmentShader =
      'uniform vec2 uCutawayCenter;\nuniform float uCutawayRadius;\nvarying vec3 vSoilLocalPos;\n' +
      shader.fragmentShader.replace(
        '#include <color_fragment>',
        `
        #include <color_fragment>
        if (uCutawayRadius > 0.005) {
          float cDist = length(vSoilLocalPos.xz - uCutawayCenter);
          if (cDist < uCutawayRadius) {
            discard;
          }
          float rimBand = smoothstep(uCutawayRadius, uCutawayRadius + 0.055, cDist);
          diffuseColor.rgb = mix(diffuseColor.rgb * 0.84, diffuseColor.rgb, rimBand);
        }
        `,
      );
  };
  const cliffPrimary = std('#848a96', 0.94, 0.04, {
    vertexColors: true,
    roughnessMap: stoneRoughness,
    bumpMap: soilMicroBump,
    bumpScale: isSoftwareGl ? 0.012 : 0.024,
  });
  const cliffSecondary = std('#9ea5b2', 0.88, 0.04, {
    vertexColors: true,
    roughnessMap: stoneRoughness,
  });
  const rockPrimary = std('#858b96', 0.94, 0.04, { roughnessMap: stoneRoughness });
  const rockSecondary = std('#9ea5b0', 0.88, 0.04, { roughnessMap: stoneRoughness });
  const rockPebble = std('#b5bcc4', 0.78, 0.06);
  const sandLight = std('#eadbbd', 0.92, 0.0, { roughnessMap: soilGrainRoughness });
  const sandstoneOchre = std('#d7a875', 0.92, 0.02, { roughnessMap: stoneRoughness });
  const slateStone = std('#7c8696', 0.9, 0.05, { roughnessMap: stoneRoughness });
  const ashDark = std('#5c575c', 0.96, 0.04, { roughnessMap: stoneRoughness });
  const cinderGlow = std('#ff824a', 0.5, 0.0, {
    emissive: new THREE.Color('#ff5e2b'),
    emissiveIntensity: 0.9,
  });

  const grass = attachFoliageWindShader(std('#7dc48d', 0.86, 0.0), 1.05);
  const sprout = attachFoliageWindShader(std('#a6deb0', 0.76, 0.0), 1.15);
  const steppeGold = attachFoliageWindShader(std('#dec17a', 0.88, 0.0), 1.3);

  const trunk = std('#9c7b67', 0.92, 0.02, { roughnessMap: stoneRoughness });
  const palmTrunk = std('#b38f72', 0.9, 0.02);
  const charredBark = std('#594b46', 0.94, 0.02);
  const leafMint = attachFoliageWindShader(std('#98d8aa', 0.82, 0.0), 0.75);
  const leafSage = attachFoliageWindShader(std('#78bc8e', 0.84, 0.0), 0.72);
  const leafCypress = attachFoliageWindShader(std('#5c9678', 0.85, 0.0), 0.65);
  const leafBlossom = attachFoliageWindShader(std('#f3b8c8', 0.78, 0.0), 0.8);
  const heatherBloom = attachFoliageWindShader(std('#b697d8', 0.78, 0.0), 1.1);
  const reedBrown = std('#8f694f', 0.88, 0.0);

  const fungalCapLavender = std('#b8a4df', 0.76, 0.0);
  const fungalCapCoral = std('#eba6b2', 0.76, 0.0);
  const fungalStem = std('#efe6d8', 0.86, 0.0);
  const sporeGlow = std('#c9f2d8', 0.4, 0.0, {
    emissive: new THREE.Color('#96e8c3'),
    emissiveIntensity: 0.85,
  });

  const flowerColors = [
    attachFoliageWindShader(std('#f7a8b8', 0.72, 0.0), 0.95),
    attachFoliageWindShader(std('#fae08c', 0.72, 0.0), 0.95),
    attachFoliageWindShader(std('#c4b4f0', 0.72, 0.0), 0.95),
    attachFoliageWindShader(std('#f5b092', 0.72, 0.0), 0.95),
  ];
  const flowerCenter = std('#f7d06b', 0.65, 0.05);

  const water = attachWaterShader(
    track(
      new THREE.MeshPhysicalMaterial({
        color: '#7cd4dc',
        roughness: 0.14,
        metalness: 0.06,
        transparent: true,
        opacity: isSoftwareGl ? 0.82 : 0.76,
        clearcoat: 0.8,
        clearcoatRoughness: 0.12,
        flatShading: true,
      }),
    ),
    0.007,
    0.11,
  );

  const waterLagoon = attachWaterShader(
    track(
      new THREE.MeshPhysicalMaterial({
        color: '#6ce2df',
        roughness: 0.12,
        metalness: 0.05,
        transparent: true,
        opacity: isSoftwareGl ? 0.84 : 0.75,
        clearcoat: 0.85,
        clearcoatRoughness: 0.12,
        flatShading: true,
      }),
    ),
    0.008,
    0.13,
  );

  const waterThermal = attachWaterShader(
    track(
      new THREE.MeshPhysicalMaterial({
        color: '#88d9c8',
        roughness: 0.16,
        metalness: 0.06,
        transparent: true,
        opacity: isSoftwareGl ? 0.84 : 0.77,
        clearcoat: 0.72,
        clearcoatRoughness: 0.14,
        flatShading: true,
      }),
    ),
    0.005,
    0.09,
  );

  const waterFoam = std('#e6f9fb', 0.65, 0.0, {
    transparent: true,
    opacity: 0.85,
  });

  const cloud = std('#fbfaf7', 0.96, 0.0, {
    transparent: true,
    opacity: 0.9,
  });

  const wood = std('#856351', 0.9, 0.04);
  const timberDark = std('#63493b', 0.9, 0.04);
  const ember = std('#ff7a45', 0.55, 0.0, {
    emissive: new THREE.Color('#ff5a26'),
    emissiveIntensity: 1.2,
  });
  const flameOuter = std('#ff9d52', 0.4, 0.0, {
    emissive: new THREE.Color('#ff7b29'),
    emissiveIntensity: 1.5,
  });
  const flameInner = std('#ffe58f', 0.35, 0.0, {
    emissive: new THREE.Color('#ffd359'),
    emissiveIntensity: 1.8,
  });
  const smoke = std('#e8edf2', 0.95, 0.0, {
    transparent: true,
    opacity: 0.52,
  });

  const tentPeach = std('#f0a894', 0.88, 0.0);
  const tentCream = std('#f5ebd9', 0.9, 0.0);

  const cottageWallCream = std('#f7efe2', 0.88, 0.02, { roughnessMap: plasterRoughness });
  const cottageWallBlush = std('#f4ded8', 0.88, 0.02, { roughnessMap: plasterRoughness });
  const roofTerracotta = std('#df9682', 0.78, 0.04);
  const roofLavender = std('#9ea0c7', 0.78, 0.04);
  const roofRose = std('#d98d99', 0.78, 0.04);
  const roofThatch = std('#d9c28e', 0.92, 0.0, { roughnessMap: soilGrainRoughness });
  const pathStone = std('#d8cfc4', 0.92, 0.02, { roughnessMap: stoneRoughness });

  const windowLit = std('#5c6678', 0.35, 0.15, {
    emissive: new THREE.Color('#ffcf75'),
    emissiveIntensity: 0.05,
  });

  const lanternGlow = std('#ffddb0', 0.45, 0.0, {
    emissive: new THREE.Color('#ffae52'),
    emissiveIntensity: 0.25,
  });
  const lanternTrim = std('#6b5b53', 0.65, 0.28);
  const brassMetal = std('#d9b468', 0.28, 0.78);
  const sailCloth = std('#fcf7ed', 0.84, 0.0);

  const buntingColors = [
    std('#f6a6b2', 0.75, 0.0),
    std('#fae08c', 0.75, 0.0),
    std('#96d6c4', 0.75, 0.0),
    std('#b7b4eb', 0.75, 0.0),
  ];

  const deerBody = std('#d9ab86', 0.84, 0.02);
  const deerCream = std('#f6eadc', 0.86, 0.0);
  const deerDark = std('#5a463b', 0.6, 0.05);
  const foxCoat = std('#e08b63', 0.82, 0.02);
  const turtleShell = std('#78ad82', 0.76, 0.04);
  const ibexCoat = std('#c9c0b6', 0.86, 0.02);

  const birdBodies = [
    std('#8ecae6', 0.72, 0.02),
    std('#f4a6b8', 0.72, 0.02),
    std('#f6d776', 0.72, 0.02),
  ];
  const gullWhite = std('#f5f7fa', 0.76, 0.02);
  const owlCream = std('#eadcc8', 0.84, 0.02);

  const fishColors = [
    std('#ff9f7d', 0.48, 0.08),
    std('#ffd27d', 0.48, 0.08),
    std('#f8a8be', 0.48, 0.08),
  ];
  const crabCoral = std('#f08a75', 0.68, 0.04);
  const starfishColors = [
    std('#f7a292', 0.75, 0.02),
    std('#f5cf84', 0.75, 0.02),
  ];

  const butterflyColors = [
    std('#f8b4d0', 0.6, 0.02),
    std('#fde28a', 0.6, 0.02),
    std('#a4e3df', 0.6, 0.02),
    std('#cbbbf6', 0.6, 0.02),
  ];
  const dragonflyColors = [
    std('#7ed9e0', 0.42, 0.15),
    std('#9be6b8', 0.42, 0.15),
  ];
  const fireflyGlow = std('#ffe98a', 0.3, 0.0, {
    emissive: new THREE.Color('#ffd65a'),
    emissiveIntensity: 1.5,
  });

  const villagerSkin = std('#f4ccb2', 0.78, 0.0);
  const villagerTunics = [
    std('#7db8a3', 0.85, 0.0),
    std('#e5988b', 0.85, 0.0),
    std('#95a7d6', 0.85, 0.0),
    std('#e8c47a', 0.85, 0.0),
    std('#c49bc9', 0.85, 0.0),
    std('#8fc1c7', 0.85, 0.0),
  ];
  const villagerHair = std('#6e5548', 0.86, 0.02);
  const wheatGold = std('#e7c36a', 0.84, 0.0);
  const plowedSoil = std('#785b48', 0.94, 0.0, { roughnessMap: soilGrainRoughness });
  const ironDark = std('#484e59', 0.45, 0.65);
  const templeMarble = std('#f6f1e6', 0.82, 0.04, { roughnessMap: plasterRoughness });
  const templeGold = std('#efc464', 0.28, 0.68, {
    emissive: new THREE.Color('#ffcf66'),
    emissiveIntensity: 0.22,
  });
  const leaderRobeBurgundy = std('#8c3d52', 0.84, 0.02);
  const leaderRobeCream = std('#f4ecdc', 0.85, 0.0);
  const whiteBeard = std('#f2f0eb', 0.86, 0.0);
  const creekBed = std('#7b9491', 0.88, 0.02, { roughnessMap: stoneRoughness });
  const wheatGoldAnimated = attachFoliageWindShader(wheatGold, 1.25);
  const bellBronzeGlow = std('#e6b85c', 0.28, 0.78, {
    emissive: new THREE.Color('#ffd072'),
    emissiveIntensity: 0.28,
  });
  const mossIvy = std('#5f9c6d', 0.88, 0.0);
  const tidalBiolume = std('#72f2e0', 0.26, 0.04, {
    emissive: new THREE.Color('#49e3d4'),
    emissiveIntensity: 0.9,
  });

  return {
    soil,
    cliffPrimary,
    cliffSecondary,
    rockPrimary,
    rockSecondary,
    rockPebble,
    sandLight,
    sandstoneOchre,
    slateStone,
    ashDark,
    cinderGlow,
    grass,
    sprout,
    steppeGold,
    trunk,
    palmTrunk,
    charredBark,
    leafMint,
    leafSage,
    leafCypress,
    leafBlossom,
    heatherBloom,
    reedBrown,
    fungalCapLavender,
    fungalCapCoral,
    fungalStem,
    sporeGlow,
    flowerColors,
    flowerCenter,
    water,
    waterLagoon,
    waterThermal,
    waterFoam,
    cloud,
    wood,
    timberDark,
    ember,
    flameOuter,
    flameInner,
    smoke,
    tentPeach,
    tentCream,
    cottageWallCream,
    cottageWallBlush,
    roofTerracotta,
    roofLavender,
    roofRose,
    roofThatch,
    pathStone,
    windowLit,
    lanternGlow,
    lanternTrim,
    brassMetal,
    sailCloth,
    buntingColors,
    deerBody,
    deerCream,
    deerDark,
    foxCoat,
    turtleShell,
    ibexCoat,
    birdBodies,
    gullWhite,
    owlCream,
    fishColors,
    crabCoral,
    starfishColors,
    butterflyColors,
    dragonflyColors,
    fireflyGlow,
    villagerSkin,
    villagerTunics,
    villagerHair,
    wheatGold: wheatGoldAnimated,
    plowedSoil,
    ironDark,
    templeMarble,
    templeGold,
    leaderRobeBurgundy,
    leaderRobeCream,
    whiteBeard,
    creekBed,
    bellBronzeGlow,
    mossIvy,
    tidalBiolume,
    glowHaloTexture,
    updateWaterTime: (elapsed: number) => {
      waterTimeUniform.value = elapsed;
    },
    updateEnvironmentUniforms: (
      elapsed: number,
      windStrength: number,
      reducedMotion: boolean,
    ) => {
      waterTimeUniform.value = reducedMotion ? elapsed * 0.2 : elapsed;
      windTimeUniform.value = reducedMotion ? 0 : elapsed;
      windStrengthUniform.value = reducedMotion ? 0 : windStrength;
    },
    updateMicroCutawayUniforms: (fade: number, radius = 0.52) => {
      const clampedFade = THREE.MathUtils.clamp(fade, 0, 1);
      cutawayRadiusUniform.value = clampedFade <= 0.015 ? 0 : radius * clampedFade;
    },
    dispose: () => {
      allMaterials.forEach((m) => m.dispose());
      allTextures.forEach((t) => t.dispose());
    },
  };
}
