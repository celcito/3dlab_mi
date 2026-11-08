import React, { useState } from 'react';
import { X, Sparkles, Layers, Box, Check } from 'lucide-react';
import { ExtrudeShapeType } from '../../types/modeling';

interface ExtrudeModalProps {
  isOpen: boolean;
  onClose: () => void;
  onGenerateExtrude: (config: {
    name: string;
    shapeType: ExtrudeShapeType;
    width: number;
    depth: number;
    extrudeDepth: number;
    bevel: boolean;
    bevelThickness: number;
    color: string;
  }) => void;
}

const PRESET_SHAPES: { id: ExtrudeShapeType; label: string; icon: string; desc: string }[] = [
  { id: 'keychain_tag', label: 'Tag Chaveiro', icon: '🏷️', desc: 'Bordas arredondadas ergonômicas' },
  { id: 'star', label: 'Estrela 5 Pontas', icon: '⭐', desc: 'Estrela chanfrada para pingentes' },
  { id: 'heart', label: 'Coração', icon: '❤️', desc: 'Curvatura suave e chanfro' },
  { id: 'hexagon', label: 'Hexágono', icon: '⬡', desc: 'Geometria clássica de porca/industrial' },
  { id: 'gear', label: 'Engrenagem', icon: '⚙️', desc: 'Roda dentada com 8 dentes mecânicos' },
  { id: 'pill', label: 'Pílula / Cápsula', icon: '💊', desc: 'Formato alongado para abridores' },
  { id: 'oval', label: 'Elipse / Oval', icon: '🥚', desc: 'Perfil arredondado clássico' }
];

export const ExtrudeModal: React.FC<ExtrudeModalProps> = ({ isOpen, onClose, onGenerateExtrude }) => {
  const [shapeType, setShapeType] = useState<ExtrudeShapeType>('keychain_tag');
  const [name, setName] = useState('Objeto_Extrudado');
  const [width, setWidth] = useState(45);
  const [depth, setDepth] = useState(30);
  const [extrudeDepth, setExtrudeDepth] = useState(6.0); // mm
  const [bevel, setBevel] = useState(true);
  const [bevelThickness, setBevelThickness] = useState(0.8);
  const [color, setColor] = useState('#10B981');

  if (!isOpen) return null;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onGenerateExtrude({
      name: name || `Extrude_${shapeType}`,
      shapeType,
      width,
      depth,
      extrudeDepth,
      bevel,
      bevelThickness,
      color
    });
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 backdrop-blur-md p-4 overflow-y-auto">
      <div className="bg-slate-900 border border-slate-700 rounded-2xl w-full max-w-xl shadow-2xl overflow-hidden flex flex-col my-auto text-slate-200">
        
        {/* Modal Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-800 bg-slate-950/60">
          <div className="flex items-center gap-3">
            <div className="p-2 rounded-xl bg-emerald-500/10 border border-emerald-500/30 text-emerald-400">
              <Layers className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-base font-bold text-white flex items-center gap-2">
                <span>Ferramenta de Extrusão 2D → 3D</span>
                <span className="bg-emerald-500/20 text-emerald-400 text-[10px] px-2 py-0.5 rounded-full font-mono">
                  Extrude & Bevel
                </span>
              </h2>
              <p className="text-xs text-slate-400">Desenhe e extrude perfis 2D sólidos com controle de altura e chanfros</p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Modal Body */}
        <form onSubmit={handleSubmit} className="p-6 space-y-5 text-xs">
          
          {/* Preset Shapes Selector */}
          <div>
            <label className="text-xs font-bold text-slate-300 block mb-2">
              1. Selecione o Perfil 2D da Base:
            </label>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
              {PRESET_SHAPES.map(s => {
                const isSelected = shapeType === s.id;
                return (
                  <button
                    type="button"
                    key={s.id}
                    onClick={() => {
                      setShapeType(s.id);
                      setName(`${s.label.replace(/\s+/g, '_')}`);
                    }}
                    className={`p-2.5 rounded-xl border text-left transition-all flex flex-col justify-between ${
                      isSelected
                        ? 'bg-emerald-500/15 border-emerald-500 text-white shadow-sm shadow-emerald-950 ring-1 ring-emerald-500/50'
                        : 'bg-slate-950/50 border-slate-800 text-slate-300 hover:bg-slate-800/60'
                    }`}
                  >
                    <div className="flex items-center gap-2 mb-1">
                      <span className="text-lg">{s.icon}</span>
                      <span className="font-bold text-[11px]">{s.label}</span>
                    </div>
                    <span className="text-[10px] text-slate-400 leading-tight">{s.desc}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Extrusion Parameters */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 bg-slate-950/40 p-4 rounded-xl border border-slate-800">
            <div>
              <div className="flex justify-between font-semibold mb-1">
                <span className="text-slate-300">Largura (X):</span>
                <span className="font-mono text-emerald-400 font-bold">{width} mm</span>
              </div>
              <input
                type="range"
                min="10"
                max="100"
                step="1"
                value={width}
                onChange={e => setWidth(parseInt(e.target.value))}
                className="w-full h-1.5 bg-slate-700 rounded-lg accent-emerald-500"
              />
            </div>

            <div>
              <div className="flex justify-between font-semibold mb-1">
                <span className="text-slate-300">Profundidade (Y):</span>
                <span className="font-mono text-emerald-400 font-bold">{depth} mm</span>
              </div>
              <input
                type="range"
                min="10"
                max="100"
                step="1"
                value={depth}
                onChange={e => setDepth(parseInt(e.target.value))}
                className="w-full h-1.5 bg-slate-700 rounded-lg accent-emerald-500"
              />
            </div>

            <div>
              <div className="flex justify-between font-semibold mb-1">
                <span className="text-slate-300">Altura da Extrusão (Z):</span>
                <span className="font-mono text-emerald-400 font-bold">{extrudeDepth.toFixed(1)} mm</span>
              </div>
              <input
                type="range"
                min="1.0"
                max="25.0"
                step="0.5"
                value={extrudeDepth}
                onChange={e => setExtrudeDepth(parseFloat(e.target.value))}
                className="w-full h-1.5 bg-slate-700 rounded-lg accent-emerald-500"
              />
            </div>

            <div>
              <div className="flex items-center justify-between mb-1">
                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={bevel}
                    onChange={e => setBevel(e.target.checked)}
                    className="rounded bg-slate-800 border-slate-700 text-emerald-500 focus:ring-0"
                  />
                  <span className="text-slate-300 font-semibold">Chanfro / Bevel</span>
                </label>
                {bevel && (
                  <span className="font-mono text-emerald-400 font-bold">+{bevelThickness.toFixed(1)} mm</span>
                )}
              </div>
              {bevel && (
                <input
                  type="range"
                  min="0.2"
                  max="2.0"
                  step="0.1"
                  value={bevelThickness}
                  onChange={e => setBevelThickness(parseFloat(e.target.value))}
                  className="w-full h-1.5 bg-slate-700 rounded-lg accent-emerald-500"
                />
              )}
            </div>
          </div>

          {/* Object Name & Color */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="text-slate-400 block mb-1 font-semibold">Nome do Objeto:</label>
              <input
                type="text"
                value={name}
                onChange={e => setName(e.target.value)}
                className="w-full bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-xs text-white focus:border-emerald-500 focus:outline-none"
              />
            </div>

            <div>
              <label className="text-slate-400 block mb-1 font-semibold">Cor do Filamento / Material:</label>
              <div className="flex items-center gap-2">
                <input
                  type="color"
                  value={color}
                  onChange={e => setColor(e.target.value)}
                  className="w-9 h-8 rounded-lg bg-transparent border border-slate-700 cursor-pointer"
                />
                <input
                  type="text"
                  value={color}
                  onChange={e => setColor(e.target.value)}
                  className="flex-1 bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-xs font-mono text-white focus:border-emerald-500 focus:outline-none uppercase"
                />
              </div>
            </div>
          </div>

          {/* Footer Buttons */}
          <div className="pt-4 border-t border-slate-800 flex items-center justify-end gap-3">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 font-semibold text-xs transition-colors"
            >
              Cancelar
            </button>
            <button
              type="submit"
              className="px-5 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-black text-xs flex items-center gap-2 shadow-lg shadow-emerald-500/20 transition-all active:scale-95 cursor-pointer"
            >
              <Sparkles className="w-4 h-4" />
              <span>Gerar Sólido 3D Extrudado</span>
            </button>
          </div>

        </form>

      </div>
    </div>
  );
};
