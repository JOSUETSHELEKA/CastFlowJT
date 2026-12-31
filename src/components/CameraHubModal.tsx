import React, { useEffect, useRef, useState } from 'react';
import QRCode from 'qrcode';
import {
  Battery,
  BatteryCharging,
  BatteryFull,
  BatteryLow,
  BatteryMedium,
  Check,
  Copy,
  MessageSquare,
  Mic,
  MicOff,
  Plus,
  Radio,
  RefreshCw,
  Send,
  Smartphone,
  Trash2,
  Wifi,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { buildPhoneCamUrl } from '../engine/duplexClient';
import { DuplexGuestInfo, IntercomMessage } from '../types/studio';

interface CameraHubModalProps {
  roomId: string;
  inviteToken?: string;
  slotRotatedAt?: number;
  status: 'connecting' | 'connected' | 'offline';
  cameras: DuplexGuestInfo[];
  intercomMessages: IntercomMessage[];
  onRegenerateRoom: () => void;
  onRotateInviteToken?: () => void;
  onSetCameraLive: (cam: DuplexGuestInfo) => void;
  onAddCameraToScene: (cam: DuplexGuestInfo) => void;
  onMuteCamera: (camId: string, muted: boolean) => void;
  onKickCamera: (camId: string) => void;
  onZoomCamera: (camId: string, zoom: number) => void;
  onSendIntercom: (text: string, targetId: string | 'all') => void;
  onClose: () => void;
}

const CameraMiniPreview: React.FC<{
  stream?: MediaStream;
  name: string;
  zoom?: number;
  zoomHw?: boolean;
}> = ({ stream, name, zoom = 1, zoomHw = false }) => {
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
          !zoomHw && zoom > 1
            ? { transform: `scale(${zoom})`, transformOrigin: 'center center' }
            : undefined
        }
        className="h-full w-full object-cover transition-transform duration-75"
      />
    </div>
  );
};

function renderBatteryBadge(cam: DuplexGuestInfo) {
  const level = cam.batteryLevel;
  const charging = Boolean(cam.batteryCharging);
  if (typeof level !== 'number') {
    return (
      <span
        className="flex items-center gap-1 rounded bg-[#0D0F12] px-1.5 py-0.5 font-mono text-[10px] text-[#64748B] border border-[#262B34]"
        title="Niveau de batterie non communiqué par ce navigateur (iOS Safari ne le partage pas)"
      >
        <Battery className="h-3 w-3" />
        <span>N/A</span>
      </span>
    );
  }

  const colorClass = charging
    ? 'text-[#38BDF8] border-[#38BDF8]/40 bg-[#0C1D2E]/90'
    : level <= 20
      ? 'text-[#F87171] border-[#EF4444]/50 bg-[#2B1214]/90'
      : level <= 49
        ? 'text-amber-300 border-amber-400/40 bg-[#241D0E]/90'
        : 'text-[#4ADE80] border-[#22C55E]/40 bg-[#0F2417]/90';

  const Icon = charging
    ? BatteryCharging
    : level <= 20
      ? BatteryLow
      : level <= 60
        ? BatteryMedium
        : BatteryFull;

  return (
    <span
      className={`flex items-center gap-1 rounded border px-1.5 py-0.5 font-mono text-[10px] font-bold ${colorClass}`}
      title={
        charging
          ? `Batterie ${level}% (en charge)`
          : `Batterie restante : ${level}%`
      }
    >
      <Icon className="h-3 w-3" />
      <span>{level}%</span>
    </span>
  );
}

const QUICK_CUES = [
  'Cadrez plus serré',
  'Zoom arrière',
  'Plan stable svp',
  'Attention direct !',
  'Super plan 👍',
];

export const CameraHubModal: React.FC<CameraHubModalProps> = ({
  roomId,
  inviteToken,
  slotRotatedAt,
  status,
  cameras,
  intercomMessages,
  onRegenerateRoom,
  onRotateInviteToken,
  onSetCameraLive,
  onAddCameraToScene,
  onMuteCamera,
  onKickCamera,
  onZoomCamera,
  onSendIntercom,
  onClose,
}) => {
  const [qrDataUrl, setQrDataUrl] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [lanUrls, setLanUrls] = useState<string[]>([]);
  const [useLanUrl, setUseLanUrl] = useState(
    () => typeof navigator !== 'undefined' && navigator.onLine === false
  );
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [chatTargetId, setChatTargetId] = useState<string>('all');
  const [chatDraft, setChatDraft] = useState('');
  const chatScrollRef = useRef<HTMLDivElement | null>(null);
  const [localZooms, setLocalZooms] = useState<Record<string, number>>({});

  useEffect(() => {
    const timer = window.setInterval(() => setNowMs(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, []);

  useEffect(() => {
    if (chatScrollRef.current) {
      chatScrollRef.current.scrollTop = chatScrollRef.current.scrollHeight;
    }
  }, [intercomMessages.length]);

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
        // Automatically prefer local LAN URL when offline or running locally
        if (
          (typeof navigator !== 'undefined' && !navigator.onLine) ||
          /^(localhost|127\.0\.0\.1|10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)/.test(
            window.location.hostname
          )
        ) {
          setUseLanUrl(true);
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  const selectedOrigin = useLanUrl && lanUrls[0] ? lanUrls[0] : undefined;
  const camUrl = buildPhoneCamUrl(roomId, selectedOrigin, inviteToken);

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

  const handleZoomChange = (cam: DuplexGuestInfo, nextZoom: number) => {
    const minZ = cam.zoomMin ?? 1;
    const maxZ = cam.zoomMax ?? 4;
    const clamped = Math.max(minZ, Math.min(maxZ, Number(nextZoom.toFixed(2))));
    setLocalZooms((prev) => ({ ...prev, [cam.id]: clamped }));
    onZoomCamera(cam.id, clamped);
  };

  const handleSubmitChat = (e?: React.FormEvent) => {
    e?.preventDefault();
    const text = chatDraft.trim();
    if (!text) return;
    onSendIntercom(text, chatTargetId);
    setChatDraft('');
  };

  const visibleMessages = intercomMessages.filter((m) => {
    if (chatTargetId === 'all') return true;
    return (
      m.senderId === chatTargetId ||
      m.targetId === chatTargetId ||
      m.targetId === 'all'
    );
  });

  const formatClock = (ts: number) => {
    const d = new Date(ts);
    return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
  };

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/75 backdrop-blur-sm sm:items-center sm:p-4">
      <div className="flex max-h-[94vh] w-full max-w-5xl flex-col overflow-hidden rounded-t-2xl border border-[#262B34] bg-[#13161B] text-[#F1F5F9] sm:rounded-xl">
        {/* Header */}
        <div className="flex items-center justify-between gap-4 border-b border-[#232830] px-5 py-4">
          <div className="flex items-center gap-2.5">
            <Smartphone className="h-4 w-4 text-[#22C55E]" />
            <div>
              <h2 className="font-[Manrope] text-base font-semibold text-white">
                Caméras mobiles &amp; flux PC / HDMI ({cameras.length})
              </h2>
              <p className="text-[11px] text-[#94A3B8]">
                Téléphones sans fil, autre ordinateur ou carte de capture HDMI · Zoom distant · Intercom régie.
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
                  className="h-28 w-28 rounded-lg bg-white p-1"
                />
              ) : (
                <div className="flex h-28 w-28 items-center justify-center rounded-lg bg-[#0D0F12] text-[11px] text-[#64748B]">
                  QR Code...
                </div>
              )}
            </div>

            <div className="flex-1 min-w-0 space-y-2.5">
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
                Fonctionne <strong>même sans Internet</strong> sur le même Wi-Fi / point d’accès local. Dès qu’un téléphone utilise ce lien, un <strong>nouveau lien unique</strong> est généré automatiquement pour la caméra suivante (sans déconnecter les précédentes).
              </p>
              {slotRotatedAt && nowMs - slotRotatedAt < 12000 && (
                <div className="inline-flex items-center gap-1.5 rounded-md border border-[#22C55E]/40 bg-[#0F2417] px-2.5 py-1 text-[11px] font-medium text-[#86EFAC]">
                  <Check className="h-3.5 w-3.5 shrink-0" />
                  <span>
                    Lien précédent utilisé — nouveau QR prêt pour un autre téléphone !
                  </span>
                </div>
              )}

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
                  className="min-h-[36px] flex-1 rounded-lg border border-[#2C333F] bg-[#0D0F12] px-3 font-mono text-[11px] text-[#CBD5E1] outline-none"
                />
                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => void handleCopy()}
                    className="flex min-h-[36px] items-center justify-center gap-1.5 rounded-lg bg-[#16A34A] px-3.5 text-xs font-semibold text-white hover:bg-[#15803D] whitespace-nowrap"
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
                    onClick={onRotateInviteToken || onRegenerateRoom}
                    className="flex h-[36px] w-[36px] items-center justify-center rounded-lg border border-[#2C333F] bg-[#13161B] text-[#94A3B8] hover:text-white"
                    title="Générer un nouveau lien pour un autre téléphone"
                    aria-label="Générer un nouveau lien"
                  >
                    <RefreshCw className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
            {/* Connected Cameras Grid */}
            <div className="lg:col-span-7 space-y-3">
              <div className="flex items-center justify-between">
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
                    Ouvrez le lien ci-dessus ou scannez le QR code depuis un ou plusieurs téléphones pour les contrôler ici.
                  </p>
                </div>
              ) : (
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  {cameras.map((cam) => {
                    const isLive = cam.tally === 'live' || cam.onAir;
                    const isPreview = !isLive && cam.tally === 'preview';
                    const zoomMin = cam.zoomMin ?? 1;
                    const zoomMax = cam.zoomMax ?? 4;
                    const currentZoom =
                      localZooms[cam.id] ?? cam.zoom ?? 1;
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
                            zoom={currentZoom}
                            zoomHw={cam.zoomHw}
                          />
                          {isLive && (
                            <div className="absolute left-2 top-2 flex items-center gap-1 rounded-full bg-[#16A34A] px-2 py-0.5 text-[10px] font-bold text-white shadow-lg">
                              <span className="h-1.5 w-1.5 rounded-full bg-white animate-pulse" />
                              <span>DIRECT</span>
                            </div>
                          )}
                          {isPreview && (
                            <div className="absolute left-2 top-2 flex items-center gap-1 rounded-full bg-[#2563EB]/90 px-2 py-0.5 text-[10px] font-semibold text-white">
                              <span>APERÇU</span>
                            </div>
                          )}
                          <div className="absolute right-2 top-2 flex items-center gap-1">
                            {renderBatteryBadge(cam)}
                            {cam.telemetry?.mode === 'lan' && (
                              <div className="flex items-center gap-0.5 rounded bg-[#0F2417]/90 px-1.5 py-0.5 text-[10px] font-semibold text-[#4ADE80] border border-[#22C55E]/40">
                                <Wifi className="h-2.5 w-2.5" />
                                <span>LAN</span>
                              </div>
                            )}
                          </div>
                        </div>

                        <div className="space-y-2.5 p-3">
                          <div className="flex items-center justify-between gap-2">
                            <div className="min-w-0">
                              <div className="truncate text-xs font-semibold text-white">
                                {cam.name}
                              </div>
                              <div className="text-[10px] text-[#94A3B8]">
                                {cam.connectionState === 'connected'
                                  ? `Connectée · ${formatDuration(cam.joinedAt)}`
                                  : 'Reconnexion...'}
                                {cam.qualityLabel ? ` · ${cam.qualityLabel}` : ''}
                              </div>
                              {cam.telemetry &&
                                cam.connectionState === 'connected' && (
                                  <div className="mt-0.5 flex flex-wrap items-center gap-x-2 font-mono text-[10px] text-[#64748B]">
                                    {cam.telemetry.width &&
                                      cam.telemetry.height && (
                                        <span className="text-[#CBD5E1]">
                                          {cam.telemetry.width}×
                                          {cam.telemetry.height}
                                        </span>
                                      )}
                                    {cam.telemetry.fps !== null && (
                                      <span>{cam.telemetry.fps} IPS</span>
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
                                  </div>
                                )}
                            </div>
                            <div className="flex items-center gap-1 shrink-0">
                              <button
                                type="button"
                                onClick={() => setChatTargetId(cam.id)}
                                className={`flex h-7 w-7 items-center justify-center rounded-md border ${
                                  chatTargetId === cam.id
                                    ? 'border-[#3B82F6] bg-[#3B82F6]/25 text-[#93C5FD]'
                                    : 'border-[#2C333F] bg-[#13161B] text-[#94A3B8] hover:text-white'
                                }`}
                                title="Écrire un message privé à cette caméra"
                              >
                                <MessageSquare className="h-3.5 w-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() =>
                                  onMuteCamera(cam.id, !cam.audioMuted)
                                }
                                className={`flex h-7 w-7 items-center justify-center rounded-md border ${
                                  cam.audioMuted
                                    ? 'border-[#2C333F] bg-[#13161B] text-[#94A3B8]'
                                    : 'border-[#22C55E]/50 bg-[#16A34A]/20 text-[#4ADE80]'
                                }`}
                                title={
                                  cam.audioMuted
                                    ? 'Activer le micro'
                                    : 'Couper le micro'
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
                                className="flex h-7 w-7 items-center justify-center rounded-md border border-[#2C333F] bg-[#13161B] text-[#94A3B8] hover:border-[#E53935]/50 hover:text-[#F87171]"
                                title="Déconnecter ce téléphone"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </button>
                            </div>
                          </div>

                          {/* Remote Zoom Control from Control Room (Régie) */}
                          <div className="rounded-lg border border-[#262B34] bg-[#111419] px-2.5 py-2 space-y-1">
                            <div className="flex items-center justify-between text-[10px]">
                              <span className="font-semibold text-[#CBD5E1]">
                                Zoom régie{' '}
                                <span className="text-[#64748B] font-normal">
                                  ({cam.zoomHw ? 'Optique' : 'Numérique'})
                                </span>
                              </span>
                              <button
                                type="button"
                                onClick={() => handleZoomChange(cam, 1)}
                                className="font-mono font-bold text-[#93C5FD] hover:text-white"
                                title="Réinitialiser à 1×"
                              >
                                {currentZoom.toFixed(1)}×
                              </button>
                            </div>
                            <div className="flex items-center gap-1.5">
                              <button
                                type="button"
                                onClick={() =>
                                  handleZoomChange(cam, currentZoom - 0.2)
                                }
                                className="flex h-6 w-6 shrink-0 items-center justify-center rounded border border-[#2C333F] bg-[#181C22] text-[#CBD5E1] hover:text-white"
                                aria-label="Dézoomer"
                              >
                                <ZoomOut className="h-3 w-3" />
                              </button>
                              <input
                                type="range"
                                min={zoomMin}
                                max={zoomMax}
                                step={0.1}
                                value={currentZoom}
                                onChange={(e) =>
                                  handleZoomChange(
                                    cam,
                                    parseFloat(e.target.value)
                                  )
                                }
                                className="studio-slider studio-slider-accent flex-1"
                                aria-label={`Zoom à distance ${cam.name}`}
                              />
                              <button
                                type="button"
                                onClick={() =>
                                  handleZoomChange(cam, currentZoom + 0.2)
                                }
                                className="flex h-6 w-6 shrink-0 items-center justify-center rounded border border-[#2C333F] bg-[#181C22] text-[#CBD5E1] hover:text-white"
                                aria-label="Zoomer"
                              >
                                <ZoomIn className="h-3 w-3" />
                              </button>
                            </div>
                          </div>

                          <div className="grid grid-cols-2 gap-1.5">
                            <button
                              type="button"
                              onClick={() => onSetCameraLive(cam)}
                              className={`flex min-h-[32px] items-center justify-center gap-1 rounded-md text-[11px] font-semibold transition-colors whitespace-nowrap ${
                                isLive
                                  ? 'bg-[#16A34A] text-white'
                                  : 'border border-[#22C55E]/60 bg-[#0F2417] text-[#86EFAC] hover:bg-[#16A34A] hover:text-white'
                              }`}
                            >
                              <Radio className="h-3 w-3" />
                              <span>
                                {isLive
                                  ? 'En direct'
                                  : isPreview
                                    ? 'En aperçu'
                                    : 'Aperçu'}
                              </span>
                            </button>
                            <button
                              type="button"
                              onClick={() => onAddCameraToScene(cam)}
                              className="flex min-h-[32px] items-center justify-center gap-1 rounded-md border border-[#2C333F] bg-[#13161B] text-[11px] font-medium text-[#E2E8F0] hover:border-[#3B82F6] hover:text-white whitespace-nowrap"
                            >
                              <Plus className="h-3 w-3" />
                              <span>Calque</span>
                            </button>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Private Off-Air Intercom Chat with Phone Cameras */}
            <div className="flex flex-col rounded-xl border border-[#262B34] bg-[#0F1216] overflow-hidden lg:col-span-5 min-h-[320px] max-h-[460px]">
              <div className="flex items-center justify-between gap-2 border-b border-[#232830] px-3.5 py-2.5">
                <div className="flex items-center gap-2 min-w-0">
                  <MessageSquare className="h-4 w-4 text-[#60A5FA] shrink-0" />
                  <div className="min-w-0">
                    <div className="text-xs font-semibold text-white truncate">
                      Intercom privé (hors direct)
                    </div>
                    <div className="text-[10px] text-[#94A3B8]">
                      Jamais affiché à l’antenne
                    </div>
                  </div>
                </div>
                <select
                  value={chatTargetId}
                  onChange={(e) => setChatTargetId(e.target.value)}
                  className="max-w-[140px] rounded border border-[#2C333F] bg-[#161A20] px-2 py-1 text-[11px] text-[#E2E8F0] outline-none"
                >
                  <option value="all">Toutes caméras</option>
                  {cameras.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>
              </div>

              <div
                ref={chatScrollRef}
                className="flex-1 overflow-y-auto p-3 space-y-2"
              >
                {visibleMessages.length === 0 ? (
                  <div className="flex h-full flex-col items-center justify-center py-8 text-center text-[11px] text-[#64748B]">
                    Écrivez une consigne à un cadreur.
                    <br />
                    Il peut vous répondre ici en privé.
                  </div>
                ) : (
                  visibleMessages.map((msg) => {
                    const isStudio = msg.sender === 'studio';
                    const targetLabel =
                      isStudio && msg.targetId && msg.targetId !== 'all'
                        ? cameras.find((c) => c.id === msg.targetId)?.name ||
                          'Caméra'
                        : isStudio
                          ? 'Toutes'
                          : '';
                    return (
                      <div
                        key={msg.id}
                        className={`flex flex-col ${
                          isStudio ? 'items-end' : 'items-start'
                        }`}
                      >
                        <div className="mb-0.5 flex items-center gap-1.5 text-[10px] text-[#64748B]">
                          <span className="font-semibold text-[#94A3B8]">
                            {isStudio ? `Régie → ${targetLabel}` : msg.senderName}
                          </span>
                          <span>{formatClock(msg.at)}</span>
                        </div>
                        <div
                          className={`max-w-[88%] rounded-lg px-3 py-1.5 text-xs ${
                            isStudio
                              ? 'bg-[#2563EB] text-white'
                              : 'border border-[#2C333F] bg-[#181C22] text-[#F1F5F9]'
                          }`}
                        >
                          {msg.text}
                        </div>
                      </div>
                    );
                  })
                )}
              </div>

              {/* Quick cues */}
              <div className="flex gap-1 overflow-x-auto border-t border-[#1E242E] px-2.5 py-1.5">
                {QUICK_CUES.map((cue) => (
                  <button
                    key={cue}
                    type="button"
                    disabled={cameras.length === 0}
                    onClick={() => onSendIntercom(cue, chatTargetId)}
                    className="shrink-0 rounded-full border border-[#2C333F] bg-[#161A20] px-2 py-0.5 text-[10px] text-[#CBD5E1] hover:border-[#3B82F6] hover:text-white disabled:opacity-40"
                  >
                    {cue}
                  </button>
                ))}
              </div>

              <form
                onSubmit={handleSubmitChat}
                className="flex items-center gap-1.5 border-t border-[#232830] p-2.5"
              >
                <input
                  type="text"
                  value={chatDraft}
                  onChange={(e) => setChatDraft(e.target.value)}
                  maxLength={300}
                  placeholder="Écrire un message privé…"
                  className="min-w-0 flex-1 rounded-lg border border-[#2C333F] bg-[#13161B] px-3 py-2 text-xs text-white placeholder:text-[#64748B] outline-none focus:border-[#3B82F6]"
                />
                <button
                  type="submit"
                  disabled={!chatDraft.trim() || cameras.length === 0}
                  className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-[#2563EB] text-white hover:bg-[#1D4ED8] disabled:opacity-40"
                  aria-label="Envoyer le message privé"
                >
                  <Send className="h-3.5 w-3.5" />
                </button>
              </form>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
