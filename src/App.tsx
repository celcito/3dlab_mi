import React, { useState, useEffect } from 'react';
import { OpenerProject } from './types';
import { PencilCaseProject } from './types/pencilCase';
import { ART_PRESETS, DEFAULT_BODY_COLOR } from './data/presets';
import { DEFAULT_PENCIL_CASE_PROJECT } from './data/pencilCasePresets';
import { Viewer3D } from './components/Viewer3D';
import { SidebarControls } from './components/SidebarControls';
import { Header, StudioPage } from './components/Header';
import { SvgConverterModal } from './components/SvgConverterModal';
import { HelpModal } from './components/HelpModal';
import { ModelingStudio } from './components/modeling/ModelingStudio';
import { PencilCaseStudio } from './components/pencilCase/PencilCaseStudio';
import { exportTo3MF, exportToSTL, triggerDownload } from './utils/exporters';
import {
  exportPencilCaseTo3MF,
  exportPencilCaseToSTL,
} from './utils/pencilCaseExporters';
import {
  loadLastPencilCaseSession,
  saveLastPencilCaseSession,
} from './utils/pencilCaseStorage';
import { Check } from 'lucide-react';

// Read current page from URL hash
const getPageFromHash = (): StudioPage => {
  if (typeof window === 'undefined') return 'opener';
  const hash = window.location.hash.toLowerCase();
  if (hash.includes('estojo') || hash.includes('pencil')) {
    return 'pencil_case';
  }
  if (hash.includes('modelador') || hash.includes('modeler')) {
    return 'modeler';
  }
  return 'opener';
};

export default function App() {
  const [activeMode, setActiveMode] = useState<StudioPage>(getPageFromHash);
  const [pencilCaseProject, setPencilCaseProject] = useState<PencilCaseProject>(() =>
    loadLastPencilCaseSession(DEFAULT_PENCIL_CASE_PROJECT)
  );

  // Auto-persist working pencil case configuration locally
  useEffect(() => {
    const timer = window.setTimeout(() => {
      saveLastPencilCaseSession(pencilCaseProject);
    }, 350);
    return () => window.clearTimeout(timer);
  }, [pencilCaseProject]);

  // Sync with browser URL hash change (back/forward navigation and direct links)
  useEffect(() => {
    const handleHashChange = () => {
      const page = getPageFromHash();
      setActiveMode(page);
    };

    window.addEventListener('hashchange', handleHashChange);
    return () => window.removeEventListener('hashchange', handleHashChange);
  }, []);

  // Update document title and sync hash when page changes
  useEffect(() => {
    if (activeMode === 'modeler') {
      document.title = 'Modelador 3D CAD & Booleanas | Studio 3D';
    } else if (activeMode === 'pencil_case') {
      document.title = 'Configurador de Estojo Infantil 3D | Studio 3D';
    } else {
      document.title = 'Gerador de Abridor de Latas 3D | Studio 3D';
    }
  }, [activeMode]);

  const navigateTo = (page: StudioPage) => {
    setActiveMode(page);
    window.location.hash =
      page === 'modeler'
        ? '/modelador'
        : page === 'pencil_case'
          ? '/estojo'
          : '/abridor';
  };

  // Default project matching exact user prompt specifications
  const [project, setProject] = useState<OpenerProject>({
    name: 'Abridor Chaveiro 3D',
    body: {
      shape: 'silhouette', // Silhueta da Arte Ativa
      silhouetteOffset: 1.0, // +1mm
      bodyColor: DEFAULT_BODY_COLOR // #67CE22
    },
    technical: {
      bodyLength: 66, // 66mm
      bodyHeight: 6.5, // 6.5mm (recomendado 6.0mm a 7.0mm)
      cornerRadius: 6, // 6mm
      bodyWidth: 34
    },
    keychain: {
      type: 'external_ring', // Argola Externa
      position: 'top', // Topo (Superior)
      offsetX: 0.0, // 0.0 mm
      offsetY: -3.5, // -3.5 mm
      holeDiameter: 4.2, // 4.2mm Padrão
      outerDiameter: 9.0, // 9.0 mm
      wallThickness: 2.4, // 2.4 mm (Recomendado >= 2.0mm)
      ringHeightZ: 3.8, // 3.8 mm
      tableLockZ: true // Z = 0.0 mm travada na mesa
    },
    slot: {
      angle: 0, // 0° = Borda Inferior / Base (ao contrário da argola no topo)
      presetEdge: 'bottom',
      oppositeToRing: true, // O abridor deve ser ao contrário da argola
      width: 16, // 16mm
      depth: 23, // 23mm
      height: 4.0, // 4mm
      lipBevel: 1.6, // Chanfro do gancho de apoio (latch hook)
      chamferAngle: 45, // Chanfro de 45° pra dentro da peça
      chamferDepth: 2.2, // Profundidade do chanfro pra dentro da peça
      chamferType: 'inward_hook'
    },
    art: {
      hasArt: true,
      activePresetId: 'cactus', // Cacto Fofinho com Flor
      customImage: null,
      customSvg: null,
      removeBackground: true,
      backgroundTolerance: 40, // Tolerância 40
      discardLooseElements: true, // Descartar folhas/logos soltos em volta
      reliefHeight: 1.5, // 1.5mm
      smoothingQuality: 'high', // Alta Definição
      layers: ART_PRESETS[0].layers
    }
  });

  const [isSvgModalOpen, setIsSvgModalOpen] = useState(false);
  const [isHelpModalOpen, setIsHelpModalOpen] = useState(false);
  const [isExporting, setIsExporting] = useState(false);
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  // Layer-by-layer slicer inspection state
  const maxModelHeight = project.technical.bodyHeight + (project.art.hasArt ? project.art.reliefHeight : 0);
  const [sliceHeight, setSliceHeight] = useState<number>(maxModelHeight);
  const [isSlicingActive, setIsSlicingActive] = useState<boolean>(false);
  const [cameraView, setCameraView] = useState<'iso' | 'top' | 'side' | 'slot'>('iso');

  const showToast = (msg: string) => {
    setToastMessage(msg);
    setTimeout(() => setToastMessage(null), 3500);
  };

  // Download 3MF multi-color package
  const handleDownload3MF = async () => {
    try {
      setIsExporting(true);
      const blob = await exportTo3MF(project);
      triggerDownload(blob, `Abridor_Latas_3D_${project.technical.bodyLength}mm_multicolor.3mf`);
      showToast('Arquivo .3MF multicolor exportado com sucesso para Bambu Studio / OrcaSlicer!');
    } catch (err) {
      console.error(err);
      showToast('Erro ao exportar arquivo 3MF.');
    } finally {
      setIsExporting(false);
    }
  };

  // Download STL binary mesh
  const handleDownloadSTL = () => {
    try {
      const blob = exportToSTL(project);
      triggerDownload(blob, `Abridor_Latas_3D_${project.technical.bodyLength}mm.stl`);
      showToast('Arquivo .STL pronto para impressão 3D baixado!');
    } catch (err) {
      console.error(err);
      showToast('Erro ao exportar arquivo STL.');
    }
  };

  // Export Pencil Case STL
  const handleExportPencilCaseSTL = (part: 'all' | 'base' | 'lid') => {
    try {
      const safeName = (pencilCaseProject.name.text || 'estojo')
        .trim()
        .replace(/[^a-zA-Z0-9_-]/g, '_');
      const blob = exportPencilCaseToSTL(pencilCaseProject, part);
      const suffix = part === 'base' ? 'base' : part === 'lid' ? 'tampa' : 'completo';
      triggerDownload(blob, `Estojo_Infantil_${safeName}_${suffix}.stl`);
      showToast(`STL do estojo (${suffix}) exportado com sucesso!`);
    } catch (err) {
      console.error(err);
      showToast('Erro ao exportar STL do estojo.');
    }
  };

  // Export Pencil Case multicolor 3MF
  const handleExportPencilCase3MF = async () => {
    try {
      setIsExporting(true);
      const safeName = (pencilCaseProject.name.text || 'estojo')
        .trim()
        .replace(/[^a-zA-Z0-9_-]/g, '_');
      const blob = await exportPencilCaseTo3MF(pencilCaseProject);
      triggerDownload(blob, `Estojo_Infantil_${safeName}_multicolor.3mf`);
      showToast('Arquivo .3MF multicolor do estojo exportado com sucesso!');
    } catch (err) {
      console.error(err);
      showToast('Erro ao exportar 3MF do estojo.');
    } finally {
      setIsExporting(false);
    }
  };

  // Apply SVG Converter result
  const handleApplySvg = (svgContent: string, reinforcedThickness: number) => {
    setProject(prev => ({
      ...prev,
      art: {
        ...prev.art,
        hasArt: true,
        customSvg: svgContent,
        reliefHeight: Math.max(1.2, reinforcedThickness + 0.4)
      }
    }));
    showToast(`SVG otimizado com reforço de parede +${reinforcedThickness}mm aplicado!`);
  };

  return (
    <div className="flex flex-col h-screen w-screen bg-slate-950 text-slate-100 overflow-hidden font-sans">
      {/* Top Header */}
      <Header
        project={project}
        activeMode={activeMode}
        onNavigate={navigateTo}
        onDownload3MF={
          activeMode === 'pencil_case' ? handleExportPencilCase3MF : handleDownload3MF
        }
        onDownloadSTL={
          activeMode === 'pencil_case'
            ? () => handleExportPencilCaseSTL('all')
            : handleDownloadSTL
        }
        isExporting={isExporting}
        onOpenHelp={() => setIsHelpModalOpen(true)}
      />

      {/* Main Workspace based on active mode / page */}
      {activeMode === 'modeler' ? (
        <div className="flex-1 overflow-hidden">
          <ModelingStudio
            project={project}
            onUpdateProject={setProject}
            onSwitchToOpenerStudio={() => navigateTo('opener')}
          />
        </div>
      ) : activeMode === 'pencil_case' ? (
        <div className="flex-1 overflow-hidden">
          <PencilCaseStudio
            project={pencilCaseProject}
            setProject={setPencilCaseProject}
            onExportSTL={handleExportPencilCaseSTL}
            onExport3MF={handleExportPencilCase3MF}
            isExporting={isExporting}
          />
        </div>
      ) : (
        <div className="flex-1 flex flex-col md:flex-row overflow-hidden relative">
          {/* Left Interactive Parameter Controls */}
          <SidebarControls
            project={project}
            setProject={setProject}
            onOpenSvgConverter={() => setIsSvgModalOpen(true)}
            onOpenModeler={() => navigateTo('modeler')}
            onDownload3MF={handleDownload3MF}
            onDownloadSTL={handleDownloadSTL}
            isExporting={isExporting}
            sliceHeight={sliceHeight}
            setSliceHeight={setSliceHeight}
            isSlicingActive={isSlicingActive}
            setIsSlicingActive={setIsSlicingActive}
            onFocusSlotView={() => setCameraView('slot')}
          />

          {/* Right 3D Interactive Viewport */}
          <main className="flex-1 h-[50vh] md:h-full relative overflow-hidden bg-slate-900">
            <Viewer3D
              project={project}
              sliceHeight={sliceHeight}
              setSliceHeight={setSliceHeight}
              isSlicingActive={isSlicingActive}
              setIsSlicingActive={setIsSlicingActive}
              cameraView={cameraView}
              setCameraView={setCameraView}
            />
          </main>
        </div>
      )}

      {/* SVG Converter Modal */}
      <SvgConverterModal
        isOpen={isSvgModalOpen}
        onClose={() => setIsSvgModalOpen(false)}
        onApplySvg={handleApplySvg}
      />

      {/* Help & 3D Printing Specs Guide */}
      <HelpModal
        isOpen={isHelpModalOpen}
        onClose={() => setIsHelpModalOpen(false)}
      />

      {/* Notification Toast */}
      {toastMessage && (
        <div className="fixed bottom-6 right-6 z-50 bg-emerald-500 text-slate-950 px-4 py-2.5 rounded-xl shadow-2xl font-bold text-xs flex items-center gap-2 border border-emerald-400 animate-in fade-in slide-in-from-bottom-2">
          <Check className="w-4 h-4 text-slate-950 stroke-[3]" />
          <span>{toastMessage}</span>
        </div>
      )}
    </div>
  );
}
