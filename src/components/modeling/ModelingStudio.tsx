import React, { useState, useRef, useEffect } from 'react';
import * as THREE from 'three';
import {
  Box as BoxIcon,
  Layers,
  Sparkles,
  Scissors,
  Plus,
  Trash2,
  Copy,
  Eye,
  EyeOff,
  Lock,
  Unlock,
  Download,
  RotateCcw,
  Maximize2,
  Compass,
  FileCode,
  Check,
  AlertCircle,
  Minimize2,
  ArrowDownToLine,
  Sliders,
  Beer,
  ArrowLeft,
  ExternalLink,
  MousePointerClick,
  MousePointer,
  ArrowUpRight,
  MoveUp,
  X,
  Magnet
} from 'lucide-react';
import {
  ModelingObject,
  ModelingPrimitiveType,
  BooleanOp,
  TransformMode,
  ViewportShadingMode,
  OrthoCameraView,
  ExtrudeShapeType
} from '../../types/modeling';
import {
  buildGeometryForObject,
  createMeshFromObject,
  executeBooleanCSG,
  calculateObjectMetrics,
  storeGeometryInCache
} from '../../utils/modelingEngine';
import { exportMeshesToSTL, exportMeshesToOBJ, triggerDownload } from '../../utils/exporters';
import { ExtrudeModal } from './ExtrudeModal';
import { ManualExtrudeHUD } from './ManualExtrudeHUD';
import {
  extractFaceAndEdgeInfo,
  SelectedFaceInfo,
  SelectedEdgeInfo,
  ManualExtrudeOptions,
  ExtrudeTargetType,
  createExtrudedMesh,
  createEdgeExtrudeMesh,
  applyManualFaceExtrude,
  DEFAULT_SNAP_SETTINGS
} from '../../utils/manualExtrude';
import { OpenerProject } from '../../types';

interface ModelingStudioProps {
  project: OpenerProject;
  onUpdateProject?: (updated: OpenerProject) => void;
  onSwitchToOpenerStudio?: () => void;
}

// Preset filament colors for realistic 3D print visualization
const FILAMENT_SWATCHES = [
  { name: 'Verde Esmeralda', hex: '#10B981' },
  { name: 'Preto Fosco (PLA)', hex: '#1E293B' },
  { name: 'Branco Puro', hex: '#F8FAFC' },
  { name: 'Prata Alumínio', hex: '#94A3B8' },
  { name: 'Dourado Silk', hex: '#F59E0B' },
  { name: 'Laranja Neon', hex: '#F97316' },
  { name: 'Vermelho Intenso', hex: '#EF4444' },
  { name: 'Azul Elétrico', hex: '#3B82F6' },
  { name: 'Roxo Royal', hex: '#8B5CF6' }
];

export const ModelingStudio: React.FC<ModelingStudioProps> = ({
  project,
  onUpdateProject,
  onSwitchToOpenerStudio
}) => {
  // Canvas and Scene Refs
  const containerRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const sceneRef = useRef<THREE.Scene | null>(null);
  const cameraRef = useRef<THREE.PerspectiveCamera | null>(null);
  const rendererRef = useRef<THREE.WebGLRenderer | null>(null);
  const objectsGroupRef = useRef<THREE.Group | null>(null);
  const selectionHelperRef = useRef<THREE.BoxHelper | null>(null);
  const gridHelperRef = useRef<THREE.GridHelper | null>(null);

  // Orbit state
  const isDraggingRef = useRef(false);
  const isPanningRef = useRef(false);
  const prevMousePosRef = useRef({ x: 0, y: 0 });
  const orbitAngleRef = useRef({ theta: 0.65, phi: 0.95, radius: 160 });
  const orbitTargetRef = useRef(new THREE.Vector3(0, 0, 8));

  // Studio State
  const [objects, setObjects] = useState<ModelingObject[]>([
    {
      id: 'base-body',
      name: 'Corpo_Base_Chaveiro',
      type: 'box',
      color: '#10B981',
      visible: true,
      locked: false,
      position: [0, 0, 3.25],
      rotation: [0, 0, 0],
      scale: [1, 1, 1],
      dimensions: { width: 66, depth: 32, height: 6.5 }
    },
    {
      id: 'cutter-slot',
      name: 'Fenda_Lacre_16x23mm',
      type: 'can_slot',
      color: '#F59E0B',
      visible: true,
      locked: false,
      position: [18, 0, 3.25],
      rotation: [0, 0, 0],
      scale: [1, 1, 1],
      dimensions: { width: 16, depth: 23, height: 4.0 }
    },
    {
      id: 'keychain-hole',
      name: 'Furo_Argola_4mm',
      type: 'cylinder',
      color: '#3B82F6',
      visible: true,
      locked: false,
      position: [-24, 0, 3.25],
      rotation: [0, 0, 0],
      scale: [1, 1, 1],
      dimensions: { width: 4.2, depth: 4.2, height: 8.0, radius: 2.1, segments: 32 }
    }
  ]);

  const [selectedId, setSelectedId] = useState<string>('base-body');
  const [booleanTargetId, setBooleanTargetId] = useState<string>('base-body');
  const [booleanToolId, setBooleanToolId] = useState<string>('cutter-slot');
  const [deleteCutterAfterOp, setDeleteCutterAfterOp] = useState<boolean>(true);

  // Viewport Settings
  const [transformMode, setTransformMode] = useState<TransformMode>('translate');
  const [shadingMode, setShadingMode] = useState<ViewportShadingMode>('solid');
  const [cameraView, setCameraView] = useState<OrthoCameraView>('isometric');
  const [autoRotate, setAutoRotate] = useState<boolean>(false);
  const autoRotateRef = useRef(autoRotate);
  useEffect(() => {
    autoRotateRef.current = autoRotate;
  }, [autoRotate]);
  const [showGrid, setShowGrid] = useState<boolean>(true);
  const [snapGrid, setSnapGrid] = useState<number>(1); // 0, 1mm, 5mm

  // Modals & Feedback
  const [isExtrudeModalOpen, setIsExtrudeModalOpen] = useState<boolean>(false);
  const [csgMessage, setCsgMessage] = useState<{ text: string; type: 'success' | 'error' } | null>(null);
  const [isExporting, setIsExporting] = useState<boolean>(false);

  // Manual Face / Edge Extrude States
  const [isManualExtrudeMode, setIsManualExtrudeMode] = useState<boolean>(false);
  const [extrudeTargetType, setExtrudeTargetType] = useState<ExtrudeTargetType>('face');
  const [selectedExtrudeFace, setSelectedExtrudeFace] = useState<SelectedFaceInfo | null>(null);
  const [selectedExtrudeEdge, setSelectedExtrudeEdge] = useState<SelectedEdgeInfo | null>(null);
  const [extrudeOptions, setExtrudeOptions] = useState<ManualExtrudeOptions>({
    distance: 5.0,
    operation: 'join',
    profileShape: 'face_bounds',
    insetFactor: 1.0,
    snapSettings: DEFAULT_SNAP_SETTINGS
  });

  const mouseDownPosRef = useRef({ x: 0, y: 0 });
  const hoveredFaceRef = useRef<SelectedFaceInfo | null>(null);
  const hoveredEdgeRef = useRef<SelectedEdgeInfo | null>(null);
  const faceHighlightGroupRef = useRef<THREE.Group | null>(null);
  const extrudePreviewGroupRef = useRef<THREE.Group | null>(null);
  const objectsMapRef = useRef<Map<string, ModelingObject>>(new Map());

  // Keep objectsMapRef synchronized for raycaster lookups
  useEffect(() => {
    const map = new Map<string, ModelingObject>();
    objects.forEach(o => map.set(o.id, o));
    objectsMapRef.current = map;
  }, [objects]);

  // Active Selected Object
  const selectedObject = objects.find(o => o.id === selectedId) || objects[0] || null;

  // 1. Initialize Three.js Viewport
  useEffect(() => {
    if (!canvasRef.current || !containerRef.current) return;

    const width = containerRef.current.clientWidth;
    const height = containerRef.current.clientHeight;

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x0a0f1d);
    sceneRef.current = scene;

    const camera = new THREE.PerspectiveCamera(40, width / height, 0.1, 1000);
    cameraRef.current = camera;

    const renderer = new THREE.WebGLRenderer({
      canvas: canvasRef.current,
      antialias: true,
      powerPreference: 'high-performance'
    });
    renderer.setSize(width, height);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    rendererRef.current = renderer;

    // Lighting (Studio Blender Style 3-Point Light + Hemisphere)
    const hemiLight = new THREE.HemisphereLight(0xffffff, 0x1e293b, 0.7);
    scene.add(hemiLight);

    const keyLight = new THREE.DirectionalLight(0xffffff, 1.2);
    keyLight.position.set(60, 80, 100);
    keyLight.castShadow = true;
    keyLight.shadow.mapSize.width = 2048;
    keyLight.shadow.mapSize.height = 2048;
    scene.add(keyLight);

    const fillLight = new THREE.DirectionalLight(0x94a3b8, 0.6);
    fillLight.position.set(-60, -60, 80);
    scene.add(fillLight);

    const backLight = new THREE.DirectionalLight(0x38bdf8, 0.4);
    backLight.position.set(0, -80, -30);
    scene.add(backLight);

    // 3D Print Bed Grid
    const gridHelper = new THREE.GridHelper(220, 44, 0x10B981, 0x334155);
    gridHelper.rotation.x = Math.PI / 2;
    gridHelper.position.z = 0;
    scene.add(gridHelper);
    gridHelperRef.current = gridHelper;

    // Axis Helper (X=Red, Y=Green, Z=Blue)
    const axesHelper = new THREE.AxesHelper(30);
    axesHelper.position.set(-95, -95, 0.1);
    scene.add(axesHelper);

    // Objects group
    const objectsGroup = new THREE.Group();
    scene.add(objectsGroup);
    objectsGroupRef.current = objectsGroup;

    // Selection helper
    const selectionBox = new THREE.BoxHelper(new THREE.Mesh(), 0x38BDF8);
    selectionBox.visible = false;
    scene.add(selectionBox);
    selectionHelperRef.current = selectionBox;

    // Face / Edge interactive highlight group (raycast hover)
    const faceHighlightGroup = new THREE.Group();
    scene.add(faceHighlightGroup);
    faceHighlightGroupRef.current = faceHighlightGroup;

    // Extrude dynamic real-time preview group
    const extrudePreviewGroup = new THREE.Group();
    scene.add(extrudePreviewGroup);
    extrudePreviewGroupRef.current = extrudePreviewGroup;

    // Animation loop
    let animationFrameId: number;
    const animate = () => {
      animationFrameId = requestAnimationFrame(animate);

      if (autoRotateRef.current) {
        orbitAngleRef.current.theta += 0.006;
      }

      // Update camera position from spherical angles
      const { theta, phi, radius } = orbitAngleRef.current;
      const target = orbitTargetRef.current;
      camera.position.x = target.x + radius * Math.sin(phi) * Math.sin(theta);
      camera.position.y = target.y + radius * Math.sin(phi) * Math.cos(theta);
      camera.position.z = target.z + radius * Math.cos(phi);
      camera.lookAt(target);

      renderer.render(scene, camera);
    };
    animate();

    // Resize observer
    const resizeObserver = new ResizeObserver(entries => {
      for (const entry of entries) {
        const { width: w, height: h } = entry.contentRect;
        if (w > 0 && h > 0) {
          camera.aspect = w / h;
          camera.updateProjectionMatrix();
          renderer.setSize(w, h);
        }
      }
    });
    resizeObserver.observe(containerRef.current);

    return () => {
      cancelAnimationFrame(animationFrameId);
      resizeObserver.disconnect();
      renderer.dispose();
    };
  }, []);

  // 2. Sync Shading Mode and Grid
  useEffect(() => {
    if (gridHelperRef.current) {
      gridHelperRef.current.visible = showGrid;
    }
  }, [showGrid]);

  // 3. Render Objects in Three.js Scene
  useEffect(() => {
    if (!objectsGroupRef.current || !sceneRef.current) return;
    const group = objectsGroupRef.current;

    // Clear previous meshes
    while (group.children.length > 0) {
      const child = group.children[0] as THREE.Mesh;
      group.remove(child);
      if (child.geometry) child.geometry.dispose();
      if (Array.isArray(child.material)) child.material.forEach(m => m.dispose());
      else if (child.material) child.material.dispose();
    }

    // Add each object
    objects.forEach(obj => {
      if (!obj.visible) return;

      const geometry = buildGeometryForObject(obj).clone();

      let material: THREE.Material;
      if (shadingMode === 'wireframe') {
        material = new THREE.MeshBasicMaterial({
          color: obj.color,
          wireframe: true
        });
      } else if (shadingMode === 'xray') {
        material = new THREE.MeshStandardMaterial({
          color: obj.color,
          transparent: true,
          opacity: 0.45,
          side: THREE.DoubleSide,
          depthWrite: false,
          metalness: 0.1,
          roughness: 0.3
        });
      } else {
        // Solid PBR
        material = new THREE.MeshStandardMaterial({
          color: new THREE.Color(obj.color),
          metalness: 0.15,
          roughness: 0.35,
          side: THREE.DoubleSide
        });
      }

      const mesh = new THREE.Mesh(geometry, material);
      mesh.name = obj.id;
      mesh.position.set(obj.position[0], obj.position[1], obj.position[2]);
      mesh.rotation.set(
        (obj.rotation[0] * Math.PI) / 180,
        (obj.rotation[1] * Math.PI) / 180,
        (obj.rotation[2] * Math.PI) / 180
      );
      mesh.scale.set(obj.scale[0], obj.scale[1], obj.scale[2]);
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      group.add(mesh);

      // If active, update selection helper
      if (obj.id === selectedId && selectionHelperRef.current) {
        mesh.updateMatrixWorld(true);
        selectionHelperRef.current.setFromObject(mesh);
        selectionHelperRef.current.visible = true;
      }
    });

    if (!selectedId && selectionHelperRef.current) {
      selectionHelperRef.current.visible = false;
    }
  }, [objects, selectedId, shadingMode]);

  // 4. Camera View Presets
  const setPresetCamera = (view: OrthoCameraView) => {
    setCameraView(view);
    setAutoRotate(false);
    if (view === 'isometric') {
      orbitAngleRef.current = { theta: 0.65, phi: 0.95, radius: 160 };
      orbitTargetRef.current.set(0, 0, 8);
    } else if (view === 'top') {
      orbitAngleRef.current = { theta: 0.0001, phi: 0.05, radius: 150 };
      orbitTargetRef.current.set(0, 0, 0);
    } else if (view === 'front') {
      orbitAngleRef.current = { theta: 0, phi: Math.PI / 2 - 0.02, radius: 150 };
      orbitTargetRef.current.set(0, 0, 8);
    } else if (view === 'right') {
      orbitAngleRef.current = { theta: Math.PI / 2, phi: Math.PI / 2 - 0.02, radius: 150 };
      orbitTargetRef.current.set(0, 0, 8);
    }
  };

  // Clear face/edge highlight visual
  const clearHighlightVisual = () => {
    if (!faceHighlightGroupRef.current) return;
    const group = faceHighlightGroupRef.current;
    while (group.children.length > 0) {
      const child = group.children[0] as THREE.Mesh;
      group.remove(child);
      if (child.geometry) child.geometry.dispose();
      if (child.material) {
        if (Array.isArray(child.material)) child.material.forEach(m => m.dispose());
        else child.material.dispose();
      }
    }
  };

  // Render 3D highlight over hovered face or edge
  const updateHighlightVisual = (
    face: SelectedFaceInfo,
    edge: SelectedEdgeInfo,
    mode: ExtrudeTargetType
  ) => {
    if (!faceHighlightGroupRef.current) return;
    clearHighlightVisual();
    const group = faceHighlightGroupRef.current;

    if (mode === 'face') {
      // 1. Translucent fill on the clicked triangle
      const geom = new THREE.BufferGeometry();
      const vertices = new Float32Array([
        face.triangleVertices[0].x, face.triangleVertices[0].y, face.triangleVertices[0].z,
        face.triangleVertices[1].x, face.triangleVertices[1].y, face.triangleVertices[1].z,
        face.triangleVertices[2].x, face.triangleVertices[2].y, face.triangleVertices[2].z
      ]);
      geom.setAttribute('position', new THREE.BufferAttribute(vertices, 3));
      geom.computeVertexNormals();

      const mat = new THREE.MeshBasicMaterial({
        color: 0x38bdf8,
        transparent: true,
        opacity: 0.55,
        depthTest: false,
        side: THREE.DoubleSide
      });
      const mesh = new THREE.Mesh(geom, mat);
      mesh.renderOrder = 999;
      group.add(mesh);

      // 2. Glowing wireframe outline of face
      const wireGeom = new THREE.BufferGeometry();
      const wirePoints = new Float32Array([
        face.triangleVertices[0].x, face.triangleVertices[0].y, face.triangleVertices[0].z,
        face.triangleVertices[1].x, face.triangleVertices[1].y, face.triangleVertices[1].z,
        face.triangleVertices[2].x, face.triangleVertices[2].y, face.triangleVertices[2].z,
        face.triangleVertices[0].x, face.triangleVertices[0].y, face.triangleVertices[0].z
      ]);
      wireGeom.setAttribute('position', new THREE.BufferAttribute(wirePoints, 3));
      const wireMat = new THREE.LineBasicMaterial({ color: 0x10b981, depthTest: false, linewidth: 2 });
      const wireLine = new THREE.Line(wireGeom, wireMat);
      wireLine.renderOrder = 1000;
      group.add(wireLine);

      // 3. Arrow pointing along the normal
      const arrow = new THREE.ArrowHelper(face.normal, face.center, 12, 0x10b981, 3, 2);
      arrow.renderOrder = 1001;
      group.add(arrow);

      // 4. Magnetic Snapping Visual Indicator (Reticle + Crosshairs + Attraction Line)
      if (face.snapTarget) {
        const snapPos = face.snapTarget.position;
        const snapColor =
          face.snapTarget.type === 'center'
            ? 0xf59e0b // Amber gold for face center
            : face.snapTarget.type === 'vertex'
            ? 0x38bdf8 // Cyan for vertex
            : face.snapTarget.type === 'midpoint'
            ? 0xa855f7 // Purple for edge midpoint
            : 0x10b981; // Emerald for grid

        // Dotted attraction line from raycast cursor point to magnetic target
        const attractGeom = new THREE.BufferGeometry().setFromPoints([face.point, snapPos]);
        const attractMat = new THREE.LineDashedMaterial({
          color: snapColor,
          dashSize: 1.2,
          gapSize: 0.8,
          depthTest: false,
          linewidth: 2
        });
        const attractLine = new THREE.Line(attractGeom, attractMat);
        attractLine.computeLineDistances();
        attractLine.renderOrder = 1005;
        group.add(attractLine);

        // Concentric target ring at snap position oriented along face normal
        const ringGeom = new THREE.RingGeometry(1.2, 1.8, 32);
        const ringMat = new THREE.MeshBasicMaterial({
          color: snapColor,
          side: THREE.DoubleSide,
          depthTest: false
        });
        const ringMesh = new THREE.Mesh(ringGeom, ringMat);
        ringMesh.position.copy(snapPos);
        ringMesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), face.normal);
        ringMesh.renderOrder = 1006;
        group.add(ringMesh);

        // Crosshairs reticle (+ shape)
        const crossSize = 2.8;
        const crossGeom = new THREE.BufferGeometry().setFromPoints([
          new THREE.Vector3(-crossSize, 0, 0),
          new THREE.Vector3(crossSize, 0, 0),
          new THREE.Vector3(0, -crossSize, 0),
          new THREE.Vector3(0, crossSize, 0)
        ]);
        const crossMat = new THREE.LineBasicMaterial({
          color: 0xffffff,
          depthTest: false,
          linewidth: 2
        });
        const crossLines = new THREE.LineSegments(crossGeom, crossMat);
        crossLines.position.copy(snapPos);
        crossLines.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), face.normal);
        crossLines.renderOrder = 1007;
        group.add(crossLines);

        // Center beacon dot
        const beaconGeom = new THREE.SphereGeometry(0.8, 12, 12);
        const beaconMat = new THREE.MeshBasicMaterial({ color: snapColor, depthTest: false });
        const beacon = new THREE.Mesh(beaconGeom, beaconMat);
        beacon.position.copy(snapPos);
        beacon.renderOrder = 1008;
        group.add(beacon);
      }
    } else {
      // Edge mode: glowing line along edge
      const lineGeom = new THREE.BufferGeometry();
      const linePoints = new Float32Array([
        edge.v1.x, edge.v1.y, edge.v1.z,
        edge.v2.x, edge.v2.y, edge.v2.z
      ]);
      lineGeom.setAttribute('position', new THREE.BufferAttribute(linePoints, 3));
      const lineMat = new THREE.LineBasicMaterial({ color: 0xf59e0b, depthTest: false, linewidth: 4 });
      const line = new THREE.Line(lineGeom, lineMat);
      line.renderOrder = 1000;
      group.add(line);

      // Midpoint sphere marker
      const sphereGeom = new THREE.SphereGeometry(1.2, 8, 8);
      const sphereMat = new THREE.MeshBasicMaterial({ color: 0xf59e0b, depthTest: false });
      const sphere = new THREE.Mesh(sphereGeom, sphereMat);
      sphere.position.copy(edge.midpoint);
      sphere.renderOrder = 1001;
      group.add(sphere);

      // Magnetic Reticle for Edge
      if (edge.snapTarget) {
        const snapPos = edge.snapTarget.position;
        const snapColor = edge.snapTarget.type === 'midpoint' ? 0xf59e0b : 0x38bdf8;
        const beaconGeom = new THREE.SphereGeometry(1.5, 12, 12);
        const beaconMat = new THREE.MeshBasicMaterial({ color: snapColor, depthTest: false });
        const beacon = new THREE.Mesh(beaconGeom, beaconMat);
        beacon.position.copy(snapPos);
        beacon.renderOrder = 1005;
        group.add(beacon);

        const ringGeom = new THREE.RingGeometry(1.8, 2.5, 24);
        const ringMat = new THREE.MeshBasicMaterial({ color: 0xffffff, side: THREE.DoubleSide, depthTest: false });
        const ringMesh = new THREE.Mesh(ringGeom, ringMat);
        ringMesh.position.copy(snapPos);
        ringMesh.renderOrder = 1006;
        group.add(ringMesh);
      }
    }
  };

  // Sync real-time Extrude 3D Preview Mesh
  useEffect(() => {
    if (!extrudePreviewGroupRef.current) return;
    const group = extrudePreviewGroupRef.current;
    while (group.children.length > 0) {
      const child = group.children[0] as THREE.Mesh;
      group.remove(child);
      if (child.geometry) child.geometry.dispose();
      if (child.material) {
        if (Array.isArray(child.material)) child.material.forEach(m => m.dispose());
        else child.material.dispose();
      }
    }

    if (selectedExtrudeFace) {
      const color =
        extrudeOptions.operation === 'cut'
          ? '#EF4444'
          : extrudeOptions.operation === 'new_solid'
          ? '#38BDF8'
          : '#10B981';
      const previewMesh = createExtrudedMesh(selectedExtrudeFace, extrudeOptions, color, 0.75);
      group.add(previewMesh);
    } else if (selectedExtrudeEdge) {
      const previewMesh = createEdgeExtrudeMesh(selectedExtrudeEdge, extrudeOptions.distance, 4, '#F59E0B');
      group.add(previewMesh);
    }
  }, [selectedExtrudeFace, selectedExtrudeEdge, extrudeOptions]);

  // Keyboard Shortcuts (E to toggle extrude, Enter to confirm, Esc to cancel)
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      // Ignore if user is typing in an input or textarea
      const activeTag = document.activeElement?.tagName?.toLowerCase();
      if (activeTag === 'input' || activeTag === 'textarea' || activeTag === 'select') {
        return;
      }

      if (e.key === 'e' || e.key === 'E') {
        e.preventDefault();
        setIsManualExtrudeMode(prev => {
          const next = !prev;
          if (next) {
            setCsgMessage({
              text: 'Modo Extrusão Ativo: Clique em qualquer Face ou Aresta para extrudar!',
              type: 'success'
            });
            setTimeout(() => setCsgMessage(null), 3500);
          } else {
            setSelectedExtrudeFace(null);
            setSelectedExtrudeEdge(null);
            clearHighlightVisual();
          }
          return next;
        });
      } else if (e.key === 's' || e.key === 'S') {
        e.preventDefault();
        setExtrudeOptions(prev => {
          const currentSnap = prev.snapSettings || DEFAULT_SNAP_SETTINGS;
          const nextEnabled = !currentSnap.enabled;
          setCsgMessage({
            text: nextEnabled
              ? 'Atração Magnética (Snapping): ATIVADA'
              : 'Atração Magnética (Snapping): DESATIVADA',
            type: 'success'
          });
          setTimeout(() => setCsgMessage(null), 2500);
          return {
            ...prev,
            snapSettings: {
              ...currentSnap,
              enabled: nextEnabled
            }
          };
        });
      } else if (e.key === 'Enter') {
        if (selectedExtrudeFace || selectedExtrudeEdge) {
          e.preventDefault();
          handleConfirmManualExtrude();
        }
      } else if (e.key === 'Escape') {
        if (selectedExtrudeFace || selectedExtrudeEdge) {
          e.preventDefault();
          setSelectedExtrudeFace(null);
          setSelectedExtrudeEdge(null);
        } else if (isManualExtrudeMode) {
          e.preventDefault();
          setIsManualExtrudeMode(false);
          clearHighlightVisual();
        }
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [selectedExtrudeFace, selectedExtrudeEdge, isManualExtrudeMode, extrudeOptions]);

  // Mouse drag handlers for Orbit & Pan
  const handleMouseDown = (e: React.MouseEvent) => {
    mouseDownPosRef.current = { x: e.clientX, y: e.clientY };
    if (e.button === 0) {
      isDraggingRef.current = true;
      isPanningRef.current = false;
    } else if (e.button === 1 || e.button === 2 || (e.button === 0 && e.shiftKey)) {
      isPanningRef.current = true;
      isDraggingRef.current = false;
    }
    prevMousePosRef.current = { x: e.clientX, y: e.clientY };
  };

  const handleMouseMove = (e: React.MouseEvent) => {
    const deltaX = e.clientX - prevMousePosRef.current.x;
    const deltaY = e.clientY - prevMousePosRef.current.y;
    prevMousePosRef.current = { x: e.clientX, y: e.clientY };

    if (isDraggingRef.current) {
      orbitAngleRef.current.theta -= deltaX * 0.008;
      orbitAngleRef.current.phi = Math.max(0.05, Math.min(Math.PI - 0.05, orbitAngleRef.current.phi + deltaY * 0.008));
      return;
    } else if (isPanningRef.current) {
      const panSpeed = 0.12 * (orbitAngleRef.current.radius / 100);
      const theta = orbitAngleRef.current.theta;
      orbitTargetRef.current.x += (-deltaX * Math.cos(theta) - deltaY * Math.sin(theta)) * panSpeed;
      orbitTargetRef.current.y += (deltaX * Math.sin(theta) - deltaY * Math.cos(theta)) * panSpeed;
      return;
    }

    // Hover detection when in manual extrude mode or interactive inspection
    if (isManualExtrudeMode && canvasRef.current && cameraRef.current && objectsGroupRef.current) {
      const rect = canvasRef.current.getBoundingClientRect();
      const mouseX = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      const mouseY = -((e.clientY - rect.top) / rect.height) * 2 + 1;

      const raycaster = new THREE.Raycaster();
      raycaster.setFromCamera(new THREE.Vector2(mouseX, mouseY), cameraRef.current);

      const intersects = raycaster.intersectObjects(objectsGroupRef.current.children, true);
      if (intersects.length > 0 && objectsMapRef.current) {
        const hit = intersects[0];
        const extracted = extractFaceAndEdgeInfo(hit, objectsMapRef.current, extrudeOptions.snapSettings);
        if (extracted) {
          hoveredFaceRef.current = extracted.face;
          hoveredEdgeRef.current = extracted.edge;
          updateHighlightVisual(extracted.face, extracted.edge, extrudeTargetType);
          return;
        }
      }

      // No intersection
      hoveredFaceRef.current = null;
      hoveredEdgeRef.current = null;
      clearHighlightVisual();
    }
  };

  const handleMouseUp = (e: React.MouseEvent) => {
    isDraggingRef.current = false;
    isPanningRef.current = false;

    // Check if it was a distinct click (movement < 6px)
    const moveDist = Math.hypot(
      e.clientX - mouseDownPosRef.current.x,
      e.clientY - mouseDownPosRef.current.y
    );

    if (moveDist < 6) {
      if (isManualExtrudeMode) {
        if (extrudeTargetType === 'face' && hoveredFaceRef.current) {
          setSelectedExtrudeFace(hoveredFaceRef.current);
          setSelectedExtrudeEdge(null);
          setSelectedId(hoveredFaceRef.current.objectId);
          clearHighlightVisual();
        } else if (extrudeTargetType === 'edge' && hoveredEdgeRef.current) {
          setSelectedExtrudeEdge(hoveredEdgeRef.current);
          setSelectedExtrudeFace(null);
          setSelectedId(hoveredEdgeRef.current.objectId);
          clearHighlightVisual();
        }
      } else {
        // Standard object selection via click
        if (canvasRef.current && cameraRef.current && objectsGroupRef.current) {
          const rect = canvasRef.current.getBoundingClientRect();
          const mouseX = ((e.clientX - rect.left) / rect.width) * 2 - 1;
          const mouseY = -((e.clientY - rect.top) / rect.height) * 2 + 1;

          const raycaster = new THREE.Raycaster();
          raycaster.setFromCamera(new THREE.Vector2(mouseX, mouseY), cameraRef.current);
          const intersects = raycaster.intersectObjects(objectsGroupRef.current.children, true);
          if (intersects.length > 0) {
            const hitObjectId = intersects[0].object.name;
            if (hitObjectId) {
              setSelectedId(hitObjectId);
            }
          }
        }
      }
    }
  };

  const handleWheel = (e: React.WheelEvent) => {
    orbitAngleRef.current.radius = Math.max(25, Math.min(350, orbitAngleRef.current.radius + e.deltaY * 0.12));
  };

  // Confirm manual extrude on face or edge
  const handleConfirmManualExtrude = () => {
    if (!selectedExtrudeFace && !selectedExtrudeEdge) return;

    if (selectedExtrudeFace) {
      const baseObj = objects.find(o => o.id === selectedExtrudeFace.objectId);
      if (!baseObj) return;

      const result = applyManualFaceExtrude(baseObj, selectedExtrudeFace, extrudeOptions);
      if (result.success) {
        if (result.newObject) {
          setObjects(prev => [...prev, result.newObject!]);
          setSelectedId(result.newObject.id);
        } else if (result.updatedObject) {
          setObjects(prev => prev.map(o => (o.id === baseObj.id ? result.updatedObject! : o)));
          setSelectedId(result.updatedObject.id);
        }
        setCsgMessage({ text: result.message, type: 'success' });
        setSelectedExtrudeFace(null);
        setTimeout(() => setCsgMessage(null), 4500);
      } else {
        setCsgMessage({ text: result.message, type: 'error' });
      }
    } else if (selectedExtrudeEdge) {
      const baseObj = objects.find(o => o.id === selectedExtrudeEdge.objectId);
      if (!baseObj) return;

      const edgeSolidMesh = createEdgeExtrudeMesh(
        selectedExtrudeEdge,
        extrudeOptions.distance,
        4,
        baseObj.color
      );
      const newId = `edge-extrude-${Date.now()}`;
      const metrics = calculateObjectMetrics(edgeSolidMesh.geometry);

      const newObj: ModelingObject = {
        id: newId,
        name: `${baseObj.name}_Aba_Aresta_${Math.abs(extrudeOptions.distance)}mm`,
        type: 'wedge',
        color: baseObj.color,
        visible: true,
        locked: false,
        position: [
          Math.round(edgeSolidMesh.position.x * 10) / 10,
          Math.round(edgeSolidMesh.position.y * 10) / 10,
          Math.round(edgeSolidMesh.position.z * 10) / 10
        ],
        rotation: [0, 0, 0],
        scale: [1, 1, 1],
        dimensions: {
          width: metrics.width,
          depth: metrics.depth,
          height: metrics.height
        },
        customGeometry: edgeSolidMesh.geometry
      };

      setObjects(prev => [...prev, newObj]);
      setSelectedId(newObj.id);
      setSelectedExtrudeEdge(null);
      setCsgMessage({
        text: `Aba na aresta (${selectedExtrudeEdge.length.toFixed(1)}mm) extrudada com sucesso!`,
        type: 'success'
      });
      setTimeout(() => setCsgMessage(null), 4500);
    }
  };

  // Add Primitive Factory
  const handleAddPrimitive = (type: ModelingPrimitiveType) => {
    const count = objects.filter(o => o.type === type).length + 1;
    let name = '';
    let dimensions: ModelingObject['dimensions'] = { width: 25, depth: 25, height: 10, radius: 10, segments: 32 };
    let color = '#38BDF8';

    switch (type) {
      case 'box':
        name = `Cubo_${count}`;
        dimensions = { width: 30, depth: 30, height: 10, radius: 0, segments: 1 };
        color = '#10B981';
        break;
      case 'cylinder':
        name = `Cilindro_${count}`;
        dimensions = { width: 20, depth: 20, height: 16, radius: 10, segments: 32 };
        color = '#3B82F6';
        break;
      case 'sphere':
        name = `Esfera_${count}`;
        dimensions = { width: 24, depth: 24, height: 24, radius: 12, segments: 32 };
        color = '#8B5CF6';
        break;
      case 'torus':
        name = `Argola_Toroide_${count}`;
        dimensions = { width: 24, depth: 24, height: 6, radius: 10, tubeRadius: 3, segments: 32 };
        color = '#F59E0B';
        break;
      case 'wedge':
        name = `Rampa_Cunha_${count}`;
        dimensions = { width: 25, depth: 20, height: 12, radius: 0, segments: 1 };
        color = '#EC4899';
        break;
      case 'cone':
        name = `Cone_${count}`;
        dimensions = { width: 20, depth: 20, height: 20, radius: 10, segments: 32 };
        color = '#F97316';
        break;
      case 'can_slot':
        name = `Fenda_Lacre_16x23mm_${count}`;
        dimensions = { width: 16, depth: 23, height: 4.0, radius: 0, segments: 1 };
        color = '#EAB308';
        break;
    }

    const newObj: ModelingObject = {
      id: `obj-${Date.now()}`,
      name,
      type,
      color,
      visible: true,
      locked: false,
      position: [0, 0, Math.round((dimensions.height / 2) * 10) / 10],
      rotation: [0, 0, 0],
      scale: [1, 1, 1],
      dimensions
    };

    setObjects(prev => [...prev, newObj]);
    setSelectedId(newObj.id);
  };

  // Add Extrude 2D Shape
  const handleGenerateExtrude = (config: {
    name: string;
    shapeType: ExtrudeShapeType;
    width: number;
    depth: number;
    extrudeDepth: number;
    bevel: boolean;
    bevelThickness: number;
    color: string;
  }) => {
    const newObj: ModelingObject = {
      id: `extrude-${Date.now()}`,
      name: config.name,
      type: 'extrude_shape',
      color: config.color,
      visible: true,
      locked: false,
      position: [0, 0, Math.round((config.extrudeDepth / 2) * 10) / 10],
      rotation: [0, 0, 0],
      scale: [1, 1, 1],
      dimensions: {
        width: config.width,
        depth: config.depth,
        height: config.extrudeDepth
      },
      extrudeParams: {
        shapeType: config.shapeType,
        depth: config.extrudeDepth,
        bevel: config.bevel,
        bevelThickness: config.bevelThickness
      }
    };

    setObjects(prev => [...prev, newObj]);
    setSelectedId(newObj.id);
    setCsgMessage({ text: `Sólido extrudado "${config.name}" criado com sucesso!`, type: 'success' });
    setTimeout(() => setCsgMessage(null), 4000);
  };

  // Execute Boolean CSG (Union, Difference, Intersection)
  const handlePerformBoolean = (op: BooleanOp) => {
    const objA = objects.find(o => o.id === booleanTargetId);
    const objB = objects.find(o => o.id === booleanToolId);

    if (!objA || !objB) {
      setCsgMessage({ text: 'Selecione o Objeto Base e a Ferramenta Cortadora.', type: 'error' });
      return;
    }
    if (objA.id === objB.id) {
      setCsgMessage({ text: 'Selecione dois objetos distintos para a operação booleana.', type: 'error' });
      return;
    }

    try {
      // Perform CSG operation
      const resultGeometry = executeBooleanCSG(objA, objB, op);

      const opLabels = {
        union: 'União',
        difference: 'Diferença (Corte)',
        intersection: 'Interseção'
      };

      const resultId = `csg-${Date.now()}`;
      storeGeometryInCache(resultId, resultGeometry);

      // Measure bounding box of result
      const metrics = calculateObjectMetrics(resultGeometry);

      const newObject: ModelingObject = {
        id: resultId,
        name: `${objA.name}_[${opLabels[op]}_${objB.name}]`,
        type: 'box',
        color: objA.color,
        visible: true,
        locked: false,
        position: [0, 0, 0],
        rotation: [0, 0, 0],
        scale: [1, 1, 1],
        dimensions: {
          width: metrics.width,
          depth: metrics.depth,
          height: metrics.height
        },
        isBooleanResult: true,
        booleanMetadata: {
          op,
          sourceA: objA.name,
          sourceB: objB.name,
          timestamp: Date.now()
        },
        customGeometry: resultGeometry
      };

      setObjects(prev => {
        let updated = prev.filter(o => o.id !== objA.id);
        if (deleteCutterAfterOp) {
          updated = updated.filter(o => o.id !== objB.id);
        }
        return [...updated, newObject];
      });

      setSelectedId(newObject.id);
      setBooleanTargetId(newObject.id);
      setCsgMessage({
        text: `Booleana ${opLabels[op]} aplicada com sucesso! Malha estanque gerada (${metrics.triangleCount} triângulos).`,
        type: 'success'
      });
      setTimeout(() => setCsgMessage(null), 5000);
    } catch (err) {
      console.error('CSG Operation Error:', err);
      setCsgMessage({ text: 'Falha ao processar booleana. Verifique se as geometrias se interceptam.', type: 'error' });
    }
  };

  // Drop to Print Bed (Z = 0)
  const handleDropToBed = () => {
    if (!selectedObject) return;
    const geom = buildGeometryForObject(selectedObject);
    geom.computeBoundingBox();
    const box = geom.boundingBox || new THREE.Box3();
    const halfHeight = (box.max.z - box.min.z) / 2;

    setObjects(prev =>
      prev.map(o =>
        o.id === selectedObject.id
          ? { ...o, position: [o.position[0], o.position[1], Math.round(halfHeight * 10) / 10] }
          : o
      )
    );
  };

  // Duplicate Object
  const handleDuplicate = (id: string) => {
    const target = objects.find(o => o.id === id);
    if (!target) return;

    const copyObj: ModelingObject = {
      ...target,
      id: `copy-${Date.now()}`,
      name: `${target.name}_Cópia`,
      position: [target.position[0] + 8, target.position[1] + 8, target.position[2]]
    };

    setObjects(prev => [...prev, copyObj]);
    setSelectedId(copyObj.id);
  };

  // Delete Object
  const handleDelete = (id: string) => {
    setObjects(prev => prev.filter(o => o.id !== id));
    if (selectedId === id) {
      const remaining = objects.filter(o => o.id !== id);
      setSelectedId(remaining.length > 0 ? remaining[0].id : '');
    }
  };

  // Export 3D STL
  const handleDownloadSTL = () => {
    if (!objectsGroupRef.current) return;
    setIsExporting(true);

    setTimeout(() => {
      const meshes: THREE.Mesh[] = [];
      objectsGroupRef.current?.traverse(child => {
        if ((child as THREE.Mesh).isMesh) {
          meshes.push(child as THREE.Mesh);
        }
      });

      const blob = exportMeshesToSTL(meshes, 'Binary STL exported by 3D Modeling Studio');
      triggerDownload(blob, `Modelo_3D_Blender_${Date.now()}.stl`);
      setIsExporting(false);
      setCsgMessage({ text: 'Arquivo STL Binário exportado com sucesso!', type: 'success' });
      setTimeout(() => setCsgMessage(null), 4000);
    }, 150);
  };

  // Export 3D OBJ
  const handleDownloadOBJ = () => {
    if (!objectsGroupRef.current) return;
    setIsExporting(true);

    setTimeout(() => {
      const meshes: THREE.Mesh[] = [];
      objectsGroupRef.current?.traverse(child => {
        if ((child as THREE.Mesh).isMesh) {
          meshes.push(child as THREE.Mesh);
        }
      });

      const blob = exportMeshesToOBJ(meshes, 'Cena_Modelagem_3D');
      triggerDownload(blob, `Modelo_3D_Blender_${Date.now()}.obj`);
      setIsExporting(false);
      setCsgMessage({ text: 'Arquivo OBJ exportado com sucesso!', type: 'success' });
      setTimeout(() => setCsgMessage(null), 4000);
    }, 150);
  };

  // Metrics of active selected object
  const activeMetrics = selectedObject
    ? calculateObjectMetrics(buildGeometryForObject(selectedObject), selectedObject.scale)
    : null;

  return (
    <div className="flex flex-col h-full w-full bg-slate-950 text-slate-100 select-none overflow-hidden">
      
      {/* 1. TOP STUDIO BAR (Blender Style Header with Multi-Page Breadcrumb) */}
      <div className="h-14 px-3 md:px-4 bg-slate-900 border-b border-slate-800 flex items-center justify-between gap-2 md:gap-3 shrink-0 z-20">
        
        {/* Left: Page Breadcrumb + Primitives & Extrude Add Menu */}
        <div className="flex items-center gap-2 overflow-x-auto py-1 scrollbar-none">
          {onSwitchToOpenerStudio && (
            <button
              onClick={onSwitchToOpenerStudio}
              className="px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-white text-xs font-bold flex items-center gap-1.5 transition-colors shrink-0"
              title="Voltar para a Página 1 (Gerador de Abridor)"
            >
              <ArrowLeft className="w-3.5 h-3.5 text-emerald-400" />
              <span>← Abridor</span>
            </button>
          )}

          <div className="hidden lg:flex items-center gap-1.5 px-2 py-1 rounded-lg bg-slate-950/60 border border-slate-800 text-[11px] font-bold text-slate-300 shrink-0">
            <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
            <span>Página 2: Modelador CAD</span>
          </div>

          <div className="h-5 w-px bg-slate-800 hidden md:block shrink-0" />

          {/* Primitives Buttons */}
          <button
            id="btn-add-box"
            onClick={() => handleAddPrimitive('box')}
            className="px-2 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-semibold flex items-center gap-1.5 transition-colors shrink-0"
            title="Adicionar Cubo / Caixa (Box)"
          >
            <BoxIcon className="w-3.5 h-3.5 text-emerald-400" />
            <span>Cubo</span>
          </button>

          <button
            id="btn-add-cylinder"
            onClick={() => handleAddPrimitive('cylinder')}
            className="px-2 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-semibold flex items-center gap-1.5 transition-colors shrink-0"
            title="Adicionar Cilindro / Pino (Cylinder)"
          >
            <div className="w-3 h-3 rounded-full border border-blue-400" />
            <span>Cilindro</span>
          </button>

          <button
            id="btn-add-sphere"
            onClick={() => handleAddPrimitive('sphere')}
            className="px-2 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-semibold flex items-center gap-1.5 transition-colors shrink-0"
            title="Adicionar Esfera (Sphere)"
          >
            <span className="text-xs">🔮</span>
            <span>Esfera</span>
          </button>

          <button
            id="btn-add-torus"
            onClick={() => handleAddPrimitive('torus')}
            className="px-2 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-semibold flex items-center gap-1.5 transition-colors shrink-0"
            title="Adicionar Toroide / Argola (Torus)"
          >
            <span className="text-xs">🍩</span>
            <span>Argola</span>
          </button>

          <button
            id="btn-add-wedge"
            onClick={() => handleAddPrimitive('wedge')}
            className="px-2 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-semibold flex items-center gap-1.5 transition-colors shrink-0"
            title="Adicionar Prisma / Cunha Mecânica (Wedge)"
          >
            <span className="text-xs">📐</span>
            <span>Rampa</span>
          </button>

          {/* Quick Can Slot Cutter Preset */}
          <button
            id="btn-add-can-slot"
            onClick={() => handleAddPrimitive('can_slot')}
            className="px-2.5 py-1.5 rounded-lg bg-amber-500/15 hover:bg-amber-500/25 border border-amber-500/40 text-amber-300 text-xs font-bold flex items-center gap-1.5 transition-all shadow-sm shadow-amber-950 shrink-0"
            title="Adicionar Cortador de Fenda de Lata Calibrado (16×23×4mm)"
          >
            <Beer className="w-3.5 h-3.5 text-amber-400" />
            <span>Fenda 16×23mm</span>
          </button>

          {/* Extrude 2D -> 3D Button */}
          <button
            id="btn-open-extrude-modal"
            onClick={() => setIsExtrudeModalOpen(true)}
            className="px-3 py-1.5 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-xs font-black flex items-center gap-1.5 shadow-md shadow-emerald-500/20 transition-all cursor-pointer shrink-0"
            title="Criar forma 2D extrudada com chanfros"
          >
            <Sparkles className="w-3.5 h-3.5" />
            <span>Extrude 2D → 3D</span>
          </button>

          {/* Manual Face/Edge Extrude Button */}
          <button
            id="btn-toggle-manual-extrude"
            onClick={() => {
              setIsManualExtrudeMode(!isManualExtrudeMode);
              if (!isManualExtrudeMode) {
                setCsgMessage({
                  text: 'Modo Extrusão Ativo: Clique em qualquer Face ou Aresta para extrudar!',
                  type: 'success'
                });
                setTimeout(() => setCsgMessage(null), 3500);
              } else {
                setSelectedExtrudeFace(null);
                setSelectedExtrudeEdge(null);
                clearHighlightVisual();
              }
            }}
            className={`px-3 py-1.5 rounded-lg text-xs font-black flex items-center gap-1.5 transition-all cursor-pointer shrink-0 ${
              isManualExtrudeMode
                ? 'bg-amber-400 text-slate-950 shadow-md shadow-amber-400/30 ring-2 ring-amber-300'
                : 'bg-emerald-950/60 hover:bg-emerald-900/60 border border-emerald-500/40 text-emerald-300'
            }`}
            title="Extrusão manual clicando em faces ou arestas [Atalho: E]"
          >
            <MousePointerClick className="w-3.5 h-3.5" />
            <span>Extrusão Manual (Face / Edge)</span>
            <span className="text-[10px] font-mono px-1 rounded bg-black/20 font-bold">E</span>
          </button>
        </div>

        {/* Right: Export & Switch Studio buttons */}
        <div className="flex items-center gap-2 shrink-0">
          <button
            id="btn-export-stl"
            onClick={handleDownloadSTL}
            disabled={isExporting}
            className="px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-200 text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer"
            title="Exportar cena como STL Binário para impressão 3D"
          >
            <Download className="w-3.5 h-3.5 text-emerald-400" />
            <span className="hidden sm:inline">Baixar</span> STL
          </button>

          <button
            id="btn-export-obj"
            onClick={handleDownloadOBJ}
            disabled={isExporting}
            className="px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-200 text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer"
            title="Exportar malhas em formato OBJ"
          >
            <FileCode className="w-3.5 h-3.5 text-blue-400" />
            <span className="hidden sm:inline">Baixar</span> OBJ
          </button>

          {onSwitchToOpenerStudio && (
            <button
              onClick={onSwitchToOpenerStudio}
              className="px-3.5 py-1.5 rounded-lg bg-gradient-to-r from-emerald-500 to-teal-500 text-slate-950 font-black text-xs flex items-center gap-1.5 shadow-md shadow-emerald-500/20 hover:opacity-95 transition-all cursor-pointer"
            >
              <Beer className="w-3.5 h-3.5" />
              <span>Estúdio do Abridor</span>
            </button>
          )}
        </div>
      </div>

      {/* 2. MAIN WORKSPACE (Left Outliner, Center 3D Viewport, Right Inspector) */}
      <div className="flex-1 flex overflow-hidden relative">
        
        {/* LEFT PANEL: Scene Hierarchy / Outliner & Boolean Modifiers */}
        <div className="w-64 md:w-72 bg-slate-900/95 border-r border-slate-800 flex flex-col shrink-0 z-10">
          
          {/* Outliner Header */}
          <div className="p-3 border-b border-slate-800 flex items-center justify-between text-xs">
            <span className="font-bold text-slate-200 uppercase tracking-wider flex items-center gap-1.5">
              <Layers className="w-4 h-4 text-emerald-400" />
              <span>Árvore de Objetos ({objects.length})</span>
            </span>
            <span className="text-[10px] text-slate-500 font-mono">Blender Scene</span>
          </div>

          {/* Objects List */}
          <div className="flex-1 overflow-y-auto p-2 space-y-1 scrollbar-thin">
            {objects.map(obj => {
              const isSelected = obj.id === selectedId;
              return (
                <div
                  key={obj.id}
                  onClick={() => setSelectedId(obj.id)}
                  className={`p-2 rounded-xl border text-xs flex items-center justify-between gap-2 cursor-pointer transition-all ${
                    isSelected
                      ? 'bg-emerald-500/15 border-emerald-500/60 text-white shadow-sm ring-1 ring-emerald-500/30'
                      : 'bg-slate-950/40 border-slate-800 text-slate-300 hover:bg-slate-800/50'
                  }`}
                >
                  <div className="flex items-center gap-2 min-w-0 flex-1">
                    <div
                      className="w-3 h-3 rounded-full shrink-0 border border-white/20"
                      style={{ backgroundColor: obj.color }}
                    />
                    <div className="truncate">
                      <span className="font-semibold block truncate">{obj.name}</span>
                      <span className="text-[10px] text-slate-500 font-mono">
                        {obj.isBooleanResult ? 'Malha CSG Booleana' : obj.type.toUpperCase()}
                      </span>
                    </div>
                  </div>

                  {/* Quick Action Icons */}
                  <div className="flex items-center gap-1 shrink-0" onClick={e => e.stopPropagation()}>
                    <button
                      onClick={() =>
                        setObjects(prev =>
                          prev.map(o => (o.id === obj.id ? { ...o, visible: !o.visible } : o))
                        )
                      }
                      className="p-1 rounded text-slate-400 hover:text-white"
                      title={obj.visible ? 'Ocultar' : 'Exibir'}
                    >
                      {obj.visible ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5 text-slate-600" />}
                    </button>

                    <button
                      onClick={() => handleDuplicate(obj.id)}
                      className="p-1 rounded text-slate-400 hover:text-emerald-400"
                      title="Duplicar"
                    >
                      <Copy className="w-3.5 h-3.5" />
                    </button>

                    <button
                      onClick={() => handleDelete(obj.id)}
                      className="p-1 rounded text-slate-400 hover:text-red-400"
                      title="Excluir"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              );
            })}

            {objects.length === 0 && (
              <div className="p-4 text-center text-slate-500 text-xs">
                Nenhum objeto na cena. Adicione um primitivo acima.
              </div>
            )}
          </div>

          {/* BOOLEAN CSG MODIFIER BOX (Blender Style) */}
          <div className="p-3 bg-slate-950/80 border-t border-slate-800 space-y-2.5">
            <div className="flex items-center justify-between text-xs">
              <span className="font-bold text-slate-200 flex items-center gap-1.5">
                <Scissors className="w-4 h-4 text-amber-400" />
                <span>Operações Booleanas</span>
              </span>
              <span className="text-[10px] bg-amber-500/20 text-amber-400 px-1.5 py-0.2 rounded font-mono">CSG</span>
            </div>

            {/* Target and Cutter Selectors */}
            <div className="space-y-1.5 text-[11px]">
              <div>
                <label className="text-slate-400 block mb-0.5 font-medium">1. Objeto Base (Alvo):</label>
                <select
                  value={booleanTargetId}
                  onChange={e => setBooleanTargetId(e.target.value)}
                  className="w-full bg-slate-900 border border-slate-700 rounded-lg px-2 py-1.5 text-xs text-white focus:outline-none"
                >
                  {objects.map(o => (
                    <option key={o.id} value={o.id}>
                      {o.name}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="text-slate-400 block mb-0.5 font-medium">2. Objeto Ferramenta (Cortador):</label>
                <select
                  value={booleanToolId}
                  onChange={e => setBooleanToolId(e.target.value)}
                  className="w-full bg-slate-900 border border-slate-700 rounded-lg px-2 py-1.5 text-xs text-white focus:outline-none"
                >
                  {objects.map(o => (
                    <option key={o.id} value={o.id}>
                      {o.name}
                    </option>
                  ))}
                </select>
              </div>

              <label className="flex items-center gap-2 text-slate-400 pt-1 cursor-pointer">
                <input
                  type="checkbox"
                  checked={deleteCutterAfterOp}
                  onChange={e => setDeleteCutterAfterOp(e.target.checked)}
                  className="rounded bg-slate-800 border-slate-700 text-emerald-500 focus:ring-0"
                />
                <span>Remover cortador após aplicar</span>
              </label>
            </div>

            {/* CSG Action Buttons */}
            <div className="grid grid-cols-3 gap-1.5 pt-1">
              <button
                id="btn-csg-difference"
                onClick={() => handlePerformBoolean('difference')}
                className="py-2 px-1.5 rounded-lg bg-amber-500/20 hover:bg-amber-500/30 border border-amber-500/40 text-amber-300 font-bold text-[10px] flex flex-col items-center justify-center gap-1 transition-all"
                title="Diferença (Subtrair ferramenta da base)"
              >
                <Scissors className="w-3.5 h-3.5" />
                <span>Diferença ∖</span>
              </button>

              <button
                id="btn-csg-union"
                onClick={() => handlePerformBoolean('union')}
                className="py-2 px-1.5 rounded-lg bg-emerald-500/20 hover:bg-emerald-500/30 border border-emerald-500/40 text-emerald-300 font-bold text-[10px] flex flex-col items-center justify-center gap-1 transition-all"
                title="União (Fundir malhas)"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>União ∪</span>
              </button>

              <button
                id="btn-csg-intersection"
                onClick={() => handlePerformBoolean('intersection')}
                className="py-2 px-1.5 rounded-lg bg-blue-500/20 hover:bg-blue-500/30 border border-blue-500/40 text-blue-300 font-bold text-[10px] flex flex-col items-center justify-center gap-1 transition-all"
                title="Interseção (Manter apenas volume comum)"
              >
                <Layers className="w-3.5 h-3.5" />
                <span>Interseção ∩</span>
              </button>
            </div>
          </div>
        </div>

        {/* CENTER: 3D VIEWPORT CANVAS */}
        <div
          ref={containerRef}
          className="flex-1 relative bg-slate-950 overflow-hidden cursor-grab active:cursor-grabbing"
          onMouseDown={handleMouseDown}
          onMouseMove={handleMouseMove}
          onMouseUp={handleMouseUp}
          onWheel={handleWheel}
          onContextMenu={e => e.preventDefault()}
        >
          <canvas ref={canvasRef} className="w-full h-full block" />

          {/* Feedback Toast / Notification */}
          {csgMessage && (
            <div className={`absolute top-4 left-1/2 -translate-x-1/2 z-30 px-4 py-2 rounded-xl border text-xs font-semibold flex items-center gap-2 shadow-2xl backdrop-blur-md animate-fade-in ${
              csgMessage.type === 'success'
                ? 'bg-emerald-950/80 border-emerald-500/60 text-emerald-200'
                : 'bg-red-950/80 border-red-500/60 text-red-200'
            }`}>
              {csgMessage.type === 'success' ? <Check className="w-4 h-4 text-emerald-400" /> : <AlertCircle className="w-4 h-4 text-red-400" />}
              <span>{csgMessage.text}</span>
            </div>
          )}

          {/* Manual Extrude Mode Active Pill / Banner */}
          {isManualExtrudeMode && (
            <div className="absolute top-4 left-1/2 -translate-x-1/2 z-20 bg-slate-900/90 backdrop-blur-md border border-amber-500/50 rounded-2xl p-2 shadow-2xl flex items-center gap-3 text-xs pointer-events-auto animate-fade-in">
              <div className="flex items-center gap-1.5 px-2 py-1 bg-amber-500/20 text-amber-300 font-bold rounded-lg">
                <MousePointerClick className="w-3.5 h-3.5 animate-bounce" />
                <span>Modo Extrusão</span>
              </div>

              {/* Sub-mode toggle: Face vs Edge */}
              <div className="flex items-center gap-1 bg-slate-950 p-0.5 rounded-lg border border-slate-800 text-[11px]">
                <button
                  onClick={() => {
                    setExtrudeTargetType('face');
                    setSelectedExtrudeEdge(null);
                  }}
                  className={`px-2.5 py-1 rounded-md font-semibold transition-all ${
                    extrudeTargetType === 'face'
                      ? 'bg-emerald-500 text-slate-950 font-bold'
                      : 'text-slate-400 hover:text-white'
                  }`}
                >
                  Face
                </button>
                <button
                  onClick={() => {
                    setExtrudeTargetType('edge');
                    setSelectedExtrudeFace(null);
                  }}
                  className={`px-2.5 py-1 rounded-md font-semibold transition-all ${
                    extrudeTargetType === 'edge'
                      ? 'bg-emerald-500 text-slate-950 font-bold'
                      : 'text-slate-400 hover:text-white'
                  }`}
                >
                  Aresta / Edge
                </button>
              </div>

              {/* Snapping Quick Toggle in Banner */}
              <button
                onClick={() => {
                  setExtrudeOptions(prev => {
                    const currentSnap = prev.snapSettings || DEFAULT_SNAP_SETTINGS;
                    return {
                      ...prev,
                      snapSettings: {
                        ...currentSnap,
                        enabled: !currentSnap.enabled
                      }
                    };
                  });
                }}
                className={`flex items-center gap-1.5 px-2 py-1 rounded-lg text-[11px] font-semibold transition-all cursor-pointer ${
                  extrudeOptions.snapSettings?.enabled
                    ? 'bg-amber-500/20 text-amber-300 border border-amber-500/40'
                    : 'bg-slate-950 text-slate-400 border border-slate-800 hover:text-slate-200'
                }`}
                title="Atração Magnética (Atalho S)"
              >
                <Magnet className={`w-3 h-3 ${extrudeOptions.snapSettings?.enabled ? 'text-amber-400 animate-pulse' : ''}`} />
                <span>Snap {extrudeOptions.snapSettings?.enabled ? 'ON' : 'OFF'}</span>
              </button>

              <span className="text-[11px] text-slate-300 hidden md:inline font-medium">
                {extrudeTargetType === 'face'
                  ? 'Clique em qualquer face 3D para extrudar'
                  : 'Clique em qualquer aresta 3D para extrudar'}
              </span>

              <button
                onClick={() => {
                  setIsManualExtrudeMode(false);
                  setSelectedExtrudeFace(null);
                  setSelectedExtrudeEdge(null);
                  clearHighlightVisual();
                }}
                className="p-1 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800"
                title="Sair do Modo Extrusão (Esc)"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          )}

          {/* Viewport Floating Controls Top Right (Shading, Views) */}
          <div className="absolute top-4 right-4 z-20 flex flex-col items-end gap-2 pointer-events-none">
            
            {/* Shading Mode Switcher */}
            <div className="bg-slate-900/85 backdrop-blur-md border border-slate-800 p-1 rounded-xl shadow-xl flex items-center gap-1 pointer-events-auto text-xs">
              <button
                onClick={() => setShadingMode('solid')}
                className={`px-2.5 py-1 rounded-lg transition-all ${
                  shadingMode === 'solid' ? 'bg-emerald-500 text-slate-950 font-bold' : 'text-slate-400 hover:text-white'
                }`}
                title="Sólido PBR com sombras"
              >
                Sólido
              </button>
              <button
                onClick={() => setShadingMode('wireframe')}
                className={`px-2.5 py-1 rounded-lg transition-all ${
                  shadingMode === 'wireframe' ? 'bg-emerald-500 text-slate-950 font-bold' : 'text-slate-400 hover:text-white'
                }`}
                title="Arame (Wireframe)"
              >
                Arame
              </button>
              <button
                onClick={() => setShadingMode('xray')}
                className={`px-2.5 py-1 rounded-lg transition-all ${
                  shadingMode === 'xray' ? 'bg-emerald-500 text-slate-950 font-bold' : 'text-slate-400 hover:text-white'
                }`}
                title="Raio-X (Ver geometrias internas)"
              >
                Raio-X
              </button>
            </div>

            {/* Camera View Buttons */}
            <div className="bg-slate-900/85 backdrop-blur-md border border-slate-800 p-1 rounded-xl shadow-xl flex items-center gap-1 pointer-events-auto text-xs">
              <button
                onClick={() => setPresetCamera('isometric')}
                className={`p-1.5 rounded-lg ${cameraView === 'isometric' ? 'bg-slate-800 text-emerald-400' : 'text-slate-400 hover:text-white'}`}
                title="Vista Isométrica"
              >
                <Compass className="w-3.5 h-3.5" />
              </button>
              <button
                onClick={() => setPresetCamera('top')}
                className={`px-2 py-1 rounded-lg text-[10px] font-mono font-bold ${cameraView === 'top' ? 'bg-slate-800 text-emerald-400' : 'text-slate-400 hover:text-white'}`}
                title="Vista Superior (Z)"
              >
                TOP
              </button>
              <button
                onClick={() => setPresetCamera('front')}
                className={`px-2 py-1 rounded-lg text-[10px] font-mono font-bold ${cameraView === 'front' ? 'bg-slate-800 text-emerald-400' : 'text-slate-400 hover:text-white'}`}
                title="Vista Frontal (Y)"
              >
                FRONT
              </button>
              <button
                onClick={() => setPresetCamera('right')}
                className={`px-2 py-1 rounded-lg text-[10px] font-mono font-bold ${cameraView === 'right' ? 'bg-slate-800 text-emerald-400' : 'text-slate-400 hover:text-white'}`}
                title="Vista Lateral (X)"
              >
                RIGHT
              </button>
              <button
                onClick={() => setAutoRotate(!autoRotate)}
                className={`p-1.5 rounded-lg ${autoRotate ? 'bg-emerald-500/20 text-emerald-400' : 'text-slate-400 hover:text-white'}`}
                title="Giro Automático"
              >
                <RotateCcw className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>

          {/* Viewport Floating Info Bottom Left (Print Bed Grid & Status) */}
          <div className="absolute bottom-4 left-4 z-20 pointer-events-none flex items-center gap-3 text-xs">
            <div className="bg-slate-900/85 backdrop-blur-md border border-slate-800 px-3 py-1.5 rounded-xl shadow-xl pointer-events-auto flex items-center gap-2">
              <button
                onClick={() => setShowGrid(!showGrid)}
                className={`text-[11px] font-medium flex items-center gap-1.5 ${showGrid ? 'text-emerald-400' : 'text-slate-500'}`}
              >
                <span>Mesa 3D (220×220mm)</span>
              </button>
            </div>

            {selectedObject && (
              <button
                onClick={handleDropToBed}
                className="bg-slate-900/85 hover:bg-slate-800 backdrop-blur-md border border-slate-800 px-3 py-1.5 rounded-xl shadow-xl pointer-events-auto text-[11px] font-bold text-amber-400 flex items-center gap-1.5 transition-colors"
                title="Apoiar a base da peça diretamente na mesa (Z=0)"
              >
                <ArrowDownToLine className="w-3.5 h-3.5" />
                <span>Nivelar na Mesa Z=0</span>
              </button>
            )}
          </div>

          {/* Manual Extrude Floating HUD / Settings Box */}
          {(selectedExtrudeFace || selectedExtrudeEdge) && (
            <ManualExtrudeHUD
              targetType={extrudeTargetType}
              selectedFace={selectedExtrudeFace}
              selectedEdge={selectedExtrudeEdge}
              options={extrudeOptions}
              onChangeOptions={opts => setExtrudeOptions(prev => ({ ...prev, ...opts }))}
              onConfirmExtrude={handleConfirmManualExtrude}
              onCancelExtrude={() => {
                setSelectedExtrudeFace(null);
                setSelectedExtrudeEdge(null);
              }}
              sceneObjects={objects}
            />
          )}

        </div>

        {/* RIGHT PANEL: Object Properties & Transform Inspector (Blender Style) */}
        <div className="w-72 md:w-80 bg-slate-900/95 border-l border-slate-800 flex flex-col shrink-0 z-10 overflow-y-auto p-4 space-y-4 text-xs scrollbar-thin">
          
          <div className="flex items-center justify-between border-b border-slate-800 pb-2">
            <span className="font-bold text-slate-200 uppercase tracking-wider flex items-center gap-1.5">
              <Sliders className="w-4 h-4 text-emerald-400" />
              <span>Propriedades do Objeto</span>
            </span>
            {selectedObject && (
              <span className="text-[10px] font-mono text-emerald-400 bg-emerald-500/10 px-2 py-0.5 rounded border border-emerald-500/30">
                {selectedObject.name}
              </span>
            )}
          </div>

          {selectedObject ? (
            <div className="space-y-4">
              
              {/* Object Name & Color */}
              <div className="space-y-2 bg-slate-950/40 p-3 rounded-xl border border-slate-800">
                <div>
                  <label className="text-slate-400 block mb-1 font-semibold text-[11px]">Nome:</label>
                  <input
                    type="text"
                    value={selectedObject.name}
                    onChange={e => {
                      const newName = e.target.value;
                      setObjects(prev =>
                        prev.map(o => (o.id === selectedObject.id ? { ...o, name: newName } : o))
                      );
                    }}
                    className="w-full bg-slate-900 border border-slate-800 rounded-lg px-2.5 py-1.5 text-xs text-white focus:border-emerald-500 focus:outline-none"
                  />
                </div>

                {/* Filament Color Swatches */}
                <div>
                  <label className="text-slate-400 block mb-1 font-semibold text-[11px]">Material / Filamento:</label>
                  <div className="flex items-center gap-1.5 flex-wrap">
                    {FILAMENT_SWATCHES.map(sw => (
                      <button
                        key={sw.hex}
                        onClick={() =>
                          setObjects(prev =>
                            prev.map(o => (o.id === selectedObject.id ? { ...o, color: sw.hex } : o))
                          )
                        }
                        style={{ backgroundColor: sw.hex }}
                        className={`w-6 h-6 rounded-full border transition-transform ${
                          selectedObject.color.toLowerCase() === sw.hex.toLowerCase()
                            ? 'border-white scale-110 shadow-md ring-2 ring-emerald-500/50'
                            : 'border-slate-700 hover:scale-105'
                        }`}
                        title={sw.name}
                      />
                    ))}
                    <input
                      type="color"
                      value={selectedObject.color}
                      onChange={e => {
                        const val = e.target.value;
                        setObjects(prev =>
                          prev.map(o => (o.id === selectedObject.id ? { ...o, color: val } : o))
                        );
                      }}
                      className="w-6 h-6 rounded-full border border-slate-700 bg-transparent cursor-pointer p-0"
                      title="Cor customizada"
                    />
                  </div>
                </div>
              </div>

              {/* Position (X, Y, Z mm) */}
              <div className="bg-slate-950/40 p-3 rounded-xl border border-slate-800 space-y-2">
                <span className="text-slate-300 font-bold block text-[11px]">Posição (mm):</span>
                <div className="grid grid-cols-3 gap-2">
                  {(['X', 'Y', 'Z'] as const).map((axis, i) => (
                    <div key={axis}>
                      <span className={`text-[10px] font-mono font-bold block mb-0.5 ${
                        axis === 'X' ? 'text-red-400' : axis === 'Y' ? 'text-emerald-400' : 'text-blue-400'
                      }`}>
                        {axis}:
                      </span>
                      <input
                        type="number"
                        step="0.5"
                        value={selectedObject.position[i]}
                        onChange={e => {
                          const val = parseFloat(e.target.value) || 0;
                          const newPos: [number, number, number] = [
                            selectedObject.position[0],
                            selectedObject.position[1],
                            selectedObject.position[2]
                          ];
                          newPos[i] = val;
                          setObjects(prev =>
                            prev.map(o => (o.id === selectedObject.id ? { ...o, position: newPos } : o))
                          );
                        }}
                        className="w-full bg-slate-900 border border-slate-800 rounded-lg px-2 py-1 text-xs text-white font-mono focus:border-emerald-500 focus:outline-none"
                      />
                    </div>
                  ))}
                </div>
              </div>

              {/* Rotation (X, Y, Z deg) */}
              <div className="bg-slate-950/40 p-3 rounded-xl border border-slate-800 space-y-2">
                <span className="text-slate-300 font-bold block text-[11px]">Rotação (Graus °):</span>
                <div className="grid grid-cols-3 gap-2">
                  {(['X', 'Y', 'Z'] as const).map((axis, i) => (
                    <div key={axis}>
                      <span className={`text-[10px] font-mono font-bold block mb-0.5 ${
                        axis === 'X' ? 'text-red-400' : axis === 'Y' ? 'text-emerald-400' : 'text-blue-400'
                      }`}>
                        {axis}°:
                      </span>
                      <input
                        type="number"
                        step="5"
                        value={selectedObject.rotation[i]}
                        onChange={e => {
                          const val = parseFloat(e.target.value) || 0;
                          const newRot: [number, number, number] = [
                            selectedObject.rotation[0],
                            selectedObject.rotation[1],
                            selectedObject.rotation[2]
                          ];
                          newRot[i] = val;
                          setObjects(prev =>
                            prev.map(o => (o.id === selectedObject.id ? { ...o, rotation: newRot } : o))
                          );
                        }}
                        className="w-full bg-slate-900 border border-slate-800 rounded-lg px-2 py-1 text-xs text-white font-mono focus:border-emerald-500 focus:outline-none"
                      />
                    </div>
                  ))}
                </div>
              </div>

              {/* Dimensions (Width, Depth, Height mm) */}
              <div className="bg-slate-950/40 p-3 rounded-xl border border-slate-800 space-y-2">
                <span className="text-slate-300 font-bold block text-[11px]">Dimensões Base (mm):</span>
                <div className="grid grid-cols-3 gap-2">
                  <div>
                    <span className="text-[10px] font-mono text-slate-400 block mb-0.5">Largura (X):</span>
                    <input
                      type="number"
                      step="0.5"
                      min="0.5"
                      value={selectedObject.dimensions.width}
                      onChange={e => {
                        const val = Math.max(0.5, parseFloat(e.target.value) || 1);
                        setObjects(prev =>
                          prev.map(o => (o.id === selectedObject.id ? {
                            ...o,
                            dimensions: { ...o.dimensions, width: val }
                          } : o))
                        );
                      }}
                      className="w-full bg-slate-900 border border-slate-800 rounded-lg px-2 py-1 text-xs text-white font-mono focus:border-emerald-500 focus:outline-none"
                    />
                  </div>
                  <div>
                    <span className="text-[10px] font-mono text-slate-400 block mb-0.5">Comprim. (Y):</span>
                    <input
                      type="number"
                      step="0.5"
                      min="0.5"
                      value={selectedObject.dimensions.depth}
                      onChange={e => {
                        const val = Math.max(0.5, parseFloat(e.target.value) || 1);
                        setObjects(prev =>
                          prev.map(o => (o.id === selectedObject.id ? {
                            ...o,
                            dimensions: { ...o.dimensions, depth: val }
                          } : o))
                        );
                      }}
                      className="w-full bg-slate-900 border border-slate-800 rounded-lg px-2 py-1 text-xs text-white font-mono focus:border-emerald-500 focus:outline-none"
                    />
                  </div>
                  <div>
                    <span className="text-[10px] font-mono text-slate-400 block mb-0.5">Extrusão (Z):</span>
                    <input
                      type="number"
                      step="0.5"
                      min="0.5"
                      value={selectedObject.dimensions.height}
                      onChange={e => {
                        const val = Math.max(0.5, parseFloat(e.target.value) || 1);
                        setObjects(prev =>
                          prev.map(o => (o.id === selectedObject.id ? {
                            ...o,
                            dimensions: { ...o.dimensions, height: val },
                            extrudeParams: o.extrudeParams ? { ...o.extrudeParams, depth: val } : undefined
                          } : o))
                        );
                      }}
                      className="w-full bg-slate-900 border border-slate-800 rounded-lg px-2 py-1 text-xs text-white font-mono focus:border-emerald-500 focus:outline-none"
                    />
                  </div>
                </div>
              </div>

              {/* Special Extrude Settings if object is extruded */}
              {selectedObject.type === 'extrude_shape' && selectedObject.extrudeParams && (
                <div className="bg-emerald-950/30 p-3 rounded-xl border border-emerald-500/30 space-y-2.5">
                  <div className="flex items-center justify-between">
                    <span className="text-emerald-400 font-bold text-[11px] flex items-center gap-1.5">
                      <Sparkles className="w-3.5 h-3.5" />
                      Parâmetros de Extrude ({selectedObject.extrudeParams.shapeType})
                    </span>
                    <button
                      onClick={() => setIsExtrudeModalOpen(true)}
                      className="text-[10px] px-2 py-0.5 rounded bg-emerald-500/20 hover:bg-emerald-500/30 text-emerald-300 font-semibold cursor-pointer"
                    >
                      Novo Extrude
                    </button>
                  </div>

                  {/* Bevel toggle & thickness */}
                  <div className="flex items-center justify-between pt-1">
                    <label className="text-xs text-slate-300 flex items-center gap-2 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={selectedObject.extrudeParams.bevel}
                        onChange={e => {
                          const val = e.target.checked;
                          setObjects(prev =>
                            prev.map(o => (o.id === selectedObject.id ? {
                              ...o,
                              extrudeParams: o.extrudeParams ? { ...o.extrudeParams, bevel: val } : undefined
                            } : o))
                          );
                        }}
                        className="rounded border-slate-700 text-emerald-500 focus:ring-0 w-3.5 h-3.5 cursor-pointer"
                      />
                      <span>Chanfro / Suavização (Bevel)</span>
                    </label>

                    {selectedObject.extrudeParams.bevel && (
                      <div className="flex items-center gap-1.5">
                        <span className="text-[10px] text-slate-400">Raio:</span>
                        <input
                          type="number"
                          step="0.2"
                          min="0.1"
                          max="5.0"
                          value={selectedObject.extrudeParams.bevelThickness}
                          onChange={e => {
                            const val = Math.max(0.1, parseFloat(e.target.value) || 0.5);
                            setObjects(prev =>
                              prev.map(o => (o.id === selectedObject.id ? {
                                ...o,
                                extrudeParams: o.extrudeParams ? { ...o.extrudeParams, bevelThickness: val } : undefined
                              } : o))
                            );
                          }}
                          className="w-14 bg-slate-900 border border-slate-700 rounded px-1.5 py-0.5 text-xs text-emerald-400 font-mono text-right"
                        />
                        <span className="text-[10px] text-slate-400">mm</span>
                      </div>
                    )}
                  </div>
                </div>
              )}

              {/* Scale */}
              <div className="bg-slate-950/40 p-3 rounded-xl border border-slate-800 space-y-2">
                <span className="text-slate-300 font-bold block text-[11px]">Escala (Fator):</span>
                <div className="grid grid-cols-3 gap-2">
                  {(['X', 'Y', 'Z'] as const).map((axis, i) => (
                    <div key={axis}>
                      <span className="text-[10px] font-mono text-slate-400 block mb-0.5">{axis}:</span>
                      <input
                        type="number"
                        step="0.1"
                        min="0.1"
                        value={selectedObject.scale[i]}
                        onChange={e => {
                          const val = parseFloat(e.target.value) || 1;
                          const newScale: [number, number, number] = [
                            selectedObject.scale[0],
                            selectedObject.scale[1],
                            selectedObject.scale[2]
                          ];
                          newScale[i] = val;
                          setObjects(prev =>
                            prev.map(o => (o.id === selectedObject.id ? { ...o, scale: newScale } : o))
                          );
                        }}
                        className="w-full bg-slate-900 border border-slate-800 rounded-lg px-2 py-1 text-xs text-white font-mono focus:border-emerald-500 focus:outline-none"
                      />
                    </div>
                  ))}
                </div>
              </div>

              {/* Manual Extrude Quick Action Button */}
              <div className="bg-amber-950/20 border border-amber-500/30 p-3 rounded-xl space-y-2 text-xs">
                <span className="font-bold text-amber-300 block text-[11px] flex items-center gap-1.5">
                  <MousePointerClick className="w-3.5 h-3.5" />
                  <span>Extrusão Direta no Objeto</span>
                </span>
                <p className="text-[10px] text-slate-400">
                  Selecione faces ou arestas diretamente na geometria 3D para puxar novas paredes (Join), criar cavidades (Cut) ou gerar novo sólido.
                </p>
                <button
                  onClick={() => {
                    setIsManualExtrudeMode(true);
                    setCsgMessage({
                      text: `Modo Extrusão Ativo: Clique em qualquer Face ou Aresta no visor 3D!`,
                      type: 'success'
                    });
                    setTimeout(() => setCsgMessage(null), 3500);
                  }}
                  className="w-full py-1.5 px-2.5 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-xs flex items-center justify-center gap-1.5 transition-all shadow-md shadow-amber-500/20 cursor-pointer"
                >
                  <MousePointerClick className="w-3.5 h-3.5" />
                  <span>Extrudar Face ou Aresta (E)</span>
                </button>
              </div>

              {/* Physical Metrics for 3D Printing */}
              {activeMetrics && (
                <div className="bg-emerald-950/20 border border-emerald-500/30 p-3 rounded-xl space-y-2 text-xs">
                  <span className="font-bold text-emerald-300 block text-[11px] flex items-center gap-1.5">
                    <Maximize2 className="w-3.5 h-3.5" />
                    <span>Dimensões de Impressão 3D</span>
                  </span>

                  <div className="grid grid-cols-2 gap-2 text-[11px]">
                    <div className="bg-slate-950/50 p-1.5 rounded-lg">
                      <span className="text-slate-400 block text-[10px]">Tamanho (X×Y×Z):</span>
                      <span className="font-mono font-bold text-slate-200">
                        {activeMetrics.width}×{activeMetrics.depth}×{activeMetrics.height} mm
                      </span>
                    </div>

                    <div className="bg-slate-950/50 p-1.5 rounded-lg">
                      <span className="text-slate-400 block text-[10px]">Volume PLA:</span>
                      <span className="font-mono font-bold text-slate-200">
                        {activeMetrics.volumeCm3} cm³ (~{activeMetrics.estimatedWeightGrams}g)
                      </span>
                    </div>
                  </div>

                  <div className="flex justify-between text-[10px] text-slate-400 pt-1 font-mono">
                    <span>Polígonos: {activeMetrics.triangleCount} triângulos</span>
                    <span className="text-emerald-400">Pronto p/ Fatiador</span>
                  </div>
                </div>
              )}

            </div>
          ) : (
            <div className="p-6 text-center text-slate-500 text-xs">
              Selecione um objeto para editar suas propriedades.
            </div>
          )}

        </div>

      </div>

      {/* 3. EXTRUDE MODAL */}
      <ExtrudeModal
        isOpen={isExtrudeModalOpen}
        onClose={() => setIsExtrudeModalOpen(false)}
        onGenerateExtrude={handleGenerateExtrude}
      />

    </div>
  );
};
