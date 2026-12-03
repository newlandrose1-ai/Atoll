import * as THREE from 'three';
import { BiomeId, DayPhase, TimeInfo } from '../types/world';
import {
  _colorA,
  _colorB,
  _colorC,
  _mat4A,
  _quatA,
  _vec3A,
  _vec3B,
  createRng,
} from './mathUtils';

export function getHoursFloat(overrideHours: number | null): number {
  if (overrideHours !== null) {
    return ((overrideHours % 24) + 24) % 24;
  }
  const now = new Date();
  return now.getHours() + now.getMinutes() / 60 + now.getSeconds() / 3600;
}

export function getNightAmount(hoursFloat: number): number {
  if (hoursFloat < 5.0) return 1;
  if (hoursFloat < 7.5) return 1 - THREE.MathUtils.smoothstep(hoursFloat, 5.0, 7.5);
  if (hoursFloat < 17.5) return 0;
  if (hoursFloat < 20.5) return THREE.MathUtils.smoothstep(hoursFloat, 17.5, 20.5);
  return 1;
}

export function getTimeInfo(overrideHours: number | null): TimeInfo {
  const hoursFloat = getHoursFloat(overrideHours);
  const wholeHour = Math.floor(hoursFloat);
  const mins = Math.floor((hoursFloat - wholeHour) * 60);
  const period = wholeHour >= 12 ? 'PM' : 'AM';
  const h12 = wholeHour % 12 === 0 ? 12 : wholeHour % 12;
  const formattedTime = `${h12}:${mins.toString().padStart(2, '0')} ${period}`;

  let phase: DayPhase = 'Daylight';
  if (hoursFloat < 5 || hoursFloat >= 20.5) phase = 'Night';
  else if (hoursFloat < 7.5) phase = 'Dawn';
  else if (hoursFloat < 16.75) phase = 'Daylight';
  else if (hoursFloat < 19.25) phase = 'Golden Hour';
  else phase = 'Dusk';

  return { hoursFloat, formattedTime, phase, nightAmount: getNightAmount(hoursFloat) };
}

interface SkyStop {
  hour: number;
  zenith: THREE.Color;
  horizon: THREE.Color;
  nadir: THREE.Color;
  keyColor: THREE.Color;
  keyIntensity: number;
  hemiSky: THREE.Color;
  hemiGround: THREE.Color;
  hemiIntensity: number;
}

const SKY_STOPS: SkyStop[] = [
  {
    hour: 0,
    zenith: new THREE.Color('#131933'),
    horizon: new THREE.Color('#27335c'),
    nadir: new THREE.Color('#101529'),
    keyColor: new THREE.Color('#a7c2f2'),
    keyIntensity: 0.72,
    hemiSky: new THREE.Color('#394878'),
    hemiGround: new THREE.Color('#1f263b'),
    hemiIntensity: 0.62,
  },
  {
    hour: 5,
    zenith: new THREE.Color('#2c3663'),
    horizon: new THREE.Color('#69608c'),
    nadir: new THREE.Color('#222742'),
    keyColor: new THREE.Color('#c8b6e6'),
    keyIntensity: 0.78,
    hemiSky: new THREE.Color('#5a5e8c'),
    hemiGround: new THREE.Color('#312d45'),
    hemiIntensity: 0.68,
  },
  {
    hour: 6.5,
    zenith: new THREE.Color('#7796cf'),
    horizon: new THREE.Color('#f7c3b2'),
    nadir: new THREE.Color('#d7b7c4'),
    keyColor: new THREE.Color('#ffd3a8'),
    keyIntensity: 1.35,
    hemiSky: new THREE.Color('#b6c8ed'),
    hemiGround: new THREE.Color('#b59b8f'),
    hemiIntensity: 0.85,
  },
  {
    hour: 9.5,
    zenith: new THREE.Color('#78b4e6'),
    horizon: new THREE.Color('#dff0fa'),
    nadir: new THREE.Color('#c5dfef'),
    keyColor: new THREE.Color('#fff5e0'),
    keyIntensity: 1.72,
    hemiSky: new THREE.Color('#c6e3fa'),
    hemiGround: new THREE.Color('#9ec4a4'),
    hemiIntensity: 0.95,
  },
  {
    hour: 13.5,
    zenith: new THREE.Color('#70aee3'),
    horizon: new THREE.Color('#e2f2fa'),
    nadir: new THREE.Color('#c9e3f0'),
    keyColor: new THREE.Color('#fff6e4'),
    keyIntensity: 1.8,
    hemiSky: new THREE.Color('#cce7fc'),
    hemiGround: new THREE.Color('#a2c7a8'),
    hemiIntensity: 0.98,
  },
  {
    hour: 17.5,
    zenith: new THREE.Color('#6c74b0'),
    horizon: new THREE.Color('#f5b39b'),
    nadir: new THREE.Color('#c699a8'),
    keyColor: new THREE.Color('#ffb580'),
    keyIntensity: 1.45,
    hemiSky: new THREE.Color('#a89ec9'),
    hemiGround: new THREE.Color('#9c7f72'),
    hemiIntensity: 0.85,
  },
  {
    hour: 19.5,
    zenith: new THREE.Color('#2f3563'),
    horizon: new THREE.Color('#7c608a'),
    nadir: new THREE.Color('#222442'),
    keyColor: new THREE.Color('#b8b8ea'),
    keyIntensity: 0.82,
    hemiSky: new THREE.Color('#52588a'),
    hemiGround: new THREE.Color('#2c2940'),
    hemiIntensity: 0.68,
  },
  {
    hour: 24,
    zenith: new THREE.Color('#131933'),
    horizon: new THREE.Color('#27335c'),
    nadir: new THREE.Color('#101529'),
    keyColor: new THREE.Color('#a7c2f2'),
    keyIntensity: 0.72,
    hemiSky: new THREE.Color('#394878'),
    hemiGround: new THREE.Color('#1f263b'),
    hemiIntensity: 0.62,
  },
];

const DULL_ZENITH_DAY = new THREE.Color('#8e97a3');
const DULL_HORIZON_DAY = new THREE.Color('#c3cad2');
const DULL_NADIR_DAY = new THREE.Color('#aeb6c0');

const DULL_ZENITH_NIGHT = new THREE.Color('#1b202b');
const DULL_HORIZON_NIGHT = new THREE.Color('#303745');
const DULL_NADIR_NIGHT = new THREE.Color('#181c24');

const RAIN_ZENITH = new THREE.Color('#313e54');
const RAIN_HORIZON = new THREE.Color('#5e6d82');
const RAIN_NADIR = new THREE.Color('#263042');
const RAIN_KEY_COLOR = new THREE.Color('#9db3cf');

const DROUGHT_ZENITH = new THREE.Color('#b8a48b');
const DROUGHT_HORIZON = new THREE.Color('#e2cdb0');
const DROUGHT_NADIR = new THREE.Color('#bfa78a');
const DROUGHT_KEY_COLOR = new THREE.Color('#ffdca8');

const ASH_ZENITH = new THREE.Color('#6b5b5e');
const ASH_HORIZON = new THREE.Color('#bfa197');
const ASH_NADIR = new THREE.Color('#594c50');

const SPORE_ZENITH = new THREE.Color('#5d5887');
const SPORE_HORIZON = new THREE.Color('#b7addb');
const SPORE_NADIR = new THREE.Color('#4a466b');

const MARSH_ZENITH_TINT = new THREE.Color('#69b3d6');
const MARSH_HORIZON_TINT = new THREE.Color('#cbeff2');
const MARSH_NADIR_TINT = new THREE.Color('#addbe0');
const MARSH_KEY_TINT = new THREE.Color('#eefaf9');
const MARSH_HEMI_GROUND = new THREE.Color('#95beba');

const ASHLAND_ZENITH_TINT = new THREE.Color('#666275');
const ASHLAND_HORIZON_TINT = new THREE.Color('#dfc0b8');
const ASHLAND_NADIR_TINT = new THREE.Color('#8a7a7c');
const ASHLAND_KEY_TINT = new THREE.Color('#ffdfc7');
const ASHLAND_HEMI_GROUND = new THREE.Color('#8a7a78');

const STEPPE_ZENITH_TINT = new THREE.Color('#6da8db');
const STEPPE_HORIZON_TINT = new THREE.Color('#f0dec0');
const STEPPE_NADIR_TINT = new THREE.Color('#d4be98');
const STEPPE_KEY_TINT = new THREE.Color('#fff0c9');
const STEPPE_HEMI_GROUND = new THREE.Color('#c4ab82');

const FUNGAL_ZENITH_TINT = new THREE.Color('#5a5e9c');
const FUNGAL_HORIZON_TINT = new THREE.Color('#d2cbed');
const FUNGAL_NADIR_TINT = new THREE.Color('#8782ab');
const FUNGAL_KEY_TINT = new THREE.Color('#e8e2ff');
const FUNGAL_HEMI_GROUND = new THREE.Color('#839e98');

const ASH_MOTE_COLOR = new THREE.Color('#ffb482');
const SPORE_MOTE_COLOR = new THREE.Color('#bcefd8');
const DUST_MOTE_COLOR = new THREE.Color('#f2dec0');
const POLLEN_MOTE_COLOR = new THREE.Color('#fcf0ba');
const SPRAY_MOTE_COLOR = new THREE.Color('#d8f6fa');
const BREEZE_STREAK_COLOR = new THREE.Color('#f2f8ff');
const MIST_WISP_COLOR = new THREE.Color('#e6f0f7');

const AURORA_DEFAULT_A = new THREE.Color('#7cf2d4');
const AURORA_DEFAULT_B = new THREE.Color('#b39ef7');
const AURORA_ASH_A = new THREE.Color('#ffb38a');
const AURORA_ASH_B = new THREE.Color('#e08ec4');
const AURORA_FUNGAL_A = new THREE.Color('#96f7d2');
const AURORA_FUNGAL_B = new THREE.Color('#c8a3ff');
const AURORA_MARSH_A = new THREE.Color('#7ee8f2');
const AURORA_MARSH_B = new THREE.Color('#9be8c0');

const STARRY_FX_ZENITH = new THREE.Color('#0c122e');
const STARRY_FX_HORIZON = new THREE.Color('#1d2b5c');
const STARRY_FX_NADIR = new THREE.Color('#0c1026');

const COSMIC_ZENITH_DAY = new THREE.Color('#475285');
const COSMIC_HORIZON_DAY = new THREE.Color('#c8bfe3');
const COSMIC_NADIR_DAY = new THREE.Color('#6670a1');

const COSMIC_ZENITH_NIGHT = new THREE.Color('#1c244a');
const COSMIC_HORIZON_NIGHT = new THREE.Color('#424a7d');
const COSMIC_NADIR_NIGHT = new THREE.Color('#232b54');

export interface SkySystem {
  group: THREE.Group;
  keyLight: THREE.DirectionalLight;
  fillLight: THREE.DirectionalLight;
  hemiLight: THREE.HemisphereLight;
  fog: THREE.FogExp2;
  auroraGroup: THREE.Group;
  update: (
    hoursFloat: number,
    elapsed: number,
    delta: number,
    greenFactor: number,
    auroraFactor: number,
    nightAmount: number,
    rainFactor: number,
    breezeFactor: number,
    mistFactor: number,
    droughtFactor: number,
    ashFactor: number,
    sporeFactor: number,
    biomeId: BiomeId | null,
    reducedMotion: boolean,
    starryNightFactor?: number,
    sunFactor?: number,
    cosmicFade?: number,
    observatoryActive?: boolean,
  ) => void;
  dispose: () => void;
}

export function createSkySystem(scene: THREE.Scene, _isSoftwareGl: boolean): SkySystem {
  const group = new THREE.Group();
  const geometries: THREE.BufferGeometry[] = [];
  const materials: THREE.Material[] = [];

  const skyUniforms = {
    uZenith: { value: new THREE.Color('#78b4e6') },
    uHorizon: { value: new THREE.Color('#dff0fa') },
    uNadir: { value: new THREE.Color('#c5dfef') },
  };
  const skyGeo = new THREE.SphereGeometry(280, 32, 24);
  geometries.push(skyGeo);

  const skyMat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    uniforms: skyUniforms,
    vertexShader: `
      varying vec3 vWorldPos;
      void main() {
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorldPos = wp.xyz;
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: `
      uniform vec3 uZenith;
      uniform vec3 uHorizon;
      uniform vec3 uNadir;
      varying vec3 vWorldPos;
      void main() {
        float h = normalize(vWorldPos).y;
        vec3 col = h >= 0.0
          ? mix(uHorizon, uZenith, pow(clamp(h, 0.0, 1.0), 0.62))
          : mix(uHorizon, uNadir, pow(clamp(-h, 0.0, 1.0), 0.72));
        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });
  materials.push(skyMat);
  const skyDome = new THREE.Mesh(skyGeo, skyMat);
  group.add(skyDome);

  const fog = new THREE.FogExp2('#dff0fa', 0.009);
  scene.fog = fog;

  const sunGeo = new THREE.SphereGeometry(1.5, 16, 12);
  const sunMat = new THREE.MeshBasicMaterial({
    color: '#fff3c4',
    transparent: true,
    opacity: 1,
    fog: false,
  });
  const sunHaloGeo = new THREE.SphereGeometry(2.85, 16, 12);
  const sunHaloMat = new THREE.MeshBasicMaterial({
    color: '#ffe8a3',
    transparent: true,
    opacity: 0.24,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    fog: false,
  });
  geometries.push(sunGeo, sunHaloGeo);
  materials.push(sunMat, sunHaloMat);
  const sunMesh = new THREE.Mesh(sunGeo, sunMat);
  const sunHaloMesh = new THREE.Mesh(sunHaloGeo, sunHaloMat);
  sunMesh.add(sunHaloMesh);
  group.add(sunMesh);

  const moonGeo = new THREE.SphereGeometry(1.05, 16, 12);
  const moonMat = new THREE.MeshBasicMaterial({
    color: '#eaf1ff',
    transparent: true,
    opacity: 1,
    fog: false,
  });
  const moonHaloGeo = new THREE.SphereGeometry(2.0, 16, 12);
  const moonHaloMat = new THREE.MeshBasicMaterial({
    color: '#b8d0ff',
    transparent: true,
    opacity: 0.2,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    fog: false,
  });
  geometries.push(moonGeo, moonHaloGeo);
  materials.push(moonMat, moonHaloMat);
  const moonMesh = new THREE.Mesh(moonGeo, moonMat);
  const moonHaloMesh = new THREE.Mesh(moonHaloGeo, moonHaloMat);
  moonMesh.add(moonHaloMesh);
  group.add(moonMesh);

  const starCount = 128;
  const starGeo = new THREE.SphereGeometry(0.28, 6, 6);
  const starMat = new THREE.MeshBasicMaterial({
    color: '#f8f9ff',
    transparent: true,
    opacity: 0,
    fog: false,
  });
  geometries.push(starGeo);
  materials.push(starMat);

  const stars = new THREE.InstancedMesh(starGeo, starMat, starCount);
  stars.frustumCulled = false;
  const rng = createRng(9182);
  const dummy = new THREE.Object3D();
  for (let i = 0; i < starCount; i++) {
    const theta = rng() * Math.PI * 2;
    const phi = rng() * Math.PI * 0.85;
    const r = 195 + rng() * 24;
    dummy.position.set(
      r * Math.sin(phi) * Math.cos(theta),
      r * Math.cos(phi),
      r * Math.sin(phi) * Math.sin(theta),
    );
    const s = 0.6 + rng() * 1.15;
    dummy.scale.setScalar(s);
    dummy.updateMatrix();
    stars.setMatrixAt(i, dummy.matrix);
  }
  stars.instanceMatrix.needsUpdate = true;
  stars.computeBoundingSphere();
  group.add(stars);

  // Observatory Starry Night FX: 220 twinkling high-density celestial stars (1 InstancedMesh draw call)
  const starryFxCount = 220;
  const starryFxGeo = new THREE.OctahedronGeometry(0.32, 0);
  const starryFxMat = new THREE.MeshBasicMaterial({
    color: '#ffffff',
    transparent: true,
    opacity: 0,
    fog: false,
    depthWrite: false,
  });
  geometries.push(starryFxGeo);
  materials.push(starryFxMat);
  const starryFxStars = new THREE.InstancedMesh(starryFxGeo, starryFxMat, starryFxCount);
  starryFxStars.frustumCulled = false;
  starryFxStars.visible = false;

  const starryFxSpecs: Array<{
    x: number;
    y: number;
    z: number;
    scale: number;
    phase: number;
    speed: number;
  }> = [];
  const starryPalette = ['#ffffff', '#ffe5a3', '#a8d4ff', '#d8bfff', '#fff5d6'];
  for (let i = 0; i < starryFxCount; i++) {
    const theta = rng() * Math.PI * 2;
    const phi = rng() * Math.PI * 0.72;
    const r = 165 + rng() * 34;
    const sx = r * Math.sin(phi) * Math.cos(theta);
    const sy = r * Math.cos(phi) - 6;
    const sz = r * Math.sin(phi) * Math.sin(theta);
    const sc = 0.65 + rng() * 1.4;
    starryFxSpecs.push({
      x: sx,
      y: sy,
      z: sz,
      scale: sc,
      phase: rng() * Math.PI * 2,
      speed: 1.6 + rng() * 2.4,
    });
    _colorA.set(starryPalette[i % starryPalette.length]);
    starryFxStars.setColorAt(i, _colorA);
    dummy.position.set(sx, sy, sz);
    dummy.scale.setScalar(sc);
    dummy.updateMatrix();
    starryFxStars.setMatrixAt(i, dummy.matrix);
  }
  starryFxStars.instanceMatrix.needsUpdate = true;
  if (starryFxStars.instanceColor) starryFxStars.instanceColor.needsUpdate = true;
  group.add(starryFxStars);

  // Subtle Shooting Star Glints (2 pooled streaks, active on clear deep night or Starry Night FX)
  const shootGeo = new THREE.ConeGeometry(0.06, 2.8, 5);
  shootGeo.rotateX(Math.PI / 2);
  geometries.push(shootGeo);
  const shootingStars = [0, 1].map((idx) => {
    const mat = new THREE.MeshBasicMaterial({
      color: idx === 0 ? '#fff6d8' : '#cfe5ff',
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      fog: false,
    });
    materials.push(mat);
    const mesh = new THREE.Mesh(shootGeo, mat);
    mesh.visible = false;
    group.add(mesh);
    return {
      mesh,
      mat,
      startPos: new THREE.Vector3(idx === 0 ? -24 : 22, idx === 0 ? 31 : 28, -36),
      endPos: new THREE.Vector3(idx === 0 ? -4 : 6, idx === 0 ? 19 : 17, -28),
      period: idx === 0 ? 11.5 : 15.0,
      offset: idx === 0 ? 3.2 : 9.4,
      duration: 0.95,
    };
  });

  // Layer 10 Aurora Borealis
  const auroraGroup = new THREE.Group();
  const auroraUniformsList: Array<{
    uTime: { value: number };
    uOpacity: { value: number };
    uColorA: { value: THREE.Color };
    uColorB: { value: THREE.Color };
  }> = [];
  const auroraConfigs = [
    { radius: 22, height: 5.5, y: 12.2, thetaStart: Math.PI * 0.68, thetaLen: Math.PI * 0.72, c1: '#7cf2d4', c2: '#b39ef7' },
    { radius: 25, height: 6.4, y: 13.6, thetaStart: Math.PI * 0.78, thetaLen: Math.PI * 0.66, c1: '#8ae8ff', c2: '#f5a6d0' },
  ];

  auroraConfigs.forEach((cfg, idx) => {
    const aGeo = new THREE.CylinderGeometry(
      cfg.radius,
      cfg.radius * 0.94,
      cfg.height,
      36,
      1,
      true,
      cfg.thetaStart,
      cfg.thetaLen,
    );
    geometries.push(aGeo);

    const uniforms = {
      uTime: { value: 0 },
      uOpacity: { value: 0 },
      uColorA: { value: new THREE.Color(cfg.c1) },
      uColorB: { value: new THREE.Color(cfg.c2) },
      uPhase: { value: idx * 2.1 },
    };
    auroraUniformsList.push(uniforms);

    const aMat = new THREE.ShaderMaterial({
      side: THREE.DoubleSide,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      fog: false,
      uniforms,
      vertexShader: `
        uniform float uTime;
        uniform float uPhase;
        varying vec2 vUv;
        void main() {
          vUv = uv;
          vec3 pos = position;
          float wave = sin(uv.x * 12.0 + uTime * 0.75 + uPhase) * 0.85
                     + cos(uv.x * 7.0 - uTime * 0.45) * 0.55;
          pos.x += wave * 0.6;
          pos.z += wave * 0.8;
          pos.y += sin(uv.x * 8.0 + uTime * 0.5 + uPhase) * 0.45;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(pos, 1.0);
        }
      `,
      fragmentShader: `
        uniform float uTime;
        uniform float uOpacity;
        uniform vec3 uColorA;
        uniform vec3 uColorB;
        uniform float uPhase;
        varying vec2 vUv;
        void main() {
          float edgeX = smoothstep(0.0, 0.18, vUv.x) * (1.0 - smoothstep(0.82, 1.0, vUv.x));
          float edgeY = smoothstep(0.0, 0.25, vUv.y) * pow(1.0 - vUv.y, 1.45);
          float bands = 0.6 + 0.4 * sin(vUv.x * 26.0 + uTime * 0.9 + uPhase);
          vec3 col = mix(uColorA, uColorB, clamp(vUv.y * 0.9 + 0.2 * sin(vUv.x * 6.0 + uTime * 0.3), 0.0, 1.0));
          float alpha = edgeX * edgeY * bands * uOpacity;
          gl_FragColor = vec4(col, alpha);
        }
      `,
    });
    materials.push(aMat);

    const ribbon = new THREE.Mesh(aGeo, aMat);
    ribbon.position.y = cfg.y;
    ribbon.rotation.x = 0.14;
    auroraGroup.add(ribbon);
  });

  auroraGroup.visible = false;
  group.add(auroraGroup);

  // Rain Particle System
  const rainCount = 240;
  const rainGeo = new THREE.CylinderGeometry(0.011, 0.011, 0.56, 4);
  const rainMat = new THREE.MeshBasicMaterial({
    color: '#cde0f5',
    transparent: true,
    opacity: 0,
    depthWrite: false,
  });
  geometries.push(rainGeo);
  materials.push(rainMat);

  const rainMesh = new THREE.InstancedMesh(rainGeo, rainMat, rainCount);
  rainMesh.frustumCulled = false;
  rainMesh.visible = false;
  const rainDrops: Array<{ x: number; y: number; z: number; speed: number }> = [];
  for (let i = 0; i < rainCount; i++) {
    const angle = rng() * Math.PI * 2;
    const rad = Math.sqrt(rng()) * 10.2;
    rainDrops.push({
      x: Math.cos(angle) * rad,
      y: -2 + rng() * 13.5,
      z: Math.sin(angle) * rad,
      speed: 9.8 + rng() * 4.5,
    });
  }
  group.add(rainMesh);

  // Floating Motes System (ash embers in ash_wind, glowing spores in spores, or warm dust in drought)
  const moteCount = 84;
  const moteGeo = new THREE.SphereGeometry(0.044, 5, 4);
  const moteMat = new THREE.MeshBasicMaterial({
    color: '#c9f2d8',
    transparent: true,
    opacity: 0,
    depthWrite: false,
  });
  geometries.push(moteGeo);
  materials.push(moteMat);

  const moteMesh = new THREE.InstancedMesh(moteGeo, moteMat, moteCount);
  moteMesh.frustumCulled = false;
  moteMesh.visible = false;
  const motes: Array<{ x: number; y: number; z: number; speed: number; phase: number }> = [];
  for (let i = 0; i < moteCount; i++) {
    const angle = rng() * Math.PI * 2;
    const rad = Math.sqrt(rng()) * 8.0;
    motes.push({
      x: Math.cos(angle) * rad,
      y: 0.2 + rng() * 4.8,
      z: Math.sin(angle) * rad,
      speed: 0.45 + rng() * 0.55,
      phase: rng() * Math.PI * 2,
    });
  }
  group.add(moteMesh);

  // Wind & Low-Mist Ribbon Wisps (sunlit wind streaks during Breeze, soft fog ribbons during Mist)
  const windCount = 44;
  const windGeo = new THREE.BoxGeometry(0.46, 0.018, 0.036);
  const windMat = new THREE.MeshBasicMaterial({
    color: '#f2f8ff',
    transparent: true,
    opacity: 0,
    depthWrite: false,
  });
  geometries.push(windGeo);
  materials.push(windMat);

  const windMesh = new THREE.InstancedMesh(windGeo, windMat, windCount);
  windMesh.frustumCulled = false;
  windMesh.visible = false;
  const windWisps: Array<{ x: number; y: number; z: number; speed: number; phase: number; len: number }> = [];
  for (let i = 0; i < windCount; i++) {
    windWisps.push({
      x: (rng() - 0.5) * 18.0,
      y: 0.35 + rng() * 3.6,
      z: (rng() - 0.5) * 14.0,
      speed: 1.8 + rng() * 1.6,
      phase: rng() * Math.PI * 2,
      len: 0.7 + rng() * 0.75,
    });
  }
  group.add(windMesh);

  // Lighting rig (3-point: hemisphere sky/ground bounce, warm/moon shadow key, cool rim/fill)
  const hemiLight = new THREE.HemisphereLight('#c6e3fa', '#9ec4a4', 0.95);
  hemiLight.position.set(0, 22, 0);
  scene.add(hemiLight);

  const keyLight = new THREE.DirectionalLight('#fff5e0', 1.72);
  keyLight.position.set(13, 17, 10);
  keyLight.castShadow = !_isSoftwareGl;
  if (!_isSoftwareGl) {
    const hiResShadow =
      typeof window !== 'undefined' &&
      (window.devicePixelRatio || 1) >= 1.5 &&
      window.innerWidth >= 768;
    const shadowSize = hiResShadow ? 2048 : 1024;
    keyLight.shadow.mapSize.set(shadowSize, shadowSize);
    keyLight.shadow.camera.near = 2;
    keyLight.shadow.camera.far = 42;
    const d = 10.2;
    keyLight.shadow.camera.left = -d;
    keyLight.shadow.camera.right = d;
    keyLight.shadow.camera.top = d;
    keyLight.shadow.camera.bottom = -d;
    keyLight.shadow.bias = -0.0004;
    keyLight.shadow.normalBias = 0.02;
    keyLight.shadow.radius = 2.0;
  }
  scene.add(keyLight);

  const fillLight = new THREE.DirectionalLight('#c4dcf7', 0.48);
  fillLight.position.set(-11, 6, -9);
  scene.add(fillLight);

  scene.add(group);

  let cachedMoteMode: 'none' | 'ash' | 'spore' | 'dust' | 'pollen' | 'spray' = 'none';
  let cachedWindMode: 'none' | 'breeze' | 'mist' = 'none';
  let cachedAuroraBiome: BiomeId | null | undefined = undefined;
  let lastStarFxStatic = false;
  let lastStarFxStrength = -1;
  const rainTiltQuat = new THREE.Quaternion().setFromEuler(new THREE.Euler(0, 0, -0.12));

  const update = (
    hoursFloat: number,
    elapsed: number,
    delta: number,
    greenFactor: number,
    auroraFactor: number,
    nightAmount: number,
    rainFactor: number,
    breezeFactor: number,
    mistFactor: number,
    droughtFactor: number,
    ashFactor: number,
    sporeFactor: number,
    biomeId: BiomeId | null,
    reducedMotion: boolean,
    starryNightFactor = 0,
    sunFactor = 0,
    cosmicFade = 0,
    observatoryActive = false,
  ) => {
    const dt = Math.min(delta, 0.08);
    const animAmp = reducedMotion ? 0 : 1.0;
    const starryMix = THREE.MathUtils.clamp(starryNightFactor, 0, 1);
    const obsNightBoost = observatoryActive ? nightAmount * (1 - rainFactor * 0.85) * 0.44 : 0;
    const starFxStrength = Math.max(starryMix, obsNightBoost);
    const cosmicMix = THREE.MathUtils.clamp(cosmicFade, 0, 1);
    const sunMix = THREE.MathUtils.clamp(sunFactor, 0, 1) * (1 - nightAmount * 0.85);

    let s0 = SKY_STOPS[0];
    let s1 = SKY_STOPS[SKY_STOPS.length - 1];
    for (let i = 0; i < SKY_STOPS.length - 1; i++) {
      if (hoursFloat >= SKY_STOPS[i].hour && hoursFloat <= SKY_STOPS[i + 1].hour) {
        s0 = SKY_STOPS[i];
        s1 = SKY_STOPS[i + 1];
        break;
      }
    }
    const t = THREE.MathUtils.smoothstep(hoursFloat, s0.hour, s1.hour);
    const dullMix = 1 - THREE.MathUtils.clamp(greenFactor, 0, 1);
    const dayTint = 1 - nightAmount;
    const biomeTint = 0.28 + 0.72 * dayTint;

    // Zenith (subtle biome sky identity in daylight, tapering softly into dusk & night)
    _colorA.copy(s0.zenith).lerp(s1.zenith, t);
    if (biomeId === 'coastal_marsh') _colorA.lerp(MARSH_ZENITH_TINT, 0.24 * biomeTint);
    else if (biomeId === 'volcanic_ashland') _colorA.lerp(ASHLAND_ZENITH_TINT, 0.34 * biomeTint);
    else if (biomeId === 'dry_steppe') _colorA.lerp(STEPPE_ZENITH_TINT, 0.22 * biomeTint);
    else if (biomeId === 'fungal_hollow') _colorA.lerp(FUNGAL_ZENITH_TINT, 0.32 * biomeTint);
    _colorB.copy(DULL_ZENITH_DAY).lerp(DULL_ZENITH_NIGHT, nightAmount);
    _colorC.copy(_colorA).lerp(_colorB, dullMix * 0.85);
    _colorC.lerp(DROUGHT_ZENITH, droughtFactor * (1 - nightAmount * 0.55));
    _colorC.lerp(ASH_ZENITH, ashFactor * (1 - nightAmount * 0.45));
    _colorC.lerp(SPORE_ZENITH, sporeFactor * 0.55);
    _colorC.lerp(RAIN_ZENITH, rainFactor * 0.78);
    _colorC.lerp(STARRY_FX_ZENITH, starryMix * 0.92);
    if (cosmicMix > 0.005) {
      _colorB.copy(COSMIC_ZENITH_DAY).lerp(COSMIC_ZENITH_NIGHT, nightAmount);
      _colorC.lerp(_colorB, cosmicMix * 0.9);
    }
    skyUniforms.uZenith.value.copy(_colorC);

    // Horizon (stronger biome atmospheric signature)
    _colorA.copy(s0.horizon).lerp(s1.horizon, t);
    if (biomeId === 'coastal_marsh') {
      _colorA.lerp(MARSH_HORIZON_TINT, 0.34 * biomeTint);
    } else if (biomeId === 'volcanic_ashland') {
      _colorA.lerp(ASHLAND_HORIZON_TINT, 0.36 * biomeTint);
    } else if (biomeId === 'dry_steppe') {
      _colorA.lerp(STEPPE_HORIZON_TINT, 0.36 * biomeTint);
    } else if (biomeId === 'fungal_hollow') {
      _colorA.lerp(FUNGAL_HORIZON_TINT, 0.38 * biomeTint);
    }
    _colorB.copy(DULL_HORIZON_DAY).lerp(DULL_HORIZON_NIGHT, nightAmount);
    _colorC.copy(_colorA).lerp(_colorB, dullMix * 0.85);
    _colorC.lerp(DROUGHT_HORIZON, droughtFactor * (1 - nightAmount * 0.55));
    _colorC.lerp(ASH_HORIZON, ashFactor * (1 - nightAmount * 0.45));
    _colorC.lerp(SPORE_HORIZON, sporeFactor * 0.5);
    _colorC.lerp(RAIN_HORIZON, rainFactor * 0.78);
    _colorC.lerp(STARRY_FX_HORIZON, starryMix * 0.88);
    if (cosmicMix > 0.005) {
      _colorB.copy(COSMIC_HORIZON_DAY).lerp(COSMIC_HORIZON_NIGHT, nightAmount);
      _colorC.lerp(_colorB, cosmicMix * 0.9);
    }
    skyUniforms.uHorizon.value.copy(_colorC);

    // Nadir
    _colorA.copy(s0.nadir).lerp(s1.nadir, t);
    if (biomeId === 'coastal_marsh') _colorA.lerp(MARSH_NADIR_TINT, 0.28 * biomeTint);
    else if (biomeId === 'volcanic_ashland') _colorA.lerp(ASHLAND_NADIR_TINT, 0.32 * biomeTint);
    else if (biomeId === 'dry_steppe') _colorA.lerp(STEPPE_NADIR_TINT, 0.3 * biomeTint);
    else if (biomeId === 'fungal_hollow') _colorA.lerp(FUNGAL_NADIR_TINT, 0.32 * biomeTint);
    _colorB.copy(DULL_NADIR_DAY).lerp(DULL_NADIR_NIGHT, nightAmount);
    _colorC.copy(_colorA).lerp(_colorB, dullMix * 0.85);
    _colorC.lerp(DROUGHT_NADIR, droughtFactor * (1 - nightAmount * 0.55));
    _colorC.lerp(ASH_NADIR, ashFactor * (1 - nightAmount * 0.45));
    _colorC.lerp(SPORE_NADIR, sporeFactor * 0.5);
    _colorC.lerp(RAIN_NADIR, rainFactor * 0.78);
    _colorC.lerp(STARRY_FX_NADIR, starryMix * 0.9);
    if (cosmicMix > 0.005) {
      _colorB.copy(COSMIC_NADIR_DAY).lerp(COSMIC_NADIR_NIGHT, nightAmount);
      _colorC.lerp(_colorB, cosmicMix * 0.92);
    }
    skyUniforms.uNadir.value.copy(_colorC);

    const biomeFogMult =
      biomeId === 'fungal_hollow'
        ? 1.22
        : biomeId === 'coastal_marsh'
          ? 1.18
          : biomeId === 'volcanic_ashland'
            ? 1.12
            : biomeId === 'dry_steppe'
              ? 0.84
              : 1.0;

    fog.color.copy(skyUniforms.uHorizon.value);
    fog.density =
      (0.0085 +
        rainFactor * 0.006 +
        mistFactor * 0.009 +
        breezeFactor * 0.001 +
        droughtFactor * 0.005 +
        ashFactor * 0.0065 +
        sporeFactor * 0.0055) *
      biomeFogMult *
      (1 - starryMix * 0.35) *
      (1 - cosmicMix * 0.88);

    keyLight.color.copy(s0.keyColor).lerp(s1.keyColor, t);
    if (biomeId === 'coastal_marsh') keyLight.color.lerp(MARSH_KEY_TINT, 0.24 * dayTint);
    else if (biomeId === 'volcanic_ashland') keyLight.color.lerp(ASHLAND_KEY_TINT, 0.3 * dayTint);
    else if (biomeId === 'dry_steppe') keyLight.color.lerp(STEPPE_KEY_TINT, 0.34 * dayTint);
    else if (biomeId === 'fungal_hollow') keyLight.color.lerp(FUNGAL_KEY_TINT, 0.28 * biomeTint);
    keyLight.color.lerp(DROUGHT_KEY_COLOR, droughtFactor * 0.65);
    keyLight.color.lerp(RAIN_KEY_COLOR, rainFactor * 0.7);
    keyLight.color.lerp(SKY_STOPS[0].keyColor, starryMix * 0.72);

    const baseKeyIntensity = THREE.MathUtils.lerp(s0.keyIntensity, s1.keyIntensity, t);
    const starryKeyIntensity = THREE.MathUtils.lerp(baseKeyIntensity, 0.96, starryMix * 0.78);
    keyLight.intensity =
      starryKeyIntensity *
      (1 - rainFactor * 0.42 - mistFactor * 0.18 - ashFactor * 0.15) *
      (1 + droughtFactor * 0.12 + breezeFactor * 0.04 + sunMix * 0.08);

    hemiLight.color
      .copy(s0.hemiSky)
      .lerp(s1.hemiSky, t);
    if (biomeId === 'coastal_marsh') hemiLight.color.lerp(MARSH_HORIZON_TINT, 0.22 * biomeTint);
    else if (biomeId === 'volcanic_ashland') hemiLight.color.lerp(ASHLAND_HORIZON_TINT, 0.24 * biomeTint);
    else if (biomeId === 'dry_steppe') hemiLight.color.lerp(STEPPE_HORIZON_TINT, 0.22 * biomeTint);
    else if (biomeId === 'fungal_hollow') hemiLight.color.lerp(FUNGAL_HORIZON_TINT, 0.28 * biomeTint);
    hemiLight.color
      .lerp(RAIN_HORIZON, rainFactor * 0.5)
      .lerp(SKY_STOPS[0].hemiSky, starryMix * 0.75);

    hemiLight.groundColor
      .copy(s0.hemiGround)
      .lerp(s1.hemiGround, t);
    if (biomeId === 'coastal_marsh') hemiLight.groundColor.lerp(MARSH_HEMI_GROUND, 0.38 * biomeTint);
    else if (biomeId === 'volcanic_ashland') hemiLight.groundColor.lerp(ASHLAND_HEMI_GROUND, 0.42 * biomeTint);
    else if (biomeId === 'dry_steppe') hemiLight.groundColor.lerp(STEPPE_HEMI_GROUND, 0.42 * biomeTint);
    else if (biomeId === 'fungal_hollow') hemiLight.groundColor.lerp(FUNGAL_HEMI_GROUND, 0.4 * biomeTint);
    hemiLight.groundColor
      .lerp(DROUGHT_NADIR, droughtFactor * 0.45)
      .lerp(SKY_STOPS[0].hemiGround, starryMix * 0.65);
    hemiLight.intensity =
      THREE.MathUtils.lerp(
        THREE.MathUtils.lerp(s0.hemiIntensity, s1.hemiIntensity, t),
        0.74,
        starryMix * 0.75,
      ) * (1 - rainFactor * 0.2);

    fillLight.intensity = THREE.MathUtils.lerp(
      THREE.MathUtils.lerp(0.46, 0.31, nightAmount),
      0.42,
      starryMix,
    );

    const sunAngle = ((hoursFloat - 6) / 12) * Math.PI;
    const orbitR = 145;
    const sunX = -Math.cos(sunAngle) * orbitR;
    const sunY = Math.sin(sunAngle) * orbitR * 0.85;
    sunMesh.position.set(sunX, sunY, -46);
    sunMesh.scale.setScalar(2.6);
    const celestialRainFade = 1 - THREE.MathUtils.smoothstep(rainFactor, 0.2, 0.82);
    const sunAltFade = THREE.MathUtils.smoothstep(sunY, -16, 8);
    const sunAlpha =
      sunAltFade *
      THREE.MathUtils.clamp((greenFactor - 0.12) / 0.25, 0, 1) *
      celestialRainFade *
      (1 - starryMix * 0.92) *
      (1 - cosmicMix * 0.45);
    sunMat.opacity = sunAlpha;
    sunHaloMat.opacity = (0.24 + sunMix * 0.09) * sunAlpha;
    sunMesh.visible = sunAlpha > 0.015;

    const moonAngle = sunAngle + Math.PI;
    const moonX = -Math.cos(moonAngle) * orbitR;
    const moonY = Math.sin(moonAngle) * orbitR * 0.85;
    moonMesh.position.set(moonX, moonY, -52);
    moonMesh.scale.setScalar(2.6);
    const moonAltFade = THREE.MathUtils.smoothstep(moonY, -16, 8);
    const moonAlpha =
      Math.max(moonAltFade, starryMix * 0.78) *
      celestialRainFade *
      (1 - cosmicMix * 0.45);
    moonMat.opacity = moonAlpha;
    moonHaloMat.opacity = (0.2 + starryMix * 0.14) * moonAlpha;
    moonMesh.visible = moonAlpha > 0.015;

    if (nightAmount < 0.55) {
      const clampedY = Math.max(5.5, Math.sin(sunAngle) * 16);
      keyLight.position.set(-Math.cos(sunAngle) * 13.5, clampedY, 8.5);
    } else {
      const clampedY = Math.max(6.8, Math.sin(moonAngle) * 14);
      keyLight.position.set(-Math.cos(moonAngle) * 11, clampedY, 7.5);
    }

    const baseStarOpacity =
      Math.max(0, (nightAmount - 0.15) / 0.85) *
      (1 - dullMix * 0.75) *
      (1 - rainFactor * 0.9) *
      (observatoryActive ? 0.96 : 0.85);
    starMat.opacity = Math.max(baseStarOpacity, starryMix * 0.94, cosmicMix * 0.76);
    stars.visible = starMat.opacity > 0.02;
    stars.rotation.y = elapsed * (0.004 + starryMix * 0.008) * animAmp;

    starryFxStars.visible = starFxStrength > 0.015 && rainFactor < 0.88;
    if (starryFxStars.visible) {
      starryFxMat.opacity = starFxStrength * (1 - rainFactor * 0.75) * 0.95;
      starryFxStars.rotation.y = elapsed * (0.01 + starryMix * 0.006) * animAmp;
      const needsMatrixUpload =
        !reducedMotion ||
        !lastStarFxStatic ||
        Math.abs(starFxStrength - lastStarFxStrength) > 0.008;
      if (needsMatrixUpload) {
        _quatA.identity();
        for (let i = 0; i < starryFxCount; i++) {
          const sp = starryFxSpecs[i];
          const twinkle =
            sp.scale *
            (0.62 + 0.58 * Math.sin(elapsed * sp.speed * animAmp + sp.phase)) *
            (0.42 + 0.58 * starFxStrength);
          _vec3A.set(sp.x, sp.y, sp.z);
          _vec3B.set(twinkle, twinkle, twinkle);
          _mat4A.compose(_vec3A, _quatA, _vec3B);
          starryFxStars.setMatrixAt(i, _mat4A);
        }
        starryFxStars.instanceMatrix.needsUpdate = true;
        lastStarFxStatic = reducedMotion;
        lastStarFxStrength = starFxStrength;
      }
    } else {
      lastStarFxStatic = false;
    }

    const obsShootFloor = observatoryActive ? nightAmount * 0.52 : 0;
    const shootAllowed =
      !reducedMotion &&
      rainFactor < 0.4 &&
      (starryMix > 0.25 || nightAmount > 0.68 || obsShootFloor > 0.28 || cosmicMix > 0.65);
    const shootEnvelope =
      Math.max(starryMix, obsShootFloor, (nightAmount - 0.68) / 0.32, cosmicMix * 0.65) *
      (1 - rainFactor * 1.4);
    for (let i = 0; i < shootingStars.length; i++) {
      const sh = shootingStars[i];
      if (!shootAllowed) {
        sh.mesh.visible = false;
        continue;
      }
      const cyclePos = ((elapsed + sh.offset) % sh.period + sh.period) % sh.period;
      if (cyclePos < sh.duration) {
        const p = cyclePos / sh.duration;
        sh.mesh.visible = true;
        sh.mesh.position.lerpVectors(sh.startPos, sh.endPos, p);
        sh.mesh.lookAt(sh.endPos);
        const fade = Math.sin(p * Math.PI);
        sh.mat.opacity = fade * 0.72 * THREE.MathUtils.clamp(shootEnvelope, 0, 1);
        sh.mesh.scale.set(1, 1, 0.65 + fade * 0.55);
      } else {
        sh.mesh.visible = false;
      }
    }

    const localWeatherScale = 1 - THREE.MathUtils.smoothstep(cosmicMix, 0.12, 0.62);

    auroraGroup.visible = auroraFactor > 0.01 && rainFactor < 0.85 && localWeatherScale > 0.03;
    if (auroraGroup.visible) {
      if (cachedAuroraBiome !== biomeId) {
        cachedAuroraBiome = biomeId;
        const cA =
          biomeId === 'volcanic_ashland'
            ? AURORA_ASH_A
            : biomeId === 'fungal_hollow'
              ? AURORA_FUNGAL_A
              : biomeId === 'coastal_marsh'
                ? AURORA_MARSH_A
                : AURORA_DEFAULT_A;
        const cB =
          biomeId === 'volcanic_ashland'
            ? AURORA_ASH_B
            : biomeId === 'fungal_hollow'
              ? AURORA_FUNGAL_B
              : biomeId === 'coastal_marsh'
                ? AURORA_MARSH_B
                : AURORA_DEFAULT_B;
        for (let i = 0; i < auroraUniformsList.length; i++) {
          auroraUniformsList[i].uColorA.value.copy(cA);
          auroraUniformsList[i].uColorB.value.copy(cB);
        }
      }
      const timeGlow =
        Math.max(THREE.MathUtils.lerp(0.24, 0.82, nightAmount), starryMix * 0.92) *
        (1 - rainFactor);
      const nextOpacity = auroraFactor * timeGlow * localWeatherScale;
      for (let i = 0; i < auroraUniformsList.length; i++) {
        auroraUniformsList[i].uTime.value = elapsed * animAmp;
        auroraUniformsList[i].uOpacity.value = nextOpacity;
      }
    }

    rainMesh.visible = rainFactor > 0.02 && localWeatherScale > 0.04;
    if (rainMesh.visible) {
      const activeDropCount = Math.max(
        28,
        Math.min(rainCount, Math.round(rainCount * (0.22 + rainFactor * 0.78))),
      );
      rainMesh.count = activeDropCount;
      rainMat.opacity = rainFactor * 0.48 * localWeatherScale;
      const rainScaleY = 0.82 + rainFactor * 0.38;
      for (let i = 0; i < activeDropCount; i++) {
        const drop = rainDrops[i];
        drop.y -= drop.speed * dt * animAmp;
        drop.x -= 1.2 * dt * animAmp;
        if (drop.y < -2.6) {
          drop.y = 11.2;
          if (drop.x < -10.4) drop.x += 20.8;
        }
        _vec3A.set(drop.x, drop.y, drop.z);
        _vec3B.set(1, rainScaleY, 1);
        _mat4A.compose(_vec3A, rainTiltQuat, _vec3B);
        rainMesh.setMatrixAt(i, _mat4A);
      }
      rainMesh.instanceMatrix.needsUpdate = true;
    }

    const dustStrength = droughtFactor * 0.55;
    const ambientBiomeMote =
      (1 - rainFactor * 0.85) *
      THREE.MathUtils.clamp((greenFactor - 0.15) / 0.5, 0, 1) *
      (biomeId === 'temperate_grove'
        ? 0.22 * (1 - nightAmount * 0.6)
        : biomeId === 'coastal_marsh'
          ? 0.2 * (0.4 + breezeFactor * 0.6)
          : biomeId === 'dry_steppe'
            ? 0.22 * (1 - nightAmount * 0.5)
            : biomeId === 'fungal_hollow'
              ? 0.26 * (0.45 + nightAmount * 0.55)
              : biomeId === 'volcanic_ashland'
                ? 0.22
                : 0);
    const moteStrength = Math.max(ashFactor, sporeFactor, dustStrength, ambientBiomeMote);
    moteMesh.visible = moteStrength > 0.03 && localWeatherScale > 0.04;
    if (moteMesh.visible) {
      let nextMode: 'ash' | 'spore' | 'dust' | 'pollen' | 'spray';
      if (ashFactor >= sporeFactor && ashFactor >= dustStrength && ashFactor > ambientBiomeMote) {
        nextMode = 'ash';
      } else if (sporeFactor >= dustStrength && sporeFactor > ambientBiomeMote) {
        nextMode = 'spore';
      } else if (dustStrength > ambientBiomeMote) {
        nextMode = 'dust';
      } else if (biomeId === 'volcanic_ashland') {
        nextMode = 'ash';
      } else if (biomeId === 'fungal_hollow') {
        nextMode = 'spore';
      } else if (biomeId === 'coastal_marsh') {
        nextMode = 'spray';
      } else if (biomeId === 'dry_steppe') {
        nextMode = 'dust';
      } else {
        nextMode = 'pollen';
      }
      if (cachedMoteMode !== nextMode) {
        cachedMoteMode = nextMode;
        moteMat.color.copy(
          nextMode === 'ash'
            ? ASH_MOTE_COLOR
            : nextMode === 'spore'
              ? SPORE_MOTE_COLOR
              : nextMode === 'pollen'
                ? POLLEN_MOTE_COLOR
                : nextMode === 'spray'
                  ? SPRAY_MOTE_COLOR
                  : DUST_MOTE_COLOR,
        );
      }
      const isAmbientOnly = Math.max(ashFactor, sporeFactor, dustStrength) <= ambientBiomeMote;
      const baseOpacity = isAmbientOnly
        ? 0.9
        : nextMode === 'dust'
          ? 0.52
          : 0.74;
      moteMat.opacity = Math.min(0.76, moteStrength * baseOpacity) * localWeatherScale;
      const activeMotes = isAmbientOnly ? Math.round(moteCount * 0.42) : moteCount;
      moteMesh.count = activeMotes;
      _quatA.identity();
      for (let i = 0; i < activeMotes; i++) {
        const m = motes[i];
        m.y += m.speed * (nextMode === 'spore' || nextMode === 'pollen' ? 0.52 : 1.0) * dt * animAmp;
        if (m.y > 5.5) m.y = 0.2;
        const driftX =
          m.x +
          Math.sin(elapsed * 0.8 + m.phase) * 0.35 +
          (nextMode === 'ash' || nextMode === 'spray' ? elapsed * 0.24 : 0);
        const wrappedX = ((driftX + 8.5) % 17 + 17) % 17 - 8.5;
        const mz = m.z + Math.cos(elapsed * 0.7 + m.phase) * 0.25;
        const s = (isAmbientOnly ? 0.48 : 0.65) + 0.38 * Math.sin(elapsed * 2.1 + m.phase);
        _vec3A.set(wrappedX, m.y, mz);
        _vec3B.set(s, s, s);
        _mat4A.compose(_vec3A, _quatA, _vec3B);
        moteMesh.setMatrixAt(i, _mat4A);
      }
      moteMesh.instanceMatrix.needsUpdate = true;
    }

    const windStrength = Math.max(breezeFactor, mistFactor * 0.88);
    windMesh.visible = windStrength > 0.03 && localWeatherScale > 0.04;
    if (windMesh.visible) {
      const windMode: 'breeze' | 'mist' = breezeFactor >= mistFactor * 0.9 ? 'breeze' : 'mist';
      if (cachedWindMode !== windMode) {
        cachedWindMode = windMode;
        windMat.color.copy(windMode === 'breeze' ? BREEZE_STREAK_COLOR : MIST_WISP_COLOR);
      }
      windMat.opacity = (windMode === 'breeze' ? breezeFactor * 0.34 : mistFactor * 0.24) * localWeatherScale;
      _quatA.identity();
      const speedMult = windMode === 'breeze' ? 1.85 : 0.42;
      for (let i = 0; i < windCount; i++) {
        const w = windWisps[i];
        w.x += w.speed * speedMult * dt * animAmp;
        if (w.x > 9.2) w.x = -9.2;
        const yPos =
          windMode === 'breeze'
            ? w.y + Math.sin(elapsed * 1.4 + w.phase) * 0.18 * animAmp
            : 0.32 + (w.y % 1.45) + Math.sin(elapsed * 0.65 + w.phase) * 0.08 * animAmp;
        _vec3A.set(w.x, yPos, w.z + Math.cos(elapsed * 0.7 + w.phase) * 0.12);
        if (windMode === 'breeze') {
          _vec3B.set(w.len * (0.9 + breezeFactor * 0.65), 1.0, 1.0);
        } else {
          _vec3B.set(w.len * 2.4, 2.2, 4.5);
        }
        _mat4A.compose(_vec3A, _quatA, _vec3B);
        windMesh.setMatrixAt(i, _mat4A);
      }
      windMesh.instanceMatrix.needsUpdate = true;
    }
  };

  const dispose = () => {
    geometries.forEach((g) => g.dispose());
    materials.forEach((m) => m.dispose());
    scene.remove(group);
    scene.remove(hemiLight);
    scene.remove(keyLight);
    scene.remove(fillLight);
  };

  return { group, keyLight, fillLight, hemiLight, fog, auroraGroup, update, dispose };
}
