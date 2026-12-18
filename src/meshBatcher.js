import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

/**
 * Merges static child meshes inside a group by (material, attribute signature, castShadow)
 * to collapse hundreds of static draw calls into a small handful without altering visuals.
 * Skips InstancedMeshes, Lights, Sprites, and any subtree marked `userData.noBatch = true`.
 */
export function batchGroupMeshes(rootGroup, { forceNoCastShadow = false } = {}) {
  rootGroup.updateMatrixWorld(true);
  const invRoot = new THREE.Matrix4().copy(rootGroup.matrixWorld).invert();
  const buckets = new Map();
  const toRemove = [];

  function walk(node, skipSubtree) {
    const noBatch = skipSubtree || Boolean(node.userData?.noBatch);
    if (noBatch) return;

    if (
      node !== rootGroup &&
      node.isMesh &&
      !node.isInstancedMesh &&
      !Array.isArray(node.material) &&
      node.geometry &&
      node.material
    ) {
      const castShadow = forceNoCastShadow ? false : Boolean(node.castShadow);
      const receiveShadow = Boolean(node.receiveShadow);
      const srcGeo = node.geometry.index ? node.geometry.toNonIndexed() : node.geometry.clone();

      // Normalize attributes to (position, normal, uv) so all geometries in a material bucket match
      const posAttr = srcGeo.getAttribute('position');
      if (!posAttr) return;

      if (!srcGeo.getAttribute('normal')) {
        srcGeo.computeVertexNormals();
      }
      if (!srcGeo.getAttribute('uv')) {
        srcGeo.setAttribute(
          'uv',
          new THREE.BufferAttribute(new Float32Array(posAttr.count * 2), 2)
        );
      }
      for (const attrName of Object.keys(srcGeo.attributes)) {
        if (attrName !== 'position' && attrName !== 'normal' && attrName !== 'uv') {
          srcGeo.deleteAttribute(attrName);
        }
      }

      const relMatrix = new THREE.Matrix4().multiplyMatrices(invRoot, node.matrixWorld);
      srcGeo.applyMatrix4(relMatrix);

      const key = `${node.material.uuid}|${castShadow ? 1 : 0}|${receiveShadow ? 1 : 0}`;
      let bucket = buckets.get(key);
      if (!bucket) {
        bucket = {
          material: node.material,
          castShadow,
          receiveShadow,
          geometries: [],
        };
        buckets.set(key, bucket);
      }
      bucket.geometries.push(srcGeo);
      toRemove.push(node);
      return;
    }

    // Iterate over a shallow copy since we may mutate children later
    const children = [...node.children];
    for (const child of children) {
      walk(child, noBatch);
    }
  }

  walk(rootGroup, false);

  for (const mesh of toRemove) {
    mesh.parent?.remove(mesh);
  }

  for (const bucket of buckets.values()) {
    if (bucket.geometries.length === 0) continue;
    const merged =
      bucket.geometries.length === 1
        ? bucket.geometries[0]
        : mergeGeometries(bucket.geometries, false);
    if (!merged) continue;
    const batchMesh = new THREE.Mesh(merged, bucket.material);
    batchMesh.castShadow = bucket.castShadow;
    batchMesh.receiveShadow = bucket.receiveShadow;
    rootGroup.add(batchMesh);
  }

  return rootGroup;
}
