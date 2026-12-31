import * as THREE from 'three';
import { Brush, Evaluator, ADDITION, SUBTRACTION } from 'three-bvh-csg';
import { ModelingObject } from '../types/modeling';
import { buildGeometryForObject, calculateObjectMetrics, storeGeometryInCache } from './modelingEngine';

export type SnapTargetType = 'center' | 'vertex' | 'midpoint' | 'grid' | 'axis' | 'coplanar';

export interface SnapTargetInfo {
  type: SnapTargetType;
  position: THREE.Vector3;
  originalPoint: THREE.Vector3;
  offsetDistance: number;
  label: string;
}

export interface SnapSettings {
  enabled: boolean;
  snapToCenter: boolean;
  snapToVertices: boolean;
  snapToMidpoints: boolean;
  snapToGrid: boolean;
  gridStep: number; // in mm: 0.5, 1.0, 2.0, 5.0
  snapToCoplanar: boolean;
  toleranceMm: number; // magnetic attraction radius in mm: default 4.5mm
}

export const DEFAULT_SNAP_SETTINGS: SnapSettings = {
  enabled: true,
  snapToCenter: true,
  snapToVertices: true,
  snapToMidpoints: true,
  snapToGrid: true,
  gridStep: 1.0,
  snapToCoplanar: true,
  toleranceMm: 4.5
};

export interface SelectedFaceInfo {
  meshUuid: string;
  objectId: string;
  objectName: string;
  point: THREE.Vector3; // World point of click
  normal: THREE.Vector3; // World normal vector
  localNormal: THREE.Vector3; // Object local normal
  center: THREE.Vector3; // World center of face
  localCenter: THREE.Vector3; // Object local center
  triangleVertices: [THREE.Vector3, THREE.Vector3, THREE.Vector3]; // World vertices
  faceWidth: number; // Approximate width (mm)
  faceDepth: number; // Approximate depth (mm)
  faceArea: number;
  snapTarget?: SnapTargetInfo | null;
}

export interface SelectedEdgeInfo {
  meshUuid: string;
  objectId: string;
  objectName: string;
  point: THREE.Vector3; // World click point on edge
  v1: THREE.Vector3; // World vertex 1
  v2: THREE.Vector3; // World vertex 2
  midpoint: THREE.Vector3; // World midpoint
  length: number; // Length in mm
  direction: THREE.Vector3; // Normalized direction (v2 - v1)
  faceNormal: THREE.Vector3; // Normal of adjacent face
  snapTarget?: SnapTargetInfo | null;
}

export type ExtrudeTargetType = 'face' | 'edge';
export type ExtrudeOperation = 'join' | 'cut' | 'new_solid';
export type ExtrudeProfileShape = 'face_bounds' | 'circle' | 'rectangle';

export interface ManualExtrudeOptions {
  distance: number; // mm (positive for outward pull, negative for inward cut)
  operation: ExtrudeOperation;
  profileShape: ExtrudeProfileShape;
  insetFactor: number; // 0.1 to 1.0 (scale relative to face bounds)
  customRadius?: number; // for circular extrusion
  customWidth?: number; // for rectangle
  customDepth?: number; // for rectangle
  taperAngle?: number; // Draft angle in degrees (0 to 45)
  snapSettings?: SnapSettings;
}

/**
 * Given a Three.js raycaster intersection with a mesh, extracts clean Face & Edge geometry info in world coordinates.
 * Supports magnetic snapping to Face Center, Vertices, Edge Midpoints, Coordinate Grid, and Orthogonal Axes.
 */
export function extractFaceAndEdgeInfo(
  intersection: THREE.Intersection,
  objectMap: Map<string, ModelingObject>,
  snapSettings: SnapSettings = DEFAULT_SNAP_SETTINGS
): { face: SelectedFaceInfo; edge: SelectedEdgeInfo } | null {
  const mesh = intersection.object as THREE.Mesh;
  if (!mesh || !mesh.geometry) return null;

  const objectId = mesh.name;
  const modObj = objectMap.get(objectId);
  if (!modObj) return null;

  const geometry = mesh.geometry;
  const positionAttr = geometry.getAttribute('position');
  if (!positionAttr) return null;

  const face = intersection.face;
  if (!face) return null;

  // Transform face normal to world space
  mesh.updateMatrixWorld(true);
  const normalMatrix = new THREE.Matrix3().getNormalMatrix(mesh.matrixWorld);
  const worldNormal = face.normal.clone().applyMatrix3(normalMatrix).normalize();

  // Get world positions of triangle vertices
  const a = face.a;
  const b = face.b;
  const c = face.c;

  const vA = new THREE.Vector3().fromBufferAttribute(positionAttr, a).applyMatrix4(mesh.matrixWorld);
  const vB = new THREE.Vector3().fromBufferAttribute(positionAttr, b).applyMatrix4(mesh.matrixWorld);
  const vC = new THREE.Vector3().fromBufferAttribute(positionAttr, c).applyMatrix4(mesh.matrixWorld);

  // Center of the clicked triangle
  const faceCenter = new THREE.Vector3().add(vA).add(vB).add(vC).divideScalar(3);
  const localCenter = new THREE.Vector3().fromBufferAttribute(positionAttr, a)
    .add(new THREE.Vector3().fromBufferAttribute(positionAttr, b))
    .add(new THREE.Vector3().fromBufferAttribute(positionAttr, c))
    .divideScalar(3);

  // Triangle edge lengths
  const lenAB = vA.distanceTo(vB);
  const lenBC = vB.distanceTo(vC);
  const lenCA = vC.distanceTo(vA);

  // Estimate face dimensions based on object dimensions and triangle scale
  let faceWidth = Math.max(lenAB, lenBC, lenCA);
  let faceDepth = Math.min(lenAB, lenBC, lenCA);

  // If the object is a box or primitive with known dimensions, align with face axes
  const absNx = Math.abs(worldNormal.x);
  const absNy = Math.abs(worldNormal.y);
  const absNz = Math.abs(worldNormal.z);

  // Orthogonal normal vector snapping
  let effectiveNormal = worldNormal.clone();
  if (snapSettings.enabled) {
    if (absNx > 0.94) effectiveNormal.set(Math.sign(worldNormal.x), 0, 0);
    else if (absNy > 0.94) effectiveNormal.set(0, Math.sign(worldNormal.y), 0);
    else if (absNz > 0.94) effectiveNormal.set(0, 0, Math.sign(worldNormal.z));
  }

  if (modObj.type === 'box') {
    if (absNz > 0.8) {
      faceWidth = modObj.dimensions.width;
      faceDepth = modObj.dimensions.depth;
    } else if (absNx > 0.8) {
      faceWidth = modObj.dimensions.depth;
      faceDepth = modObj.dimensions.height;
    } else if (absNy > 0.8) {
      faceWidth = modObj.dimensions.width;
      faceDepth = modObj.dimensions.height;
    }
  } else if (modObj.type === 'cylinder') {
    if (absNz > 0.8) {
      const diam = (modObj.dimensions.radius || 10) * 2;
      faceWidth = diam;
      faceDepth = diam;
    } else {
      faceWidth = (modObj.dimensions.radius || 10) * 1.5;
      faceDepth = modObj.dimensions.height;
    }
  }

  faceWidth = Math.max(3, Math.round(faceWidth * 10) / 10);
  faceDepth = Math.max(3, Math.round(faceDepth * 10) / 10);
  const faceArea = faceWidth * faceDepth;

  // Find closest edge of the triangle to intersection.point
  const p = intersection.point;
  const distToAB = distancePointToSegment(p, vA, vB);
  const distToBC = distancePointToSegment(p, vB, vC);
  const distToCA = distancePointToSegment(p, vC, vA);

  let edgeV1 = vA;
  let edgeV2 = vB;
  let edgeLen = lenAB;

  if (distToBC <= distToAB && distToBC <= distToCA) {
    edgeV1 = vB;
    edgeV2 = vC;
    edgeLen = lenBC;
  } else if (distToCA <= distToAB && distToCA <= distToBC) {
    edgeV1 = vC;
    edgeV2 = vA;
    edgeLen = lenCA;
  }

  const edgeMidpoint = new THREE.Vector3().addVectors(edgeV1, edgeV2).multiplyScalar(0.5);
  const edgeDir = new THREE.Vector3().subVectors(edgeV2, edgeV1).normalize();

  // Magnetic Snapping Evaluation for Face Target
  let faceSnapTarget: SnapTargetInfo | null = null;
  if (snapSettings.enabled) {
    const tol = snapSettings.toleranceMm || 4.5;
    const candidates: Array<{
      type: SnapTargetType;
      pos: THREE.Vector3;
      dist: number;
      label: string;
      priority: number;
    }> = [];

    // 1. Center of the face (highest priority for CAD alignment)
    if (snapSettings.snapToCenter) {
      const dCenter = p.distanceTo(faceCenter);
      if (dCenter <= tol * 1.6) {
        candidates.push({
          type: 'center',
          pos: faceCenter.clone(),
          dist: dCenter,
          label: 'Centro da Face',
          priority: 1
        });
      }
    }

    // 2. Vertices of the clicked face
    if (snapSettings.snapToVertices) {
      [vA, vB, vC].forEach((vert, idx) => {
        const d = p.distanceTo(vert);
        if (d <= tol) {
          candidates.push({
            type: 'vertex',
            pos: vert.clone(),
            dist: d,
            label: `Vértice V${idx + 1}`,
            priority: 2
          });
        }
      });
    }

    // 3. Edge Midpoints
    if (snapSettings.snapToMidpoints) {
      const mids = [
        new THREE.Vector3().addVectors(vA, vB).multiplyScalar(0.5),
        new THREE.Vector3().addVectors(vB, vC).multiplyScalar(0.5),
        new THREE.Vector3().addVectors(vC, vA).multiplyScalar(0.5)
      ];
      mids.forEach(mid => {
        const d = p.distanceTo(mid);
        if (d <= tol) {
          candidates.push({
            type: 'midpoint',
            pos: mid,
            dist: d,
            label: 'Ponto Médio da Aresta',
            priority: 3
          });
        }
      });
    }

    // 4. Coordinate Grid Snap (projected onto the face plane)
    if (snapSettings.snapToGrid && snapSettings.gridStep > 0) {
      const step = snapSettings.gridStep;
      const gridPos = new THREE.Vector3(
        Math.round(p.x / step) * step,
        Math.round(p.y / step) * step,
        Math.round(p.z / step) * step
      );
      const plane = new THREE.Plane().setFromNormalAndCoplanarPoint(effectiveNormal, faceCenter);
      const projectedGrid = new THREE.Vector3();
      plane.projectPoint(gridPos, projectedGrid);
      const dGrid = p.distanceTo(projectedGrid);
      if (dGrid <= tol * 0.85) {
        candidates.push({
          type: 'grid',
          pos: projectedGrid,
          dist: dGrid,
          label: `Grade (${step}mm)`,
          priority: 4
        });
      }
    }

    // Sort by priority and distance to select the best magnetic candidate
    if (candidates.length > 0) {
      candidates.sort((c1, c2) => {
        if (Math.abs(c1.dist - c2.dist) > 1.2) {
          return c1.dist - c2.dist;
        }
        return c1.priority - c2.priority;
      });

      const best = candidates[0];
      faceSnapTarget = {
        type: best.type,
        position: best.pos,
        originalPoint: p.clone(),
        offsetDistance: Math.round(best.dist * 10) / 10,
        label: best.label
      };
    }
  }

  // Magnetic Snapping Evaluation for Edge Target
  let edgeSnapTarget: SnapTargetInfo | null = null;
  if (snapSettings.enabled) {
    const tol = snapSettings.toleranceMm || 4.5;
    const dMid = p.distanceTo(edgeMidpoint);
    const dV1 = p.distanceTo(edgeV1);
    const dV2 = p.distanceTo(edgeV2);

    if (dMid <= tol * 1.5) {
      edgeSnapTarget = {
        type: 'midpoint',
        position: edgeMidpoint.clone(),
        originalPoint: p.clone(),
        offsetDistance: Math.round(dMid * 10) / 10,
        label: 'Ponto Central da Aresta'
      };
    } else if (dV1 <= tol) {
      edgeSnapTarget = {
        type: 'vertex',
        position: edgeV1.clone(),
        originalPoint: p.clone(),
        offsetDistance: Math.round(dV1 * 10) / 10,
        label: 'Vértice Inicial da Aresta'
      };
    } else if (dV2 <= tol) {
      edgeSnapTarget = {
        type: 'vertex',
        position: edgeV2.clone(),
        originalPoint: p.clone(),
        offsetDistance: Math.round(dV2 * 10) / 10,
        label: 'Vértice Final da Aresta'
      };
    }
  }

  const faceInfo: SelectedFaceInfo = {
    meshUuid: mesh.uuid,
    objectId: modObj.id,
    objectName: modObj.name,
    point: intersection.point.clone(),
    normal: effectiveNormal,
    localNormal: face.normal.clone(),
    center: faceCenter,
    localCenter: localCenter,
    triangleVertices: [vA, vB, vC],
    faceWidth,
    faceDepth,
    faceArea,
    snapTarget: faceSnapTarget
  };

  const edgeInfo: SelectedEdgeInfo = {
    meshUuid: mesh.uuid,
    objectId: modObj.id,
    objectName: modObj.name,
    point: intersection.point.clone(),
    v1: edgeV1,
    v2: edgeV2,
    midpoint: edgeMidpoint,
    length: Math.round(edgeLen * 10) / 10,
    direction: edgeDir,
    faceNormal: effectiveNormal,
    snapTarget: edgeSnapTarget
  };

  return { face: faceInfo, edge: edgeInfo };
}

/**
 * Snaps a distance value to the nearest increment (step)
 */
export function snapDistance(value: number, step: number = 1.0): number {
  if (!step || step <= 0) return value;
  const snapped = Math.round(value / step) * step;
  return Math.round(snapped * 100) / 100;
}

/**
 * Coplanar alignment reference info
 */
export interface CoplanarReference {
  id: string;
  name: string;
  distance: number;
  label: string;
}

/**
 * Finds coplanar alignment distances from other scene objects or the print bed
 */
export function findCoplanarReferences(
  face: SelectedFaceInfo,
  sceneObjects: ModelingObject[]
): CoplanarReference[] {
  const refs: CoplanarReference[] = [];
  const normal = face.normal.clone().normalize();

  // 1. Reference: Build Bed (Z = 0)
  if (Math.abs(normal.z) > 0.8) {
    const distToBed = -face.center.z * Math.sign(normal.z);
    if (Math.abs(distToBed) > 0.2 && Math.abs(distToBed) <= 80) {
      refs.push({
        id: 'bed-z0',
        name: 'Mesa de Impressão (Z = 0)',
        distance: Math.round(distToBed * 10) / 10,
        label: 'Nivelar com Mesa Z=0'
      });
    }
  }

  // 2. References from other scene objects
  sceneObjects.forEach(obj => {
    if (obj.id === face.objectId || !obj.visible) return;

    if (Math.abs(normal.z) > 0.8) {
      const topZ = obj.position[2] + (obj.dimensions.height / 2);
      const distToTop = (topZ - face.center.z) * Math.sign(normal.z);
      if (Math.abs(distToTop) > 0.2 && Math.abs(distToTop) <= 80) {
        refs.push({
          id: `${obj.id}-top`,
          name: `${obj.name} (Topo)`,
          distance: Math.round(distToTop * 10) / 10,
          label: `Alinhar com Topo de ${obj.name}`
        });
      }

      const bottomZ = obj.position[2] - (obj.dimensions.height / 2);
      const distToBottom = (bottomZ - face.center.z) * Math.sign(normal.z);
      if (Math.abs(distToBottom) > 0.2 && Math.abs(distToBottom) <= 80) {
        refs.push({
          id: `${obj.id}-bottom`,
          name: `${obj.name} (Base)`,
          distance: Math.round(distToBottom * 10) / 10,
          label: `Alinhar com Base de ${obj.name}`
        });
      }
    }
  });

  return refs;
}

/**
 * Helper to compute distance between a 3D point and a line segment
 */
function distancePointToSegment(p: THREE.Vector3, a: THREE.Vector3, b: THREE.Vector3): number {
  const ab = new THREE.Vector3().subVectors(b, a);
  const ap = new THREE.Vector3().subVectors(p, a);
  const abLenSq = ab.lengthSq();
  if (abLenSq === 0) return ap.length();
  const t = Math.max(0, Math.min(1, ap.dot(ab) / abLenSq));
  const projection = new THREE.Vector3().copy(a).addScaledVector(ab, t);
  return p.distanceTo(projection);
}

/**
 * Creates an oriented preview or final mesh of the extruded shape along the face normal.
 */
export function createExtrudedMesh(
  face: SelectedFaceInfo,
  options: ManualExtrudeOptions,
  color: string = '#10B981',
  opacity: number = 0.85
): THREE.Mesh {
  const { distance, profileShape, insetFactor } = options;
  const absDist = Math.max(0.2, Math.abs(distance));
  const w = (options.customWidth || face.faceWidth) * insetFactor;
  const d = (options.customDepth || face.faceDepth) * insetFactor;
  const r = (options.customRadius || Math.min(w, d) / 2) * insetFactor;

  let geom: THREE.BufferGeometry;

  if (profileShape === 'circle') {
    geom = new THREE.CylinderGeometry(r, r, absDist, 32);
    geom.rotateX(Math.PI / 2); // Cylinder along Z
  } else {
    // Box / Rectangle
    geom = new THREE.BoxGeometry(w, d, absDist, 2, 2, 2);
  }

  // Shift geometry so its base sits at Z = 0
  geom.translate(0, 0, absDist / 2);

  const mat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(color),
    roughness: 0.3,
    metalness: 0.2,
    transparent: opacity < 1.0,
    opacity,
    side: THREE.DoubleSide
  });

  const mesh = new THREE.Mesh(geom, mat);

  // Position at snapped target if available, otherwise face center
  const origin = (face.snapTarget && face.snapTarget.position) ? face.snapTarget.position : face.center;
  mesh.position.copy(origin);

  // Orient mesh along normal vector (align canonical +Z with worldNormal)
  const zAxis = new THREE.Vector3(0, 0, 1);
  const normal = face.normal.clone().normalize();

  // If cutting inward, point inward along -normal
  const orientation = distance >= 0 ? normal : normal.clone().negate();
  const quat = new THREE.Quaternion().setFromUnitVectors(zAxis, orientation);
  mesh.quaternion.copy(quat);

  mesh.updateMatrixWorld(true);
  return mesh;
}

/**
 * Creates an oriented preview of an edge extrusion / chamfer along the clicked edge.
 */
export function createEdgeExtrudeMesh(
  edge: SelectedEdgeInfo,
  distance: number,
  width: number,
  color: string = '#38BDF8'
): THREE.Mesh {
  const absDist = Math.max(0.5, Math.abs(distance));
  const len = Math.max(1, edge.length);
  const w = Math.max(1, width);

  // Create a triangular prism or box along the edge
  const shape = new THREE.Shape();
  shape.moveTo(-w / 2, 0);
  shape.lineTo(w / 2, 0);
  shape.lineTo(0, absDist);
  shape.closePath();

  const geom = new THREE.ExtrudeGeometry(shape, {
    depth: len,
    bevelEnabled: false
  });
  geom.center();

  const mat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(color),
    roughness: 0.3,
    metalness: 0.2,
    transparent: true,
    opacity: 0.85,
    side: THREE.DoubleSide
  });

  const mesh = new THREE.Mesh(geom, mat);
  const origin = (edge.snapTarget && edge.snapTarget.position) ? edge.snapTarget.position : edge.midpoint;
  mesh.position.copy(origin);

  // Align extrude depth with edge direction
  const zAxis = new THREE.Vector3(0, 0, 1);
  const quat = new THREE.Quaternion().setFromUnitVectors(zAxis, edge.direction);
  mesh.quaternion.copy(quat);
  mesh.updateMatrixWorld(true);

  return mesh;
}

/**
 * Applies the manual extrusion to the base object:
 * - 'join': CSG union of the extruded prism with the object
 * - 'cut': CSG difference (pocket cut) of the extruded volume into the object
 * - 'new_solid': Creates a new independent ModelingObject
 */
export function applyManualFaceExtrude(
  baseObj: ModelingObject,
  face: SelectedFaceInfo,
  options: ManualExtrudeOptions
): { updatedObject?: ModelingObject; newObject?: ModelingObject; success: boolean; message: string } {
  try {
    const { distance, operation, profileShape, insetFactor } = options;
    const absDist = Math.max(0.5, Math.abs(distance));
    const w = (options.customWidth || face.faceWidth) * insetFactor;
    const d = (options.customDepth || face.faceDepth) * insetFactor;
    const r = (options.customRadius || Math.min(w, d) / 2) * insetFactor;

    // Use snapped position if user aligned magnetically
    const faceOrigin = (face.snapTarget && face.snapTarget.position) ? face.snapTarget.position : face.center;

    if (operation === 'new_solid') {
      // Create independent new ModelingObject
      const normal = face.normal.clone().normalize();
      const pos = faceOrigin.clone().addScaledVector(normal, absDist / 2);

      const newId = `extrude-${Date.now()}`;
      const newObj: ModelingObject = {
        id: newId,
        name: `${baseObj.name}_Extrusão_Face`,
        type: profileShape === 'circle' ? 'cylinder' : 'box',
        color: '#10B981',
        visible: true,
        locked: false,
        position: [
          Math.round(pos.x * 10) / 10,
          Math.round(pos.y * 10) / 10,
          Math.round(pos.z * 10) / 10
        ],
        rotation: [0, 0, 0],
        scale: [1, 1, 1],
        dimensions: {
          width: Math.round(w * 10) / 10,
          depth: Math.round(d * 10) / 10,
          height: Math.round(absDist * 10) / 10,
          radius: Math.round(r * 10) / 10,
          segments: 32
        }
      };

      return {
        newObject: newObj,
        success: true,
        message: `Novo sólido extrudado de ${absDist}mm criado com sucesso na face!`
      };
    }

    // Otherwise, join (Union) or cut (Difference) with base geometry using CSG
    const baseMeshGeometry = buildGeometryForObject(baseObj).clone();
    
    // Prepare base Brush
    const baseBrush = new Brush(baseMeshGeometry);
    baseBrush.position.set(baseObj.position[0], baseObj.position[1], baseObj.position[2]);
    baseBrush.rotation.set(
      (baseObj.rotation[0] * Math.PI) / 180,
      (baseObj.rotation[1] * Math.PI) / 180,
      (baseObj.rotation[2] * Math.PI) / 180
    );
    baseBrush.scale.set(baseObj.scale[0], baseObj.scale[1], baseObj.scale[2]);
    baseBrush.updateMatrixWorld(true);

    // Build tool geometry
    let toolGeom: THREE.BufferGeometry;
    if (profileShape === 'circle') {
      toolGeom = new THREE.CylinderGeometry(r, r, absDist, 32);
      toolGeom.rotateX(Math.PI / 2);
    } else {
      toolGeom = new THREE.BoxGeometry(w, d, absDist, 2, 2, 2);
    }

    // Shift so base is at Z = 0
    toolGeom.translate(0, 0, absDist / 2);

    const normal = face.normal.clone().normalize();
    const zAxis = new THREE.Vector3(0, 0, 1);

    // If cut, extend slightly outside (+0.1mm) to prevent co-planar artifact
    const toolBrush = new Brush(toolGeom);

    if (operation === 'cut') {
      const cutDir = normal.clone().negate();
      const cutPosition = faceOrigin.clone().addScaledVector(normal, 0.1);
      toolBrush.position.copy(cutPosition);
      const quat = new THREE.Quaternion().setFromUnitVectors(zAxis, cutDir);
      toolBrush.quaternion.copy(quat);
    } else {
      // Join (Union)
      toolBrush.position.copy(faceOrigin);
      const quat = new THREE.Quaternion().setFromUnitVectors(zAxis, normal);
      toolBrush.quaternion.copy(quat);
    }

    toolBrush.updateMatrixWorld(true);

    const evaluator = new Evaluator();
    evaluator.useGroups = false;
    evaluator.consolidateMaterials = false;

    const op = operation === 'cut' ? SUBTRACTION : ADDITION;
    const resultBrush = evaluator.evaluate(baseBrush, toolBrush, op);
    const resultGeo = resultBrush.geometry.clone();
    resultGeo.computeVertexNormals();
    resultGeo.computeBoundingBox();

    const resultId = `mod-${Date.now()}`;
    storeGeometryInCache(resultId, resultGeo);

    const metrics = calculateObjectMetrics(resultGeo);

    const updatedObj: ModelingObject = {
      ...baseObj,
      id: resultId,
      name: `${baseObj.name}_${operation === 'cut' ? 'Corte' : 'Extrusão'}_${absDist}mm`,
      position: [0, 0, 0],
      rotation: [0, 0, 0],
      scale: [1, 1, 1],
      dimensions: {
        width: metrics.width,
        depth: metrics.depth,
        height: metrics.height
      },
      isBooleanResult: true,
      customGeometry: resultGeo
    };

    return {
      updatedObject: updatedObj,
      success: true,
      message: `${operation === 'cut' ? 'Corte na face' : 'Extrusão saliente'} de ${absDist}mm aplicada com sucesso!`
    };
  } catch (err) {
    console.error('Manual Face Extrude Error:', err);
    return {
      success: false,
      message: 'Erro ao processar extrusão na face. Tente uma distância diferente.'
    };
  }
}
