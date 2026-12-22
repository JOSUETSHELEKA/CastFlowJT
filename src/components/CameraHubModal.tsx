import React, { useEffect, useRef, useState } from 'react';
import QRCode from 'qrcode';
import {
  Check,
  Copy,
  Mic,
  MicOff,
  Plus,
  Radio,
  RefreshCw,
  Smartphone,
  Trash2,
  Wifi,
  X,
} from 'lucide-react';
import { buildPhoneCamUrl } from '../engine/duplexClient';
import { DuplexGuestInfo } from '../types/studio';

interface CameraHubModalProps {
  roomId: string;
  status: 'connecting' | 'connected' | 'offline';
  cameras: DuplexGuestInfo[];
  onRegenerateRoom: () => void;
  onSetCameraLive: (cam: DuplexGuestInfo) => void;
  onAddCameraToScene: (cam: DuplexGuestInfo) => void;
  onMuteCamera: (camId: string, muted: boolean) => void;
  onKickCamera: (camId: string) => void;
  onClose: () => void;
}

const CameraMiniPreview: React.FC<{
  stream?: MediaStream;
  name: string;
  zoom?: number;
}> = ({ stream, name, zoom = 1 }) => {
  const ref = useRef<HTMLVideoElement | null>(null);
  useEffect(() => {
    if (ref.current) {
      ref.current.srcObject = stream || null;
      if (stream) void ref.current.play().catch(() => {});
    }
  }, [stream]);

  if (!stream) {
    return (
      <div className="flex aspect-video w-full items-center justify-center bg-[#090B0E] text-[11px] text-[#64748B]">
        Flux en cours...
      </div>
    );
  }
  return (
    <div className="aspect-video w-full overflow-hidden bg-black">
      <video
        ref={ref}
        muted
        playsInline
        autoPlay
        disableRemotePlayback
        aria-label={name}
        style={
          zoom > 1
            ? { transform: `scale(${zoom})`, transformOrigin: 'center center' }
            : undefined
        }
        className="h-full w-full object-cover transition-transform duration-75"
      />
    </div>
  );
};

export const CameraHubModal: React.FC<CameraHubModalProps> = ({
  roomId,
  status,
  cameras,
  onRegenerateRoom,
  onSetCameraLive,
  onAddCameraToScene,
  onMuteCamera,
  onKickCamera,
  onClose,
}) => {
  const [qrDataUrl, setQrDataUrl] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [lanUrls, setLanUrls] = useState<string[]>([]);
  const [useLanUrl, setUseLanUrl] = useState(false);
  const [nowMs, setNowMs] = useState(() => Date.now());

  useEffect(() => {
    const timer = window.setInterval(() => setNowMs(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, []);

  const formatDuration = (joinedAt: number) => {
    const total = Math.max(0, Math.floor((nowMs - joinedAt) / 1000));
    const h = Math.floor(total / 3600);
    const m = Math.floor((total % 3600) / 60);
    const s = total % 60;
    const pad = (n: number) => String(n).padStart(2, '0');
    return h > 0 ? `${h}h ${pad(m)}m ${pad(s)}s` : `${pad(m)}m ${pad(s)}s`;
  };

  useEffect(() => {
    let active = true;
    fetch('/api/network/info')
      .then((r) => (r.ok ? r.json() : null))
      .then((data: { lanIps?: string[]; port?: number } | null) => {
        if (!active || !data?.lanIps?.length) return;
        const port = data.port || 3000;
        const urls = data.lanIps.map((ip) => `http://${ip}:${port}`);
        setLanUrls(urls);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  const selectedOrigin = useLanUrl && lanUrls[0] ? lanUrls[0] : undefined;
  const camUrl = buildPhoneCamUrl(roomId, selectedOrigin);

  useEffect(() => {
    let active = true;
    QRCode.toDataURL(camUrl, {
      width: 240,
      margin: 2,
      color: { dark: '#0D0F12', light: '#FFFFFF' },
    })
      .then((url) => {
        if (active) setQrDataUrl(url);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [camUrl]);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(camUrl);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      // ignore
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/75 backdrop-blur-sm sm:items-center sm:p-4">
      <div className="flex max-h-[92vh] w-full max-w-3xl flex-col overflow-hidden rounded-t-2xl border border-[#262B34] bg-[#13161B] text-[#F1F5F9] sm:rounded-xl">
        {/* Header */}
        <div className="flex items-center justify-between gap-4 border-b border-[#232830] px-5 py-4">
          <div className="flex items-center gap-2.5">
            <Smartphone className="h-4 w-4 text-[#22C55E]" />
            <div>
              <h2 className="font-[Manrope] text-base font-semibold text-white">
                Caméras mobiles sans fil ({cameras.length})
              </h2>
              <p className="text-[11px] text-[#94A3B8]">
                Aucun compte ni adresse e-mail requis · Durée illimitée avec reconnexion automatique.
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

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-5 space-y-5">
          {/* Pairing Section (QR + Link) */}
          <div className="flex flex-col gap-4 rounded-xl border border-[#232830] bg-[#181C22] p-4 sm:flex-row sm:items-center">
            <div className="flex shrink-0 flex-col items-center justify-center">
              {qrDataUrl ? (
                <img
                  src={qrDataUrl}
                  alt="QR code caméra mobile"
                  className="h-32 w-32 rounded-lg bg-white p-1"
                />
              ) : (
                <div className="flex h-32 w-32 items-center justify-center rounded-lg bg-[#0D0F12] text-[11px] text-[#64748B]">
                  QR Code...
                </div>
              )}
            </div>

            <div className="flex-1 min-w-0 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-semibold text-white">
                  Connecter un téléphone (Android / iOS)
                </span>
                <span
                  className={`font-mono text-[11px] ${
                    status === 'connected'
                      ? 'text-[#4ADE80]'
                      : status === 'connecting'
                        ? 'text-amber-300'
                        : 'text-[#F87171]'
                  }`}
                >
                  {status === 'connected'
                    ? 'Relais prêt'
                    : status === 'connecting'
                      ? 'Connexion...'
                      : 'Hors ligne'}
                </span>
              </div>
              <p className="text-xs leading-relaxed text-[#94A3B8]">
                Scannez le QR code avec l’appareil photo d’un autre téléphone. Sur le même Wi-Fi / LAN, le flux vidéo passe automatiquement en direct sans retard entre les deux appareils.
              </p>

              {lanUrls.length > 0 && (
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => setUseLanUrl(false)}
                    className={`rounded-md border px-2.5 py-1 text-[11px] font-medium transition-colors ${
                      !useLanUrl
                        ? 'border-[#3B82F6] bg-[#1E3A8A]/40 text-white'
                        : 'border-[#2C333F] bg-[#13161B] text-[#94A3B8]'
                    }`}
                  >
                    Lien web (HTTPS)
                  </button>
                  <button
                    type="button"
                    onClick={() => setUseLanUrl(true)}
                    className={`flex items-center gap-1 rounded-md border px-2.5 py-1 text-[11px] font-medium transition-colors ${
                      useLanUrl
                        ? 'border-[#22C55E] bg-[#0F2417] text-[#4ADE80]'
                        : 'border-[#2C333F] bg-[#13161B] text-[#94A3B8]'
                    }`}
                  >
                    <Wifi className="h-3 w-3" />
                    <span>Réseau local (LAN)</span>
                  </button>
                </div>
              )}

              <div className="flex flex-col gap-2 sm:flex-row">
                <input
                  type="text"
                  readOnly
                  value={camUrl}
                  className="min-h-[38px] flex-1 rounded-lg border border-[#2C333F] bg-[#0D0F12] px-3 font-mono text-[11px] text-[#CBD5E1] outline-none"
                />
                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => void handleCopy()}
                    className="flex min-h-[38px] items-center justify-center gap-1.5 rounded-lg bg-[#16A34A] px-3.5 text-xs font-semibold text-white hover:bg-[#15803D] whitespace-nowrap"
                  >
                    {copied ? (
                      <Check className="h-3.5 w-3.5" />
                    ) : (
                      <Copy className="h-3.5 w-3.5" />
                    )}
                    <span>{copied ? 'Copié' : 'Copier le lien'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={onRegenerateRoom}
                    className="flex h-[38px] w-[38px] items-center justify-center rounded-lg border border-[#2C333F] bg-[#13161B] text-[#94A3B8] hover:text-white"
                    title="Générer un nouveau lien"
                    aria-label="Générer un nouveau lien"
                  >
                    <RefreshCw className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            </div>
          </div>

          {/* Connected Cameras Grid */}
          <div>
            <div className="mb-2.5 flex items-center justify-between">
              <h3 className="text-xs font-semibold text-[#CBD5E1]">
                Téléphones connectés ({cameras.length})
              </h3>
            </div>

            {cameras.length === 0 ? (
              <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-[#2C333F] bg-[#161A20] px-6 py-10 text-center">
                <Smartphone className="h-8 w-8 text-[#64748B]" />
                <p className="mt-2.5 text-sm font-medium text-white">
                  Aucun téléphone connecté
                </p>
                <p className="mt-1 max-w-sm text-xs text-[#94A3B8]">
                  Ouvrez le lien ci-dessus ou scannez le QR code depuis un ou plusieurs téléphones pour les transformer en caméras sans fil.
                </p>
              </div>
            ) : (
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                {cameras.map((cam) => {
                  const isLive = cam.tally === 'live' || cam.onAir;
                  const isPreview = !isLive && cam.tally === 'preview';
                  return (
                    <div
                      key={cam.id}
                      className={`overflow-hidden rounded-xl border bg-[#181C22] transition-colors ${
                        isLive
                          ? 'border-[#22C55E] shadow-[0_0_20px_rgba(34,197,94,0.2)]'
                          : isPreview
                            ? 'border-[#3B82F6]/70'
                            : 'border-[#262B34]'
                      }`}
                    >
                      <div className="relative">
                        <CameraMiniPreview
                          stream={cam.stream}
                          name={cam.name}
                          zoom={cam.zoom || 1}
                        />
                        {isLive && (
                          <div className="absolute left-2.5 top-2.5 flex items-center gap-1.5 rounded-full bg-[#16A34A] px-2.5 py-1 text-[10px] font-bold text-white shadow-lg">
                            <span className="h-2 w-2 rounded-full bg-white animate-pulse" />
                            <span>EN DIRECT</span>
                          </div>
                        )}
                        {isPreview && (
                          <div className="absolute left-2.5 top-2.5 flex items-center gap-1.5 rounded-full bg-[#2563EB]/90 px-2.5 py-1 text-[10px] font-semibold text-white">
                            <span>APERÇU</span>
                          </div>
                        )}
                        {cam.telemetry?.mode === 'lan' && (
                          <div className="absolute right-2 top-2 flex items-center gap-1 rounded bg-[#0F2417]/90 px-1.5 py-0.5 text-[10px] font-semibold text-[#4ADE80] border border-[#22C55E]/40">
                            <Wifi className="h-2.5 w-2.5" />
                            <span>LAN direct</span>
                          </div>
                        )}
                      </div>

                      <div className="space-y-2.5 p-3">
                        <div className="flex items-center justify-between gap-2">
                          <div className="min-w-0">
                            <div className="truncate text-xs font-semibold text-white">
                              {cam.name}
                            </div>
                            <div className="text-[10px] text-[#94A3B8]">
                              {cam.connectionState === 'connected'
                                ? `Connectée · ${formatDuration(cam.joinedAt)} (∞)`
                                : 'Reconnexion...'}
                              {cam.qualityLabel ? ` · ${cam.qualityLabel}` : ''}
                              {cam.videoMuted ? ' · Vidéo en pause' : ''}
                            </div>
                            {cam.telemetry && cam.connectionState === 'connected' && (
                              <div className="mt-0.5 flex flex-wrap items-center gap-x-2 font-mono text-[10px] text-[#64748B]">
                                {cam.telemetry.width && cam.telemetry.height && (
                                  <span className="text-[#CBD5E1]">
                                    {cam.telemetry.width}×{cam.telemetry.height}
                                  </span>
                                )}
                                {cam.telemetry.fps !== null && (
                                  <span>{cam.telemetry.fps} IPS</span>
                                )}
                                {cam.telemetry.bitrateKbps !== null && (
                                  <span>
                                    {(cam.telemetry.bitrateKbps / 1000).toFixed(1)} Mb/s
                                  </span>
                                )}
                                {cam.telemetry.rttMs !== null && (
                                  <span
                                    className={
                                      cam.telemetry.rttMs <= 40
                                        ? 'text-[#4ADE80]'
                                        : 'text-amber-300'
                                    }
                                  >
                                    {cam.telemetry.rttMs} ms
                                  </span>
                                )}
                                {cam.zoom && cam.zoom > 1.05 && (
                                  <span className="text-[#93C5FD]">
                                    Zoom {cam.zoom.toFixed(1)}×
                                  </span>
                                )}
                              </div>
                            )}
                          </div>
                          <div className="flex items-center gap-1 shrink-0">
                            <button
                              type="button"
                              onClick={() => onMuteCamera(cam.id, !cam.audioMuted)}
                              className={`flex h-8 w-8 items-center justify-center rounded-md border ${
                                cam.audioMuted
                                  ? 'border-[#2C333F] bg-[#13161B] text-[#94A3B8]'
                                  : 'border-[#22C55E]/50 bg-[#16A34A]/20 text-[#4ADE80]'
                              }`}
                              title={
                                cam.audioMuted
                                  ? 'Activer le micro de cette caméra'
                                  : 'Couper le micro de cette caméra'
                              }
                            >
                              {cam.audioMuted ? (
                                <MicOff className="h-3.5 w-3.5" />
                              ) : (
                                <Mic className="h-3.5 w-3.5" />
                              )}
                            </button>
                            <button
                              type="button"
                              onClick={() => onKickCamera(cam.id)}
                              className="flex h-8 w-8 items-center justify-center rounded-md border border-[#2C333F] bg-[#13161B] text-[#94A3B8] hover:border-[#E53935]/50 hover:text-[#F87171]"
                              title="Déconnecter ce téléphone"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        </div>

                        <div className="grid grid-cols-2 gap-1.5">
                          <button
                            type="button"
                            onClick={() => onSetCameraLive(cam)}
                            className={`flex min-h-[34px] items-center justify-center gap-1.5 rounded-md text-[11px] font-semibold transition-colors whitespace-nowrap ${
                              isLive
                                ? 'bg-[#16A34A] text-white'
                                : 'border border-[#22C55E]/60 bg-[#0F2417] text-[#86EFAC] hover:bg-[#16A34A] hover:text-white'
                            }`}
                          >
                            <Radio className="h-3 w-3" />
                            <span>
                              {isLive
                                ? 'En direct ✓'
                                : isPreview
                                  ? 'En aperçu'
                                  : 'Mettre en aperçu'}
                            </span>
                          </button>
                          <button
                            type="button"
                            onClick={() => onAddCameraToScene(cam)}
                            className="flex min-h-[34px] items-center justify-center gap-1.5 rounded-md border border-[#2C333F] bg-[#13161B] text-[11px] font-medium text-[#E2E8F0] hover:border-[#3B82F6] hover:text-white whitespace-nowrap"
                          >
                            <Plus className="h-3 w-3" />
                            <span>Ajouter en calque</span>
                          </button>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
