import * as THREE from 'three';
import { BiomeId, DayPhase, TimeInfo } from '../types/world';
import { _colorA, _colorB, _colorC, createRng } from './mathUtils';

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

const MARSH_HORIZON_TINT = new THREE.Color('#cbeff2');
const ASHLAND_HORIZON_TINT = new THREE.Color('#dfc0b8');
const STEPPE_HORIZON_TINT = new THREE.Color('#f0dec0');
const FUNGAL_HORIZON_TINT = new THREE.Color('#d2cbed');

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
    mistFactor: number,
    droughtFactor: number,
    ashFactor: number,
    sporeFactor: number,
    biomeId: BiomeId | null,
    reducedMotion: boolean,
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
  const skyGeo = new THREE.SphereGeometry(72, 32, 24);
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
  const sunMat = new THREE.MeshBasicMaterial({ color: '#fff3c4', fog: false });
  geometries.push(sunGeo);
  materials.push(sunMat);
  const sunMesh = new THREE.Mesh(sunGeo, sunMat);
  group.add(sunMesh);

  const moonGeo = new THREE.SphereGeometry(1.05, 16, 12);
  const moonMat = new THREE.MeshBasicMaterial({ color: '#eaf1ff', fog: false });
  geometries.push(moonGeo);
  materials.push(moonMat);
  const moonMesh = new THREE.Mesh(moonGeo, moonMat);
  group.add(moonMesh);

  const starCount = 96;
  const starGeo = new THREE.SphereGeometry(0.11, 6, 6);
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
    const phi = rng() * Math.PI * 0.44;
    const r = 56 + rng() * 6;
    dummy.position.set(
      r * Math.sin(phi) * Math.cos(theta),
      r * Math.cos(phi),
      r * Math.sin(phi) * Math.sin(theta),
    );
    const s = 0.55 + rng() * 1.1;
    dummy.scale.setScalar(s);
    dummy.updateMatrix();
    stars.setMatrixAt(i, dummy.matrix);
  }
  stars.instanceMatrix.needsUpdate = true;
  stars.computeBoundingSphere();
  group.add(stars);

  // Layer 10 Aurora Borealis
  const auroraGroup = new THREE.Group();
  const auroraUniformsList: Array<{ uTime: { value: number }; uOpacity: { value: number } }> = [];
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
  const rainCount = 200;
  const rainGeo = new THREE.CylinderGeometry(0.011, 0.011, 0.54, 4);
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
    const rad = Math.sqrt(rng()) * 6.2;
    rainDrops.push({
      x: Math.cos(angle) * rad,
      y: -2 + rng() * 12.5,
      z: Math.sin(angle) * rad,
      speed: 9.8 + rng() * 4.5,
    });
  }
  group.add(rainMesh);

  // Floating Motes System (handles drifting ash embers in ash_wind OR glowing spores in spores)
  const moteCount = 64;
  const moteGeo = new THREE.SphereGeometry(0.042, 5, 4);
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
    const rad = Math.sqrt(rng()) * 4.8;
    motes.push({
      x: Math.cos(angle) * rad,
      y: 0.2 + rng() * 4.5,
      z: Math.sin(angle) * rad,
      speed: 0.45 + rng() * 0.55,
      phase: rng() * Math.PI * 2,
    });
  }
  group.add(moteMesh);

  // Lighting rig
  const hemiLight = new THREE.HemisphereLight('#c6e3fa', '#9ec4a4', 0.95);
  hemiLight.position.set(0, 20, 0);
  scene.add(hemiLight);

  const keyLight = new THREE.DirectionalLight('#fff5e0', 1.72);
  keyLight.position.set(9, 13, 8);
  keyLight.castShadow = !_isSoftwareGl;
  if (!_isSoftwareGl) {
    keyLight.shadow.mapSize.set(1024, 1024);
    keyLight.shadow.camera.near = 1;
    keyLight.shadow.camera.far = 36;
    const d = 7.4;
    keyLight.shadow.camera.left = -d;
    keyLight.shadow.camera.right = d;
    keyLight.shadow.camera.top = d;
    keyLight.shadow.camera.bottom = -d;
    keyLight.shadow.bias = -0.0005;
    keyLight.shadow.normalBias = 0.025;
  }
  scene.add(keyLight);

  const fillLight = new THREE.DirectionalLight('#b8d4f5', 0.42);
  fillLight.position.set(-9, 5, -7);
  scene.add(fillLight);

  scene.add(group);

  const update = (
    hoursFloat: number,
    elapsed: number,
    delta: number,
    greenFactor: number,
    auroraFactor: number,
    nightAmount: number,
    rainFactor: number,
    mistFactor: number,
    droughtFactor: number,
    ashFactor: number,
    sporeFactor: number,
    biomeId: BiomeId | null,
    reducedMotion: boolean,
  ) => {
    const dt = Math.min(delta, 0.08);
    const animAmp = reducedMotion ? 0.2 : 1.0;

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

    // Zenith
    _colorA.copy(s0.zenith).lerp(s1.zenith, t);
    _colorB.copy(DULL_ZENITH_DAY).lerp(DULL_ZENITH_NIGHT, nightAmount);
    _colorC.copy(_colorA).lerp(_colorB, dullMix * 0.85);
    _colorC.lerp(DROUGHT_ZENITH, droughtFactor * (1 - nightAmount * 0.55));
    _colorC.lerp(ASH_ZENITH, ashFactor * (1 - nightAmount * 0.45));
    _colorC.lerp(SPORE_ZENITH, sporeFactor * 0.55);
    _colorC.lerp(RAIN_ZENITH, rainFactor * 0.78);
    skyUniforms.uZenith.value.copy(_colorC);

    // Horizon (biome accent shifts horizon softly in daylight)
    _colorA.copy(s0.horizon).lerp(s1.horizon, t);
    const dayTint = 1 - nightAmount;
    if (biomeId === 'coastal_marsh') {
      _colorA.lerp(MARSH_HORIZON_TINT, 0.26 * dayTint);
    } else if (biomeId === 'volcanic_ashland') {
      _colorA.lerp(ASHLAND_HORIZON_TINT, 0.26 * dayTint);
    } else if (biomeId === 'dry_steppe') {
      _colorA.lerp(STEPPE_HORIZON_TINT, 0.26 * dayTint);
    } else if (biomeId === 'fungal_hollow') {
      _colorA.lerp(FUNGAL_HORIZON_TINT, 0.28 * dayTint);
    }
    _colorB.copy(DULL_HORIZON_DAY).lerp(DULL_HORIZON_NIGHT, nightAmount);
    _colorC.copy(_colorA).lerp(_colorB, dullMix * 0.85);
    _colorC.lerp(DROUGHT_HORIZON, droughtFactor * (1 - nightAmount * 0.55));
    _colorC.lerp(ASH_HORIZON, ashFactor * (1 - nightAmount * 0.45));
    _colorC.lerp(SPORE_HORIZON, sporeFactor * 0.5);
    _colorC.lerp(RAIN_HORIZON, rainFactor * 0.78);
    skyUniforms.uHorizon.value.copy(_colorC);

    // Nadir
    _colorA.copy(s0.nadir).lerp(s1.nadir, t);
    _colorB.copy(DULL_NADIR_DAY).lerp(DULL_NADIR_NIGHT, nightAmount);
    _colorC.copy(_colorA).lerp(_colorB, dullMix * 0.85);
    _colorC.lerp(DROUGHT_NADIR, droughtFactor * (1 - nightAmount * 0.55));
    _colorC.lerp(ASH_NADIR, ashFactor * (1 - nightAmount * 0.45));
    _colorC.lerp(SPORE_NADIR, sporeFactor * 0.5);
    _colorC.lerp(RAIN_NADIR, rainFactor * 0.78);
    skyUniforms.uNadir.value.copy(_colorC);

    fog.color.copy(skyUniforms.uHorizon.value);
    fog.density =
      0.009 +
      rainFactor * 0.006 +
      mistFactor * 0.0075 +
      droughtFactor * 0.005 +
      ashFactor * 0.0065 +
      sporeFactor * 0.0055;

    keyLight.color.copy(s0.keyColor).lerp(s1.keyColor, t);
    keyLight.color.lerp(DROUGHT_KEY_COLOR, droughtFactor * 0.65);
    keyLight.color.lerp(RAIN_KEY_COLOR, rainFactor * 0.7);

    const baseKeyIntensity = THREE.MathUtils.lerp(s0.keyIntensity, s1.keyIntensity, t);
    keyLight.intensity =
      baseKeyIntensity *
      (1 - rainFactor * 0.45 - mistFactor * 0.18 - ashFactor * 0.15) *
      (1 + droughtFactor * 0.12);

    hemiLight.color.copy(s0.hemiSky).lerp(s1.hemiSky, t).lerp(RAIN_HORIZON, rainFactor * 0.5);
    hemiLight.groundColor
      .copy(s0.hemiGround)
      .lerp(s1.hemiGround, t)
      .lerp(DROUGHT_NADIR, droughtFactor * 0.45);
    hemiLight.intensity =
      THREE.MathUtils.lerp(s0.hemiIntensity, s1.hemiIntensity, t) * (1 - rainFactor * 0.2);

    fillLight.intensity = THREE.MathUtils.lerp(0.45, 0.25, nightAmount);

    const sunAngle = ((hoursFloat - 6) / 12) * Math.PI;
    const orbitR = 44;
    const sunX = -Math.cos(sunAngle) * orbitR;
    const sunY = Math.sin(sunAngle) * orbitR * 0.85;
    sunMesh.position.set(sunX, sunY, -18);
    sunMesh.visible = sunY > -6 && greenFactor > 0.15 && rainFactor < 0.7;

    const moonAngle = sunAngle + Math.PI;
    const moonX = -Math.cos(moonAngle) * orbitR;
    const moonY = Math.sin(moonAngle) * orbitR * 0.85;
    moonMesh.position.set(moonX, moonY, -20);
    moonMesh.visible = moonY > -6 && rainFactor < 0.7;

    if (nightAmount < 0.55) {
      const clampedY = Math.max(4.5, Math.sin(sunAngle) * 14);
      keyLight.position.set(-Math.cos(sunAngle) * 11, clampedY, 7);
    } else {
      const clampedY = Math.max(6.0, Math.sin(moonAngle) * 12);
      keyLight.position.set(-Math.cos(moonAngle) * 9, clampedY, 6);
    }

    starMat.opacity =
      Math.max(0, (nightAmount - 0.15) / 0.85) *
      (1 - dullMix * 0.75) *
      (1 - rainFactor * 0.9) *
      0.85;
    stars.visible = starMat.opacity > 0.02;
    stars.rotation.y = elapsed * 0.004;

    auroraGroup.visible = auroraFactor > 0.01 && rainFactor < 0.85;
    if (auroraGroup.visible) {
      const timeGlow = THREE.MathUtils.lerp(0.24, 0.82, nightAmount) * (1 - rainFactor);
      const nextOpacity = auroraFactor * timeGlow;
      for (let i = 0; i < auroraUniformsList.length; i++) {
        auroraUniformsList[i].uTime.value = elapsed;
        auroraUniformsList[i].uOpacity.value = nextOpacity;
      }
    }

    rainMesh.visible = rainFactor > 0.02;
    if (rainMesh.visible) {
      rainMat.opacity = rainFactor * 0.52;
      for (let i = 0; i < rainCount; i++) {
        const drop = rainDrops[i];
        drop.y -= drop.speed * dt * animAmp;
        drop.x -= 1.2 * dt * animAmp;
        if (drop.y < -2.4) {
          drop.y = 10.5;
          if (drop.x < -6.5) drop.x += 13.0;
        }
        dummy.position.set(drop.x, drop.y, drop.z);
        dummy.rotation.set(0, 0, -0.12);
        dummy.scale.set(1, 0.9 + rainFactor * 0.35, 1);
        dummy.updateMatrix();
        rainMesh.setMatrixAt(i, dummy.matrix);
      }
      rainMesh.instanceMatrix.needsUpdate = true;
    }

    const moteStrength = Math.max(ashFactor, sporeFactor);
    moteMesh.visible = moteStrength > 0.03;
    if (moteMesh.visible) {
      if (ashFactor >= sporeFactor) {
        moteMat.color.set('#ffb482');
      } else {
        moteMat.color.set('#bcefd8');
      }
      moteMat.opacity = moteStrength * 0.72;
      for (let i = 0; i < moteCount; i++) {
        const m = motes[i];
        m.y += m.speed * dt * animAmp;
        if (m.y > 5.2) m.y = 0.2;
        const driftX = m.x + Math.sin(elapsed * 0.8 + m.phase) * 0.35 + (ashFactor > sporeFactor ? elapsed * 0.25 : 0);
        const wrappedX = ((driftX + 5) % 10 + 10) % 10 - 5;
        dummy.position.set(wrappedX, m.y, m.z + Math.cos(elapsed * 0.7 + m.phase) * 0.25);
        dummy.rotation.set(0, 0, 0);
        dummy.scale.setScalar(0.65 + 0.45 * Math.sin(elapsed * 2.1 + m.phase));
        dummy.updateMatrix();
        moteMesh.setMatrixAt(i, dummy.matrix);
      }
      moteMesh.instanceMatrix.needsUpdate = true;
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
