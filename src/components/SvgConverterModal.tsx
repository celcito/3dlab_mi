import React, { useState } from 'react';
import { X, Wand2, ShieldCheck, Upload, Code, Check } from 'lucide-react';

interface SvgConverterModalProps {
  isOpen: boolean;
  onClose: () => void;
  onApplySvg: (svgContent: string, reinforcedThickness: number) => void;
}

export const SvgConverterModal: React.FC<SvgConverterModalProps> = ({ isOpen, onClose, onApplySvg }) => {
  const [svgInput, setSvgInput] = useState<string>(`<svg viewBox="0 0 100 100" xmlns="http://www.w3.org/2000/svg">
  <path d="M 20 50 Q 50 15 80 50 Q 50 85 20 50 Z" fill="none" stroke="#22C55E" stroke-width="1.2"/>
  <circle cx="50" cy="50" r="14" fill="#F472B6"/>
</svg>`);
  const [wallReinforcement, setWallReinforcement] = useState<number>(0.8); // 0.8mm recommended for 0.4mm nozzle
  const [fillSolid, setFillSolid] = useState<boolean>(true);
  const [simplify, setSimplify] = useState<boolean>(true);
  const [appliedNotification, setAppliedNotification] = useState<boolean>(false);

  if (!isOpen) return null;

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (event) => {
      const content = event.target?.result as string;
      if (content) setSvgInput(content);
    };
    reader.readAsText(file);
  };

  const handleApply = () => {
    onApplySvg(svgInput, wallReinforcement);
    setAppliedNotification(true);
    setTimeout(() => {
      setAppliedNotification(false);
      onClose();
    }, 800);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/75 backdrop-blur-sm p-4 overflow-y-auto">
      <div className="bg-slate-900 border border-slate-700 rounded-2xl w-full max-w-2xl shadow-2xl overflow-hidden flex flex-col my-auto text-slate-200 animate-in fade-in zoom-in-95 duration-200">
        
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-800 bg-slate-950/60">
          <div className="flex items-center gap-3">
            <div className="p-2 rounded-xl bg-emerald-500/10 border border-emerald-500/30 text-emerald-400">
              <Wand2 className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-base font-bold text-white">Conversor de SVG para 3D</h2>
              <p className="text-xs text-slate-400">Reforço de paredes e espessura para impressão FDM sem falhas</p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Content Body */}
        <div className="p-6 space-y-5">
          <div className="bg-emerald-950/40 border border-emerald-800/60 rounded-xl p-3.5 text-xs text-emerald-200 flex items-start gap-3">
            <ShieldCheck className="w-5 h-5 text-emerald-400 shrink-0 mt-0.5" />
            <div>
              <span className="font-semibold text-emerald-300">Otimizador de Geometria: </span>
              Traços vetoriais com menos de 0.8mm quebram ou somem no fatiador (Bambu Studio/Cura) com bico 0.4mm. Esta ferramenta expande contornos finos para um mínimo seguro de 2 a 3 perímetros.
            </div>
          </div>

          {/* SVG Code or Upload */}
          <div className="space-y-2">
            <div className="flex items-center justify-between text-xs">
              <span className="font-semibold text-slate-300 flex items-center gap-1.5">
                <Code className="w-4 h-4 text-emerald-400" />
                Código SVG ou Arquivo Vetorial
              </span>
              <label className="cursor-pointer flex items-center gap-1 text-emerald-400 hover:text-emerald-300 font-medium">
                <Upload className="w-3.5 h-3.5" />
                Carregar arquivo .svg
                <input type="file" accept=".svg" onChange={handleFileUpload} className="hidden" />
              </label>
            </div>
            <textarea
              value={svgInput}
              onChange={(e) => setSvgInput(e.target.value)}
              rows={5}
              className="w-full bg-slate-950 border border-slate-700/80 rounded-xl p-3 font-mono text-xs text-slate-300 focus:outline-none focus:border-emerald-500 focus:ring-1 focus:ring-emerald-500 transition-all"
              placeholder="<svg ...>...</svg>"
            />
          </div>

          {/* Parameters */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 bg-slate-950/40 p-4 rounded-xl border border-slate-800">
            <div>
              <div className="flex justify-between items-center text-xs font-medium text-slate-300 mb-1.5">
                <span>Reforço de Parede Mínima:</span>
                <span className="font-mono text-emerald-400 font-bold">+{wallReinforcement.toFixed(1)} mm</span>
              </div>
              <input
                type="range"
                min="0.4"
                max="2.0"
                step="0.2"
                value={wallReinforcement}
                onChange={(e) => setWallReinforcement(parseFloat(e.target.value))}
                className="w-full h-1.5 bg-slate-700 rounded-lg appearance-none cursor-pointer accent-emerald-500"
              />
              <span className="text-[10px] text-slate-500 block mt-1">Recomendado: 0.8mm (2 perímetros de bico 0.4)</span>
            </div>

            <div className="flex flex-col justify-center space-y-2 text-xs">
              <label className="flex items-center gap-2 cursor-pointer text-slate-300">
                <input
                  type="checkbox"
                  checked={fillSolid}
                  onChange={(e) => setFillSolid(e.target.checked)}
                  className="rounded border-slate-700 text-emerald-500 focus:ring-emerald-500 bg-slate-800"
                />
                <span>Preencher traços abertos em sólidos 3D</span>
              </label>
              <label className="flex items-center gap-2 cursor-pointer text-slate-300">
                <input
                  type="checkbox"
                  checked={simplify}
                  onChange={(e) => setSimplify(e.target.checked)}
                  className="rounded border-slate-700 text-emerald-500 focus:ring-emerald-500 bg-slate-800"
                />
                <span>Suavizar curvas Bezier de alta densidade</span>
              </label>
            </div>
          </div>

          {/* Real-time Preview box */}
          <div className="border border-slate-800 bg-slate-950 rounded-xl p-3 flex flex-col items-center justify-center min-h-[120px]">
            <span className="text-[11px] text-slate-500 mb-2">Pré-visualização do Vetor Otimizado</span>
            <div 
              className="w-24 h-24 flex items-center justify-center"
              dangerouslySetInnerHTML={{ __html: svgInput }}
            />
          </div>
        </div>

        {/* Footer */}
        <div className="flex items-center justify-between px-6 py-4 border-t border-slate-800 bg-slate-950/60">
          <button
            onClick={onClose}
            className="px-4 py-2 text-xs font-semibold text-slate-400 hover:text-white transition-colors"
          >
            Cancelar
          </button>
          <button
            onClick={handleApply}
            className="flex items-center gap-2 px-5 py-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold text-xs shadow-lg shadow-emerald-500/20 transition-all active:scale-95"
          >
            {appliedNotification ? (
              <>
                <Check className="w-4 h-4" />
                Aplicado com Sucesso!
              </>
            ) : (
              <>
                <Wand2 className="w-4 h-4" />
                Aplicar ao Abridor 3D
              </>
            )}
          </button>
        </div>

      </div>
    </div>
  );
};
