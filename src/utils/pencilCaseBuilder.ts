import * as THREE from 'three';
import { PencilCaseProject } from '../types/pencilCase';
import { PENCIL_CASE_SVG_PRESETS, evenDividerPositions } from '../data/pencilCasePresets';
import {
  buildCaseContours,
  buildSvgIconShapes,
  buildTextShapes,
} from './contourBuilder';

export interface PencilCaseBuildResult {
  group: THREE.Group;
  baseGroup: THREE.Group;
  lidGroup: THREE.Group;
  lidPivotGroup: THREE.Group; // Rotates around true hinge axis when lidType === 'hinge'
  baseMeshes: THREE.Mesh[];
  lidMeshes: THREE.Mesh[];
  dividerMeshes: THREE.Mesh[];
  nameMeshes: THREE.Mesh[];
  iconMeshes: THREE.Mesh[];
  lidTopLocalZ: number;
  actualLength: number;
  actualWidth: number;
  innerMinX: number;
  innerMaxX: number;
  baseHeight: number;
  lidHeight: number;
  lidClosedZ: number;
  lidExplodedZ: number;
  hingeAxisY: number;
  hingeAxisZ: number;
  hasLid: boolean;
  lidType: PencilCaseProject['lidType'];
  bounds: { minX: number; maxX: number; minY: number; maxY: number };
}

function makeStandardMaterial(
  color: string,
  roughness = 0.42,
  metalness = 0.04
): THREE.MeshStandardMaterial {
  return new THREE.MeshStandardMaterial({
    color: new THREE.Color(color),
    roughness,
    metalness,
    envMapIntensity: 0.65,
  });
}

function extractShapeHolePath(innerShape: THREE.Shape): THREE.Path {
  const pts = innerShape.getPoints(96);
  const path = new THREE.Path();
  if (pts.length < 3) return path;
  const area = THREE.ShapeUtils.area(pts);
  const ordered = area > 0 ? [...pts].reverse() : pts;
  path.moveTo(ordered[0].x, ordered[0].y);
  for (let i = 1; i < ordered.length; i++) {
    path.lineTo(ordered[i].x, ordered[i].y);
  }
  path.closePath();
  return path;
}

function makeHollowShape(outer: THREE.Shape, inner: THREE.Shape | null): THREE.Shape {
  const s = outer.clone();
  s.holes = [];
  if (inner) {
    s.holes.push(extractShapeHolePath(inner));
  }
  return s;
}

function computeInnerChordY(innerPoints: THREE.Vector2[], xTarget: number): [number, number] | null {
  const ys: number[] = [];
  const n = innerPoints.length;
  for (let i = 0; i < n; i++) {
    const a = innerPoints[i];
    const b = innerPoints[(i + 1) % n];
    if ((a.x <= xTarget && b.x > xTarget) || (b.x <= xTarget && a.x > xTarget)) {
      const t = (xTarget - a.x) / (b.x - a.x);
      ys.push(a.y + t * (b.y - a.y));
    }
  }
  if (ys.length < 2) return null;
  ys.sort((a, b) => a - b);
  return [ys[0], ys[ys.length - 1]];
}

function tagTreeDragKind(obj: THREE.Object3D, dragKind: string, dividerIndex?: number) {
  obj.traverse((child) => {
    child.userData = {
      ...child.userData,
      dragKind,
      ...(dividerIndex !== undefined ? { dividerIndex } : {}),
    };
  });
}

function createHollowBarrelGeo(
  outerR: number,
  innerR: number,
  lengthX: number
): THREE.BufferGeometry {
  const shape = new THREE.Shape();
  shape.absarc(0, 0, outerR, 0, Math.PI * 2, false);
  const hole = new THREE.Path();
  hole.absarc(0, 0, innerR, 0, Math.PI * 2, true);
  shape.holes.push(hole);
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: lengthX,
    bevelEnabled: true,
    bevelThickness: 0.2,
    bevelSize: 0.12,
    bevelSegments: 2,
    curveSegments: 20,
  });
  // Extrude is along +Z; rotate so cylinder axis is along X and centered
  geo.translate(0, 0, -lengthX * 0.5);
  geo.rotateY(Math.PI * 0.5);
  return geo;
}

/**
 * Extrude a 2D profile in (Y, Z) coordinates straight along the X axis from xStart to xEnd.
 * Basis determinant is +1 (proper rotation, outward normals preserved).
 */
function extrudeYZAlongX(
  pointsYZ: [number, number][],
  xStart: number,
  xEnd: number
): THREE.BufferGeometry {
  const shape = new THREE.Shape();
  shape.moveTo(pointsYZ[0][0], pointsYZ[0][1]);
  for (let i = 1; i < pointsYZ.length; i++) {
    shape.lineTo(pointsYZ[i][0], pointsYZ[i][1]);
  }
  shape.closePath();
  const len = Math.max(0.5, xEnd - xStart);
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: len,
    bevelEnabled: false,
    curveSegments: 1,
  });
  const m = new THREE.Matrix4().makeBasis(
    new THREE.Vector3(0, 1, 0), // shape X -> world Y
    new THREE.Vector3(0, 0, 1), // shape Y -> world Z
    new THREE.Vector3(1, 0, 0)  // extrude depth -> world X
  );
  geo.applyMatrix4(m);
  geo.translate(xStart, 0, 0);
  return geo;
}

function buildSlideRoundedRectShape(
  hw: number,
  hh: number,
  radius: number,
  isChamfer: boolean
): THREE.Shape {
  const r = Math.max(0, Math.min(radius, hw - 0.5, hh - 0.5));
  const shape = new THREE.Shape();
  if (r <= 0.1) {
    shape.moveTo(-hw, -hh);
    shape.lineTo(hw, -hh);
    shape.lineTo(hw, hh);
    shape.lineTo(-hw, hh);
    shape.closePath();
    return shape;
  }
  shape.moveTo(-hw + r, -hh);
  shape.lineTo(hw - r, -hh);
  if (isChamfer) {
    shape.lineTo(hw, -hh + r);
  } else {
    shape.absarc(hw - r, -hh + r, r, -Math.PI * 0.5, 0, false);
  }
  shape.lineTo(hw, hh - r);
  if (isChamfer) {
    shape.lineTo(hw - r, hh);
  } else {
    shape.absarc(hw - r, hh - r, r, 0, Math.PI * 0.5, false);
  }
  shape.lineTo(-hw + r, hh);
  if (isChamfer) {
    shape.lineTo(-hw, hh - r);
  } else {
    shape.absarc(-hw + r, hh - r, r, Math.PI * 0.5, Math.PI, false);
  }
  shape.lineTo(-hw, -hh + r);
  if (isChamfer) {
    shape.lineTo(-hw + r, -hh);
  } else {
    shape.absarc(-hw + r, -hh + r, r, Math.PI, Math.PI * 1.5, false);
  }
  shape.closePath();
  return shape;
}

function buildSlideRoundedRectHole(
  ihw: number,
  ihh: number,
  radius: number,
  isChamfer: boolean
): THREE.Path {
  const r = Math.max(0, Math.min(radius, ihw - 0.5, ihh - 0.5));
  const hole = new THREE.Path();
  if (r <= 0.1) {
    hole.moveTo(-ihw, -ihh);
    hole.lineTo(-ihw, ihh);
    hole.lineTo(ihw, ihh);
    hole.lineTo(ihw, -ihh);
    hole.closePath();
    return hole;
  }
  // CW winding for ExtrudeGeometry holes
  hole.moveTo(-ihw + r, -ihh);
  if (isChamfer) {
    hole.lineTo(-ihw, -ihh + r);
  } else {
    hole.absarc(-ihw + r, -ihh + r, r, -Math.PI * 0.5, -Math.PI, true);
  }
  hole.lineTo(-ihw, ihh - r);
  if (isChamfer) {
    hole.lineTo(-ihw + r, ihh);
  } else {
    hole.absarc(-ihw + r, ihh - r, r, Math.PI, Math.PI * 0.5, true);
  }
  hole.lineTo(ihw - r, ihh);
  if (isChamfer) {
    hole.lineTo(ihw, ihh - r);
  } else {
    hole.absarc(ihw - r, ihh - r, r, Math.PI * 0.5, 0, true);
  }
  hole.lineTo(ihw, -ihh + r);
  if (isChamfer) {
    hole.lineTo(ihw - r, -ihh);
  } else {
    hole.absarc(ihw - r, -ihh + r, r, 0, -Math.PI * 0.5, true);
  }
  hole.closePath();
  return hole;
}

function buildSlideLeftCapShape(
  hw: number,
  hh: number,
  radius: number,
  isChamfer: boolean,
  maxX: number
): THREE.Shape {
  const r = Math.max(0, Math.min(radius, hw - 0.5, hh - 0.5));
  const shape = new THREE.Shape();
  shape.moveTo(-hw + r, -hh);
  shape.lineTo(maxX, -hh);
  shape.lineTo(maxX, hh);
  shape.lineTo(-hw + r, hh);
  if (r > 0.1) {
    if (isChamfer) {
      shape.lineTo(-hw, hh - r);
    } else {
      shape.absarc(-hw + r, hh - r, r, Math.PI * 0.5, Math.PI, false);
    }
  }
  shape.lineTo(-hw, -hh + r);
  if (r > 0.1) {
    if (isChamfer) {
      shape.lineTo(-hw + r, -hh);
    } else {
      shape.absarc(-hw + r, -hh + r, r, Math.PI, Math.PI * 1.5, false);
    }
  }
  shape.closePath();
  return shape;
}

function buildSlideRightCapShape(
  hw: number,
  hh: number,
  radius: number,
  isChamfer: boolean,
  minX: number
): THREE.Shape {
  const r = Math.max(0, Math.min(radius, hw - minX, hh - 0.5));
  const shape = new THREE.Shape();
  shape.moveTo(minX, -hh);
  shape.lineTo(hw - r, -hh);
  if (r > 0.1) {
    if (isChamfer) {
      shape.lineTo(hw, -hh + r);
    } else {
      shape.absarc(hw - r, -hh + r, r, -Math.PI * 0.5, 0, false);
    }
  }
  shape.lineTo(hw, hh - r);
  if (r > 0.1) {
    if (isChamfer) {
      shape.lineTo(hw - r, hh);
    } else {
      shape.absarc(hw - r, hh - r, r, 0, Math.PI * 0.5, false);
    }
  }
  shape.lineTo(minX, hh);
  shape.closePath();
  return shape;
}

function scallopWave(t: number, lobes: number, amp: number): number {
  if (amp <= 0 || t <= 0 || t >= 1) return 0;
  return amp * Math.abs(Math.sin(t * Math.PI * lobes));
}

function buildSlideScallopedOuterShape(
  hw: number,
  hh: number,
  radius: number,
  sideLobes: number,
  sideAmp: number,
  endLobes: number,
  endAmp: number
): THREE.Shape {
  const r = Math.max(0, Math.min(radius, hw - 2, hh - 2));
  const xMin = -hw + r;
  const xMax = hw - r;
  const yMin = -hh + r;
  const yMax = hh - r;
  const sideSteps = Math.max(24, sideLobes * 16);
  const endSteps = Math.max(16, endLobes * 12);

  const shape = new THREE.Shape();
  shape.moveTo(xMin, -hh);

  // Bottom (-Y) outward scalloped edge
  for (let i = 1; i <= sideSteps; i++) {
    const t = i / sideSteps;
    const x = xMin + (xMax - xMin) * t;
    shape.lineTo(x, -hh - scallopWave(t, sideLobes, sideAmp));
  }
  if (r > 0.1) shape.absarc(xMax, yMin, r, -Math.PI * 0.5, 0, false);

  // Right (+X) outward scalloped edge
  for (let i = 1; i <= endSteps; i++) {
    const t = i / endSteps;
    const y = yMin + (yMax - yMin) * t;
    shape.lineTo(hw + scallopWave(t, endLobes, endAmp), y);
  }
  if (r > 0.1) shape.absarc(xMax, yMax, r, 0, Math.PI * 0.5, false);

  // Top (+Y) outward scalloped edge
  for (let i = 1; i <= sideSteps; i++) {
    const t = i / sideSteps;
    const x = xMax - (xMax - xMin) * t;
    shape.lineTo(x, hh + scallopWave(t, sideLobes, sideAmp));
  }
  if (r > 0.1) shape.absarc(xMin, yMax, r, Math.PI * 0.5, Math.PI, false);

  // Left (-X) outward scalloped edge
  for (let i = 1; i <= endSteps; i++) {
    const t = i / endSteps;
    const y = yMax - (yMax - yMin) * t;
    shape.lineTo(-hw - scallopWave(t, endLobes, endAmp), y);
  }
  if (r > 0.1) shape.absarc(xMin, yMin, r, Math.PI, Math.PI * 1.5, false);

  shape.closePath();
  return shape;
}

function buildSlideScallopedLeftCapShape(
  hw: number,
  hh: number,
  radius: number,
  endLobes: number,
  endAmp: number,
  maxX: number
): THREE.Shape {
  const r = Math.max(0, Math.min(radius, hw - 2, hh - 2));
  const xMin = -hw + r;
  const yMin = -hh + r;
  const yMax = hh - r;
  const endSteps = Math.max(16, endLobes * 12);

  const shape = new THREE.Shape();
  shape.moveTo(xMin, -hh);
  shape.lineTo(maxX, -hh);
  shape.lineTo(maxX, hh);
  shape.lineTo(xMin, hh);
  if (r > 0.1) shape.absarc(xMin, yMax, r, Math.PI * 0.5, Math.PI, false);
  for (let i = 1; i <= endSteps; i++) {
    const t = i / endSteps;
    const y = yMax - (yMax - yMin) * t;
    shape.lineTo(-hw - scallopWave(t, endLobes, endAmp), y);
  }
  if (r > 0.1) shape.absarc(xMin, yMin, r, Math.PI, Math.PI * 1.5, false);
  shape.closePath();
  return shape;
}

function buildSlideScallopedRightCapShape(
  hw: number,
  hh: number,
  radius: number,
  endLobes: number,
  endAmp: number,
  minX: number
): THREE.Shape {
  const r = Math.max(0, Math.min(radius, hw - minX, hh - 2));
  const xMax = hw - r;
  const yMin = -hh + r;
  const yMax = hh - r;
  const endSteps = Math.max(16, endLobes * 12);

  const shape = new THREE.Shape();
  shape.moveTo(minX, -hh);
  shape.lineTo(xMax, -hh);
  if (r > 0.1) shape.absarc(xMax, yMin, r, -Math.PI * 0.5, 0, false);
  for (let i = 1; i <= endSteps; i++) {
    const t = i / endSteps;
    const y = yMin + (yMax - yMin) * t;
    shape.lineTo(hw + scallopWave(t, endLobes, endAmp), y);
  }
  if (r > 0.1) shape.absarc(xMax, yMax, r, 0, Math.PI * 0.5, false);
  shape.lineTo(minX, hh);
  shape.closePath();
  return shape;
}

/**
 * Decorative outward-only scalloped cheek attached to the flat outer face (|y| = hh) of the straight slide rail.
 * Never enters the inner dovetail bevel groove.
 */
function buildSlideScallopedSideSkirtShape(
  hw: number,
  radius: number,
  hh: number,
  sideSign: -1 | 1,
  xStart: number,
  xEnd: number,
  sideLobes: number,
  sideAmp: number
): THREE.Shape {
  const spanMin = -hw + radius;
  const spanLen = Math.max(1, (hw - radius) - spanMin);
  const steps = Math.max(24, sideLobes * 16);
  const innerOverlapY = sideSign * (hh - 0.15);

  const shape = new THREE.Shape();
  if (sideSign < 0) {
    // Bottom (-Y) strip, CCW: wave left-to-right, flat inner right-to-left
    shape.moveTo(xStart, innerOverlapY);
    for (let i = 0; i <= steps; i++) {
      const x = xStart + (xEnd - xStart) * (i / steps);
      const t = Math.max(0, Math.min(1, (x - spanMin) / spanLen));
      shape.lineTo(x, -hh - scallopWave(t, sideLobes, sideAmp));
    }
    shape.lineTo(xEnd, innerOverlapY);
  } else {
    // Top (+Y) strip, CCW: flat inner left-to-right, wave right-to-left
    shape.moveTo(xStart, innerOverlapY);
    shape.lineTo(xEnd, innerOverlapY);
    for (let i = steps; i >= 0; i--) {
      const x = xStart + (xEnd - xStart) * (i / steps);
      const t = Math.max(0, Math.min(1, (x - spanMin) / spanLen));
      shape.lineTo(x, hh + scallopWave(t, sideLobes, sideAmp));
    }
  }
  shape.closePath();
  return shape;
}

export function buildPencilCase3DModel(project: PencilCaseProject): PencilCaseBuildResult {
  const group = new THREE.Group();
  group.name = 'PencilCaseRoot';

  const baseGroup = new THREE.Group();
  baseGroup.name = 'PencilCaseBase';

  const lidPivotGroup = new THREE.Group();
  lidPivotGroup.name = 'PencilCaseLidPivot';

  const lidGroup = new THREE.Group();
  lidGroup.name = 'PencilCaseLid';

  const baseMeshes: THREE.Mesh[] = [];
  const lidMeshes: THREE.Mesh[] = [];
  const dividerMeshes: THREE.Mesh[] = [];
  const nameMeshes: THREE.Mesh[] = [];
  const iconMeshes: THREE.Mesh[] = [];

  const { dimensions, colors, name, lidIcon, showSideGrips, lidMode, lidType, cornerStyle } =
    project;
  const floorT = Math.max(1.6, Math.min(8, dimensions.floorThickness));
  const baseH = Math.max(18, Math.min(80, dimensions.height));
  const lidH = Math.max(5, Math.min(26, dimensions.lidHeight));
  const wallT = Math.max(1.8, Math.min(8, dimensions.wallThickness));
  const clearance = Math.max(0.15, Math.min(1.0, dimensions.lidClearance));
  const bevelRaw = Math.max(0, Math.min(3.5, dimensions.bevelSize));
  const bevel = cornerStyle === 'straight' ? Math.min(bevelRaw, 0.6) : bevelRaw;
  const bevelSegs = cornerStyle === 'chamfer' ? 1 : 4;

  const effectiveLidType =
    project.shapeMode === 'name_contour' && lidType === 'slide' ? 'snap' : lidType;
  const isSlide = effectiveLidType === 'slide';
  // Force straight parallel rectangular geometry whenever Slide lid is selected
  const effectiveProject: PencilCaseProject = isSlide
    ? {
        ...project,
        shapeMode: 'rounded_rect',
        cornerStyle: cornerStyle === 'scallop' ? 'round' : cornerStyle,
      }
    : project;

  const contours = buildCaseContours(effectiveProject);
  const { outerShape, innerShape, lipOuterShape, lipInnerShape } = contours;

  const baseMat = makeStandardMaterial(colors.baseColor, 0.44, 0.03);
  const lidMat = makeStandardMaterial(colors.lidColor, 0.36, 0.03);
  const nameMat = makeStandardMaterial(
    name.finish === 'deboss' ? colors.baseColor : colors.nameColor,
    0.32,
    0.05
  );
  const dividerMat = makeStandardMaterial(colors.dividerColor, 0.46, 0.03);
  const iconMat = makeStandardMaterial(lidIcon.color, 0.3, 0.05);

  // Slide-mode exact parallel dovetail track parameters (support-free 26.6° bevel)
  const slideClearance = Math.max(0.2, Math.min(0.3, dimensions.lidClearance));
  const effectiveClearance = isSlide ? slideClearance : clearance;
  const slideL = Math.max(80, dimensions.length);
  const slideW = Math.max(40, dimensions.width);
  const slideH = Math.max(22, baseH);
  const slideLidT = 4.2;
  const slideLidBottomZ = slideH - slideLidT;
  const slideOuterCheek = 1.9;
  const slideBevelY = 2.1; // atan(2.1 / 4.2) = 26.6° overhang -> zero supports needed
  // Exact horizontal offset giving true perpendicular clearance `slideClearance` on the sloped bevel wall
  const slideSlopeCos = Math.cos(Math.atan2(slideBevelY, slideLidT));
  const slideBevelClearanceY = slideClearance / slideSlopeCos;
  const slideEndWallT = Math.max(wallT, 3.2);
  const slideRailShelfW = Math.max(wallT, slideOuterCheek + slideBevelY + 0.6);

  // User-controlled outer corner rounding/chamfer/scallop for Slide mode (keeps middle dovetail rails strictly straight & parallel)
  const slideCornerIsChamfer = project.cornerStyle === 'chamfer';
  const slideIsScallop = isSlide && project.cornerStyle === 'scallop';
  const rawSlideR =
    project.cornerStyle === 'straight'
      ? 0
      : project.cornerStyle === 'chamfer'
        ? Math.min(dimensions.cornerRadius, slideW * 0.28, slideL * 0.14)
        : slideIsScallop
          ? Math.max(6, Math.min(dimensions.cornerRadius, slideW * 0.34, slideL * 0.15))
          : Math.min(dimensions.cornerRadius, slideW * 0.36, slideL * 0.16);
  const slideOuterR = rawSlideR <= 0.4 ? 0 : rawSlideR;
  const slideScallopLobes = Math.max(2, Math.min(8, Math.round(dimensions.scallopCount || 3)));
  const slideScallopEndLobes = Math.max(2, Math.min(4, Math.round(slideScallopLobes * 0.6)));
  const slideScallopAmp = slideIsScallop ? 3.2 : 0;
  const slideScallopEndAmp = slideIsScallop ? 2.6 : 0;
  const slideInnerR = Math.max(0, slideOuterR - Math.max(wallT, slideEndWallT * 0.85));
  const slideHw = slideL * 0.5;
  const slideHh = slideW * 0.5;
  const slideRailStartX = -slideHw + Math.max(slideEndWallT, slideOuterR);
  const slideRailEndX =
    slideOuterR > 0 ? slideHw - slideOuterR - effectiveClearance : slideHw;
  const slideInnerHolePath = isSlide
    ? buildSlideRoundedRectHole(
        slideHw - slideEndWallT,
        slideHh - wallT,
        slideInnerR,
        slideCornerIsChamfer
      )
    : null;

  const actualLength = isSlide ? slideL + slideScallopEndAmp * 2 : contours.actualLength;
  const actualWidth = isSlide ? slideW + slideScallopAmp * 2 : contours.actualWidth;
  const effectiveBounds = isSlide
    ? {
        minX: -slideHw - slideScallopEndAmp,
        maxX: slideHw + slideScallopEndAmp,
        minY: -slideHh - slideScallopAmp,
        maxY: slideHh + slideScallopAmp,
      }
    : contours.bounds;

  const innerPts = isSlide
    ? slideInnerHolePath
      ? slideInnerHolePath.getPoints(slideOuterR > 0 ? 96 : 16)
      : []
    : innerShape
      ? innerShape.getPoints(120)
      : [];

  let innerMinX = effectiveBounds.minX + wallT;
  let innerMaxX = effectiveBounds.maxX - wallT;
  if (innerPts.length > 0) {
    innerMinX = Math.min(...innerPts.map((p) => p.x));
    innerMaxX = Math.max(...innerPts.map((p) => p.x));
  }

  const wallStartZ = Math.max(0.5, floorT - 0.5);
  const wallHeight = Math.max(8, (isSlide ? slideLidBottomZ : baseH) - wallStartZ);

  if (isSlide) {
    const hw = slideHw;
    const hh = slideHh;
    const floorShape = slideIsScallop
      ? buildSlideScallopedOuterShape(
          hw,
          hh,
          slideOuterR,
          slideScallopLobes,
          slideScallopAmp,
          slideScallopEndLobes,
          slideScallopEndAmp
        )
      : buildSlideRoundedRectShape(hw, hh, slideOuterR, slideCornerIsChamfer);
    const curveSegs = slideOuterR > 0 ? 24 : 1;

    // 1. Flat rounded/chamfered/scalloped floor slab locked at Z = 0.0mm
    const slideFloorBevel = Math.min(0.6, bevel * 0.45);
    const sFloorGeo = new THREE.ExtrudeGeometry(floorShape, {
      depth: Math.max(0.8, floorT - slideFloorBevel),
      bevelEnabled: slideFloorBevel > 0.1,
      bevelThickness: slideFloorBevel,
      bevelSize: slideFloorBevel * 0.6,
      bevelSegments: 2,
      curveSegments: curveSegs,
    });
    sFloorGeo.computeBoundingBox();
    if (sFloorGeo.boundingBox) sFloorGeo.translate(0, 0, -sFloorGeo.boundingBox.min.z);
    const sFloorMesh = new THREE.Mesh(sFloorGeo, baseMat);
    sFloorMesh.name = 'BaseFloor';
    sFloorMesh.castShadow = true;
    sFloorMesh.receiveShadow = true;
    baseGroup.add(sFloorMesh);
    baseMeshes.push(sFloorMesh);

    // 2. Lower 4-sided cavity walls up to slideLidBottomZ (straight smooth inner cavity!)
    const lowerWallShape = floorShape.clone();
    lowerWallShape.holes = slideInnerHolePath ? [slideInnerHolePath] : [];

    const lowerWallGeo = new THREE.ExtrudeGeometry(lowerWallShape, {
      depth: wallHeight,
      bevelEnabled: false,
      curveSegments: curveSegs,
    });
    lowerWallGeo.translate(0, 0, wallStartZ);
    const lowerWallMesh = new THREE.Mesh(lowerWallGeo, baseMat);
    lowerWallMesh.name = 'BaseWalls';
    lowerWallMesh.castShadow = true;
    lowerWallMesh.receiveShadow = true;
    baseGroup.add(lowerWallMesh);
    baseMeshes.push(lowerWallMesh);

    // 3. Left (-X) full-height backstop cap matching outer profile flush at Z = slideH
    const leftCapShape = slideIsScallop
      ? buildSlideScallopedLeftCapShape(
          hw,
          hh,
          slideOuterR,
          slideScallopEndLobes,
          slideScallopEndAmp,
          slideRailStartX
        )
      : buildSlideLeftCapShape(
          hw,
          hh,
          slideOuterR,
          slideCornerIsChamfer,
          slideRailStartX
        );
    const leftStopGeo = new THREE.ExtrudeGeometry(leftCapShape, {
      depth: slideLidT + 0.5,
      bevelEnabled: false,
      curveSegments: curveSegs,
    });
    leftStopGeo.translate(0, 0, slideLidBottomZ - 0.5);
    const leftStopMesh = new THREE.Mesh(leftStopGeo, baseMat);
    leftStopMesh.name = 'SlideLeftBackstop';
    leftStopMesh.castShadow = true;
    leftStopMesh.receiveShadow = true;
    baseGroup.add(leftStopMesh);
    baseMeshes.push(leftStopMesh);

    // 4. Front (-Y) & Back (+Y) manifold 26.6° dovetail track channels along the flat sides
    const railBaseZ = slideLidBottomZ - 0.5;
    const frontProfile: [number, number][] = [
      [-hh, railBaseZ],
      [-hh + slideRailShelfW, railBaseZ],
      [-hh + slideRailShelfW, slideLidBottomZ],
      [-hh + slideOuterCheek, slideLidBottomZ],
      [-hh + slideOuterCheek + slideBevelY, slideH],
      [-hh, slideH],
    ];
    const backProfile: [number, number][] = [
      [hh - slideRailShelfW, railBaseZ],
      [hh, railBaseZ],
      [hh, slideH],
      [hh - slideOuterCheek - slideBevelY, slideH],
      [hh - slideOuterCheek, slideLidBottomZ],
      [hh - slideRailShelfW, slideLidBottomZ],
    ];

    const frontRailMesh = new THREE.Mesh(
      extrudeYZAlongX(frontProfile, slideRailStartX, slideRailEndX),
      dividerMat
    );
    frontRailMesh.name = 'SlideDovetailRail_Front';
    frontRailMesh.castShadow = true;
    frontRailMesh.receiveShadow = true;
    baseGroup.add(frontRailMesh);
    baseMeshes.push(frontRailMesh);

    const backRailMesh = new THREE.Mesh(
      extrudeYZAlongX(backProfile, slideRailStartX, slideRailEndX),
      dividerMat
    );
    backRailMesh.name = 'SlideDovetailRail_Back';
    backRailMesh.castShadow = true;
    backRailMesh.receiveShadow = true;
    baseGroup.add(backRailMesh);
    baseMeshes.push(backRailMesh);

    // 5. Decorative outward-only scalloped outer rail cheeks (never touch inner dovetail bevel!)
    if (slideIsScallop) {
      for (const sideSign of [-1, 1] as const) {
        const skirtShape = buildSlideScallopedSideSkirtShape(
          hw,
          slideOuterR,
          hh,
          sideSign,
          slideRailStartX,
          slideRailEndX,
          slideScallopLobes,
          slideScallopAmp
        );
        const skirtGeo = new THREE.ExtrudeGeometry(skirtShape, {
          depth: slideLidT + 0.5,
          bevelEnabled: false,
          curveSegments: 1,
        });
        skirtGeo.translate(0, 0, railBaseZ);
        const skirtMesh = new THREE.Mesh(skirtGeo, baseMat);
        skirtMesh.name = sideSign < 0 ? 'SlideScallopOuter_Front' : 'SlideScallopOuter_Back';
        skirtMesh.castShadow = true;
        skirtMesh.receiveShadow = true;
        baseGroup.add(skirtMesh);
        baseMeshes.push(skirtMesh);
      }
    }
  } else {
    // 1. Base Floor Slab (locked tightly to Z = 0.0mm)
    const floorGeo = new THREE.ExtrudeGeometry(outerShape, {
      depth: Math.max(0.8, floorT - bevel * 0.5),
      bevelEnabled: bevel > 0.1,
      bevelThickness: Math.min(bevel * 0.5, floorT * 0.4),
      bevelSize: bevel * 0.45,
      bevelSegments: bevelSegs,
      curveSegments: 24,
    });
    floorGeo.computeBoundingBox();
    if (floorGeo.boundingBox) {
      floorGeo.translate(0, 0, -floorGeo.boundingBox.min.z);
    }
    const floorMesh = new THREE.Mesh(floorGeo, baseMat);
    floorMesh.name = 'BaseFloor';
    floorMesh.castShadow = true;
    floorMesh.receiveShadow = true;
    baseGroup.add(floorMesh);
    baseMeshes.push(floorMesh);

    // 2. Base Hollow Outer Walls
    const hollowBaseShape = makeHollowShape(outerShape, innerShape);
    const wallGeo = new THREE.ExtrudeGeometry(hollowBaseShape, {
      depth: wallHeight,
      bevelEnabled: bevel > 0.1,
      bevelThickness: Math.min(bevel * 0.35, 1.0),
      bevelSize: bevel * 0.25,
      bevelSegments: bevelSegs,
      curveSegments: 24,
    });
    wallGeo.translate(0, 0, wallStartZ);
    const wallMesh = new THREE.Mesh(wallGeo, baseMat);
    wallMesh.name = 'BaseWalls';
    wallMesh.castShadow = true;
    wallMesh.receiveShadow = true;
    baseGroup.add(wallMesh);
    baseMeshes.push(wallMesh);
  }

  // 4. Print-in-place Hinge Knuckles along back (+Y) edge (contour-hugging flanges for name_contour / curved shapes)
  const hingeRadius = Math.max(3.6, Math.min(5.2, wallT * 1.45));
  const hingePinRadius = Math.max(1.4, hingeRadius * 0.42);
  const hingeAxisY = contours.bounds.maxY + hingeRadius * 0.72;
  const hingeAxisZ = baseH + 0.15;

  const outerContourPts = !isSlide ? outerShape.getPoints(160) : [];
  const sampleOuterYRange = (xQuery: number): [number, number] | null => {
    if (outerContourPts.length < 3) return null;
    let minY = Infinity;
    let maxY = -Infinity;
    const n = outerContourPts.length;
    for (let i = 0; i < n; i++) {
      const a = outerContourPts[i];
      const b = outerContourPts[(i + 1) % n];
      if ((a.x <= xQuery && b.x >= xQuery) || (b.x <= xQuery && a.x >= xQuery)) {
        const dx = b.x - a.x;
        if (Math.abs(dx) < 1e-6) {
          if (a.y < minY) minY = a.y;
          if (a.y > maxY) maxY = a.y;
          if (b.y < minY) minY = b.y;
          if (b.y > maxY) maxY = b.y;
        } else {
          const t = (xQuery - a.x) / dx;
          if (t >= 0 && t <= 1) {
            const y = a.y + (b.y - a.y) * t;
            if (y < minY) minY = y;
            if (y > maxY) maxY = y;
          }
        }
      }
    }
    return minY <= maxY ? [minY, maxY] : null;
  };
  const backWallYAt = (xCenter: number, halfSpan: number): number => {
    if (outerContourPts.length < 3) return contours.bounds.maxY;
    const hits = [
      sampleOuterYRange(xCenter - halfSpan)?.[1],
      sampleOuterYRange(xCenter)?.[1],
      sampleOuterYRange(xCenter + halfSpan)?.[1],
    ].filter((v): v is number => typeof v === 'number');
    // Minimum across the knuckle span guarantees the entire flange overlaps into the curved back wall
    return hits.length > 0 ? Math.min(...hits) : contours.bounds.maxY;
  };
  const frontWallAnchorY = (() => {
    if (outerContourPts.length < 3) return contours.bounds.minY;
    const hits = [
      sampleOuterYRange(-7)?.[0],
      sampleOuterYRange(0)?.[0],
      sampleOuterYRange(7)?.[0],
    ].filter((v): v is number => typeof v === 'number');
    // Maximum (least negative) guarantees the front latch/tab sits firmly inside the front curve
    return hits.length > 0 ? Math.max(...hits) : contours.bounds.minY;
  })();

  let hingeSpan = Math.max(
    40,
    Math.min(actualLength * 0.68, actualLength - dimensions.cornerRadius * 2.2)
  );
  if (project.shapeMode === 'name_contour' && outerContourPts.length >= 3) {
    // Keep knuckles spanning the sturdy upper ridge of the name silhouette
    const limitHalf = Math.max(24, actualLength * 0.34);
    let maxSafeHalf = 22;
    for (let x = 22; x <= limitHalf; x += 2) {
      const lHit = sampleOuterYRange(-x);
      const rHit = sampleOuterYRange(x);
      if (
        lHit &&
        rHit &&
        lHit[1] >= contours.bounds.maxY - 18 &&
        rHit[1] >= contours.bounds.maxY - 18
      ) {
        maxSafeHalf = x;
      }
    }
    hingeSpan = Math.max(44, Math.min(hingeSpan, maxSafeHalf * 2));
  }

  const knuckleCount = 5; // 3 base knuckles (0,2,4) + 2 lid knuckles (1,3)
  const knuckleSlot = hingeSpan / knuckleCount;
  const knuckleLen = Math.max(6, knuckleSlot - clearance * 2.2);

  if (effectiveLidType === 'hinge') {
    const baseKnuckleGeo = createHollowBarrelGeo(hingeRadius, hingePinRadius, knuckleLen);

    for (let k = 0; k < knuckleCount; k++) {
      if (k % 2 !== 0) continue; // Base owns even knuckles
      const xPos = -hingeSpan * 0.5 + (k + 0.5) * knuckleSlot;
      const knuckle = new THREE.Mesh(baseKnuckleGeo, dividerMat);
      knuckle.position.set(xPos, hingeAxisY, hingeAxisZ);
      knuckle.name = `BaseHingeKnuckle_${k + 1}`;
      knuckle.castShadow = true;
      baseGroup.add(knuckle);
      baseMeshes.push(knuckle);

      const wallBackY = backWallYAt(xPos, knuckleLen * 0.42);
      const flangeInnerY = wallBackY - 2.0;
      const flangeDepth = Math.max(hingeRadius * 1.4, hingeAxisY - flangeInnerY);
      const flangeGeo = new THREE.BoxGeometry(knuckleLen, flangeDepth, hingeRadius * 1.6);
      const flange = new THREE.Mesh(flangeGeo, baseMat);
      flange.position.set(
        xPos,
        hingeAxisY - flangeDepth * 0.5,
        hingeAxisZ - hingeRadius * 0.75
      );
      flange.name = `BaseHingeFlange_${k + 1}`;
      baseGroup.add(flange);
      baseMeshes.push(flange);

      // 45° printable support wedge underneath the knuckle extending down to the actual curved back wall
      const wedgeH = Math.min(hingeRadius * 2.0, baseH - 4);
      const wedgeReach = Math.max(3, hingeAxisY - (wallBackY - 1.2) + hingeRadius * 0.35);
      const wedgeShape = new THREE.Shape();
      wedgeShape.moveTo(0, 0);
      wedgeShape.lineTo(wedgeH, 0);
      wedgeShape.lineTo(wedgeH, wedgeReach);
      wedgeShape.closePath();
      const wedgeGeo = new THREE.ExtrudeGeometry(wedgeShape, {
        depth: knuckleLen,
        bevelEnabled: false,
      });
      wedgeGeo.translate(0, 0, -knuckleLen * 0.5);
      wedgeGeo.rotateY(-Math.PI * 0.5);
      const wedge = new THREE.Mesh(wedgeGeo, baseMat);
      wedge.position.set(xPos, wallBackY - 1.2, hingeAxisZ - hingeRadius * 0.3 - wedgeH);
      wedge.name = `BaseHingeGusset_${k + 1}`;
      baseGroup.add(wedge);
      baseMeshes.push(wedge);
    }

    // Front latch catch bump anchored to the real curved front edge
    const catchGeo = new THREE.BoxGeometry(20, 2.6, 3.0);
    const catchMesh = new THREE.Mesh(catchGeo, dividerMat);
    catchMesh.position.set(0, frontWallAnchorY - 0.5, baseH - 2.6);
    catchMesh.name = 'BaseFrontLatchCatch';
    baseGroup.add(catchMesh);
    baseMeshes.push(catchMesh);
  }

  // 5. Adjustable Internal Dividers (1 to 4 compartments)
  if (dimensions.compartments > 1 && innerPts.length > 0) {
    const expectedCount = dimensions.compartments - 1;
    const positions =
      dimensions.dividerPositions.length === expectedCount
        ? [...dimensions.dividerPositions].sort((a, b) => a - b)
        : evenDividerPositions(dimensions.compartments);

    const dividerThick = Math.max(1.8, wallT * 0.68);
    const dividerHeight = isSlide
      ? Math.max(6, slideLidBottomZ - floorT - 1.0)
      : Math.max(6, wallHeight - Math.max(5.5, Math.min(8, lidH * 0.65)));
    const innerSpanX = Math.max(20, innerMaxX - innerMinX);

    positions.forEach((posNorm, idx) => {
      const clamped = Math.max(0.08, Math.min(0.92, posNorm));
      const xPos = innerMinX + innerSpanX * clamped;
      const chordL = computeInnerChordY(innerPts, xPos - dividerThick * 0.6);
      const chordR = computeInnerChordY(innerPts, xPos + dividerThick * 0.6);
      const chordC = computeInnerChordY(innerPts, xPos);

      if (chordL && chordR && chordC) {
        const yMin = Math.max(chordL[0], chordR[0], chordC[0]) - 0.2;
        const yMax = Math.min(chordL[1], chordR[1], chordC[1]) + 0.2;
        const span = yMax - yMin;
        if (span > 8) {
          const dGeo = new THREE.BoxGeometry(dividerThick, span, dividerHeight);
          const dMesh = new THREE.Mesh(dGeo, dividerMat);
          dMesh.position.set(xPos, (yMin + yMax) * 0.5, floorT + dividerHeight * 0.5 - 0.3);
          dMesh.name = `Divider_${idx + 1}`;
          dMesh.castShadow = true;
          dMesh.receiveShadow = true;
          tagTreeDragKind(dMesh, 'divider', idx);
          baseGroup.add(dMesh);
          dividerMeshes.push(dMesh);

          // Subtle rounded top rail highlight on divider so dragging is visually inviting
          const capGeo = new THREE.BoxGeometry(dividerThick + 0.35, Math.max(8, span * 0.88), 0.7);
          const capMesh = new THREE.Mesh(capGeo, dividerMat);
          capMesh.position.set(xPos, (yMin + yMax) * 0.5, floorT + dividerHeight - 0.25);
          capMesh.name = `DividerCap_${idx + 1}`;
          tagTreeDragKind(capMesh, 'divider', idx);
          baseGroup.add(capMesh);
          dividerMeshes.push(capMesh);
        }
      }
    });
  }

  // 6. Optional ergonomic side grip ribs (keep +X entry mouth clear in slide mode; skip on scalloped outer waves)
  if (showSideGrips && !slideIsScallop) {
    const gripCount = 4;
    const gripSpacing = Math.min(10, actualWidth * 0.14);
    const gripLen = Math.min(actualLength * 0.14, 16);
    const gripR = 1.1;
    const usableH = isSlide ? Math.max(10, slideLidBottomZ - floorT - 2.0) : baseH - floorT;
    const gripGeo = new THREE.CapsuleGeometry(gripR, Math.max(6, usableH * 0.55), 6, 12);
    gripGeo.rotateX(Math.PI * 0.5);

    const sides = isSlide ? [-1] : [-1, 1];
    for (const side of sides) {
      const xAnchor = side * (actualLength * 0.5 - 1.0);
      for (let g = 0; g < gripCount; g++) {
        const yOff = (g - (gripCount - 1) * 0.5) * gripSpacing * 0.72;
        const maxGripY = isSlide
          ? Math.max(0, slideHh - slideOuterR - 3.5)
          : actualWidth * 0.35;
        if (Math.abs(yOff) > maxGripY) continue;
        const gMesh = new THREE.Mesh(gripGeo, dividerMat);
        gMesh.scale.set(1, 1, Math.min(1, gripLen / 12));
        gMesh.position.set(xAnchor, yOff, floorT + usableH * 0.5);
        gMesh.rotation.z = Math.PI * 0.5;
        gMesh.name = `SideGrip_${side > 0 ? 'R' : 'L'}_${g + 1}`;
        baseGroup.add(gMesh);
        baseMeshes.push(gMesh);
      }
    }
  }

  // 7. Optional 3D Name on Base Front Side
  if (name.showOnBase && name.text.trim().length > 0) {
    const baseTextResult = buildTextShapes(
      name.text,
      '',
      name.fontStyle,
      actualLength * 0.62,
      Math.max(10, ((isSlide ? slideLidBottomZ : baseH) - floorT) * 0.58),
      name.boldness
    );
    if (baseTextResult.shapes.length > 0) {
      const depth =
        name.finish === 'flush' ? 0.55 : Math.max(0.9, Math.min(3.0, name.reliefHeight * 0.8));
      const baseTextGeo = new THREE.ExtrudeGeometry(baseTextResult.shapes, {
        depth,
        bevelEnabled: name.finish !== 'flush',
        bevelThickness: 0.25,
        bevelSize: 0.16,
        bevelSegments: 2,
        curveSegments: 14,
      });
      baseTextGeo.rotateX(Math.PI * 0.5);
      const baseTextMesh = new THREE.Mesh(baseTextGeo, nameMat);
      baseTextMesh.name = 'NameReliefBase';
      baseTextMesh.position.set(
        0,
        effectiveBounds.minY - (name.finish === 'deboss' ? -0.3 : depth * 0.1),
        floorT + ((isSlide ? slideLidBottomZ : baseH) - floorT) * 0.5
      );
      baseTextMesh.castShadow = true;
      baseGroup.add(baseTextMesh);
      nameMeshes.push(baseTextMesh);
    }
  }

  group.add(baseGroup);

  // 8. Matching Lid (built in lid-local space where Z=0 is bottom face of lid plate)
  const hasLid = lidMode !== 'none';
  let lidTopLocalZ = lidH;

  if (hasLid) {
    if (isSlide) {
      // Exact matching trapezoidal dovetail lid with true perpendicular clearance (0.20–0.30mm)
      const hw = slideHw;
      const hh = slideHh;
      const lidStartX = slideRailStartX + effectiveClearance;
      const rightCapMinX = slideOuterR > 0 ? hw - slideOuterR : hw;
      const lidTongueEndX = slideOuterR > 0 ? rightCapMinX + 0.15 : hw;
      // Bottom gap = effectiveClearance (0.20–0.30mm), top stays flush with base rim (Z = slideH)
      const lidThickEff = Math.max(2.6, slideLidT - effectiveClearance);

      const lidBotBevelY = slideBevelY * (lidThickEff / slideLidT);
      const lidTopHalfY = hh - slideOuterCheek - slideBevelY - slideBevelClearanceY;
      const lidBotHalfY = lidTopHalfY + lidBotBevelY;

      const lidProfileYZ: [number, number][] = [
        [-lidBotHalfY, 0],
        [lidBotHalfY, 0],
        [lidTopHalfY, lidThickEff],
        [-lidTopHalfY, lidThickEff],
      ];

      const slideLidGeo = extrudeYZAlongX(lidProfileYZ, lidStartX, lidTongueEndX);
      const slideLidMesh = new THREE.Mesh(slideLidGeo, lidMat);
      slideLidMesh.name = 'LidTopPlate';
      slideLidMesh.castShadow = true;
      slideLidMesh.receiveShadow = true;
      lidGroup.add(slideLidMesh);
      lidMeshes.push(slideLidMesh);
      lidTopLocalZ = lidThickEff;

      // Full-width rounded/chamfered right (+X) nose cap sitting flush on the rounded lower base rim when closed
      // Slides cleanly away from the dovetail rails (+X) with zero interference!
      if (slideOuterR > 0) {
        const rightCapShape = slideIsScallop
          ? buildSlideScallopedRightCapShape(
              hw,
              hh,
              slideOuterR,
              slideScallopEndLobes,
              slideScallopEndAmp,
              rightCapMinX
            )
          : buildSlideRightCapShape(
              hw,
              hh,
              slideOuterR,
              slideCornerIsChamfer,
              rightCapMinX
            );
        const rightCapGeo = new THREE.ExtrudeGeometry(rightCapShape, {
          depth: lidThickEff,
          bevelEnabled: false,
          curveSegments: 24,
        });
        const rightCapMesh = new THREE.Mesh(rightCapGeo, lidMat);
        rightCapMesh.name = 'LidSlideRightCap';
        rightCapMesh.castShadow = true;
        rightCapMesh.receiveShadow = true;
        lidGroup.add(rightCapMesh);
        lidMeshes.push(rightCapMesh);
      }

      // Soft rounded ergonomic pull bar near right (+X) end so kids can slide it effortlessly
      const pullH = 2.2;
      const pullW = Math.min(
        30,
        Math.max(16, (slideW - (slideOuterCheek + slideBevelY + slideBevelClearanceY) * 2) * 0.55)
      );
      const pullShape = buildSlideRoundedRectShape(2.6, pullW * 0.5, 2.2, slideCornerIsChamfer);
      const pullGeo = new THREE.ExtrudeGeometry(pullShape, {
        depth: Math.max(0.8, pullH - 0.5),
        bevelEnabled: true,
        bevelThickness: 0.45,
        bevelSize: 0.35,
        bevelSegments: 2,
        curveSegments: 12,
      });
      const pullX = slideOuterR > 0 ? Math.max(lidTongueEndX + 2.5, hw - Math.max(7.5, slideOuterR * 0.55)) : hw - 6.5;
      const pullBar = new THREE.Mesh(pullGeo, dividerMat);
      pullBar.position.set(pullX, 0, lidTopLocalZ - 0.25);
      pullBar.name = 'LidSlidePullBar';
      pullBar.castShadow = true;
      lidGroup.add(pullBar);
      lidMeshes.push(pullBar);
    } else {
      // Sleek, sturdy 3D-printable lid roof (3.0–4.0mm) sitting atop a hollow outer skirt (total height = lidH)
      const lidRoofThickness = Math.max(
        3.0,
        Math.min(4.0, floorT + 0.8, lidH)
      );
      const lidPlateThickness = lidRoofThickness;
      const lidSkirtH = Math.max(0, Math.min(lidH - lidPlateThickness, 6.5));

      const lidGeo = new THREE.ExtrudeGeometry(outerShape, {
        depth: Math.max(1.2, lidPlateThickness - bevel * 0.55),
        bevelEnabled: bevel > 0.1,
        bevelThickness: Math.min(bevel * 0.55, lidPlateThickness * 0.4),
        bevelSize: bevel * 0.45,
        bevelSegments: bevelSegs,
        curveSegments: 24,
      });
      lidGeo.computeBoundingBox();
      const lidMinZ = lidGeo.boundingBox ? lidGeo.boundingBox.min.z : 0;
      const lidMaxZ = lidGeo.boundingBox ? lidGeo.boundingBox.max.z : lidPlateThickness;
      lidGeo.translate(0, 0, -lidMinZ + lidSkirtH);
      lidTopLocalZ = lidSkirtH + (lidMaxZ - lidMinZ);

      const lidMesh = new THREE.Mesh(lidGeo, lidMat);
      lidMesh.name = 'LidTopPlate';
      lidMesh.castShadow = true;
      lidMesh.receiveShadow = true;
      lidGroup.add(lidMesh);
      lidMeshes.push(lidMesh);

      if (lidSkirtH > 0.8 && innerShape) {
        const skirtGeo = new THREE.ExtrudeGeometry(makeHollowShape(outerShape, innerShape), {
          depth: lidSkirtH + 0.25,
          bevelEnabled: false,
          curveSegments: 24,
        });
        const skirtMesh = new THREE.Mesh(skirtGeo, lidMat);
        skirtMesh.name = 'LidHollowSkirt';
        skirtMesh.castShadow = true;
        skirtMesh.receiveShadow = true;
        lidGroup.add(skirtMesh);
        lidMeshes.push(skirtMesh);
      }

      if (lidType === 'snap' && lipOuterShape) {
        // Snap-fit inner lip
        const lipHeight = Math.max(3.5, Math.min(6.5, lidH * 0.6));
        const lipShape = makeHollowShape(lipOuterShape, lipInnerShape);
        const lipGeo = new THREE.ExtrudeGeometry(lipShape, {
          depth: lipHeight,
          bevelEnabled: true,
          bevelThickness: 0.45,
          bevelSize: 0.35,
          bevelSegments: 2,
          curveSegments: 20,
        });
        lipGeo.translate(0, 0, -lipHeight + 0.3);
        const lipMesh = new THREE.Mesh(lipGeo, lidMat);
        lipMesh.name = 'LidSnapLip';
        lipMesh.castShadow = true;
        lipMesh.receiveShadow = true;
        lidGroup.add(lipMesh);
        lidMeshes.push(lipMesh);

        // Front thumb-lift tab anchored solidly into the curved front edge
        const tabW = Math.min(26, actualLength * 0.18);
        const tabGeo = new THREE.BoxGeometry(tabW, 4.8, Math.min(4.2, lidPlateThickness * 0.52));
        const tabMesh = new THREE.Mesh(tabGeo, dividerMat);
        tabMesh.position.set(0, frontWallAnchorY - 1.0, lidPlateThickness * 0.32);
        tabMesh.name = 'LidThumbTab';
        lidGroup.add(tabMesh);
        lidMeshes.push(tabMesh);
      } else if (effectiveLidType === 'hinge') {
      // Lid knuckles (odd positions interlocking with base knuckles, contour-hugging flanges)
      const lidKnuckleGeo = createHollowBarrelGeo(hingeRadius, hingePinRadius, knuckleLen);

      for (let k = 0; k < knuckleCount; k++) {
        if (k % 2 === 0) continue; // Lid owns odd knuckles
        const xPos = -hingeSpan * 0.5 + (k + 0.5) * knuckleSlot;
        const knuckle = new THREE.Mesh(lidKnuckleGeo, lidMat);
        knuckle.position.set(xPos, hingeAxisY, 0);
        knuckle.name = `LidHingeKnuckle_${k + 1}`;
        knuckle.castShadow = true;
        lidGroup.add(knuckle);
        lidMeshes.push(knuckle);

        const wallBackY = backWallYAt(xPos, knuckleLen * 0.42);
        const flangeInnerY = wallBackY - 2.2;
        const flangeDepth = Math.max(hingeRadius * 1.4, hingeAxisY - flangeInnerY);
        const flangeGeo = new THREE.BoxGeometry(
          knuckleLen,
          flangeDepth,
          lidPlateThickness * 0.65
        );
        const flange = new THREE.Mesh(flangeGeo, lidMat);
        flange.position.set(xPos, hingeAxisY - flangeDepth * 0.5, lidPlateThickness * 0.35);
        flange.name = `LidHingeFlange_${k + 1}`;
        lidGroup.add(flange);
        lidMeshes.push(flange);
      }

      // Inner alignment rim so lid centers solidly when closed
      if (lipOuterShape) {
        const rimGeo = new THREE.ExtrudeGeometry(makeHollowShape(lipOuterShape, lipInnerShape), {
          depth: 3.0,
          bevelEnabled: false,
          curveSegments: 16,
        });
        rimGeo.translate(0, 0, -2.7);
        const rimMesh = new THREE.Mesh(rimGeo, lidMat);
        rimMesh.name = 'LidHingeAlignmentRim';
        lidGroup.add(rimMesh);
        lidMeshes.push(rimMesh);
      }

      // Front snap-latch hook overlapping base catch on the real curved front wall
      const hookGeo = new THREE.BoxGeometry(18, 2.4, 5.2);
      const hookMesh = new THREE.Mesh(hookGeo, dividerMat);
      hookMesh.position.set(0, frontWallAnchorY - 1.2, -1.6);
      hookMesh.name = 'LidFrontLatchHook';
      hookMesh.castShadow = true;
      lidGroup.add(hookMesh);
      lidMeshes.push(hookMesh);
      }
    }

    // 9. Draggable 3D Child Name on Lid
    if (name.showOnLid && name.text.trim().length > 0) {
      const textMaxW = actualLength * 0.68 * Math.max(0.55, Math.min(1.25, name.fontSize));
      const textMaxH = actualWidth * 0.62 * Math.max(0.55, Math.min(1.25, name.fontSize));
      const lidTextResult = buildTextShapes(
        name.text,
        name.subtitle,
        name.fontStyle,
        textMaxW,
        textMaxH,
        name.boldness
      );

      if (lidTextResult.shapes.length > 0) {
        const reliefDepth =
          name.finish === 'flush'
            ? 0.42
            : name.finish === 'deboss'
              ? Math.max(0.65, Math.min(2.2, name.reliefHeight * 0.7))
              : Math.max(0.9, Math.min(4.2, name.reliefHeight));

        const textGeo = new THREE.ExtrudeGeometry(lidTextResult.shapes, {
          depth: reliefDepth,
          bevelEnabled: name.finish === 'emboss',
          bevelThickness: Math.min(0.4, reliefDepth * 0.25),
          bevelSize: Math.min(0.26, reliefDepth * 0.16),
          bevelSegments: 2,
          curveSegments: 16,
        });

        const textMesh = new THREE.Mesh(textGeo, nameMat);
        textMesh.name = 'NameReliefLid';
        const zPos =
          name.finish === 'deboss'
            ? lidTopLocalZ - reliefDepth * 0.55
            : name.finish === 'flush'
              ? lidTopLocalZ - 0.12
              : lidTopLocalZ - 0.25;

        if (name.finish === 'deboss') {
          textMesh.material = makeStandardMaterial(
            new THREE.Color(colors.lidColor).multiplyScalar(0.72).getStyle(),
            0.78,
            0.02
          );
        }
        textMesh.position.set(name.offsetX || 0, name.offsetY || 0, zPos);
        textMesh.castShadow = true;
        textMesh.receiveShadow = true;
        tagTreeDragKind(textMesh, 'name');
        lidGroup.add(textMesh);
        nameMeshes.push(textMesh);
      }
    }

    // 10. Draggable 3D SVG Icon/Badge on Lid alongside the name
    if (lidIcon.enabled) {
      const preset = PENCIL_CASE_SVG_PRESETS.find((p) => p.id === lidIcon.presetId);
      const svgStr =
        lidIcon.customSvg || preset?.svg || PENCIL_CASE_SVG_PRESETS[0].svg;
      const iconMaxMm = Math.min(actualWidth * 0.74, 34 * Math.max(0.4, Math.min(1.6, lidIcon.scale)));
      const iconResult = buildSvgIconShapes(svgStr, iconMaxMm, lidIcon.rotationDeg);

      if (iconResult.shapes.length > 0) {
        const iconDepth =
          lidIcon.finish === 'flush'
            ? 0.44
            : lidIcon.finish === 'deboss'
              ? Math.max(0.65, Math.min(2.2, name.reliefHeight * 0.7))
              : Math.max(0.9, Math.min(4.0, name.reliefHeight));

        const iconGeo = new THREE.ExtrudeGeometry(iconResult.shapes, {
          depth: iconDepth,
          bevelEnabled: lidIcon.finish === 'emboss',
          bevelThickness: Math.min(0.35, iconDepth * 0.22),
          bevelSize: Math.min(0.22, iconDepth * 0.14),
          bevelSegments: 2,
          curveSegments: 16,
        });

        const iconMesh = new THREE.Mesh(
          iconGeo,
          lidIcon.finish === 'deboss'
            ? makeStandardMaterial(
                new THREE.Color(colors.lidColor).multiplyScalar(0.72).getStyle(),
                0.78,
                0.02
              )
            : iconMat
        );
        iconMesh.name = 'LidSvgIcon';
        const iconZ =
          lidIcon.finish === 'deboss'
            ? lidTopLocalZ - iconDepth * 0.55
            : lidIcon.finish === 'flush'
              ? lidTopLocalZ - 0.1
              : lidTopLocalZ - 0.22;
        iconMesh.position.set(lidIcon.offsetX || 0, lidIcon.offsetY || 0, iconZ);
        iconMesh.castShadow = true;
        iconMesh.receiveShadow = true;
        tagTreeDragKind(iconMesh, 'icon');
        lidGroup.add(iconMesh);
        iconMeshes.push(iconMesh);
      }
    }

    // Attach lid inside pivot group for clean hinge/slide animation
    if (effectiveLidType === 'hinge') {
      lidPivotGroup.position.set(0, hingeAxisY, hingeAxisZ);
      lidGroup.position.set(0, -hingeAxisY, 0);
    } else if (isSlide) {
      lidPivotGroup.position.set(0, 0, slideLidBottomZ + effectiveClearance);
      lidGroup.position.set(0, 0, 0);
    } else {
      lidPivotGroup.position.set(0, 0, baseH + 0.15);
      lidGroup.position.set(0, 0, 0);
    }
    lidPivotGroup.add(lidGroup);
    group.add(lidPivotGroup);
  }

  const lidClosedZ = isSlide ? slideLidBottomZ + effectiveClearance : baseH + 0.15;
  const lidExplodedZ = (isSlide ? slideH : baseH) + 28;

  // Set initial lid pose according to lidMode & lidType
  if (hasLid) {
    if (effectiveLidType === 'hinge') {
      if (lidMode === 'exploded') {
        lidPivotGroup.position.set(0, hingeAxisY, lidExplodedZ);
        lidPivotGroup.rotation.set(0, 0, 0);
      } else if (lidMode === 'open') {
        lidPivotGroup.position.set(0, hingeAxisY, hingeAxisZ);
        lidPivotGroup.rotation.set(-Math.PI * 0.58, 0, 0);
      } else {
        lidPivotGroup.position.set(0, hingeAxisY, hingeAxisZ);
        lidPivotGroup.rotation.set(0, 0, 0);
      }
    } else if (isSlide) {
      if (lidMode === 'exploded') {
        lidPivotGroup.position.set(0, 0, lidExplodedZ);
      } else if (lidMode === 'open') {
        lidPivotGroup.position.set(actualLength * 0.58, 0, lidClosedZ);
      } else {
        lidPivotGroup.position.set(0, 0, lidClosedZ);
      }
      lidPivotGroup.rotation.set(0, 0, 0);
    } else {
      if (lidMode === 'exploded') {
        lidPivotGroup.position.set(0, 0, lidExplodedZ);
        lidPivotGroup.rotation.set(0, 0, 0);
      } else if (lidMode === 'open') {
        lidPivotGroup.position.set(0, actualWidth * 0.62, lidClosedZ + 8);
        lidPivotGroup.rotation.set(-Math.PI * 0.36, 0, 0);
      } else {
        lidPivotGroup.position.set(0, 0, lidClosedZ);
        lidPivotGroup.rotation.set(0, 0, 0);
      }
    }
  }

  return {
    group,
    baseGroup,
    lidGroup,
    lidPivotGroup,
    baseMeshes,
    lidMeshes,
    dividerMeshes,
    nameMeshes,
    iconMeshes,
    lidTopLocalZ,
    actualLength,
    actualWidth,
    innerMinX,
    innerMaxX,
    baseHeight: isSlide ? slideH : baseH,
    lidHeight: isSlide ? slideLidT : lidH,
    lidClosedZ,
    lidExplodedZ,
    hingeAxisY,
    hingeAxisZ,
    hasLid,
    lidType: effectiveLidType,
    bounds: effectiveBounds,
  };
}
