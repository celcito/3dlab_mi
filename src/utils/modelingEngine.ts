import * as THREE from 'three';
import { Brush, Evaluator, ADDITION, SUBTRACTION, INTERSECTION } from 'three-bvh-csg';
import { ModelingObject, ModelingPrimitiveType, ExtrudeShapeType, BooleanOp } from '../types/modeling';

// Cache for generated CSG geometries to avoid memory leaks
const geometryCache = new Map<string, THREE.BufferGeometry>();

export function storeGeometryInCache(id: string, geometry: THREE.BufferGeometry) {
  geometryCache.set(id, geometry);
}

export function getGeometryFromCache(id: string): THREE.BufferGeometry | undefined {
  return geometryCache.get(id);
}

// 2D Shape Generators for Extrude
export function create2DShape(type: ExtrudeShapeType, width: number, depth: number): THREE.Shape {
  const shape = new THREE.Shape();
  const w = width / 2;
  const d = depth / 2;

  switch (type) {
    case 'star': {
      const points = 5;
      const rOuter = Math.min(w, d);
      const rInner = rOuter * 0.45;
      const angleStep = Math.PI / points;

      for (let i = 0; i < points * 2; i++) {
        const r = i % 2 === 0 ? rOuter : rInner;
        const angle = i * angleStep - Math.PI / 2;
        const x = r * Math.cos(angle);
        const y = r * Math.sin(angle);
        if (i === 0) shape.moveTo(x, y);
        else shape.lineTo(x, y);
      }
      shape.closePath();
      break;
    }

    case 'heart': {
      const scale = Math.min(width, depth) / 32;
      shape.moveTo(0, 5 * scale);
      shape.bezierCurveTo(0, 10 * scale, -10 * scale, 16 * scale, -16 * scale, 16 * scale);
      shape.bezierCurveTo(-24 * scale, 16 * scale, -24 * scale, 8 * scale, -24 * scale, 8 * scale);
      shape.bezierCurveTo(-24 * scale, -4 * scale, -12 * scale, -14 * scale, 0, -22 * scale);
      shape.bezierCurveTo(12 * scale, -14 * scale, 24 * scale, -4 * scale, 24 * scale, 8 * scale);
      shape.bezierCurveTo(24 * scale, 8 * scale, 24 * scale, 16 * scale, 16 * scale, 16 * scale);
      shape.bezierCurveTo(10 * scale, 16 * scale, 0, 10 * scale, 0, 5 * scale);
      shape.closePath();
      break;
    }

    case 'hexagon': {
      const r = Math.min(w, d);
      for (let i = 0; i < 6; i++) {
        const angle = (i * Math.PI) / 3;
        const x = r * Math.cos(angle);
        const y = r * Math.sin(angle);
        if (i === 0) shape.moveTo(x, y);
        else shape.lineTo(x, y);
      }
      shape.closePath();
      break;
    }

    case 'gear': {
      const teeth = 8;
      const rOuter = Math.min(w, d);
      const rInner = rOuter * 0.8;
      const toothStep = (Math.PI * 2) / teeth;

      for (let i = 0; i < teeth; i++) {
        const baseAngle = i * toothStep;
        const a1 = baseAngle;
        const a2 = baseAngle + toothStep * 0.25;
        const a3 = baseAngle + toothStep * 0.5;
        const a4 = baseAngle + toothStep * 0.75;

        const p1x = rInner * Math.cos(a1);
        const p1y = rInner * Math.sin(a1);
        const p2x = rOuter * Math.cos(a2);
        const p2y = rOuter * Math.sin(a2);
        const p3x = rOuter * Math.cos(a3);
        const p3y = rOuter * Math.sin(a3);
        const p4x = rInner * Math.cos(a4);
        const p4y = rInner * Math.sin(a4);

        if (i === 0) shape.moveTo(p1x, p1y);
        else shape.lineTo(p1x, p1y);
        shape.lineTo(p2x, p2y);
        shape.lineTo(p3x, p3y);
        shape.lineTo(p4x, p4y);
      }
      shape.closePath();
      break;
    }

    case 'oval': {
      shape.ellipse(0, 0, w, d, 0, Math.PI * 2, false, 0);
      break;
    }

    case 'pill': {
      const r = Math.min(w, d * 0.6);
      const halfL = Math.max(0, w - r);
      shape.moveTo(-halfL, -d);
      shape.lineTo(halfL, -d);
      shape.absarc(halfL, 0, d, -Math.PI / 2, Math.PI / 2, false);
      shape.lineTo(-halfL, d);
      shape.absarc(-halfL, 0, d, Math.PI / 2, (3 * Math.PI) / 2, false);
      shape.closePath();
      break;
    }

    case 'keychain_tag':
    default: {
      const r = 4;
      shape.moveTo(-w + r, -d);
      shape.lineTo(w - r, -d);
      shape.quadraticCurveTo(w, -d, w, -d + r);
      shape.lineTo(w, d - r);
      shape.quadraticCurveTo(w, d, w - r, d);
      shape.lineTo(-w + r, d);
      shape.quadraticCurveTo(-w, d, -w, d - r);
      shape.lineTo(-w, -d + r);
      shape.quadraticCurveTo(-w, -d, -w + r, -d);
      shape.closePath();
      break;
    }
  }

  return shape;
}

// Wedge (Triangular Prism) builder
export function createWedgeGeometry(width: number, depth: number, height: number): THREE.BufferGeometry {
  const shape = new THREE.Shape();
  // Triangle along X-Z plane
  shape.moveTo(-width / 2, -height / 2);
  shape.lineTo(width / 2, -height / 2);
  shape.lineTo(-width / 2, height / 2);
  shape.closePath();

  const geom = new THREE.ExtrudeGeometry(shape, {
    depth: depth,
    bevelEnabled: false
  });
  // Center along Y (depth)
  geom.center();
  return geom;
}

// Can slot (16x23x4 mm) mechanical cutter block
export function createCanSlotCutterGeometry(width: number = 16, depth: number = 23, height: number = 4): THREE.BufferGeometry {
  // Mechanical slot box with beveled tip for latch engagement
  const shape = new THREE.Shape();
  const halfW = width / 2;
  const d = depth;

  shape.moveTo(-halfW, 0);
  shape.lineTo(halfW, 0);
  shape.lineTo(halfW, d - 2);
  shape.lineTo(halfW - 2, d);
  shape.lineTo(-halfW + 2, d);
  shape.lineTo(-halfW, d - 2);
  shape.closePath();

  const geom = new THREE.ExtrudeGeometry(shape, {
    depth: height,
    bevelEnabled: true,
    bevelThickness: 0.8,
    bevelSize: 0.8,
    bevelSegments: 2
  });
  geom.center();
  return geom;
}

// Build primary geometry for a given object
export function buildGeometryForObject(obj: ModelingObject): THREE.BufferGeometry {
  if (obj.customGeometry) {
    return obj.customGeometry;
  }
  const cached = getGeometryFromCache(obj.id);
  if (cached) {
    return cached;
  }

  const { dimensions, extrudeParams } = obj;
  let geom: THREE.BufferGeometry;

  switch (obj.type) {
    case 'box': {
      geom = new THREE.BoxGeometry(
        dimensions.width || 30,
        dimensions.depth || 30,
        dimensions.height || 10,
        2, 2, 2
      );
      break;
    }

    case 'cylinder': {
      geom = new THREE.CylinderGeometry(
        dimensions.radiusTop ?? (dimensions.radius || 10),
        dimensions.radiusBottom ?? (dimensions.radius || 10),
        dimensions.height || 20,
        dimensions.segments || 32
      );
      // Align cylinder upright (along Z axis) for 3D printing convention
      geom.rotateX(Math.PI / 2);
      break;
    }

    case 'sphere': {
      geom = new THREE.SphereGeometry(
        dimensions.radius || 12,
        dimensions.segments || 32,
        dimensions.segments || 24
      );
      break;
    }

    case 'torus': {
      geom = new THREE.TorusGeometry(
        dimensions.radius || 12,
        dimensions.tubeRadius || 3.5,
        16,
        dimensions.segments || 32
      );
      break;
    }

    case 'cone': {
      geom = new THREE.ConeGeometry(
        dimensions.radius || 12,
        dimensions.height || 20,
        dimensions.segments || 32
      );
      geom.rotateX(Math.PI / 2);
      break;
    }

    case 'wedge': {
      geom = createWedgeGeometry(
        dimensions.width || 25,
        dimensions.depth || 20,
        dimensions.height || 15
      );
      break;
    }

    case 'can_slot': {
      geom = createCanSlotCutterGeometry(
        dimensions.width || 16,
        dimensions.depth || 23,
        dimensions.height || 4
      );
      break;
    }

    case 'extrude_shape': {
      const shapeType = extrudeParams?.shapeType || 'star';
      const shape = create2DShape(shapeType, dimensions.width || 30, dimensions.depth || 30);
      const extrudeDepth = extrudeParams?.depth || 6;
      const bevel = extrudeParams?.bevel ?? true;
      const bevelThickness = extrudeParams?.bevelThickness ?? 0.6;

      geom = new THREE.ExtrudeGeometry(shape, {
        depth: extrudeDepth,
        bevelEnabled: bevel,
        bevelThickness: bevelThickness,
        bevelSize: bevelThickness,
        bevelSegments: 2,
        steps: 1
      });
      geom.center();
      break;
    }

    default: {
      geom = new THREE.BoxGeometry(20, 20, 10);
    }
  }

  geom.computeVertexNormals();
  return geom;
}

// Create Three.js Mesh ready for display or CSG
export function createMeshFromObject(obj: ModelingObject): THREE.Mesh {
  const geometry = buildGeometryForObject(obj).clone();

  const material = new THREE.MeshStandardMaterial({
    color: new THREE.Color(obj.color),
    roughness: 0.35,
    metalness: 0.1,
    side: THREE.DoubleSide
  });

  const mesh = new THREE.Mesh(geometry, material);
  mesh.position.set(obj.position[0], obj.position[1], obj.position[2]);
  mesh.rotation.set(
    (obj.rotation[0] * Math.PI) / 180,
    (obj.rotation[1] * Math.PI) / 180,
    (obj.rotation[2] * Math.PI) / 180
  );
  mesh.scale.set(obj.scale[0], obj.scale[1], obj.scale[2]);
  mesh.updateMatrixWorld(true);
  return mesh;
}

// Execute Boolean CSG (Union, Difference, Intersection) like Blender
export function executeBooleanCSG(
  objA: ModelingObject,
  objB: ModelingObject,
  operation: BooleanOp
): THREE.BufferGeometry {
  const meshA = createMeshFromObject(objA);
  const meshB = createMeshFromObject(objB);

  // Convert to three-bvh-csg Brush
  const brushA = new Brush(meshA.geometry.clone());
  brushA.position.copy(meshA.position);
  brushA.rotation.copy(meshA.rotation);
  brushA.scale.copy(meshA.scale);
  brushA.updateMatrixWorld(true);

  const brushB = new Brush(meshB.geometry.clone());
  brushB.position.copy(meshB.position);
  brushB.rotation.copy(meshB.rotation);
  brushB.scale.copy(meshB.scale);
  brushB.updateMatrixWorld(true);

  let op = SUBTRACTION;
  if (operation === 'union') op = ADDITION;
  else if (operation === 'intersection') op = INTERSECTION;

  const evaluator = new Evaluator();
  evaluator.useGroups = false;
  evaluator.consolidateMaterials = false;

  const resultBrush = evaluator.evaluate(brushA, brushB, op);
  const resultGeo = resultBrush.geometry.clone();
  resultGeo.computeVertexNormals();
  resultGeo.computeBoundingBox();

  return resultGeo;
}

// Calculate bounding box and volume in mm³ / cm³
export function calculateObjectMetrics(geometry: THREE.BufferGeometry, scale: [number, number, number] = [1, 1, 1]): {
  width: number;
  depth: number;
  height: number;
  volumeCm3: number;
  estimatedWeightGrams: number;
  triangleCount: number;
} {
  geometry.computeBoundingBox();
  const box = geometry.boundingBox || new THREE.Box3();
  const size = new THREE.Vector3();
  box.getSize(size);

  const width = Math.round(size.x * scale[0] * 10) / 10;
  const depth = Math.round(size.y * scale[1] * 10) / 10;
  const height = Math.round(size.z * scale[2] * 10) / 10;

  // Approximate volume using bounding box fill factor (~65% for typical shapes)
  const approxVolMm3 = width * depth * height * 0.65;
  const volumeCm3 = Math.round((approxVolMm3 / 1000) * 10) / 10;
  // PLA density ~ 1.24 g/cm3 with 25% infill
  const estimatedWeightGrams = Math.max(1, Math.round(volumeCm3 * 1.24 * 0.45 * 10) / 10);

  const posAttr = geometry.getAttribute('position');
  const triangleCount = geometry.index ? geometry.index.count / 3 : (posAttr ? posAttr.count / 3 : 0);

  return {
    width,
    depth,
    height,
    volumeCm3,
    estimatedWeightGrams,
    triangleCount: Math.round(triangleCount)
  };
}
