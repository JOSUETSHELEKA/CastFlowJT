import {
  AudioChannelState,
  Scene,
  StreamDestination,
  StudioSettings,
} from '../types/studio';

export const HISTORY_STORAGE_KEY = 'castflow-history-v1';
export const MAX_HISTORY_SNAPSHOTS = 25;

export interface StudioSnapshotData {
  scenes: Scene[];
  audioChannels: AudioChannelState[];
  destinations: StreamDestination[];
  settings: StudioSettings;
  previewSceneId: string;
}

export interface StudioHistoryEntry {
  id: string;
  label: string;
  savedAt: number;
  sceneCount: number;
  sourceCount: number;
  fingerprint: string;
  data: StudioSnapshotData;
}

export function buildSnapshotFingerprint(data: StudioSnapshotData): string {
  try {
    return JSON.stringify({
      scenes: data.scenes,
      audioChannels: data.audioChannels,
      destinations: data.destinations.map((d) => ({
        id: d.id,
        enabled: d.enabled,
        name: d.name,
        serverUrl: d.serverUrl,
        bitrateKbps: d.bitrateKbps,
        orientation: d.orientation,
      })),
      settings: data.settings,
      previewSceneId: data.previewSceneId,
    });
  } catch {
    return String(Date.now());
  }
}

export function createHistoryEntry(
  label: string,
  data: StudioSnapshotData
): StudioHistoryEntry {
  const safeData: StudioSnapshotData = JSON.parse(
    JSON.stringify({
      ...data,
      destinations: data.destinations.map((d) => ({
        ...d,
        status: 'idle',
        startedAt: undefined,
        lastError: undefined,
      })),
    })
  );
  const sourceCount = safeData.scenes.reduce(
    (sum, sc) => sum + sc.sources.length,
    0
  );
  return {
    id: `hist-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    label,
    savedAt: Date.now(),
    sceneCount: safeData.scenes.length,
    sourceCount,
    fingerprint: buildSnapshotFingerprint(safeData),
    data: safeData,
  };
}

export function loadHistoryEntries(): StudioHistoryEntry[] {
  try {
    const raw = localStorage.getItem(HISTORY_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.slice(0, MAX_HISTORY_SNAPSHOTS) : [];
  } catch {
    return [];
  }
}

export function saveHistoryEntries(entries: StudioHistoryEntry[]): void {
  try {
    localStorage.setItem(
      HISTORY_STORAGE_KEY,
      JSON.stringify(entries.slice(0, MAX_HISTORY_SNAPSHOTS))
    );
  } catch {
    // If localStorage is tight (e.g., large embedded data URLs), keep fewer snapshots
    try {
      localStorage.setItem(
        HISTORY_STORAGE_KEY,
        JSON.stringify(entries.slice(0, 6))
      );
    } catch {
      // ignore
    }
  }
}

export function formatSavedTime(timestamp: number): string {
  try {
    return new Date(timestamp).toLocaleTimeString('fr-FR', {
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
    });
  } catch {
    return '--:--:--';
  }
}

export function formatRelativeTime(timestamp: number): string {
  const diffSec = Math.max(0, Math.floor((Date.now() - timestamp) / 1000));
  if (diffSec < 10) return 'à l’instant';
  if (diffSec < 60) return `il y a ${diffSec} s`;
  const min = Math.floor(diffSec / 60);
  if (min < 60) return `il y a ${min} min`;
  const h = Math.floor(min / 60);
  if (h < 24) return `il y a ${h} h`;
  return new Date(timestamp).toLocaleDateString('fr-FR', {
    day: '2-digit',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
  });
}
