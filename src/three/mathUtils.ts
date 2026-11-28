import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

// Pre-allocated scratch helpers (zero GC inside animation loop)
export const _vec3A = new THREE.Vector3();
export const _vec3B = new THREE.Vector3();
export const _vec3C = new THREE.Vector3();
export const _colorA = new THREE.Color();
export const _colorB = new THREE.Color();
export const _colorC = new THREE.Color();
export const _quatA = new THREE.Quaternion();
export const _mat4A = new THREE.Matrix4();

export const ISLAND_RADIUS = 5.85;
export const POND_CENTER_X = 1.35;
export const POND_CENTER_Z = 0.72;
export const POND_RADIUS = 0.96;

// Southeast waterfall channel bearing & exact cliff-lip radius/coordinates
export const SE_WATERFALL_ANGLE = Math.atan2(2.52 - POND_CENTER_Z, 3.04 - POND_CENTER_X);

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
  const notchDip = Math.exp(-(notchDist * notchDist) / (0.16 * 0.16)) * 0.34;
  return ISLAND_RADIUS * (1 + lobeA + lobeB + lobeC) - notchDip;
}

export const WATERFALL_CLIFF_ANGLE = 0.69;
export const WATERFALL_EDGE_RADIUS = islandRadiusAt(WATERFALL_CLIFF_ANGLE) - 0.12;
export const WATERFALL_EDGE_X = Math.cos(WATERFALL_CLIFF_ANGLE) * WATERFALL_EDGE_RADIUS;
export const WATERFALL_EDGE_Z = Math.sin(WATERFALL_CLIFF_ANGLE) * WATERFALL_EDGE_RADIUS;

/**
 * Normalized radial position inside the organic coastline (0 at center, 1 at cliff rim).
 */
export function normalizedIslandRadius(x: number, z: number): number {
  const r = Math.hypot(x, z);
  if (r < 1e-5) return 0;
  const edge = islandRadiusAt(Math.atan2(z, x));
  return r / Math.max(0.5, edge);
}

/**
 * Deterministic PRNG so procedural placement stays balanced and repeatable.
 */
export function createRng(seed = 4217): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

/**
 * Exact height of the island's sculpted top surface at (x, z).
 * Combines a pillowy meadow dome, NW highland terrace, eastern ridge, SW knoll,
 * pond basin carving, and a gently beveled cliff rim so props sit flush.
 */
export function groundHeightAt(x: number, z: number): number {
  const normR = Math.min(1.06, normalizedIslandRadius(x, z));
  // Gentle pillowy crown with crisp shoulder rolloff near the outer cliff edge
  const dome = (1 - Math.min(1, normR * normR)) * 0.28;
  const rimBevel = normR > 0.84 ? Math.pow((normR - 0.84) / 0.22, 1.6) * 0.085 : 0;

  // NW highland plateau (hosts windmill / shrine / beacon / observatory / volcano / mesas)
  const nwDist2 = (x + 2.05) * (x + 2.05) + (z + 1.58) * (z + 1.58);
  const nwTerrace = Math.max(0, 1 - nwDist2 / 11.5) * 0.26;
  const nwCrest = Math.max(0, 1 - nwDist2 / 4.2) * 0.08;

  // Eastern scenic ridge overlooking the lagoon & meadow
  const eastDist2 = (x - 3.35) * (x - 3.35) + (z + 1.65) * (z + 1.65);
  const eastRidge = Math.max(0, 1 - eastDist2 / 7.5) * 0.14;

  // SW meadow knoll
  const swDist2 = (x + 2.55) * (x + 2.55) + (z - 2.15) * (z - 2.15);
  const swKnoll = Math.max(0, 1 - swDist2 / 7.0) * 0.12;

  // Sculpted pond basin depression so water sits nestled inside its rim
  const pdx = x - POND_CENTER_X;
  const pdz = z - POND_CENTER_Z;
  const pDist = Math.sqrt(pdx * pdx + pdz * pdz);
  const pondDip =
    pDist < POND_RADIUS * 1.28
      ? (1 - THREE.MathUtils.smoothstep(pDist, POND_RADIUS * 0.45, POND_RADIUS * 1.28)) * 0.095
      : 0;

  // Slight stream channel carve toward the SE waterfall notch
  let channelDip = 0;
  if (x > 1.7 && z > 0.9) {
    const dirX = WATERFALL_EDGE_X - POND_CENTER_X;
    const dirZ = WATERFALL_EDGE_Z - POND_CENTER_Z;
    const len2 = dirX * dirX + dirZ * dirZ;
    const proj = THREE.MathUtils.clamp(((x - POND_CENTER_X) * dirX + (z - POND_CENTER_Z) * dirZ) / len2, 0, 1);
    const px = POND_CENTER_X + dirX * proj;
    const pz = POND_CENTER_Z + dirZ * proj;
    const perp = Math.hypot(x - px, z - pz);
    if (proj > 0.18 && perp < 0.48) {
      channelDip = (1 - THREE.MathUtils.smoothstep(perp, 0.08, 0.48)) * 0.055;
    }
  }

  return 0.26 + dome + nwTerrace + nwCrest + eastRidge + swKnoll - rimBevel - pondDip - channelDip;
}

/**
 * Distance from pond center, useful for keeping props clear of water.
 */
export function distanceToPond(x: number, z: number): number {
  const dx = x - POND_CENTER_X;
  const dz = z - POND_CENTER_Z;
  return Math.sqrt(dx * dx + dz * dz);
}

/**
 * Smooth easing curve for layer arrival/exit transitions.
 */
export function easeOutCubic(t: number): number {
  const inv = 1 - THREE.MathUtils.clamp(t, 0, 1);
  return 1 - inv * inv * inv;
}

export function easeOutBack(t: number): number {
  const c1 = 1.35;
  const c3 = c1 + 1;
  const x = THREE.MathUtils.clamp(t, 0, 1) - 1;
  return 1 + c3 * x * x * x + c1 * x * x;
}

/**
 * Merges all static child meshes inside a group by (material, castShadow, receiveShadow)
 * to drastically lower mobile WebGL draw calls while preserving material transitions.
 */
export function mergeGroupByMaterial(
  source: THREE.Group,
  trackGeo: <T extends THREE.BufferGeometry>(g: T) => T,
  overrideShadows?: { castShadow?: boolean; receiveShadow?: boolean },
): THREE.Group {
  source.updateMatrixWorld(true);
  const out = new THREE.Group();
  out.name = source.name;

  interface Bucket {
    material: THREE.Material;
    castShadow: boolean;
    receiveShadow: boolean;
    geos: THREE.BufferGeometry[];
  }

  const buckets = new Map<string, Bucket>();
  const sourceGeosToDispose = new Set<THREE.BufferGeometry>();

  source.traverse((obj) => {
    if (!(obj instanceof THREE.Mesh)) return;
    if (Array.isArray(obj.material)) {
      out.add(obj.clone());
      return;
    }
    // Keep negative-determinant mirrored meshes unmerged so face winding stays intact
    if (obj.matrixWorld.determinant() < 0) {
      const cloned = new THREE.Mesh(obj.geometry, obj.material);
      cloned.applyMatrix4(obj.matrixWorld);
      cloned.castShadow = overrideShadows?.castShadow ?? obj.castShadow;
      cloned.receiveShadow = overrideShadows?.receiveShadow ?? obj.receiveShadow;
      trackGeo(obj.geometry);
      out.add(cloned);
      return;
    }

    const cast = overrideShadows?.castShadow ?? obj.castShadow;
    const receive = overrideShadows?.receiveShadow ?? obj.receiveShadow;
    const mat = obj.material;
    const key = `${mat.uuid}|${cast ? 1 : 0}|${receive ? 1 : 0}`;
    let bucket = buckets.get(key);
    if (!bucket) {
      bucket = { material: mat, castShadow: cast, receiveShadow: receive, geos: [] };
      buckets.set(key, bucket);
    }

    sourceGeosToDispose.add(obj.geometry);
    const baked = obj.geometry.clone();
    baked.applyMatrix4(obj.matrixWorld);
    bucket.geos.push(baked);
  });

  buckets.forEach((bucket) => {
    if (bucket.geos.length === 0) return;
    const merged =
      bucket.geos.length === 1 ? bucket.geos[0] : mergeGeometries(bucket.geos, false);
    if (bucket.geos.length > 1) {
      for (let i = 0; i < bucket.geos.length; i++) {
        bucket.geos[i].dispose();
      }
    }
    if (!merged) return;
    trackGeo(merged);
    const mesh = new THREE.Mesh(merged, bucket.material);
    mesh.castShadow = bucket.castShadow;
    mesh.receiveShadow = bucket.receiveShadow;
    out.add(mesh);
  });

  sourceGeosToDispose.forEach((g) => g.dispose());
  return out;
}
