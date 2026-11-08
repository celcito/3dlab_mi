import React from 'react';
import { X, Beer, ShieldCheck, Printer, Key, Check } from 'lucide-react';

interface HelpModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export const HelpModal: React.FC<HelpModalProps> = ({ isOpen, onClose }) => {
  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/75 backdrop-blur-sm p-4 overflow-y-auto">
      <div className="bg-slate-900 border border-slate-700 rounded-2xl w-full max-w-xl shadow-2xl overflow-hidden flex flex-col my-auto text-slate-200">
        
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-800 bg-slate-950/60">
          <div className="flex items-center gap-3">
            <div className="p-2 rounded-xl bg-amber-500/10 border border-amber-500/30 text-amber-400">
              <Beer className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-base font-bold text-white">Guia de Impressão 3D & Mecânica do Abridor</h2>
              <p className="text-xs text-slate-400">Calibragem de alavanca para latas de alumínio e configurações ideais</p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Content */}
        <div className="p-6 space-y-4 text-xs leading-relaxed">
          {/* Mechanical Slot */}
          <div className="bg-slate-950/50 p-4 rounded-xl border border-slate-800 space-y-2">
            <div className="flex items-center gap-2 text-amber-400 font-bold">
              <Beer className="w-4 h-4" />
              <span>Abridor Oposto à Argola & Chanfro pra Dentro da Peça</span>
            </div>
            <p className="text-slate-300">
              O abridor é posicionado obrigatoriamente no <strong>lado oposto à argola do chaveiro</strong>, garantindo braço de alavanca livre sem interferência da chave ou do elo de metal. A cavidade possui um <strong>chanfro pra dentro da peça</strong> (com rampa inclinada e dente de apoio a 45°), proporcionando engate firme por baixo do anel/lacre e dispensando suportes de impressão 3D.
            </p>
          </div>

          {/* Slicer Settings */}
          <div className="bg-slate-950/50 p-4 rounded-xl border border-slate-800 space-y-2">
            <div className="flex items-center gap-2 text-emerald-400 font-bold">
              <Printer className="w-4 h-4" />
              <span>Parâmetros de Fatiamento Recomendados (Slicer)</span>
            </div>
            <ul className="space-y-1.5 text-slate-300">
              <li className="flex items-center gap-2">
                <Check className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                <span><strong>Perímetros (Paredes):</strong> Mínimo de 4 a 5 linhas (para resistir ao torque de abertura).</span>
              </li>
              <li className="flex items-center gap-2">
                <Check className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                <span><strong>Preenchimento (Infill):</strong> 25% a 35% Gyroid ou Tri-hexagonal.</span>
              </li>
              <li className="flex items-center gap-2">
                <Check className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                <span><strong>Filamento Ideal:</strong> PETG ou PLA+ (alta resistência mecânica).</span>
              </li>
              <li className="flex items-center gap-2">
                <Check className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                <span><strong>Aderência na Mesa:</strong> A argola e o corpo estão alinhados em Z = 0.0mm, dispensando suportes de impressão.</span>
              </li>
            </ul>
          </div>

          {/* Multi-material compatibility */}
          <div className="bg-slate-950/50 p-4 rounded-xl border border-slate-800 space-y-2">
            <div className="flex items-center gap-2 text-cyan-400 font-bold">
              <ShieldCheck className="w-4 h-4" />
              <span>Arquivo .3MF Multicolor</span>
            </div>
            <p className="text-slate-300">
              O arquivo 3MF exportado é particionado em objetos separados por cor de filamento. Ao abrir no <strong>Bambu Studio</strong>, <strong>OrcaSlicer</strong> ou <strong>PrusaSlicer</strong>, os filamentos são associados automaticamente aos slots do AMS/MMU.
            </p>
          </div>
        </div>

        {/* Footer */}
        <div className="p-4 border-t border-slate-800 bg-slate-950/60 flex justify-end">
          <button
            onClick={onClose}
            className="px-5 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold text-xs transition-colors"
          >
            Entendido
          </button>
        </div>

      </div>
    </div>
  );
};
