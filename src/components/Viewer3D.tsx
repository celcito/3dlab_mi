import React, { useEffect, useRef, useState, useMemo } from 'react';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { OpenerProject } from '../types';
import { buildOpener3DModel, getSlotEffectiveAngle } from '../utils/geometryBuilder';
import { 
  RotateCw, 
  Layers, 
  Eye, 
  Maximize2, 
  Ruler, 
  Box, 
  Sparkles,
  Compass
} from 'lucide-react';

interface Viewer3DProps {
  project: OpenerProject;
  sliceHeight: number;
  setSliceHeight: React.Dispatch<React.SetStateAction<number>>;
  isSlicingActive: boolean;
  setIsSlicingActive: React.Dispatch<React.SetStateAction<boolean>>;
  cameraView: 'iso' | 'top' | 'side' | 'slot';
  setCameraView: (view: 'iso' | 'top' | 'side' | 'slot') => void;
}

export const Viewer3D: React.FC<Viewer3DProps> = ({
  project,
  sliceHeight,
  setSliceHeight,
  isSlicingActive,
  setIsSlicingActive,
  cameraView,
  setCameraView
}) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);

  const [wireframe, setWireframe] = useState(false);
  const [showDimensions, setShowDimensions] = useState(true);
  const [showCanSimulation, setShowCanSimulation] = useState(false);
  const [autoRotate, setAutoRotate] = useState(false);

  // Three.js instances stored in refs
  const sceneRef = useRef<THREE.Scene | null>(null);
  const cameraRef = useRef<THREE.PerspectiveCamera | null>(null);
  const rendererRef = useRef<THREE.WebGLRenderer | null>(null);
  const modelGroupRef = useRef<THREE.Group | null>(null);
  const canSimulationGroupRef = useRef<THREE.Group | null>(null);
  const clipPlaneRef = useRef<THREE.Plane | null>(null);
  const sliceIndicatorRef = useRef<THREE.Group | null>(null);

  // Camera orbit state
  const isDraggingRef = useRef(false);
  const prevMousePosRef = useRef({ x: 0, y: 0 });
  const orbitAngleRef = useRef({ theta: 0.55, phi: 0.92, radius: 135 });
  const autoRotateRef = useRef(autoRotate);

  useEffect(() => {
    autoRotateRef.current = autoRotate;
  }, [autoRotate]);

  // Initialize Scene & Renderer
  useEffect(() => {
    if (!canvasRef.current || !containerRef.current) return;

    const width = containerRef.current.clientWidth;
    const height = containerRef.current.clientHeight;

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0xF8FAFC);
    sceneRef.current = scene;

    const camera = new THREE.PerspectiveCamera(40, width / height, 0.1, 1000);
    cameraRef.current = camera;

    const renderer = new THREE.WebGLRenderer({
      canvas: canvasRef.current,
      antialias: true,
      alpha: false,
      powerPreference: 'high-performance'
    });
    renderer.setSize(width, height);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.localClippingEnabled = true;
    rendererRef.current = renderer;

    // Studio environment reflection for crisp metallic/plastic PBR shading
    const pmremGenerator = new THREE.PMREMGenerator(renderer);
    const roomEnv = new RoomEnvironment();
    const envTarget = pmremGenerator.fromScene(roomEnv, 0.04);
    scene.environment = envTarget.texture;
    roomEnv.dispose();
    pmremGenerator.dispose();

    // Clipping plane for layer slicer
    const clipPlane = new THREE.Plane(new THREE.Vector3(0, 0, -1), 10);
    clipPlaneRef.current = clipPlane;
    renderer.clippingPlanes = [clipPlane];

    // Lighting
    const ambientLight = new THREE.AmbientLight(0xffffff, 1.4);
    scene.add(ambientLight);

    const keyLight = new THREE.DirectionalLight(0xffffff, 2.2);
    keyLight.position.set(60, 80, 100);
    keyLight.castShadow = true;
    keyLight.shadow.mapSize.width = 1024;
    keyLight.shadow.mapSize.height = 1024;
    keyLight.shadow.camera.near = 10;
    keyLight.shadow.camera.far = 300;
    keyLight.shadow.bias = -0.001;
    scene.add(keyLight);

    const fillLight = new THREE.DirectionalLight(0x93C5FD, 0.9);
    fillLight.position.set(-60, -40, 60);
    scene.add(fillLight);

    const rimLight = new THREE.DirectionalLight(0xFDE68A, 0.6);
    rimLight.position.set(0, -90, -40);
    scene.add(rimLight);

    // Build Plate Grid (Print bed 220x220mm)
    const gridHelper = new THREE.GridHelper(200, 20, 0x94A3B8, 0xCBD5E1);
    gridHelper.rotation.x = Math.PI / 2;
    gridHelper.position.z = -0.05;
    scene.add(gridHelper);

    // Slice Indicator Cutting Plane
    const sliceGroup = new THREE.Group();
    const planeGeo = new THREE.PlaneGeometry(110, 80);
    const planeMat = new THREE.MeshBasicMaterial({
      color: 0x10B981,
      transparent: true,
      opacity: 0.12,
      side: THREE.DoubleSide,
      depthWrite: false
    });
    const planeMesh = new THREE.Mesh(planeGeo, planeMat);
    const edgesGeo = new THREE.EdgesGeometry(planeGeo);
    const edgesMat = new THREE.LineBasicMaterial({ color: 0x34D399, transparent: true, opacity: 0.6 });
    const edgesLine = new THREE.LineSegments(edgesGeo, edgesMat);
    sliceGroup.add(planeMesh);
    sliceGroup.add(edgesLine);
    sliceGroup.visible = false;
    scene.add(sliceGroup);
    sliceIndicatorRef.current = sliceGroup;

    // Base plate surface with subtle print bed texture look
    const bedGeo = new THREE.PlaneGeometry(210, 210);
    const bedMat = new THREE.MeshStandardMaterial({
      color: 0x0F172A,
      roughness: 0.85,
      metalness: 0.1
    });
    const bedMesh = new THREE.Mesh(bedGeo, bedMat);
    bedMesh.position.z = -0.1;
    bedMesh.receiveShadow = true;
    scene.add(bedMesh);

    // Handle Resize
    const handleResize = () => {
      if (!containerRef.current || !renderer || !camera) return;
      const newW = containerRef.current.clientWidth;
      const newH = containerRef.current.clientHeight;
      camera.aspect = newW / newH;
      camera.updateProjectionMatrix();
      renderer.setSize(newW, newH);
    };

    window.addEventListener('resize', handleResize);

    // Animation Loop
    let animId: number;
    const animate = () => {
      animId = requestAnimationFrame(animate);

      if (autoRotateRef.current) {
        orbitAngleRef.current.theta += 0.008;
      }

      // True Z-up spherical coordinates (print bed lies on XY plane, +Z is up)
      const { theta, phi, radius } = orbitAngleRef.current;
      const clampedPhi = Math.max(0.04, Math.min(Math.PI / 2 - 0.02, phi));
      orbitAngleRef.current.phi = clampedPhi;

      camera.position.x = radius * Math.sin(clampedPhi) * Math.sin(theta);
      camera.position.y = -radius * Math.sin(clampedPhi) * Math.cos(theta);
      camera.position.z = radius * Math.cos(clampedPhi);
      camera.lookAt(0, 0, 3.5);

      renderer.render(scene, camera);
    };
    animate();

    return () => {
      cancelAnimationFrame(animId);
      window.removeEventListener('resize', handleResize);
      envTarget.dispose();
      renderer.dispose();
    };
  }, []);

  // Update 3D Model when project configuration changes
  useEffect(() => {
    if (!sceneRef.current) return;
    const scene = sceneRef.current;

    // Remove old model
    if (modelGroupRef.current) {
      scene.remove(modelGroupRef.current);
      modelGroupRef.current.traverse((child) => {
        if ((child as THREE.Mesh).isMesh) {
          (child as THREE.Mesh).geometry.dispose();
          const mat = (child as THREE.Mesh).material;
          if (Array.isArray(mat)) mat.forEach(m => m.dispose());
          else mat.dispose();
        }
      });
    }

    // Build new procedural geometry
    const result = buildOpener3DModel(project);
    modelGroupRef.current = result.group;

    // Apply wireframe and clipping
    result.group.traverse((c) => {
      if ((c as THREE.Mesh).isMesh) {
        const mat = (c as THREE.Mesh).material as THREE.MeshStandardMaterial;
        mat.wireframe = wireframe;
        if (clipPlaneRef.current) {
          mat.clippingPlanes = [clipPlaneRef.current];
        }
        mat.clipShadows = true;
      }
    });

    scene.add(result.group);
  }, [project, wireframe]);

  // Update Layer Slicing Plane & Visual Cut Indicator
  useEffect(() => {
    if (clipPlaneRef.current) {
      if (isSlicingActive) {
        clipPlaneRef.current.constant = sliceHeight;
      } else {
        clipPlaneRef.current.constant = 50; // no clipping, full model visible
      }
    }
    if (sliceIndicatorRef.current) {
      sliceIndicatorRef.current.visible = isSlicingActive;
      sliceIndicatorRef.current.position.z = sliceHeight;
    }
  }, [sliceHeight, isSlicingActive]);

  // Sync with Camera View Prop
  useEffect(() => {
    if (cameraView === 'iso') {
      orbitAngleRef.current = { theta: 0.55, phi: 0.92, radius: 135 };
    } else if (cameraView === 'top') {
      orbitAngleRef.current = { theta: 0.0001, phi: 0.04, radius: 135 };
    } else if (cameraView === 'side') {
      orbitAngleRef.current = { theta: Math.PI / 2, phi: 1.32, radius: 125 };
    } else if (cameraView === 'slot') {
      const effectiveAngle = getSlotEffectiveAngle(project.slot, project.keychain);
      const slotRad = (effectiveAngle * Math.PI) / 180;
      orbitAngleRef.current = { theta: slotRad, phi: 1.28, radius: 80 };
    }
  }, [cameraView, project.slot, project.keychain]);

  // Update Can Simulation Graphic
  useEffect(() => {
    if (!sceneRef.current) return;
    const scene = sceneRef.current;

    if (canSimulationGroupRef.current) {
      scene.remove(canSimulationGroupRef.current);
      canSimulationGroupRef.current.traverse((child) => {
        if ((child as THREE.Mesh).isMesh) {
          (child as THREE.Mesh).geometry.dispose();
          const mat = (child as THREE.Mesh).material;
          if (Array.isArray(mat)) mat.forEach(m => m.dispose());
          else mat.dispose();
        }
      });
      canSimulationGroupRef.current = null;
    }

    if (showCanSimulation) {
      const canGroup = new THREE.Group();
      
      // Aluminum beverage can top rim
      const canRadius = 33;
      const rimGeo = new THREE.TorusGeometry(canRadius, 1.8, 16, 64);
      const metalMat = new THREE.MeshStandardMaterial({
        color: 0xE2E8F0,
        metalness: 0.9,
        roughness: 0.2
      });
      const rimMesh = new THREE.Mesh(rimGeo, metalMat);
      canGroup.add(rimMesh);

      // Can top lid plate
      const lidGeo = new THREE.CircleGeometry(canRadius, 48);
      const lidMesh = new THREE.Mesh(lidGeo, metalMat);
      lidMesh.position.z = -0.5;
      canGroup.add(lidMesh);

      // Metal pull tab / ring
      const tabGeo = new THREE.BoxGeometry(14, 21, 1.2);
      const tabMesh = new THREE.Mesh(tabGeo, metalMat);
      tabMesh.position.set(0, 10, 1.4);
      tabMesh.rotation.x = -0.15; // lifted slightly into the 16x23x4mm mouth slot
      canGroup.add(tabMesh);

      // Position the can so the tab enters the slot of the opener
      const effectiveAngle = getSlotEffectiveAngle(project.slot, project.keychain);
      const slotRad = (effectiveAngle * Math.PI) / 180;
      const slotX = Math.sin(slotRad) * (project.technical.bodyWidth || 34) * 0.49;
      const slotY = -Math.cos(slotRad) * (project.technical.bodyLength * 0.49);

      canGroup.position.set(slotX + Math.sin(slotRad) * 16, slotY - Math.cos(slotRad) * 16, -1);
      canGroup.rotation.z = slotRad;

      scene.add(canGroup);
      canSimulationGroupRef.current = canGroup;
    }
  }, [showCanSimulation, project.slot, project.keychain, project.technical.bodyLength, project.technical.bodyWidth]);

  // Handle Preset Camera Views
  const setPresetView = (view: 'iso' | 'top' | 'side' | 'slot') => {
    setCameraView(view);
    setAutoRotate(false);
    if (view === 'iso') {
      orbitAngleRef.current = { theta: 0.55, phi: 0.92, radius: 135 };
    } else if (view === 'top') {
      orbitAngleRef.current = { theta: 0.0001, phi: 0.04, radius: 135 };
    } else if (view === 'side') {
      orbitAngleRef.current = { theta: Math.PI / 2, phi: 1.32, radius: 125 };
    } else if (view === 'slot') {
      const effectiveAngle = getSlotEffectiveAngle(project.slot, project.keychain);
      const slotRad = (effectiveAngle * Math.PI) / 180;
      orbitAngleRef.current = { theta: slotRad, phi: 1.28, radius: 80 };
    }
  };

  // Pointer Interaction for Smooth 3D Orbiting
  const handlePointerDown = (e: React.PointerEvent) => {
    isDraggingRef.current = true;
    prevMousePosRef.current = { x: e.clientX, y: e.clientY };
    (e.target as HTMLElement).setPointerCapture(e.pointerId);
  };

  const handlePointerMove = (e: React.PointerEvent) => {
    if (!isDraggingRef.current) return;
    const deltaX = e.clientX - prevMousePosRef.current.x;
    const deltaY = e.clientY - prevMousePosRef.current.y;
    prevMousePosRef.current = { x: e.clientX, y: e.clientY };

    orbitAngleRef.current.theta -= deltaX * 0.008;
    orbitAngleRef.current.phi -= deltaY * 0.008;
    setAutoRotate(false);
  };

  const handlePointerUp = (e: React.PointerEvent) => {
    isDraggingRef.current = false;
    try {
      (e.target as HTMLElement).releasePointerCapture(e.pointerId);
    } catch {}
  };

  const handleWheel = (e: React.WheelEvent) => {
    e.preventDefault();
    orbitAngleRef.current.radius = Math.max(40, Math.min(260, orbitAngleRef.current.radius + e.deltaY * 0.08));
  };

  return (
    <div 
      ref={containerRef} 
      id="viewport-3d-container"
      className="relative w-full h-full min-h-[480px] bg-slate-900 overflow-hidden select-none flex flex-col justify-between"
    >
      {/* Three.js Canvas */}
      <canvas
        ref={canvasRef}
        id="threejs-canvas"
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onWheel={handleWheel}
        className="w-full h-full absolute inset-0 cursor-grab active:cursor-grabbing touch-none"
      />

      {/* Top Floating Overlay Controls */}
      <div className="relative z-10 p-4 flex flex-wrap items-center justify-between gap-3 pointer-events-none">
        {/* View Angles */}
        <div className="flex items-center bg-slate-950/90 p-1 rounded-xl border border-slate-700/60 shadow-lg pointer-events-auto">
          <button
            id="btn-view-iso"
            onClick={() => setPresetView('iso')}
            className={`px-3 py-1.5 text-xs font-semibold rounded-lg transition-all ${
              cameraView === 'iso' ? 'bg-emerald-500 text-slate-950 shadow' : 'text-slate-300 hover:text-white'
            }`}
          >
            Perspectiva
          </button>
          <button
            id="btn-view-top"
            onClick={() => setPresetView('top')}
            className={`px-3 py-1.5 text-xs font-semibold rounded-lg transition-all ${
              cameraView === 'top' ? 'bg-emerald-500 text-slate-950 shadow' : 'text-slate-300 hover:text-white'
            }`}
          >
            Topo (Z)
          </button>
          <button
            id="btn-view-side"
            onClick={() => setPresetView('side')}
            className={`px-3 py-1.5 text-xs font-semibold rounded-lg transition-all ${
              cameraView === 'side' ? 'bg-emerald-500 text-slate-950 shadow' : 'text-slate-300 hover:text-white'
            }`}
          >
            Perfil (X/Y)
          </button>
          <button
            id="btn-view-slot"
            onClick={() => setPresetView('slot')}
            className={`px-3 py-1.5 text-xs font-semibold rounded-lg transition-all ${
              cameraView === 'slot' ? 'bg-emerald-500 text-slate-950 shadow' : 'text-slate-300 hover:text-white'
            }`}
          >
            Foco na Boca 🥫
          </button>
        </div>

        {/* View Mode Badges */}
        <div className="flex items-center gap-2 pointer-events-auto">
          <button
            id="btn-toggle-can-sim"
            onClick={() => setShowCanSimulation(!showCanSimulation)}
            className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium border transition-all ${
              showCanSimulation 
                ? 'bg-amber-500/20 text-amber-300 border-amber-500/50 shadow-sm shadow-amber-500/20' 
                : 'bg-slate-950/70 text-slate-300 border-slate-700 hover:text-white'
            }`}
          >
            <Sparkles className="w-3.5 h-3.5 text-amber-400" />
            Simular Encaixe da Lata
          </button>

          <button
            id="btn-toggle-dimensions"
            onClick={() => setShowDimensions(!showDimensions)}
            className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium border transition-all ${
              showDimensions 
                ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/50' 
                : 'bg-slate-950/70 text-slate-300 border-slate-700 hover:text-white'
            }`}
          >
            <Ruler className="w-3.5 h-3.5" />
            Cotas Técnicas
          </button>

          <button
            id="btn-toggle-wireframe"
            onClick={() => setWireframe(!wireframe)}
            className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium border transition-all ${
              wireframe 
                ? 'bg-blue-500/20 text-blue-300 border-blue-500/50' 
                : 'bg-slate-950/70 text-slate-300 border-slate-700 hover:text-white'
            }`}
          >
            <Box className="w-3.5 h-3.5" />
            Malha (Wireframe)
          </button>

          <button
            id="btn-toggle-autorotate"
            onClick={() => setAutoRotate(!autoRotate)}
            className={`p-1.5 rounded-lg border transition-all ${
              autoRotate 
                ? 'bg-emerald-500 text-slate-950 border-emerald-400' 
                : 'bg-slate-950/70 text-slate-300 border-slate-700 hover:text-white'
            }`}
            title="Giro Automático"
          >
            <RotateCw className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Floating Caliper Dimension Annotations */}
      {showDimensions && (
        <div className="absolute top-20 left-4 z-10 pointer-events-none flex flex-col gap-2">
          <div className="bg-slate-950/90 px-3 py-2 rounded-xl border border-slate-800 text-slate-200 shadow-xl max-w-xs text-xs space-y-1">
            <div className="flex items-center justify-between text-emerald-400 font-bold border-b border-slate-800 pb-1">
              <span>Mecânica Calibrada</span>
              <span className="bg-emerald-950 text-emerald-300 px-1.5 py-0.5 rounded text-[10px] font-mono">
                {project.slot.width}×{project.slot.depth}×{project.slot.height}mm
              </span>
            </div>
            <div className="grid grid-cols-2 gap-x-3 gap-y-0.5 pt-1 text-[11px]">
              <span className="text-slate-400">Comprimento:</span>
              <span className="font-mono text-right text-slate-200">{project.technical.bodyLength} mm</span>
              
              <span className="text-slate-400">Espessura total:</span>
              <span className="font-mono text-right text-slate-200">{project.technical.bodyHeight} mm</span>

              <span className="text-slate-400">Entrada da fenda:</span>
              <span className="font-mono text-right text-amber-400 font-bold">{project.slot.width} mm</span>

              <span className="text-slate-400">Profundidade:</span>
              <span className="font-mono text-right text-amber-400 font-bold">{project.slot.depth} mm</span>

              <span className="text-slate-400">Altura fenda:</span>
              <span className="font-mono text-right text-amber-400 font-bold">{project.slot.height} mm</span>

              <span className="text-slate-400">Chanfro interno:</span>
              <span className="font-mono text-right text-emerald-400 font-bold">
                {project.slot.chamferAngle ?? 45}° ({(project.slot.chamferDepth ?? 2.2).toFixed(1)}mm)
              </span>

              <span className="text-slate-400">Posição abridor:</span>
              <span className="font-mono text-right text-amber-300">
                {project.slot.oppositeToRing ? 'Oposto à argola' : `${getSlotEffectiveAngle(project.slot, project.keychain)}°`}
              </span>

              <span className="text-slate-400">Furo chaveiro:</span>
              <span className="font-mono text-right text-cyan-400">
                {project.keychain.type !== 'none' ? `Ø ${project.keychain.holeDiameter} mm` : 'Sem furo'}
              </span>
            </div>
            <div className="text-[10px] text-emerald-400/90 pt-1 flex items-center gap-1">
              <span>✓ Apoio na mesa: Z = 0.0mm (Sem suportes)</span>
            </div>
          </div>
        </div>
      )}

      {/* Bottom Floating Slice & Layer Height Bar */}
      <div className="relative z-10 p-4 pointer-events-none flex flex-wrap items-end justify-between gap-4">
        {/* Layer Slice Inspector */}
        <div className="bg-slate-950/90 px-4 py-2.5 rounded-xl border border-slate-800 text-slate-200 shadow-xl pointer-events-auto flex items-center gap-3">
          <button
            onClick={() => setIsSlicingActive(!isSlicingActive)}
            className={`p-1.5 rounded-lg border transition-all ${
              isSlicingActive
                ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/50'
                : 'bg-slate-800 text-slate-400 border-slate-700 hover:text-white'
            }`}
            title={isSlicingActive ? 'Fatiamento Ativo (Clique para ver 100%)' : 'Ativar Fatiamento'}
          >
            <Layers className="w-4 h-4 text-emerald-400 shrink-0" />
          </button>
          <div className="flex flex-col">
            <div className="flex items-center justify-between text-[11px] font-medium text-slate-400">
              <span className="flex items-center gap-1.5">
                <span>Corte de Camadas (Z)</span>
                {isSlicingActive ? (
                  <span className="bg-emerald-500/20 text-emerald-400 px-1.5 py-0.2 rounded text-[9px] font-bold">ATIVO</span>
                ) : (
                  <span className="bg-slate-800 text-slate-400 px-1.5 py-0.2 rounded text-[9px]">100%</span>
                )}
              </span>
              <span className="font-mono text-emerald-400 font-bold ml-3">
                {isSlicingActive ? `${sliceHeight.toFixed(1)} mm` : 'Total'}
              </span>
            </div>
            <input
              id="slider-slice-height"
              type="range"
              min="0.4"
              max="10.0"
              step="0.2"
              value={sliceHeight}
              onChange={(e) => {
                const val = parseFloat(e.target.value);
                setSliceHeight(val);
                if (!isSlicingActive) setIsSlicingActive(true);
              }}
              className="w-36 md:w-48 h-1.5 bg-slate-700 rounded-lg appearance-none cursor-pointer accent-emerald-500"
            />
          </div>
          {isSlicingActive && (
            <button
              onClick={() => {
                setIsSlicingActive(false);
                setSliceHeight(10);
              }}
              className="text-[10px] px-2 py-1 rounded bg-slate-800 hover:bg-slate-700 text-slate-300 transition-colors"
            >
              100%
            </button>
          )}
        </div>

        {/* Mesa de Impressão Status */}
        <div className="bg-slate-950/90 px-3 py-1.5 rounded-lg border border-slate-800/80 text-[11px] text-slate-400 flex items-center gap-2 pointer-events-none">
          <span className="w-2 h-2 rounded-full bg-emerald-500"></span>
          <span>Mesa 3D: 220×220 mm • Bambu / Orca / Prusa Ready</span>
        </div>
      </div>
    </div>
  );
};
