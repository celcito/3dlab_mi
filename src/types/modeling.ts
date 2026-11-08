import * as THREE from 'three';

export type ModelingPrimitiveType =
  | 'box'
  | 'cylinder'
  | 'sphere'
  | 'torus'
  | 'cone'
  | 'wedge'
  | 'can_slot'
  | 'extrude_shape';

export type ExtrudeShapeType =
  | 'star'
  | 'heart'
  | 'hexagon'
  | 'gear'
  | 'keychain_tag'
  | 'oval'
  | 'pill'
  | 'custom_polygon';

export type BooleanOp = 'union' | 'difference' | 'intersection';

export interface ModelingObject {
  id: string;
  name: string;
  type: ModelingPrimitiveType;
  color: string;
  visible: boolean;
  locked: boolean;
  wireframe?: boolean;
  position: [number, number, number]; // mm [x, y, z]
  rotation: [number, number, number]; // degrees [rx, ry, rz]
  scale: [number, number, number]; // [sx, sy, sz]
  dimensions: {
    width: number;
    depth: number;
    height: number;
    radius?: number;
    radiusTop?: number;
    radiusBottom?: number;
    tubeRadius?: number;
    segments?: number;
  };
  extrudeParams?: {
    shapeType: ExtrudeShapeType;
    depth: number;
    bevel: boolean;
    bevelThickness: number;
    customPoints?: [number, number][];
  };
  // Boolean lineage / custom mesh storage
  isBooleanResult?: boolean;
  booleanMetadata?: {
    op: BooleanOp;
    sourceA: string;
    sourceB: string;
    timestamp: number;
  };
  customGeometry?: THREE.BufferGeometry;
}

export type TransformMode = 'translate' | 'rotate' | 'scale';
export type ViewportShadingMode = 'solid' | 'wireframe' | 'xray' | 'flat';
export type OrthoCameraView = 'perspective' | 'top' | 'front' | 'right' | 'isometric';
