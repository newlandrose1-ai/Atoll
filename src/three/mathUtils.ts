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

export const ISLAND_RADIUS = 4.15;
export const POND_CENTER_X = 1.35;
export const POND_CENTER_Z = 0.72;
export const POND_RADIUS = 0.96;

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
 * Exact height of the island's top soil surface at (x, z).
 * All trees, rocks, grass, buildings, and actors rest flush on this height.
 */
export function groundHeightAt(x: number, z: number): number {
  const r2 = x * x + z * z;
  const maxR2 = ISLAND_RADIUS * ISLAND_RADIUS;
  const normalized = Math.min(1, r2 / maxR2);
  // Gentle pillowy crown rising toward the northwest hillcrest
  const dome = (1 - normalized) * 0.24;
  const hillBias = Math.max(0, 1 - ((x + 1.4) * (x + 1.4) + (z + 1.2) * (z + 1.2)) / 9.0) * 0.14;
  return 0.24 + dome + hillBias;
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
