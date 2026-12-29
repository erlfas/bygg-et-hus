import * as THREE from 'three';

const ghostMaterialCache = new WeakMap<THREE.Material, THREE.Material>();

export function disposeGhostMaterial(orig: THREE.Material) {
  const cached = ghostMaterialCache.get(orig);
  if (cached) {
    cached.dispose();
    ghostMaterialCache.delete(orig);
  }
}

export function syncGhostClippingPlanes(orig: THREE.Material, planes: THREE.Plane[]) {
  const cached = ghostMaterialCache.get(orig);
  if (cached) {
    const prevCount = cached.clippingPlanes?.length ?? 0;
    cached.clippingPlanes = planes;
    if (prevCount !== planes.length) {
      cached.needsUpdate = true;
    }
  }
}

export function getGhostMaterial(orig: THREE.Material): THREE.Material {
  let cached = ghostMaterialCache.get(orig);
  if (!cached) {
    const clone = orig.clone();
    clone.transparent = true;
    clone.opacity = 0.14;
    clone.depthWrite = false;
    if ('color' in clone && clone.color instanceof THREE.Color) {
      clone.color = clone.color.clone().lerp(new THREE.Color('#94a3b8'), 0.6);
    }
    ghostMaterialCache.set(orig, clone);
    cached = clone;
  }
  const prevCount = cached.clippingPlanes?.length ?? 0;
  const nextPlanes = orig.clippingPlanes ?? [];
  cached.clippingPlanes = nextPlanes;
  if (prevCount !== nextPlanes.length) {
    cached.needsUpdate = true;
  }
  return cached;
}
