import React, { useEffect, useState } from 'react';
import {
  Eye,
  EyeOff,
  Play,
  Plus,
  Radio,
  Square,
  Trash2,
  X,
} from 'lucide-react';
import { ASPECT_RATIO_OPTIONS } from '../data/presets';
import { AspectRatioMode, StreamDestination } from '../types/studio';

interface DestinationsModalProps {
  destinations: StreamDestination[];
  relayWsUrl: string;
  onChangeRelayUrl: (url: string) => void;
  onUpdateDestination: (
    id: string,
    patch: Partial<StreamDestination>
  ) => void;
  onStartDestination: (id: string) => void;
  onStopDestination: (id: string) => void;
  onStartAll: () => void;
  onStopAll: () => void;
  onAddCustom: () => void;
  onDeleteDestination: (id: string) => void;
  externalStreamTitle?: string | null;
  tabCaptureActive?: boolean;
  onToggleTabCapture?: () => void;
  onClose: () => void;
}

const PLATFORM_LABELS: Record<StreamDestination['platform'], string> = {
  youtube: 'YT',
  twitch: 'TW',
  kick: 'KK',
  facebook: 'FB',
  tiktok: 'TT',
  x: 'X',
  custom: 'RTMP',
};

const PLATFORM_COLORS: Record<StreamDestination['platform'], string> = {
  youtube: '#DC2626',
  twitch: '#7C3AED',
  kick: '#16A34A',
  facebook: '#2563EB',
  tiktok: '#E11D48',
  x: '#475569',
  custom: '#3B82F6',
};

function formatElapsed(startedAt?: number, nowMs = Date.now()): string {
  if (!startedAt) return '';
  const total = Math.max(0, Math.floor((nowMs - startedAt) / 1000));
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  const pad = (n: number) => String(n).padStart(2, '0');
  return h > 0 ? `${h}:${pad(m)}:${pad(s)}` : `${pad(m)}:${pad(s)}`;
}

export const DestinationsModal: React.FC<DestinationsModalProps> = ({
  destinations,
  relayWsUrl,
  onChangeRelayUrl,
  onUpdateDestination,
  onStartDestination,
  onStopDestination,
  onStartAll,
  onStopAll,
  onAddCustom,
  onDeleteDestination,
  externalStreamTitle = null,
  tabCaptureActive = false,
  onToggleTabCapture,
  onClose,
}) => {
  const [revealed, setRevealed] = useState<Record<string, boolean>>({});
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [relayCap, setRelayCap] = useState<{
    checked: boolean;
    builtInRelay: boolean;
    reason: string | null;
  }>({ checked: false, builtInRelay: true, reason: null });
  const enabledCount = destinations.filter((d) => d.enabled).length;
  const liveCount = destinations.filter((d) => d.status === 'live').length;
  const connectingCount = destinations.filter((d) => d.status === 'connecting').length;
  const activeCount = liveCount + connectingCount;

  useEffect(() => {
    let active = true;
    fetch('/api/rtmp/capabilities')
      .then((r) => (r.ok ? r.json() : null))
      .then(
        (
          data: { builtInRelay?: boolean; reason?: string | null } | null
        ) => {
          if (!active || !data) return;
          setRelayCap({
            checked: true,
            builtInRelay: Boolean(data.builtInRelay),
            reason: data.reason || null,
          });
        }
      )
      .catch(() => {
        if (active) {
          setRelayCap({
            checked: true,
            builtInRelay: false,
            reason: 'Impossible de vérifier le relais FFmpeg sur ce serveur.',
          });
        }
      });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (liveCount === 0) return;
    const t = window.setInterval(() => setNowMs(Date.now()), 1000);
    return () => window.clearInterval(t);
  }, [liveCount]);

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/75 backdrop-blur-sm sm:items-center sm:p-4">
      <div className="flex max-h-[92vh] w-full max-w-3xl flex-col overflow-hidden rounded-t-2xl border border-[#262B34] bg-[#13161B] text-[#F1F5F9] sm:rounded-xl">
        <div className="flex items-center justify-between gap-4 border-b border-[#232830] px-5 py-4">
          <div className="flex items-center gap-2.5 min-w-0">
            <Radio
              className={`h-4 w-4 shrink-0 ${
                activeCount > 0 ? 'text-[#22C55E] animate-pulse' : 'text-[#E53935]'
              }`}
            />
            <div className="min-w-0">
              <h2 className="font-[Manrope] text-base font-semibold text-white truncate">
                Diffusion multiplateforme ({enabledCount} activée
                {enabledCount > 1 ? 's' : ''}
                {activeCount > 0 ? ` · ${activeCount} en cours` : ''})
              </h2>
              <p className="text-xs text-[#94A3B8]">
                Lancez toutes les plateformes d’un coup ou chacune séparément.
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

        {/* Global launch / stop controls */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#232830] bg-[#101318] px-5 py-3">
          <div className="text-xs text-[#CBD5E1]">
            {liveCount > 0 ? (
              <span className="flex items-center gap-1.5 text-[#4ADE80] font-semibold">
                <span className="h-2 w-2 rounded-full bg-[#22C55E] animate-pulse" />
                En direct confirmé sur {liveCount} plateforme{liveCount > 1 ? 's' : ''}
                {connectingCount > 0 ? ` · ${connectingCount} en connexion` : ''}
              </span>
            ) : connectingCount > 0 ? (
              <span className="flex items-center gap-1.5 text-amber-300 font-semibold">
                <span className="h-2 w-2 rounded-full bg-amber-400 animate-pulse" />
                Connexion à {connectingCount} plateforme{connectingCount > 1 ? 's' : ''}… (le chrono démarre à la réception du flux)
              </span>
            ) : (
              <span>Aucune plateforme en direct actuellement</span>
            )}
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onStartAll}
              disabled={enabledCount === 0}
              className="flex min-h-[34px] items-center gap-1.5 rounded-md bg-[#E53935] px-3.5 text-xs font-semibold text-white hover:bg-[#DC2626] disabled:opacity-40 whitespace-nowrap"
            >
              <Play className="h-3.5 w-3.5 fill-current" />
              <span>Tout lancer</span>
            </button>
            {activeCount > 0 && (
              <button
                type="button"
                onClick={onStopAll}
                className="flex min-h-[34px] items-center gap-1.5 rounded-md border border-[#2C333F] bg-[#1A1E24] px-3 text-xs font-semibold text-[#FCA5A5] hover:bg-[#232830] whitespace-nowrap"
              >
                <Square className="h-3 w-3 fill-current" />
                <span>Tout arrêter</span>
              </button>
            )}
          </div>
        </div>

        <div className="flex-1 overflow-y-auto p-5 space-y-5">
          {(externalStreamTitle || tabCaptureActive) && onToggleTabCapture && (
            <div
              className={`flex flex-wrap items-center justify-between gap-3 rounded-lg border p-3.5 ${
                tabCaptureActive
                  ? 'border-[#22C55E]/50 bg-[#0D1A12]/80 text-[#BBF7D0]'
                  : 'border-[#3B82F6]/50 bg-[#1E3A8A]/25 text-[#DBEAFE]'
              }`}
            >
              <div className="min-w-0 flex-1 space-y-0.5">
                <div className="text-xs font-bold">
                  {tabCaptureActive
                    ? 'Capture d’onglet active — YouTube & calques envoyés en Live'
                    : `Flux externe détecté : ${externalStreamTitle}`}
                </div>
                <p className="text-[11px] opacity-85">
                  {tabCaptureActive
                    ? 'Les vidéos YouTube, le son et vos textes Bible/Logo passent directement sur vos plateformes RTMP.'
                    : 'Pour diffuser une vidéo YouTube en direct vers Facebook/YouTube/Twitch/RTMP, activez la capture d’onglet (cochez « Partager l’audio »).'}
                </p>
              </div>
              <button
                type="button"
                onClick={onToggleTabCapture}
                className={`shrink-0 rounded-md px-3 py-1.5 text-xs font-semibold text-white transition-colors ${
                  tabCaptureActive
                    ? 'bg-[#DC2626] hover:bg-[#B91C1C]'
                    : 'bg-[#2563EB] hover:bg-[#1D4ED8]'
                }`}
              >
                {tabCaptureActive ? 'Arrêter capture' : 'Inclure YouTube au Live'}
              </button>
            </div>
          )}
          {/* Built-in RTMP/RTMPS relay status + optional custom external override */}
          <div
            className={`rounded-lg border p-4 space-y-2.5 ${
              !relayCap.checked || relayCap.builtInRelay
                ? 'border-[#22C55E]/30 bg-[#0D1A12]/70'
                : 'border-amber-500/40 bg-[#1F170B]/80'
            }`}
          >
            <div className="flex items-center justify-between gap-2">
              <div
                className={`flex items-center gap-2 text-xs font-semibold ${
                  !relayCap.checked || relayCap.builtInRelay
                    ? 'text-[#86EFAC]'
                    : 'text-amber-300'
                }`}
              >
                <span
                  className={`h-2 w-2 rounded-full ${
                    !relayCap.checked || relayCap.builtInRelay
                      ? 'bg-[#22C55E]'
                      : 'bg-amber-400'
                  }`}
                />
                <span>
                  {!relayCap.checked
                    ? 'Vérification du relais RTMP / RTMPS…'
                    : relayCap.builtInRelay
                      ? 'Relais RTMP / RTMPS intégré prêt'
                      : 'Relais FFmpeg intégré indisponible sur ce serveur'}
                </span>
              </div>
              <span
                className={`font-mono text-[10px] ${
                  !relayCap.checked || relayCap.builtInRelay
                    ? 'text-[#4ADE80]'
                    : 'text-amber-300'
                }`}
              >
                {relayCap.builtInRelay ? 'Connexion directe' : 'Relais externe requis'}
              </span>
            </div>
            <p className="text-xs leading-relaxed text-[#CBD5E1]">
              {!relayCap.checked || relayCap.builtInRelay ? (
                <>
                  Collez votre clé de stream Facebook, YouTube, Twitch, Kick, TikTok ou RTMP personnalisé et cliquez sur <strong>Lancer</strong>. Le serveur se connecte directement à la plateforme et le <strong>chrono ne démarre que lorsque le flux est réellement reçu</strong>.
                </>
              ) : (
                <>
                  {relayCap.reason || 'FFmpeg n’est pas disponible sur cet hébergement.'}{' '}
                  Renseignez ci-dessous l’adresse <strong>wss://</strong> de votre relais RTMP externe (ou exécutez JT STUDIO 2026 sur un poste local / serveur avec FFmpeg).
                </>
              )}
            </p>
            <details className="pt-1" open={relayCap.checked && !relayCap.builtInRelay}>
              <summary className="cursor-pointer text-[11px] font-medium text-[#94A3B8] hover:text-white">
                Utiliser un relais WebSocket externe personnalisé (optionnel)
              </summary>
              <div className="mt-2 space-y-1.5">
                <input
                  type="url"
                  value={relayWsUrl}
                  onChange={(e) => onChangeRelayUrl(e.target.value)}
                  placeholder="wss://votre-relais-rtmp.exemple/ws/rtmp"
                  className="w-full rounded-lg border border-[#2C333F] bg-[#0D0F12] px-3 py-2 font-mono text-xs text-white placeholder:text-[#475569] outline-none focus:border-[#3B82F6]"
                />
              </div>
            </details>
          </div>

          {/* Destinations list */}
          <div className="divide-y divide-[#232830] border-t border-b border-[#232830]">
            {destinations.map((dest) => {
              const showKey = !!revealed[dest.id];
              const isDestActive =
                dest.status === 'live' || dest.status === 'connecting';
              return (
                <div key={dest.id} className="py-4 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="flex items-center gap-3 min-w-0">
                      <span
                        className="relative flex h-8 w-8 shrink-0 items-center justify-center rounded-md font-mono text-[11px] font-bold text-white"
                        style={{
                          backgroundColor: PLATFORM_COLORS[dest.platform],
                        }}
                      >
                        {PLATFORM_LABELS[dest.platform]}
                        {dest.status === 'live' && (
                          <span className="absolute -right-1 -top-1 h-2.5 w-2.5 rounded-full bg-[#22C55E] ring-2 ring-[#13161B] animate-pulse" />
                        )}
                        {dest.status === 'connecting' && (
                          <span className="absolute -right-1 -top-1 h-2.5 w-2.5 rounded-full bg-amber-400 ring-2 ring-[#13161B] animate-pulse" />
                        )}
                      </span>
                      <div className="min-w-0">
                        <input
                          type="text"
                          value={dest.name}
                          onChange={(e) =>
                            onUpdateDestination(dest.id, {
                              name: e.target.value,
                            })
                          }
                          className="bg-transparent text-sm font-semibold text-white outline-none border-b border-transparent focus:border-[#3B82F6] w-full max-w-[180px]"
                        />
                        <div className="flex flex-wrap items-center gap-x-2 text-[11px] text-[#94A3B8] font-mono tabular-nums">
                          <span>{dest.orientation}</span>
                          <span aria-hidden="true">·</span>
                          <span>{dest.bitrateKbps} kbps</span>
                          {dest.status !== 'idle' && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span
                                className={
                                  dest.status === 'live'
                                    ? 'text-[#4ADE80] font-semibold'
                                    : dest.status === 'error'
                                      ? 'text-[#F87171]'
                                      : 'text-amber-400'
                                }
                              >
                                {dest.status === 'live'
                                  ? `EN DIRECT · ${formatElapsed(dest.startedAt, nowMs)}${dest.liveBitrateKbps ? ` · ${dest.liveBitrateKbps} kbps` : ''}${dest.liveFps ? ` · ${dest.liveFps} ips` : ''}`
                                  : dest.status === 'error'
                                    ? dest.lastError || 'Erreur de connexion'
                                    : 'Connexion… (en attente de réception)'}
                              </span>
                            </>
                          )}
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0">
                      {isDestActive ? (
                        <button
                          type="button"
                          onClick={() => onStopDestination(dest.id)}
                          className="flex min-h-[34px] items-center gap-1.5 rounded-md border border-[#E53935]/60 bg-[#E53935]/20 px-3 text-xs font-semibold text-[#FCA5A5] hover:bg-[#E53935]/30 whitespace-nowrap"
                        >
                          <Square className="h-3 w-3 fill-current" />
                          <span>Arrêter</span>
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={() => onStartDestination(dest.id)}
                          className="flex min-h-[34px] items-center gap-1.5 rounded-md bg-[#16A34A] px-3 text-xs font-semibold text-white hover:bg-[#15803D] whitespace-nowrap"
                        >
                          <Play className="h-3 w-3 fill-current" />
                          <span>Lancer</span>
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() =>
                          onUpdateDestination(dest.id, {
                            enabled: !dest.enabled,
                          })
                        }
                        className={`min-h-[34px] rounded-md border px-2.5 text-xs font-medium transition-colors whitespace-nowrap ${
                          dest.enabled
                            ? 'border-[#16A34A]/50 bg-[#16A34A]/15 text-[#4ADE80]'
                            : 'border-[#2C333F] bg-[#181C22] text-[#94A3B8] hover:text-white'
                        }`}
                      >
                        {dest.enabled ? 'Activée' : 'Inactive'}
                      </button>
                      {dest.platform === 'custom' && (
                        <button
                          type="button"
                          onClick={() => onDeleteDestination(dest.id)}
                          className="flex h-8 w-8 items-center justify-center rounded-md text-[#94A3B8] hover:bg-[#E53935]/15 hover:text-[#F87171]"
                          aria-label="Supprimer cette destination"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      )}
                    </div>
                  </div>

                  <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                    <div>
                      <label className="mb-1 block text-[11px] text-[#94A3B8]">
                        Serveur RTMP / RTMPS
                      </label>
                      <input
                        type="text"
                        value={dest.serverUrl}
                        onChange={(e) =>
                          onUpdateDestination(dest.id, {
                            serverUrl: e.target.value,
                          })
                        }
                        className="w-full rounded-md border border-[#2C333F] bg-[#0D0F12] px-2.5 py-2 font-mono text-xs text-[#E2E8F0] outline-none focus:border-[#3B82F6]"
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-[11px] text-[#94A3B8]">
                        Clé de stream (stockée localement)
                      </label>
                      <div className="flex items-center gap-1.5">
                        <input
                          type={showKey ? 'text' : 'password'}
                          value={dest.streamKey}
                          onChange={(e) =>
                            onUpdateDestination(dest.id, {
                              streamKey: e.target.value,
                            })
                          }
                          placeholder="live_••••••••••"
                          className="w-full rounded-md border border-[#2C333F] bg-[#0D0F12] px-2.5 py-2 font-mono text-xs text-[#E2E8F0] placeholder:text-[#475569] outline-none focus:border-[#3B82F6]"
                        />
                        <button
                          type="button"
                          onClick={() =>
                            setRevealed((prev) => ({
                              ...prev,
                              [dest.id]: !prev[dest.id],
                            }))
                          }
                          className="flex h-[34px] w-[34px] shrink-0 items-center justify-center rounded-md border border-[#2C333F] bg-[#181C22] text-[#94A3B8] hover:text-white"
                          aria-label={
                            showKey ? 'Masquer la clé' : 'Afficher la clé'
                          }
                        >
                          {showKey ? (
                            <EyeOff className="h-3.5 w-3.5" />
                          ) : (
                            <Eye className="h-3.5 w-3.5" />
                          )}
                        </button>
                      </div>
                    </div>
                    <div>
                      <label className="mb-1 block text-[11px] text-[#94A3B8]">
                        Format du flux
                      </label>
                      <select
                        value={dest.orientation}
                        onChange={(e) =>
                          onUpdateDestination(dest.id, {
                            orientation: e.target.value as AspectRatioMode,
                          })
                        }
                        className="w-full rounded-md border border-[#2C333F] bg-[#0D0F12] px-2.5 py-2 text-xs text-[#E2E8F0] outline-none focus:border-[#3B82F6]"
                      >
                        {ASPECT_RATIO_OPTIONS.map((opt) => (
                          <option key={opt.id} value={opt.id}>
                            {opt.label}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="mb-1 block text-[11px] text-[#94A3B8]">
                        Débit vidéo ({dest.bitrateKbps} kbps)
                      </label>
                      <input
                        type="range"
                        min={1500}
                        max={16000}
                        step={250}
                        value={dest.bitrateKbps}
                        onChange={(e) =>
                          onUpdateDestination(dest.id, {
                            bitrateKbps: Number(e.target.value),
                          })
                        }
                        className="studio-slider studio-slider-accent mt-2 w-full"
                      />
                    </div>
                  </div>
                </div>
              );
            })}
          </div>

          <button
            type="button"
            onClick={onAddCustom}
            className="flex min-h-[40px] w-full items-center justify-center gap-2 rounded-lg border border-dashed border-[#3A4352] bg-[#181C22] py-2.5 text-xs font-medium text-[#CBD5E1] transition-colors hover:border-[#3B82F6] hover:text-white"
          >
            <Plus className="h-4 w-4" />
            Ajouter un serveur RTMP personnalisé
          </button>
        </div>

        <div className="flex items-center justify-end gap-2 border-t border-[#232830] px-5 py-3">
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
