import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

import {
  distanceToPond,
  groundHeightAt,
  ISLAND_RADIUS,
  islandRadiusAt,
  normalizedIslandRadius,
  POND_CENTER_X,
  POND_CENTER_Z,
  POND_RADIUS,
  WATERFALL_CLIFF_ANGLE,
  WATERFALL_EDGE_RADIUS,
  WATERFALL_EDGE_X,
  WATERFALL_EDGE_Z,
} from '../game/relicPlacement';

export {
  distanceToPond,
  groundHeightAt,
  ISLAND_RADIUS,
  islandRadiusAt,
  normalizedIslandRadius,
  POND_CENTER_X,
  POND_CENTER_Z,
  POND_RADIUS,
  WATERFALL_CLIFF_ANGLE,
  WATERFALL_EDGE_RADIUS,
  WATERFALL_EDGE_X,
  WATERFALL_EDGE_Z,
};

// Pre-allocated scratch helpers (zero GC inside animation loop)
export const _vec3A = new THREE.Vector3();
export const _vec3B = new THREE.Vector3();
export const _vec3C = new THREE.Vector3();
export const _colorA = new THREE.Color();
export const _colorB = new THREE.Color();
export const _colorC = new THREE.Color();
export const _quatA = new THREE.Quaternion();
export const _mat4A = new THREE.Matrix4();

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
 * Samples center, 4 corners, and 4 edge midpoints of a rotated rectangular footprint
 * so structures embed deeply below minY (no floating downhill corner) while keeping
 * upper floors/decks clear of maxY (no soil clipping through floors).
 */
export function getFootprintGroundBounds(
  x: number,
  z: number,
  halfW: number,
  halfD: number,
  rotY = 0,
): { minY: number; maxY: number; centerY: number } {
  const cos = Math.cos(rotY);
  const sin = Math.sin(rotY);
  const centerY = groundHeightAt(x, z);
  let minY = centerY;
  let maxY = centerY;

  const sampleOffsets: ReadonlyArray<readonly [number, number]> = [
    [-halfW, -halfD],
    [halfW, -halfD],
    [halfW, halfD],
    [-halfW, halfD],
    [0, -halfD],
    [0, halfD],
    [-halfW, 0],
    [halfW, 0],
  ];

  for (let i = 0; i < sampleOffsets.length; i++) {
    const lx = sampleOffsets[i][0];
    const lz = sampleOffsets[i][1];
    const wx = x + lx * cos + lz * sin;
    const wz = z - lx * sin + lz * cos;
    const y = groundHeightAt(wx, wz);
    if (y < minY) minY = y;
    if (y > maxY) maxY = y;
  }

  return { minY, maxY, centerY };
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
    if (bucket.geos.length > 1) {
      let hasIndexed = false;
      let hasNonIndexed = false;
      for (let i = 0; i < bucket.geos.length; i++) {
        if (bucket.geos[i].index !== null) hasIndexed = true;
        else hasNonIndexed = true;
      }
      if (hasIndexed && hasNonIndexed) {
        for (let i = 0; i < bucket.geos.length; i++) {
          const g = bucket.geos[i];
          if (g.index !== null) {
            bucket.geos[i] = g.toNonIndexed();
            g.dispose();
          }
        }
      }
    }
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
