import React from 'react';
import { Download, Beer, HelpCircle, Box, ExternalLink, Sparkles } from 'lucide-react';
import { OpenerProject } from '../types';

export type StudioPage = 'opener' | 'modeler' | 'pencil_case';

interface HeaderProps {
  project: OpenerProject;
  activeMode: StudioPage;
  onNavigate: (page: StudioPage) => void;
  onDownload3MF: () => void;
  onDownloadSTL: () => void;
  isExporting: boolean;
  onOpenHelp: () => void;
}

export const Header: React.FC<HeaderProps> = ({
  activeMode,
  onNavigate,
  onDownload3MF,
  onDownloadSTL,
  isExporting,
  onOpenHelp
}) => {
  const nextTabHref =
    activeMode === 'opener'
      ? '#/estojo'
      : activeMode === 'pencil_case'
        ? '#/modelador'
        : '#/abridor';
  const nextTabLabel =
    activeMode === 'opener'
      ? 'Estojo'
      : activeMode === 'pencil_case'
        ? 'Modelador'
        : 'Abridor';

  return (
    <header className="h-14 bg-slate-950 border-b border-slate-800 px-3 md:px-4 flex items-center justify-between z-20 text-slate-200 shrink-0">
      {/* Left: Branding & Page Navigation Links */}
      <div className="flex items-center gap-2 md:gap-3 overflow-x-auto scrollbar-none py-1">
        <div className="flex items-center gap-2 shrink-0">
          <div className="w-8 h-8 rounded-xl bg-gradient-to-tr from-emerald-600 to-teal-400 flex items-center justify-center text-slate-950 shadow-md shadow-emerald-500/20 font-black text-sm">
            <Box className="w-4 h-4" />
          </div>
          <div className="hidden sm:block">
            <div className="flex items-center gap-2">
              <span className="font-extrabold text-sm text-white tracking-tight">
                Studio 3D
              </span>
              <span className="bg-emerald-500/10 text-emerald-400 text-[10px] font-bold px-2 py-0.5 rounded-full border border-emerald-500/30">
                v2.1 Multi-Página
              </span>
            </div>
          </div>
        </div>

        {/* Multi-Page Navigation Bar */}
        <nav className="flex items-center bg-slate-900 border border-slate-800 p-1 rounded-xl shrink-0" aria-label="Páginas do App">
          {/* Page 1: Abridor */}
          <a
            id="nav-page-opener"
            href="#/abridor"
            onClick={(e) => {
              e.preventDefault();
              onNavigate('opener');
            }}
            className={`px-2.5 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1.5 transition-all no-underline ${
              activeMode === 'opener'
                ? 'bg-emerald-500 text-slate-950 shadow-md shadow-emerald-500/20'
                : 'text-slate-400 hover:text-white'
            }`}
          >
            <Beer className="w-3.5 h-3.5" />
            <span>Abridor</span>
          </a>

          {/* Page 2: Modelador 3D */}
          <a
            id="nav-page-modeler"
            href="#/modelador"
            onClick={(e) => {
              e.preventDefault();
              onNavigate('modeler');
            }}
            className={`px-2.5 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1.5 transition-all no-underline ${
              activeMode === 'modeler'
                ? 'bg-emerald-500 text-slate-950 shadow-md shadow-emerald-500/20'
                : 'text-slate-400 hover:text-white'
            }`}
          >
            <Box className="w-3.5 h-3.5" />
            <span className="flex items-center gap-1">
              <span>Modelador 3D</span>
              <span className="bg-amber-400/20 text-amber-300 text-[9px] px-1.5 py-0.2 rounded font-mono hidden md:inline">
                CAD
              </span>
            </span>
          </a>

          {/* Page 3: Estojo Infantil */}
          <a
            id="nav-page-pencil-case"
            href="#/estojo"
            onClick={(e) => {
              e.preventDefault();
              onNavigate('pencil_case');
            }}
            className={`px-2.5 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1.5 transition-all no-underline ${
              activeMode === 'pencil_case'
                ? 'bg-gradient-to-r from-pink-500 to-amber-400 text-slate-950 shadow-md shadow-pink-500/20'
                : 'text-slate-400 hover:text-white'
            }`}
          >
            <Sparkles className="w-3.5 h-3.5" />
            <span className="flex items-center gap-1">
              <span>Estojo Infantil</span>
              <span className={`text-[9px] px-1.5 py-0.2 rounded font-bold hidden lg:inline ${
                activeMode === 'pencil_case'
                  ? 'bg-slate-950/20 text-slate-950'
                  : 'bg-pink-500/20 text-pink-300'
              }`}>
                NOVO
              </span>
            </span>
          </a>
        </nav>

        {/* Link to open another page in a separate browser tab */}
        <a
          id="link-open-modeler-newtab"
          href={nextTabHref}
          target="_blank"
          rel="noopener noreferrer"
          className="hidden xl:flex items-center gap-1.5 text-xs text-slate-400 hover:text-emerald-400 hover:bg-slate-900 border border-transparent hover:border-slate-800 px-2.5 py-1.5 rounded-lg transition-all no-underline shrink-0"
          title={`Abrir ${nextTabLabel} em Nova Aba`}
        >
          <ExternalLink className="w-3.5 h-3.5" />
          <span>Abrir {nextTabLabel} em Nova Aba</span>
        </a>
      </div>

      {/* Right: Quick actions */}
      <div className="flex items-center gap-2 shrink-0">
        <button
          onClick={onOpenHelp}
          className="p-2 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800/80 transition-colors cursor-pointer"
          title="Instruções de Impressão 3D & Mecânica"
        >
          <HelpCircle className="w-4 h-4" />
        </button>

        {(activeMode === 'opener' || activeMode === 'pencil_case') && (
          <>
            <button
              onClick={onDownloadSTL}
              className="hidden sm:flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-semibold border border-slate-700 transition-colors cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              <span>STL</span>
            </button>

            <button
              onClick={onDownload3MF}
              disabled={isExporting}
              className={`flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-slate-950 text-xs font-black shadow-md transition-all active:scale-95 cursor-pointer disabled:opacity-60 ${
                activeMode === 'pencil_case'
                  ? 'bg-gradient-to-r from-pink-500 to-amber-400 hover:from-pink-400 hover:to-amber-300 shadow-pink-500/20'
                  : 'bg-emerald-500 hover:bg-emerald-400 shadow-emerald-500/20'
              }`}
            >
              <Download className="w-3.5 h-3.5" />
              <span>Baixar 3MF</span>
            </button>
          </>
        )}
      </div>
    </header>
  );
};
