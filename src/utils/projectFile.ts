import {
  BibleVersionDefinition,
  loadCustomBibleVersions,
} from '../data/bibleVersions';
import { Hymn } from '../data/hymns';
import { LICENSE_VERSION } from '../data/licenseText';
import {
  AudioChannelState,
  FollowedChannel,
  Scene,
  StreamDestination,
  StudioSettings,
} from '../types/studio';

export const PROJECT_FILE_FORMAT = 'castflowjt-project';
export const PROJECT_FILE_VERSION = 1;
export const PROJECT_FILE_EXTENSION = '.cfjt';

export interface ReferencedLocalMedia {
  sceneName: string;
  sourceName: string;
  mediaName: string;
  kind: 'video' | 'audio';
}

export interface CastFlowProjectFile {
  format: typeof PROJECT_FILE_FORMAT;
  version: number;
  appVersion: string;
  projectName: string;
  savedAt: string;
  includesStreamKeys: boolean;
  scenes: Scene[];
  audioChannels: AudioChannelState[];
  destinations: StreamDestination[];
  settings: StudioSettings;
  hymns: Hymn[];
  customBibleVersions: BibleVersionDefinition[];
  followedChannels: FollowedChannel[];
  referencedLocalMedia: ReferencedLocalMedia[];
}

export interface BuildProjectParams {
  projectName: string;
  includeStreamKeys: boolean;
  scenes: Scene[];
  audioChannels: AudioChannelState[];
  destinations: StreamDestination[];
  settings: StudioSettings;
  hymns: Hymn[];
  followedChannels: FollowedChannel[];
}

export function collectReferencedLocalMedia(
  scenes: Scene[]
): ReferencedLocalMedia[] {
  const list: ReferencedLocalMedia[] = [];
  for (const sc of scenes) {
    for (const src of sc.sources) {
      if ((src.type === 'audio' || src.type === 'video') && src.mediaName) {
        list.push({
          sceneName: sc.name,
          sourceName: src.name,
          mediaName: src.mediaName,
          kind: src.type,
        });
      }
    }
  }
  return list;
}

export function buildProjectPayload(
  params: BuildProjectParams
): CastFlowProjectFile {
  const cleanName = params.projectName.trim() || 'Projet CastFlowJT';
  const sanitizedDestinations: StreamDestination[] = params.destinations.map(
    (d) => ({
      ...d,
      streamKey: params.includeStreamKeys ? d.streamKey : '',
      status: 'idle',
      startedAt: undefined,
      lastError: undefined,
    })
  );

  const sanitizedSettings: StudioSettings = {
    ...params.settings,
    relayWsUrl: params.includeStreamKeys ? params.settings.relayWsUrl : '',
  };

  return {
    format: PROJECT_FILE_FORMAT,
    version: PROJECT_FILE_VERSION,
    appVersion: LICENSE_VERSION,
    projectName: cleanName,
    savedAt: new Date().toISOString(),
    includesStreamKeys: params.includeStreamKeys,
    scenes: params.scenes,
    audioChannels: params.audioChannels,
    destinations: sanitizedDestinations,
    settings: sanitizedSettings,
    hymns: params.hymns,
    customBibleVersions: loadCustomBibleVersions(),
    followedChannels: params.followedChannels,
    referencedLocalMedia: collectReferencedLocalMedia(params.scenes),
  };
}

export function makeSafeProjectFilename(projectName: string): string {
  const slug = projectName
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 48);
  const datePart = new Date().toISOString().slice(0, 10);
  return `${slug || 'projet-castflowjt'}-${datePart}${PROJECT_FILE_EXTENSION}`;
}

export function downloadProjectFile(payload: CastFlowProjectFile): string {
  const filename = makeSafeProjectFilename(payload.projectName);
  const json = JSON.stringify(payload, null, 2);
  const blob = new Blob([json], { type: 'application/json;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  return filename;
}

export function parseProjectFileText(rawText: string): CastFlowProjectFile {
  const parsed = JSON.parse(rawText) as Partial<CastFlowProjectFile>;
  if (!parsed || typeof parsed !== 'object') {
    throw new Error('Fichier de projet invalide.');
  }
  if (!Array.isArray(parsed.scenes) || parsed.scenes.length === 0) {
    throw new Error(
      'Ce fichier ne contient aucune scène CastFlowJT valide.'
    );
  }
  const hasValidScene = parsed.scenes.every(
    (sc) =>
      sc &&
      typeof sc.id === 'string' &&
      typeof sc.name === 'string' &&
      Array.isArray(sc.sources)
  );
  if (!hasValidScene) {
    throw new Error('Structure des scènes invalide dans ce fichier projet.');
  }

  return {
    format: PROJECT_FILE_FORMAT,
    version: Number(parsed.version) || 1,
    appVersion: String(parsed.appVersion || '1.0.0'),
    projectName: String(parsed.projectName || 'Projet importé'),
    savedAt: String(parsed.savedAt || new Date().toISOString()),
    includesStreamKeys: !!parsed.includesStreamKeys,
    scenes: parsed.scenes,
    audioChannels: Array.isArray(parsed.audioChannels)
      ? parsed.audioChannels
      : [],
    destinations: Array.isArray(parsed.destinations)
      ? parsed.destinations.map((d) => ({
          ...d,
          status: 'idle' as const,
          startedAt: undefined,
          lastError: undefined,
        }))
      : [],
    settings: (parsed.settings || {}) as StudioSettings,
    hymns: Array.isArray(parsed.hymns) ? parsed.hymns : [],
    customBibleVersions: Array.isArray(parsed.customBibleVersions)
      ? parsed.customBibleVersions
      : [],
    followedChannels: Array.isArray(parsed.followedChannels)
      ? parsed.followedChannels
      : [],
    referencedLocalMedia: Array.isArray(parsed.referencedLocalMedia)
      ? parsed.referencedLocalMedia
      : collectReferencedLocalMedia(parsed.scenes),
  };
}
