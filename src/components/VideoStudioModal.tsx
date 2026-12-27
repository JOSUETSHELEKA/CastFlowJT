import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Check,
  Crop,
  Download,
  Film,
  FlipHorizontal,
  Loader2,
  Music,
  Pause,
  Play,
  RotateCcw,
  RotateCw,
  Scissors,
  SlidersHorizontal,
  Upload,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { formatBytes } from '../engine/mediaManager';
import { ConvertFormatId, StudioRecordingItem } from '../types/studio';

interface VideoStudioModalProps {
  recordings: StudioRecordingItem[];
  initialRecordingId?: string | null;
  onClose: () => void;
  onNotify?: (msg: string, kind: 'success' | 'error' | 'info') => void;
}

const FORMAT_OPTIONS: Array<{
  id: ConvertFormatId;
  label: string;
  desc: string;
  audioOnly?: boolean;
}> = [
  { id: 'mp4', label: 'MP4 (H.264 / AAC)', desc: 'Universel · Défaut' },
  { id: 'webm', label: 'WebM (VP9 / Opus)', desc: 'Web & streaming léger' },
  { id: 'mov', label: 'MOV (QuickTime)', desc: 'Montage & macOS' },
  { id: 'mkv', label: 'MKV (Matroska)', desc: 'Archive sans perte' },
  { id: 'avi', label: 'AVI (MPEG-4)', desc: 'Compatibilité ancienne' },
  { id: 'gif', label: 'GIF animé', desc: 'Boucle courte sans son' },
  { id: 'mp3', label: 'MP3 (Audio seul)', desc: 'Extraction podcast / chant', audioOnly: true },
  { id: 'wav', label: 'WAV (Audio PCM)', desc: 'Audio studio non compressé', audioOnly: true },
];

function fmtTime(sec: number): string {
  if (!Number.isFinite(sec) || sec < 0) return '00:00.0';
  const m = Math.floor(sec / 60);
  const s = Math.floor(sec % 60);
  const d = Math.floor((sec % 1) * 10);
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}.${d}`;
}

function getExtFromName(name: string, mime: string): string {
  const m = name.toLowerCase().match(/\.([a-z0-9]+)$/);
  if (m && m[1]) return m[1];
  if (mime.includes('mp4')) return 'mp4';
  if (mime.includes('quicktime')) return 'mov';
  if (mime.includes('matroska')) return 'mkv';
  if (mime.includes('mpeg')) return 'mp3';
  if (mime.includes('wav')) return 'wav';
  return 'webm';
}

export const VideoStudioModal: React.FC<VideoStudioModalProps> = ({
  recordings,
  initialRecordingId,
  onClose,
  onNotify,
}) => {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [selectedSource, setSelectedSource] = useState<{
    id: string;
    name: string;
    blob: Blob;
    mimeType: string;
  } | null>(() => {
    const found =
      (initialRecordingId && recordings.find((r) => r.id === initialRecordingId)) ||
      recordings[0];
    return found
      ? {
          id: found.id,
          name: found.name,
          blob: found.blob,
          mimeType: found.mimeType,
        }
      : null;
  });

  const [objectUrl, setObjectUrl] = useState<string | null>(null);
  const [duration, setDuration] = useState(0);
  const [currentTime, setCurrentTime] = useState(0);
  const [isPlaying, setIsPlaying] = useState(false);

  // Trim
  const [trimStart, setTrimStart] = useState(0);
  const [trimEnd, setTrimEnd] = useState(0);

  // Spatial crop (0..0.45)
  const [cropTop, setCropTop] = useState(0);
  const [cropRight, setCropRight] = useState(0);
  const [cropBottom, setCropBottom] = useState(0);
  const [cropLeft, setCropLeft] = useState(0);

  // Video treatment
  const [brightness, setBrightness] = useState(0); // -0.5..0.5
  const [contrast, setContrast] = useState(1); // 0.5..1.8
  const [saturation, setSaturation] = useState(1); // 0..2
  const [speed, setSpeed] = useState(1); // 0.5..2
  const [rotation, setRotation] = useState<0 | 90 | 180 | 270>(0);
  const [flipH, setFlipH] = useState(false);
  const [volume, setVolume] = useState(1);
  const [mute, setMute] = useState(false);

  // Export
  const [format, setFormat] = useState<ConvertFormatId>('mp4');
  const [scale, setScale] = useState<'source' | '1080p' | '720p' | '480p'>('source');
  const [videoBitrate, setVideoBitrate] = useState(4500);
  const [audioBitrate, setAudioBitrate] = useState(192);
  const [tab, setTab] = useState<'trim' | 'crop' | 'color'>('trim');

  const [ffmpegOk, setFfmpegOk] = useState<boolean | null>(null);
  const [processing, setProcessing] = useState(false);
  const [elapsedSec, setElapsedSec] = useState(0);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [lastExportName, setLastExportName] = useState<string | null>(null);

  useEffect(() => {
    fetch('/api/media/capabilities')
      .then((r) => r.json())
      .then((d: { ffmpeg?: boolean }) => setFfmpegOk(Boolean(d.ffmpeg)))
      .catch(() => setFfmpegOk(false));
  }, []);

  useEffect(() => {
    if (!selectedSource) {
      setObjectUrl(null);
      return;
    }
    const url = URL.createObjectURL(selectedSource.blob);
    setObjectUrl(url);
    setDuration(0);
    setCurrentTime(0);
    setTrimStart(0);
    setTrimEnd(0);
    setIsPlaying(false);
    setErrorMsg(null);
    return () => {
      URL.revokeObjectURL(url);
    };
  }, [selectedSource]);

  useEffect(() => {
    if (!processing) {
      setElapsedSec(0);
      return;
    }
    const id = window.setInterval(() => setElapsedSec((s) => s + 1), 1000);
    return () => window.clearInterval(id);
  }, [processing]);

  useEffect(() => {
    const v = videoRef.current;
    if (!v) return;
    v.playbackRate = speed;
    v.muted = mute;
    v.volume = Math.max(0, Math.min(1, volume));
  }, [speed, mute, volume]);

  const isAudioInput = useMemo(
    () => !!selectedSource?.mimeType.startsWith('audio/'),
    [selectedSource]
  );

  const handleImportFile = (file: File | undefined) => {
    if (!file) return;
    setSelectedSource({
      id: `local-${Date.now()}`,
      name: file.name,
      blob: file,
      mimeType: file.type || 'video/mp4',
    });
    setLastExportName(null);
  };

  const handleLoadedMetadata = () => {
    const v = videoRef.current;
    if (!v) return;
    const d = Number.isFinite(v.duration) ? v.duration : 0;
    setDuration(d);
    setTrimStart(0);
    setTrimEnd(d);
  };

  const handleTimeUpdate = () => {
    const v = videoRef.current;
    if (!v) return;
    setCurrentTime(v.currentTime);
    if (trimEnd > 0 && v.currentTime >= trimEnd) {
      v.pause();
      setIsPlaying(false);
    }
  };

  const togglePlay = () => {
    const v = videoRef.current;
    if (!v) return;
    if (v.paused) {
      if (trimEnd > trimStart && (v.currentTime < trimStart || v.currentTime >= trimEnd - 0.05)) {
        v.currentTime = trimStart;
      }
      void v.play().catch(() => {});
      setIsPlaying(true);
    } else {
      v.pause();
      setIsPlaying(false);
    }
  };

  const resetAllEdits = () => {
    setTrimStart(0);
    setTrimEnd(duration);
    setCropTop(0);
    setCropRight(0);
    setCropBottom(0);
    setCropLeft(0);
    setBrightness(0);
    setContrast(1);
    setSaturation(1);
    setSpeed(1);
    setRotation(0);
    setFlipH(false);
    setVolume(1);
    setMute(false);
    setErrorMsg(null);
  };

  const handleExport = async () => {
    if (!selectedSource || processing) return;
    setProcessing(true);
    setErrorMsg(null);
    setLastExportName(null);

    try {
      const ext = getExtFromName(selectedSource.name, selectedSource.mimeType);
      const params = new URLSearchParams({
        format,
        ext,
        start: trimStart.toFixed(3),
        end: (trimEnd > trimStart ? trimEnd : 0).toFixed(3),
        crop: `${cropTop.toFixed(3)},${cropRight.toFixed(3)},${cropBottom.toFixed(3)},${cropLeft.toFixed(3)}`,
        speed: speed.toFixed(2),
        brightness: brightness.toFixed(3),
        contrast: contrast.toFixed(3),
        saturation: saturation.toFixed(3),
        rotation: String(rotation),
        flipH: flipH ? '1' : '0',
        volume: volume.toFixed(2),
        mute: mute ? '1' : '0',
        scale,
        videoBitrate: String(videoBitrate),
        audioBitrate: String(audioBitrate),
      });

      const resp = await fetch(`/api/media/convert?${params.toString()}`, {
        method: 'POST',
        headers: {
          'Content-Type': selectedSource.mimeType || 'application/octet-stream',
        },
        body: selectedSource.blob,
      });

      if (!resp.ok) {
        let message = 'La conversion a échoué.';
        try {
          const data = (await resp.json()) as { error?: string };
          if (data.error) message = data.error;
        } catch {
          // ignore
        }
        throw new Error(message);
      }

      const outBlob = await resp.blob();
      const baseName = selectedSource.name
        .replace(/\.[a-z0-9]{2,5}$/i, '')
        .replace(/[^a-zA-Z0-9_-]+/g, '-')
        .slice(0, 48);
      const outName = `${baseName || 'castflow-video'}-traite.${format}`;
      const url = URL.createObjectURL(outBlob);
      const a = document.createElement('a');
      a.href = url;
      a.download = outName;
      document.body.appendChild(a);
      a.click();
      a.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 5000);
      setLastExportName(`${outName} (${formatBytes(outBlob.size)})`);
      onNotify?.(`Fichier exporté : ${outName}`, 'success');
    } catch (err) {
      const msg =
        err instanceof Error
          ? err.message
          : 'Erreur pendant le traitement de la vidéo.';
      setErrorMsg(msg);
      onNotify?.(msg, 'error');
    } finally {
      setProcessing(false);
    }
  };

  const previewFilter = `brightness(${(1 + brightness).toFixed(2)}) contrast(${contrast.toFixed(2)}) saturate(${saturation.toFixed(2)})`;
  const previewTransform = `rotate(${rotation}deg) scaleX(${flipH ? -1 : 1})`;

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/80 backdrop-blur-sm sm:items-center sm:p-4">
      <div className="flex max-h-[94vh] w-full max-w-6xl flex-col overflow-hidden rounded-t-2xl border border-[#262B34] bg-[#13161B] text-[#F1F5F9] sm:rounded-xl">
        {/* Header */}
        <div className="flex items-center justify-between gap-3 border-b border-[#232830] px-5 py-3.5 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <Film className="h-4 w-4 text-[#60A5FA] shrink-0" />
            <div className="min-w-0">
              <h2 className="font-[Manrope] text-base font-semibold text-white truncate">
                Studio Vidéo — Montage, rognage & conversion
              </h2>
              <p className="text-[11px] text-[#94A3B8]">
                Découpez, rognez, ajustez l’image et convertissez vers MP4, WebM, MOV, MKV, AVI, GIF, MP3 ou WAV.
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <input
              ref={fileInputRef}
              type="file"
              accept="video/*,audio/*,.mkv,.avi,.mov,.flv,.wmv"
              className="hidden"
              onChange={(e) => {
                handleImportFile(e.target.files?.[0]);
                e.target.value = '';
              }}
            />
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="flex h-8 items-center gap-1.5 rounded-lg border border-[#3B82F6]/50 bg-[#1A2638] px-3 text-xs font-medium text-[#93C5FD] hover:bg-[#22344D]"
            >
              <Upload className="h-3.5 w-3.5" />
              <span>Importer vidéo / audio</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              className="flex h-9 w-9 items-center justify-center rounded-md text-[#94A3B8] hover:bg-[#232830] hover:text-white"
              aria-label="Fermer"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Body */}
        <div className="grid flex-1 min-h-0 grid-cols-1 overflow-y-auto lg:grid-cols-12 lg:overflow-hidden">
          {/* Left: Recordings + Preview */}
          <div className="flex flex-col gap-3 border-b border-[#232830] bg-[#0F1216] p-4 lg:col-span-7 lg:border-b-0 lg:border-r lg:overflow-y-auto">
            {recordings.length > 0 && (
              <div className="space-y-1.5">
                <div className="text-[11px] font-semibold uppercase tracking-wide text-[#64748B]">
                  Enregistrements de cette session ({recordings.length})
                </div>
                <div className="flex gap-2 overflow-x-auto pb-1">
                  {recordings.map((rec) => {
                    const active = selectedSource?.id === rec.id;
                    return (
                      <button
                        key={rec.id}
                        type="button"
                        onClick={() =>
                          setSelectedSource({
                            id: rec.id,
                            name: rec.name,
                            blob: rec.blob,
                            mimeType: rec.mimeType,
                          })
                        }
                        className={`flex shrink-0 flex-col rounded-lg border px-2.5 py-1.5 text-left transition-colors ${
                          active
                            ? 'border-[#3B82F6] bg-[#162235] text-white'
                            : 'border-[#232830] bg-[#161A20] text-[#CBD5E1] hover:border-[#3B82F6]/40'
                        }`}
                      >
                        <span className="max-w-[160px] truncate text-[11px] font-medium">
                          {rec.name}
                        </span>
                        <span className="font-mono text-[10px] text-[#64748B]">
                          {rec.format.toUpperCase()} · {formatBytes(rec.sizeBytes)}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Video preview canvas */}
            <div className="relative flex aspect-video w-full items-center justify-center overflow-hidden rounded-xl border border-[#232830] bg-black">
              {selectedSource && objectUrl ? (
                <>
                  {isAudioInput ? (
                    <div className="flex flex-col items-center gap-3 p-6 text-center">
                      <Music className="h-12 w-12 text-[#60A5FA]" />
                      <div className="text-sm font-medium text-white">
                        {selectedSource.name}
                      </div>
                      <audio
                        ref={(el) => {
                          videoRef.current = el as unknown as HTMLVideoElement;
                        }}
                        src={objectUrl}
                        controls
                        onLoadedMetadata={handleLoadedMetadata}
                        onTimeUpdate={handleTimeUpdate}
                        className="w-full max-w-md"
                      />
                    </div>
                  ) : (
                    <div className="relative h-full w-full overflow-hidden">
                      <video
                        ref={videoRef}
                        src={objectUrl}
                        onLoadedMetadata={handleLoadedMetadata}
                        onTimeUpdate={handleTimeUpdate}
                        onPlay={() => setIsPlaying(true)}
                        onPause={() => setIsPlaying(false)}
                        onClick={togglePlay}
                        style={{
                          filter: previewFilter,
                          transform: previewTransform,
                        }}
                        className="h-full w-full cursor-pointer object-contain transition-[filter] duration-150"
                      />
                      {/* Visual Crop Mask */}
                      {(cropTop > 0 || cropRight > 0 || cropBottom > 0 || cropLeft > 0) && (
                        <div className="pointer-events-none absolute inset-0">
                          <div
                            className="absolute inset-x-0 top-0 bg-black/70"
                            style={{ height: `${cropTop * 100}%` }}
                          />
                          <div
                            className="absolute inset-x-0 bottom-0 bg-black/70"
                            style={{ height: `${cropBottom * 100}%` }}
                          />
                          <div
                            className="absolute left-0 bg-black/70"
                            style={{
                              top: `${cropTop * 100}%`,
                              bottom: `${cropBottom * 100}%`,
                              width: `${cropLeft * 100}%`,
                            }}
                          />
                          <div
                            className="absolute right-0 bg-black/70"
                            style={{
                              top: `${cropTop * 100}%`,
                              bottom: `${cropBottom * 100}%`,
                              width: `${cropRight * 100}%`,
                            }}
                          />
                          <div
                            className="absolute border-2 border-dashed border-[#34D399]"
                            style={{
                              top: `${cropTop * 100}%`,
                              bottom: `${cropBottom * 100}%`,
                              left: `${cropLeft * 100}%`,
                              right: `${cropRight * 100}%`,
                            }}
                          />
                        </div>
                      )}
                    </div>
                  )}
                </>
              ) : (
                <div className="flex flex-col items-center gap-3 p-6 text-center text-[#94A3B8]">
                  <Film className="h-10 w-10 opacity-40" />
                  <p className="text-sm font-medium text-white">
                    Aucune vidéo chargée
                  </p>
                  <p className="max-w-sm text-xs">
                    Importez une vidéo/audio depuis votre appareil ou lancez un enregistrement dans le studio pour le rogner et le convertir.
                  </p>
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="flex items-center gap-1.5 rounded-lg bg-[#3B82F6] px-4 py-2 text-xs font-semibold text-white hover:bg-[#2563EB]"
                  >
                    <Upload className="h-3.5 w-3.5" />
                    <span>Choisir un fichier</span>
                  </button>
                </div>
              )}
            </div>

            {/* Playback & timeline */}
            {selectedSource && duration > 0 && (
              <div className="rounded-xl border border-[#232830] bg-[#161A20] p-3 space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={togglePlay}
                      className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#3B82F6] text-white hover:bg-[#2563EB]"
                      title={isPlaying ? 'Pause' : 'Lecture'}
                    >
                      {isPlaying ? (
                        <Pause className="h-4 w-4" />
                      ) : (
                        <Play className="h-4 w-4" />
                      )}
                    </button>
                    <span className="font-mono text-xs text-white tabular-nums">
                      {fmtTime(currentTime)} / {fmtTime(duration)}
                    </span>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setMute((m) => !m)}
                      className={`flex h-7 w-7 items-center justify-center rounded border ${
                        mute
                          ? 'border-red-500/50 bg-red-500/15 text-red-300'
                          : 'border-[#2C333F] text-[#CBD5E1] hover:text-white'
                      }`}
                      title={mute ? 'Activer le son' : 'Couper le son'}
                    >
                      {mute ? (
                        <VolumeX className="h-3.5 w-3.5" />
                      ) : (
                        <Volume2 className="h-3.5 w-3.5" />
                      )}
                    </button>
                    <button
                      type="button"
                      onClick={resetAllEdits}
                      className="flex items-center gap-1 rounded border border-[#2C333F] px-2 py-1 text-[11px] text-[#CBD5E1] hover:text-white"
                      title="Réinitialiser tous les réglages"
                    >
                      <RotateCcw className="h-3 w-3" />
                      <span>Réinitialiser</span>
                    </button>
                  </div>
                </div>

                {/* Visual seek / trim range bar */}
                <div className="relative h-6 rounded-md bg-[#0D0F12] border border-[#232830]">
                  <div
                    className="absolute top-0 bottom-0 bg-[#3B82F6]/30 border-x-2 border-[#3B82F6]"
                    style={{
                      left: `${(trimStart / duration) * 100}%`,
                      right: `${Math.max(0, 100 - (trimEnd / duration) * 100)}%`,
                    }}
                  />
                  <div
                    className="pointer-events-none absolute top-0 bottom-0 w-0.5 bg-white"
                    style={{ left: `${(currentTime / duration) * 100}%` }}
                  />
                  <input
                    type="range"
                    min={0}
                    max={duration}
                    step={0.05}
                    value={currentTime}
                    onChange={(e) => {
                      const t = Number(e.target.value);
                      setCurrentTime(t);
                      if (videoRef.current) videoRef.current.currentTime = t;
                    }}
                    className="absolute inset-0 h-full w-full cursor-pointer opacity-0"
                    aria-label="Position de lecture"
                  />
                </div>
                <div className="flex items-center justify-between text-[11px] text-[#94A3B8]">
                  <span>
                    Sélection : <strong className="font-mono text-[#93C5FD]">{fmtTime(trimStart)}</strong> →{' '}
                    <strong className="font-mono text-[#93C5FD]">{fmtTime(trimEnd)}</strong>
                  </span>
                  <span className="font-mono text-[#4ADE80]">
                    Durée finale : {fmtTime(Math.max(0, trimEnd - trimStart) / speed)}
                  </span>
                </div>
              </div>
            )}
          </div>

          {/* Right: Controls & Export */}
          <div className="flex flex-col gap-3 p-4 lg:col-span-5 lg:overflow-y-auto">
            {/* Edit tabs */}
            <div className="grid grid-cols-3 gap-1 rounded-lg border border-[#232830] bg-[#0D0F12] p-1">
              {(
                [
                  { id: 'trim', label: 'Découpe', icon: Scissors },
                  { id: 'crop', label: 'Rognage', icon: Crop },
                  { id: 'color', label: 'Image & Son', icon: SlidersHorizontal },
                ] as const
              ).map((t) => {
                const Icon = t.icon;
                return (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => setTab(t.id)}
                    className={`flex items-center justify-center gap-1.5 rounded-md py-1.5 text-xs font-medium transition-colors ${
                      tab === t.id
                        ? 'bg-[#3B82F6] text-white'
                        : 'text-[#94A3B8] hover:text-white'
                    }`}
                  >
                    <Icon className="h-3.5 w-3.5" />
                    <span>{t.label}</span>
                  </button>
                );
              })}
            </div>

            {tab === 'trim' && (
              <div className="rounded-xl border border-[#232830] bg-[#161A20] p-3 space-y-3 text-xs">
                <div>
                  <div className="mb-1 flex items-center justify-between">
                    <span className="text-[#CBD5E1]">Début (In)</span>
                    <button
                      type="button"
                      onClick={() => setTrimStart(Math.min(currentTime, Math.max(0, trimEnd - 0.2)))}
                      className="text-[10px] text-[#60A5FA] hover:underline"
                    >
                      Utiliser position ({fmtTime(currentTime)})
                    </button>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={Math.max(0.5, duration)}
                    step={0.1}
                    value={trimStart}
                    onChange={(e) => {
                      const val = Number(e.target.value);
                      setTrimStart(Math.min(val, Math.max(0, trimEnd - 0.2)));
                    }}
                    className="studio-slider w-full"
                  />
                </div>
                <div>
                  <div className="mb-1 flex items-center justify-between">
                    <span className="text-[#CBD5E1]">Fin (Out)</span>
                    <button
                      type="button"
                      onClick={() => setTrimEnd(Math.max(currentTime, trimStart + 0.2))}
                      className="text-[10px] text-[#60A5FA] hover:underline"
                    >
                      Utiliser position ({fmtTime(currentTime)})
                    </button>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={Math.max(0.5, duration)}
                    step={0.1}
                    value={trimEnd}
                    onChange={(e) => {
                      const val = Number(e.target.value);
                      setTrimEnd(Math.max(val, Math.min(duration, trimStart + 0.2)));
                    }}
                    className="studio-slider w-full"
                  />
                </div>
                <div>
                  <div className="mb-1 flex justify-between">
                    <span className="text-[#CBD5E1]">Vitesse de lecture</span>
                    <span className="font-mono text-white">{speed.toFixed(2)}×</span>
                  </div>
                  <input
                    type="range"
                    min={0.5}
                    max={2}
                    step={0.05}
                    value={speed}
                    onChange={(e) => setSpeed(Number(e.target.value))}
                    className="studio-slider w-full"
                  />
                </div>
              </div>
            )}

            {tab === 'crop' && (
              <div className="rounded-xl border border-[#232830] bg-[#161A20] p-3 space-y-2.5 text-xs">
                <div className="flex flex-wrap gap-1.5">
                  <button
                    type="button"
                    onClick={() => {
                      setCropTop(0);
                      setCropRight(0);
                      setCropBottom(0);
                      setCropLeft(0);
                    }}
                    className="rounded border border-[#2C333F] bg-[#0D0F12] px-2 py-1 text-[10px] text-[#CBD5E1] hover:text-white"
                  >
                    Aucun (0%)
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setCropTop(0);
                      setCropBottom(0);
                      setCropLeft(0.22);
                      setCropRight(0.22);
                    }}
                    className="rounded border border-[#2C333F] bg-[#0D0F12] px-2 py-1 text-[10px] text-[#CBD5E1] hover:text-white"
                  >
                    Centrer vertical (9:16)
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setCropTop(0.1);
                      setCropBottom(0.1);
                      setCropLeft(0);
                      setCropRight(0);
                    }}
                    className="rounded border border-[#2C333F] bg-[#0D0F12] px-2 py-1 text-[10px] text-[#CBD5E1] hover:text-white"
                  >
                    Cinéma (21:9)
                  </button>
                </div>
                {[
                  { label: 'Haut', val: cropTop, set: setCropTop },
                  { label: 'Bas', val: cropBottom, set: setCropBottom },
                  { label: 'Gauche', val: cropLeft, set: setCropLeft },
                  { label: 'Droite', val: cropRight, set: setCropRight },
                ].map((c) => (
                  <div key={c.label}>
                    <div className="mb-1 flex justify-between">
                      <span className="text-[#CBD5E1]">Rogner {c.label}</span>
                      <span className="font-mono text-[#34D399]">
                        {Math.round(c.val * 100)}%
                      </span>
                    </div>
                    <input
                      type="range"
                      min={0}
                      max={0.45}
                      step={0.01}
                      value={c.val}
                      onChange={(e) => c.set(Number(e.target.value))}
                      className="studio-slider w-full"
                    />
                  </div>
                ))}
              </div>
            )}

            {tab === 'color' && (
              <div className="rounded-xl border border-[#232830] bg-[#161A20] p-3 space-y-2.5 text-xs">
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setRotation(((rotation + 90) % 360) as 0 | 90 | 180 | 270)}
                    className="flex flex-1 items-center justify-center gap-1.5 rounded border border-[#2C333F] bg-[#0D0F12] py-1.5 text-[#CBD5E1] hover:text-white"
                  >
                    <RotateCw className="h-3.5 w-3.5" />
                    <span>Rotation ({rotation}°)</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setFlipH((f) => !f)}
                    className={`flex flex-1 items-center justify-center gap-1.5 rounded border py-1.5 ${
                      flipH
                        ? 'border-[#3B82F6] bg-[#3B82F6]/20 text-[#93C5FD]'
                        : 'border-[#2C333F] bg-[#0D0F12] text-[#CBD5E1] hover:text-white'
                    }`}
                  >
                    <FlipHorizontal className="h-3.5 w-3.5" />
                    <span>Miroir H</span>
                  </button>
                </div>
                <div>
                  <div className="mb-1 flex justify-between">
                    <span>Luminosité</span>
                    <span className="font-mono">{Math.round(brightness * 100)}%</span>
                  </div>
                  <input
                    type="range"
                    min={-0.5}
                    max={0.5}
                    step={0.02}
                    value={brightness}
                    onChange={(e) => setBrightness(Number(e.target.value))}
                    className="studio-slider w-full"
                  />
                </div>
                <div>
                  <div className="mb-1 flex justify-between">
                    <span>Contraste</span>
                    <span className="font-mono">{Math.round(contrast * 100)}%</span>
                  </div>
                  <input
                    type="range"
                    min={0.5}
                    max={1.8}
                    step={0.05}
                    value={contrast}
                    onChange={(e) => setContrast(Number(e.target.value))}
                    className="studio-slider w-full"
                  />
                </div>
                <div>
                  <div className="mb-1 flex justify-between">
                    <span>Saturation</span>
                    <span className="font-mono">{Math.round(saturation * 100)}%</span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={2}
                    step={0.05}
                    value={saturation}
                    onChange={(e) => setSaturation(Number(e.target.value))}
                    className="studio-slider w-full"
                  />
                </div>
                <div>
                  <div className="mb-1 flex justify-between">
                    <span>Volume audio</span>
                    <span className="font-mono">{mute ? 'Muet' : `${Math.round(volume * 100)}%`}</span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={2}
                    step={0.05}
                    value={volume}
                    onChange={(e) => {
                      setVolume(Number(e.target.value));
                      if (mute) setMute(false);
                    }}
                    className="studio-slider w-full"
                  />
                </div>
              </div>
            )}

            {/* Format conversion & export */}
            <div className="rounded-xl border border-[#232830] bg-[#161A20] p-3 space-y-2.5 text-xs">
              <div className="flex items-center justify-between">
                <span className="font-semibold text-white">Format d’export & conversion</span>
                {ffmpegOk !== null && (
                  <span
                    className={`rounded px-1.5 py-0.5 text-[10px] font-medium ${
                      ffmpegOk
                        ? 'bg-[#16A34A]/20 text-[#4ADE80]'
                        : 'bg-amber-500/20 text-amber-300'
                    }`}
                  >
                    {ffmpegOk ? 'FFmpeg prêt' : 'Serveur indisponible'}
                  </span>
                )}
              </div>
              <div className="grid grid-cols-2 gap-1.5">
                {FORMAT_OPTIONS.map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setFormat(opt.id)}
                    className={`rounded-lg border px-2 py-1.5 text-left transition-colors ${
                      format === opt.id
                        ? 'border-[#3B82F6] bg-[#162235] text-white'
                        : 'border-[#232830] bg-[#0D0F12] text-[#CBD5E1] hover:border-[#3B82F6]/40'
                    }`}
                  >
                    <div className="text-[11px] font-semibold">{opt.label}</div>
                    <div className="text-[10px] text-[#64748B] truncate">{opt.desc}</div>
                  </button>
                ))}
              </div>

              <div className="grid grid-cols-2 gap-2">
                {format !== 'mp3' && format !== 'wav' && format !== 'gif' && (
                  <div>
                    <label className="mb-1 block text-[10px] text-[#94A3B8]">
                      Résolution
                    </label>
                    <select
                      value={scale}
                      onChange={(e) => setScale(e.target.value as typeof scale)}
                      className="w-full rounded border border-[#2C333F] bg-[#0D0F12] px-2 py-1.5 text-[11px] text-white outline-none"
                    >
                      <option value="source">Origine</option>
                      <option value="1080p">1080p Full HD</option>
                      <option value="720p">720p HD</option>
                      <option value="480p">480p SD</option>
                    </select>
                  </div>
                )}
                <div>
                  <label className="mb-1 block text-[10px] text-[#94A3B8]">
                    Qualité audio
                  </label>
                  <select
                    value={audioBitrate}
                    onChange={(e) => setAudioBitrate(Number(e.target.value))}
                    className="w-full rounded border border-[#2C333F] bg-[#0D0F12] px-2 py-1.5 text-[11px] text-white outline-none"
                  >
                    <option value={128}>128 kbps</option>
                    <option value={192}>192 kbps (Studio)</option>
                    <option value={256}>256 kbps</option>
                    <option value={320}>320 kbps (Max)</option>
                  </select>
                </div>
                {format !== 'mp3' && format !== 'wav' && format !== 'gif' && format !== 'avi' && (
                  <div className="col-span-2">
                    <div className="mb-1 flex justify-between text-[10px] text-[#94A3B8]">
                      <span>Débit vidéo</span>
                      <span className="font-mono text-white">{videoBitrate} kbps</span>
                    </div>
                    <input
                      type="range"
                      min={1000}
                      max={12000}
                      step={500}
                      value={videoBitrate}
                      onChange={(e) => setVideoBitrate(Number(e.target.value))}
                      className="studio-slider w-full"
                    />
                  </div>
                )}
              </div>

              {errorMsg && (
                <div className="rounded-lg border border-red-500/40 bg-red-500/10 p-2.5 text-[11px] text-red-200">
                  {errorMsg}
                </div>
              )}

              {lastExportName && (
                <div className="flex items-center gap-1.5 rounded-lg border border-[#22C55E]/40 bg-[#16A34A]/15 p-2 text-[11px] text-[#4ADE80]">
                  <Check className="h-3.5 w-3.5 shrink-0" />
                  <span className="truncate">Exporté : {lastExportName}</span>
                </div>
              )}

              <button
                type="button"
                disabled={!selectedSource || processing || ffmpegOk === false}
                onClick={() => void handleExport()}
                className="flex min-h-[40px] w-full items-center justify-center gap-2 rounded-lg bg-[#3B82F6] text-xs font-semibold text-white hover:bg-[#2563EB] disabled:opacity-40"
              >
                {processing ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    <span>Traitement en cours… ({elapsedSec}s)</span>
                  </>
                ) : (
                  <>
                    <Download className="h-4 w-4" />
                    <span>Traiter & télécharger en .{format.toUpperCase()}</span>
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
