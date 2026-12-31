import React, { useState } from 'react';
import {
  Check,
  Copy,
  Download,
  Mail,
  MessageSquarePlus,
  Trash2,
  X,
} from 'lucide-react';
import {
  FeedbackItem,
  FeedbackPriority,
  FeedbackStatus,
  FeedbackType,
  formatFeedbackReport,
  loadFeedbackItems,
  saveFeedbackItems,
} from '../data/feedbackStore';
import { CONTACT_EMAIL, LICENSE_VERSION } from '../data/licenseText';

interface FeedbackModalProps {
  onClose: () => void;
}

const TYPE_LABELS: Record<FeedbackType, string> = {
  bug: 'Anomalie / Bug',
  improvement: 'Amélioration',
  feature: 'Nouvelle fonction',
};

const STATUS_LABELS: Record<FeedbackStatus, string> = {
  open: 'À traiter',
  in_progress: 'En cours',
  done: 'Corrigé',
};

export const FeedbackModal: React.FC<FeedbackModalProps> = ({ onClose }) => {
  const [items, setItems] = useState<FeedbackItem[]>(() => loadFeedbackItems());
  const [type, setType] = useState<FeedbackType>('bug');
  const [priority, setPriority] = useState<FeedbackPriority>('normal');
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [copied, setCopied] = useState(false);

  const persist = (next: FeedbackItem[]) => {
    setItems(next);
    saveFeedbackItems(next);
  };

  const handleAdd = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanTitle = title.trim();
    if (!cleanTitle) return;
    const entry: FeedbackItem = {
      id: `fb-${Date.now()}`,
      type,
      priority,
      status: 'open',
      title: cleanTitle,
      description: description.trim(),
      createdAt: new Date().toISOString(),
      appVersion: LICENSE_VERSION,
    };
    persist([entry, ...items]);
    setTitle('');
    setDescription('');
  };

  const handleUpdateStatus = (id: string, status: FeedbackStatus) => {
    persist(items.map((it) => (it.id === id ? { ...it, status } : it)));
  };

  const handleDelete = (id: string) => {
    persist(items.filter((it) => it.id !== id));
  };

  const handleCopyReport = async () => {
    try {
      await navigator.clipboard.writeText(formatFeedbackReport(items));
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      // ignore
    }
  };

  const handleExportTxt = () => {
    const blob = new Blob([formatFeedbackReport(items)], {
      type: 'text/plain;charset=utf-8',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `JT STUDIO 2026-Ameliorations.txt`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  };

  const mailtoBody = encodeURIComponent(
    items.length > 0
      ? formatFeedbackReport(items)
      : `Bonjour,\n\nVoici une anomalie ou suggestion pour JT STUDIO 2026 :\n${title}\n${description}`
  );
  const mailtoHref = `mailto:${CONTACT_EMAIL}?subject=${encodeURIComponent('JT STUDIO 2026 — Anomalies & améliorations')}&body=${mailtoBody}`;

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/75 backdrop-blur-sm sm:items-center sm:p-4">
      <div className="flex max-h-[92vh] w-full max-w-2xl flex-col overflow-hidden rounded-t-2xl border border-[#262B34] bg-[#13161B] text-[#F1F5F9] sm:rounded-xl">
        <div className="flex items-center justify-between gap-3 border-b border-[#232830] px-5 py-4">
          <div className="flex items-center gap-2.5 min-w-0">
            <MessageSquarePlus className="h-4 w-4 text-amber-400 shrink-0" />
            <div className="min-w-0">
              <h2 className="font-[Manrope] text-base font-semibold text-white truncate">
                Anomalies & améliorations ({items.length})
              </h2>
              <p className="text-[11px] text-[#94A3B8]">
                Notez chaque anomalie constatée pour améliorer JT STUDIO 2026 au fil du temps.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="flex h-9 w-9 items-center justify-center rounded-md text-[#94A3B8] hover:bg-[#232830] hover:text-white"
            aria-label="Fermer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-5 space-y-5">
          {/* Add form */}
          <form
            onSubmit={handleAdd}
            className="rounded-lg border border-[#2C333F] bg-[#161A20] p-4 space-y-3"
          >
            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
              <select
                value={type}
                onChange={(e) => setType(e.target.value as FeedbackType)}
                className="min-h-[38px] rounded-md border border-[#2C333F] bg-[#0D0F12] px-2.5 text-xs text-white outline-none focus:border-[#3B82F6]"
              >
                <option value="bug">Anomalie / Bug</option>
                <option value="improvement">Amélioration</option>
                <option value="feature">Nouvelle fonction</option>
              </select>
              <select
                value={priority}
                onChange={(e) =>
                  setPriority(e.target.value as FeedbackPriority)
                }
                className="min-h-[38px] rounded-md border border-[#2C333F] bg-[#0D0F12] px-2.5 text-xs text-white outline-none focus:border-[#3B82F6]"
              >
                <option value="high">Priorité haute</option>
                <option value="normal">Priorité normale</option>
                <option value="low">Priorité basse</option>
              </select>
            </div>
            <input
              type="text"
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Résumé court (ex. Le son du MP3 coupe après 2 minutes)"
              className="min-h-[38px] w-full rounded-md border border-[#2C333F] bg-[#0D0F12] px-3 text-xs text-white outline-none focus:border-[#3B82F6]"
            />
            <textarea
              rows={3}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Expliquez ce qui s’est passé ou l’amélioration souhaitée…"
              className="w-full rounded-md border border-[#2C333F] bg-[#0D0F12] px-3 py-2 text-xs text-white outline-none focus:border-[#3B82F6]"
            />
            <div className="flex flex-wrap items-center justify-between gap-2">
              <a
                href={mailtoHref}
                className="flex items-center gap-1.5 text-[11px] font-medium text-[#60A5FA] hover:underline"
              >
                <Mail className="h-3.5 w-3.5" />
                <span>Envoyer à {CONTACT_EMAIL}</span>
              </a>
              <button
                type="submit"
                className="min-h-[36px] rounded-md bg-[#3B82F6] px-4 text-xs font-semibold text-white hover:bg-[#2563EB]"
              >
                Enregistrer dans le suivi
              </button>
            </div>
          </form>

          {/* Actions bar */}
          {items.length > 0 && (
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-semibold text-[#CBD5E1]">
                Historique local des retours
              </span>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => void handleCopyReport()}
                  className="flex items-center gap-1 rounded border border-[#2C333F] bg-[#181C22] px-2.5 py-1 text-[11px] text-[#E2E8F0] hover:border-[#3B82F6]"
                >
                  {copied ? (
                    <Check className="h-3 w-3 text-[#4ADE80]" />
                  ) : (
                    <Copy className="h-3 w-3" />
                  )}
                  <span>{copied ? 'Copié' : 'Copier'}</span>
                </button>
                <button
                  type="button"
                  onClick={handleExportTxt}
                  className="flex items-center gap-1 rounded border border-[#2C333F] bg-[#181C22] px-2.5 py-1 text-[11px] text-[#E2E8F0] hover:border-[#3B82F6]"
                >
                  <Download className="h-3 w-3" />
                  <span>Exporter (.txt)</span>
                </button>
              </div>
            </div>
          )}

          {/* Items list */}
          <div className="space-y-2">
            {items.length === 0 ? (
              <p className="py-6 text-center text-xs text-[#64748B]">
                Aucune anomalie ni suggestion enregistrée pour l’instant.
              </p>
            ) : (
              items.map((item) => (
                <div
                  key={item.id}
                  className="rounded-lg border border-[#232830] bg-[#181C22] p-3 space-y-1.5"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2 min-w-0">
                      <span
                        className={`rounded px-1.5 py-0.5 text-[9px] font-bold uppercase ${
                          item.type === 'bug'
                            ? 'bg-[#E53935]/20 text-[#FCA5A5]'
                            : item.type === 'improvement'
                              ? 'bg-amber-500/20 text-amber-300'
                              : 'bg-[#3B82F6]/20 text-[#93C5FD]'
                        }`}
                      >
                        {TYPE_LABELS[item.type]}
                      </span>
                      <span className="truncate text-xs font-semibold text-white">
                        {item.title}
                      </span>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <select
                        value={item.status}
                        onChange={(e) =>
                          handleUpdateStatus(
                            item.id,
                            e.target.value as FeedbackStatus
                          )
                        }
                        className="rounded border border-[#2C333F] bg-[#0D0F12] px-1.5 py-0.5 text-[10px] text-[#E2E8F0] outline-none"
                      >
                        {(['open', 'in_progress', 'done'] as const).map((st) => (
                          <option key={st} value={st}>
                            {STATUS_LABELS[st]}
                          </option>
                        ))}
                      </select>
                      <button
                        type="button"
                        onClick={() => handleDelete(item.id)}
                        className="flex h-6 w-6 items-center justify-center rounded text-[#94A3B8] hover:text-[#F87171]"
                        title="Supprimer"
                      >
                        <Trash2 className="h-3 w-3" />
                      </button>
                    </div>
                  </div>
                  {item.description && (
                    <p className="text-[11px] leading-relaxed text-[#CBD5E1]">
                      {item.description}
                    </p>
                  )}
                  <div className="font-mono text-[10px] text-[#64748B]">
                    {new Date(item.createdAt).toLocaleString('fr-FR')} · v{item.appVersion}
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
