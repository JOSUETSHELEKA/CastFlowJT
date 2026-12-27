import React, { useEffect, useRef, useState } from 'react';
import QRCode from 'qrcode';
import {
  ArrowDown,
  ArrowUp,
  BatteryCharging,
  BatteryMedium,
  Check,
  Copy,
  ExternalLink,
  Eye,
  EyeOff,
  FlipHorizontal,
  Grid,
  Maximize2,
  Monitor,
  Pin,
  Radio,
  SlidersHorizontal,
  Smartphone,
  Square,
  Tablet,
  Wifi,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import {
  CameraFeedItem,
  CameraReturnConfig,
  CameraReturnLayoutMode,
  CameraReturnTileAspect,
  renderCameraReturnCanvas,
} from '../engine/cameraReturnRenderer';

interface CameraReturnModalProps {
  feeds: CameraFeedItem[];
  config: CameraReturnConfig;
  viewersCount: number;
  connected: boolean;
  onChangeConfig: (patch: Partial<CameraReturnConfig>) => void;
  onEnterFullscreen: () => void;
  onSelectFeedForPreview?: (feed: CameraFeedItem) => void;
  onSetPhoneZoom?: (guestId: string, zoom: number) => void;
  onClose: () => void;
}

const LAYOUT_OPTIONS: { id: CameraReturnLayoutMode; label: string }[] = [
  { id: 'auto', label: 'Auto' },
  { id: '1x1', label: '1×1' },
  { id: '2x1', label: '2×1' },
  { id: '2x2', label: '2×2' },
  { id: '3x2', label: '3×2' },
  { id: '3x3', label: '3×3' },
  { id: '4x2', label: '4×2' },
  { id: '1+3', label: '1+3' },
  { id: '1+5', label: '1+5' },
  { id: 'custom', label: 'Perso' },
];

const ASPECT_OPTIONS: { id: CameraReturnTileAspect; label: string }[] = [
  { id: '16:9', label: '16:9' },
  { id: '4:3', label: '4:3' },
  { id: '9:16', label: '9:16' },
  { id: 'fill', label: 'Remplir' },
];

const KIND_BADGE: Record<CameraFeedItem['kind'], string> = {
  camera: 'Webcam',
  phoneCam: 'Mobile',
  guest: 'Duplex',
  screen: 'Écran',
  gameCapture: 'Jeu',
  streamLink: 'Flux',
};

export const CameraReturnModal: React.FC<CameraReturnModalProps> = ({
  feeds,
  config,
  viewersCount,
  connected,
  onChangeConfig,
  onEnterFullscreen,
  onSelectFeedForPreview,
  onSetPhoneZoom,
  onClose,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const feedsRef = useRef(feeds);
  const configRef = useRef(config);
  feedsRef.current = feeds;
  configRef.current = config;

  const [tab, setTab] = useState<'layout' | 'cameras' | 'share'>('layout');
  const [qrDataUrl, setQrDataUrl] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [lanUrls, setLanUrls] = useState<string[]>([]);
  const [useLanUrl, setUseLanUrl] = useState(false);

  // Live preview render loop inside modal
  useEffect(() => {
    let rafId = 0;
    let lastDraw = 0;
    const draw = (now: number) => {
      if (now - lastDraw >= 125) {
        lastDraw = now;
        const canvas = canvasRef.current;
        if (canvas && !document.hidden) {
          const rect = canvas.getBoundingClientRect();
          const scale = Math.min(1, 854 / Math.max(1, rect.width));
          const cw = Math.max(320, Math.round(rect.width * scale));
          const ch = Math.max(180, Math.round(rect.height * scale));
          if (canvas.width !== cw || canvas.height !== ch) {
            canvas.width = cw;
            canvas.height = ch;
          }
          const ctx = canvas.getContext('2d');
          if (ctx) {
            renderCameraReturnCanvas(ctx, cw, ch, feedsRef.current, configRef.current, now);
          }
        }
      }
      rafId = requestAnimationFrame(draw);
    };
    rafId = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(rafId);
  }, []);

  // Fetch local Wi-Fi URLs for phone/tablet sharing
  useEffect(() => {
    let active = true;
    fetch('/api/network/info')
      .then((r) => (r.ok ? r.json() : null))
      .then((data: { lanIps?: string[]; port?: number } | null) => {
        if (!active || !data?.lanIps?.length) return;
        const port = data.port || 3000;
        setLanUrls(data.lanIps.map((ip) => `http://${ip}:${port}`));
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  const origin =
    useLanUrl && lanUrls[0]
      ? lanUrls[0]
      : typeof window !== 'undefined'
        ? window.location.origin
        : '';
  const shareUrl = `${origin}/?projector=${encodeURIComponent(config.roomId)}&view=cameras`;

  useEffect(() => {
    let active = true;
    QRCode.toDataURL(shareUrl, {
      margin: 1,
      width: 220,
      color: { dark: '#0B0F17', light: '#FFFFFF' },
    })
      .then((url) => {
        if (active) setQrDataUrl(url);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [shareUrl]);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(shareUrl);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      // ignore
    }
  };

  // Ordered list reflecting config.feedOrder
  const orderedFeeds = (() => {
    const orderMap = new Map(config.feedOrder.map((id, i) => [id, i]));
    return [...feeds].sort((a, b) => {
      const ia = orderMap.has(a.id) ? orderMap.get(a.id)! : 10000;
      const ib = orderMap.has(b.id) ? orderMap.get(b.id)! : 10000;
      return ia - ib;
    });
  })();

  const toggleFeedHidden = (feedId: string) => {
    const hidden = new Set(config.hiddenFeedIds);
    if (hidden.has(feedId)) hidden.delete(feedId);
    else hidden.add(feedId);
    onChangeConfig({ hiddenFeedIds: Array.from(hidden) });
  };

  const moveFeed = (feedId: string, dir: 'up' | 'down') => {
    const ids = orderedFeeds.map((f) => f.id);
    const idx = ids.indexOf(feedId);
    if (idx === -1) return;
    const target = dir === 'up' ? idx - 1 : idx + 1;
    if (target < 0 || target >= ids.length) return;
    const [item] = ids.splice(idx, 1);
    ids.splice(target, 0, item);
    onChangeConfig({ feedOrder: ids });
  };

  const activeCount = feeds.filter((f) => f.active).length;
  const visibleCount = feeds.filter((f) => !config.hiddenFeedIds.includes(f.id)).length;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-2 backdrop-blur-sm sm:p-4">
      <div className="flex h-[94vh] w-full max-w-6xl flex-col overflow-hidden rounded-xl border border-[#262B34] bg-[#0F1216] text-[#F1F5F9] shadow-2xl">
        {/* Header */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#232830] bg-[#13161B] px-4 py-3 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <Grid className="h-4 w-4 text-[#60A5FA] shrink-0" />
            <div className="min-w-0">
              <h2 className="font-[Manrope] text-sm font-semibold text-white truncate">
                Écran de retour caméras
              </h2>
              <p className="text-[11px] text-[#94A3B8] truncate">
                {activeCount} active(s) · {visibleCount} affichée(s) · Disposition : {config.layoutMode.toUpperCase()}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => onChangeConfig({ active: !config.active })}
              className={`flex h-8 items-center gap-1.5 rounded-md px-3 text-xs font-semibold text-white transition-colors whitespace-nowrap ${
                config.active
                  ? 'bg-[#E53935] hover:bg-[#DC2626]'
                  : 'bg-[#16A34A] hover:bg-[#15803D]'
              }`}
              title="Diffuser ce retour vers un autre écran, téléphone ou tablette"
            >
              {config.active ? (
                <>
                  <Square className="h-3 w-3 fill-current" />
                  <span>
                    Envoi actif{viewersCount > 0 ? ` (${viewersCount})` : ''}
                  </span>
                </>
              ) : (
                <>
                  <Radio className="h-3.5 w-3.5" />
                  <span>Envoyer (Écran / Mobile)</span>
                </>
              )}
            </button>
            <button
              type="button"
              onClick={onEnterFullscreen}
              className="flex h-8 items-center gap-1.5 rounded-md border border-[#2C333F] bg-[#181C22] px-3 text-xs font-medium text-[#E2E8F0] hover:bg-[#232830] whitespace-nowrap"
              title="Afficher le retour caméras en plein écran"
            >
              <Maximize2 className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Plein écran</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              className="flex h-8 w-8 items-center justify-center rounded-md text-[#94A3B8] hover:bg-[#232830] hover:text-white"
              aria-label="Fermer"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Main body: live grid + adaptable control rail */}
        <div className="flex min-h-0 flex-1 flex-col lg:flex-row">
          {/* Live canvas return wall */}
          <div className="flex min-h-[220px] flex-1 flex-col bg-[#090B0E] p-2.5 sm:p-3">
            <div className="relative flex-1 min-h-0 overflow-hidden rounded-lg border border-[#232830] bg-black">
              <canvas
                ref={canvasRef}
                className="h-full w-full object-contain"
              />
            </div>

            {/* Quick preset bar under preview */}
            <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 shrink-0">
              <div className="flex flex-wrap items-center gap-1">
                {LAYOUT_OPTIONS.map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => onChangeConfig({ layoutMode: opt.id })}
                    className={`h-7 rounded-md border px-2 text-[11px] font-medium transition-colors ${
                      config.layoutMode === opt.id
                        ? 'border-[#3B82F6] bg-[#3B82F6]/20 text-white'
                        : 'border-[#262B34] bg-[#151920] text-[#94A3B8] hover:text-white'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => onChangeConfig({ mirrorAll: !config.mirrorAll })}
                  className={`flex h-7 items-center gap-1 rounded-md border px-2 text-[11px] font-medium ${
                    config.mirrorAll
                      ? 'border-[#3B82F6] bg-[#3B82F6]/20 text-white'
                      : 'border-[#262B34] bg-[#151920] text-[#94A3B8] hover:text-white'
                  }`}
                  title="Inverser toutes les caméras en miroir"
                >
                  <FlipHorizontal className="h-3 w-3" />
                  <span>Miroir</span>
                </button>
              </div>
            </div>
          </div>

          {/* Right control drawer */}
          <div className="flex w-full shrink-0 flex-col border-t border-[#232830] bg-[#13161B] lg:w-[360px] lg:border-l lg:border-t-0 max-h-[45vh] lg:max-h-none">
            {/* Tabs */}
            <div className="grid grid-cols-3 border-b border-[#232830] text-xs font-medium shrink-0">
              {[
                { id: 'layout', label: 'Disposition', icon: SlidersHorizontal },
                { id: 'cameras', label: `Caméras (${feeds.length})`, icon: Monitor },
                { id: 'share', label: 'Diffuser', icon: Smartphone },
              ].map((t) => {
                const Icon = t.icon;
                const active = tab === t.id;
                return (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => setTab(t.id as 'layout' | 'cameras' | 'share')}
                    className={`flex h-10 items-center justify-center gap-1.5 border-b-2 transition-colors ${
                      active
                        ? 'border-[#3B82F6] bg-[#181C22] text-white'
                        : 'border-transparent text-[#94A3B8] hover:text-white'
                    }`}
                  >
                    <Icon className="h-3.5 w-3.5" />
                    <span className="truncate">{t.label}</span>
                  </button>
                );
              })}
            </div>

            {/* Tab content */}
            <div className="flex-1 overflow-y-auto p-4 space-y-4">
              {tab === 'layout' && (
                <>
                  {config.layoutMode === 'custom' && (
                    <label className="block text-xs">
                      <span className="mb-1.5 flex items-center justify-between text-[#CBD5E1]">
                        <span>Nombre de colonnes</span>
                        <span className="font-mono text-[#60A5FA]">{config.customCols}</span>
                      </span>
                      <input
                        type="range"
                        min={1}
                        max={6}
                        step={1}
                        value={config.customCols}
                        onChange={(e) =>
                          onChangeConfig({ customCols: Number(e.target.value) })
                        }
                        className="studio-slider w-full"
                      />
                    </label>
                  )}

                  <div>
                    <span className="mb-1.5 block text-xs font-medium text-[#CBD5E1]">
                      Format des vignettes
                    </span>
                    <div className="grid grid-cols-4 gap-1.5">
                      {ASPECT_OPTIONS.map((a) => (
                        <button
                          key={a.id}
                          type="button"
                          onClick={() => onChangeConfig({ tileAspect: a.id })}
                          className={`h-8 rounded-md border text-[11px] font-medium ${
                            config.tileAspect === a.id
                              ? 'border-[#3B82F6] bg-[#3B82F6]/20 text-white'
                              : 'border-[#262B34] bg-[#181C22] text-[#94A3B8] hover:text-white'
                          }`}
                        >
                          {a.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  <label className="block text-xs">
                    <span className="mb-1.5 flex items-center justify-between text-[#CBD5E1]">
                      <span>Espacement des cadres</span>
                      <span className="font-mono text-[#94A3B8]">{config.gap} px</span>
                    </span>
                    <input
                      type="range"
                      min={0}
                      max={28}
                      step={2}
                      value={config.gap}
                      onChange={(e) =>
                        onChangeConfig({ gap: Number(e.target.value) })
                      }
                      className="studio-slider w-full"
                    />
                  </label>

                  <div className="space-y-2 rounded-lg border border-[#232830] bg-[#181C22] p-3 text-xs">
                    {[
                      {
                        key: 'showLabels' as const,
                        label: 'Afficher les noms des caméras',
                      },
                      {
                        key: 'showTally' as const,
                        label: 'Contours & tally (DIRECT / APERÇU)',
                      },
                      {
                        key: 'showBattery' as const,
                        label: 'Afficher la batterie des téléphones',
                      },
                      {
                        key: 'showClock' as const,
                        label: 'Bandeau horloge & compteur',
                      },
                      {
                        key: 'mirrorAll' as const,
                        label: 'Mode miroir (retour présentateur)',
                      },
                    ].map((row) => (
                      <label
                        key={row.key}
                        className="flex cursor-pointer items-center justify-between gap-2 text-[#CBD5E1]"
                      >
                        <span>{row.label}</span>
                        <input
                          type="checkbox"
                          checked={config[row.key]}
                          onChange={(e) =>
                            onChangeConfig({ [row.key]: e.target.checked })
                          }
                          className="h-4 w-4 accent-[#3B82F6]"
                        />
                      </label>
                    ))}
                  </div>

                  <div className="flex items-center justify-between rounded-lg border border-[#232830] bg-[#181C22] px-3 py-2 text-xs">
                    <span className="text-[#CBD5E1]">Couleur de fond</span>
                    <div className="flex items-center gap-1.5">
                      {['#090B0E', '#000000', '#111827', '#1E293B'].map((col) => (
                        <button
                          key={col}
                          type="button"
                          onClick={() => onChangeConfig({ bgColor: col })}
                          style={{ backgroundColor: col }}
                          className={`h-6 w-6 rounded border ${
                            config.bgColor === col
                              ? 'border-[#3B82F6] ring-1 ring-[#3B82F6]'
                              : 'border-[#3A4352]'
                          }`}
                          aria-label={`Fond ${col}`}
                        />
                      ))}
                    </div>
                  </div>
                </>
              )}

              {tab === 'cameras' && (
                <div className="space-y-2">
                  {orderedFeeds.length === 0 ? (
                    <p className="rounded-lg border border-[#232830] bg-[#181C22] p-4 text-center text-xs text-[#94A3B8]">
                      Aucune caméra détectée pour le moment. Activez une webcam, une caméra mobile, une capture d’écran ou un invité duplex.
                    </p>
                  ) : (
                    orderedFeeds.map((feed, idx) => {
                      const isHidden = config.hiddenFeedIds.includes(feed.id);
                      const isPinned = config.pinnedFeedId === feed.id;
                      return (
                        <div
                          key={feed.id}
                          className={`rounded-lg border p-2.5 text-xs transition-colors ${
                            isPinned
                              ? 'border-[#3B82F6] bg-[#3B82F6]/10'
                              : 'border-[#232830] bg-[#181C22]'
                          } ${isHidden ? 'opacity-55' : ''}`}
                        >
                          <div className="flex items-center justify-between gap-2">
                            <div className="min-w-0 flex-1">
                              <div className="flex items-center gap-1.5">
                                <span
                                  className={`h-2 w-2 shrink-0 rounded-full ${
                                    feed.tally === 'live'
                                      ? 'bg-[#E53935]'
                                      : feed.tally === 'preview'
                                        ? 'bg-[#22C55E]'
                                        : feed.active
                                          ? 'bg-[#3B82F6]'
                                          : 'bg-[#475569]'
                                  }`}
                                />
                                <span className="truncate font-semibold text-white">
                                  {feed.name}
                                </span>
                              </div>
                              <div className="mt-0.5 flex flex-wrap items-center gap-2 text-[10px] text-[#94A3B8]">
                                <span>{KIND_BADGE[feed.kind]}</span>
                                <span>{feed.active ? 'Signal actif' : 'En attente'}</span>
                                {typeof feed.batteryPct === 'number' && (
                                  <span className="inline-flex items-center gap-0.5 font-mono text-[#CBD5E1]">
                                    {feed.batteryCharging ? (
                                      <BatteryCharging className="h-3 w-3 text-[#4ADE80]" />
                                    ) : (
                                      <BatteryMedium className="h-3 w-3 text-[#94A3B8]" />
                                    )}
                                    {Math.round(feed.batteryPct)}%
                                  </span>
                                )}
                              </div>
                            </div>

                            <div className="flex items-center gap-0.5 shrink-0">
                              <button
                                type="button"
                                onClick={() =>
                                  onChangeConfig({
                                    pinnedFeedId: isPinned ? null : feed.id,
                                  })
                                }
                                className={`flex h-7 w-7 items-center justify-center rounded ${
                                  isPinned
                                    ? 'bg-[#3B82F6]/25 text-[#93C5FD]'
                                    : 'text-[#64748B] hover:bg-[#232830] hover:text-white'
                                }`}
                                title="Épingler en caméra principale (Focus)"
                              >
                                <Pin className="h-3.5 w-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => moveFeed(feed.id, 'up')}
                                disabled={idx === 0}
                                className="flex h-7 w-7 items-center justify-center rounded text-[#64748B] hover:bg-[#232830] hover:text-white disabled:opacity-30"
                                title="Monter"
                              >
                                <ArrowUp className="h-3.5 w-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => moveFeed(feed.id, 'down')}
                                disabled={idx === orderedFeeds.length - 1}
                                className="flex h-7 w-7 items-center justify-center rounded text-[#64748B] hover:bg-[#232830] hover:text-white disabled:opacity-30"
                                title="Descendre"
                              >
                                <ArrowDown className="h-3.5 w-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => toggleFeedHidden(feed.id)}
                                className="flex h-7 w-7 items-center justify-center rounded text-[#64748B] hover:bg-[#232830] hover:text-white"
                                title={isHidden ? 'Afficher dans le retour' : 'Masquer du retour'}
                              >
                                {isHidden ? (
                                  <EyeOff className="h-3.5 w-3.5 text-amber-400" />
                                ) : (
                                  <Eye className="h-3.5 w-3.5" />
                                )}
                              </button>
                            </div>
                          </div>

                          {/* Quick controls: send to Preview or remote phone zoom */}
                          <div className="mt-2 flex flex-wrap items-center justify-between gap-2 border-t border-[#232830] pt-2">
                            {onSelectFeedForPreview && (
                              <button
                                type="button"
                                onClick={() => onSelectFeedForPreview(feed)}
                                className="rounded border border-[#2C333F] bg-[#13161B] px-2 py-1 text-[10px] font-medium text-[#CBD5E1] hover:border-[#3B82F6] hover:text-white"
                              >
                                Envoyer en aperçu
                              </button>
                            )}
                            {feed.kind === 'phoneCam' && feed.guestId && onSetPhoneZoom && (
                              <div className="flex items-center gap-1">
                                <button
                                  type="button"
                                  onClick={() =>
                                    onSetPhoneZoom(
                                      feed.guestId!,
                                      Math.max(1, Number(((feed.zoom || 1) - 0.25).toFixed(2)))
                                    )
                                  }
                                  className="flex h-6 w-6 items-center justify-center rounded border border-[#2C333F] bg-[#13161B] text-[#CBD5E1] hover:text-white"
                                  title="Dézoomer la caméra mobile"
                                >
                                  <ZoomOut className="h-3 w-3" />
                                </button>
                                <span className="min-w-[32px] text-center font-mono text-[10px] text-[#94A3B8]">
                                  {(feed.zoom || 1).toFixed(1)}×
                                </span>
                                <button
                                  type="button"
                                  onClick={() =>
                                    onSetPhoneZoom(
                                      feed.guestId!,
                                      Math.min(4, Number(((feed.zoom || 1) + 0.25).toFixed(2)))
                                    )
                                  }
                                  className="flex h-6 w-6 items-center justify-center rounded border border-[#2C333F] bg-[#13161B] text-[#CBD5E1] hover:text-white"
                                  title="Zoomer la caméra mobile"
                                >
                                  <ZoomIn className="h-3 w-3" />
                                </button>
                              </div>
                            )}
                          </div>
                        </div>
                      );
                    })
                  )}
                </div>
              )}

              {tab === 'share' && (
                <div className="space-y-4">
                  <div className="rounded-lg border border-[#232830] bg-[#181C22] p-3 space-y-2.5">
                    <div className="flex items-center gap-2 text-xs font-semibold text-white">
                      <Monitor className="h-4 w-4 text-[#60A5FA]" />
                      <span>Autre écran / Vidéoprojecteur</span>
                    </div>
                    <p className="text-[11px] leading-relaxed text-[#94A3B8]">
                      Ouvrez ce retour caméras seul dans une nouvelle fenêtre ou onglet, puis déplacez-le sur votre 2ᵉ écran.
                    </p>
                    <div className="flex flex-wrap gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          if (!config.active) onChangeConfig({ active: true });
                          onEnterFullscreen();
                        }}
                        className="flex h-8 flex-1 items-center justify-center gap-1.5 rounded-md bg-[#3B82F6] px-3 text-xs font-semibold text-white hover:bg-[#2563EB] whitespace-nowrap"
                      >
                        <Maximize2 className="h-3.5 w-3.5" />
                        <span>Plein écran ici</span>
                      </button>
                      <a
                        href={shareUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        onClick={() => {
                          if (!config.active) onChangeConfig({ active: true });
                        }}
                        className="flex h-8 flex-1 items-center justify-center gap-1.5 rounded-md border border-[#3B82F6]/50 bg-[#3B82F6]/10 px-3 text-xs font-semibold text-[#93C5FD] hover:bg-[#3B82F6]/20 hover:text-white whitespace-nowrap"
                      >
                        <ExternalLink className="h-3.5 w-3.5" />
                        <span>2ᵉ écran / Fenêtre</span>
                      </a>
                    </div>
                  </div>

                  <div className="rounded-lg border border-[#232830] bg-[#181C22] p-3 space-y-3">
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2 text-xs font-semibold text-white">
                        <Tablet className="h-4 w-4 text-[#4ADE80]" />
                        <span>Téléphone ou Tablette</span>
                      </div>
                      <button
                        type="button"
                        onClick={() => onChangeConfig({ active: !config.active })}
                        className={`rounded-md px-2.5 py-1 text-[11px] font-semibold text-white ${
                          config.active
                            ? 'bg-[#E53935] hover:bg-[#DC2626]'
                            : 'bg-[#16A34A] hover:bg-[#15803D]'
                        }`}
                      >
                        {config.active ? 'Arrêter' : 'Activer'}
                      </button>
                    </div>

                    <div className="mx-auto flex h-[170px] w-[170px] items-center justify-center rounded-lg bg-white p-2">
                      {qrDataUrl ? (
                        <img
                          src={qrDataUrl}
                          alt="QR code retour caméras"
                          className="h-full w-full object-contain"
                        />
                      ) : (
                        <span className="text-[11px] text-slate-500">Chargement…</span>
                      )}
                    </div>

                    <p className="text-[11px] leading-relaxed text-[#94A3B8]">
                      Scannez avec votre téléphone ou tablette pour voir toutes les caméras en direct (écran isolé sans interface du studio).
                    </p>

                    <div className="flex items-center gap-1.5">
                      <input
                        type="text"
                        readOnly
                        value={shareUrl}
                        className="min-w-0 flex-1 rounded-md border border-[#2C333F] bg-[#0D0F12] px-2 py-1.5 font-mono text-[10px] text-[#E2E8F0]"
                      />
                      <button
                        type="button"
                        onClick={() => void handleCopy()}
                        className="flex h-8 shrink-0 items-center gap-1 rounded-md border border-[#2C333F] bg-[#13161B] px-2.5 text-[11px] font-medium text-white hover:bg-[#232830]"
                      >
                        {copied ? (
                          <>
                            <Check className="h-3.5 w-3.5 text-[#4ADE80]" />
                            <span>Copié</span>
                          </>
                        ) : (
                          <>
                            <Copy className="h-3.5 w-3.5" />
                            <span>Copier</span>
                          </>
                        )}
                      </button>
                    </div>

                    {lanUrls.length > 0 && (
                      <label className="flex cursor-pointer items-center gap-2 text-[11px] text-[#94A3B8]">
                        <input
                          type="checkbox"
                          checked={useLanUrl}
                          onChange={(e) => setUseLanUrl(e.target.checked)}
                          className="h-3.5 w-3.5 accent-[#3B82F6]"
                        />
                        <Wifi className="h-3 w-3 text-[#60A5FA]" />
                        <span className="truncate">Wi-Fi local ({lanUrls[0]})</span>
                      </label>
                    )}

                    <div className="grid grid-cols-2 gap-2">
                      <label className="text-[11px] text-[#94A3B8]">
                        <span className="mb-1 block">Cadence</span>
                        <select
                          value={config.fps}
                          onChange={(e) =>
                            onChangeConfig({
                              fps: Number(e.target.value) as 15 | 10 | 5,
                            })
                          }
                          className="w-full h-8 rounded border border-[#2C333F] bg-[#0D0F12] px-2 text-xs text-white"
                        >
                          <option value={15}>15 IPS</option>
                          <option value={10}>10 IPS</option>
                          <option value={5}>5 IPS</option>
                        </select>
                      </label>
                      <label className="text-[11px] text-[#94A3B8]">
                        <span className="mb-1 block">
                          Qualité ({Math.round(config.quality * 100)}%)
                        </span>
                        <input
                          type="range"
                          min={0.45}
                          max={0.85}
                          step={0.05}
                          value={config.quality}
                          onChange={(e) =>
                            onChangeConfig({ quality: Number(e.target.value) })
                          }
                          className="studio-slider mt-2 w-full"
                        />
                      </label>
                    </div>

                    <div className="font-mono text-[10px] text-[#94A3B8]">
                      {config.active
                        ? connected
                          ? `Diffusion active · ${viewersCount} écran(s) connecté(s)`
                          : 'Connexion au relais…'
                        : 'En attente d’activation'}
                    </div>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
