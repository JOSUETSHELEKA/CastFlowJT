import React, { useEffect, useState } from 'react';
import QRCode from 'qrcode';
import {
  ArrowDown,
  ArrowUp,
  Check,
  Copy,
  GripVertical,
  Headphones,
  Link2,
  Music,
  Pencil,
  Play,
  Plus,
  Radio,
  SlidersHorizontal,
  Square,
  Trash2,
  Upload,
  Users,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { AudioBusSettings, RadioStreamConfig, RadioTrack } from '../types/studio';

interface RadioModalProps {
  roomId: string;
  defaultRoomId?: string;
  streamConfig?: RadioStreamConfig;
  onUpdateStreamConfig?: (patch: Partial<RadioStreamConfig>) => void;
  isOnAir: boolean;
  wsStatus?: 'connecting' | 'connected' | 'reconnecting' | 'offline';
  audioLevel?: number;
  listenerCount: number;
  stationName: string;
  stationSlogan: string;
  nowPlaying: string;
  tracks: RadioTrack[];
  activeTrackId?: string | null;
  loop?: boolean;
  onToggleLoop?: () => void;
  activeSource?: 'studio' | 'autodj' | 'tv';
  tvOnAir?: boolean;
  tvAudioToRadio?: boolean;
  onToggleTvAudioToRadio?: (enabled: boolean) => void;
  audioBuses?: AudioBusSettings;
  onUpdateAudioBuses?: (patch: Partial<AudioBusSettings>) => void;
  onUpdateStation: (patch: {
    stationName?: string;
    stationSlogan?: string;
    nowPlaying?: string;
  }) => void;
  onAddTracks: (files: FileList) => void;
  onAddTrackLink?: (url: string, title?: string) => void;
  onRemoveTrack: (id: string) => void;
  onMoveTrack?: (id: string, dir: -1 | 1) => void;
  onReorderTrack?: (fromId: string, toId: string) => void;
  onUpdateTrack?: (id: string, patch: { title?: string; artist?: string }) => void;
  onPlayTrackNow?: (id: string) => void;
  onStartRadio: (source: 'studio' | 'autodj' | 'tv') => void;
  onStopRadio: () => void;
  onClose: () => void;
}

const RADIO_STREAM_PRESETS: Array<{
  label: string;
  format: RadioStreamConfig['format'];
  sampleRate: RadioStreamConfig['sampleRate'];
  channels: RadioStreamConfig['channels'];
  bitrateKbps: number;
}> = [
  { label: 'Éco 32k', format: 'mp3', sampleRate: 16000, channels: 1, bitrateKbps: 32 },
  { label: 'Voix 64k', format: 'mp3', sampleRate: 16000, channels: 1, bitrateKbps: 64 },
  { label: 'FM 128k', format: 'mp3', sampleRate: 24000, channels: 1, bitrateKbps: 128 },
  { label: 'HD 192k', format: 'mp3', sampleRate: 44100, channels: 2, bitrateKbps: 192 },
  { label: 'Studio 320k', format: 'mp3', sampleRate: 48000, channels: 2, bitrateKbps: 320 },
  { label: 'WAV 24kHz', format: 'wav', sampleRate: 24000, channels: 1, bitrateKbps: 128 },
];

const RADIO_RATES: RadioStreamConfig['sampleRate'][] = [16000, 24000, 32000, 44100, 48000];
const RADIO_BITRATES = [32, 64, 96, 128, 192, 256, 320];

const getBitrateQualityLabel = (kbps: number): string => {
  if (kbps <= 48) return 'Éco / 3G faible';
  if (kbps <= 80) return 'Voix claire';
  if (kbps <= 128) return 'Standard FM';
  if (kbps <= 192) return 'Haute qualité';
  if (kbps <= 256) return 'Très haute qualité';
  return 'Qualité Studio HD';
};

export const RadioModal: React.FC<RadioModalProps> = ({
  roomId,
  defaultRoomId,
  streamConfig,
  onUpdateStreamConfig,
  isOnAir,
  wsStatus = 'offline',
  audioLevel = 0,
  listenerCount,
  stationName,
  stationSlogan,
  nowPlaying,
  tracks,
  activeTrackId,
  loop = true,
  onToggleLoop,
  activeSource,
  tvOnAir = false,
  tvAudioToRadio = false,
  onToggleTvAudioToRadio,
  audioBuses,
  onUpdateAudioBuses,
  onUpdateStation,
  onAddTracks,
  onAddTrackLink,
  onRemoveTrack,
  onMoveTrack,
  onReorderTrack,
  onUpdateTrack,
  onPlayTrackNow,
  onStartRadio,
  onStopRadio,
  onClose,
}) => {
  const [copied, setCopied] = useState(false);
  const [copiedDirect, setCopiedDirect] = useState<'mp3' | 'wav' | null>(null);
  const [qrDataUrl, setQrDataUrl] = useState('');
  const [mode, setMode] = useState<'studio' | 'autodj' | 'tv'>(
    tvAudioToRadio ? 'tv' : activeSource || 'studio'
  );
  const [slugDraft, setSlugDraft] = useState(streamConfig?.streamId || '');
  const [slugError, setSlugError] = useState('');
  const [outputDevices, setOutputDevices] = useState<MediaDeviceInfo[]>([]);
  const [showLinkForm, setShowLinkForm] = useState(false);
  const [linkUrl, setLinkUrl] = useState('');
  const [linkTitle, setLinkTitle] = useState('');
  const [editingTrackId, setEditingTrackId] = useState<string | null>(null);
  const [editTitle, setEditTitle] = useState('');
  const [editArtist, setEditArtist] = useState('');
  const [dragTrackId, setDragTrackId] = useState<string | null>(null);

  useEffect(() => {
    setSlugDraft(streamConfig?.streamId || '');
  }, [streamConfig?.streamId]);

  useEffect(() => {
    if (!navigator.mediaDevices?.enumerateDevices) return;
    void navigator.mediaDevices
      .enumerateDevices()
      .then((list) => setOutputDevices(list.filter((d) => d.kind === 'audiooutput')))
      .catch(() => {});
  }, []);

  const listenUrl = `${window.location.origin}/?radio=${encodeURIComponent(roomId)}`;
  const directMp3Url = `${window.location.origin}/api/radio/stream/${encodeURIComponent(roomId)}.mp3`;
  const directWavUrl = `${window.location.origin}/api/radio/stream/${encodeURIComponent(roomId)}.wav`;

  const applySlug = () => {
    const cleaned = slugDraft.trim();
    if (cleaned === '') {
      setSlugError('');
      onUpdateStreamConfig?.({ streamId: '' });
      return;
    }
    if (!/^[A-Za-z0-9_-]{6,32}$/.test(cleaned)) {
      setSlugError('Utilisez 6 à 32 caractères (lettres, chiffres, - ou _).');
      return;
    }
    setSlugError('');
    onUpdateStreamConfig?.({ streamId: cleaned });
  };

  const handleCopyDirect = (fmt: 'mp3' | 'wav') => {
    const url = fmt === 'mp3' ? directMp3Url : directWavUrl;
    void navigator.clipboard?.writeText(url).then(() => {
      setCopiedDirect(fmt);
      setTimeout(() => setCopiedDirect(null), 1800);
    });
  };

  useEffect(() => {
    void QRCode.toDataURL(listenUrl, { width: 180, margin: 1 })
      .then(setQrDataUrl)
      .catch(() => {});
  }, [listenUrl]);

  const handleCopy = () => {
    void navigator.clipboard?.writeText(listenUrl).then(() => {
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    });
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-3 sm:p-5 backdrop-blur-sm">
      <div className="flex max-h-[92vh] w-full max-w-4xl flex-col overflow-hidden rounded-xl border border-[#2C333F] bg-[#11151B] shadow-2xl">
        <div className="flex items-center justify-between border-b border-[#232830] bg-[#141921] px-5 py-3.5">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-pink-500/20 text-pink-400">
              <Radio className="h-5 w-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h2 className="text-sm sm:text-base font-bold text-white">
                  Ma Web Radio 24h/24 — JT STUDIO 2026
                </h2>
                {isOnAir && (
                  <span className="rounded bg-[#E53935] px-2 py-0.5 text-[10px] font-bold text-white animate-pulse">
                    EN ONDE
                  </span>
                )}
              </div>
              <p className="text-xs text-[#94A3B8]">
                Diffusez votre son en continu sur Internet (compatible PC, Android &amp; iPhone)
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="flex h-8 w-8 items-center justify-center rounded-lg border border-[#2C333F] bg-[#1A1E24] text-[#94A3B8] hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="grid flex-1 grid-cols-1 gap-4 overflow-y-auto p-4 sm:p-5 md:grid-cols-2">
          {/* Broadcast Controls */}
          <div className="space-y-4">
            <div className="rounded-xl border border-[#262B34] bg-[#161B23] p-4 space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold uppercase tracking-wide text-[#94A3B8]">
                  Identité de la station
                </span>
                <span className="inline-flex items-center gap-1 rounded bg-[#0D1015] px-2 py-0.5 text-[11px] font-semibold text-[#60A5FA]">
                  <Users className="h-3 w-3" /> {listenerCount} auditeur{listenerCount > 1 ? 's' : ''}
                </span>
              </div>
              <input
                type="text"
                value={stationName}
                onChange={(e) => onUpdateStation({ stationName: e.target.value })}
                placeholder="Nom de votre radio"
                className="w-full rounded-lg border border-[#2C333F] bg-[#0D1015] px-3 py-2 text-xs text-white outline-none focus:border-pink-400"
              />
              <input
                type="text"
                value={stationSlogan}
                onChange={(e) => onUpdateStation({ stationSlogan: e.target.value })}
                placeholder="Slogan / Fréquence web"
                className="w-full rounded-lg border border-[#2C333F] bg-[#0D1015] px-3 py-2 text-xs text-white outline-none"
              />
              <input
                type="text"
                value={nowPlaying}
                onChange={(e) => onUpdateStation({ nowPlaying: e.target.value })}
                placeholder="Titre / Émission en cours"
                className="w-full rounded-lg border border-[#2C333F] bg-[#0D1015] px-3 py-2 text-xs text-white outline-none"
              />
            </div>

            <div className="rounded-xl border border-[#262B34] bg-[#161B23] p-4 space-y-3">
              <div className="text-xs font-bold uppercase tracking-wide text-[#94A3B8]">
                Source d’émission 24h/24
              </div>
              <div className="grid grid-cols-3 gap-2">
                <button
                  type="button"
                  onClick={() => setMode('studio')}
                  className={`rounded-lg border p-2.5 text-left text-xs transition-colors ${
                    mode === 'studio'
                      ? 'border-pink-500 bg-pink-500/15 text-white'
                      : 'border-[#2C333F] bg-[#11151B] text-[#94A3B8]'
                  }`}
                >
                  <div className="font-bold">Studio Live</div>
                  <div className="mt-0.5 text-[10px] opacity-80">Micro + mixeur</div>
                </button>
                <button
                  type="button"
                  onClick={() => setMode('autodj')}
                  className={`rounded-lg border p-2.5 text-left text-xs transition-colors ${
                    mode === 'autodj'
                      ? 'border-pink-500 bg-pink-500/15 text-white'
                      : 'border-[#2C333F] bg-[#11151B] text-[#94A3B8]'
                  }`}
                >
                  <div className="font-bold">Auto-DJ</div>
                  <div className="mt-0.5 text-[10px] opacity-80">{tracks.length} pistes</div>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setMode('tv');
                    onToggleTvAudioToRadio?.(true);
                  }}
                  className={`rounded-lg border p-2.5 text-left text-xs transition-colors ${
                    mode === 'tv' || tvAudioToRadio
                      ? 'border-[#3B82F6] bg-[#3B82F6]/20 text-white'
                      : 'border-[#2C333F] bg-[#11151B] text-[#94A3B8] hover:text-white'
                  }`}
                >
                  <div className="font-bold">Son de la TV</div>
                  <div className="mt-0.5 text-[10px] opacity-80">
                    {tvOnAir ? 'TV en direct' : 'Relais auto'}
                  </div>
                </button>
              </div>

              {onToggleTvAudioToRadio && (
                <label className="flex cursor-pointer items-center justify-between gap-3 rounded-lg border border-[#2C333F] bg-[#0D1015] px-3 py-2.5 text-xs">
                  <div>
                    <div className="font-semibold text-white">
                      Passer le son de la TV sur la Radio
                    </div>
                    <div className="text-[10px] text-[#94A3B8]">
                      Active automatiquement le flux audio TV (Régie Direct ou Programme Vidéo)
                    </div>
                  </div>
                  <input
                    type="checkbox"
                    checked={tvAudioToRadio}
                    onChange={(e) => {
                      const next = e.target.checked;
                      setMode(next ? 'tv' : 'studio');
                      onToggleTvAudioToRadio(next);
                    }}
                    className="h-4 w-4 shrink-0 accent-[#3B82F6]"
                  />
                </label>
              )}

              {isOnAir && (
                <div className="space-y-1.5 rounded-lg border border-pink-500/25 bg-[#0D1015] p-2.5">
                  <div className="flex items-center justify-between text-[10px]">
                    <span className="flex items-center gap-1.5 font-semibold text-pink-300">
                      <span
                        className={`h-2 w-2 rounded-full ${
                          wsStatus === 'connected'
                            ? 'bg-[#22C55E]'
                            : wsStatus === 'reconnecting' || wsStatus === 'connecting'
                              ? 'bg-amber-400 animate-pulse'
                              : 'bg-[#EF4444]'
                        }`}
                      />
                      {wsStatus === 'connected'
                        ? 'Flux transmis au serveur'
                        : wsStatus === 'reconnecting'
                          ? 'Reconnexion au relais...'
                          : wsStatus === 'connecting'
                            ? 'Connexion en cours...'
                            : 'Signal interrompu'}
                    </span>
                    <span className="font-mono text-[#CBD5E1]">
                      {Math.round(audioLevel * 100)}%
                    </span>
                  </div>
                  <div className="h-2.5 w-full overflow-hidden rounded-full bg-[#1C222C]">
                    <div
                      className="h-full rounded-full bg-gradient-to-r from-[#22C55E] via-[#FACC15] to-[#EC4899] transition-all duration-100"
                      style={{ width: `${Math.min(100, Math.round(audioLevel * 100))}%` }}
                    />
                  </div>
                  {audioLevel < 0.02 && (
                    <p className="text-[10px] text-amber-300">
                      Aucun son détecté : activez votre micro, lancez un média ou utilisez le mode Auto-DJ.
                    </p>
                  )}
                </div>
              )}

              {audioBuses && onUpdateAudioBuses && (
                <div className="space-y-2.5 rounded-lg border border-[#2C333F] bg-[#0D1015] p-3">
                  <div className="flex items-center justify-between text-[10px] font-bold uppercase tracking-wide text-[#94A3B8]">
                    <span>Gestion du son Radio (séparé)</span>
                    <span className="font-normal normal-case text-[#64748B]">0–200%</span>
                  </div>
                  <div className="space-y-1">
                    <div className="flex items-center justify-between text-[11px]">
                      <span className="flex items-center gap-1.5 text-pink-200 font-medium">
                        <Radio className="h-3.5 w-3.5 text-pink-400" />
                        Sortie Auditeurs
                      </span>
                      <div className="flex items-center gap-1.5">
                        <span className="w-10 text-right font-mono text-[10px] text-[#CBD5E1]">
                          {audioBuses.radioOutMuted ? '0%' : `${Math.round(audioBuses.radioOutGain * 100)}%`}
                        </span>
                        <button
                          type="button"
                          onClick={() => onUpdateAudioBuses({ radioOutMuted: !audioBuses.radioOutMuted })}
                          className={`rounded p-1 ${audioBuses.radioOutMuted ? 'bg-[#E53935]/20 text-[#F87171]' : 'text-[#94A3B8] hover:text-white'}`}
                          title={audioBuses.radioOutMuted ? 'Réactiver sortie auditeurs' : 'Couper sortie auditeurs'}
                        >
                          {audioBuses.radioOutMuted ? <VolumeX className="h-3.5 w-3.5" /> : <Volume2 className="h-3.5 w-3.5" />}
                        </button>
                      </div>
                    </div>
                    <input
                      type="range"
                      min={0}
                      max={2}
                      step={0.05}
                      value={audioBuses.radioOutMuted ? 0 : audioBuses.radioOutGain}
                      onChange={(e) => {
                        const v = parseFloat(e.target.value);
                        onUpdateAudioBuses({ radioOutGain: v, radioOutMuted: v === 0 });
                      }}
                      className="studio-slider w-full"
                    />
                  </div>
                  <div className="space-y-1">
                    <div className="flex items-center justify-between text-[11px]">
                      <span className="flex items-center gap-1.5 text-amber-200 font-medium">
                        <Headphones className="h-3.5 w-3.5 text-amber-400" />
                        {mode === 'autodj' ? 'Écoute locale Auto-DJ' : 'Écoute locale (Casque)'}
                      </span>
                      <div className="flex items-center gap-1.5">
                        <span className="w-10 text-right font-mono text-[10px] text-[#CBD5E1]">
                          {(mode === 'autodj' ? audioBuses.radioMonitorMuted : audioBuses.monitorMuted)
                            ? '0%'
                            : `${Math.round((mode === 'autodj' ? audioBuses.radioMonitorGain : audioBuses.monitorGain) * 100)}%`}
                        </span>
                        <button
                          type="button"
                          onClick={() =>
                            mode === 'autodj'
                              ? onUpdateAudioBuses({ radioMonitorMuted: !audioBuses.radioMonitorMuted })
                              : onUpdateAudioBuses({ monitorMuted: !audioBuses.monitorMuted })
                          }
                          className={`rounded p-1 ${(mode === 'autodj' ? audioBuses.radioMonitorMuted : audioBuses.monitorMuted) ? 'bg-[#E53935]/20 text-[#F87171]' : 'text-[#94A3B8] hover:text-white'}`}
                          title="Couper / réactiver l’écoute locale"
                        >
                          {(mode === 'autodj' ? audioBuses.radioMonitorMuted : audioBuses.monitorMuted) ? (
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
                        mode === 'autodj'
                          ? audioBuses.radioMonitorMuted
                            ? 0
                            : audioBuses.radioMonitorGain
                          : audioBuses.monitorMuted
                            ? 0
                            : audioBuses.monitorGain
                      }
                      onChange={(e) => {
                        const v = parseFloat(e.target.value);
                        if (mode === 'autodj') {
                          onUpdateAudioBuses({ radioMonitorGain: v, radioMonitorMuted: v === 0 });
                        } else {
                          onUpdateAudioBuses({ monitorGain: v, monitorMuted: v === 0 });
                        }
                      }}
                      className="studio-slider w-full"
                    />
                  </div>
                  <p className="text-[10px] text-[#64748B]">
                    Baissez ou coupez votre écoute locale sans diminuer le son envoyé aux auditeurs.
                  </p>
                </div>
              )}

              {!isOnAir ? (
                <button
                  type="button"
                  onClick={() => onStartRadio(mode)}
                  className="flex w-full items-center justify-center gap-2 rounded-lg bg-pink-600 py-2.5 text-sm font-bold text-white hover:bg-pink-500"
                >
                  <Radio className="h-4 w-4" />
                  <span>Mettre la radio EN ONDE (24h/24)</span>
                </button>
              ) : (
                <button
                  type="button"
                  onClick={onStopRadio}
                  className="flex w-full items-center justify-center gap-2 rounded-lg bg-[#E53935] py-2.5 text-sm font-bold text-white hover:bg-[#DC2626]"
                >
                  <Square className="h-4 w-4" />
                  <span>Arrêter la radio en ligne</span>
                </button>
              )}
            </div>
          </div>

          {/* Invite Link + Auto-DJ Playlist */}
          <div className="space-y-4">
            <div className="rounded-xl border border-pink-500/30 bg-[#19111B] p-4 space-y-3">
              <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wide text-pink-300">
                <Headphones className="h-4 w-4" />
                <span>Inviter des auditeurs en ligne</span>
              </div>
              <div className="flex items-center gap-3">
                {qrDataUrl && (
                  <img
                    src={qrDataUrl}
                    alt="QR Code Radio"
                    className="h-24 w-24 shrink-0 rounded-lg bg-white p-1"
                  />
                )}
                <div className="min-w-0 flex-1 space-y-2">
                  <div className="truncate rounded border border-[#2C333F] bg-[#0D1015] px-2.5 py-2 font-mono text-[11px] text-[#E2E8F0]">
                    {listenUrl}
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={handleCopy}
                      className="flex items-center gap-1.5 rounded-lg bg-pink-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-pink-500"
                    >
                      {copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                      <span>{copied ? 'Copié !' : 'Copier le lien'}</span>
                    </button>
                    <a
                      href={listenUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="flex items-center gap-1.5 rounded-lg border border-[#2C333F] bg-[#1A1E24] px-3 py-1.5 text-xs font-medium text-[#E2E8F0] hover:text-white"
                    >
                      <Headphones className="h-3.5 w-3.5" />
                      <span>Écouter</span>
                    </a>
                  </div>
                </div>
              </div>
            </div>

            {streamConfig && onUpdateStreamConfig && (
              <div className="rounded-xl border border-[#262B34] bg-[#161B23] p-4 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <span className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wide text-[#94A3B8]">
                    <SlidersHorizontal className="h-3.5 w-3.5 text-pink-400" />
                    <span>Flux de sortie Radio</span>
                  </span>
                  <span className="font-mono text-[10px] font-semibold text-pink-300">
                    {streamConfig.format.toUpperCase()} · {streamConfig.sampleRate / 1000} kHz ·{' '}
                    {streamConfig.channels === 2 ? 'Stéréo' : 'Mono'}
                    {streamConfig.format === 'mp3' ? ` · ${streamConfig.bitrateKbps} kbps` : ''}
                  </span>
                </div>

                {/* Quick presets */}
                <div className="flex flex-wrap gap-1.5">
                  {RADIO_STREAM_PRESETS.map((p) => {
                    const active =
                      streamConfig.format === p.format &&
                      streamConfig.sampleRate === p.sampleRate &&
                      streamConfig.channels === p.channels &&
                      (p.format === 'wav' || streamConfig.bitrateKbps === p.bitrateKbps);
                    return (
                      <button
                        key={p.label}
                        type="button"
                        onClick={() =>
                          onUpdateStreamConfig({
                            format: p.format,
                            sampleRate: p.sampleRate,
                            channels: p.channels,
                            bitrateKbps: p.bitrateKbps,
                          })
                        }
                        className={`rounded-md border px-2 py-1 text-[10px] font-semibold transition-colors ${
                          active
                            ? 'border-pink-500 bg-pink-500/20 text-white'
                            : 'border-[#2C333F] bg-[#11151B] text-[#94A3B8] hover:text-white'
                        }`}
                      >
                        {p.label}
                      </button>
                    );
                  })}
                </div>

                {/* Format + Channels */}
                <div className="grid grid-cols-2 gap-2">
                  <div className="space-y-1">
                    <div className="text-[10px] font-semibold text-[#94A3B8]">Format du flux</div>
                    <div className="grid grid-cols-2 gap-1">
                      {(['mp3', 'wav'] as const).map((fmt) => (
                        <button
                          key={fmt}
                          type="button"
                          onClick={() => onUpdateStreamConfig({ format: fmt })}
                          className={`rounded-md border py-1.5 text-[11px] font-bold uppercase ${
                            streamConfig.format === fmt
                              ? 'border-pink-500 bg-pink-500/20 text-white'
                              : 'border-[#2C333F] bg-[#0D1015] text-[#94A3B8] hover:text-white'
                          }`}
                        >
                          {fmt}
                        </button>
                      ))}
                    </div>
                  </div>
                  <div className="space-y-1">
                    <div className="text-[10px] font-semibold text-[#94A3B8]">Canaux</div>
                    <div className="grid grid-cols-2 gap-1">
                      {([1, 2] as const).map((ch) => (
                        <button
                          key={ch}
                          type="button"
                          onClick={() => onUpdateStreamConfig({ channels: ch })}
                          className={`rounded-md border py-1.5 text-[11px] font-bold ${
                            streamConfig.channels === ch
                              ? 'border-pink-500 bg-pink-500/20 text-white'
                              : 'border-[#2C333F] bg-[#0D1015] text-[#94A3B8] hover:text-white'
                          }`}
                        >
                          {ch === 1 ? 'Mono' : 'Stéréo'}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>

                {/* Sample Rate + Bitrate Quality Slider */}
                <div className="space-y-2 rounded-lg border border-[#2C333F] bg-[#0D1015] p-2.5">
                  <div className="flex items-center justify-between text-[10px]">
                    <span className="font-semibold text-[#CBD5E1]">
                      Qualité du débit ({streamConfig.format === 'mp3' ? 'MP3' : 'PCM WAV'})
                    </span>
                    <span className="font-mono font-bold text-pink-300">
                      {streamConfig.format === 'mp3'
                        ? `${streamConfig.bitrateKbps} kbps · ${getBitrateQualityLabel(streamConfig.bitrateKbps)}`
                        : `${Math.round((streamConfig.sampleRate * streamConfig.channels * 16) / 1000)} kbps (Sans perte)`}
                    </span>
                  </div>
                  {streamConfig.format === 'mp3' ? (
                    <>
                      <input
                        type="range"
                        min={32}
                        max={320}
                        step={16}
                        value={Math.max(32, Math.min(320, streamConfig.bitrateKbps))}
                        onChange={(e) =>
                          onUpdateStreamConfig({ bitrateKbps: Number(e.target.value) })
                        }
                        className="studio-slider w-full"
                      />
                      <div className="flex flex-wrap gap-1">
                        {RADIO_BITRATES.map((b) => (
                          <button
                            key={b}
                            type="button"
                            onClick={() => onUpdateStreamConfig({ bitrateKbps: b })}
                            className={`rounded border px-1.5 py-0.5 font-mono text-[9px] font-semibold ${
                              streamConfig.bitrateKbps === b
                                ? 'border-pink-500 bg-pink-500/20 text-white'
                                : 'border-[#2C333F] bg-[#161B23] text-[#94A3B8] hover:text-white'
                            }`}
                          >
                            {b}k
                          </button>
                        ))}
                      </div>
                    </>
                  ) : (
                    <div className="flex items-center justify-between gap-2 text-[10px] text-[#94A3B8]">
                      <span>Passez en MP3 pour réduire jusqu’à 32 kbps (3G/mobile).</span>
                      <button
                        type="button"
                        onClick={() => onUpdateStreamConfig({ format: 'mp3', bitrateKbps: 96 })}
                        className="shrink-0 rounded bg-pink-600/25 px-2 py-0.5 font-semibold text-pink-200 hover:bg-pink-600/40"
                      >
                        Activer MP3
                      </button>
                    </div>
                  )}
                </div>

                <label className="block space-y-1">
                  <span className="text-[10px] font-semibold text-[#94A3B8]">
                    Fréquence d’échantillonnage
                  </span>
                  <select
                    value={streamConfig.sampleRate}
                    onChange={(e) =>
                      onUpdateStreamConfig({
                        sampleRate: Number(e.target.value) as RadioStreamConfig['sampleRate'],
                      })
                    }
                    className="w-full rounded-md border border-[#2C333F] bg-[#0D1015] px-2 py-1.5 text-[11px] text-white outline-none focus:border-pink-400"
                  >
                    {RADIO_RATES.map((r) => (
                      <option key={r} value={r}>
                        {r === 44100 ? '44.1 kHz (CD)' : r === 48000 ? '48 kHz (Studio)' : `${r / 1000} kHz`}
                      </option>
                    ))}
                  </select>
                </label>

                {/* Custom output slug */}
                <div className="space-y-1">
                  <div className="flex items-center justify-between text-[10px]">
                    <span className="font-semibold text-[#94A3B8]">Identifiant du flux (URL)</span>
                    {streamConfig.streamId && defaultRoomId && (
                      <button
                        type="button"
                        onClick={() => {
                          setSlugDraft('');
                          setSlugError('');
                          onUpdateStreamConfig({ streamId: '' });
                        }}
                        className="text-pink-300 hover:underline"
                      >
                        Réinitialiser
                      </button>
                    )}
                  </div>
                  <div className="flex gap-1.5">
                    <input
                      type="text"
                      value={slugDraft}
                      onChange={(e) => {
                        setSlugDraft(e.target.value);
                        if (slugError) setSlugError('');
                      }}
                      placeholder={defaultRoomId || roomId}
                      className="min-w-0 flex-1 rounded-md border border-[#2C333F] bg-[#0D1015] px-2.5 py-1.5 font-mono text-[11px] text-white outline-none focus:border-pink-400"
                    />
                    <button
                      type="button"
                      onClick={applySlug}
                      className="shrink-0 rounded-md bg-pink-600 px-3 py-1.5 text-[11px] font-bold text-white hover:bg-pink-500"
                    >
                      Appliquer
                    </button>
                  </div>
                  {slugError && <p className="text-[10px] text-[#FCA5A5]">{slugError}</p>}
                </div>

                {/* Direct stream URLs for VLC / external players */}
                <div className="grid grid-cols-2 gap-1.5">
                  <button
                    type="button"
                    onClick={() => handleCopyDirect('mp3')}
                    className="flex items-center justify-center gap-1 rounded-md border border-[#2C333F] bg-[#0D1015] px-2 py-1.5 text-[10px] font-semibold text-[#E2E8F0] hover:border-pink-400/60"
                  >
                    {copiedDirect === 'mp3' ? <Check className="h-3 w-3 text-[#4ADE80]" /> : <Copy className="h-3 w-3" />}
                    <span>{copiedDirect === 'mp3' ? 'URL MP3 copiée' : 'Copier flux MP3'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => handleCopyDirect('wav')}
                    className="flex items-center justify-center gap-1 rounded-md border border-[#2C333F] bg-[#0D1015] px-2 py-1.5 text-[10px] font-semibold text-[#E2E8F0] hover:border-pink-400/60"
                  >
                    {copiedDirect === 'wav' ? <Check className="h-3 w-3 text-[#4ADE80]" /> : <Copy className="h-3 w-3" />}
                    <span>{copiedDirect === 'wav' ? 'URL WAV copiée' : 'Copier flux WAV'}</span>
                  </button>
                </div>

                {/* Local output device (when browser supports audiooutput selection) */}
                {outputDevices.length > 0 && (
                  <label className="block space-y-1">
                    <span className="text-[10px] font-semibold text-[#94A3B8]">
                      Sortie casque locale (Auto-DJ)
                    </span>
                    <select
                      value={streamConfig.outputDeviceId || ''}
                      onChange={(e) => onUpdateStreamConfig({ outputDeviceId: e.target.value })}
                      className="w-full rounded-md border border-[#2C333F] bg-[#0D1015] px-2 py-1.5 text-[11px] text-white outline-none focus:border-pink-400"
                    >
                      <option value="">Sortie audio par défaut</option>
                      {outputDevices.map((d, i) => (
                        <option key={d.deviceId || i} value={d.deviceId}>
                          {d.label || `Sortie audio ${i + 1}`}
                        </option>
                      ))}
                    </select>
                  </label>
                )}
              </div>
            )}

            <div className="rounded-xl border border-[#262B34] bg-[#161B23] p-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wide text-[#94A3B8]">
                  <Music className="h-3.5 w-3.5 text-pink-400" />
                  <span>Programme Auto-DJ ({tracks.length})</span>
                </span>
                <div className="flex flex-wrap items-center gap-1.5">
                  {onToggleLoop && (
                    <button
                      type="button"
                      onClick={onToggleLoop}
                      className={`rounded border px-2 py-1 text-[10px] font-semibold transition-colors ${
                        loop
                          ? 'border-pink-500/50 bg-pink-500/20 text-pink-200'
                          : 'border-[#2C333F] bg-[#11151B] text-[#94A3B8]'
                      }`}
                    >
                      Boucle : {loop ? 'ON' : 'OFF'}
                    </button>
                  )}
                  {onAddTrackLink && (
                    <button
                      type="button"
                      onClick={() => setShowLinkForm((v) => !v)}
                      className="flex items-center gap-1 rounded-lg border border-[#2C333F] bg-[#1A1E24] px-2 py-1 text-[11px] font-semibold text-[#CBD5E1] hover:text-white"
                      title="Ajouter un lien audio (URL)"
                    >
                      <Link2 className="h-3 w-3" />
                      <span>Lien</span>
                    </button>
                  )}
                  <label className="flex cursor-pointer items-center gap-1 rounded-lg bg-pink-600 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-pink-500">
                    <Upload className="h-3 w-3" />
                    <span>Ajouter MP3</span>
                    <input
                      type="file"
                      accept="audio/*"
                      multiple
                      className="hidden"
                      onChange={(e) => {
                        if (e.target.files?.length) onAddTracks(e.target.files);
                        e.target.value = '';
                      }}
                    />
                  </label>
                </div>
              </div>

              {showLinkForm && onAddTrackLink && (
                <div className="space-y-1.5 rounded-lg border border-pink-500/30 bg-[#0D1015] p-2.5">
                  <input
                    type="url"
                    value={linkUrl}
                    onChange={(e) => setLinkUrl(e.target.value)}
                    placeholder="https://.../cantique.mp3 ou lien YouTube"
                    className="w-full rounded border border-[#2C333F] bg-[#161B23] px-2.5 py-1.5 text-[11px] text-white outline-none focus:border-pink-400"
                  />
                  <div className="flex gap-1.5">
                    <input
                      type="text"
                      value={linkTitle}
                      onChange={(e) => setLinkTitle(e.target.value)}
                      placeholder="Titre affiché (optionnel)"
                      className="min-w-0 flex-1 rounded border border-[#2C333F] bg-[#161B23] px-2.5 py-1 text-[11px] text-white outline-none"
                    />
                    <button
                      type="button"
                      onClick={() => {
                        if (!linkUrl.trim()) return;
                        onAddTrackLink(linkUrl, linkTitle);
                        setLinkUrl('');
                        setLinkTitle('');
                        setShowLinkForm(false);
                      }}
                      className="shrink-0 rounded bg-pink-600 px-3 py-1 text-[11px] font-bold text-white hover:bg-pink-500"
                    >
                      Ajouter
                    </button>
                  </div>
                </div>
              )}

              {tracks.length === 0 ? (
                <div className="rounded-lg border border-dashed border-[#2C333F] p-5 text-center text-[11px] text-[#64748B]">
                  Ajoutez vos chants, prédications, jingles ou liens audio : tout est enregistré automatiquement même après fermeture du logiciel.
                </div>
              ) : (
                <div className="max-h-[240px] space-y-1.5 overflow-y-auto pr-1">
                  {tracks.map((tr, idx) => {
                    const isCurrent = tr.id === activeTrackId;
                    const isEditing = editingTrackId === tr.id;
                    return (
                      <div
                        key={tr.id}
                        draggable={!isEditing && Boolean(onReorderTrack)}
                        onDragStart={() => setDragTrackId(tr.id)}
                        onDragOver={(e) => {
                          if (dragTrackId && dragTrackId !== tr.id) e.preventDefault();
                        }}
                        onDrop={() => {
                          if (dragTrackId && dragTrackId !== tr.id) {
                            onReorderTrack?.(dragTrackId, tr.id);
                          }
                          setDragTrackId(null);
                        }}
                        onDragEnd={() => setDragTrackId(null)}
                        className={`rounded-md border px-2 py-1.5 text-xs transition-colors ${
                          isCurrent
                            ? 'border-pink-500/70 bg-pink-500/15 text-white'
                            : dragTrackId === tr.id
                              ? 'border-pink-400/50 bg-[#1B222C] opacity-60'
                              : 'border-[#232830] bg-[#0D1015] text-[#CBD5E1]'
                        }`}
                      >
                        {isEditing ? (
                          <div className="space-y-1.5">
                            <input
                              type="text"
                              value={editTitle}
                              onChange={(e) => setEditTitle(e.target.value)}
                              placeholder="Titre de la piste"
                              className="w-full rounded border border-pink-500/50 bg-[#161B23] px-2 py-1 text-[11px] text-white outline-none"
                              autoFocus
                            />
                            <div className="flex gap-1.5">
                              <input
                                type="text"
                                value={editArtist}
                                onChange={(e) => setEditArtist(e.target.value)}
                                placeholder="Artiste / Émission"
                                className="min-w-0 flex-1 rounded border border-[#2C333F] bg-[#161B23] px-2 py-1 text-[11px] text-white outline-none"
                              />
                              <button
                                type="button"
                                onClick={() => {
                                  if (editTitle.trim()) {
                                    onUpdateTrack?.(tr.id, {
                                      title: editTitle.trim(),
                                      artist: editArtist.trim() || tr.artist,
                                    });
                                  }
                                  setEditingTrackId(null);
                                }}
                                className="rounded bg-pink-600 px-2.5 py-1 text-[10px] font-bold text-white"
                              >
                                OK
                              </button>
                              <button
                                type="button"
                                onClick={() => setEditingTrackId(null)}
                                className="rounded bg-[#1E2530] px-2 py-1 text-[10px] text-[#94A3B8]"
                              >
                                Annuler
                              </button>
                            </div>
                          </div>
                        ) : (
                          <div className="flex items-center justify-between gap-1.5">
                            <div className="flex min-w-0 items-center gap-1.5">
                              <GripVertical className="h-3.5 w-3.5 shrink-0 cursor-grab text-[#475569]" />
                              <span className="font-mono text-[10px] font-bold text-[#64748B]">
                                #{idx + 1}
                              </span>
                              <div className="min-w-0">
                                <div className="truncate font-medium text-white">{tr.title}</div>
                                <div className="flex items-center gap-1.5 truncate text-[10px] text-[#64748B]">
                                  <span>{tr.artist}</span>
                                  <span>·</span>
                                  <span className={tr.externalUrl ? 'text-sky-400' : 'text-emerald-400'}>
                                    {tr.externalUrl ? 'Lien URL' : 'Sauvegardé'}
                                  </span>
                                  {isCurrent && isOnAir && activeSource === 'autodj' && (
                                    <span className="font-bold text-pink-400">EN ONDE</span>
                                  )}
                                </div>
                              </div>
                            </div>
                            <div className="flex shrink-0 items-center gap-0.5">
                              {onPlayTrackNow && (
                                <button
                                  type="button"
                                  onClick={() => onPlayTrackNow(tr.id)}
                                  className="flex h-6 w-6 items-center justify-center rounded bg-pink-500/20 text-pink-300 hover:bg-pink-500/35"
                                  title="Lire maintenant"
                                >
                                  <Play className="h-3 w-3" />
                                </button>
                              )}
                              {onUpdateTrack && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    setEditingTrackId(tr.id);
                                    setEditTitle(tr.title);
                                    setEditArtist(tr.artist);
                                  }}
                                  className="flex h-6 w-6 items-center justify-center rounded bg-[#1A2029] text-[#94A3B8] hover:text-white"
                                  title="Modifier le titre / artiste"
                                >
                                  <Pencil className="h-3 w-3" />
                                </button>
                              )}
                              {onMoveTrack && (
                                <>
                                  <button
                                    type="button"
                                    disabled={idx === 0}
                                    onClick={() => onMoveTrack(tr.id, -1)}
                                    className="flex h-6 w-6 items-center justify-center rounded bg-[#1A2029] text-[#94A3B8] hover:text-white disabled:opacity-30"
                                    title="Monter"
                                  >
                                    <ArrowUp className="h-3 w-3" />
                                  </button>
                                  <button
                                    type="button"
                                    disabled={idx === tracks.length - 1}
                                    onClick={() => onMoveTrack(tr.id, 1)}
                                    className="flex h-6 w-6 items-center justify-center rounded bg-[#1A2029] text-[#94A3B8] hover:text-white disabled:opacity-30"
                                    title="Descendre"
                                  >
                                    <ArrowDown className="h-3 w-3" />
                                  </button>
                                </>
                              )}
                              <button
                                type="button"
                                onClick={() => onRemoveTrack(tr.id)}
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
              <div className="flex items-center gap-1.5 text-[10px] text-[#64748B]">
                <Plus className="h-3 w-3" />
                <span>Glissez-déposez ou utilisez ↑/↓ pour changer l’ordre. Sauvegarde locale automatique.</span>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
