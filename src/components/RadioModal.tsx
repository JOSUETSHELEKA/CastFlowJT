import React, { useEffect, useState } from 'react';
import QRCode from 'qrcode';
import {
  Check,
  Copy,
  Headphones,
  Music,
  Plus,
  Radio,
  Square,
  Trash2,
  Upload,
  Users,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { AudioBusSettings, RadioTrack } from '../types/studio';

interface RadioModalProps {
  roomId: string;
  isOnAir: boolean;
  wsStatus?: 'connecting' | 'connected' | 'reconnecting' | 'offline';
  audioLevel?: number;
  listenerCount: number;
  stationName: string;
  stationSlogan: string;
  nowPlaying: string;
  tracks: RadioTrack[];
  audioBuses?: AudioBusSettings;
  onUpdateAudioBuses?: (patch: Partial<AudioBusSettings>) => void;
  onUpdateStation: (patch: {
    stationName?: string;
    stationSlogan?: string;
    nowPlaying?: string;
  }) => void;
  onAddTracks: (files: FileList) => void;
  onRemoveTrack: (id: string) => void;
  onStartRadio: (source: 'studio' | 'autodj') => void;
  onStopRadio: () => void;
  onClose: () => void;
}

export const RadioModal: React.FC<RadioModalProps> = ({
  roomId,
  isOnAir,
  wsStatus = 'offline',
  audioLevel = 0,
  listenerCount,
  stationName,
  stationSlogan,
  nowPlaying,
  tracks,
  audioBuses,
  onUpdateAudioBuses,
  onUpdateStation,
  onAddTracks,
  onRemoveTrack,
  onStartRadio,
  onStopRadio,
  onClose,
}) => {
  const [copied, setCopied] = useState(false);
  const [qrDataUrl, setQrDataUrl] = useState('');
  const [mode, setMode] = useState<'studio' | 'autodj'>('studio');

  const listenUrl = `${window.location.origin}/?radio=${encodeURIComponent(roomId)}`;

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
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setMode('studio')}
                  className={`rounded-lg border p-2.5 text-left text-xs transition-colors ${
                    mode === 'studio'
                      ? 'border-pink-500 bg-pink-500/15 text-white'
                      : 'border-[#2C333F] bg-[#11151B] text-[#94A3B8]'
                  }`}
                >
                  <div className="font-bold">Mixeur Studio Live</div>
                  <div className="mt-0.5 text-[10px] opacity-80">Micro + musique + invités</div>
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
                  <div className="font-bold">Auto-DJ 24h/24</div>
                  <div className="mt-0.5 text-[10px] opacity-80">Boucle continue ({tracks.length} pistes)</div>
                </button>
              </div>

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

            <div className="rounded-xl border border-[#262B34] bg-[#161B23] p-4 space-y-3">
              <div className="flex items-center justify-between">
                <span className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wide text-[#94A3B8]">
                  <Music className="h-3.5 w-3.5 text-pink-400" />
                  <span>Playlist Auto-DJ ({tracks.length})</span>
                </span>
                <label className="flex cursor-pointer items-center gap-1 rounded-lg bg-[#232830] px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-[#2E3540]">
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
              {tracks.length === 0 ? (
                <div className="rounded-lg border border-dashed border-[#2C333F] p-5 text-center text-[11px] text-[#64748B]">
                  Ajoutez vos chants, prédications ou jingles audio pour alimenter la radio 24h/24 en boucle.
                </div>
              ) : (
                <div className="max-h-[180px] space-y-1.5 overflow-y-auto">
                  {tracks.map((tr) => (
                    <div
                      key={tr.id}
                      className="flex items-center justify-between gap-2 rounded-md border border-[#232830] bg-[#0D1015] px-2.5 py-1.5 text-xs"
                    >
                      <div className="min-w-0">
                        <div className="truncate font-medium text-white">{tr.title}</div>
                        <div className="truncate text-[10px] text-[#64748B]">{tr.artist}</div>
                      </div>
                      <button
                        type="button"
                        onClick={() => onRemoveTrack(tr.id)}
                        className="text-[#94A3B8] hover:text-[#FCA5A5]"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  ))}
                </div>
              )}
              <div className="flex items-center gap-1.5 text-[10px] text-[#64748B]">
                <Plus className="h-3 w-3" />
                <span>Les auditeurs connectés reçoivent le flux audio en temps réel via WebSocket.</span>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
