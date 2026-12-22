export type FeedbackType = 'bug' | 'improvement' | 'feature';
export type FeedbackPriority = 'low' | 'normal' | 'high';
export type FeedbackStatus = 'open' | 'in_progress' | 'done';

export interface FeedbackItem {
  id: string;
  type: FeedbackType;
  priority: FeedbackPriority;
  status: FeedbackStatus;
  title: string;
  description: string;
  createdAt: string;
  appVersion: string;
}

export const FEEDBACK_STORAGE_KEY = 'castflow-feedback-v1';

export function loadFeedbackItems(): FeedbackItem[] {
  try {
    const raw = localStorage.getItem(FEEDBACK_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveFeedbackItems(items: FeedbackItem[]): void {
  try {
    localStorage.setItem(FEEDBACK_STORAGE_KEY, JSON.stringify(items));
  } catch {
    // ignore storage errors
  }
}

export function formatFeedbackReport(items: FeedbackItem[]): string {
  const typeLabel: Record<FeedbackType, string> = {
    bug: 'ANOMALIE',
    improvement: 'AMÉLIORATION',
    feature: 'FONCTIONNALITÉ',
  };
  const statusLabel: Record<FeedbackStatus, string> = {
    open: 'À traiter',
    in_progress: 'En cours',
    done: 'Corrigé',
  };
  return [
    'CASTFLOWJT — SUIVI DES ANOMALIES & AMÉLIORATIONS',
    `Exporté le : ${new Date().toLocaleString('fr-FR')}`,
    `Total : ${items.length} entrée(s)`,
    '',
    ...items.flatMap((item, i) => [
      `${i + 1}. [${typeLabel[item.type]}] ${item.title} (${statusLabel[item.status]})`,
      `   Priorité : ${item.priority} | Date : ${new Date(item.createdAt).toLocaleDateString('fr-FR')}`,
      item.description ? `   Détails : ${item.description}` : '   Détails : —',
      '',
    ]),
  ].join('\n');
}
