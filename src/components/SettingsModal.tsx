import React from 'react';
import {
  Activity,
  FileText,
  FolderOpen,
  History,
  LayoutGrid,
  Mail,
  Maximize2,
  MessageSquarePlus,
  RotateCcw,
  Settings,
  Smartphone,
  X,
} from 'lucide-react';
import { CONTACT_EMAIL } from '../data/licenseText';
import {
  ASPECT_RATIO_OPTIONS,
  OUTPUT_FORMAT_OPTIONS,
  RESOLUTION_OPTIONS,
  getCanvasDimensions,
} from '../data/presets';
import { TRANSITION_OPTIONS } from '../data/textTemplates';
import { detectCapabilities } from '../engine/mediaManager';
import { StudioSettings, TransitionType } from '../types/studio';

interface SettingsModalProps {
  settings: StudioSettings;
  onUpdate: (patch: Partial<StudioSettings>) => void;
  onFitSceneToFormat?: () => void;
  onOpenLicense?: () => void;
  onOpenFeedback?: () => void;
  onOpenProject?: () => void;
  onOpenLayout?: () => void;
  onOpenPerformance?: () => void;
  onOpenHistory?: () => void;
  onResetStudio: () => void;
  onClose: () => void;
}

export const SettingsModal: React.FC<SettingsModalProps> = ({
  settings,
  onUpdate,
  onFitSceneToFormat,
  onOpenLicense,
  onOpenFeedback,
  onOpenProject,
  onOpenLayout,
  onOpenPerformance,
  onOpenHistory,
  onResetStudio,
  onClose,
}) => {
  const caps = detectCapabilities();
  const dims = getCanvasDimensions(settings.aspectRatio, settings.resolution);

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/75 backdrop-blur-sm sm:items-center sm:p-4">
      <div className="flex max-h-[92vh] w-full max-w-xl flex-col overflow-hidden rounded-t-2xl border border-[#262B34] bg-[#13161B] text-[#F1F5F9] sm:rounded-xl">
        <div className="flex items-center justify-between gap-4 border-b border-[#232830] px-5 py-4">
          <div className="flex items-center gap-2">
            <Settings className="h-4 w-4 text-[#60A5FA]" />
            <div>
              <h2 className="font-[Manrope] text-base font-semibold text-white">
                Format de sortie & flux
              </h2>
              <p className="font-mono text-[11px] text-[#94A3B8]">
                {dims.width}×{dims.height} · {settings.fps} IPS · {settings.videoBitrateKbps} kbps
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
          {/* Format & Orientation */}
          <div>
            <div className="mb-2 flex items-center justify-between gap-2">
              <label className="text-xs font-medium text-[#CBD5E1]">
                Format d’écran de sortie
              </label>
              {onFitSceneToFormat && (
                <button
                  type="button"
                  onClick={onFitSceneToFormat}
                  className="flex items-center gap-1 rounded border border-[#3B82F6]/40 bg-[#3B82F6]/10 px-2 py-1 text-[11px] font-medium text-[#93C5FD] hover:bg-[#3B82F6]/20"
                >
                  <Maximize2 className="h-3 w-3" />
                  <span>Adapter la scène</span>
                </button>
              )}
            </div>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
              {ASPECT_RATIO_OPTIONS.map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => onUpdate({ aspectRatio: opt.id })}
                  className={`min-h-[48px] rounded-lg border px-2.5 py-2 text-left transition-colors ${
                    settings.aspectRatio === opt.id
                      ? 'border-[#3B82F6] bg-[#3B82F6]/20 text-white'
                      : 'border-[#262B34] bg-[#181C22] text-[#94A3B8] hover:text-white'
                  }`}
                >
                  <div className="font-mono text-xs font-semibold">
                    {opt.label}
                  </div>
                  <div className="text-[10px] opacity-80">{opt.desc}</div>
                </button>
              ))}
            </div>
          </div>

          {/* Resolution & FPS */}
          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="mb-1.5 block text-xs font-medium text-[#CBD5E1]">
                Résolution de sortie
              </label>
              <select
                value={settings.resolution}
                onChange={(e) =>
                  onUpdate({
                    resolution: e.target.value as StudioSettings['resolution'],
                  })
                }
                className="w-full min-h-[40px] rounded-lg border border-[#2C333F] bg-[#0D0F12] px-3 text-xs text-white outline-none focus:border-[#3B82F6]"
              >
                {RESOLUTION_OPTIONS.map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.label}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="mb-1.5 block text-xs font-medium text-[#CBD5E1]">
                Images par seconde (IPS)
              </label>
              <select
                value={settings.fps}
                onChange={(e) =>
                  onUpdate({
                    fps: Number(e.target.value) as StudioSettings['fps'],
                  })
                }
                className="w-full min-h-[40px] rounded-lg border border-[#2C333F] bg-[#0D0F12] px-3 text-xs text-white outline-none focus:border-[#3B82F6]"
              >
                <option value={60}>60 IPS (Ultra-fluide / Sport)</option>
                <option value={30}>30 IPS (Standard Broadcast)</option>
                <option value={24}>24 IPS (Cinéma)</option>
              </select>
            </div>
          </div>

          {/* Stream Output Codec & Audio Bitrate */}
          <div className="grid grid-cols-1 gap-4 border-t border-[#232830] pt-4 sm:grid-cols-2">
            <div>
              <label className="mb-1.5 block text-xs font-medium text-[#CBD5E1]">
                Format / Codec du flux
              </label>
              <select
                value={settings.outputFormat}
                onChange={(e) =>
                  onUpdate({
                    outputFormat: e.target.value as StudioSettings['outputFormat'],
                  })
                }
                className="w-full min-h-[40px] rounded-lg border border-[#2C333F] bg-[#0D0F12] px-3 text-xs text-white outline-none focus:border-[#3B82F6]"
              >
                {OUTPUT_FORMAT_OPTIONS.map((f) => (
                  <option key={f.id} value={f.id}>
                    {f.label}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="mb-1.5 block text-xs font-medium text-[#CBD5E1]">
                Débit audio du flux
              </label>
              <select
                value={settings.audioBitrateKbps}
                onChange={(e) =>
                  onUpdate({
                    audioBitrateKbps: Number(
                      e.target.value
                    ) as StudioSettings['audioBitrateKbps'],
                  })
                }
                className="w-full min-h-[40px] rounded-lg border border-[#2C333F] bg-[#0D0F12] px-3 text-xs text-white outline-none focus:border-[#3B82F6]"
              >
                <option value={128}>128 kbps (Standard)</option>
                <option value={192}>192 kbps (Studio · Recommandé)</option>
                <option value={256}>256 kbps (Haute fidélité)</option>
                <option value={320}>320 kbps (Musique / Culte Pro)</option>
              </select>
            </div>
          </div>

          {/* Video Bitrate */}
          <div>
            <div className="mb-1.5 flex items-center justify-between text-xs">
              <span className="font-medium text-[#CBD5E1]">
                Débit vidéo du flux
              </span>
              <span className="font-mono tabular-nums text-[#E2E8F0]">
                {settings.videoBitrateKbps} kbps ({(settings.videoBitrateKbps / 1000).toFixed(1)} Mb/s)
              </span>
            </div>
            <input
              type="range"
              min={1500}
              max={16000}
              step={250}
              value={settings.videoBitrateKbps}
              onChange={(e) =>
                onUpdate({ videoBitrateKbps: Number(e.target.value) })
              }
              className="studio-slider studio-slider-accent w-full"
            />
            <div className="mt-1 flex justify-between font-mono text-[10px] text-[#64748B]">
              <span>1.5 Mb/s</span>
              <span>6 Mb/s (FHD)</span>
              <span>16 Mb/s (4K)</span>
            </div>
          </div>

          {/* Relay Server URL shortcut */}
          <div>
            <label className="mb-1.5 block text-xs font-medium text-[#CBD5E1]">
              URL du flux relais RTMP / WebSocket (optionnel)
            </label>
            <input
              type="url"
              value={settings.relayWsUrl}
              onChange={(e) => onUpdate({ relayWsUrl: e.target.value })}
              placeholder="wss://votre-relais-rtmp.exemple.com/live"
              className="min-h-[40px] w-full rounded-lg border border-[#2C333F] bg-[#0D0F12] px-3 font-mono text-xs text-white placeholder:text-[#64748B] outline-none focus:border-[#3B82F6]"
            />
          </div>

          {/* Transitions */}
          <div className="grid grid-cols-2 gap-4 border-t border-[#232830] pt-4">
            <div>
              <label className="mb-1.5 block text-xs font-medium text-[#CBD5E1]">
                Transition par défaut
              </label>
              <select
                value={settings.transitionType}
                onChange={(e) =>
                  onUpdate({
                    transitionType: e.target.value as TransitionType,
                  })
                }
                className="w-full min-h-[40px] rounded-lg border border-[#2C333F] bg-[#0D0F12] px-3 text-xs text-white outline-none focus:border-[#3B82F6]"
              >
                {TRANSITION_OPTIONS.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.label}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="mb-1.5 block text-xs font-medium text-[#CBD5E1]">
                Durée ({settings.transitionDurationMs} ms)
              </label>
              <input
                type="range"
                min={100}
                max={1200}
                step={50}
                value={settings.transitionDurationMs}
                onChange={(e) =>
                  onUpdate({ transitionDurationMs: Number(e.target.value) })
                }
                className="studio-slider mt-3 w-full"
              />
            </div>
          </div>

          {/* Toggles */}
          <div className="space-y-2.5 border-t border-[#232830] pt-4 text-xs text-[#E2E8F0]">
            <label className="flex items-center justify-between gap-3 cursor-pointer">
              <span>Mode Studio (Aperçu / Programme)</span>
              <input
                type="checkbox"
                checked={settings.studioMode}
                onChange={(e) => onUpdate({ studioMode: e.target.checked })}
                className="h-4 w-4 accent-[#3B82F6]"
              />
            </label>
            <label className="flex items-center justify-between gap-3 cursor-pointer">
              <span>Afficher les guides de cadrage (Safe Area)</span>
              <input
                type="checkbox"
                checked={settings.showGuides}
                onChange={(e) => onUpdate({ showGuides: e.target.checked })}
                className="h-4 w-4 accent-[#3B82F6]"
              />
            </label>
            <label className="flex items-center justify-between gap-3 cursor-pointer">
              <span>Exiger ma confirmation pour quitter une scène active</span>
              <input
                type="checkbox"
                checked={settings.lockSceneSwitch ?? true}
                onChange={(e) =>
                  onUpdate({ lockSceneSwitch: e.target.checked })
                }
                className="h-4 w-4 accent-[#3B82F6]"
              />
            </label>
          </div>

          {/* Device capabilities summary */}
          <div className="rounded-lg border border-[#262B34] bg-[#181C22] p-3.5 text-xs">
            <div className="mb-2 flex items-center gap-2 font-semibold text-white">
              <Smartphone className="h-3.5 w-3.5 text-[#60A5FA]" />
              Capacités détectées sur cet appareil
            </div>
            <div className="grid grid-cols-2 gap-y-1.5 text-[#94A3B8]">
              <span>Caméra :</span>
              <span className={caps.hasCamera ? 'text-[#4ADE80]' : 'text-[#F87171]'}>
                {caps.hasCamera ? 'Prise en charge' : 'Non détectée'}
              </span>
              <span>Microphone :</span>
              <span className={caps.hasMicrophone ? 'text-[#4ADE80]' : 'text-[#F87171]'}>
                {caps.hasMicrophone ? 'Pris en charge' : 'Non détecté'}
              </span>
              <span>Capture d’écran :</span>
              <span className={caps.hasScreenShare ? 'text-[#4ADE80]' : 'text-amber-400'}>
                {caps.hasScreenShare
                  ? 'Disponible'
                  : caps.isIOS
                    ? 'Limité sur iOS Safari'
                    : 'Non disponible'}
              </span>
            </div>
          </div>

          <div className="space-y-2 border-t border-[#232830] pt-4">
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[#262B34] bg-[#181C22] px-3.5 py-2.5 text-xs">
              <span className="text-[#94A3B8]">Contact & support :</span>
              <a
                href={`mailto:${CONTACT_EMAIL}?subject=Support%20CastFlowJT`}
                className="flex items-center gap-1.5 font-mono font-medium text-[#60A5FA] hover:underline"
              >
                <Mail className="h-3.5 w-3.5" />
                <span>{CONTACT_EMAIL}</span>
              </a>
            </div>

            {onOpenLayout && (
              <button
                type="button"
                onClick={onOpenLayout}
                className="flex min-h-[40px] w-full items-center justify-center gap-2 rounded-lg border border-[#3B82F6]/40 bg-[#131C2B] py-2 text-xs font-medium text-[#93C5FD] hover:border-[#3B82F6] hover:text-white"
              >
                <LayoutGrid className="h-3.5 w-3.5 text-[#60A5FA]" />
                Personnaliser la disposition &amp; adapter à l’écran
              </button>
            )}

            {onOpenPerformance && (
              <button
                type="button"
                onClick={onOpenPerformance}
                className="flex min-h-[40px] w-full items-center justify-center gap-2 rounded-lg border border-[#2C333F] bg-[#181C22] py-2 text-xs font-medium text-[#CBD5E1] hover:border-[#3B82F6]/60 hover:text-white"
              >
                <Activity className="h-3.5 w-3.5 text-[#4ADE80]" />
                Performances CPU/GPU &amp; limites de ressources
              </button>
            )}

            {onOpenHistory && (
              <button
                type="button"
                onClick={onOpenHistory}
                className="flex min-h-[40px] w-full items-center justify-center gap-2 rounded-lg border border-[#2C333F] bg-[#181C22] py-2 text-xs font-medium text-[#CBD5E1] hover:border-[#3B82F6]/60 hover:text-white"
              >
                <History className="h-3.5 w-3.5 text-[#60A5FA]" />
                Sauvegarde automatique &amp; historique (Retour)
              </button>
            )}

            {onOpenProject && (
              <button
                type="button"
                onClick={onOpenProject}
                className="flex min-h-[40px] w-full items-center justify-center gap-2 rounded-lg border border-[#3B82F6]/40 bg-[#131C2B] py-2 text-xs font-medium text-[#93C5FD] hover:border-[#3B82F6] hover:text-white"
              >
                <FolderOpen className="h-3.5 w-3.5 text-[#60A5FA]" />
                Enregistrer / Ouvrir un projet (.cfjt)
              </button>
            )}

            {onOpenFeedback && (
              <button
                type="button"
                onClick={onOpenFeedback}
                className="flex min-h-[40px] w-full items-center justify-center gap-2 rounded-lg border border-[#2C333F] bg-[#181C22] py-2 text-xs font-medium text-[#CBD5E1] hover:border-amber-500/60 hover:text-white"
              >
                <MessageSquarePlus className="h-3.5 w-3.5 text-amber-400" />
                Signaler une anomalie / Proposer une amélioration
              </button>
            )}

            {onOpenLicense && (
              <button
                type="button"
                onClick={onOpenLicense}
                className="flex min-h-[40px] w-full items-center justify-center gap-2 rounded-lg border border-[#2C333F] bg-[#181C22] py-2 text-xs font-medium text-[#CBD5E1] hover:border-[#3B82F6]/60 hover:text-white"
              >
                <FileText className="h-3.5 w-3.5 text-[#60A5FA]" />
                Licence d’utilisation (CLUF v1.0)
              </button>
            )}
          </div>

          {/* Reset */}
          <button
            type="button"
            onClick={onResetStudio}
            className="flex min-h-[40px] w-full items-center justify-center gap-2 rounded-lg border border-[#2C333F] py-2 text-xs font-medium text-[#94A3B8] hover:border-[#E53935]/50 hover:text-[#F87171]"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            Réinitialiser les scènes et préréglages par défaut
          </button>
        </div>

        <div className="flex items-center justify-end border-t border-[#232830] px-5 py-3">
          <button
            type="button"
            onClick={onClose}
            className="min-h-[40px] rounded-lg bg-[#3B82F6] px-5 py-2 text-xs font-medium text-white hover:bg-[#2563EB]"
          >
            Fermer
          </button>
        </div>
      </div>
    </div>
  );
};
