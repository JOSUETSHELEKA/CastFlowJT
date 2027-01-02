import React, { useEffect, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  Check,
  Copy,
  DownloadCloud,
  ExternalLink,
  FileText,
  FolderOpen,
  History,
  LayoutGrid,
  Mail,
  Maximize2,
  MessageSquarePlus,
  Monitor,
  Radio,
  RotateCcw,
  Settings,
  Smartphone,
  Square,
  Tv,
  Users,
  X,
} from 'lucide-react';
import { precacheAppForOffline } from './OfflineIndicator';
import { CONTACT_EMAIL } from '../data/licenseText';
import {
  ASPECT_RATIO_OPTIONS,
  AUDIO_ENCODER_OPTIONS,
  OUTPUT_FORMAT_OPTIONS,
  RECORDING_FORMAT_OPTIONS,
  RECORDING_QUALITY_OPTIONS,
  RESOLUTION_OPTIONS,
  STREAM_FORMAT_OPTIONS,
  VIDEO_ENCODER_OPTIONS,
  X264_PRESET_OPTIONS,
  getCanvasDimensions,
} from '../data/presets';
import { TRANSITION_OPTIONS } from '../data/textTemplates';
import { detectCapabilities } from '../engine/mediaManager';
import { StudioSettings, TransitionType, TvBroadcastMode } from '../types/studio';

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
  tvRoomId?: string;
  defaultTvRoomId?: string;
  tvOnAir?: boolean;
  tvWsStatus?: 'connecting' | 'connected' | 'reconnecting' | 'offline';
  tvBroadcastMode?: TvBroadcastMode;
  tvBitrateKbps?: number;
  tvViewers?: number;
  tvFramesPerSec?: number;
  tvCaptureError?: string | null;
  tvAudioToRadio?: boolean;
  onUpdateTvStreamId?: (nextId: string) => void;
  onUpdateTvChannel?: (patch: { bitrateKbps?: number }) => void;
  onChangeTvMode?: (mode: TvBroadcastMode) => void;
  onStartTvProgram?: () => void;
  onStopTv?: () => void;
  onToggleTvAudioToRadio?: (enabled: boolean) => void;
  onOpenTvModal?: () => void;
  onResetStudio: () => void;
  onClose: () => void;
}

interface RelayCapInfo {
  checked: boolean;
  builtInRelay: boolean;
  version: string | null;
  source: string | null;
  encoders: string[];
  reason: string | null;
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
  tvRoomId,
  defaultTvRoomId,
  tvOnAir = false,
  tvWsStatus = 'offline',
  tvBroadcastMode = 'program',
  tvBitrateKbps = 1500,
  tvViewers = 0,
  tvFramesPerSec = 0,
  tvCaptureError = null,
  tvAudioToRadio = false,
  onUpdateTvStreamId,
  onUpdateTvChannel,
  onChangeTvMode,
  onStartTvProgram,
  onStopTv,
  onToggleTvAudioToRadio,
  onOpenTvModal,
  onResetStudio,
  onClose,
}) => {
  const caps = detectCapabilities();
  const dims = getCanvasDimensions(settings.aspectRatio, settings.resolution);
  const [offlineMsg, setOfflineMsg] = useState<string | null>(null);
  const [cachingOffline, setCachingOffline] = useState(false);
  const [tvIdDraft, setTvIdDraft] = useState(tvRoomId || '');
  const [tvLinkCopied, setTvLinkCopied] = useState(false);
  useEffect(() => {
    setTvIdDraft(tvRoomId || '');
  }, [tvRoomId]);
  const [advTab, setAdvTab] = useState<'streaming' | 'recording' | 'audio' | 'network'>('streaming');
  const [relayInfo, setRelayInfo] = useState<RelayCapInfo>({
    checked: false,
    builtInRelay: true,
    version: null,
    source: null,
    encoders: [],
    reason: null,
  });

  const outputMode = settings.outputMode || 'simple';
  const streamFormat = settings.streamFormat || 'flv';
  const videoEncoder = settings.videoEncoder || 'libx264';
  const recordingEncoder = settings.recordingEncoder || 'libx264';
  const audioEncoder = settings.audioEncoder || 'aac';
  const recordingQuality = settings.recordingQuality || 'high';
  const rateControl = settings.rateControl || 'CBR';

  useEffect(() => {
    let active = true;
    fetch('/api/rtmp/capabilities')
      .then((r) => (r.ok ? r.json() : null))
      .then(
        (
          data: {
            builtInRelay?: boolean;
            version?: string | null;
            source?: string | null;
            encoders?: string[];
            reason?: string | null;
          } | null
        ) => {
          if (!active || !data) return;
          setRelayInfo({
            checked: true,
            builtInRelay: Boolean(data.builtInRelay),
            version: data.version || null,
            source: data.source || null,
            encoders: Array.isArray(data.encoders) ? data.encoders : [],
            reason: data.reason || null,
          });
        }
      )
      .catch(() => {
        if (active) {
          setRelayInfo({
            checked: true,
            builtInRelay: false,
            version: null,
            source: null,
            encoders: [],
            reason: 'Impossible de contacter le serveur de relais.',
          });
        }
      });
    return () => {
      active = false;
    };
  }, []);

  const handlePrepareOffline = async () => {
    setCachingOffline(true);
    const res = await precacheAppForOffline();
    setOfflineMsg(res.message);
    setCachingOffline(false);
  };

  const estimatedMbPerMin = (kbps: number) => ((kbps * 60) / 8 / 1024).toFixed(1);

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/75 backdrop-blur-sm sm:items-center sm:p-4">
      <div className="flex max-h-[92vh] w-full max-w-2xl flex-col overflow-hidden rounded-t-2xl border border-[#262B34] bg-[#13161B] text-[#F1F5F9] sm:rounded-xl">
        <div className="flex items-center justify-between gap-4 border-b border-[#232830] px-5 py-4">
          <div className="flex items-center gap-2">
            <Settings className="h-4 w-4 text-[#60A5FA]" />
            <div>
              <h2 className="font-[Manrope] text-base font-semibold text-white">
                Sortie, encodage &amp; flux
              </h2>
              <p className="font-mono text-[11px] text-[#94A3B8]">
                {dims.width}×{dims.height} · {settings.fps} IPS · {streamFormat.toUpperCase()} / {videoEncoder} · {settings.videoBitrateKbps} kbps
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

          {/* OBS-style Output Mode Switcher */}
          <div className="space-y-4 rounded-xl border border-[#262B34] bg-[#0F1217] p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <div className="text-xs font-semibold text-white">
                  Mode de sortie
                </div>
                <div className="text-[10px] text-[#94A3B8]">
                  Choisissez les réglages essentiels ou le contrôle complet (streaming, enregistrement, audio, réseau)
                </div>
              </div>
              <div className="flex rounded-lg border border-[#2C333F] bg-[#090B0E] p-0.5">
                <button
                  type="button"
                  onClick={() => onUpdate({ outputMode: 'simple' })}
                  className={`rounded-md px-3 py-1.5 text-xs font-semibold transition-colors ${
                    outputMode === 'simple'
                      ? 'bg-[#3B82F6] text-white'
                      : 'text-[#94A3B8] hover:text-white'
                  }`}
                >
                  Simple
                </button>
                <button
                  type="button"
                  onClick={() => onUpdate({ outputMode: 'advanced' })}
                  className={`rounded-md px-3 py-1.5 text-xs font-semibold transition-colors ${
                    outputMode === 'advanced'
                      ? 'bg-[#3B82F6] text-white'
                      : 'text-[#94A3B8] hover:text-white'
                  }`}
                >
                  Avancé
                </button>
              </div>
            </div>

            {outputMode === 'simple' ? (
              <div className="space-y-4 border-t border-[#232830] pt-4">
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div>
                    <label className="mb-1 block text-xs font-medium text-[#CBD5E1]">
                      Format de publication en direct
                    </label>
                    <select
                      value={streamFormat}
                      onChange={(e) =>
                        onUpdate({
                          streamFormat: e.target.value as StudioSettings['streamFormat'],
                        })
                      }
                      className="w-full min-h-[38px] rounded-lg border border-[#2C333F] bg-[#0D0F12] px-3 text-xs text-white outline-none focus:border-[#3B82F6]"
                    >
                      {STREAM_FORMAT_OPTIONS.map((f) => (
                        <option key={f.id} value={f.id}>
                          {f.label}
                        </option>
                      ))}
                    </select>
                    <p className="mt-1 text-[10px] text-[#94A3B8]">
                      FLV (H.264 / AAC) recommandé pour Facebook, YouTube, Twitch, Kick et TikTok.
                    </p>
                  </div>

                  <div>
                    <label className="mb-1 block text-xs font-medium text-[#CBD5E1]">
                      Encodeur vidéo
                    </label>
                    <select
                      value={videoEncoder}
                      onChange={(e) =>
                        onUpdate({
                          videoEncoder: e.target.value as StudioSettings['videoEncoder'],
                        })
                      }
                      className="w-full min-h-[38px] rounded-lg border border-[#2C333F] bg-[#0D0F12] px-3 text-xs text-white outline-none focus:border-[#3B82F6]"
                    >
                      {VIDEO_ENCODER_OPTIONS.map((enc) => {
                        const available =
                          enc.id === 'copy' ||
                          !relayInfo.checked ||
                          relayInfo.encoders.length === 0 ||
                          relayInfo.encoders.includes(enc.id);
                        return (
                          <option key={enc.id} value={enc.id}>
                            {enc.label}
                            {!available ? ' (fallback x264)' : ''}
                          </option>
                        );
                      })}
                    </select>
                  </div>
                </div>

                <div>
                  <div className="mb-1.5 flex items-center justify-between gap-2 text-xs">
                    <span className="font-medium text-[#CBD5E1]">
                      Débit vidéo du direct
                    </span>
                    <div className="flex items-center gap-1.5">
                      <input
                        type="number"
                        min={100}
                        max={100000}
                        step={50}
                        value={settings.videoBitrateKbps}
                        onChange={(e) => {
                          const raw = Number(e.target.value);
                          if (Number.isFinite(raw)) {
                            onUpdate({ videoBitrateKbps: Math.max(100, Math.min(100000, Math.round(raw))) });
                          }
                        }}
                        className="w-20 rounded border border-[#2C333F] bg-[#0D0F12] px-2 py-0.5 text-right font-mono text-[11px] text-white outline-none focus:border-[#3B82F6]"
                        aria-label="Débit vidéo en kbps"
                      />
                      <span className="font-mono tabular-nums text-[#94A3B8]">
                        kbps ({(settings.videoBitrateKbps / 1000).toFixed(settings.videoBitrateKbps < 1000 ? 2 : 1)} Mb/s)
                      </span>
                    </div>
                  </div>
                  <input
                    type="range"
                    min={100}
                    max={100000}
                    step={100}
                    value={Math.max(100, Math.min(100000, settings.videoBitrateKbps))}
                    onChange={(e) =>
                      onUpdate({ videoBitrateKbps: Number(e.target.value) })
                    }
                    className="studio-slider studio-slider-accent w-full"
                  />
                  <div className="mt-1.5 flex flex-wrap gap-1">
                    {[
                      { kbps: 100, label: '100 kbps' },
                      { kbps: 500, label: '500 kbps' },
                      { kbps: 1500, label: '1.5 Mb/s' },
                      { kbps: 4500, label: '4.5 Mb/s' },
                      { kbps: 16000, label: '16 Mb/s' },
                      { kbps: 50000, label: '50 Mb/s' },
                      { kbps: 100000, label: '100 Mb/s' },
                    ].map((preset) => (
                      <button
                        key={preset.kbps}
                        type="button"
                        onClick={() => onUpdate({ videoBitrateKbps: preset.kbps })}
                        className={`rounded border px-1.5 py-0.5 font-mono text-[10px] transition-colors ${
                          settings.videoBitrateKbps === preset.kbps
                            ? 'border-[#3B82F6] bg-[#3B82F6]/20 text-white'
                            : 'border-[#262B34] bg-[#14181F] text-[#94A3B8] hover:text-white'
                        }`}
                      >
                        {preset.label}
                      </button>
                    ))}
                  </div>
                  <div className="mt-1 flex justify-between font-mono text-[10px] text-[#64748B]">
                    <span>100 kbps (Connexion très faible)</span>
                    <span>4.5 Mb/s (FHD)</span>
                    <span>100 Mb/s (Ultra)</span>
                  </div>
                </div>

                <div className="grid grid-cols-1 gap-3 border-t border-[#232830] pt-3 sm:grid-cols-3">
                  <div>
                    <label className="mb-1 block text-xs font-medium text-[#CBD5E1]">
                      Format d’enregistrement
                    </label>
                    <select
                      value={settings.recordingFormat || 'mp4'}
                      onChange={(e) =>
                        onUpdate({
                          recordingFormat: e.target.value as StudioSettings['recordingFormat'],
                        })
                      }
                      className="w-full min-h-[38px] rounded-lg border border-[#2C333F] bg-[#0D0F12] px-3 text-xs text-white outline-none focus:border-[#3B82F6]"
                    >
                      {RECORDING_FORMAT_OPTIONS.map((f) => (
                        <option key={f.id} value={f.id}>
                          {f.label}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-medium text-[#CBD5E1]">
                      Qualité d’enregistrement
                    </label>
                    <select
                      value={recordingQuality}
                      onChange={(e) => {
                        const qId = e.target.value as NonNullable<
                          StudioSettings['recordingQuality']
                        >;
                        const opt = RECORDING_QUALITY_OPTIONS.find((x) => x.id === qId);
                        onUpdate({
                          recordingQuality: qId,
                          ...(opt && opt.bitrateKbps > 0
                            ? { recordingBitrateKbps: opt.bitrateKbps }
                            : {}),
                        });
                      }}
                      className="w-full min-h-[38px] rounded-lg border border-[#2C333F] bg-[#0D0F12] px-3 text-xs text-white outline-none focus:border-[#3B82F6]"
                    >
                      {RECORDING_QUALITY_OPTIONS.map((q) => (
                        <option key={q.id} value={q.id}>
                          {q.label}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-medium text-[#CBD5E1]">
                      Débit audio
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
                      className="w-full min-h-[38px] rounded-lg border border-[#2C333F] bg-[#0D0F12] px-3 text-xs text-white outline-none focus:border-[#3B82F6]"
                    >
                      <option value={128}>128 kbps (Standard)</option>
                      <option value={192}>192 kbps (Studio · Recommandé)</option>
                      <option value={256}>256 kbps (Haute fidélité)</option>
                      <option value={320}>320 kbps (Musique / Culte Pro)</option>
                    </select>
                  </div>
                </div>
              </div>
            ) : (
              <div className="space-y-4 border-t border-[#232830] pt-3">
                {/* Advanced Sub-tabs */}
                <div className="flex flex-wrap gap-1.5 border-b border-[#232830] pb-2">
                  {(
                    [
                      ['streaming', 'Streaming'],
                      ['recording', 'Enregistrement'],
                      ['audio', 'Audio'],
                      ['network', 'Réseau & Relais'],
                    ] as const
                  ).map(([id, label]) => (
                    <button
                      key={id}
                      type="button"
                      onClick={() => setAdvTab(id)}
                      className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors ${
                        advTab === id
                          ? 'bg-[#232A36] text-white border border-[#3B82F6]/60'
                          : 'border border-transparent text-[#94A3B8] hover:text-white'
                      }`}
                    >
                      {label}
                    </button>
                  ))}
                </div>

                {advTab === 'streaming' && (
                  <div className="space-y-3">
                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                      <div>
                        <label className="mb-1 block text-xs text-[#CBD5E1]">
                          Format de publication en direct
                        </label>
                        <select
                          value={streamFormat}
                          onChange={(e) =>
                            onUpdate({
                              streamFormat: e.target.value as StudioSettings['streamFormat'],
                            })
                          }
                          className="w-full min-h-[38px] rounded-lg border border-[#2C333F] bg-[#0D0F12] px-3 text-xs text-white outline-none focus:border-[#3B82F6]"
                        >
                          {STREAM_FORMAT_OPTIONS.map((f) => (
                            <option key={f.id} value={f.id}>
                              {f.label}
                            </option>
                          ))}
                        </select>
                      </div>
                      <div>
                        <label className="mb-1 block text-xs text-[#CBD5E1]">
                          Encodeur vidéo (streaming)
                        </label>
                        <select
                          value={videoEncoder}
                          onChange={(e) =>
                            onUpdate({
                              videoEncoder: e.target.value as StudioSettings['videoEncoder'],
                            })
                          }
                          className="w-full min-h-[38px] rounded-lg border border-[#2C333F] bg-[#0D0F12] px-3 text-xs text-white outline-none focus:border-[#3B82F6]"
                        >
                          {VIDEO_ENCODER_OPTIONS.map((enc) => {
                            const available =
                              enc.id === 'copy' ||
                              !relayInfo.checked ||
                              relayInfo.encoders.length === 0 ||
                              relayInfo.encoders.includes(enc.id);
                            return (
                              <option key={enc.id} value={enc.id}>
                                {enc.label}
                                {!available ? ' (non dispo · fallback x264)' : ''}
                              </option>
                            );
                          })}
                        </select>
                      </div>
                    </div>

                    <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
                      <div>
                        <label className="mb-1 block text-xs text-[#CBD5E1]">
                          Contrôle de débit
                        </label>
                        <select
                          value={rateControl}
                          onChange={(e) =>
                            onUpdate({
                              rateControl: e.target.value as StudioSettings['rateControl'],
                            })
                          }
                          className="w-full min-h-[38px] rounded-lg border border-[#2C333F] bg-[#0D0F12] px-2.5 text-xs text-white outline-none focus:border-[#3B82F6]"
                        >
                          <option value="CBR">CBR (Recommandé)</option>
                          <option value="VBR">VBR (Variable)</option>
                          <option value="CRF">CRF (Qualité fixe)</option>
                        </select>
                      </div>
                      <div>
                        <label className="mb-1 block text-xs text-[#CBD5E1]">
                          Images clés (s)
                        </label>
                        <select
                          value={settings.keyframeIntervalSec || 2}
                          onChange={(e) =>
                            onUpdate({
                              keyframeIntervalSec: Number(
                                e.target.value
                              ) as StudioSettings['keyframeIntervalSec'],
                            })
                          }
                          className="w-full min-h-[38px] rounded-lg border border-[#2C333F] bg-[#0D0F12] px-2.5 text-xs text-white outline-none focus:border-[#3B82F6]"
                        >
                          <option value={1}>1 s (Latence ultra-basse)</option>
                          <option value={2}>2 s (Recommandé FB/YT)</option>
                          <option value={3}>3 s</option>
                          <option value={4}>4 s</option>
                        </select>
                      </div>
                      <div>
                        <label className="mb-1 block text-xs text-[#CBD5E1]">
                          Flux source navigateur
                        </label>
                        <select
                          value={settings.outputFormat}
                          onChange={(e) =>
                            onUpdate({
                              outputFormat: e.target.value as StudioSettings['outputFormat'],
                            })
                          }
                          className="w-full min-h-[38px] rounded-lg border border-[#2C333F] bg-[#0D0F12] px-2.5 text-xs text-white outline-none focus:border-[#3B82F6]"
                        >
                          {OUTPUT_FORMAT_OPTIONS.map((f) => (
                            <option key={f.id} value={f.id}>
                              {f.label}
                            </option>
                          ))}
                        </select>
                      </div>
                    </div>

                    {rateControl === 'CRF' ? (
                      <div>
                        <div className="mb-1 flex justify-between text-xs">
                          <span className="text-[#CBD5E1]">Facteur CRF (plus bas = plus net)</span>
                          <span className="font-mono text-white">CRF {settings.crfValue ?? 23}</span>
                        </div>
                        <input
                          type="range"
                          min={16}
                          max={32}
                          step={1}
                          value={settings.crfValue ?? 23}
                          onChange={(e) => onUpdate({ crfValue: Number(e.target.value) })}
                          className="studio-slider w-full"
                        />
                      </div>
                    ) : (
                      <div>
                        <div className="mb-1 flex items-center justify-between gap-2 text-xs">
                          <span className="text-[#CBD5E1]">Débit vidéo cible</span>
                          <div className="flex items-center gap-1.5">
                            <input
                              type="number"
                              min={100}
                              max={100000}
                              step={50}
                              value={settings.videoBitrateKbps}
                              onChange={(e) => {
                                const raw = Number(e.target.value);
                                if (Number.isFinite(raw)) {
                                  onUpdate({ videoBitrateKbps: Math.max(100, Math.min(100000, Math.round(raw))) });
                                }
                              }}
                              className="w-20 rounded border border-[#2C333F] bg-[#0D0F12] px-2 py-0.5 text-right font-mono text-[11px] text-white outline-none focus:border-[#3B82F6]"
                              aria-label="Débit vidéo cible en kbps"
                            />
                            <span className="font-mono text-[#94A3B8]">
                              kbps (~{estimatedMbPerMin(settings.videoBitrateKbps)} Mo/min)
                            </span>
                          </div>
                        </div>
                        <input
                          type="range"
                          min={100}
                          max={100000}
                          step={100}
                          value={Math.max(100, Math.min(100000, settings.videoBitrateKbps))}
                          onChange={(e) =>
                            onUpdate({ videoBitrateKbps: Number(e.target.value) })
                          }
                          className="studio-slider studio-slider-accent w-full"
                        />
                        <div className="mt-1 flex justify-between font-mono text-[10px] text-[#64748B]">
                          <span>100 kbps (Faible)</span>
                          <span>4.5 Mb/s (Recommandé)</span>
                          <span>100 Mb/s (Max)</span>
                        </div>
                      </div>
                    )}

                    {videoEncoder === 'libx264' && (
                      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                        <div>
                          <label className="mb-1 block text-xs text-[#CBD5E1]">
                            Préréglage CPU (x264)
                          </label>
                          <select
                            value={settings.x264Preset || 'ultrafast'}
                            onChange={(e) =>
                              onUpdate({
                                x264Preset: e.target.value as StudioSettings['x264Preset'],
                              })
                            }
                            className="w-full min-h-[38px] rounded-lg border border-[#2C333F] bg-[#0D0F12] px-2.5 text-xs text-white outline-none focus:border-[#3B82F6]"
                          >
                            {X264_PRESET_OPTIONS.map((p) => (
                              <option key={p.id} value={p.id}>
                                {p.label}
                              </option>
                            ))}
                          </select>
                        </div>
                        <div>
                          <label className="mb-1 block text-xs text-[#CBD5E1]">
                            Profil H.264
                          </label>
                          <select
                            value={settings.x264Profile || 'main'}
                            onChange={(e) =>
                              onUpdate({
                                x264Profile: e.target.value as StudioSettings['x264Profile'],
                              })
                            }
                            className="w-full min-h-[38px] rounded-lg border border-[#2C333F] bg-[#0D0F12] px-2.5 text-xs text-white outline-none focus:border-[#3B82F6]"
                          >
                            <option value="baseline">baseline (Compatibilité max)</option>
                            <option value="main">main (Recommandé)</option>
                            <option value="high">high (Détail élevé)</option>
                          </select>
                        </div>
                        <div>
                          <label className="mb-1 block text-xs text-[#CBD5E1]">
                            Réglage (Tune)
                          </label>
                          <select
                            value={settings.x264Tune || 'zerolatency'}
                            onChange={(e) =>
                              onUpdate({
                                x264Tune: e.target.value as StudioSettings['x264Tune'],
                              })
                            }
                            className="w-full min-h-[38px] rounded-lg border border-[#2C333F] bg-[#0D0F12] px-2.5 text-xs text-white outline-none focus:border-[#3B82F6]"
                          >
                            <option value="zerolatency">zerolatency (Direct)</option>
                            <option value="film">film (Image cinéma)</option>
                            <option value="animation">animation (Graphismes)</option>
                            <option value="none">Aucun</option>
                          </select>
                        </div>
                      </div>
                    )}
                  </div>
                )}

                {advTab === 'recording' && (
                  <div className="space-y-3">
                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                      <div>
                        <label className="mb-1 block text-xs text-[#CBD5E1]">
                          Format de fichier enregistré
                        </label>
                        <select
                          value={settings.recordingFormat || 'mp4'}
                          onChange={(e) =>
                            onUpdate({
                              recordingFormat: e.target.value as StudioSettings['recordingFormat'],
                            })
                          }
                          className="w-full min-h-[38px] rounded-lg border border-[#2C333F] bg-[#0D0F12] px-3 text-xs text-white outline-none focus:border-[#3B82F6]"
                        >
                          {RECORDING_FORMAT_OPTIONS.map((f) => (
                            <option key={f.id} value={f.id}>
                              {f.label}
                            </option>
                          ))}
                        </select>
                      </div>
                      <div>
                        <label className="mb-1 block text-xs text-[#CBD5E1]">
                          Encodeur d’enregistrement
                        </label>
                        <select
                          value={recordingEncoder}
                          onChange={(e) =>
                            onUpdate({
                              recordingEncoder: e.target.value as StudioSettings['recordingEncoder'],
                            })
                          }
                          className="w-full min-h-[38px] rounded-lg border border-[#2C333F] bg-[#0D0F12] px-3 text-xs text-white outline-none focus:border-[#3B82F6]"
                        >
                          {VIDEO_ENCODER_OPTIONS.map((enc) => (
                            <option key={enc.id} value={enc.id}>
                              {enc.label}
                            </option>
                          ))}
                        </select>
                      </div>
                    </div>

                    <div>
                      <div className="mb-1 flex justify-between text-xs">
                        <span className="text-[#CBD5E1]">Débit vidéo d’enregistrement</span>
                        <span className="font-mono text-white">
                          {settings.recordingBitrateKbps || 8000} kbps (~{estimatedMbPerMin(settings.recordingBitrateKbps || 8000)} Mo/min)
                        </span>
                      </div>
                      <input
                        type="range"
                        min={100}
                        max={100000}
                        step={100}
                        value={Math.max(100, Math.min(100000, settings.recordingBitrateKbps || 8000))}
                        onChange={(e) =>
                          onUpdate({
                            recordingQuality: 'high',
                            recordingBitrateKbps: Number(e.target.value),
                          })
                        }
                        className="studio-slider studio-slider-accent w-full"
                      />
                    </div>
                  </div>
                )}

                {advTab === 'audio' && (
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <div>
                      <label className="mb-1 block text-xs text-[#CBD5E1]">
                        Encodeur audio (direct)
                      </label>
                      <select
                        value={audioEncoder}
                        onChange={(e) =>
                          onUpdate({
                            audioEncoder: e.target.value as StudioSettings['audioEncoder'],
                          })
                        }
                        className="w-full min-h-[38px] rounded-lg border border-[#2C333F] bg-[#0D0F12] px-3 text-xs text-white outline-none focus:border-[#3B82F6]"
                      >
                        {AUDIO_ENCODER_OPTIONS.map((a) => (
                          <option key={a.id} value={a.id}>
                            {a.label}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="mb-1 block text-xs text-[#CBD5E1]">
                        Fréquence d’échantillonnage
                      </label>
                      <select
                        value={settings.audioSampleRate || 44100}
                        onChange={(e) =>
                          onUpdate({
                            audioSampleRate: Number(
                              e.target.value
                            ) as StudioSettings['audioSampleRate'],
                          })
                        }
                        className="w-full min-h-[38px] rounded-lg border border-[#2C333F] bg-[#0D0F12] px-3 text-xs text-white outline-none focus:border-[#3B82F6]"
                      >
                        <option value={44100}>44,1 kHz (Recommandé RTMP)</option>
                        <option value={48000}>48 kHz (Broadcast / TV)</option>
                      </select>
                    </div>
                    <div>
                      <label className="mb-1 block text-xs text-[#CBD5E1]">
                        Débit audio streaming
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
                        className="w-full min-h-[38px] rounded-lg border border-[#2C333F] bg-[#0D0F12] px-3 text-xs text-white outline-none focus:border-[#3B82F6]"
                      >
                        <option value={128}>128 kbps</option>
                        <option value={192}>192 kbps (Recommandé)</option>
                        <option value={256}>256 kbps</option>
                        <option value={320}>320 kbps</option>
                      </select>
                    </div>
                    <div>
                      <label className="mb-1 block text-xs text-[#CBD5E1]">
                        Débit audio enregistrement
                      </label>
                      <select
                        value={settings.recordingAudioBitrateKbps || 192}
                        onChange={(e) =>
                          onUpdate({
                            recordingAudioBitrateKbps: Number(
                              e.target.value
                            ) as StudioSettings['recordingAudioBitrateKbps'],
                          })
                        }
                        className="w-full min-h-[38px] rounded-lg border border-[#2C333F] bg-[#0D0F12] px-3 text-xs text-white outline-none focus:border-[#3B82F6]"
                      >
                        <option value={128}>128 kbps</option>
                        <option value={192}>192 kbps (Recommandé)</option>
                        <option value={256}>256 kbps</option>
                        <option value={320}>320 kbps</option>
                      </select>
                    </div>
                  </div>
                )}

                {advTab === 'network' && (
                  <div className="space-y-3">
                    <div
                      className={`rounded-lg border p-3 text-xs ${
                        relayInfo.builtInRelay
                          ? 'border-[#22C55E]/30 bg-[#0D1A12]/70 text-[#86EFAC]'
                          : 'border-amber-500/40 bg-[#1F170B]/80 text-amber-300'
                      }`}
                    >
                      <div className="font-semibold">
                        {!relayInfo.checked
                          ? 'Vérification du moteur FFmpeg intégré…'
                          : relayInfo.builtInRelay
                            ? `Relais FFmpeg intégré prêt${relayInfo.version ? ` (v${relayInfo.version})` : ''}${relayInfo.source === 'bundled' ? ' · autonome' : ''}`
                            : 'Relais FFmpeg intégré indisponible'}
                      </div>
                      {relayInfo.encoders.length > 0 && (
                        <div className="mt-1 font-mono text-[10px] text-[#CBD5E1]">
                          Encodeurs détectés : {relayInfo.encoders.join(', ')}
                        </div>
                      )}
                      {relayInfo.reason && (
                        <div className="mt-1 text-[11px]">{relayInfo.reason}</div>
                      )}
                    </div>

                    <div>
                      <label className="mb-1 block text-xs font-medium text-[#CBD5E1]">
                        Relais WebSocket externe personnalisé (optionnel)
                      </label>
                      <input
                        type="url"
                        value={settings.relayWsUrl}
                        onChange={(e) => onUpdate({ relayWsUrl: e.target.value })}
                        placeholder="Laisser vide pour utiliser le relais intégré"
                        className="min-h-[40px] w-full rounded-lg border border-[#2C333F] bg-[#0D0F12] px-3 font-mono text-xs text-white placeholder:text-[#64748B] outline-none focus:border-[#3B82F6]"
                      />
                    </div>
                  </div>
                )}
              </div>
            )}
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
                max={3000}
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
            <div className="flex items-center justify-between gap-3 rounded-lg border border-[#232830] bg-[#181C22] px-3 py-2 text-xs">
              <span className="text-[#CBD5E1]">
                Changement de scène instantané (sans confirmation)
              </span>
              <span className="shrink-0 font-mono text-[10px] font-semibold text-[#4ADE80]">
                Actif
              </span>
            </div>
          </div>

          {/* Dedicated TV 24/7 & Direct Régie Settings Section */}
          {tvRoomId && (
            <div className="rounded-xl border border-[#3B82F6]/35 bg-[#0F1726] p-3.5 space-y-3 text-xs">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2 font-bold text-white">
                  <Tv className="h-4 w-4 text-[#60A5FA]" />
                  <span>Chaîne TV 24h/24 &amp; Direct Régie</span>
                </div>
                <span
                  className={`rounded px-2 py-0.5 text-[10px] font-bold ${
                    tvOnAir
                      ? 'bg-[#E53935] text-white'
                      : 'bg-[#1E2530] text-[#94A3B8]'
                  }`}
                >
                  {tvOnAir ? 'EN DIRECT' : 'HORS ONDE'}
                </span>
              </div>

              {/* Diagnostic strip */}
              <div className="grid grid-cols-3 gap-2 rounded-lg border border-[#232830] bg-[#0B0F17] p-2.5 text-[10px]">
                <div>
                  <div className="text-[#64748B]">Connexion</div>
                  <div
                    className={`font-semibold ${
                      !tvOnAir
                        ? 'text-[#94A3B8]'
                        : tvWsStatus === 'connected'
                          ? 'text-[#4ADE80]'
                          : 'text-amber-300'
                    }`}
                  >
                    {!tvOnAir
                      ? 'En attente'
                      : tvWsStatus === 'connected'
                        ? 'Connectée'
                        : 'Reconnexion…'}
                  </div>
                </div>
                <div>
                  <div className="text-[#64748B]">Images/s</div>
                  <div className="font-mono font-bold text-[#93C5FD]">
                    {tvOnAir ? `${tvFramesPerSec} ips` : '—'}
                  </div>
                </div>
                <div>
                  <div className="text-[#64748B]">Spectateurs</div>
                  <div className="flex items-center gap-1 font-mono font-bold text-white">
                    <Users className="h-3 w-3 text-[#60A5FA]" />
                    <span>{tvViewers}</span>
                  </div>
                </div>
              </div>

              {tvCaptureError && (
                <div className="flex items-start gap-2 rounded-lg border border-amber-500/40 bg-amber-950/40 px-2.5 py-2 text-[11px] text-amber-200">
                  <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-400" />
                  <span>{tvCaptureError}</span>
                </div>
              )}

              {/* Stream ID & Public Link */}
              <div className="space-y-1.5">
                <div className="flex items-center justify-between text-[11px]">
                  <span className="text-[#CBD5E1]">Identifiant du flux TV</span>
                  {defaultTvRoomId && tvRoomId !== defaultTvRoomId && onUpdateTvStreamId && (
                    <button
                      type="button"
                      onClick={() => {
                        setTvIdDraft(defaultTvRoomId);
                        onUpdateTvStreamId(defaultTvRoomId);
                      }}
                      className="text-[10px] text-[#60A5FA] hover:underline"
                    >
                      Par défaut
                    </button>
                  )}
                </div>
                <div className="flex gap-1.5">
                  <input
                    type="text"
                    value={tvIdDraft}
                    onChange={(e) =>
                      setTvIdDraft(e.target.value.replace(/[^a-zA-Z0-9_-]/g, ''))
                    }
                    maxLength={40}
                    placeholder="ex. majetv-live"
                    className="min-w-0 flex-1 rounded-md border border-[#2C333F] bg-[#0B0F17] px-2.5 py-1.5 font-mono text-[11px] text-white outline-none focus:border-[#3B82F6]"
                  />
                  {onUpdateTvStreamId && (
                    <button
                      type="button"
                      disabled={tvIdDraft.trim().length < 3 || tvIdDraft.trim() === tvRoomId}
                      onClick={() => onUpdateTvStreamId(tvIdDraft.trim())}
                      className="shrink-0 rounded-md bg-[#2563EB] px-3 py-1.5 text-[11px] font-semibold text-white hover:bg-[#1D4ED8] disabled:opacity-40"
                    >
                      Valider
                    </button>
                  )}
                </div>
                <div className="flex flex-wrap gap-1.5">
                  <button
                    type="button"
                    onClick={() => {
                      const url = `${window.location.origin}/?tv=${encodeURIComponent(tvRoomId)}`;
                      void navigator.clipboard?.writeText(url).then(() => {
                        setTvLinkCopied(true);
                        setTimeout(() => setTvLinkCopied(false), 1800);
                      });
                    }}
                    className="inline-flex items-center gap-1 rounded-md border border-[#2C333F] bg-[#161B23] px-2.5 py-1 text-[10px] font-medium text-[#CBD5E1] hover:text-white"
                  >
                    {tvLinkCopied ? (
                      <Check className="h-3 w-3 text-[#4ADE80]" />
                    ) : (
                      <Copy className="h-3 w-3" />
                    )}
                    <span>{tvLinkCopied ? 'Lien copié' : 'Copier le lien TV'}</span>
                  </button>
                  <a
                    href={`${window.location.origin}/?tv=${encodeURIComponent(tvRoomId)}`}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1 rounded-md border border-[#2C333F] bg-[#161B23] px-2.5 py-1 text-[10px] font-medium text-[#CBD5E1] hover:text-white"
                  >
                    <ExternalLink className="h-3 w-3" />
                    <span>Ouvrir la TV</span>
                  </a>
                </div>
              </div>

              {/* Mode & Bitrate presets */}
              {onChangeTvMode && (
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => onChangeTvMode('program')}
                    className={`rounded-lg border px-2.5 py-1.5 text-[11px] font-semibold transition-colors ${
                      tvBroadcastMode === 'program'
                        ? 'border-[#3B82F6] bg-[#3B82F6]/20 text-white'
                        : 'border-[#2C333F] bg-[#0B0F17] text-[#94A3B8] hover:text-white'
                    }`}
                  >
                    Écran Direct (Régie)
                  </button>
                  <button
                    type="button"
                    onClick={() => onChangeTvMode('playlist')}
                    className={`rounded-lg border px-2.5 py-1.5 text-[11px] font-semibold transition-colors ${
                      tvBroadcastMode === 'playlist'
                        ? 'border-[#22C55E] bg-[#22C55E]/15 text-white'
                        : 'border-[#2C333F] bg-[#0B0F17] text-[#94A3B8] hover:text-white'
                    }`}
                  >
                    Programme Vidéo
                  </button>
                </div>
              )}

              {onUpdateTvChannel && (
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-[11px] text-[#94A3B8]">Qualité TV :</span>
                  <div className="flex flex-wrap gap-1">
                    {[
                      { kbps: 800, label: '800k' },
                      { kbps: 1500, label: '1.5M' },
                      { kbps: 3500, label: '3.5M' },
                      { kbps: 8000, label: '8M' },
                    ].map((p) => (
                      <button
                        key={p.kbps}
                        type="button"
                        onClick={() => onUpdateTvChannel({ bitrateKbps: p.kbps })}
                        className={`rounded border px-2 py-0.5 text-[10px] font-mono ${
                          tvBitrateKbps === p.kbps
                            ? 'border-[#3B82F6] bg-[#3B82F6]/25 text-white'
                            : 'border-[#2C333F] bg-[#0B0F17] text-[#94A3B8] hover:text-white'
                        }`}
                      >
                        {p.label}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {onToggleTvAudioToRadio && (
                <label className="flex cursor-pointer items-center justify-between gap-3 rounded-lg border border-[#232830] bg-[#0B0F17] px-3 py-2 text-[11px]">
                  <span className="flex items-center gap-1.5 text-[#CBD5E1]">
                    <Radio className="h-3.5 w-3.5 text-pink-400" />
                    Envoyer le son TV sur la Radio
                  </span>
                  <input
                    type="checkbox"
                    checked={tvAudioToRadio}
                    onChange={(e) => onToggleTvAudioToRadio(e.target.checked)}
                    className="h-4 w-4 accent-pink-500"
                  />
                </label>
              )}

              <div className="flex flex-wrap gap-2 pt-0.5">
                {!tvOnAir ? (
                  onStartTvProgram && (
                    <button
                      type="button"
                      onClick={onStartTvProgram}
                      className="flex flex-1 items-center justify-center gap-1.5 rounded-lg bg-[#2563EB] px-3 py-2 text-[11px] font-bold text-white hover:bg-[#1D4ED8]"
                    >
                      <Monitor className="h-3.5 w-3.5" />
                      <span>Diffuser l’Écran Direct</span>
                    </button>
                  )
                ) : (
                  onStopTv && (
                    <button
                      type="button"
                      onClick={onStopTv}
                      className="flex flex-1 items-center justify-center gap-1.5 rounded-lg bg-[#E53935] px-3 py-2 text-[11px] font-bold text-white hover:bg-[#DC2626]"
                    >
                      <Square className="h-3.5 w-3.5" />
                      <span>Arrêter la TV</span>
                    </button>
                  )
                )}
                {onOpenTvModal && (
                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      onOpenTvModal();
                    }}
                    className="flex items-center justify-center gap-1.5 rounded-lg border border-[#2C333F] bg-[#161B23] px-3 py-2 text-[11px] font-semibold text-[#E2E8F0] hover:text-white"
                  >
                    <Tv className="h-3.5 w-3.5" />
                    <span>Gérer la TV</span>
                  </button>
                )}
              </div>

              <div className="text-[10px] text-[#64748B]">
                Maintien d’écran actif (24h/24) : la régie empêche la mise en veille automatique pendant la diffusion.
              </div>
            </div>
          )}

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
                href={`mailto:${CONTACT_EMAIL}?subject=Support%20JT%20STUDIO%202026`}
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

            <button
              type="button"
              onClick={() => void handlePrepareOffline()}
              disabled={cachingOffline}
              className="flex min-h-[40px] w-full items-center justify-center gap-2 rounded-lg border border-[#16A34A]/40 bg-[#0F1E15] py-2 text-xs font-medium text-[#86EFAC] hover:border-[#22C55E] hover:text-white disabled:opacity-60"
            >
              <DownloadCloud className="h-3.5 w-3.5" />
              {cachingOffline
                ? 'Préparation du mode hors ligne…'
                : 'Préparer le logiciel pour une utilisation hors ligne'}
            </button>
            {offlineMsg && (
              <p className="rounded-md border border-[#16A34A]/30 bg-[#0F1E15]/80 px-3 py-2 text-[11px] text-[#86EFAC]">
                {offlineMsg}
              </p>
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
