import React, { useEffect, useState } from 'react';
import QRCode from 'qrcode';
import {
  AlertTriangle,
  ArrowDown,
  ArrowUp,
  Check,
  Copy,
  ExternalLink,
  Film,
  GripVertical,
  Headphones,
  Link2,
  ListVideo,
  Monitor,
  Pencil,
  Play,
  Radio,
  RotateCcw,
  Share2,
  Square,
  Trash2,
  Tv,
  Upload,
  Users,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { AudioBusSettings, TvBroadcastMode, TvVideoItem } from '../types/studio';

interface TvChannelModalProps {
  roomId: string;
  defaultRoomId?: string;
  onUpdateStreamId?: (nextId: string) => void;
  framesPerSec?: number;
  captureError?: string | null;
  activeRelayStreamTitle?: string | null;
  onForceStartProgram?: () => void;
  isOnAir: boolean;
  wsStatus?: 'connecting' | 'connected' | 'reconnecting' | 'offline';
  audioLevel?: number;
  programCanvasRef?: React.RefObject<HTMLCanvasElement | null>;
  playlistVideoRef?: React.RefObject<HTMLVideoElement | null>;
  viewerCount: number;
  channelName: string;
  channelSlogan: string;
  nowPlaying: string;
  bitrateKbps: number;
  radioOnAir: boolean;
  tvAudioToRadio?: boolean;
  onToggleTvAudioToRadio?: (enabled: boolean) => void;
  audioBuses?: AudioBusSettings;
  onUpdateAudioBuses?: (patch: Partial<AudioBusSettings>) => void;
  broadcastMode: TvBroadcastMode;
  videoPlaylist: TvVideoItem[];
  activeVideoId: string | null;
  playlistLoop: boolean;
  onChangeMode: (mode: TvBroadcastMode) => void;
  onToggleLoop: () => void;
  onAddVideos: (files: FileList) => void;
  onAddVideoLink?: (url: string, title?: string) => void;
  onRemoveVideo: (id: string) => void;
  onMoveVideo: (id: string, dir: -1 | 1) => void;
  onReorderVideo?: (fromId: string, toId: string) => void;
  onUpdateVideo?: (id: string, patch: { title?: string }) => void;
  onPlayVideoNow: (id: string) => void;
  onUpdateChannel: (patch: {
    channelName?: string;
    channelSlogan?: string;
    nowPlaying?: string;
    bitrateKbps?: number;
  }) => void;
  onStartTv: () => void;
  onStopTv: () => void;
  onOpenRadio: () => void;
  onClose: () => void;
}

const TV_BITRATE_PRESETS = [
  { kbps: 100, label: '100 kbps' },
  { kbps: 350, label: '350 kbps' },
  { kbps: 800, label: '800 kbps' },
  { kbps: 1500, label: '1.5 Mb/s' },
  { kbps: 3500, label: '3.5 Mb/s' },
  { kbps: 8000, label: '8 Mb/s' },
];

export const TvChannelModal: React.FC<TvChannelModalProps> = ({
  roomId,
  defaultRoomId,
  onUpdateStreamId,
  framesPerSec = 0,
  captureError = null,
  activeRelayStreamTitle = null,
  onForceStartProgram,
  isOnAir,
  wsStatus = 'offline',
  audioLevel = 0,
  programCanvasRef,
  playlistVideoRef,
  viewerCount,
  channelName,
  channelSlogan,
  nowPlaying,
  bitrateKbps,
  radioOnAir,
  tvAudioToRadio = false,
  onToggleTvAudioToRadio,
  audioBuses,
  onUpdateAudioBuses,
  broadcastMode,
  videoPlaylist,
  activeVideoId,
  playlistLoop,
  onChangeMode,
  onToggleLoop,
  onAddVideos,
  onAddVideoLink,
  onRemoveVideo,
  onMoveVideo,
  onReorderVideo,
  onUpdateVideo,
  onPlayVideoNow,
  onUpdateChannel,
  onStartTv,
  onStopTv,
  onOpenRadio,
  onClose,
}) => {
  const [copied, setCopied] = useState(false);
  const [qrDataUrl, setQrDataUrl] = useState('');
  const [showLinkForm, setShowLinkForm] = useState(false);
  const [linkUrl, setLinkUrl] = useState('');
  const [linkTitle, setLinkTitle] = useState('');
  const [editingVideoId, setEditingVideoId] = useState<string | null>(null);
  const [editTitle, setEditTitle] = useState('');
  const [dragVideoId, setDragVideoId] = useState<string | null>(null);
  const [streamDraft, setStreamDraft] = useState(roomId);
  const miniPreviewRef = React.useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    setStreamDraft(roomId);
  }, [roomId]);

  const watchUrl = `${window.location.origin}/?tv=${encodeURIComponent(roomId)}`;

  useEffect(() => {
    void QRCode.toDataURL(watchUrl, { width: 180, margin: 1 })
      .then(setQrDataUrl)
      .catch(() => {});
  }, [watchUrl]);

  useEffect(() => {
    const dst = miniPreviewRef.current;
    if (!dst) return;
    const timer = window.setInterval(() => {
      const ctx = dst.getContext('2d');
      if (!ctx) return;
      if (broadcastMode === 'playlist' && playlistVideoRef?.current && playlistVideoRef.current.readyState >= 2) {
        ctx.fillStyle = '#000';
        ctx.fillRect(0, 0, dst.width, dst.height);
        const v = playlistVideoRef.current;
        const scale = Math.min(dst.width / (v.videoWidth || 16), dst.height / (v.videoHeight || 9));
        const dw = (v.videoWidth || 16) * scale;
        const dh = (v.videoHeight || 9) * scale;
        ctx.drawImage(v, (dst.width - dw) / 2, (dst.height - dh) / 2, dw, dh);
        return;
      }
      const src = programCanvasRef?.current;
      if (!src || !src.width || !src.height) return;
      try {
        ctx.drawImage(src, 0, 0, dst.width, dst.height);
      } catch {
        // Ignore CORS preview errors gracefully
      }
    }, 150);
    return () => window.clearInterval(timer);
  }, [broadcastMode, playlistVideoRef, programCanvasRef]);

  const handleCopy = () => {
    void navigator.clipboard?.writeText(watchUrl).then(() => {
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    });
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-3 sm:p-5 backdrop-blur-sm">
      <div className="flex max-h-[92vh] w-full max-w-5xl flex-col overflow-hidden rounded-xl border border-[#2C333F] bg-[#11151B] shadow-2xl">
        <div className="flex items-center justify-between border-b border-[#232830] bg-[#141921] px-5 py-3.5">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-[#3B82F6]/20 text-[#60A5FA]">
              <Tv className="h-5 w-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h2 className="text-sm sm:text-base font-bold text-white">
                  Ma Chaîne TV 24h/24 — JT STUDIO 2026
                </h2>
                {isOnAir && (
                  <span className="rounded bg-[#E53935] px-2 py-0.5 text-[10px] font-bold text-white animate-pulse">
                    EN DIRECT
                  </span>
                )}
              </div>
              <p className="text-xs text-[#94A3B8]">
                Basculez librement entre votre Écran Direct Régie et votre Programme Vidéo 24h/24
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="flex h-8 w-8 items-center justify-center rounded-lg border border-[#2C333F] bg-[#1A1E24] text-[#94A3B8] hover:text-white"
            aria-label="Fermer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="grid flex-1 grid-cols-1 gap-4 overflow-y-auto p-4 sm:p-5 lg:grid-cols-12">
          {/* LEFT: Preview + Source Mode Switch + Controls */}
          <div className="space-y-4 lg:col-span-6">
            {/* Source Switcher: Direct Régie vs Programme Vidéo */}
            <div className="rounded-xl border border-[#262B34] bg-[#161B23] p-3 space-y-2.5">
              <div className="flex items-center justify-between text-[11px] font-bold uppercase tracking-wide text-[#94A3B8]">
                <span>Source envoyée sur la TV en ligne</span>
                {isOnAir && (
                  <span className="flex items-center gap-1 text-[10px] font-semibold normal-case text-[#86EFAC]">
                    <span
                      className={`h-2 w-2 rounded-full ${
                        wsStatus === 'connected' ? 'bg-[#22C55E]' : 'bg-amber-400 animate-pulse'
                      }`}
                    />
                    {wsStatus === 'connected' ? 'Connecté' : 'Reconnexion...'}
                  </span>
                )}
              </div>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => onChangeMode('program')}
                  className={`flex items-start gap-2 rounded-lg border p-2.5 text-left text-xs transition-colors ${
                    broadcastMode === 'program'
                      ? 'border-[#3B82F6] bg-[#3B82F6]/20 text-white'
                      : 'border-[#2C333F] bg-[#11151B] text-[#94A3B8] hover:text-white'
                  }`}
                >
                  <Monitor className="mt-0.5 h-4 w-4 shrink-0 text-[#60A5FA]" />
                  <div>
                    <div className="font-bold">Écran Direct (Régie)</div>
                    <div className="text-[10px] opacity-80">Sortie du logiciel en direct</div>
                  </div>
                </button>
                <button
                  type="button"
                  onClick={() => onChangeMode('playlist')}
                  className={`flex items-start gap-2 rounded-lg border p-2.5 text-left text-xs transition-colors ${
                    broadcastMode === 'playlist'
                      ? 'border-[#22C55E] bg-[#22C55E]/15 text-white'
                      : 'border-[#2C333F] bg-[#11151B] text-[#94A3B8] hover:text-white'
                  }`}
                >
                  <ListVideo className="mt-0.5 h-4 w-4 shrink-0 text-[#4ADE80]" />
                  <div>
                    <div className="font-bold">Programme Vidéo</div>
                    <div className="text-[10px] opacity-80">{videoPlaylist.length} vidéo{videoPlaylist.length > 1 ? 's' : ''} en boucle</div>
                  </div>
                </button>
              </div>

              {/* Diagnostic Direct TV */}
              <div className="rounded-lg border border-[#232830] bg-[#0D1015] p-2.5 space-y-1.5">
                <div className="grid grid-cols-3 gap-2 text-[10px]">
                  <div>
                    <div className="text-[#64748B]">Liaison</div>
                    <div
                      className={`font-semibold ${
                        !isOnAir
                          ? 'text-[#94A3B8]'
                          : wsStatus === 'connected'
                            ? 'text-[#4ADE80]'
                            : 'text-amber-300'
                      }`}
                    >
                      {!isOnAir
                        ? 'En pause'
                        : wsStatus === 'connected'
                          ? 'Connecté'
                          : wsStatus === 'reconnecting'
                            ? 'Reconnexion…'
                            : 'Connexion…'}
                    </div>
                  </div>
                  <div>
                    <div className="text-[#64748B]">Images/s</div>
                    <div className="font-mono font-bold text-[#93C5FD]">
                      {isOnAir ? `${framesPerSec} ips` : '—'}
                    </div>
                  </div>
                  <div>
                    <div className="text-[#64748B]">Mode actif</div>
                    <div className="font-semibold text-white">
                      {broadcastMode === 'program' ? 'Écran Direct' : 'Vidéo'}
                    </div>
                  </div>
                </div>
                {activeRelayStreamTitle && broadcastMode === 'program' && (
                  <div className="flex items-center justify-between gap-2 rounded border border-[#3B82F6]/40 bg-[#1E3A8A]/25 px-2 py-1.5 text-[10px] text-[#BFDBFE]">
                    <span className="truncate font-medium">
                      Flux externe relayé : {activeRelayStreamTitle}
                    </span>
                    <span className="shrink-0 rounded bg-[#2563EB]/40 px-1.5 py-0.5 text-[9px] font-bold text-white">
                      {isOnAir ? 'EN ONDE' : 'PRÊT'}
                    </span>
                  </div>
                )}
                {captureError && (
                  <div className="flex items-start gap-2 rounded border border-amber-500/40 bg-amber-950/40 px-2 py-1.5 text-[10px] text-amber-200">
                    <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-400" />
                    <span>{captureError}</span>
                  </div>
                )}
                {isOnAir && broadcastMode !== 'program' && onForceStartProgram && (
                  <button
                    type="button"
                    onClick={onForceStartProgram}
                    className="flex w-full items-center justify-center gap-1.5 rounded bg-[#2563EB]/25 border border-[#3B82F6]/50 px-2.5 py-1.5 text-[10px] font-bold text-[#93C5FD] hover:bg-[#2563EB] hover:text-white transition-colors"
                  >
                    <Monitor className="h-3 w-3" />
                    <span>Basculer immédiatement sur l’Écran Direct</span>
                  </button>
                )}
              </div>

              {onToggleTvAudioToRadio && (
                <button
                  type="button"
                  onClick={() => onToggleTvAudioToRadio(!tvAudioToRadio)}
                  className={`flex w-full items-center justify-between gap-3 rounded-lg border px-3 py-2.5 text-left transition-colors ${
                    tvAudioToRadio
                      ? 'border-pink-500 bg-pink-500/15 text-white'
                      : 'border-[#2C333F] bg-[#11151B] text-[#CBD5E1] hover:border-pink-400/60'
                  }`}
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <Radio className={`h-4 w-4 shrink-0 ${tvAudioToRadio ? 'text-pink-400 animate-pulse' : 'text-[#94A3B8]'}`} />
                    <div className="min-w-0">
                      <div className="text-xs font-bold truncate">
                        Envoyer le son TV sur la Radio
                      </div>
                      <div className="text-[10px] opacity-80 truncate">
                        {tvAudioToRadio
                          ? 'Actif — les auditeurs Radio entendent la TV en direct'
                          : 'Cliquez pour activer le relais audio TV → Radio'}
                      </div>
                    </div>
                  </div>
                  <span
                    className={`shrink-0 rounded-full px-2.5 py-0.5 text-[10px] font-bold ${
                      tvAudioToRadio
                        ? 'bg-pink-500 text-white'
                        : 'bg-[#1E2530] text-[#94A3B8]'
                    }`}
                  >
                    {tvAudioToRadio ? 'ACTIF' : 'ACTIVER'}
                  </span>
                </button>
              )}
            </div>

            <div className="overflow-hidden rounded-xl border border-[#262B34] bg-black">
              <div className="relative aspect-video w-full bg-black">
                <canvas
                  ref={miniPreviewRef}
                  width={480}
                  height={270}
                  className="h-full w-full object-contain"
                />
                <span className="absolute left-2 top-2 rounded bg-black/75 px-2 py-0.5 text-[10px] font-bold text-white">
                  {isOnAir
                    ? broadcastMode === 'program'
                      ? '● DIRECT RÉGIE'
                      : '● PROGRAMME VIDÉO'
                    : broadcastMode === 'program'
                      ? 'APERÇU ÉCRAN DIRECT'
                      : 'APERÇU PLAYLIST VIDÉO'}
                </span>
              </div>
              {isOnAir && (
                <div className="flex items-center gap-2 bg-[#0D1015] px-3 py-1.5 text-[10px]">
                  <span className="text-[#94A3B8]">Son TV</span>
                  <div className="h-2 flex-1 overflow-hidden rounded-full bg-[#1C222C]">
                    <div
                      className="h-full rounded-full bg-gradient-to-r from-[#22C55E] via-[#FACC15] to-[#3B82F6] transition-all duration-100"
                      style={{ width: `${Math.min(100, Math.round(audioLevel * 100))}%` }}
                    />
                  </div>
                  <span className="font-mono text-[#CBD5E1]">{Math.round(audioLevel * 100)}%</span>
                </div>
              )}
            </div>

            <div className="rounded-xl border border-[#262B34] bg-[#161B23] p-4 space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold uppercase tracking-wide text-[#94A3B8]">
                  Qualité &amp; Débit TV
                </span>
                <span className="font-mono text-xs font-semibold text-[#93C5FD]">
                  {bitrateKbps >= 1000
                    ? `${(bitrateKbps / 1000).toFixed(1)} Mb/s`
                    : `${bitrateKbps} kbps`}
                </span>
              </div>
              <input
                type="range"
                min={100}
                max={16000}
                step={50}
                value={Math.min(16000, Math.max(100, bitrateKbps))}
                onChange={(e) => onUpdateChannel({ bitrateKbps: Number(e.target.value) })}
                className="studio-slider studio-slider-accent w-full"
              />
              <div className="flex flex-wrap gap-1.5">
                {TV_BITRATE_PRESETS.map((p) => (
                  <button
                    key={p.kbps}
                    type="button"
                    onClick={() => onUpdateChannel({ bitrateKbps: p.kbps })}
                    className={`rounded-md border px-2 py-1 text-[10px] font-medium transition-colors ${
                      bitrateKbps === p.kbps
                        ? 'border-[#3B82F6] bg-[#3B82F6]/20 text-white'
                        : 'border-[#2C333F] bg-[#11151B] text-[#94A3B8] hover:text-white'
                    }`}
                  >
                    {p.label}
                  </button>
                ))}
              </div>

              {audioBuses && onUpdateAudioBuses && (
                <div className="space-y-2.5 rounded-lg border border-[#2C333F] bg-[#0D1015] p-3">
                  <div className="flex items-center justify-between text-[10px] font-bold uppercase tracking-wide text-[#94A3B8]">
                    <span>Gestion du son TV (séparé)</span>
                    <span className="font-normal normal-case text-[#64748B]">0–200%</span>
                  </div>
                  <div className="space-y-1">
                    <div className="flex items-center justify-between text-[11px]">
                      <span className="flex items-center gap-1.5 font-medium text-[#86EFAC]">
                        <Tv className="h-3.5 w-3.5 text-[#4ADE80]" />
                        Sortie Téléspectateurs
                      </span>
                      <div className="flex items-center gap-1.5">
                        <span className="w-10 text-right font-mono text-[10px] text-[#CBD5E1]">
                          {audioBuses.tvOutMuted ? '0%' : `${Math.round(audioBuses.tvOutGain * 100)}%`}
                        </span>
                        <button
                          type="button"
                          onClick={() => onUpdateAudioBuses({ tvOutMuted: !audioBuses.tvOutMuted })}
                          className={`rounded p-1 ${audioBuses.tvOutMuted ? 'bg-[#E53935]/20 text-[#F87171]' : 'text-[#94A3B8] hover:text-white'}`}
                          title={audioBuses.tvOutMuted ? 'Réactiver sortie TV' : 'Couper sortie TV'}
                        >
                          {audioBuses.tvOutMuted ? <VolumeX className="h-3.5 w-3.5" /> : <Volume2 className="h-3.5 w-3.5" />}
                        </button>
                      </div>
                    </div>
                    <input
                      type="range"
                      min={0}
                      max={2}
                      step={0.05}
                      value={audioBuses.tvOutMuted ? 0 : audioBuses.tvOutGain}
                      onChange={(e) => {
                        const v = parseFloat(e.target.value);
                        onUpdateAudioBuses({ tvOutGain: v, tvOutMuted: v === 0 });
                      }}
                      className="studio-slider w-full"
                    />
                  </div>
                  <div className="space-y-1">
                    <div className="flex items-center justify-between text-[11px]">
                      <span className="flex items-center gap-1.5 font-medium text-amber-200">
                        <Headphones className="h-3.5 w-3.5 text-amber-400" />
                        {broadcastMode === 'playlist' ? 'Écoute locale Vidéo' : 'Écoute locale (Casque)'}
                      </span>
                      <div className="flex items-center gap-1.5">
                        <span className="w-10 text-right font-mono text-[10px] text-[#CBD5E1]">
                          {(broadcastMode === 'playlist' ? audioBuses.tvMonitorMuted : audioBuses.monitorMuted)
                            ? '0%'
                            : `${Math.round((broadcastMode === 'playlist' ? audioBuses.tvMonitorGain : audioBuses.monitorGain) * 100)}%`}
                        </span>
                        <button
                          type="button"
                          onClick={() =>
                            broadcastMode === 'playlist'
                              ? onUpdateAudioBuses({ tvMonitorMuted: !audioBuses.tvMonitorMuted })
                              : onUpdateAudioBuses({ monitorMuted: !audioBuses.monitorMuted })
                          }
                          className={`rounded p-1 ${(broadcastMode === 'playlist' ? audioBuses.tvMonitorMuted : audioBuses.monitorMuted) ? 'bg-[#E53935]/20 text-[#F87171]' : 'text-[#94A3B8] hover:text-white'}`}
                          title="Couper / réactiver l’écoute locale"
                        >
                          {(broadcastMode === 'playlist' ? audioBuses.tvMonitorMuted : audioBuses.monitorMuted) ? (
                            <VolumeX className="h-3.5 w-3.5" />
                          ) : (
                            <Volume2 className="h-3.5 w-3.5" />
                          )}
                        </button>
                      </div>
                    </div>
                    <input
                      type="range"
                      min={0}
                      max={2}
                      step={0.05}
                      value={
                        broadcastMode === 'playlist'
                          ? audioBuses.tvMonitorMuted
                            ? 0
                            : audioBuses.tvMonitorGain
                          : audioBuses.monitorMuted
                            ? 0
                            : audioBuses.monitorGain
                      }
                      onChange={(e) => {
                        const v = parseFloat(e.target.value);
                        if (broadcastMode === 'playlist') {
                          onUpdateAudioBuses({ tvMonitorGain: v, tvMonitorMuted: v === 0 });
                        } else {
                          onUpdateAudioBuses({ monitorGain: v, monitorMuted: v === 0 });
                        }
                      }}
                      className="studio-slider w-full"
                    />
                  </div>
                  <p className="text-[10px] text-[#64748B]">
                    Baissez ou coupez votre écoute locale sans diminuer le son envoyé aux téléspectateurs.
                  </p>
                </div>
              )}

              {!isOnAir ? (
                <div className="space-y-2">
                  <button
                    type="button"
                    onClick={onForceStartProgram || onStartTv}
                    className="flex w-full items-center justify-center gap-2 rounded-lg bg-[#2563EB] py-2.5 text-sm font-bold text-white hover:bg-[#1D4ED8]"
                  >
                    <Monitor className="h-4 w-4" />
                    <span>Diffuser l’Écran Direct sur la TV</span>
                  </button>
                  {broadcastMode === 'playlist' && (
                    <button
                      type="button"
                      onClick={onStartTv}
                      className="flex w-full items-center justify-center gap-2 rounded-lg border border-[#22C55E]/40 bg-[#0F1E15] py-2 text-xs font-semibold text-[#86EFAC] hover:bg-[#16A34A] hover:text-white"
                    >
                      <ListVideo className="h-3.5 w-3.5" />
                      <span>Lancer le Programme Vidéo 24h/24</span>
                    </button>
                  )}
                </div>
              ) : (
                <button
                  type="button"
                  onClick={onStopTv}
                  className="flex w-full items-center justify-center gap-2 rounded-lg bg-[#E53935] py-2.5 text-sm font-bold text-white hover:bg-[#DC2626]"
                >
                  <Square className="h-4 w-4" />
                  <span>Arrêter la diffusion TV</span>
                </button>
              )}
            </div>
          </div>

          {/* RIGHT: Video Program Playlist + Identity + Public Link */}
          <div className="space-y-4 lg:col-span-6">
            {/* Programme / Playlist Vidéo 24h/24 */}
            <div className="rounded-xl border border-[#22C55E]/30 bg-[#0F1713] p-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Film className="h-4 w-4 text-[#4ADE80]" />
                  <span className="text-xs font-bold uppercase tracking-wide text-[#86EFAC]">
                    Programme TV — Vidéos ({videoPlaylist.length})
                  </span>
                </div>
                <div className="flex flex-wrap items-center gap-1.5">
                  <button
                    type="button"
                    onClick={onToggleLoop}
                    className={`rounded border px-2 py-1 text-[10px] font-semibold transition-colors ${
                      playlistLoop
                        ? 'border-[#22C55E]/50 bg-[#22C55E]/20 text-[#86EFAC]'
                        : 'border-[#2C333F] bg-[#141921] text-[#94A3B8]'
                    }`}
                  >
                    Boucle : {playlistLoop ? 'ON' : 'OFF'}
                  </button>
                  {onAddVideoLink && (
                    <button
                      type="button"
                      onClick={() => setShowLinkForm((v) => !v)}
                      className="flex items-center gap-1 rounded-lg border border-[#2C333F] bg-[#1A1E24] px-2 py-1 text-[11px] font-semibold text-[#CBD5E1] hover:text-white"
                      title="Ajouter un lien vidéo (URL)"
                    >
                      <Link2 className="h-3 w-3" />
                      <span>Lien</span>
                    </button>
                  )}
                  <label className="flex cursor-pointer items-center gap-1 rounded-lg bg-[#16A34A] px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-[#15803D]">
                    <Upload className="h-3.5 w-3.5" />
                    <span>Ajouter vidéos</span>
                    <input
                      type="file"
                      accept="video/*"
                      multiple
                      className="hidden"
                      onChange={(e) => {
                        if (e.target.files?.length) onAddVideos(e.target.files);
                        e.target.value = '';
                      }}
                    />
                  </label>
                </div>
              </div>

              {showLinkForm && onAddVideoLink && (
                <div className="space-y-1.5 rounded-lg border border-[#22C55E]/30 bg-[#0B100E] p-2.5">
                  <input
                    type="url"
                    value={linkUrl}
                    onChange={(e) => setLinkUrl(e.target.value)}
                    placeholder="https://.../emission.mp4 ou lien YouTube"
                    className="w-full rounded border border-[#2C333F] bg-[#11151B] px-2.5 py-1.5 text-[11px] text-white outline-none focus:border-[#22C55E]"
                  />
                  <div className="flex gap-1.5">
                    <input
                      type="text"
                      value={linkTitle}
                      onChange={(e) => setLinkTitle(e.target.value)}
                      placeholder="Titre affiché (optionnel)"
                      className="min-w-0 flex-1 rounded border border-[#2C333F] bg-[#11151B] px-2.5 py-1 text-[11px] text-white outline-none"
                    />
                    <button
                      type="button"
                      onClick={() => {
                        if (!linkUrl.trim()) return;
                        onAddVideoLink(linkUrl, linkTitle);
                        setLinkUrl('');
                        setLinkTitle('');
                        setShowLinkForm(false);
                      }}
                      className="shrink-0 rounded bg-[#16A34A] px-3 py-1 text-[11px] font-bold text-white hover:bg-[#15803D]"
                    >
                      Ajouter
                    </button>
                  </div>
                </div>
              )}

              {videoPlaylist.length === 0 ? (
                <div className="rounded-lg border border-dashed border-[#2C333F] bg-[#0B100E] p-5 text-center text-[11px] text-[#94A3B8]">
                  Ajoutez vos vidéos (MP4, WebM, MOV) ou liens URL : la liste et les fichiers sont enregistrés automatiquement même après fermeture du logiciel.
                </div>
              ) : (
                <div className="max-h-56 space-y-1.5 overflow-y-auto pr-1">
                  {videoPlaylist.map((item, idx) => {
                    const isPlaying = item.id === activeVideoId && broadcastMode === 'playlist';
                    const isEditing = editingVideoId === item.id;
                    return (
                      <div
                        key={item.id}
                        draggable={!isEditing && Boolean(onReorderVideo)}
                        onDragStart={() => setDragVideoId(item.id)}
                        onDragOver={(e) => {
                          if (dragVideoId && dragVideoId !== item.id) e.preventDefault();
                        }}
                        onDrop={() => {
                          if (dragVideoId && dragVideoId !== item.id) {
                            onReorderVideo?.(dragVideoId, item.id);
                          }
                          setDragVideoId(null);
                        }}
                        onDragEnd={() => setDragVideoId(null)}
                        className={`rounded-lg border px-2 py-2 text-xs transition-colors ${
                          isPlaying
                            ? 'border-[#22C55E]/70 bg-[#22C55E]/15 text-white'
                            : dragVideoId === item.id
                              ? 'border-[#22C55E]/40 bg-[#1B222C] opacity-60'
                              : 'border-[#232830] bg-[#11151B] text-[#CBD5E1]'
                        }`}
                      >
                        {isEditing ? (
                          <div className="flex gap-1.5">
                            <input
                              type="text"
                              value={editTitle}
                              onChange={(e) => setEditTitle(e.target.value)}
                              onKeyDown={(e) => {
                                if (e.key === 'Enter' && editTitle.trim()) {
                                  onUpdateVideo?.(item.id, { title: editTitle.trim() });
                                  setEditingVideoId(null);
                                }
                              }}
                              className="min-w-0 flex-1 rounded border border-[#22C55E]/50 bg-[#0D1015] px-2 py-1 text-[11px] text-white outline-none"
                              autoFocus
                            />
                            <button
                              type="button"
                              onClick={() => {
                                if (editTitle.trim()) {
                                  onUpdateVideo?.(item.id, { title: editTitle.trim() });
                                }
                                setEditingVideoId(null);
                              }}
                              className="rounded bg-[#16A34A] px-2.5 py-1 text-[10px] font-bold text-white"
                            >
                              OK
                            </button>
                            <button
                              type="button"
                              onClick={() => setEditingVideoId(null)}
                              className="rounded bg-[#1E2530] px-2 py-1 text-[10px] text-[#94A3B8]"
                            >
                              Annuler
                            </button>
                          </div>
                        ) : (
                          <div className="flex items-center justify-between gap-2">
                            <div className="flex min-w-0 items-center gap-1.5">
                              <GripVertical className="h-3.5 w-3.5 shrink-0 cursor-grab text-[#475569]" />
                              <span className="font-mono text-[10px] font-bold text-[#64748B]">
                                #{idx + 1}
                              </span>
                              <div className="min-w-0">
                                <div className="truncate font-semibold">{item.title}</div>
                                <div className="flex items-center gap-1.5 text-[10px]">
                                  <span className={item.externalUrl ? 'text-sky-400' : 'text-emerald-400'}>
                                    {item.externalUrl ? 'Lien URL' : 'Sauvegardé'}
                                  </span>
                                  {isPlaying && (
                                    <span className="text-[#4ADE80] font-semibold">
                                      · {isOnAir ? 'EN DIFFUSION TV' : 'SÉLECTIONNÉE'}
                                    </span>
                                  )}
                                </div>
                              </div>
                            </div>
                            <div className="flex shrink-0 items-center gap-1">
                              <button
                                type="button"
                                onClick={() => onPlayVideoNow(item.id)}
                                className="flex h-6 w-6 items-center justify-center rounded bg-[#22C55E]/20 text-[#86EFAC] hover:bg-[#22C55E]/35"
                                title="Passer cette vidéo maintenant"
                              >
                                <Play className="h-3 w-3" />
                              </button>
                              {onUpdateVideo && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    setEditingVideoId(item.id);
                                    setEditTitle(item.title);
                                  }}
                                  className="flex h-6 w-6 items-center justify-center rounded bg-[#1A2029] text-[#94A3B8] hover:text-white"
                                  title="Modifier le titre"
                                >
                                  <Pencil className="h-3 w-3" />
                                </button>
                              )}
                              <button
                                type="button"
                                disabled={idx === 0}
                                onClick={() => onMoveVideo(item.id, -1)}
                                className="flex h-6 w-6 items-center justify-center rounded bg-[#1A2029] text-[#94A3B8] hover:text-white disabled:opacity-30"
                                title="Monter"
                              >
                                <ArrowUp className="h-3 w-3" />
                              </button>
                              <button
                                type="button"
                                disabled={idx === videoPlaylist.length - 1}
                                onClick={() => onMoveVideo(item.id, 1)}
                                className="flex h-6 w-6 items-center justify-center rounded bg-[#1A2029] text-[#94A3B8] hover:text-white disabled:opacity-30"
                                title="Descendre"
                              >
                                <ArrowDown className="h-3 w-3" />
                              </button>
                              <button
                                type="button"
                                onClick={() => onRemoveVideo(item.id)}
                                className="flex h-6 w-6 items-center justify-center rounded bg-[#1A2029] text-[#94A3B8] hover:text-[#FCA5A5]"
                                title="Retirer"
                              >
                                <Trash2 className="h-3 w-3" />
                              </button>
                            </div>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Identité */}
            <div className="rounded-xl border border-[#262B34] bg-[#161B23] p-4 space-y-2.5">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold uppercase tracking-wide text-[#94A3B8]">
                  Identité de la chaîne TV
                </span>
                <span className="inline-flex items-center gap-1 rounded bg-[#0D1015] px-2 py-0.5 text-[11px] font-semibold text-[#60A5FA]">
                  <Users className="h-3 w-3" /> {viewerCount} spectateur{viewerCount > 1 ? 's' : ''}
                </span>
              </div>
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                <input
                  type="text"
                  value={channelName}
                  onChange={(e) => onUpdateChannel({ channelName: e.target.value })}
                  placeholder="Nom de votre chaîne TV"
                  className="w-full rounded-lg border border-[#2C333F] bg-[#0D1015] px-3 py-1.5 text-xs text-white outline-none focus:border-[#3B82F6]"
                />
                <input
                  type="text"
                  value={channelSlogan}
                  onChange={(e) => onUpdateChannel({ channelSlogan: e.target.value })}
                  placeholder="Slogan / Description"
                  className="w-full rounded-lg border border-[#2C333F] bg-[#0D1015] px-3 py-1.5 text-xs text-white outline-none focus:border-[#3B82F6]"
                />
              </div>
              <input
                type="text"
                value={nowPlaying}
                onChange={(e) => onUpdateChannel({ nowPlaying: e.target.value })}
                placeholder="Titre du programme affiché aux spectateurs"
                className="w-full rounded-lg border border-[#2C333F] bg-[#0D1015] px-3 py-1.5 text-xs text-white outline-none focus:border-[#3B82F6]"
              />
            </div>

            {/* Lien public */}
            <div className="rounded-xl border border-[#3B82F6]/30 bg-[#101827] p-4 space-y-2.5">
              <div className="flex items-center justify-between text-xs font-bold uppercase tracking-wide text-[#93C5FD]">
                <span className="flex items-center gap-1.5">
                  <Share2 className="h-4 w-4" /> Lien public spectateurs
                </span>
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onOpenRadio();
                  }}
                  className="flex items-center gap-1 rounded border border-pink-500/40 bg-pink-500/15 px-2 py-0.5 text-[10px] font-semibold normal-case text-pink-200 hover:bg-pink-500/25"
                >
                  <Radio className="h-3 w-3" />
                  <span>Radio {radioOnAir ? 'ON' : ''}</span>
                </button>
              </div>
              {onUpdateStreamId && (
                <div className="space-y-1 rounded-lg border border-[#2C333F] bg-[#0D1015] p-2.5">
                  <div className="flex items-center justify-between text-[10px]">
                    <span className="font-semibold text-[#CBD5E1]">Identifiant du flux TV</span>
                    {defaultRoomId && roomId !== defaultRoomId && (
                      <button
                        type="button"
                        onClick={() => {
                          setStreamDraft(defaultRoomId);
                          onUpdateStreamId(defaultRoomId);
                        }}
                        className="inline-flex items-center gap-1 text-[#60A5FA] hover:underline"
                      >
                        <RotateCcw className="h-2.5 w-2.5" />
                        <span>Réinitialiser</span>
                      </button>
                    )}
                  </div>
                  <div className="flex gap-1.5">
                    <input
                      type="text"
                      value={streamDraft}
                      onChange={(e) =>
                        setStreamDraft(e.target.value.replace(/[^a-zA-Z0-9_-]/g, ''))
                      }
                      placeholder="ex. majetv-live"
                      maxLength={40}
                      className="min-w-0 flex-1 rounded border border-[#2C333F] bg-[#11151B] px-2.5 py-1 font-mono text-[11px] text-white outline-none focus:border-[#3B82F6]"
                    />
                    <button
                      type="button"
                      disabled={streamDraft.trim().length < 3 || streamDraft.trim() === roomId}
                      onClick={() => onUpdateStreamId(streamDraft.trim())}
                      className="shrink-0 rounded bg-[#2563EB] px-2.5 py-1 text-[10px] font-bold text-white hover:bg-[#1D4ED8] disabled:opacity-40"
                    >
                      Appliquer
                    </button>
                  </div>
                </div>
              )}
              <div className="flex items-center gap-3">
                {qrDataUrl && (
                  <img
                    src={qrDataUrl}
                    alt="QR Code Chaîne TV"
                    className="h-20 w-20 shrink-0 rounded-lg bg-white p-1"
                  />
                )}
                <div className="min-w-0 flex-1 space-y-2">
                  <div className="truncate rounded border border-[#2C333F] bg-[#0D1015] px-2.5 py-1.5 font-mono text-[11px] text-[#E2E8F0]">
                    {watchUrl}
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={handleCopy}
                      className="flex items-center gap-1.5 rounded-lg bg-[#2563EB] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#1D4ED8]"
                    >
                      {copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                      <span>{copied ? 'Copié !' : 'Copier le lien'}</span>
                    </button>
                    <a
                      href={watchUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="flex items-center gap-1.5 rounded-lg border border-[#2C333F] bg-[#1A1E24] px-3 py-1.5 text-xs font-medium text-[#E2E8F0] hover:text-white"
                    >
                      <ExternalLink className="h-3.5 w-3.5" />
                      <span>Ouvrir la TV</span>
                    </a>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
