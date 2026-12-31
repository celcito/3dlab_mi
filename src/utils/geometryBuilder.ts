import * as THREE from 'three';
import { Brush, Evaluator, SUBTRACTION } from 'three-bvh-csg';
import { OpenerProject, ColorLayer, CanSlotSettings, KeychainSettings } from '../types';

export interface ModelBuildResult {
  group: THREE.Group;
  bodyMesh: THREE.Mesh;
  keychainMesh?: THREE.Mesh;
  layerMeshes: { layer: ColorLayer; mesh: THREE.Mesh }[];
  slotCutoutHelper?: THREE.Mesh;
}

// Compute the effective slot angle ensuring the opener is placed opposite to the ring when requested
export function getSlotEffectiveAngle(slot: CanSlotSettings, keychain: KeychainSettings): number {
  if (slot.oppositeToRing) {
    switch (keychain.position) {
      case 'top': return 0; // Top ring -> Bottom opener (0°)
      case 'bottom': return 180; // Bottom ring -> Top opener (180°)
      case 'left': return 90; // Left ring -> Right opener (90°)
      case 'right': return 270; // Right ring -> Left opener (270°)
      default: return 0;
    }
  }
  return slot.angle;
}

// Helper to determine the corresponding opposite edge
export function getOppositeEdge(position: KeychainSettings['position']): 'bottom' | 'top' | 'right' | 'left' {
  switch (position) {
    case 'top': return 'bottom';
    case 'bottom': return 'top';
    case 'left': return 'right';
    case 'right': return 'left';
    default: return 'bottom';
  }
}

// Generate the 3D cutter geometry for the inward chamfer bottle/can opening slot ("chanfro pra dentro da peça")
export function createInwardChamferCutterGeometry(
  width: number,
  depth: number,
  height: number,
  chamferDepth: number = 2.2,
  lipBevel: number = 1.6,
  chamferAngle: number = 45,
  chamferType: CanSlotSettings['chamferType'] = 'inward_hook'
): THREE.BufferGeometry {
  const safeAngle = THREE.MathUtils.clamp(chamferAngle || 45, 25, 65);
  const tanAngle = Math.tan(THREE.MathUtils.degToRad(safeAngle));

  const shape = new THREE.Shape();
  const entryY = -5.0; // Starts cleanly outside perimeter (and outside body bevel)
  const innerD = Math.max(10, depth);
  const cDepth = THREE.MathUtils.clamp(chamferDepth, 0.8, height * 0.65);
  const floorLift = Math.min(height * 0.25, Math.max(0.4, lipBevel * 0.45));

  // Horizontal runs derived directly from chamferAngle so the slider visibly shapes the cut
  const backChamferRun = Math.min(innerD * 0.35, Math.max(1.2, (height - floorLift) / tanAngle));
  const entryRampRun = Math.min(innerD * 0.22, Math.max(1.2, floorLift / tanAngle + 1.0));
  const hookY = Math.min(innerD * 0.38, Math.max(4.5, innerD * 0.28));
  const hookSlopeRun = Math.min(innerD * 0.32, Math.max(1.6, cDepth / tanAngle));
  const backChamferY = Math.max(hookY + hookSlopeRun + 1.0, innerD - backChamferRun);

  if (chamferType === 'wedge_ramp') {
    // Progressive wedge ramp chamfer sloping inward into the piece
    shape.moveTo(entryY, 0);
    shape.lineTo(0, 0);
    shape.lineTo(entryRampRun, floorLift);
    shape.lineTo(backChamferY, floorLift);
    shape.lineTo(innerD, height * 0.55);
    shape.lineTo(innerD - Math.max(1.0, backChamferRun * 0.5), height);
    shape.lineTo(0, height);
    shape.lineTo(entryY, height);
    shape.closePath();
  } else if (chamferType === 'double_bevel') {
    // Symmetrical double-bevel inward chamfer cavity (top and bottom inward chamfers)
    const halfBevelY = Math.min(innerD * 0.22, Math.max(1.6, (height * 0.4) / tanAngle));
    const insetZ = Math.min(height * 0.28, cDepth * 0.5);
    shape.moveTo(entryY, 0);
    shape.lineTo(0, 0);
    shape.lineTo(halfBevelY, insetZ);
    shape.lineTo(innerD - backChamferRun, insetZ);
    shape.lineTo(innerD, height * 0.5);
    shape.lineTo(innerD - backChamferRun, height - insetZ);
    shape.lineTo(halfBevelY, height - insetZ);
    shape.lineTo(0, height);
    shape.lineTo(entryY, height);
    shape.closePath();
  } else {
    // 'inward_hook': Mechanical pry-tooth latch hook with inward chamfer ramp & 45° back wall
    shape.moveTo(entryY, 0);
    shape.lineTo(0, 0);
    shape.lineTo(entryRampRun, floorLift);
    shape.lineTo(backChamferY, floorLift);
    shape.lineTo(innerD, Math.min(height * 0.72, floorLift + (height - floorLift) * 0.62));
    shape.lineTo(Math.max(backChamferY, innerD - backChamferRun * 0.45), height);
    shape.lineTo(Math.min(backChamferY, hookY + hookSlopeRun), height);
    shape.lineTo(hookY, Math.max(floorLift + 0.6, height - cDepth));
    shape.lineTo(0, height);
    shape.lineTo(entryY, height);
    shape.closePath();
  }

  // Use crisp clean edges for true planar chamfers (small bevel causes CSG rounding)
  const extrudeSettings: THREE.ExtrudeGeometryOptions = {
    depth: width,
    bevelEnabled: false,
    steps: 1
  };

  const geom = new THREE.ExtrudeGeometry(shape, extrudeSettings);
  geom.translate(0, 0, -width / 2);

  // Transform coordinates so:
  // local Z -> world X (width: -width/2 to +width/2)
  // local X -> world Y (depth: entryY to innerD going inward)
  // local Y -> world Z (height: 0 to height)
  const mat = new THREE.Matrix4().set(
    0, 0, 1, 0,
    1, 0, 0, 0,
    0, 1, 0, 0,
    0, 0, 0, 1
  );
  geom.applyMatrix4(mat);
  geom.computeVertexNormals();

  return geom;
}

// Create a crisp top-entry chamfered mouth relief geometry so the inward chamfer is clearly visible from above and front
export function createMouthLeadInChamferGeometry(
  width: number,
  height: number,
  chamferDepth: number = 2.2,
  chamferAngle: number = 45
): THREE.BufferGeometry {
  const safeAngle = THREE.MathUtils.clamp(chamferAngle || 45, 25, 65);
  const flare = Math.min(2.6, Math.max(1.0, (chamferDepth * 0.65) / Math.tan(THREE.MathUtils.degToRad(safeAngle))));
  const halfW = width / 2;
  const mouthHalfW = halfW + flare;
  const leadDepth = Math.max(2.0, flare * 1.4);

  // Trapezoid in XY (local X = width, local Y = depth inward from outer edge)
  const shape = new THREE.Shape();
  shape.moveTo(-mouthHalfW, -5.0);
  shape.lineTo(mouthHalfW, -5.0);
  shape.lineTo(mouthHalfW, 0.2);
  shape.lineTo(halfW, leadDepth);
  shape.lineTo(-halfW, leadDepth);
  shape.lineTo(-mouthHalfW, 0.2);
  shape.closePath();

  const geom = new THREE.ExtrudeGeometry(shape, {
    depth: height,
    bevelEnabled: false,
    steps: 1
  });
  geom.computeVertexNormals();
  return geom;
}

// Generate rounded rectangle 2D shape
export function createRoundedRectShape(width: number, height: number, radius: number): THREE.Shape {
  const shape = new THREE.Shape();
  const x = -width / 2;
  const y = -height / 2;
  const r = Math.min(radius, width / 2 - 0.1, height / 2 - 0.1);

  shape.moveTo(x + r, y);
  shape.lineTo(x + width - r, y);
  shape.quadraticCurveTo(x + width, y, x + width, y + r);
  shape.lineTo(x + width, y + height - r);
  shape.quadraticCurveTo(x + width, y + height, x + width - r, y + height);
  shape.lineTo(x + r, y + height);
  shape.quadraticCurveTo(x, y + height, x, y + height - r);
  shape.lineTo(x, y + r);
  shape.quadraticCurveTo(x, y, x + r, y);

  return shape;
}

// Generate paddle / ergonomic handle shape
export function createPaddleShape(length: number, width: number, cornerRadius: number): THREE.Shape {
  const shape = new THREE.Shape();
  const headW = width;
  const neckW = width * 0.72;
  const buttW = width * 0.88;
  const halfL = length / 2;

  // Head top arc
  const rHead = cornerRadius;
  shape.moveTo(-headW / 2 + rHead, halfL);
  shape.lineTo(headW / 2 - rHead, halfL);
  shape.quadraticCurveTo(headW / 2, halfL, headW / 2, halfL - rHead);

  // Curve into neck
  shape.bezierCurveTo(headW / 2, halfL * 0.4, neckW / 2, halfL * 0.2, neckW / 2, 0);

  // Curve to butt handle
  shape.bezierCurveTo(neckW / 2, -halfL * 0.3, buttW / 2, -halfL * 0.6, buttW / 2, -halfL + rHead);
  shape.quadraticCurveTo(buttW / 2, -halfL, buttW / 2 - rHead, -halfL);

  // Bottom edge
  shape.lineTo(-buttW / 2 + rHead, -halfL);
  shape.quadraticCurveTo(-buttW / 2, -halfL, -buttW / 2, -halfL + rHead);

  // Left curve mirror
  shape.bezierCurveTo(-buttW / 2, -halfL * 0.6, -neckW / 2, -halfL * 0.3, -neckW / 2, 0);
  shape.bezierCurveTo(-neckW / 2, halfL * 0.2, -headW / 2, halfL * 0.4, -headW / 2, halfL - rHead);
  shape.quadraticCurveTo(-headW / 2, halfL, -headW / 2 + rHead, halfL);

  return shape;
}

// Generate silhouette contour matching artwork
export function createArtSilhouetteShape(length: number, width: number, offsetMm: number, presetId: string | null): THREE.Shape {
  const shape = new THREE.Shape();
  const halfL = length / 2;
  const halfW = (width + offsetMm * 2) / 2;

  if (presetId === 'cactus') {
    // Cactus organic shape: pot base + arms + crown
    const potBottomW = halfW * 0.65;
    const potTopW = halfW * 0.8;
    const armW = halfW * 1.05;

    shape.moveTo(-potTopW, -halfL * 0.4);
    // Pot body
    shape.lineTo(-potBottomW, -halfL * 0.85);
    shape.quadraticCurveTo(0, -halfL * 0.98, potBottomW, -halfL * 0.85);
    shape.lineTo(potTopW, -halfL * 0.4);

    // Right arm
    shape.lineTo(halfW * 0.45, -halfL * 0.2);
    shape.bezierCurveTo(armW, -halfL * 0.1, armW, halfL * 0.25, halfW * 0.5, halfL * 0.25);

    // Head crown
    shape.bezierCurveTo(halfW * 0.6, halfL * 0.85, 0, halfL * 0.98, -halfW * 0.5, halfL * 0.25);

    // Left arm
    shape.bezierCurveTo(-armW, halfL * 0.25, -armW, -halfL * 0.1, -halfW * 0.45, -halfL * 0.2);
    shape.lineTo(-potTopW, -halfL * 0.4);
  } else if (presetId === 'camera') {
    // Camera body with rounded edges, lens bulge and top housing
    const r = 6 + offsetMm;
    const topW = halfW * 0.6;
    shape.moveTo(-topW, halfL * 0.85);
    shape.lineTo(topW, halfL * 0.85);
    shape.lineTo(halfW - r, halfL * 0.65);
    shape.quadraticCurveTo(halfW, halfL * 0.65, halfW, halfL * 0.65 - r);
    shape.lineTo(halfW, -halfL * 0.85 + r);
    shape.quadraticCurveTo(halfW, -halfL * 0.85, halfW - r, -halfL * 0.85);
    shape.lineTo(-halfW + r, -halfL * 0.85);
    shape.quadraticCurveTo(-halfW, -halfL * 0.85, -halfW, -halfL * 0.85 + r);
    shape.lineTo(-halfW, halfL * 0.65 - r);
    shape.quadraticCurveTo(-halfW, halfL * 0.65, -halfW + r, halfL * 0.65);
    shape.lineTo(-topW, halfL * 0.85);
  } else {
    // Smooth custom contour
    return createRoundedRectShape(width + offsetMm * 2, length, 8 + offsetMm);
  }

  return shape;
}

// Build Three.js 3D meshes for the Opener
export function buildOpener3DModel(project: OpenerProject): ModelBuildResult {
  const group = new THREE.Group();
  const layerMeshes: { layer: ColorLayer; mesh: THREE.Mesh }[] = [];

  const { body, technical, keychain, slot, art } = project;
  const length = technical.bodyLength;
  const height = technical.bodyHeight; // e.g. 6.5mm
  const width = technical.bodyWidth || 34; // standard keychain width in mm
  const cornerR = technical.cornerRadius;

  // 1. Create Base Body Shape
  let bodyShape: THREE.Shape;
  if (body.shape === 'paddle') {
    bodyShape = createPaddleShape(length, width, cornerR);
  } else if (body.shape === 'medallion') {
    bodyShape = createRoundedRectShape(width, length, width / 2);
  } else {
    bodyShape = createArtSilhouetteShape(length, width, body.silhouetteOffset, art.activePresetId);
  }

  // If keychain is "through_hole", cut the hole into the body shape
  if (keychain.type === 'through_hole') {
    const holeRadius = keychain.holeDiameter / 2;
    let hx = keychain.offsetX;
    let hy = (length / 2 - 8) + keychain.offsetY;
    if (keychain.position === 'bottom') hy = (-length / 2 + 8) + keychain.offsetY;
    if (keychain.position === 'left') { hx = (-width / 2 + 6) + keychain.offsetX; hy = keychain.offsetY; }
    if (keychain.position === 'right') { hx = (width / 2 - 6) + keychain.offsetX; hy = keychain.offsetY; }

    const holePath = new THREE.Path();
    holePath.absarc(hx, hy, holeRadius, 0, Math.PI * 2, true);
    bodyShape.holes.push(holePath);
  }

  // Body Extrusion Settings
  const extrudeSettings: THREE.ExtrudeGeometryOptions = {
    steps: 1,
    depth: height,
    bevelEnabled: true,
    bevelThickness: 0.6,
    bevelSize: 0.6,
    bevelOffset: -0.2,
    bevelSegments: 3
  };

  const bodyGeometry = new THREE.ExtrudeGeometry(bodyShape, extrudeSettings);
  bodyGeometry.center();

  // Shift geometry so base is at Z = 0
  bodyGeometry.computeBoundingBox();
  let totalBodyHeight = height + 1.2;
  if (bodyGeometry.boundingBox) {
    const minZ = bodyGeometry.boundingBox.min.z;
    bodyGeometry.translate(0, 0, -minZ);
    bodyGeometry.computeBoundingBox();
    if (bodyGeometry.boundingBox) {
      totalBodyHeight = bodyGeometry.boundingBox.max.z - bodyGeometry.boundingBox.min.z;
    }
  }

  // 2. Compute Opener Inward Chamfer Slot Position & Orientation
  // The opener MUST be opposite to the ring ("ao contrário da argola") when oppositeToRing is active
  const effectiveAngle = getSlotEffectiveAngle(slot, keychain);
  const slotAngleRad = (effectiveAngle * Math.PI) / 180;
  const slotW = slot.width; // 16mm
  const slotD = slot.depth; // 23mm
  const slotH = Math.min(slot.height, Math.max(2.0, totalBodyHeight - 1.6)); // keep strong top/bottom floors
  const chamferDepth = slot.chamferDepth ?? 2.2;
  const chamferAngle = slot.chamferAngle ?? 45;
  const chamferType = slot.chamferType ?? 'inward_hook';
  const lipBevel = slot.lipBevel ?? 1.6;

  // Perimeter position: outer edge mouth opens to exterior and cuts INWARD into the piece
  const slotX = Math.sin(slotAngleRad) * (width * 0.49);
  const slotY = -Math.cos(slotAngleRad) * (length * 0.49);
  const slotZ = Math.max(0.8, (totalBodyHeight - slotH) / 2);

  // 3. Cut inward chamfer into the body piece using CSG Boolean Subtraction ("chanfro pra dentro da peça")
  const cutterGeo = createInwardChamferCutterGeometry(
    slotW,
    slotD,
    slotH,
    chamferDepth,
    lipBevel,
    chamferAngle,
    chamferType
  );
  const mouthLeadGeo = createMouthLeadInChamferGeometry(
    slotW,
    slotH,
    chamferDepth,
    chamferAngle
  );

  let finalBodyGeometry: THREE.BufferGeometry = bodyGeometry;
  try {
    const evaluator = new Evaluator();
    evaluator.useGroups = false;

    const bodyBrush = new Brush(bodyGeometry);
    bodyBrush.updateMatrixWorld(true);

    const cutterBrush = new Brush(cutterGeo);
    cutterBrush.position.set(slotX, slotY, slotZ);
    cutterBrush.rotation.set(0, 0, slotAngleRad);
    cutterBrush.updateMatrixWorld(true);

    let evaluated = evaluator.evaluate(bodyBrush, cutterBrush, SUBTRACTION);

    // Second pass: flared inward lead-in chamfer at the outer mouth edge
    const mouthBrush = new Brush(mouthLeadGeo);
    mouthBrush.position.set(slotX, slotY, slotZ);
    mouthBrush.rotation.set(0, 0, slotAngleRad);
    mouthBrush.updateMatrixWorld(true);

    evaluated = evaluator.evaluate(evaluated, mouthBrush, SUBTRACTION);

    if (evaluated && evaluated.geometry && evaluated.geometry.attributes.position.count > 0) {
      finalBodyGeometry = evaluated.geometry;
      finalBodyGeometry.computeVertexNormals();
      bodyGeometry.dispose();
    }
  } catch (err) {
    console.warn('CSG subtraction on body geometry bypassed:', err);
  } finally {
    mouthLeadGeo.dispose();
  }

  const bodyMaterial = new THREE.MeshStandardMaterial({
    color: new THREE.Color(body.bodyColor),
    roughness: 0.45,
    metalness: 0.08
  });

  const bodyMesh = new THREE.Mesh(finalBodyGeometry, bodyMaterial);
  bodyMesh.name = 'body_opener_mesh';
  bodyMesh.castShadow = true;
  bodyMesh.receiveShadow = true;
  group.add(bodyMesh);

  // 4. Keychain External Ring (if selected)
  let keychainMesh: THREE.Mesh | undefined;
  if (keychain.type === 'external_ring') {
    const outerR = keychain.outerDiameter / 2;
    const innerR = keychain.holeDiameter / 2;
    const ringShape = new THREE.Shape();
    ringShape.absarc(0, 0, outerR, 0, Math.PI * 2, false);
    const ringHole = new THREE.Path();
    ringHole.absarc(0, 0, innerR, 0, Math.PI * 2, true);
    ringShape.holes.push(ringHole);

    // Z thickness of ring (default 3.8mm, locked to Z=0 bed)
    const ringZ = keychain.ringHeightZ;
    const ringGeo = new THREE.ExtrudeGeometry(ringShape, {
      steps: 1,
      depth: ringZ,
      bevelEnabled: true,
      bevelThickness: 0.4,
      bevelSize: 0.4,
      bevelSegments: 2
    });
    ringGeo.center();

    // Align Z base to 0.0 mm
    ringGeo.computeBoundingBox();
    if (ringGeo.boundingBox) {
      ringGeo.translate(0, 0, -ringGeo.boundingBox.min.z);
    }

    // Determine position
    let rx = keychain.offsetX;
    let ry = (length / 2 + outerR * 0.65) + keychain.offsetY;
    if (keychain.position === 'bottom') ry = (-length / 2 - outerR * 0.65) + keychain.offsetY;
    if (keychain.position === 'left') { rx = (-width / 2 - outerR * 0.65) + keychain.offsetX; ry = keychain.offsetY; }
    if (keychain.position === 'right') { rx = (width / 2 + outerR * 0.65) + keychain.offsetX; ry = keychain.offsetY; }

    const ringMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color(body.bodyColor),
      roughness: 0.45,
      metalness: 0.08
    });

    keychainMesh = new THREE.Mesh(ringGeo, ringMat);
    keychainMesh.name = 'keychain_ring_mesh';
    keychainMesh.position.set(rx, ry, 0);
    keychainMesh.castShadow = true;
    keychainMesh.receiveShadow = true;
    group.add(keychainMesh);
  }

  // 5. Hidden Slot Reference Helper (never exported to STL/3MF)
  const slotGroup = new THREE.Group();
  slotGroup.name = 'slot_helper_group';
  slotGroup.position.set(slotX, slotY, slotZ);
  slotGroup.rotation.z = slotAngleRad;

  const guideMat = new THREE.MeshStandardMaterial({
    color: 0xF59E0B,
    roughness: 0.35,
    metalness: 0.3,
    transparent: true,
    opacity: 0.25,
    depthWrite: false
  });
  const slotMesh = new THREE.Mesh(cutterGeo, guideMat);
  slotMesh.name = 'slot_cutter_helper';
  slotMesh.userData.isHelper = true;
  slotMesh.visible = false; // The cut is physically carved inside bodyMesh; keep invisible helper for inspection
  slotGroup.add(slotMesh);

  group.add(slotGroup);

  // 4. Multi-color Artwork Layers
  if (art.hasArt && art.layers && art.layers.length > 0) {
    const reliefH = art.reliefHeight; // e.g. 1.5mm
    const baseZ = height; // top surface of body

    art.layers.forEach((layer, idx) => {
      if (!layer.enabled) return;

      const layerColor = new THREE.Color(layer.color);
      const layerMat = new THREE.MeshStandardMaterial({
        color: layerColor,
        roughness: 0.4,
        metalness: 0.05
      });

      // Generate decorative embossed geometric features corresponding to layers
      let layerZ = baseZ;
      let depth = reliefH;

      if (layer.mode === 'flush') {
        layerZ = baseZ - 0.4;
        depth = 0.4;
      } else if (layer.mode === 'deboss') {
        layerZ = baseZ - 0.8;
        depth = 0.8;
      }

      // Procedural artistic elements based on preset or custom layer
      const layerGroup = new THREE.Group();
      const scale = (width * 0.65) / 100;

      if (art.activePresetId === 'cactus') {
        if (idx === 0) {
          // Green cactus body & arms
          const cGeo = new THREE.CylinderGeometry(width * 0.22, width * 0.26, length * 0.42, 16);
          const cMesh = new THREE.Mesh(cGeo, layerMat);
          cMesh.rotation.x = Math.PI / 2;
          cMesh.position.set(0, length * 0.05, layerZ + depth / 2);
          layerGroup.add(cMesh);

          // Cactus arms
          const armGeo = new THREE.TorusGeometry(width * 0.18, width * 0.065, 8, 16, Math.PI);
          const armMesh = new THREE.Mesh(armGeo, layerMat);
          armMesh.position.set(0, length * 0.08, layerZ + depth / 2);
          layerGroup.add(armMesh);
        } else if (idx === 1) {
          // Pink pot
          const potGeo = new THREE.CylinderGeometry(width * 0.32, width * 0.26, length * 0.25, 16);
          const potMesh = new THREE.Mesh(potGeo, layerMat);
          potMesh.rotation.x = Math.PI / 2;
          potMesh.position.set(0, -length * 0.24, layerZ + depth / 2);
          layerGroup.add(potMesh);
        } else if (idx === 2) {
          // Red flower
          const flGeo = new THREE.SphereGeometry(width * 0.1, 12, 12);
          const flMesh = new THREE.Mesh(flGeo, layerMat);
          flMesh.position.set(0, length * 0.3, layerZ + depth / 2);
          layerGroup.add(flMesh);
        } else {
          // Eyes & spines
          const eyeGeo = new THREE.SphereGeometry(width * 0.035, 8, 8);
          const leftEye = new THREE.Mesh(eyeGeo, layerMat);
          leftEye.position.set(-width * 0.1, length * 0.1, layerZ + depth);
          const rightEye = new THREE.Mesh(eyeGeo, layerMat);
          rightEye.position.set(width * 0.1, length * 0.1, layerZ + depth);
          layerGroup.add(leftEye, rightEye);
        }
      } else if (art.activePresetId === 'camera') {
        if (idx === 0) {
          // Dark camera body
          const cGeo = new THREE.BoxGeometry(width * 0.8, length * 0.48, depth);
          const cMesh = new THREE.Mesh(cGeo, layerMat);
          cMesh.position.set(0, 0, layerZ + depth / 2);
          layerGroup.add(cMesh);
        } else if (idx === 1) {
          // Golden lens ring
          const ringGeo = new THREE.CylinderGeometry(width * 0.28, width * 0.28, depth * 1.3, 24);
          const ringMesh = new THREE.Mesh(ringGeo, layerMat);
          ringMesh.rotation.x = Math.PI / 2;
          ringMesh.position.set(0, 0, layerZ + depth * 0.65);
          layerGroup.add(ringMesh);
        } else if (idx === 2) {
          // Lens glass
          const glassGeo = new THREE.CylinderGeometry(width * 0.18, width * 0.18, depth * 1.5, 20);
          const glassMesh = new THREE.Mesh(glassGeo, layerMat);
          glassMesh.rotation.x = Math.PI / 2;
          glassMesh.position.set(0, 0, layerZ + depth * 0.75);
          layerGroup.add(glassMesh);
        } else {
          // Flash & shutter
          const shGeo = new THREE.BoxGeometry(width * 0.16, length * 0.08, depth * 1.2);
          const shMesh = new THREE.Mesh(shGeo, layerMat);
          shMesh.position.set(-width * 0.22, length * 0.28, layerZ + depth * 0.6);
          layerGroup.add(shMesh);
        }
      } else {
        // Generic custom layer / uploaded artwork: concentric relief contour badges
        const rSize = (width * (0.68 - idx * 0.12)) / 2;
        const circGeo = new THREE.CylinderGeometry(rSize, rSize, depth, 24);
        const circMesh = new THREE.Mesh(circGeo, layerMat);
        circMesh.rotation.x = Math.PI / 2;
        circMesh.position.set(0, length * 0.08 - idx * 4, layerZ + depth / 2);
        layerGroup.add(circMesh);
      }

      layerGroup.castShadow = true;
      group.add(layerGroup);
      layerMeshes.push({ layer, mesh: layerGroup as unknown as THREE.Mesh });
    });
  }

  return {
    group,
    bodyMesh,
    keychainMesh,
    layerMeshes,
    slotCutoutHelper: slotMesh
  };
}
