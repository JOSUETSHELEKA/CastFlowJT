import React, { useEffect, useState } from 'react';
import QRCode from 'qrcode';
import {
  Check,
  Copy,
  ExternalLink,
  Radio,
  Share2,
  Square,
  Tv,
  Users,
  X,
} from 'lucide-react';

interface TvChannelModalProps {
  roomId: string;
  isOnAir: boolean;
  audioLevel?: number;
  programCanvasRef?: React.RefObject<HTMLCanvasElement | null>;
  viewerCount: number;
  channelName: string;
  channelSlogan: string;
  nowPlaying: string;
  bitrateKbps: number;
  radioOnAir: boolean;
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
  { kbps: 100, label: '100 kbps (Très faible)' },
  { kbps: 350, label: '350 kbps (Mobile 3G)' },
  { kbps: 800, label: '800 kbps (Éco 480p)' },
  { kbps: 1500, label: '1.5 Mb/s (HD 720p)' },
  { kbps: 3500, label: '3.5 Mb/s (Full HD)' },
  { kbps: 8000, label: '8 Mb/s (Qualité Studio)' },
];

export const TvChannelModal: React.FC<TvChannelModalProps> = ({
  roomId,
  isOnAir,
  audioLevel = 0,
  programCanvasRef,
  viewerCount,
  channelName,
  channelSlogan,
  nowPlaying,
  bitrateKbps,
  radioOnAir,
  onUpdateChannel,
  onStartTv,
  onStopTv,
  onOpenRadio,
  onClose,
}) => {
  const [copied, setCopied] = useState(false);
  const [qrDataUrl, setQrDataUrl] = useState('');
  const miniPreviewRef = React.useRef<HTMLCanvasElement | null>(null);

  const watchUrl = `${window.location.origin}/?tv=${encodeURIComponent(roomId)}`;

  useEffect(() => {
    void QRCode.toDataURL(watchUrl, { width: 180, margin: 1 })
      .then(setQrDataUrl)
      .catch(() => {});
  }, [watchUrl]);

  useEffect(() => {
    const src = programCanvasRef?.current;
    const dst = miniPreviewRef.current;
    if (!src || !dst) return;
    const timer = window.setInterval(() => {
      const ctx = dst.getContext('2d');
      if (!ctx || !src.width || !src.height) return;
      ctx.drawImage(src, 0, 0, dst.width, dst.height);
    }, 150);
    return () => window.clearInterval(timer);
  }, [programCanvasRef]);

  const handleCopy = () => {
    void navigator.clipboard?.writeText(watchUrl).then(() => {
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    });
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-3 sm:p-5 backdrop-blur-sm">
      <div className="flex max-h-[92vh] w-full max-w-4xl flex-col overflow-hidden rounded-xl border border-[#2C333F] bg-[#11151B] shadow-2xl">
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
                Diffusez votre écran Direct (vidéo + son) compatible PC, Android &amp; iPhone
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

        <div className="grid flex-1 grid-cols-1 gap-4 overflow-y-auto p-4 sm:p-5 md:grid-cols-2">
          <div className="space-y-4">
            <div className="overflow-hidden rounded-xl border border-[#262B34] bg-black">
              <div className="relative aspect-video w-full bg-black">
                <canvas
                  ref={miniPreviewRef}
                  width={480}
                  height={270}
                  className="h-full w-full object-contain"
                />
                <span className="absolute left-2 top-2 rounded bg-black/70 px-2 py-0.5 text-[10px] font-bold text-white">
                  {isOnAir ? '● EN ONDE TV' : 'APERÇU DU DIRECT'}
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
                  Identité de la chaîne TV
                </span>
                <span className="inline-flex items-center gap-1 rounded bg-[#0D1015] px-2 py-0.5 text-[11px] font-semibold text-[#60A5FA]">
                  <Users className="h-3 w-3" /> {viewerCount} spectateur{viewerCount > 1 ? 's' : ''}
                </span>
              </div>
              <input
                type="text"
                value={channelName}
                onChange={(e) => onUpdateChannel({ channelName: e.target.value })}
                placeholder="Nom de votre chaîne TV"
                className="w-full rounded-lg border border-[#2C333F] bg-[#0D1015] px-3 py-2 text-xs text-white outline-none focus:border-[#3B82F6]"
              />
              <input
                type="text"
                value={channelSlogan}
                onChange={(e) => onUpdateChannel({ channelSlogan: e.target.value })}
                placeholder="Slogan / Description"
                className="w-full rounded-lg border border-[#2C333F] bg-[#0D1015] px-3 py-2 text-xs text-white outline-none focus:border-[#3B82F6]"
              />
              <input
                type="text"
                value={nowPlaying}
                onChange={(e) => onUpdateChannel({ nowPlaying: e.target.value })}
                placeholder="Programme / Émission en cours"
                className="w-full rounded-lg border border-[#2C333F] bg-[#0D1015] px-3 py-2 text-xs text-white outline-none focus:border-[#3B82F6]"
              />
            </div>

            <div className="rounded-xl border border-[#262B34] bg-[#161B23] p-4 space-y-3">
              <div className="flex items-center justify-between text-xs">
                <span className="font-bold uppercase tracking-wide text-[#94A3B8]">
                  Qualité &amp; Débit TV
                </span>
                <span className="font-mono font-semibold text-[#93C5FD]">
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
              <p className="text-[10px] text-[#64748B]">
                Ajustable dès 100 kbps — résolution et fréquence d’images s’adaptent automatiquement à votre débit.
              </p>

              {!isOnAir ? (
                <button
                  type="button"
                  onClick={onStartTv}
                  className="flex w-full items-center justify-center gap-2 rounded-lg bg-[#2563EB] py-2.5 text-sm font-bold text-white hover:bg-[#1D4ED8]"
                >
                  <Tv className="h-4 w-4" />
                  <span>Ouvrir la chaîne TV EN DIRECT 24h/24</span>
                </button>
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

          <div className="space-y-4">
            <div className="rounded-xl border border-[#3B82F6]/30 bg-[#101827] p-4 space-y-3">
              <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wide text-[#93C5FD]">
                <Share2 className="h-4 w-4" />
                <span>Lien public pour vos téléspectateurs</span>
              </div>
              <div className="flex items-center gap-3">
                {qrDataUrl && (
                  <img
                    src={qrDataUrl}
                    alt="QR Code Chaîne TV"
                    className="h-24 w-24 shrink-0 rounded-lg bg-white p-1"
                  />
                )}
                <div className="min-w-0 flex-1 space-y-2">
                  <div className="truncate rounded border border-[#2C333F] bg-[#0D1015] px-2.5 py-2 font-mono text-[11px] text-[#E2E8F0]">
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
              <p className="text-[11px] text-[#94A3B8]">
                Partagez ce lien sur WhatsApp, Facebook ou votre site : les spectateurs regardent votre chaîne en plein écran sans rien installer.
              </p>
            </div>

            <div className="rounded-xl border border-[#262B34] bg-[#161B23] p-4 space-y-3">
              <div className="flex items-center justify-between">
                <span className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wide text-[#F9A8D4]">
                  <Radio className="h-3.5 w-3.5" />
                  <span>Simulcast Audio + Web Radio 24h/24</span>
                </span>
                <span
                  className={`rounded px-2 py-0.5 text-[10px] font-bold ${
                    radioOnAir ? 'bg-pink-600/25 text-pink-300' : 'bg-[#0D1015] text-[#64748B]'
                  }`}
                >
                  {radioOnAir ? 'EN ONDE' : 'ARRÊTÉE'}
                </span>
              </div>
              <p className="text-xs text-[#94A3B8]">
                Votre son du studio (micro, musique, cultes, invités) est automatiquement repris par la TV ET peut aussi passer sur votre Radio 24h/24 simultanément.
              </p>
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onOpenRadio();
                }}
                className="flex w-full items-center justify-center gap-2 rounded-lg border border-pink-500/40 bg-pink-500/15 py-2 text-xs font-semibold text-pink-200 hover:bg-pink-500/25"
              >
                <Radio className="h-3.5 w-3.5" />
                <span>Gérer la Web Radio 24h/24</span>
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
