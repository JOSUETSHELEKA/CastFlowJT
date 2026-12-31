import React, { useRef, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  FolderOpen,
  HardDriveDownload,
  Save,
  Shield,
  X,
} from 'lucide-react';
import {
  CastFlowProjectFile,
  PROJECT_FILE_EXTENSION,
  buildProjectPayload,
  collectReferencedLocalMedia,
  downloadProjectFile,
  parseProjectFileText,
} from '../utils/projectFile';
import {
  AudioChannelState,
  FollowedChannel,
  Scene,
  StreamDestination,
  StudioSettings,
} from '../types/studio';
import { Hymn } from '../data/hymns';

interface ProjectModalProps {
  currentProjectName: string;
  onChangeProjectName: (name: string) => void;
  scenes: Scene[];
  audioChannels: AudioChannelState[];
  destinations: StreamDestination[];
  settings: StudioSettings;
  hymns: Hymn[];
  followedChannels: FollowedChannel[];
  onLoadProject: (project: CastFlowProjectFile) => void;
  onClose: () => void;
}

export const ProjectModal: React.FC<ProjectModalProps> = ({
  currentProjectName,
  onChangeProjectName,
  scenes,
  audioChannels,
  destinations,
  settings,
  hymns,
  followedChannels,
  onLoadProject,
  onClose,
}) => {
  const [nameDraft, setNameDraft] = useState(
    currentProjectName || 'Mon projet JT STUDIO 2026'
  );
  const [includeKeys, setIncludeKeys] = useState(false);
  const [savedFilename, setSavedFilename] = useState<string | null>(null);
  const [pendingProject, setPendingProject] =
    useState<CastFlowProjectFile | null>(null);
  const [importError, setImportError] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const localMediaRefs = collectReferencedLocalMedia(scenes);
  const totalSources = scenes.reduce((acc, s) => acc + s.sources.length, 0);

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    const clean = nameDraft.trim() || 'Mon projet JT STUDIO 2026';
    onChangeProjectName(clean);
    const payload = buildProjectPayload({
      projectName: clean,
      includeStreamKeys: includeKeys,
      scenes,
      audioChannels,
      destinations,
      settings,
      hymns,
      followedChannels,
    });
    const filename = downloadProjectFile(payload);
    setSavedFilename(filename);
    setImportError(null);
  };

  const handleSelectFile = async (
    e: React.ChangeEvent<HTMLInputElement>
  ) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setImportError(null);
    setSavedFilename(null);
    try {
      const raw = await file.text();
      const parsed = parseProjectFileText(raw);
      setPendingProject(parsed);
    } catch (err) {
      setPendingProject(null);
      setImportError(
        err instanceof Error
          ? err.message
          : 'Impossible de lire ce fichier projet.'
      );
    }
  };

  const handleConfirmOpen = () => {
    if (!pendingProject) return;
    onLoadProject(pendingProject);
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/75 backdrop-blur-sm sm:items-center sm:p-4">
      <div className="flex max-h-[92vh] w-full max-w-2xl flex-col overflow-hidden rounded-t-2xl border border-[#262B34] bg-[#13161B] text-[#F1F5F9] sm:rounded-xl">
        {/* Header */}
        <div className="flex items-center justify-between gap-3 border-b border-[#232830] px-5 py-4">
          <div className="flex items-center gap-2.5 min-w-0">
            <HardDriveDownload className="h-4 w-4 text-[#60A5FA] shrink-0" />
            <div className="min-w-0">
              <h2 className="font-[Manrope] text-base font-semibold text-white truncate">
                Enregistrer & ouvrir un projet ({PROJECT_FILE_EXTENSION})
              </h2>
              <p className="text-[11px] text-[#94A3B8]">
                Emportez toutes vos scènes, réglages, cantiques et versions de Bible sur une autre machine.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-md text-[#94A3B8] hover:bg-[#232830] hover:text-white"
            aria-label="Fermer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-5 space-y-5">
          {/* Save section */}
          <form
            onSubmit={handleSave}
            className="rounded-lg border border-[#2C333F] bg-[#161A20] p-4 space-y-3"
          >
            <div className="flex items-center gap-2 text-xs font-semibold text-white">
              <Save className="h-3.5 w-3.5 text-[#4ADE80]" />
              <span>Enregistrer le projet actuel</span>
            </div>

            <div className="grid grid-cols-2 gap-2 rounded-md border border-[#232830] bg-[#0F1216] p-2.5 text-[11px] text-[#CBD5E1] sm:grid-cols-4">
              <div>
                <div className="font-mono text-sm font-bold text-white">
                  {scenes.length}
                </div>
                <div className="text-[#94A3B8]">Scènes</div>
              </div>
              <div>
                <div className="font-mono text-sm font-bold text-white">
                  {totalSources}
                </div>
                <div className="text-[#94A3B8]">Sources</div>
              </div>
              <div>
                <div className="font-mono text-sm font-bold text-white">
                  {hymns.length}
                </div>
                <div className="text-[#94A3B8]">Cantiques</div>
              </div>
              <div>
                <div className="font-mono text-sm font-bold text-white">
                  {destinations.length}
                </div>
                <div className="text-[#94A3B8]">Plateformes</div>
              </div>
            </div>

            <div>
              <label className="mb-1 block text-[11px] text-[#94A3B8]">
                Nom du projet
              </label>
              <input
                type="text"
                value={nameDraft}
                onChange={(e) => setNameDraft(e.target.value)}
                placeholder="ex. Culte du dimanche matin"
                className="min-h-[38px] w-full rounded-md border border-[#2C333F] bg-[#0D0F12] px-3 text-xs text-white outline-none focus:border-[#3B82F6]"
              />
            </div>

            <label className="flex items-start gap-2.5 rounded-md border border-[#232830] bg-[#101318] p-2.5 text-[11px] text-[#CBD5E1] cursor-pointer">
              <input
                type="checkbox"
                checked={includeKeys}
                onChange={(e) => setIncludeKeys(e.target.checked)}
                className="mt-0.5 h-4 w-4 accent-[#3B82F6]"
              />
              <span className="leading-relaxed">
                <strong className="flex items-center gap-1 text-white">
                  <Shield className="h-3 w-3 text-amber-400" />
                  Inclure mes clés de stream RTMP et l’URL du relais
                </strong>
                Désactivé par défaut pour partager votre projet sans exposer vos clés privées.
              </span>
            </label>

            {localMediaRefs.length > 0 && (
              <div className="flex items-start gap-2 rounded-md border border-amber-500/30 bg-amber-500/10 p-2.5 text-[11px] text-amber-100">
                <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-400" />
                <span>
                  {localMediaRefs.length} fichier(s) MP3/vidéo locaux sont
                  référencés ({localMediaRefs.map((m) => m.mediaName).slice(0, 3).join(', ')}
                  {localMediaRefs.length > 3 ? '…' : ''}). Sur une autre
                  machine, pensez à copier ces fichiers et à les relier dans
                  Sources.
                </span>
              </div>
            )}

            <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
              {savedFilename ? (
                <span className="flex items-center gap-1.5 text-[11px] font-medium text-[#4ADE80]">
                  <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
                  <span className="truncate">Enregistré : {savedFilename}</span>
                </span>
              ) : (
                <span className="text-[11px] text-[#64748B]">
                  Format portable {PROJECT_FILE_EXTENSION} (JSON)
                </span>
              )}
              <button
                type="submit"
                className="flex min-h-[38px] items-center gap-1.5 rounded-md bg-[#16A34A] px-4 text-xs font-semibold text-white hover:bg-[#15803D] whitespace-nowrap"
              >
                <Save className="h-3.5 w-3.5" />
                <span>Enregistrer (.cfjt)</span>
              </button>
            </div>
          </form>

          {/* Open / Import section */}
          <div className="rounded-lg border border-[#2C333F] bg-[#161A20] p-4 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-xs font-semibold text-white">
                <FolderOpen className="h-3.5 w-3.5 text-[#60A5FA]" />
                <span>Ouvrir un projet enregistré</span>
              </div>
              <input
                ref={fileInputRef}
                type="file"
                accept=".cfjt,.json,application/json"
                onChange={(e) => void handleSelectFile(e)}
                className="hidden"
              />
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="flex min-h-[36px] items-center gap-1.5 rounded-md border border-[#3B82F6]/60 bg-[#3B82F6]/15 px-3 text-xs font-semibold text-[#93C5FD] hover:bg-[#3B82F6]/25 hover:text-white whitespace-nowrap"
              >
                <FolderOpen className="h-3.5 w-3.5" />
                <span>Choisir un fichier .cfjt</span>
              </button>
            </div>

            {importError && (
              <div className="rounded-md border border-[#E53935]/50 bg-[#1F1214] p-3 text-xs text-[#FCA5A5]">
                {importError}
              </div>
            )}

            {pendingProject ? (
              <div className="space-y-3 rounded-lg border border-[#3B82F6]/50 bg-[#111927] p-3.5 text-xs">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <div className="text-sm font-semibold text-white">
                      {pendingProject.projectName}
                    </div>
                    <div className="font-mono text-[10px] text-[#94A3B8]">
                      Enregistré le{' '}
                      {new Date(pendingProject.savedAt).toLocaleString('fr-FR')}{' '}
                      · v{pendingProject.appVersion}
                    </div>
                  </div>
                  <span
                    className={`rounded px-2 py-0.5 text-[10px] font-semibold ${
                      pendingProject.includesStreamKeys
                        ? 'bg-amber-500/20 text-amber-300'
                        : 'bg-[#16A34A]/20 text-[#4ADE80]'
                    }`}
                  >
                    {pendingProject.includesStreamKeys
                      ? 'Clés RTMP incluses'
                      : 'Sans clés privées'}
                  </span>
                </div>

                <div className="grid grid-cols-2 gap-2 text-[11px] text-[#CBD5E1] sm:grid-cols-4">
                  <span>{pendingProject.scenes.length} scène(s)</span>
                  <span>{pendingProject.hymns.length} cantique(s)</span>
                  <span>
                    {pendingProject.customBibleVersions.length} Bible(s) perso.
                  </span>
                  <span>
                    {pendingProject.followedChannels.length} chaîne(s) suivie(s)
                  </span>
                </div>

                {pendingProject.referencedLocalMedia.length > 0 && (
                  <div className="rounded border border-amber-500/30 bg-amber-500/10 p-2 text-[11px] text-amber-100">
                    Médias locaux à relier sur cette machine :{' '}
                    {pendingProject.referencedLocalMedia
                      .map((m) => m.mediaName)
                      .join(', ')}
                  </div>
                )}

                <div className="flex items-center justify-end gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => setPendingProject(null)}
                    className="min-h-[34px] rounded-md border border-[#2C333F] px-3 text-xs text-[#CBD5E1] hover:text-white"
                  >
                    Annuler
                  </button>
                  <button
                    type="button"
                    onClick={handleConfirmOpen}
                    className="flex min-h-[34px] items-center gap-1.5 rounded-md bg-[#3B82F6] px-4 text-xs font-semibold text-white hover:bg-[#2563EB]"
                  >
                    <FolderOpen className="h-3.5 w-3.5" />
                    <span>Ouvrir ce projet</span>
                  </button>
                </div>
              </div>
            ) : (
              <p className="text-[11px] text-[#94A3B8]">
                Sélectionnez un fichier <code className="text-[#E2E8F0]">.cfjt</code> (ou <code className="text-[#E2E8F0]">.json</code>) enregistré depuis n’importe quel ordinateur ou téléphone où JT STUDIO 2026 est installé.
              </p>
            )}
          </div>
        </div>

        <div className="flex items-center justify-end border-t border-[#232830] px-5 py-3">
          <button
            type="button"
            onClick={onClose}
            className="min-h-[38px] rounded-lg bg-[#232830] px-5 py-2 text-xs font-medium text-white hover:bg-[#2C333F]"
          >
            Fermer
          </button>
        </div>
      </div>
    </div>
  );
};
