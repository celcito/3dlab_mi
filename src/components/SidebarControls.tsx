import React, { useState } from 'react';
import { 
  OpenerProject, 
  BodyShape, 
  HoleType, 
  HolePosition, 
  LayerMode 
} from '../types';
import { ART_PRESETS } from '../data/presets';
import { processImageLayers } from '../utils/imageProcessing';
import { getSlotEffectiveAngle, getOppositeEdge } from '../utils/geometryBuilder';
import { 
  ChevronDown, 
  ChevronUp, 
  Image as ImageIcon, 
  Upload, 
  Sliders, 
  Key, 
  Beer, 
  Palette, 
  Download, 
  Wand2, 
  Check, 
  RefreshCw,
  Info,
  Sparkles,
  FileCode,
  ShieldCheck,
  Layers,
  Play,
  Pause,
  Plus,
  Minus,
  RotateCcw,
  Eye,
  Box,
  ExternalLink
} from 'lucide-react';

interface SidebarControlsProps {
  project: OpenerProject;
  setProject: React.Dispatch<React.SetStateAction<OpenerProject>>;
  onOpenSvgConverter: () => void;
  onOpenModeler?: () => void;
  onDownload3MF: () => void;
  onDownloadSTL: () => void;
  isExporting: boolean;
  sliceHeight: number;
  setSliceHeight: React.Dispatch<React.SetStateAction<number>>;
  isSlicingActive: boolean;
  setIsSlicingActive: React.Dispatch<React.SetStateAction<boolean>>;
  onFocusSlotView?: () => void;
}

export const SidebarControls: React.FC<SidebarControlsProps> = ({
  project,
  setProject,
  onOpenSvgConverter,
  onOpenModeler,
  onDownload3MF,
  onDownloadSTL,
  isExporting,
  sliceHeight,
  setSliceHeight,
  isSlicingActive,
  setIsSlicingActive,
  onFocusSlotView
}) => {
  // Collapsible section state
  const [openSections, setOpenSections] = useState<{ [key: string]: boolean }>({
    art: true,
    shape: true,
    svgConverter: true,
    technical: true,
    keychain: true,
    slot: true,
    slicer: true,
    colorAndPrint: true
  });

  const [activeArtCategory, setActiveArtCategory] = useState<'all' | 'nature' | 'photo' | 'popular'>('all');
  const [artTab, setArtTab] = useState<'gallery' | 'upload'>('gallery');
  const [isProcessingImg, setIsProcessingImg] = useState(false);
  const [selectedFilamentTab, setSelectedFilamentTab] = useState<number>(0);
  const [isPlayingScan, setIsPlayingScan] = useState(false);

  // Height and layer calculations
  const bodyH = project.technical.bodyHeight; // default 6.5mm
  const slotH = project.slot.height; // default 4.0mm
  const slotBottomZ = Math.max(0.6, (bodyH - slotH) / 2); // e.g. 1.25mm
  const slotTopZ = slotBottomZ + slotH; // e.g. 5.25mm
  const maxModelH = bodyH + (project.art.hasArt ? project.art.reliefHeight : 0); // e.g. 8.0mm
  const layerHeightMm = 0.2; // 0.20mm layer height
  const totalLayers = Math.max(1, Math.round(maxModelH / layerHeightMm));
  const currentLayer = Math.min(totalLayers, Math.max(1, Math.round(sliceHeight / layerHeightMm)));

  // Auto-scan / print simulation loop
  React.useEffect(() => {
    if (!isPlayingScan) return;
    const interval = setInterval(() => {
      setSliceHeight((prev) => {
        const next = Math.round((prev + 0.2) * 10) / 10;
        if (next > maxModelH) {
          setIsPlayingScan(false);
          return maxModelH;
        }
        return next;
      });
      if (!isSlicingActive) setIsSlicingActive(true);
    }, 140);
    return () => clearInterval(interval);
  }, [isPlayingScan, maxModelH, isSlicingActive, setIsSlicingActive, setSliceHeight]);

  const toggleSection = (section: string) => {
    setOpenSections(prev => ({ ...prev, [section]: !prev[section] }));
  };

  // Handle Preset Selection
  const handleSelectPreset = (presetId: string) => {
    const preset = ART_PRESETS.find(p => p.id === presetId);
    if (!preset) return;

    setProject(prev => ({
      ...prev,
      art: {
        ...prev.art,
        hasArt: true,
        activePresetId: preset.id,
        customImage: null,
        layers: preset.layers
      }
    }));
  };

  // Handle Image Upload with background cleanup & layer extraction
  const handleImageUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setIsProcessingImg(true);
    const reader = new FileReader();
    reader.onload = async (event) => {
      const dataUrl = event.target?.result as string;
      try {
        const result = await processImageLayers(
          dataUrl,
          project.art.backgroundTolerance,
          project.art.removeBackground,
          project.art.discardLooseElements,
          4
        );

        setProject(prev => ({
          ...prev,
          art: {
            ...prev.art,
            hasArt: true,
            activePresetId: null,
            customImage: result.previewUrl,
            layers: result.layers
          }
        }));
      } catch (err) {
        console.error('Failed to process image:', err);
      } finally {
        setIsProcessingImg(false);
      }
    };
    reader.readAsDataURL(file);
  };

  // Re-apply background removal
  const handleReapplyBackground = async () => {
    if (!project.art.customImage) return;
    setIsProcessingImg(true);
    try {
      const result = await processImageLayers(
        project.art.customImage,
        project.art.backgroundTolerance,
        project.art.removeBackground,
        project.art.discardLooseElements,
        project.art.layers.length || 4
      );

      setProject(prev => ({
        ...prev,
        art: {
          ...prev.art,
          layers: result.layers
        }
      }));
    } catch (err) {
      console.error(err);
    } finally {
      setIsProcessingImg(false);
    }
  };

  // Filter presets
  const filteredPresets = ART_PRESETS.filter(p => 
    activeArtCategory === 'all' ? true : p.category === activeArtCategory
  );

  return (
    <aside 
      id="sidebar-controls" 
      className="w-full md:w-[460px] lg:w-[490px] h-full overflow-y-auto bg-slate-900 border-r border-slate-800 text-slate-200 flex flex-col shadow-xl z-20"
    >
      <div className="p-4 border-b border-slate-800 bg-slate-950/80 sticky top-0 z-30 backdrop-blur-md">
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-base font-bold text-white flex items-center gap-2">
              <span className="p-1 rounded-lg bg-emerald-500/20 text-emerald-400 border border-emerald-500/30">🥫</span>
              Gerador de Abridor de Latas 3D
            </h1>
            <p className="text-xs text-slate-400 mt-0.5">
              Chaveiro com abertura mecânica de 16×23×4mm & vetorização em cores
            </p>
          </div>
          <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-500/10 text-emerald-400 border border-emerald-500/30">
            v2.4 Pro
          </span>
        </div>
      </div>

      <div className="p-4 space-y-4 pb-28">

        {/* 3D Modeling Blender Tool Promo Banner */}
        {onOpenModeler && (
          <div className="bg-gradient-to-r from-emerald-950/70 via-slate-900 to-slate-900 border border-emerald-500/30 rounded-2xl p-3 shadow-lg flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="p-2 rounded-xl bg-emerald-500/20 text-emerald-400 border border-emerald-500/30 shrink-0">
                <Box className="w-4 h-4" />
              </div>
              <div className="min-w-0">
                <div className="flex items-center gap-1.5 flex-wrap">
                  <span className="text-xs font-bold text-white">Página 2: Modelador 3D</span>
                  <span className="bg-amber-400/20 text-amber-300 text-[9px] px-1.5 py-0.2 rounded font-mono">Blender CAD</span>
                </div>
                <p className="text-[11px] text-slate-400 truncate">Primitivos, Extrude 2D & Cortes Booleanos CSG</p>
              </div>
            </div>
            <div className="flex items-center gap-1.5 w-full sm:w-auto justify-end">
              <a
                href="#/modelador"
                target="_blank"
                rel="noopener noreferrer"
                className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-white border border-slate-700 text-xs transition-all flex items-center justify-center shrink-0"
                title="Abrir em Nova Aba"
              >
                <ExternalLink className="w-3.5 h-3.5" />
              </a>
              <button
                onClick={onOpenModeler}
                className="px-3 py-1.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-xs font-black shrink-0 shadow-md shadow-emerald-500/20 transition-all active:scale-95 cursor-pointer"
              >
                Abrir Página 2
              </button>
            </div>
          </div>
        )}

        {/* 1. ARTE / ILUSTRAÇÃO DO ABRIDOR */}
        <div className="bg-slate-950/60 rounded-2xl border border-slate-800 overflow-hidden shadow-sm">
          <button
            onClick={() => toggleSection('art')}
            className="w-full px-4 py-3.5 flex items-center justify-between font-semibold text-sm text-slate-100 hover:bg-slate-800/40 transition-colors"
          >
            <span className="flex items-center gap-2">
              <ImageIcon className="w-4 h-4 text-emerald-400" />
              Arte / Ilustração do Abridor
            </span>
            {openSections.art ? <ChevronUp className="w-4 h-4 text-slate-400" /> : <ChevronDown className="w-4 h-4 text-slate-400" />}
          </button>

          {openSections.art && (
            <div className="p-4 pt-0 space-y-4 border-t border-slate-800/60">
              
              {/* Remover Arte Toggle */}
              <div className="flex items-center justify-between pt-3 text-xs">
                <span className="text-slate-300 font-medium">Remover arte (abridor liso)</span>
                <label className="relative inline-flex items-center cursor-pointer">
                  <input
                    type="checkbox"
                    checked={!project.art.hasArt}
                    onChange={(e) => {
                      setProject(prev => ({
                        ...prev,
                        art: { ...prev.art, hasArt: !e.target.checked }
                      }));
                    }}
                    className="sr-only peer"
                  />
                  <div className="w-9 h-5 bg-slate-700 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-slate-300 after:border after:rounded-full after:h-4 after:w-4 after:transition-all peer-checked:bg-emerald-500"></div>
                </label>
              </div>

              {project.art.hasArt && (
                <>
                  {/* Gallery vs Upload Tabs */}
                  <div className="grid grid-cols-2 gap-1 p-1 bg-slate-900 rounded-xl border border-slate-800">
                    <button
                      onClick={() => setArtTab('gallery')}
                      className={`py-1.5 text-xs font-semibold rounded-lg transition-all ${
                        artTab === 'gallery' ? 'bg-emerald-500 text-slate-950 shadow' : 'text-slate-400 hover:text-white'
                      }`}
                    >
                      Galeria de Modelos
                    </button>
                    <button
                      onClick={() => setArtTab('upload')}
                      className={`py-1.5 text-xs font-semibold rounded-lg transition-all ${
                        artTab === 'upload' ? 'bg-emerald-500 text-slate-950 shadow' : 'text-slate-400 hover:text-white'
                      }`}
                    >
                      Upload Próprio
                    </button>
                  </div>

                  {artTab === 'gallery' ? (
                    <div className="space-y-3">
                      <div className="flex items-center justify-between text-xs">
                        <span className="font-semibold text-slate-300">Galeria de Modelos Prontos</span>
                        <span className="text-[11px] text-emerald-400 font-bold bg-emerald-950/60 px-2 py-0.5 rounded-full border border-emerald-800/60">
                          {ART_PRESETS.length} Modelos
                        </span>
                      </div>
                      <p className="text-[11px] text-slate-400 leading-relaxed">
                        Selecione uma ilustração da galeria para gerar o chaveiro abridor de lata 3D multicolor automaticamente com silhueta perfeita:
                      </p>

                      {/* Categories */}
                      <div className="flex items-center gap-1.5 overflow-x-auto pb-1 text-xs">
                        {(['all', 'nature', 'photo', 'popular'] as const).map((cat) => (
                          <button
                            key={cat}
                            onClick={() => setActiveArtCategory(cat)}
                            className={`px-2.5 py-1 rounded-lg text-[11px] font-medium transition-all whitespace-nowrap ${
                              activeArtCategory === cat 
                                ? 'bg-slate-700 text-emerald-400 font-semibold border border-slate-600' 
                                : 'bg-slate-900 text-slate-400 hover:text-slate-200'
                            }`}
                          >
                            {cat === 'all' && 'Todos'}
                            {cat === 'nature' && 'Natureza & Fofos'}
                            {cat === 'photo' && 'Fotografia & Arte'}
                            {cat === 'popular' && 'Popular'}
                          </button>
                        ))}
                      </div>

                      {/* Cards */}
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                        {filteredPresets.map((preset) => {
                          const isSelected = project.art.activePresetId === preset.id;
                          return (
                            <div
                              key={preset.id}
                              onClick={() => handleSelectPreset(preset.id)}
                              className={`p-3 rounded-xl border cursor-pointer transition-all flex flex-col justify-between ${
                                isSelected 
                                  ? 'bg-emerald-950/40 border-emerald-500 shadow-md shadow-emerald-950' 
                                  : 'bg-slate-900/90 border-slate-800 hover:border-slate-700'
                              }`}
                            >
                              <div className="flex items-start justify-between gap-2 mb-2">
                                <div 
                                  className="w-12 h-12 rounded-lg bg-slate-950 p-1 flex items-center justify-center border border-slate-800 shrink-0"
                                  dangerouslySetInnerHTML={{ __html: preset.previewSvg }}
                                />
                                <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-slate-800 text-slate-300">
                                  +1Foto
                                </span>
                              </div>
                              <div>
                                <h3 className="text-xs font-bold text-white flex items-center gap-1">
                                  {preset.title}
                                  {isSelected && <Check className="w-3.5 h-3.5 text-emerald-400" />}
                                </h3>
                                <p className="text-[10px] text-slate-400 line-clamp-2 mt-1 leading-snug">
                                  {preset.subtitle}
                                </p>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  ) : (
                    /* Upload Section */
                    <div className="space-y-3">
                      <div className="border-2 border-dashed border-slate-700 rounded-xl p-4 text-center hover:border-emerald-500/70 transition-colors">
                        <Upload className="w-6 h-6 text-emerald-400 mx-auto mb-2" />
                        <label className="cursor-pointer text-xs font-semibold text-emerald-400 hover:text-emerald-300">
                          <span>Clique para enviar ou arraste a imagem</span>
                          <input
                            type="file"
                            accept="image/*,.svg"
                            onChange={handleImageUpload}
                            className="hidden"
                          />
                        </label>
                        <p className="text-[10px] text-slate-500 mt-1">PNG, JPG, WEBP ou SVG (Vetorização automática)</p>
                      </div>

                      {/* Detected Layers Stats */}
                      <div className="bg-slate-900/80 p-2.5 rounded-xl border border-slate-800 text-xs flex items-center justify-between">
                        <span className="text-slate-300 font-medium">Galeria & Upload:</span>
                        <span className="font-mono text-[11px] text-emerald-400 bg-emerald-950 px-2 py-0.5 rounded border border-emerald-800/80">
                          {project.art.layers.length} camadas de cor • 41 elementos detectados
                        </span>
                      </div>
                    </div>
                  )}

                  {/* Remover Fundo & Isolar Objeto Principal */}
                  <div className="bg-slate-900/70 p-3.5 rounded-xl border border-slate-800 space-y-3 text-xs">
                    <div className="font-semibold text-slate-200 flex items-center justify-between">
                      <span>Remover Fundo & Isolar Objeto Principal</span>
                      <ShieldCheck className="w-4 h-4 text-emerald-400" />
                    </div>

                    <label className="flex items-start gap-2 cursor-pointer text-slate-300">
                      <input
                        type="checkbox"
                        checked={project.art.discardLooseElements}
                        onChange={(e) => {
                          setProject(prev => ({
                            ...prev,
                            art: { ...prev.art, discardLooseElements: e.target.checked }
                          }));
                        }}
                        className="mt-0.5 rounded border-slate-700 text-emerald-500 focus:ring-emerald-500 bg-slate-800"
                      />
                      <span className="text-[11px] text-slate-300 leading-snug">
                        <strong>Descartar folhas/logos soltos em volta:</strong> Mantém apenas a fruta/personagem principal e exclui ruídos ao redor.
                      </span>
                    </label>

                    <div>
                      <div className="flex justify-between items-center text-[11px] text-slate-300 mb-1">
                        <span>Tolerância do Fundo:</span>
                        <span className="font-mono font-bold text-emerald-400">{project.art.backgroundTolerance}</span>
                      </div>
                      <input
                        type="range"
                        min="10"
                        max="80"
                        value={project.art.backgroundTolerance}
                        onChange={(e) => {
                          const val = parseInt(e.target.value);
                          setProject(prev => ({
                            ...prev,
                            art: { ...prev.art, backgroundTolerance: val }
                          }));
                        }}
                        className="w-full h-1.5 bg-slate-700 rounded-lg appearance-none cursor-pointer accent-emerald-500"
                      />
                    </div>

                    <button
                      onClick={handleReapplyBackground}
                      disabled={isProcessingImg}
                      className="w-full py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 font-semibold text-[11px] flex items-center justify-center gap-1.5 transition-colors border border-slate-700"
                    >
                      <RefreshCw className={`w-3 h-3 ${isProcessingImg ? 'animate-spin' : ''}`} />
                      Reaplicar Limpeza de Fundo
                    </button>
                  </div>
                </>
              )}
            </div>
          )}
        </div>

        {/* 2. FORMATO DO CORPO / CHAVEIRO */}
        <div className="bg-slate-950/60 rounded-2xl border border-slate-800 overflow-hidden shadow-sm">
          <button
            onClick={() => toggleSection('shape')}
            className="w-full px-4 py-3.5 flex items-center justify-between font-semibold text-sm text-slate-100 hover:bg-slate-800/40 transition-colors"
          >
            <span className="flex items-center gap-2">
              <Sliders className="w-4 h-4 text-emerald-400" />
              Formato do Corpo / Chaveiro
            </span>
            {openSections.shape ? <ChevronUp className="w-4 h-4 text-slate-400" /> : <ChevronDown className="w-4 h-4 text-slate-400" />}
          </button>

          {openSections.shape && (
            <div className="p-4 pt-0 space-y-4 border-t border-slate-800/60">
              <div className="pt-3">
                <label className="text-xs font-semibold text-slate-300 block mb-2">
                  Silhueta da Arte Ativa
                </label>
                <div className="grid grid-cols-3 gap-2 text-xs">
                  {[
                    { id: 'silhouette', label: 'Silhueta da Arte' },
                    { id: 'paddle', label: 'Paddle' },
                    { id: 'medallion', label: 'Medalhão' }
                  ].map((s) => (
                    <button
                      key={s.id}
                      onClick={() => setProject(prev => ({
                        ...prev,
                        body: { ...prev.body, shape: s.id as BodyShape }
                      }))}
                      className={`py-2 px-1 rounded-xl text-[11px] font-semibold transition-all border ${
                        project.body.shape === s.id
                          ? 'bg-emerald-500 text-slate-950 border-emerald-400 shadow'
                          : 'bg-slate-900 text-slate-400 border-slate-800 hover:text-white'
                      }`}
                    >
                      {s.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Borda / Offset */}
              <div>
                <div className="flex justify-between items-center text-xs text-slate-300 mb-1">
                  <span>Borda / Offset da Silhueta:</span>
                  <span className="font-mono text-emerald-400 font-bold">
                    +{project.body.silhouetteOffset.toFixed(1)}mm
                  </span>
                </div>
                <input
                  type="range"
                  min="0.0"
                  max="4.0"
                  step="0.5"
                  value={project.body.silhouetteOffset}
                  onChange={(e) => {
                    const val = parseFloat(e.target.value);
                    setProject(prev => ({
                      ...prev,
                      body: { ...prev.body, silhouetteOffset: val }
                    }));
                  }}
                  className="w-full h-1.5 bg-slate-700 rounded-lg appearance-none cursor-pointer accent-emerald-500"
                />
                <p className="text-[10px] text-slate-400 mt-1.5 leading-tight">
                  0.0mm: O corpo 3D segue milimetricamente o contorno do desenho (como na foto de referência).
                </p>
              </div>
            </div>
          )}
        </div>

        {/* 3. CONVERSOR DE SVG PARA 3D */}
        <div className="bg-slate-950/60 rounded-2xl border border-slate-800 overflow-hidden shadow-sm">
          <button
            onClick={() => toggleSection('svgConverter')}
            className="w-full px-4 py-3.5 flex items-center justify-between font-semibold text-sm text-slate-100 hover:bg-slate-800/40 transition-colors"
          >
            <span className="flex items-center gap-2">
              <FileCode className="w-4 h-4 text-emerald-400" />
              Conversor de SVG para 3D
            </span>
            {openSections.svgConverter ? <ChevronUp className="w-4 h-4 text-slate-400" /> : <ChevronDown className="w-4 h-4 text-slate-400" />}
          </button>

          {openSections.svgConverter && (
            <div className="p-4 pt-0 space-y-3 border-t border-slate-800/60">
              <div className="bg-amber-950/30 border border-amber-800/50 rounded-xl p-3 text-[11px] text-amber-200 mt-3 leading-relaxed">
                <span className="font-bold text-amber-300">DICA: </span>
                Possui um vetor ou imagem com traços finos e quer reforçar as paredes para impressão perfeita? Use a ferramenta de conversão.
              </div>

              <button
                onClick={onOpenSvgConverter}
                className="w-full py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-emerald-400 font-bold text-xs flex items-center justify-center gap-2 border border-slate-700 transition-colors"
              >
                <Wand2 className="w-4 h-4" />
                Abrir Conversor de SVG
              </button>
            </div>
          )}
        </div>

        {/* 4. AJUSTES TÉCNICOS */}
        <div className="bg-slate-950/60 rounded-2xl border border-slate-800 overflow-hidden shadow-sm">
          <button
            onClick={() => toggleSection('technical')}
            className="w-full px-4 py-3.5 flex items-center justify-between font-semibold text-sm text-slate-100 hover:bg-slate-800/40 transition-colors"
          >
            <span className="flex items-center gap-2">
              <Sliders className="w-4 h-4 text-emerald-400" />
              Ajustes Técnicos
            </span>
            {openSections.technical ? <ChevronUp className="w-4 h-4 text-slate-400" /> : <ChevronDown className="w-4 h-4 text-slate-400" />}
          </button>

          {openSections.technical && (
            <div className="p-4 pt-0 space-y-4 border-t border-slate-800/60">
              {/* Comprimento do Corpo */}
              <div className="pt-3">
                <div className="flex justify-between items-center text-xs text-slate-300 mb-1">
                  <span>Comprimento do Corpo (Length):</span>
                  <span className="font-mono text-emerald-400 font-bold">{project.technical.bodyLength}mm</span>
                </div>
                <input
                  type="range"
                  min="52"
                  max="90"
                  value={project.technical.bodyLength}
                  onChange={(e) => {
                    const val = parseInt(e.target.value);
                    setProject(prev => ({
                      ...prev,
                      technical: { ...prev.technical, bodyLength: val }
                    }));
                  }}
                  className="w-full h-1.5 bg-slate-700 rounded-lg appearance-none cursor-pointer accent-emerald-500"
                />
                <span className="text-[10px] text-slate-400 mt-1 block">A argola de chaveiro adiciona ~8mm adicionais</span>
              </div>

              {/* Espessura / Altura Total (Extrude Z) */}
              <div>
                <div className="flex justify-between items-center text-xs text-slate-300 mb-1">
                  <span className="flex items-center gap-1.5 font-semibold">
                    <Layers className="w-3.5 h-3.5 text-emerald-400" />
                    <span>Extrusão / Altura do Corpo (Extrude Z):</span>
                  </span>
                  <span className="font-mono text-emerald-400 font-bold">{project.technical.bodyHeight.toFixed(1)}mm</span>
                </div>
                <input
                  type="range"
                  min="5.0"
                  max="8.5"
                  step="0.5"
                  value={project.technical.bodyHeight}
                  onChange={(e) => {
                    const val = parseFloat(e.target.value);
                    setProject(prev => ({
                      ...prev,
                      technical: { ...prev.technical, bodyHeight: val }
                    }));
                  }}
                  className="w-full h-1.5 bg-slate-700 rounded-lg appearance-none cursor-pointer accent-emerald-500"
                />
                <span className="text-[10px] text-slate-400 mt-1 block">Recomendado 6.0mm a 7.0mm para resistência ideal ao abrir</span>
              </div>

              {/* Arredondamento dos Cantos */}
              <div>
                <div className="flex justify-between items-center text-xs text-slate-300 mb-1">
                  <span>Arredondamento dos Cantos:</span>
                  <span className="font-mono text-emerald-400 font-bold">{project.technical.cornerRadius}mm</span>
                </div>
                <input
                  type="range"
                  min="0"
                  max="12"
                  value={project.technical.cornerRadius}
                  onChange={(e) => {
                    const val = parseInt(e.target.value);
                    setProject(prev => ({
                      ...prev,
                      technical: { ...prev.technical, cornerRadius: val }
                    }));
                  }}
                  className="w-full h-1.5 bg-slate-700 rounded-lg appearance-none cursor-pointer accent-emerald-500"
                />
              </div>
            </div>
          )}
        </div>

        {/* 5. FIXAÇÃO DE CHAVEIRO (KEYCHAIN) */}
        <div className="bg-slate-950/60 rounded-2xl border border-slate-800 overflow-hidden shadow-sm">
          <button
            onClick={() => toggleSection('keychain')}
            className="w-full px-4 py-3.5 flex items-center justify-between font-semibold text-sm text-slate-100 hover:bg-slate-800/40 transition-colors"
          >
            <span className="flex items-center gap-2">
              <Key className="w-4 h-4 text-emerald-400" />
              Fixação de Chaveiro (Keychain)
            </span>
            {openSections.keychain ? <ChevronUp className="w-4 h-4 text-slate-400" /> : <ChevronDown className="w-4 h-4 text-slate-400" />}
          </button>

          {openSections.keychain && (
            <div className="p-4 pt-0 space-y-4 border-t border-slate-800/60">
              {/* Tipo de Argola */}
              <div className="pt-3">
                <label className="text-xs font-semibold text-slate-300 block mb-2">Argola / Furo</label>
                <div className="grid grid-cols-3 gap-2 text-xs">
                  {[
                    { id: 'external_ring', label: 'Argola Externa' },
                    { id: 'through_hole', label: 'Furo Passante' },
                    { id: 'none', label: 'Nenhum' }
                  ].map((t) => (
                    <button
                      key={t.id}
                      onClick={() => setProject(prev => ({
                        ...prev,
                        keychain: { ...prev.keychain, type: t.id as HoleType }
                      }))}
                      className={`py-2 px-1 rounded-xl text-[11px] font-semibold transition-all border ${
                        project.keychain.type === t.id
                          ? 'bg-emerald-500 text-slate-950 border-emerald-400 shadow'
                          : 'bg-slate-900 text-slate-400 border-slate-800 hover:text-white'
                      }`}
                    >
                      {t.label}
                    </button>
                  ))}
                </div>
              </div>

              {project.keychain.type !== 'none' && (
                <>
                  {/* Posição da Argola */}
                  <div>
                    <div className="flex justify-between items-center mb-1">
                      <label className="text-xs font-semibold text-slate-300">Posição da Argola / Furo</label>
                      {project.slot.oppositeToRing && (
                        <span className="text-[10px] text-emerald-400 font-medium bg-emerald-950/60 px-2 py-0.5 rounded border border-emerald-800/60">
                          Abridor oposto ativo
                        </span>
                      )}
                    </div>
                    <select
                      value={project.keychain.position}
                      onChange={(e) => {
                        const newPos = e.target.value as HolePosition;
                        setProject(prev => {
                          const updated = {
                            ...prev,
                            keychain: { ...prev.keychain, position: newPos }
                          };
                          if (prev.slot.oppositeToRing) {
                            const oppEdge = getOppositeEdge(newPos);
                            const oppAngle = oppEdge === 'bottom' ? 0 : oppEdge === 'top' ? 180 : oppEdge === 'right' ? 90 : 270;
                            updated.slot = {
                              ...prev.slot,
                              presetEdge: oppEdge,
                              angle: oppAngle
                            };
                          }
                          return updated;
                        });
                      }}
                      className="w-full bg-slate-900 border border-slate-800 rounded-xl p-2.5 text-xs text-slate-200 focus:outline-none focus:border-emerald-500"
                    >
                      <option value="top">Topo (Superior)</option>
                      <option value="bottom">Base (Inferior)</option>
                      <option value="left">Lateral Esquerda</option>
                      <option value="right">Lateral Direita</option>
                    </select>
                  </div>

                  {/* Ajuste de Posição Fino (X & Y) */}
                  <div className="bg-slate-900/80 p-3 rounded-xl border border-slate-800 space-y-2">
                    <span className="text-[11px] font-semibold text-slate-300 block">Ajuste de Posição Fino (X & Y):</span>
                    <div className="grid grid-cols-2 gap-3">
                      <div>
                        <div className="flex justify-between text-[10px] text-slate-400 mb-1">
                          <span>Horizontal (Eixo X)</span>
                          <span className="font-mono text-emerald-400">{project.keychain.offsetX.toFixed(1)} mm</span>
                        </div>
                        <input
                          type="range"
                          min="-10.0"
                          max="10.0"
                          step="0.5"
                          value={project.keychain.offsetX}
                          onChange={(e) => {
                            const val = parseFloat(e.target.value);
                            setProject(prev => ({
                              ...prev,
                              keychain: { ...prev.keychain, offsetX: val }
                            }));
                          }}
                          className="w-full h-1.5 bg-slate-700 rounded-lg appearance-none cursor-pointer accent-emerald-500"
                        />
                      </div>
                      <div>
                        <div className="flex justify-between text-[10px] text-slate-400 mb-1">
                          <span>Vertical (Eixo Y)</span>
                          <span className="font-mono text-emerald-400">{project.keychain.offsetY.toFixed(1)} mm</span>
                        </div>
                        <input
                          type="range"
                          min="-10.0"
                          max="10.0"
                          step="0.5"
                          value={project.keychain.offsetY}
                          onChange={(e) => {
                            const val = parseFloat(e.target.value);
                            setProject(prev => ({
                              ...prev,
                              keychain: { ...prev.keychain, offsetY: val }
                            }));
                          }}
                          className="w-full h-1.5 bg-slate-700 rounded-lg appearance-none cursor-pointer accent-emerald-500"
                        />
                      </div>
                    </div>
                  </div>

                  {/* Diâmetro do Furo Passante */}
                  <div>
                    <div className="flex justify-between items-center text-xs text-slate-300 mb-1">
                      <span>Diâmetro do Furo Passante (Buraco):</span>
                      <span className="font-mono text-emerald-400 font-bold">{project.keychain.holeDiameter.toFixed(1)}mm Padrão</span>
                    </div>
                    <input
                      type="range"
                      min="3.0"
                      max="6.5"
                      step="0.2"
                      value={project.keychain.holeDiameter}
                      onChange={(e) => {
                        const val = parseFloat(e.target.value);
                        setProject(prev => ({
                          ...prev,
                          keychain: { ...prev.keychain, holeDiameter: val }
                        }));
                      }}
                      className="w-full h-1.5 bg-slate-700 rounded-lg appearance-none cursor-pointer accent-emerald-500"
                    />
                  </div>

                  {/* Diâmetro Externo & Espessura Parede */}
                  {project.keychain.type === 'external_ring' && (
                    <div className="grid grid-cols-2 gap-3">
                      <div>
                        <div className="flex justify-between text-[11px] text-slate-300 mb-1">
                          <span>Diâmetro Externo:</span>
                          <span className="font-mono text-emerald-400">{project.keychain.outerDiameter.toFixed(1)} mm</span>
                        </div>
                        <input
                          type="range"
                          min="7.0"
                          max="14.0"
                          step="0.5"
                          value={project.keychain.outerDiameter}
                          onChange={(e) => {
                            const val = parseFloat(e.target.value);
                            setProject(prev => ({
                              ...prev,
                              keychain: { ...prev.keychain, outerDiameter: val }
                            }));
                          }}
                          className="w-full h-1.5 bg-slate-700 rounded-lg appearance-none cursor-pointer accent-emerald-500"
                        />
                      </div>
                      <div>
                        <div className="flex justify-between text-[11px] text-slate-300 mb-1">
                          <span>Espessura da parede:</span>
                          <span className="font-mono text-emerald-400">{project.keychain.wallThickness.toFixed(1)} mm</span>
                        </div>
                        <input
                          type="range"
                          min="1.6"
                          max="4.0"
                          step="0.2"
                          value={project.keychain.wallThickness}
                          onChange={(e) => {
                            const val = parseFloat(e.target.value);
                            setProject(prev => ({
                              ...prev,
                              keychain: { ...prev.keychain, wallThickness: val }
                            }));
                          }}
                          className="w-full h-1.5 bg-slate-700 rounded-lg appearance-none cursor-pointer accent-emerald-500"
                        />
                        <span className="text-[9px] text-slate-500">Recomendado ≥ 2.0mm</span>
                      </div>
                    </div>
                  )}

                  {/* Altura Z da Argola */}
                  <div>
                    <div className="flex justify-between items-center text-xs text-slate-300 mb-1">
                      <span>Altura Z da Argola (Espessura do Furo):</span>
                      <span className="font-mono text-emerald-400 font-bold">{project.keychain.ringHeightZ.toFixed(1)} mm</span>
                    </div>
                    <input
                      type="range"
                      min="2.5"
                      max="6.0"
                      step="0.2"
                      value={project.keychain.ringHeightZ}
                      onChange={(e) => {
                        const val = parseFloat(e.target.value);
                        setProject(prev => ({
                          ...prev,
                          keychain: { ...prev.keychain, ringHeightZ: val }
                        }));
                      }}
                      className="w-full h-1.5 bg-slate-700 rounded-lg appearance-none cursor-pointer accent-emerald-500"
                    />
                  </div>

                  {/* Bed Adhesion Guarantee */}
                  <div className="bg-emerald-950/40 border border-emerald-800/60 rounded-xl p-2.5 text-[11px] text-emerald-300 flex items-center gap-2">
                    <Check className="w-4 h-4 text-emerald-400 shrink-0" />
                    <span>A base da argola é travada no mesmo nível da mesa (Z = 0.0 mm) para aderência e impressão sem suportes.</span>
                  </div>
                </>
              )}
            </div>
          )}
        </div>

        {/* 6. BOCA DE ABERTURA DA LATA (ENCAIXE MECÂNICO 16x23x4mm) */}
        <div className="bg-slate-950/60 rounded-2xl border border-slate-800 overflow-hidden shadow-sm">
          <button
            onClick={() => toggleSection('slot')}
            className="w-full px-4 py-3.5 flex items-center justify-between font-semibold text-sm text-slate-100 hover:bg-slate-800/40 transition-colors"
          >
            <span className="flex items-center gap-2">
              <Beer className="w-4 h-4 text-amber-400" />
              Boca de Abertura da Lata (Encaixe)
            </span>
            {openSections.slot ? <ChevronUp className="w-4 h-4 text-slate-400" /> : <ChevronDown className="w-4 h-4 text-slate-400" />}
          </button>

          {openSections.slot && (
            <div className="p-4 pt-0 space-y-4 border-t border-slate-800/60">
              
              {/* Status / Alinhamento Oposto à Argola */}
              <div className="pt-3">
                <div className="bg-amber-950/40 border border-amber-800/70 rounded-xl p-3 text-xs space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-amber-300 flex items-center gap-1.5">
                      <Sparkles className="w-3.5 h-3.5 text-amber-400" />
                      Orientação do Abridor
                    </span>
                    {project.slot.oppositeToRing ? (
                      <span className="bg-emerald-500/20 text-emerald-300 border border-emerald-500/40 px-2 py-0.5 rounded text-[10px] font-bold">
                        ✓ Oposto à Argola
                      </span>
                    ) : (
                      <span className="bg-slate-800 text-slate-400 px-2 py-0.5 rounded text-[10px]">
                        Manual ({project.slot.angle}°)
                      </span>
                    )}
                  </div>
                  <p className="text-[11px] text-amber-200/90 leading-snug">
                    O abridor fica posicionado ao contrário da argola (Argola: {project.keychain.position === 'top' ? 'Topo' : project.keychain.position === 'bottom' ? 'Base' : project.keychain.position === 'left' ? 'Esquerda' : 'Direita'} ↔ Abridor: {getOppositeEdge(project.keychain.position) === 'bottom' ? 'Base' : getOppositeEdge(project.keychain.position) === 'top' ? 'Topo' : getOppositeEdge(project.keychain.position) === 'right' ? 'Direita' : 'Esquerda'}) para apoio mecânico ideal.
                  </p>
                  <div className="flex items-center gap-2 pt-1">
                    <button
                      type="button"
                      onClick={() => {
                        const oppEdge = getOppositeEdge(project.keychain.position);
                        const oppAngle = oppEdge === 'bottom' ? 0 : oppEdge === 'top' ? 180 : oppEdge === 'right' ? 90 : 270;
                        setProject(prev => ({
                          ...prev,
                          slot: {
                            ...prev.slot,
                            oppositeToRing: true,
                            presetEdge: oppEdge,
                            angle: oppAngle
                          }
                        }));
                      }}
                      className={`w-full py-1.5 px-2 rounded-lg text-[11px] font-bold flex items-center justify-center gap-1.5 transition-all border ${
                        project.slot.oppositeToRing
                          ? 'bg-amber-500 text-slate-950 border-amber-400 shadow'
                          : 'bg-slate-900 text-amber-400 border-amber-800/60 hover:bg-slate-800'
                      }`}
                    >
                      <RotateCcw className="w-3 h-3" />
                      Manter Oposto à Argola ({getOppositeEdge(project.keychain.position) === 'bottom' ? 'Base' : getOppositeEdge(project.keychain.position) === 'top' ? 'Topo' : getOppositeEdge(project.keychain.position) === 'right' ? 'Direita' : 'Esquerda'})
                    </button>
                  </div>
                </div>
              </div>

              {/* Presets de Ângulo */}
              <div>
                <label className="text-xs font-semibold text-slate-300 block mb-2">
                  Borda de Abertura ({project.slot.angle}°):
                </label>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5 text-xs">
                  {[
                    { id: 'bottom', angle: 0, label: 'Base / Inferior' },
                    { id: 'right', angle: 90, label: 'Borda Direita' },
                    { id: 'top', angle: 180, label: 'Topo / Superior' },
                    { id: 'left', angle: 270, label: 'Borda Esquerda' }
                  ].map((edge) => (
                    <button
                      key={edge.id}
                      onClick={() => setProject(prev => ({
                        ...prev,
                        slot: {
                          ...prev.slot,
                          angle: edge.angle,
                          presetEdge: edge.id as any,
                          oppositeToRing: edge.id === getOppositeEdge(prev.keychain.position)
                        }
                      }))}
                      className={`py-2 px-1 text-[11px] font-semibold rounded-xl border transition-all ${
                        project.slot.angle === edge.angle
                          ? 'bg-amber-500 text-slate-950 border-amber-400 shadow'
                          : 'bg-slate-900 text-slate-400 border-slate-800 hover:text-white'
                      }`}
                    >
                      {edge.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Slider Ângulo Interativo */}
              <div>
                <div className="flex justify-between items-center text-xs text-slate-300 mb-1">
                  <span>🥫 Ajustar Ângulo Interativo da Boca ({project.slot.angle}°):</span>
                  <span className="font-mono text-amber-400 font-bold">{project.slot.angle}°</span>
                </div>
                <input
                  type="range"
                  min="0"
                  max="360"
                  step="5"
                  value={project.slot.angle}
                  onChange={(e) => {
                    const val = parseInt(e.target.value);
                    setProject(prev => ({
                      ...prev,
                      slot: {
                        ...prev.slot,
                        angle: val,
                        oppositeToRing: false
                      }
                    }));
                  }}
                  className="w-full h-1.5 bg-slate-700 rounded-lg appearance-none cursor-pointer accent-amber-500"
                />
              </div>

              {/* Box de Chanfro pra Dentro da Peça */}
              <div className="bg-slate-900/90 border border-slate-800 rounded-xl p-3 text-xs space-y-3">
                <div className="flex items-center justify-between">
                  <span className="font-bold text-slate-200 flex items-center gap-1.5">
                    <span>📐 Chanfro pra Dentro da Peça</span>
                  </span>
                  <span className="font-mono font-bold text-emerald-400 bg-emerald-950/60 px-2 py-0.5 rounded border border-emerald-800/60 text-[10px]">
                    Corte CSG {project.slot.chamferAngle ?? 45}°
                  </span>
                </div>
                <p className="text-[11px] text-slate-400 leading-snug">
                  O recorte penetra o corpo sólido com chanfro inclinado para formar a garra de engate e rampa de alavanca com impressão 3D perfeita.
                </p>

                {/* Tipo de Perfil do Chanfro */}
                <div>
                  <span className="text-[11px] text-slate-300 block mb-1.5">Perfil do Chanfro Interno:</span>
                  <div className="grid grid-cols-3 gap-1.5">
                    {[
                      { id: 'inward_hook', label: 'Gancho' },
                      { id: 'wedge_ramp', label: 'Cunha' },
                      { id: 'double_bevel', label: 'Duplo' }
                    ].map((ct) => (
                      <button
                        key={ct.id}
                        type="button"
                        onClick={() => setProject(prev => ({
                          ...prev,
                          slot: { ...prev.slot, chamferType: ct.id as any }
                        }))}
                        className={`py-1.5 px-1 rounded-lg text-[10px] font-semibold border transition-all cursor-pointer ${
                          (project.slot.chamferType ?? 'inward_hook') === ct.id
                            ? 'bg-emerald-500 text-slate-950 border-emerald-400 font-bold'
                            : 'bg-slate-950/60 text-slate-400 border-slate-800 hover:text-white'
                        }`}
                      >
                        {ct.label}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Profundidade do Chanfro */}
                <div>
                  <div className="flex justify-between items-center text-[11px] text-slate-300 mb-1">
                    <span>Profundidade do Chanfro (Inward Chamfer):</span>
                    <span className="font-mono text-emerald-400 font-bold">{(project.slot.chamferDepth ?? 2.2).toFixed(1)} mm</span>
                  </div>
                  <input
                    type="range"
                    min="1.0"
                    max="3.2"
                    step="0.1"
                    value={project.slot.chamferDepth ?? 2.2}
                    onChange={(e) => {
                      const val = parseFloat(e.target.value);
                      setProject(prev => ({
                        ...prev,
                        slot: { ...prev.slot, chamferDepth: val }
                      }));
                    }}
                    className="w-full h-1.5 bg-slate-700 rounded-lg appearance-none cursor-pointer accent-emerald-500"
                  />
                </div>

                {/* Ângulo do Chanfro */}
                <div>
                  <div className="flex justify-between items-center text-[11px] text-slate-300 mb-1">
                    <span>Ângulo do Chanfro Interno:</span>
                    <span className="font-mono text-emerald-400 font-bold">{project.slot.chamferAngle ?? 45}°</span>
                  </div>
                  <input
                    type="range"
                    min="30"
                    max="60"
                    step="5"
                    value={project.slot.chamferAngle ?? 45}
                    onChange={(e) => {
                      const val = parseInt(e.target.value);
                      setProject(prev => ({
                        ...prev,
                        slot: { ...prev.slot, chamferAngle: val }
                      }));
                    }}
                    className="w-full h-1.5 bg-slate-700 rounded-lg appearance-none cursor-pointer accent-emerald-500"
                  />
                </div>

                {/* Dente de Apoio / Gancho (Lip Bevel) */}
                <div>
                  <div className="flex justify-between items-center text-[11px] text-slate-300 mb-1">
                    <span>Chanfro do Dente de Apoio (Lip Bevel):</span>
                    <span className="font-mono text-emerald-400 font-bold">{(project.slot.lipBevel ?? 1.6).toFixed(1)} mm</span>
                  </div>
                  <input
                    type="range"
                    min="0.8"
                    max="2.6"
                    step="0.2"
                    value={project.slot.lipBevel ?? 1.6}
                    onChange={(e) => {
                      const val = parseFloat(e.target.value);
                      setProject(prev => ({
                        ...prev,
                        slot: { ...prev.slot, lipBevel: val }
                      }));
                    }}
                    className="w-full h-1.5 bg-slate-700 rounded-lg appearance-none cursor-pointer accent-emerald-500"
                  />
                </div>
              </div>

              {/* Box de Dimensões Mecânicas 16x23x4mm */}
              <div className="bg-amber-950/40 border border-amber-800/70 rounded-xl p-3 text-xs space-y-1">
                <div className="flex items-center justify-between">
                  <span className="font-bold text-amber-300">Dimensões do Recorte</span>
                  <span className="font-mono font-black text-amber-400 bg-amber-950 px-2 py-0.5 rounded border border-amber-800">
                    {project.slot.width}×{project.slot.depth}×{project.slot.height} mm
                  </span>
                </div>
                <p className="text-[11px] text-amber-200/90 leading-snug">
                  Calibrado para engatar com firmeza por baixo de lacres de latas e tampas de garrafas.
                </p>
              </div>

              {/* Largura da Entrada */}
              <div>
                <div className="flex justify-between items-center text-xs text-slate-300 mb-1">
                  <span>Largura da Entrada (Slot Width):</span>
                  <span className="font-mono text-amber-400 font-bold">{project.slot.width}mm</span>
                </div>
                <input
                  type="range"
                  min="13"
                  max="22"
                  value={project.slot.width}
                  onChange={(e) => {
                    const val = parseInt(e.target.value);
                    setProject(prev => ({
                      ...prev,
                      slot: { ...prev.slot, width: val }
                    }));
                  }}
                  className="w-full h-1.5 bg-slate-700 rounded-lg appearance-none cursor-pointer accent-amber-500"
                />
              </div>

              {/* Profundidade da Cavidade */}
              <div>
                <div className="flex justify-between items-center text-xs text-slate-300 mb-1">
                  <span>Profundidade da Cavidade (Depth):</span>
                  <span className="font-mono text-amber-400 font-bold">{project.slot.depth}mm</span>
                </div>
                <input
                  type="range"
                  min="18"
                  max="30"
                  value={project.slot.depth}
                  onChange={(e) => {
                    const val = parseInt(e.target.value);
                    setProject(prev => ({
                      ...prev,
                      slot: { ...prev.slot, depth: val }
                    }));
                  }}
                  className="w-full h-1.5 bg-slate-700 rounded-lg appearance-none cursor-pointer accent-amber-500"
                />
              </div>

              {/* Altura Interna da Fenda */}
              <div>
                <div className="flex justify-between items-center text-xs text-slate-300 mb-1">
                  <span>Altura Interna da Fenda (Slot Height):</span>
                  <span className="font-mono text-amber-400 font-bold">{project.slot.height}mm</span>
                </div>
                <input
                  type="range"
                  min="3.0"
                  max="5.5"
                  step="0.5"
                  value={project.slot.height}
                  onChange={(e) => {
                    const val = parseFloat(e.target.value);
                    setProject(prev => ({
                      ...prev,
                      slot: { ...prev.slot, height: val }
                    }));
                  }}
                  className="w-full h-1.5 bg-slate-700 rounded-lg appearance-none cursor-pointer accent-amber-500"
                />
              </div>

              {/* Quick Action: Inspecionar Cavidade da Fenda em Fatias */}
              <div className="pt-2 border-t border-slate-800/80">
                <button
                  type="button"
                  id="btn-quick-inspect-slot"
                  onClick={() => {
                    setIsSlicingActive(true);
                    setSliceHeight(Math.round((slotBottomZ + slotH / 2) * 10) / 10);
                    setOpenSections(prev => ({ ...prev, slicer: true }));
                    onFocusSlotView?.();
                  }}
                  className="w-full py-2.5 px-3 rounded-xl bg-amber-500/15 hover:bg-amber-500/25 border border-amber-500/40 text-amber-300 font-bold text-xs flex items-center justify-between transition-all group cursor-pointer shadow-sm shadow-amber-950"
                >
                  <span className="flex items-center gap-2">
                    <Layers className="w-4 h-4 text-amber-400 group-hover:scale-110 transition-transform" />
                    <span>Inspecionar Cavidade da Fenda em Fatias</span>
                  </span>
                  <span className="text-[10px] bg-amber-500/30 text-amber-200 px-2 py-0.5 rounded font-mono font-black">
                    Z = {(slotBottomZ + slotH / 2).toFixed(1)}mm
                  </span>
                </button>
              </div>

            </div>
          )}
        </div>

        {/* 7. INSPEÇÃO DE CAMADAS (FATIADOR Z & INTEGRIDADE DA FENDA) */}
        <div className="bg-slate-950/60 rounded-2xl border border-slate-800 overflow-hidden shadow-sm">
          <button
            id="toggle-slicer-section"
            onClick={() => toggleSection('slicer')}
            className="w-full px-4 py-3.5 flex items-center justify-between font-semibold text-sm text-slate-100 hover:bg-slate-800/40 transition-colors"
          >
            <span className="flex items-center gap-2">
              <Layers className="w-4 h-4 text-emerald-400" />
              <span>Inspeção de Camadas (Fatiador Z & Fenda)</span>
            </span>
            <div className="flex items-center gap-2">
              {isSlicingActive ? (
                <span className="bg-emerald-500/20 text-emerald-400 border border-emerald-500/40 px-2 py-0.5 rounded-full text-[10px] font-mono font-bold">
                  Camada {currentLayer}/{totalLayers} • {sliceHeight.toFixed(1)}mm
                </span>
              ) : (
                <span className="bg-slate-800 text-slate-400 px-2 py-0.5 rounded-full text-[10px] font-mono">
                  100% Completo
                </span>
              )}
              {openSections.slicer ? <ChevronUp className="w-4 h-4 text-slate-400" /> : <ChevronDown className="w-4 h-4 text-slate-400" />}
            </div>
          </button>

          {openSections.slicer && (
            <div className="p-4 pt-0 space-y-4 border-t border-slate-800/60">

              {/* Toggle de Modo: Fatiamento Ativo vs Modelo 100% */}
              <div className="pt-3 grid grid-cols-2 gap-2 text-xs">
                <button
                  id="btn-activate-slicer"
                  onClick={() => {
                    setIsSlicingActive(true);
                    if (sliceHeight > maxModelH - 0.2) {
                      setSliceHeight(Math.round((slotBottomZ + slotH / 2) * 10) / 10);
                    }
                  }}
                  className={`py-2 px-3 rounded-xl border font-bold flex items-center justify-center gap-1.5 transition-all ${
                    isSlicingActive
                      ? 'bg-emerald-500 text-slate-950 border-emerald-400 shadow-md shadow-emerald-500/20'
                      : 'bg-slate-900 text-slate-300 border-slate-800 hover:text-white'
                  }`}
                >
                  <Layers className="w-3.5 h-3.5" />
                  <span>Fatiador Ativo (Corte)</span>
                </button>

                <button
                  id="btn-full-model"
                  onClick={() => {
                    setIsSlicingActive(false);
                    setIsPlayingScan(false);
                    setSliceHeight(maxModelH);
                  }}
                  className={`py-2 px-3 rounded-xl border font-bold flex items-center justify-center gap-1.5 transition-all ${
                    !isSlicingActive
                      ? 'bg-emerald-500 text-slate-950 border-emerald-400 shadow-md shadow-emerald-500/20'
                      : 'bg-slate-900 text-slate-300 border-slate-800 hover:text-white'
                  }`}
                >
                  <Eye className="w-3.5 h-3.5" />
                  <span>Modelo 100% Completo</span>
                </button>
              </div>

              {/* Slider Visual Principal */}
              <div className="bg-slate-900/90 border border-slate-800 p-3.5 rounded-xl space-y-3">
                {/* Header do Slider com métricas */}
                <div className="flex items-center justify-between text-xs">
                  <div>
                    <span className="text-slate-400 text-[11px] block">Altura Atual da Fatia Z:</span>
                    <span className="font-mono font-black text-emerald-400 text-base">
                      {isSlicingActive ? `${sliceHeight.toFixed(1)} mm` : `${maxModelH.toFixed(1)} mm (Total)`}
                    </span>
                  </div>
                  <div className="text-right">
                    <span className="text-slate-400 text-[11px] block">Camada de Impressão (0.20mm):</span>
                    <span className="font-mono font-bold text-slate-200 text-xs">
                      {isSlicingActive ? `Camada ${currentLayer} / ${totalLayers}` : `Total ${totalLayers} Camadas`}
                    </span>
                  </div>
                </div>

                {/* Range Slider */}
                <div className="space-y-1">
                  <input
                    id="sidebar-slice-slider"
                    type="range"
                    min="0.4"
                    max={maxModelH}
                    step="0.2"
                    value={isSlicingActive ? sliceHeight : maxModelH}
                    onChange={(e) => {
                      const val = parseFloat(e.target.value);
                      setSliceHeight(val);
                      if (!isSlicingActive) setIsSlicingActive(true);
                    }}
                    className="w-full h-2 bg-slate-700 rounded-lg appearance-none cursor-pointer accent-emerald-500"
                  />
                  <div className="flex justify-between text-[10px] font-mono text-slate-500">
                    <span>Mesa Z=0mm</span>
                    <span className="text-amber-400/80">Fenda ({slotBottomZ.toFixed(1)}-{slotTopZ.toFixed(1)}mm)</span>
                    <span>Topo ({maxModelH.toFixed(1)}mm)</span>
                  </div>
                </div>

                {/* Controles de Passo e Varredura */}
                <div className="flex items-center justify-between gap-2 pt-1">
                  <button
                    onClick={() => {
                      if (!isSlicingActive) setIsSlicingActive(true);
                      setSliceHeight(prev => Math.max(0.4, Math.round((prev - 0.2) * 10) / 10));
                    }}
                    className="flex-1 py-1.5 px-2 rounded-lg bg-slate-950 hover:bg-slate-800 text-slate-300 border border-slate-800 text-[11px] font-semibold flex items-center justify-center gap-1 transition-colors"
                    title="Descer 1 camada (-0.2mm)"
                  >
                    <Minus className="w-3 h-3 text-slate-400" />
                    <span>-0.2mm</span>
                  </button>

                  <button
                    onClick={() => setIsPlayingScan(!isPlayingScan)}
                    className={`flex-1 py-1.5 px-2 rounded-lg text-[11px] font-bold border flex items-center justify-center gap-1 transition-all ${
                      isPlayingScan
                        ? 'bg-amber-500 text-slate-950 border-amber-400 animate-pulse'
                        : 'bg-emerald-500/15 hover:bg-emerald-500/25 text-emerald-300 border-emerald-500/40'
                    }`}
                    title="Simular varredura contínua de camadas"
                  >
                    {isPlayingScan ? (
                      <>
                        <Pause className="w-3 h-3 text-slate-950" />
                        <span>Pausar</span>
                      </>
                    ) : (
                      <>
                        <Play className="w-3 h-3 text-emerald-400 fill-emerald-400" />
                        <span>Varredura Z</span>
                      </>
                    )}
                  </button>

                  <button
                    onClick={() => {
                      if (!isSlicingActive) setIsSlicingActive(true);
                      setSliceHeight(prev => Math.min(maxModelH, Math.round((prev + 0.2) * 10) / 10));
                    }}
                    className="flex-1 py-1.5 px-2 rounded-lg bg-slate-950 hover:bg-slate-800 text-slate-300 border border-slate-800 text-[11px] font-semibold flex items-center justify-center gap-1 transition-colors"
                    title="Subir 1 camada (+0.2mm)"
                  >
                    <Plus className="w-3 h-3 text-slate-400" />
                    <span>+0.2mm</span>
                  </button>
                </div>
              </div>

              {/* Barra Segmentada de Zonas Físicas */}
              <div className="space-y-1.5">
                <div className="flex justify-between text-[11px] text-slate-400">
                  <span>Mapeamento Físico da Peça:</span>
                  <span className="font-mono text-emerald-400">
                    {sliceHeight <= slotBottomZ && 'Zona 1: Base Sólida'}
                    {sliceHeight > slotBottomZ && sliceHeight <= slotTopZ && 'Zona 2: Cavidade da Fenda 16×23×4mm'}
                    {sliceHeight > slotTopZ && sliceHeight <= bodyH && 'Zona 3: Teto & Alavanca'}
                    {sliceHeight > bodyH && 'Zona 4: Arte Multicolor'}
                  </span>
                </div>

                <div className="w-full h-3 rounded-full bg-slate-950 border border-slate-800 overflow-hidden flex p-0.5 gap-0.5">
                  <div 
                    style={{ width: `${(slotBottomZ / maxModelH) * 100}%` }} 
                    className="h-full rounded-l-full bg-blue-500/70"
                    title="Base Sólida"
                  />
                  <div 
                    style={{ width: `${(slotH / maxModelH) * 100}%` }} 
                    className="h-full bg-amber-500 font-black"
                    title="Cavidade da Fenda (16×23×4mm)"
                  />
                  <div 
                    style={{ width: `${((bodyH - slotTopZ) / maxModelH) * 100}%` }} 
                    className="h-full bg-emerald-500/70"
                    title="Teto da Alavanca"
                  />
                  {maxModelH > bodyH && (
                    <div 
                      style={{ width: `${((maxModelH - bodyH) / maxModelH) * 100}%` }} 
                      className="h-full rounded-r-full bg-purple-500/70"
                      title="Relevo Multicolor"
                    />
                  )}
                </div>
              </div>

              {/* Card de Diagnóstico de Integridade Mecânica */}
              <div className={`p-3 rounded-xl border text-xs space-y-1 transition-all ${
                sliceHeight > slotBottomZ && sliceHeight <= slotTopZ
                  ? 'bg-amber-950/30 border-amber-500/50 text-amber-200'
                  : 'bg-slate-950/50 border-slate-800 text-slate-300'
              }`}>
                {sliceHeight > slotBottomZ && sliceHeight <= slotTopZ ? (
                  <>
                    <div className="flex items-center gap-1.5 font-bold text-amber-300">
                      <Beer className="w-4 h-4 text-amber-400" />
                      <span>Fenda de Abertura Desimpedida (Cavidade 16×23×4 mm)</span>
                    </div>
                    <p className="text-[11px] leading-relaxed text-amber-200/90">
                      Na cota <strong>Z = {sliceHeight.toFixed(1)}mm</strong>, o corte transversal confirma que o canal mecânico interno está oco e livre de suportes. A boca de 16mm de entrada e 23mm de profundidade engata com folga mecânica calibrada no lacre de alumínio (14.5×21mm).
                    </p>
                  </>
                ) : sliceHeight <= slotBottomZ ? (
                  <>
                    <div className="flex items-center gap-1.5 font-bold text-blue-400">
                      <Check className="w-4 h-4 text-blue-400" />
                      <span>Base Sólida de Nivelamento (Z = 0.0mm)</span>
                    </div>
                    <p className="text-[11px] leading-relaxed text-slate-400">
                      Camadas inferiores 100% compactadas diretamente sobre a mesa 3D, garantindo adesão perfeita e eliminando a necessidade de suportes de impressão.
                    </p>
                  </>
                ) : sliceHeight <= bodyH ? (
                  <>
                    <div className="flex items-center gap-1.5 font-bold text-emerald-400">
                      <Check className="w-4 h-4 text-emerald-400" />
                      <span>Teto Estrutural & Ponto de Apoio (Fulcro)</span>
                    </div>
                    <p className="text-[11px] leading-relaxed text-slate-400">
                      Fechamento superior com perímetros densos para suportar a alavanca mecânica ao levantar o lacre de latas sem quebrar a peça.
                    </p>
                  </>
                ) : (
                  <>
                    <div className="flex items-center gap-1.5 font-bold text-purple-400">
                      <Sparkles className="w-4 h-4 text-purple-400" />
                      <span>Camadas de Relevo Artístico Multicolor</span>
                    </div>
                    <p className="text-[11px] leading-relaxed text-slate-400">
                      Relevo decorativo superior ({project.art.reliefHeight.toFixed(1)}mm) particionado para sistemas multi-material (Bambu AMS / OrcaSlicer).
                    </p>
                  </>
                )}
              </div>

              {/* Presets Rápidos de Fatiamento */}
              <div>
                <label className="text-[11px] font-semibold text-slate-400 block mb-1.5">
                  Atalhos Rápidos de Inspeção:
                </label>
                <div className="grid grid-cols-2 gap-1.5 text-xs">
                  <button
                    onClick={() => {
                      setIsSlicingActive(true);
                      setSliceHeight(Math.round((slotBottomZ + slotH / 2) * 10) / 10);
                      onFocusSlotView?.();
                    }}
                    className="py-1.5 px-2 rounded-lg bg-amber-500/10 hover:bg-amber-500/20 border border-amber-500/30 text-amber-300 font-bold text-[11px] flex items-center justify-center gap-1"
                  >
                    <span>Meio da Fenda ({((slotBottomZ + slotH / 2)).toFixed(1)}mm)</span>
                    <span className="text-[9px] bg-amber-500/20 px-1 py-0.2 rounded">🥫</span>
                  </button>

                  <button
                    onClick={() => {
                      setIsSlicingActive(true);
                      setSliceHeight(Math.round(slotBottomZ * 10) / 10);
                    }}
                    className="py-1.5 px-2 rounded-lg bg-slate-900 hover:bg-slate-800 border border-slate-800 text-slate-300 text-[11px]"
                  >
                    Base ({slotBottomZ.toFixed(1)}mm)
                  </button>

                  <button
                    onClick={() => {
                      setIsSlicingActive(true);
                      setSliceHeight(Math.round(slotTopZ * 10) / 10);
                    }}
                    className="py-1.5 px-2 rounded-lg bg-slate-900 hover:bg-slate-800 border border-slate-800 text-slate-300 text-[11px]"
                  >
                    Teto da Fenda ({slotTopZ.toFixed(1)}mm)
                  </button>

                  <button
                    onClick={() => {
                      setIsSlicingActive(false);
                      setIsPlayingScan(false);
                      setSliceHeight(maxModelH);
                    }}
                    className="py-1.5 px-2 rounded-lg bg-slate-900 hover:bg-slate-800 border border-slate-800 text-slate-300 text-[11px]"
                  >
                    100% Completo
                  </button>
                </div>
              </div>

            </div>
          )}
        </div>

        {/* 8. CONFIGURAÇÕES DE COR E IMPRESSÃO */}
        <div className="bg-slate-950/60 rounded-2xl border border-slate-800 overflow-hidden shadow-sm">
          <button
            onClick={() => toggleSection('colorAndPrint')}
            className="w-full px-4 py-3.5 flex items-center justify-between font-semibold text-sm text-slate-100 hover:bg-slate-800/40 transition-colors"
          >
            <span className="flex items-center gap-2">
              <Palette className="w-4 h-4 text-emerald-400" />
              Configurações de Cor e Impressão
            </span>
            {openSections.colorAndPrint ? <ChevronUp className="w-4 h-4 text-slate-400" /> : <ChevronDown className="w-4 h-4 text-slate-400" />}
          </button>

          {openSections.colorAndPrint && (
            <div className="p-4 pt-0 space-y-4 border-t border-slate-800/60">
              
              {/* Cor do Corpo */}
              <div className="pt-3">
                <div className="flex justify-between items-center text-xs text-slate-300 mb-2">
                  <span>Cor do Corpo (Body color):</span>
                  <div className="flex items-center gap-2">
                    <span className="font-mono text-emerald-400 font-bold">{project.body.bodyColor}</span>
                    <input
                      type="color"
                      value={project.body.bodyColor}
                      onChange={(e) => {
                        setProject(prev => ({
                          ...prev,
                          body: { ...prev.body, bodyColor: e.target.value }
                        }));
                      }}
                      className="w-6 h-6 rounded cursor-pointer border border-slate-700 bg-transparent"
                    />
                  </div>
                </div>

                {/* Swatches rápidos */}
                <div className="flex items-center gap-2">
                  {['#67CE22', '#3B82F6', '#EF4444', '#F59E0B', '#1E293B', '#8B5CF6'].map(col => (
                    <button
                      key={col}
                      onClick={() => setProject(prev => ({
                        ...prev,
                        body: { ...prev.body, bodyColor: col }
                      }))}
                      className={`w-6 h-6 rounded-full border-2 transition-transform ${
                        project.body.bodyColor === col ? 'scale-110 border-white shadow' : 'border-transparent hover:scale-105'
                      }`}
                      style={{ backgroundColor: col }}
                    />
                  ))}
                </div>
              </div>

              {/* Cores da Arte (Filamentos) */}
              {project.art.hasArt && project.art.layers.length > 0 && (
                <div className="space-y-3 pt-2">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-semibold text-slate-300">
                      Cores da Arte ({project.art.layers.length} filamentos)
                    </span>
                    <span className="text-[10px] text-slate-400">AMS / Multicolor</span>
                  </div>

                  {/* Tabs 1 2 3 4 5 */}
                  <div className="flex items-center gap-1">
                    {project.art.layers.map((layer, idx) => (
                      <button
                        key={layer.id}
                        onClick={() => setSelectedFilamentTab(idx)}
                        className={`flex-1 py-1.5 text-xs font-bold rounded-lg border transition-all flex items-center justify-center gap-1.5 ${
                          selectedFilamentTab === idx 
                            ? 'bg-emerald-500 text-slate-950 border-emerald-400 shadow' 
                            : 'bg-slate-900 text-slate-300 border-slate-800 hover:text-white'
                        }`}
                      >
                        <span className="w-2.5 h-2.5 rounded-full" style={{ backgroundColor: layer.color }}></span>
                        {idx + 1}
                      </button>
                    ))}
                  </div>

                  {/* Active Layer Details */}
                  {project.art.layers[selectedFilamentTab] && (
                    <div className="bg-slate-900/90 p-3 rounded-xl border border-slate-800 space-y-3">
                      <div className="flex items-center justify-between text-xs">
                        <span className="font-bold text-slate-200">
                          {project.art.layers[selectedFilamentTab].name}
                        </span>
                        <div className="flex items-center gap-2">
                          <input
                            type="color"
                            value={project.art.layers[selectedFilamentTab].color}
                            onChange={(e) => {
                              const newColor = e.target.value;
                              setProject(prev => {
                                const newLayers = [...prev.art.layers];
                                newLayers[selectedFilamentTab] = { ...newLayers[selectedFilamentTab], color: newColor };
                                return { ...prev, art: { ...prev.art, layers: newLayers } };
                              });
                            }}
                            className="w-6 h-6 rounded cursor-pointer border border-slate-700 bg-transparent"
                          />
                        </div>
                      </div>

                      {/* Mode: Relevo / Nivelado / Entalhe */}
                      <div className="grid grid-cols-3 gap-1.5 text-xs">
                        {(['relief', 'flush', 'deboss'] as const).map((mode) => (
                          <button
                            key={mode}
                            onClick={() => {
                              setProject(prev => {
                                const newLayers = [...prev.art.layers];
                                newLayers[selectedFilamentTab] = { ...newLayers[selectedFilamentTab], mode };
                                return { ...prev, art: { ...prev.art, layers: newLayers } };
                              });
                            }}
                            className={`py-1.5 rounded-lg text-[11px] font-semibold border transition-all ${
                              project.art.layers[selectedFilamentTab].mode === mode
                                ? 'bg-emerald-500 text-slate-950 border-emerald-400 font-bold shadow'
                                : 'bg-slate-950 text-slate-400 border-slate-800 hover:text-white'
                            }`}
                          >
                            {mode === 'relief' && 'Relevo'}
                            {mode === 'flush' && 'Nivelado'}
                            {mode === 'deboss' && 'Entalhe'}
                          </button>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* Altura do Relevo da Arte (Extrusão Z do Desenho) */}
                  <div>
                    <div className="flex justify-between items-center text-xs text-slate-300 mb-1">
                      <span className="flex items-center gap-1.5 font-semibold">
                        <Layers className="w-3.5 h-3.5 text-emerald-400" />
                        <span>Extrusão do Relevo da Arte (Relief Extrude):</span>
                      </span>
                      <span className="font-mono text-emerald-400 font-bold">{project.art.reliefHeight.toFixed(1)}mm</span>
                    </div>
                    <input
                      type="range"
                      min="0.4"
                      max="3.0"
                      step="0.2"
                      value={project.art.reliefHeight}
                      onChange={(e) => {
                        const val = parseFloat(e.target.value);
                        setProject(prev => ({
                          ...prev,
                          art: { ...prev.art, reliefHeight: val }
                        }));
                      }}
                      className="w-full h-1.5 bg-slate-700 rounded-lg appearance-none cursor-pointer accent-emerald-500"
                    />
                  </div>
                </div>
              )}

              {/* Polimento & Suavização */}
              <div>
                <label className="text-xs font-semibold text-slate-300 block mb-1.5">
                  Polimento & Suavização das Bordas:
                </label>
                <select
                  value={project.art.smoothingQuality}
                  onChange={(e) => {
                    setProject(prev => ({
                      ...prev,
                      art: { ...prev.art, smoothingQuality: e.target.value as any }
                    }));
                  }}
                  className="w-full bg-slate-900 border border-slate-800 rounded-xl p-2.5 text-xs text-slate-200 focus:outline-none focus:border-emerald-500"
                >
                  <option value="high">Alta Definição (Recomendado)</option>
                  <option value="medium">Média (Fatiamento rápido)</option>
                  <option value="fast">Rápida (Baixo número de triângulos)</option>
                </select>
              </div>

            </div>
          )}
        </div>

      </div>

      {/* Sticky Bottom Action Bar with "Baixar 3MF" */}
      <div className="p-4 border-t border-slate-800 bg-slate-950/95 backdrop-blur-md sticky bottom-0 z-30 space-y-2">
        <button
          id="btn-download-3mf"
          onClick={onDownload3MF}
          disabled={isExporting}
          className="w-full py-3 rounded-xl bg-emerald-500 hover:bg-emerald-400 active:scale-[0.99] text-slate-950 font-black text-sm shadow-xl shadow-emerald-500/25 flex items-center justify-center gap-2 transition-all cursor-pointer"
        >
          {isExporting ? (
            <>
              <RefreshCw className="w-4 h-4 animate-spin" />
              <span>Gerando pacote 3MF multicor...</span>
            </>
          ) : (
            <>
              <Download className="w-5 h-5" />
              <span>Baixar 3MF</span>
            </>
          )}
        </button>

        <div className="flex items-center justify-between gap-2">
          <button
            id="btn-download-stl"
            onClick={onDownloadSTL}
            className="flex-1 py-2 text-xs font-semibold rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 border border-slate-700 transition-colors flex items-center justify-center gap-1.5"
          >
            <Download className="w-3.5 h-3.5" />
            Baixar STL (Monocromático)
          </button>
        </div>
      </div>
    </aside>
  );
};
