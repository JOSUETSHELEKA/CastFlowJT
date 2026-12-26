import React from 'react';
import {
  Check,
  History,
  Redo2,
  RotateCcw,
  Trash2,
  Undo2,
  X,
} from 'lucide-react';
import {
  StudioHistoryEntry,
  formatRelativeTime,
  formatSavedTime,
} from '../data/historyStore';

interface HistoryModalProps {
  entries: StudioHistoryEntry[];
  currentIndex: number;
  lastSavedAt: number | null;
  canUndo: boolean;
  canRedo: boolean;
  onUndo: () => void;
  onRedo: () => void;
  onRestoreEntry: (index: number) => void;
  onSaveManualSnapshot: () => void;
  onClearHistory: () => void;
  onClose: () => void;
}

export const HistoryModal: React.FC<HistoryModalProps> = ({
  entries,
  currentIndex,
  lastSavedAt,
  canUndo,
  canRedo,
  onUndo,
  onRedo,
  onRestoreEntry,
  onSaveManualSnapshot,
  onClearHistory,
  onClose,
}) => {
  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/75 backdrop-blur-sm sm:items-center sm:p-4">
      <div className="flex max-h-[90vh] w-full max-w-xl flex-col overflow-hidden rounded-t-2xl border border-[#262B34] bg-[#13161B] text-[#F1F5F9] sm:rounded-xl">
        <div className="flex items-center justify-between gap-4 border-b border-[#232830] px-5 py-4">
          <div className="flex items-center gap-2.5 min-w-0">
            <History className="h-4 w-4 text-[#60A5FA] shrink-0" />
            <div className="min-w-0">
              <h2 className="font-[Manrope] text-base font-semibold text-white truncate">
                Sauvegarde automatique & historique
              </h2>
              <p className="text-xs text-[#94A3B8]">
                {lastSavedAt
                  ? `Dernière sauvegarde auto à ${formatSavedTime(lastSavedAt)}`
                  : 'Enregistrement automatique actif'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="flex h-9 w-9 items-center justify-center rounded-md text-[#94A3B8] hover:bg-[#232830] hover:text-white shrink-0"
            aria-label="Fermer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#232830] bg-[#101318] px-5 py-3">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onUndo}
              disabled={!canUndo}
              className="flex min-h-[34px] items-center gap-1.5 rounded-md border border-[#2C333F] bg-[#1A1E24] px-3 text-xs font-medium text-[#E2E8F0] hover:bg-[#232830] disabled:opacity-40 disabled:cursor-not-allowed whitespace-nowrap"
            >
              <Undo2 className="h-3.5 w-3.5" />
              <span>Retour</span>
            </button>
            <button
              type="button"
              onClick={onRedo}
              disabled={!canRedo}
              className="flex min-h-[34px] items-center gap-1.5 rounded-md border border-[#2C333F] bg-[#1A1E24] px-3 text-xs font-medium text-[#E2E8F0] hover:bg-[#232830] disabled:opacity-40 disabled:cursor-not-allowed whitespace-nowrap"
            >
              <Redo2 className="h-3.5 w-3.5" />
              <span>Rétablir</span>
            </button>
          </div>
          <button
            type="button"
            onClick={onSaveManualSnapshot}
            className="flex min-h-[34px] items-center gap-1.5 rounded-md bg-[#3B82F6] px-3 text-xs font-medium text-white hover:bg-[#2563EB] whitespace-nowrap"
          >
            <Check className="h-3.5 w-3.5" />
            <span>Créer un point de retour</span>
          </button>
        </div>

        <div className="flex-1 overflow-y-auto divide-y divide-[#232830]">
          {entries.length === 0 ? (
            <div className="p-8 text-center text-xs text-[#64748B]">
              Aucune configuration enregistrée dans l’historique pour le moment.
            </div>
          ) : (
            entries.map((entry, idx) => {
              const isCurrent = idx === currentIndex;
              return (
                <div
                  key={entry.id}
                  className={`flex items-center justify-between gap-3 px-5 py-3 text-xs ${
                    isCurrent ? 'bg-[#3B82F6]/10' : 'hover:bg-[#181C22]'
                  }`}
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2">
                      <span className="truncate font-semibold text-white">
                        {entry.label}
                      </span>
                      {isCurrent && (
                        <span className="font-mono text-[10px] text-[#60A5FA] shrink-0">
                          Actuel
                        </span>
                      )}
                    </div>
                    <div className="mt-0.5 font-mono text-[11px] tabular-nums text-[#94A3B8]">
                      {formatSavedTime(entry.savedAt)} · {formatRelativeTime(entry.savedAt)} ·{' '}
                      {entry.sceneCount} scène{entry.sceneCount > 1 ? 's' : ''} ·{' '}
                      {entry.sourceCount} source{entry.sourceCount > 1 ? 's' : ''}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => onRestoreEntry(idx)}
                    disabled={isCurrent}
                    className="flex min-h-[32px] shrink-0 items-center gap-1 rounded-md border border-[#2C333F] bg-[#1A1E24] px-2.5 text-xs font-medium text-[#E2E8F0] hover:border-[#3B82F6] hover:text-white disabled:opacity-40 disabled:cursor-not-allowed whitespace-nowrap"
                  >
                    <RotateCcw className="h-3 w-3" />
                    <span>Restaurer</span>
                  </button>
                </div>
              );
            })
          )}
        </div>

        <div className="flex items-center justify-between gap-2 border-t border-[#232830] px-5 py-3">
          <button
            type="button"
            onClick={onClearHistory}
            disabled={entries.length <= 1}
            className="flex min-h-[34px] items-center gap-1.5 rounded-md border border-[#2C333F] px-3 text-xs text-[#94A3B8] hover:border-[#E53935]/50 hover:text-[#FCA5A5] disabled:opacity-40"
          >
            <Trash2 className="h-3.5 w-3.5" />
            <span>Vider les anciens points</span>
          </button>
          <button
            type="button"
            onClick={onClose}
            className="min-h-[34px] rounded-md border border-[#2C333F] bg-[#1A1E24] px-4 text-xs font-medium text-white hover:bg-[#232830]"
          >
            Fermer
          </button>
        </div>
      </div>
    </div>
  );
};
