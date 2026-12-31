import React, { useState } from 'react';
import { Bookmark, FolderOpen, Trash2, Copy, LayoutGrid } from 'lucide-react';
import {
  PencilCaseProject,
  SavedPencilCaseEntry,
} from '../../types/pencilCase';
import {
  PENCIL_CASE_SVG_PRESETS,
  PENCIL_CASE_TEMPLATES,
} from '../../data/pencilCasePresets';

interface PencilCaseProjectsPanelProps {
  currentProject: PencilCaseProject;
  savedEntries: SavedPencilCaseEntry[];
  onLoadProject: (project: PencilCaseProject, label: string) => void;
  onSaveNew: (label: string) => void;
  onOverwrite: (entry: SavedPencilCaseEntry) => void;
  onDelete: (id: string) => void;
}

export const PencilCaseProjectsPanel: React.FC<PencilCaseProjectsPanelProps> = ({
  currentProject,
  savedEntries,
  onLoadProject,
  onSaveNew,
  onOverwrite,
  onDelete,
}) => {
  const [saveName, setSaveName] = useState(
    () => currentProject.name.text.trim() || 'Meu Estojo'
  );
  const [tab, setTab] = useState<'templates' | 'saved'>('templates');

  const handleSave = () => {
    const label = saveName.trim() || currentProject.name.text.trim() || 'Meu Estojo';
    onSaveNew(label);
    setTab('saved');
  };

  return (
    <div className="space-y-2.5">
      {/* Sub-tabs */}
      <div className="grid grid-cols-2 bg-slate-950 p-1 rounded-lg border border-slate-800 gap-1">
        <button
          onClick={() => setTab('templates')}
          className={`py-1 rounded text-[10px] font-bold flex items-center justify-center gap-1 cursor-pointer transition-colors ${
            tab === 'templates'
              ? 'bg-pink-500 text-slate-950'
              : 'text-slate-400 hover:text-white'
          }`}
        >
          <LayoutGrid className="w-3 h-3" />
          <span>Modelos ({PENCIL_CASE_TEMPLATES.length})</span>
        </button>
        <button
          onClick={() => setTab('saved')}
          className={`py-1 rounded text-[10px] font-bold flex items-center justify-center gap-1 cursor-pointer transition-colors ${
            tab === 'saved'
              ? 'bg-emerald-500 text-slate-950'
              : 'text-slate-400 hover:text-white'
          }`}
        >
          <FolderOpen className="w-3 h-3" />
          <span>Salvos ({savedEntries.length})</span>
        </button>
      </div>

      {/* Save bar */}
      <div className="flex items-center gap-1.5">
        <input
          type="text"
          value={saveName}
          onChange={(e) => setSaveName(e.target.value)}
          placeholder="Nome para salvar..."
          maxLength={28}
          className="flex-1 min-w-0 bg-slate-950 border border-slate-700 rounded-lg px-2 py-1.5 text-[11px] text-white focus:outline-none focus:border-emerald-400"
        />
        <button
          onClick={handleSave}
          className="px-2.5 py-1.5 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-[10px] font-black flex items-center gap-1 cursor-pointer shrink-0"
          title="Salvar configuração atual no navegador"
        >
          <Bookmark className="w-3 h-3" />
          <span>Salvar</span>
        </button>
      </div>

      {tab === 'templates' ? (
        <div className="grid grid-cols-2 gap-1.5">
          {PENCIL_CASE_TEMPLATES.map((tpl) => {
            const iconPreset = PENCIL_CASE_SVG_PRESETS.find(
              (p) => p.id === (tpl.project.lidIcon.enabled ? tpl.project.lidIcon.presetId : tpl.project.svg.presetId)
            );
            return (
              <button
                key={tpl.id}
                onClick={() =>
                  onLoadProject(JSON.parse(JSON.stringify(tpl.project)), tpl.title)
                }
                className="p-2 rounded-lg bg-slate-950 border border-slate-800 hover:border-pink-400/70 text-left transition-colors cursor-pointer group"
              >
                <div className="flex items-center justify-between gap-1 mb-1">
                  <div className="flex h-3 w-12 rounded overflow-hidden border border-slate-700">
                    <span className="flex-1" style={{ backgroundColor: tpl.project.colors.baseColor }} />
                    <span className="flex-1" style={{ backgroundColor: tpl.project.colors.lidColor }} />
                    <span className="flex-1" style={{ backgroundColor: tpl.project.colors.nameColor }} />
                  </div>
                  <span className="text-[9px] font-bold px-1.5 py-0.2 rounded bg-slate-800 text-slate-300 group-hover:bg-pink-500/20 group-hover:text-pink-300">
                    {tpl.badge}
                  </span>
                </div>
                <div className="flex items-center gap-1.5">
                  {iconPreset && (
                    <span
                      className="w-4 h-4 shrink-0 [&>svg]:w-full [&>svg]:h-full opacity-90"
                      dangerouslySetInnerHTML={{ __html: iconPreset.svg }}
                    />
                  )}
                  <div className="min-w-0">
                    <div className="text-[11px] font-bold text-white truncate">
                      {tpl.title}
                    </div>
                    <div className="text-[9px] text-slate-500 truncate">
                      {tpl.subtitle}
                    </div>
                  </div>
                </div>
              </button>
            );
          })}
        </div>
      ) : savedEntries.length === 0 ? (
        <div className="text-center py-4 px-2 bg-slate-950 border border-dashed border-slate-800 rounded-lg text-[10px] text-slate-500">
          Nenhum projeto salvo ainda. Digite um nome acima e clique em <strong>Salvar</strong> para guardar no navegador.
        </div>
      ) : (
        <div className="space-y-1.5 max-h-48 overflow-y-auto pr-0.5">
          {savedEntries.map((entry) => {
            const dateStr = new Date(entry.updatedAt).toLocaleDateString('pt-BR', {
              day: '2-digit',
              month: '2-digit',
            });
            return (
              <div
                key={entry.id}
                className="flex items-center justify-between gap-2 p-2 rounded-lg bg-slate-950 border border-slate-800"
              >
                <button
                  onClick={() =>
                    onLoadProject(JSON.parse(JSON.stringify(entry.project)), entry.name)
                  }
                  className="flex items-center gap-2 min-w-0 flex-1 text-left cursor-pointer group"
                >
                  <div className="flex flex-col w-2.5 h-6 rounded overflow-hidden shrink-0 border border-slate-700">
                    <span className="flex-1" style={{ backgroundColor: entry.project.colors.baseColor }} />
                    <span className="flex-1" style={{ backgroundColor: entry.project.colors.lidColor }} />
                  </div>
                  <div className="min-w-0">
                    <div className="text-[11px] font-bold text-white truncate group-hover:text-emerald-300">
                      {entry.name}
                    </div>
                    <div className="text-[9px] text-slate-500 truncate">
                      {entry.project.shapeMode === 'name_contour'
                        ? 'Nome • '
                        : entry.project.shapeMode === 'svg_preset' ||
                            entry.project.shapeMode === 'svg_custom'
                          ? 'SVG • '
                          : entry.project.cornerStyle === 'scallop'
                            ? 'Ondulado • '
                            : ''}
                      {entry.project.lidType === 'slide'
                        ? 'Slide'
                        : entry.project.lidType === 'hinge'
                          ? 'Dobradiça'
                          : 'Encaixe'}
                      {entry.project.ledBay?.enabled ? ' • LED' : ''}
                      {entry.project.keychain?.enabled ? ' • Chaveiro' : ''} •{' '}
                      {entry.project.dimensions.compartments} comp. • {dateStr}
                    </div>
                  </div>
                </button>
                <div className="flex items-center gap-1 shrink-0">
                  <button
                    onClick={() => onOverwrite(entry)}
                    className="p-1 rounded bg-slate-800 hover:bg-emerald-500/20 text-slate-400 hover:text-emerald-300 cursor-pointer"
                    title="Sobrescrever com o estado atual"
                  >
                    <Copy className="w-3 h-3" />
                  </button>
                  <button
                    onClick={() => onDelete(entry.id)}
                    className="p-1 rounded bg-slate-800 hover:bg-rose-500/20 text-slate-400 hover:text-rose-400 cursor-pointer"
                    title="Excluir projeto salvo"
                  >
                    <Trash2 className="w-3 h-3" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
