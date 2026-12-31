import React, { useEffect, useState } from 'react';
import {
  X,
  Beer,
  ShieldCheck,
  Printer,
  Check,
  Layers,
  Grid,
  LifeBuoy,
  Sparkles,
} from 'lucide-react';

interface HelpModalProps {
  isOpen: boolean;
  onClose: () => void;
}

type HelpTab = 'estojo' | 'abridor';

export const HelpModal: React.FC<HelpModalProps> = ({ isOpen, onClose }) => {
  const [activeTab, setActiveTab] = useState<HelpTab>('estojo');

  useEffect(() => {
    if (isOpen && typeof window !== 'undefined') {
      const hash = window.location.hash.toLowerCase();
      setActiveTab(hash.includes('estojo') ? 'estojo' : 'abridor');
    }
  }, [isOpen]);

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 p-4 overflow-y-auto">
      <div className="bg-slate-900 border border-slate-700 rounded-2xl w-full max-w-xl shadow-2xl overflow-hidden flex flex-col my-auto text-slate-200 max-h-[90vh]">
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-800 bg-slate-950/70 shrink-0">
          <div className="flex items-center gap-3">
            <div className="p-2 rounded-xl bg-emerald-500/10 border border-emerald-500/30 text-emerald-400">
              <Printer className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-base font-bold text-white">
                Guia de Impressão 3D & Fatiamento
              </h2>
              <p className="text-xs text-slate-400">
                Parâmetros recomendados de infill, altura de camada, paredes e suportes
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Tabs */}
        <div className="px-6 pt-3 pb-0 bg-slate-950/40 border-b border-slate-800 flex gap-2 shrink-0">
          <button
            onClick={() => setActiveTab('estojo')}
            className={`px-3.5 py-2 text-xs font-bold border-b-2 flex items-center gap-1.5 transition-colors cursor-pointer ${
              activeTab === 'estojo'
                ? 'border-pink-400 text-pink-300'
                : 'border-transparent text-slate-400 hover:text-white'
            }`}
          >
            <Sparkles className="w-3.5 h-3.5" />
            <span>Estojo Infantil 3D</span>
          </button>
          <button
            onClick={() => setActiveTab('abridor')}
            className={`px-3.5 py-2 text-xs font-bold border-b-2 flex items-center gap-1.5 transition-colors cursor-pointer ${
              activeTab === 'abridor'
                ? 'border-amber-400 text-amber-300'
                : 'border-transparent text-slate-400 hover:text-white'
            }`}
          >
            <Beer className="w-3.5 h-3.5" />
            <span>Abridor / Chaveiro</span>
          </button>
        </div>

        {/* Content */}
        <div className="p-6 space-y-4 text-xs leading-relaxed overflow-y-auto">
          {activeTab === 'estojo' ? (
            <>
              {/* Quick 3-metric grid */}
              <div className="grid grid-cols-3 gap-2.5">
                <div className="bg-slate-950 border border-slate-800 rounded-xl p-3 text-center">
                  <Layers className="w-4 h-4 text-cyan-400 mx-auto mb-1" />
                  <div className="text-[10px] font-semibold text-slate-400">
                    Altura de Camada
                  </div>
                  <div className="text-sm font-black text-white font-mono">0,20 mm</div>
                  <div className="text-[10px] text-slate-500">0,16 mm p/ mais precisão</div>
                </div>
                <div className="bg-slate-950 border border-slate-800 rounded-xl p-3 text-center">
                  <Grid className="w-4 h-4 text-emerald-400 mx-auto mb-1" />
                  <div className="text-[10px] font-semibold text-slate-400">
                    Infill
                  </div>
                  <div className="text-sm font-black text-white font-mono">15%–20%</div>
                  <div className="text-[10px] text-slate-500">Padrão Gyroid</div>
                </div>
                <div className="bg-slate-950 border border-slate-800 rounded-xl p-3 text-center">
                  <LifeBuoy className="w-4 h-4 text-pink-400 mx-auto mb-1" />
                  <div className="text-[10px] font-semibold text-slate-400">
                    Suportes
                  </div>
                  <div className="text-sm font-black text-white">Desativado</div>
                  <div className="text-[10px] text-slate-500">Só p/ vão LED &gt; 55 mm</div>
                </div>
              </div>

              {/* Detailed slicer checklist */}
              <div className="bg-slate-950/60 p-4 rounded-xl border border-slate-800 space-y-2">
                <div className="flex items-center gap-2 text-emerald-400 font-bold">
                  <Printer className="w-4 h-4" />
                  <span>Configurações Recomendadas (Bambu / Orca / Prusa)</span>
                </div>
                <ul className="space-y-1.5 text-slate-300">
                  <li className="flex items-start gap-2">
                    <Check className="w-3.5 h-3.5 text-emerald-400 shrink-0 mt-0.5" />
                    <span>
                      <strong>Perímetros (Paredes):</strong> 3 a 4 linhas (bico 0,4 mm) para resistir a quedas na mochila escolar.
                    </span>
                  </li>
                  <li className="flex items-start gap-2">
                    <Check className="w-3.5 h-3.5 text-emerald-400 shrink-0 mt-0.5" />
                    <span>
                      <strong>Tampa Slide (Deslizante):</strong> Folga ideal de <strong>0,20 a 0,30 mm</strong> com <strong>trava de retenção ("click")</strong> nos trilhos para a tampa não cair. Base e tampa apoiadas em Z = 0,0 mm e <strong>sem suportes</strong>.
                    </span>
                  </li>
                  <li className="flex items-start gap-2">
                    <Check className="w-3.5 h-3.5 text-emerald-400 shrink-0 mt-0.5" />
                    <span>
                      <strong>Dobradiça Print-in-Place:</strong> Use folga <strong>0,35 a 0,45 mm</strong>, camada 0,16–0,20 mm e compensação de pé-de-elefante (0,15 mm) para não fundir.
                    </span>
                  </li>
                  <li className="flex items-start gap-2">
                    <Check className="w-3.5 h-3.5 text-emerald-400 shrink-0 mt-0.5" />
                    <span>
                      <strong>Tampa de Encaixe:</strong> Tampas lisas (sem alto-relevo) são exportadas de cabeça para baixo para apoiar o topo direto na mesa sem suportes.
                    </span>
                  </li>
                  <li className="flex items-start gap-2">
                    <Check className="w-3.5 h-3.5 text-emerald-400 shrink-0 mt-0.5" />
                    <span>
                      <strong>Luz LED (Base):</strong> As travas chanfradas imprimem sem suportes. Se o vão da luz passar de 55 mm, ative suporte apenas na mesa (<em>Build Plate Only</em>).
                    </span>
                  </li>
                  <li className="flex items-start gap-2">
                    <Check className="w-3.5 h-3.5 text-emerald-400 shrink-0 mt-0.5" />
                    <span>
                      <strong>Chaveiro Lateral:</strong> Na posição <strong>Base (Z=0)</strong> dispensa suportes; se quiser mais resistência a puxões, aplique modificador local com <strong>35% de infill</strong> na argola.
                    </span>
                  </li>
                  <li className="flex items-start gap-2">
                    <Check className="w-3.5 h-3.5 text-emerald-400 shrink-0 mt-0.5" />
                    <span>
                      <strong>Filamento Ideal:</strong> PLA+ ou PETG (evite deixar PLA comum exposto a sol forte dentro do carro).
                    </span>
                  </li>
                </ul>
              </div>
            </>
          ) : (
            <>
              {/* Quick 3-metric grid */}
              <div className="grid grid-cols-3 gap-2.5">
                <div className="bg-slate-950 border border-slate-800 rounded-xl p-3 text-center">
                  <Layers className="w-4 h-4 text-cyan-400 mx-auto mb-1" />
                  <div className="text-[10px] font-semibold text-slate-400">
                    Altura de Camada
                  </div>
                  <div className="text-sm font-black text-white font-mono">0,20 mm</div>
                  <div className="text-[10px] text-slate-500">Primeira camada 0,20 mm</div>
                </div>
                <div className="bg-slate-950 border border-slate-800 rounded-xl p-3 text-center">
                  <Grid className="w-4 h-4 text-emerald-400 mx-auto mb-1" />
                  <div className="text-[10px] font-semibold text-slate-400">
                    Infill
                  </div>
                  <div className="text-sm font-black text-white font-mono">25%–35%</div>
                  <div className="text-[10px] text-slate-500">Gyroid / Tri-hexagonal</div>
                </div>
                <div className="bg-slate-950 border border-slate-800 rounded-xl p-3 text-center">
                  <LifeBuoy className="w-4 h-4 text-amber-400 mx-auto mb-1" />
                  <div className="text-[10px] font-semibold text-slate-400">
                    Suportes
                  </div>
                  <div className="text-sm font-black text-white">Desativado</div>
                  <div className="text-[10px] text-slate-500">Chanfro 45° embutido</div>
                </div>
              </div>

              {/* Mechanical Slot */}
              <div className="bg-slate-950/60 p-4 rounded-xl border border-slate-800 space-y-2">
                <div className="flex items-center gap-2 text-amber-400 font-bold">
                  <Beer className="w-4 h-4" />
                  <span>Abridor Oposto à Argola & Chanfro pra Dentro da Peça</span>
                </div>
                <p className="text-slate-300">
                  O abridor é posicionado obrigatoriamente no <strong>lado oposto à argola do chaveiro</strong>, garantindo braço de alavanca livre sem interferência da chave ou do elo de metal. A cavidade possui um <strong>chanfro pra dentro da peça</strong> (com rampa inclinada e dente de apoio a 45°), proporcionando engate firme por baixo do anel/lacre e dispensando suportes de impressão 3D.
                </p>
              </div>

              {/* Slicer Settings */}
              <div className="bg-slate-950/60 p-4 rounded-xl border border-slate-800 space-y-2">
                <div className="flex items-center gap-2 text-emerald-400 font-bold">
                  <Printer className="w-4 h-4" />
                  <span>Parâmetros de Fatiamento Recomendados (Slicer)</span>
                </div>
                <ul className="space-y-1.5 text-slate-300">
                  <li className="flex items-start gap-2">
                    <Check className="w-3.5 h-3.5 text-emerald-400 shrink-0 mt-0.5" />
                    <span>
                      <strong>Perímetros (Paredes):</strong> Mínimo de 4 a 5 linhas (para resistir ao torque de abertura).
                    </span>
                  </li>
                  <li className="flex items-start gap-2">
                    <Check className="w-3.5 h-3.5 text-emerald-400 shrink-0 mt-0.5" />
                    <span>
                      <strong>Preenchimento (Infill):</strong> 25% a 35% Gyroid ou Tri-hexagonal.
                    </span>
                  </li>
                  <li className="flex items-start gap-2">
                    <Check className="w-3.5 h-3.5 text-emerald-400 shrink-0 mt-0.5" />
                    <span>
                      <strong>Altura de Camada:</strong> 0,20 mm (ou 0,16 mm para detalhes mais nítidos no relevo).
                    </span>
                  </li>
                  <li className="flex items-start gap-2">
                    <Check className="w-3.5 h-3.5 text-emerald-400 shrink-0 mt-0.5" />
                    <span>
                      <strong>Filamento Ideal:</strong> PETG ou PLA+ (alta resistência mecânica).
                    </span>
                  </li>
                  <li className="flex items-start gap-2">
                    <Check className="w-3.5 h-3.5 text-emerald-400 shrink-0 mt-0.5" />
                    <span>
                      <strong>Suportes & Aderência:</strong> Desativado — a argola e o corpo estão alinhados em Z = 0,0 mm.
                    </span>
                  </li>
                </ul>
              </div>
            </>
          )}

          {/* Multi-material compatibility (shared) */}
          <div className="bg-slate-950/60 p-4 rounded-xl border border-slate-800 space-y-2">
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
        <div className="p-4 border-t border-slate-800 bg-slate-950/70 flex justify-end shrink-0">
          <button
            onClick={onClose}
            className="px-5 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold text-xs transition-colors cursor-pointer"
          >
            Entendido
          </button>
        </div>
      </div>
    </div>
  );
};
