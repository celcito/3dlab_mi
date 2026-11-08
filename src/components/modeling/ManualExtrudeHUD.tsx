import React from 'react';
import {
  Layers,
  ArrowUpRight,
  Scissors,
  Plus,
  Check,
  X,
  Sparkles,
  MousePointerClick,
  Magnet,
  Crosshair,
  Grid,
  Maximize2
} from 'lucide-react';
import {
  SelectedFaceInfo,
  SelectedEdgeInfo,
  ExtrudeOperation,
  ExtrudeProfileShape,
  ManualExtrudeOptions,
  ExtrudeTargetType,
  DEFAULT_SNAP_SETTINGS,
  snapDistance,
  findCoplanarReferences,
  CoplanarReference
} from '../../utils/manualExtrude';
import { ModelingObject } from '../../types/modeling';

interface ManualExtrudeHUDProps {
  targetType: ExtrudeTargetType;
  selectedFace: SelectedFaceInfo | null;
  selectedEdge: SelectedEdgeInfo | null;
  options: ManualExtrudeOptions;
  onChangeOptions: (opts: Partial<ManualExtrudeOptions>) => void;
  onConfirmExtrude: () => void;
  onCancelExtrude: () => void;
  sceneObjects?: ModelingObject[];
}

export const ManualExtrudeHUD: React.FC<ManualExtrudeHUDProps> = ({
  targetType,
  selectedFace,
  selectedEdge,
  options,
  onChangeOptions,
  onConfirmExtrude,
  onCancelExtrude,
  sceneObjects = []
}) => {
  if (!selectedFace && !selectedEdge) return null;

  const snapSettings = options.snapSettings || DEFAULT_SNAP_SETTINGS;
  const activeSnapTarget = targetType === 'face' ? selectedFace?.snapTarget : selectedEdge?.snapTarget;

  const targetName = targetType === 'face'
    ? `${selectedFace?.objectName} • Face (${selectedFace?.faceWidth.toFixed(1)} × ${selectedFace?.faceDepth.toFixed(1)}mm)`
    : `${selectedEdge?.objectName} • Aresta (${selectedEdge?.length.toFixed(1)}mm)`;

  const normalDir = selectedFace
    ? `Norm: [${selectedFace.normal.x > 0.5 ? 'X+' : selectedFace.normal.x < -0.5 ? 'X-' : ''}${
        selectedFace.normal.y > 0.5 ? 'Y+' : selectedFace.normal.y < -0.5 ? 'Y-' : ''
      }${selectedFace.normal.z > 0.5 ? 'Z+' : selectedFace.normal.z < -0.5 ? 'Z-' : ''}]`
    : '';

  // Calculate coplanar references if face is selected
  const coplanarRefs: CoplanarReference[] = selectedFace && sceneObjects.length > 0
    ? findCoplanarReferences(selectedFace, sceneObjects)
    : [];

  const handleDistanceChange = (newVal: number) => {
    let finalDist = newVal;
    if (snapSettings.enabled && snapSettings.snapToGrid && snapSettings.gridStep > 0) {
      finalDist = snapDistance(newVal, snapSettings.gridStep);
    }
    onChangeOptions({ distance: finalDist });
  };

  const toggleSnap = () => {
    onChangeOptions({
      snapSettings: {
        ...snapSettings,
        enabled: !snapSettings.enabled
      }
    });
  };

  const updateSnapField = (field: keyof typeof snapSettings, val: any) => {
    onChangeOptions({
      snapSettings: {
        ...snapSettings,
        [field]: val
      }
    });
  };

  return (
    <div
      id="manual-extrude-hud"
      className="absolute bottom-6 left-1/2 -translate-x-1/2 z-30 w-[94%] max-w-xl bg-slate-900/95 backdrop-blur-xl border border-emerald-500/50 rounded-2xl shadow-2xl p-4 text-xs space-y-3 text-white animate-fade-in max-h-[85vh] overflow-y-auto"
      onClick={e => e.stopPropagation()}
    >
      {/* Header with target info, Snapping toggle & cancel */}
      <div className="flex items-center justify-between border-b border-slate-800 pb-2.5">
        <div className="flex items-center gap-2">
          <div className="p-1.5 rounded-lg bg-emerald-500/20 text-emerald-400">
            <MousePointerClick className="w-4 h-4" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <span className="font-bold text-slate-100 text-sm">Extrusão Manual</span>
              <span className="text-[10px] font-mono bg-emerald-500/20 text-emerald-300 px-1.5 py-0.5 rounded border border-emerald-500/30">
                {targetType === 'face' ? 'Face' : 'Aresta / Edge'}
              </span>
            </div>
            <p className="text-[11px] text-slate-400 truncate max-w-xs font-mono">
              {targetName} {normalDir && `| ${normalDir}`}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          {/* Snapping Quick Toggle Button */}
          <button
            onClick={toggleSnap}
            id="hud-toggle-snap-btn"
            title="Alternar Atração Magnética (Atalho: S)"
            className={`flex items-center gap-1.5 px-2.5 py-1 rounded-lg font-bold text-xs transition-all cursor-pointer ${
              snapSettings.enabled
                ? 'bg-amber-500/20 text-amber-300 border border-amber-500/50 shadow-sm shadow-amber-500/20'
                : 'bg-slate-800 text-slate-400 border border-slate-700 hover:text-slate-200'
            }`}
          >
            <Magnet className={`w-3.5 h-3.5 ${snapSettings.enabled ? 'animate-pulse text-amber-400' : ''}`} />
            <span>Snap {snapSettings.enabled ? 'ON' : 'OFF'}</span>
            <span className="text-[10px] opacity-70 font-mono">[S]</span>
          </button>

          <button
            onClick={onCancelExtrude}
            className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition-colors cursor-pointer"
            title="Cancelar (Esc)"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Active Magnetic Snapping Status Indicator */}
      {snapSettings.enabled && (
        <div className="bg-amber-500/10 border border-amber-500/30 rounded-xl p-2 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-[11px]">
            <div className="p-1 rounded bg-amber-500/20 text-amber-400">
              <Crosshair className="w-3.5 h-3.5" />
            </div>
            <div>
              <span className="font-semibold text-amber-300">Atração Magnética Ativa:</span>{' '}
              {activeSnapTarget ? (
                <span className="text-amber-200 font-mono bg-amber-500/20 px-1.5 py-0.2 rounded font-bold">
                  {activeSnapTarget.label} ({activeSnapTarget.offsetDistance.toFixed(1)}mm)
                </span>
              ) : (
                <span className="text-slate-400">Alinhamento dinâmico ao mover o cursor</span>
              )}
            </div>
          </div>

          {/* Magnetic Target Filters */}
          <div className="flex items-center gap-1">
            <button
              onClick={() => updateSnapField('snapToCenter', !snapSettings.snapToCenter)}
              className={`px-1.5 py-0.5 rounded text-[10px] font-mono transition-colors ${
                snapSettings.snapToCenter ? 'bg-amber-500/30 text-amber-200 border border-amber-500/40' : 'bg-slate-800 text-slate-500'
              }`}
              title="Atrair ao centro da face"
            >
              Centro
            </button>
            <button
              onClick={() => updateSnapField('snapToVertices', !snapSettings.snapToVertices)}
              className={`px-1.5 py-0.5 rounded text-[10px] font-mono transition-colors ${
                snapSettings.snapToVertices ? 'bg-amber-500/30 text-amber-200 border border-amber-500/40' : 'bg-slate-800 text-slate-500'
              }`}
              title="Atrair aos vértices"
            >
              Vértices
            </button>
            <button
              onClick={() => updateSnapField('snapToMidpoints', !snapSettings.snapToMidpoints)}
              className={`px-1.5 py-0.5 rounded text-[10px] font-mono transition-colors ${
                snapSettings.snapToMidpoints ? 'bg-amber-500/30 text-amber-200 border border-amber-500/40' : 'bg-slate-800 text-slate-500'
              }`}
              title="Atrair ao ponto médio das arestas"
            >
              Arestas
            </button>
            <button
              onClick={() => updateSnapField('snapToGrid', !snapSettings.snapToGrid)}
              className={`px-1.5 py-0.5 rounded text-[10px] font-mono transition-colors ${
                snapSettings.snapToGrid ? 'bg-amber-500/30 text-amber-200 border border-amber-500/40' : 'bg-slate-800 text-slate-500'
              }`}
              title="Atrair à grade de coordenadas"
            >
              Grade
            </button>
          </div>
        </div>
      )}

      {/* Extrusion Distance Slider & Number Input */}
      <div>
        <div className="flex justify-between items-center mb-1.5">
          <span className="text-slate-300 font-semibold flex items-center gap-1.5">
            <ArrowUpRight className="w-4 h-4 text-emerald-400" />
            <span>Distância de Extrusão:</span>
          </span>
          <div className="flex items-center gap-2">
            {snapSettings.enabled && snapSettings.snapToGrid && (
              <span className="text-[10px] text-amber-400 font-mono bg-amber-500/10 px-1.5 py-0.5 rounded border border-amber-500/20">
                Snap {snapSettings.gridStep}mm
              </span>
            )}
            <div className="flex items-center gap-1.5">
              <input
                type="number"
                step={snapSettings.enabled ? snapSettings.gridStep : 0.5}
                min="-25"
                max="40"
                value={options.distance}
                onChange={e => handleDistanceChange(parseFloat(e.target.value) || 0)}
                className="w-16 bg-slate-950 border border-slate-700 rounded-lg px-2 py-0.5 text-right font-mono text-emerald-400 font-bold focus:border-emerald-500 focus:outline-none"
              />
              <span className="text-slate-400 font-mono text-[11px]">mm</span>
            </div>
          </div>
        </div>

        <input
          type="range"
          min="-20"
          max="35"
          step={snapSettings.enabled && snapSettings.snapToGrid ? snapSettings.gridStep : 0.5}
          value={options.distance}
          onChange={e => handleDistanceChange(parseFloat(e.target.value))}
          className="w-full accent-emerald-500 cursor-pointer h-1.5 bg-slate-800 rounded-lg"
        />

        {/* Quick Distance Presets & Grid Step Selection */}
        <div className="flex items-center justify-between gap-1.5 mt-2 flex-wrap">
          <div className="flex items-center gap-1.5">
            <span className="text-[10px] text-slate-500 font-mono">Atalhos:</span>
            {[
              { label: '-4mm (Corte)', val: -4 },
              { label: '-2mm', val: -2 },
              { label: '+3mm (Relevo)', val: 3 },
              { label: '+5mm', val: 5 },
              { label: '+10mm', val: 10 },
              { label: '+15mm', val: 15 }
            ].map(p => (
              <button
                key={p.label}
                onClick={() => onChangeOptions({ distance: p.val })}
                className={`px-2 py-0.5 rounded text-[10px] font-mono transition-all cursor-pointer ${
                  options.distance === p.val
                    ? 'bg-emerald-500 text-slate-950 font-bold'
                    : 'bg-slate-800 hover:bg-slate-700 text-slate-300'
                }`}
              >
                {p.label}
              </button>
            ))}
          </div>

          {/* Grid Snap Increment Selector */}
          {snapSettings.enabled && (
            <div className="flex items-center gap-1">
              <span className="text-[10px] text-slate-500 font-mono">Passo:</span>
              {[0.5, 1.0, 2.0, 5.0].map(st => (
                <button
                  key={st}
                  onClick={() => updateSnapField('gridStep', st)}
                  className={`px-1.5 py-0.5 rounded text-[10px] font-mono cursor-pointer ${
                    snapSettings.gridStep === st
                      ? 'bg-amber-500 text-slate-950 font-bold'
                      : 'bg-slate-800 text-slate-400 hover:bg-slate-700'
                  }`}
                >
                  {st}mm
                </button>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Coplanar Alignment References (Magnetic Height Alignment) */}
      {coplanarRefs.length > 0 && (
        <div className="bg-slate-950/60 p-2 rounded-xl border border-slate-800 flex items-center gap-2 flex-wrap">
          <span className="text-[10px] text-slate-400 flex items-center gap-1 font-medium">
            <Maximize2 className="w-3 h-3 text-cyan-400" />
            <span>Alinhar Coplanar:</span>
          </span>
          {coplanarRefs.slice(0, 3).map(ref => (
            <button
              key={ref.id}
              onClick={() => onChangeOptions({ distance: ref.distance })}
              className={`px-2 py-0.5 rounded text-[10px] font-mono border transition-all cursor-pointer ${
                Math.abs(options.distance - ref.distance) < 0.05
                  ? 'bg-cyan-500/20 border-cyan-400 text-cyan-300 font-bold'
                  : 'bg-slate-900 border-slate-700 hover:bg-slate-800 text-slate-300'
              }`}
              title={ref.label}
            >
              {ref.name}: {ref.distance > 0 ? `+${ref.distance}` : ref.distance}mm
            </button>
          ))}
        </div>
      )}

      {/* Operation Selection (Join vs Cut vs New Solid) */}
      <div className="space-y-1.5">
        <span className="text-slate-400 font-medium text-[11px] block">Tipo de Operação:</span>
        <div className="grid grid-cols-3 gap-2">
          <button
            onClick={() => onChangeOptions({ operation: 'join' as ExtrudeOperation })}
            className={`p-2 rounded-xl border flex flex-col items-center justify-center gap-1 transition-all cursor-pointer ${
              options.operation === 'join'
                ? 'bg-emerald-500/20 border-emerald-500 text-emerald-300 font-bold shadow-sm'
                : 'bg-slate-950/50 border-slate-800 text-slate-400 hover:bg-slate-800/50'
            }`}
          >
            <Plus className="w-4 h-4 text-emerald-400" />
            <span className="text-[10px]">Unir / Saliente</span>
          </button>

          <button
            onClick={() => onChangeOptions({ operation: 'cut' as ExtrudeOperation })}
            className={`p-2 rounded-xl border flex flex-col items-center justify-center gap-1 transition-all cursor-pointer ${
              options.operation === 'cut'
                ? 'bg-amber-500/20 border-amber-500 text-amber-300 font-bold shadow-sm'
                : 'bg-slate-950/50 border-slate-800 text-slate-400 hover:bg-slate-800/50'
            }`}
          >
            <Scissors className="w-4 h-4 text-amber-400" />
            <span className="text-[10px]">Cavidade / Corte</span>
          </button>

          <button
            onClick={() => onChangeOptions({ operation: 'new_solid' as ExtrudeOperation })}
            className={`p-2 rounded-xl border flex flex-col items-center justify-center gap-1 transition-all cursor-pointer ${
              options.operation === 'new_solid'
                ? 'bg-blue-500/20 border-blue-500 text-blue-300 font-bold shadow-sm'
                : 'bg-slate-950/50 border-slate-800 text-slate-400 hover:bg-slate-800/50'
            }`}
          >
            <Layers className="w-4 h-4 text-blue-400" />
            <span className="text-[10px]">Novo Sólido</span>
          </button>
        </div>
      </div>

      {/* Profile Shape & Inset options if Target is Face */}
      {targetType === 'face' && (
        <div className="grid grid-cols-2 gap-3 bg-slate-950/40 p-2.5 rounded-xl border border-slate-800">
          <div>
            <label className="text-[10px] text-slate-400 block mb-1 font-medium">Perfil da Extrusão:</label>
            <select
              value={options.profileShape}
              onChange={e => onChangeOptions({ profileShape: e.target.value as ExtrudeProfileShape })}
              className="w-full bg-slate-900 border border-slate-700 rounded-lg px-2 py-1 text-xs text-white focus:outline-none"
            >
              <option value="face_bounds">Retângulo da Face</option>
              <option value="circle">Cilíndrico / Furo Circular</option>
            </select>
          </div>

          <div>
            <div className="flex justify-between text-[10px] text-slate-400 mb-1 font-medium">
              <span>Recuo / Inset:</span>
              <span className="text-emerald-400 font-mono font-bold">{Math.round(options.insetFactor * 100)}%</span>
            </div>
            <input
              type="range"
              min="0.2"
              max="1.0"
              step="0.05"
              value={options.insetFactor}
              onChange={e => onChangeOptions({ insetFactor: parseFloat(e.target.value) })}
              className="w-full accent-emerald-500 cursor-pointer h-1.5 bg-slate-800 rounded-lg"
            />
          </div>
        </div>
      )}

      {/* Action Buttons: Confirm vs Cancel */}
      <div className="flex items-center gap-2 pt-1">
        <button
          onClick={onCancelExtrude}
          className="flex-1 py-2 px-3 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 font-semibold text-xs transition-colors flex items-center justify-center gap-1.5 cursor-pointer"
        >
          <X className="w-3.5 h-3.5" />
          <span>Cancelar (Esc)</span>
        </button>

        <button
          id="btn-confirm-face-extrude"
          onClick={onConfirmExtrude}
          className="flex-2 py-2 px-4 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-black text-xs transition-all shadow-lg shadow-emerald-500/25 flex items-center justify-center gap-1.5 cursor-pointer"
        >
          <Check className="w-4 h-4" />
          <span>Confirmar Extrusão (Enter)</span>
        </button>
      </div>
    </div>
  );
};
