import * as THREE from 'three';

export interface AtollMaterialLibrary {
  soil: THREE.MeshStandardMaterial;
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
  dispose: () => void;
}

export const BARE_SOIL_COLOR = new THREE.Color('#8c929c');
export const TEMPERATE_SOIL_COLOR = new THREE.Color('#8dcf9c');
export const MARSH_SOIL_COLOR = new THREE.Color('#b6c9a3');
export const ASHLAND_SOIL_COLOR = new THREE.Color('#736c70');
export const STEPPE_SOIL_COLOR = new THREE.Color('#d1b88a');
export const FUNGAL_SOIL_COLOR = new THREE.Color('#7d9e94');
export const DROUGHT_SOIL_COLOR = new THREE.Color('#c4aa7e');

export const HEALTHY_GRASS_COLOR = new THREE.Color('#7dc48d');
export const DROUGHT_GRASS_COLOR = new THREE.Color('#b59862');

export const HEALTHY_SPROUT_COLOR = new THREE.Color('#a6deb0');
export const DROUGHT_SPROUT_COLOR = new THREE.Color('#c9ae74');

export const HEALTHY_LEAF_MINT_COLOR = new THREE.Color('#98d8aa');
export const DROUGHT_LEAF_MINT_COLOR = new THREE.Color('#ab9b67');

export const HEALTHY_LEAF_SAGE_COLOR = new THREE.Color('#78bc8e');
export const DROUGHT_LEAF_SAGE_COLOR = new THREE.Color('#968356');

export const HEALTHY_LEAF_BLOSSOM_COLOR = new THREE.Color('#f3b8c8');
export const DROUGHT_LEAF_BLOSSOM_COLOR = new THREE.Color('#c99d88');

export const CLOUD_DAY_COLOR = new THREE.Color('#fbfaf7');
export const CLOUD_RAIN_COLOR = new THREE.Color('#6f7e94');
export const CLOUD_DROUGHT_COLOR = new THREE.Color('#dfd3be');

export function createMaterialLibrary(isSoftwareGl: boolean): AtollMaterialLibrary {
  const allMaterials: THREE.Material[] = [];

  const track = <T extends THREE.Material>(mat: T): T => {
    allMaterials.push(mat);
    return mat;
  };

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

  const soil = std(BARE_SOIL_COLOR.getHex(), 0.92, 0.0);
  const rockPrimary = std('#858b96', 0.94, 0.04);
  const rockSecondary = std('#9ea5b0', 0.88, 0.04);
  const rockPebble = std('#b5bcc4', 0.78, 0.06);
  const sandLight = std('#eadbbd', 0.92, 0.0);
  const sandstoneOchre = std('#d7a875', 0.92, 0.02);
  const slateStone = std('#7c8696', 0.9, 0.05);
  const ashDark = std('#5c575c', 0.96, 0.04);
  const cinderGlow = std('#ff824a', 0.5, 0.0, {
    emissive: new THREE.Color('#ff5e2b'),
    emissiveIntensity: 0.9,
  });

  const grass = std('#7dc48d', 0.86, 0.0);
  const sprout = std('#a6deb0', 0.76, 0.0);
  const steppeGold = std('#dec17a', 0.88, 0.0);

  const trunk = std('#9c7b67', 0.92, 0.02);
  const palmTrunk = std('#b38f72', 0.9, 0.02);
  const charredBark = std('#594b46', 0.94, 0.02);
  const leafMint = std('#98d8aa', 0.82, 0.0);
  const leafSage = std('#78bc8e', 0.84, 0.0);
  const leafCypress = std('#5c9678', 0.85, 0.0);
  const leafBlossom = std('#f3b8c8', 0.78, 0.0);
  const heatherBloom = std('#b697d8', 0.78, 0.0);
  const reedBrown = std('#8f694f', 0.88, 0.0);

  const fungalCapLavender = std('#b8a4df', 0.76, 0.0);
  const fungalCapCoral = std('#eba6b2', 0.76, 0.0);
  const fungalStem = std('#efe6d8', 0.86, 0.0);
  const sporeGlow = std('#c9f2d8', 0.4, 0.0, {
    emissive: new THREE.Color('#96e8c3'),
    emissiveIntensity: 0.85,
  });

  const flowerColors = [
    std('#f7a8b8', 0.72, 0.0),
    std('#fae08c', 0.72, 0.0),
    std('#c4b4f0', 0.72, 0.0),
    std('#f5b092', 0.72, 0.0),
  ];
  const flowerCenter = std('#f7d06b', 0.65, 0.05);

  const water = track(
    new THREE.MeshPhysicalMaterial({
      color: '#7cd4dc',
      roughness: 0.16,
      metalness: 0.06,
      transparent: true,
      opacity: isSoftwareGl ? 0.82 : 0.78,
      clearcoat: 0.7,
      clearcoatRoughness: 0.15,
      flatShading: true,
    }),
  );

  const waterLagoon = track(
    new THREE.MeshPhysicalMaterial({
      color: '#6ce2df',
      roughness: 0.14,
      metalness: 0.05,
      transparent: true,
      opacity: isSoftwareGl ? 0.84 : 0.76,
      clearcoat: 0.75,
      clearcoatRoughness: 0.14,
      flatShading: true,
    }),
  );

  const waterThermal = track(
    new THREE.MeshPhysicalMaterial({
      color: '#88d9c8',
      roughness: 0.18,
      metalness: 0.06,
      transparent: true,
      opacity: isSoftwareGl ? 0.84 : 0.78,
      clearcoat: 0.65,
      clearcoatRoughness: 0.16,
      flatShading: true,
    }),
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

  const cottageWallCream = std('#f7efe2', 0.88, 0.02);
  const cottageWallBlush = std('#f4ded8', 0.88, 0.02);
  const roofTerracotta = std('#df9682', 0.78, 0.04);
  const roofLavender = std('#9ea0c7', 0.78, 0.04);
  const roofRose = std('#d98d99', 0.78, 0.04);
  const roofThatch = std('#d9c28e', 0.92, 0.0);
  const pathStone = std('#d8cfc4', 0.92, 0.02);

  const windowLit = std('#5c6678', 0.35, 0.15, {
    emissive: new THREE.Color('#ffcf75'),
    emissiveIntensity: 0.05,
  });

  const lanternGlow = std('#ffddb0', 0.45, 0.0, {
    emissive: new THREE.Color('#ffae52'),
    emissiveIntensity: 0.25,
  });
  const lanternTrim = std('#6b5b53', 0.65, 0.28);
  const brassMetal = std('#d9b468', 0.35, 0.75);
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

  return {
    soil,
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
    dispose: () => {
      allMaterials.forEach((m) => m.dispose());
    },
  };
}
