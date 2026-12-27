import { TallyState } from '../types/studio';

export type CameraReturnLayoutMode =
  | 'auto'
  | '1x1'
  | '2x1'
  | '2x2'
  | '3x2'
  | '3x3'
  | '4x2'
  | '1+3'
  | '1+5'
  | 'custom';

export type CameraReturnTileAspect = '16:9' | '4:3' | '9:16' | 'fill';

export interface CameraFeedItem {
  id: string;
  name: string;
  kind: 'camera' | 'phoneCam' | 'guest' | 'screen' | 'gameCapture' | 'streamLink';
  video: HTMLVideoElement | null;
  active: boolean;
  tally: TallyState;
  batteryPct?: number | null;
  batteryCharging?: boolean;
  zoom?: number;
  guestId?: string;
  mirror?: boolean;
}

export interface CameraReturnConfig {
  active: boolean;
  roomId: string;
  fps: 15 | 10 | 5;
  quality: number;
  layoutMode: CameraReturnLayoutMode;
  customCols: number;
  pinnedFeedId: string | null;
  hiddenFeedIds: string[];
  feedOrder: string[];
  tileAspect: CameraReturnTileAspect;
  gap: number; // px at 1280 width scale
  showLabels: boolean;
  showTally: boolean;
  showBattery: boolean;
  showClock: boolean;
  mirrorAll: boolean;
  bgColor: string;
}

interface TileRect {
  x: number;
  y: number;
  w: number;
  h: number;
  feed: CameraFeedItem;
  isMain?: boolean;
}

export function sortAndFilterCameraFeeds(
  feeds: CameraFeedItem[],
  config: Pick<CameraReturnConfig, 'hiddenFeedIds' | 'feedOrder'>
): CameraFeedItem[] {
  const hidden = new Set(config.hiddenFeedIds || []);
  const orderMap = new Map(
    (config.feedOrder || []).map((id, i) => [id, i])
  );
  return feeds
    .filter((f) => !hidden.has(f.id))
    .sort((a, b) => {
      const ia = orderMap.has(a.id) ? orderMap.get(a.id)! : 10000;
      const ib = orderMap.has(b.id) ? orderMap.get(b.id)! : 10000;
      if (ia !== ib) return ia - ib;
      return 0;
    });
}

function getGridDims(mode: CameraReturnLayoutMode, count: number, customCols: number): [number, number] {
  if (mode === '1x1') return [1, 1];
  if (mode === '2x1') return [2, 1];
  if (mode === '2x2') return [2, 2];
  if (mode === '3x2') return [3, 2];
  if (mode === '3x3') return [3, 3];
  if (mode === '4x2') return [4, 2];
  if (mode === 'custom') {
    const cols = Math.max(1, Math.min(6, Math.round(customCols || 2)));
    const rows = Math.max(1, Math.ceil(Math.max(1, count) / cols));
    return [cols, rows];
  }
  // auto
  if (count <= 1) return [1, 1];
  if (count === 2) return [2, 1];
  if (count <= 4) return [2, 2];
  if (count <= 6) return [3, 2];
  if (count <= 9) return [3, 3];
  return [4, Math.ceil(count / 4)];
}

export function computeCameraReturnTiles(
  width: number,
  height: number,
  feeds: CameraFeedItem[],
  config: CameraReturnConfig
): TileRect[] {
  const gap = Math.max(0, Math.round((config.gap / 1280) * width));
  const padTop = config.showClock ? Math.max(26, Math.round(height * 0.055)) : gap;
  const usableX = gap;
  const usableY = padTop;
  const usableW = Math.max(10, width - gap * 2);
  const usableH = Math.max(10, height - padTop - gap);

  if (feeds.length === 0) return [];

  // Focus layouts: 1 large camera + strip of thumbnails
  if ((config.layoutMode === '1+3' || config.layoutMode === '1+5') && feeds.length > 1) {
    const subCount = config.layoutMode === '1+3' ? 3 : 5;
    const pinnedIdx = config.pinnedFeedId
      ? feeds.findIndex((f) => f.id === config.pinnedFeedId)
      : 0;
    const mainFeed = feeds[pinnedIdx >= 0 ? pinnedIdx : 0];
    const others = feeds.filter((f) => f.id !== mainFeed.id).slice(0, subCount);

    if (width >= height) {
      // Landscape: main on left (72%), stack on right (28%)
      const mainH = usableH;
      const stripH = usableH;
      const mainW = Math.max(10, Math.round((usableW - gap) * 0.72));
      const stripX = usableX + mainW + gap;
      const stripW = Math.max(10, usableW - mainW - gap);
      const cellH = Math.max(
        10,
        (stripH - gap * (others.length - 1)) / others.length
      );
      return [
        { x: usableX, y: usableY, w: mainW, h: mainH, feed: mainFeed, isMain: true },
        ...others.map((feed, i) => ({
          x: stripX,
          y: usableY + i * (cellH + gap),
          w: stripW,
          h: cellH,
          feed,
        })),
      ];
    } else {
      // Portrait (phone/tablet): main on top (60%), row/grid below
      const mainH = Math.max(10, Math.round((usableH - gap) * 0.58));
      const subY = usableY + mainH + gap;
      const subH = Math.max(10, usableH - mainH - gap);
      const cols = others.length <= 2 ? others.length : Math.min(3, others.length);
      const rows = Math.ceil(others.length / cols);
      const cellW = Math.max(10, (usableW - gap * (cols - 1)) / cols);
      const cellH = Math.max(10, (subH - gap * (rows - 1)) / rows);
      return [
        { x: usableX, y: usableY, w: usableW, h: mainH, feed: mainFeed, isMain: true },
        ...others.map((feed, i) => {
          const col = i % cols;
          const row = Math.floor(i / cols);
          return {
            x: usableX + col * (cellW + gap),
            y: subY + row * (cellH + gap),
            w: cellW,
            h: cellH,
            feed,
          };
        }),
      ];
    }
  }

  // Single 1x1 mode focuses pinned or first feed
  if (config.layoutMode === '1x1') {
    const picked =
      (config.pinnedFeedId && feeds.find((f) => f.id === config.pinnedFeedId)) ||
      feeds[0];
    return [
      { x: usableX, y: usableY, w: usableW, h: usableH, feed: picked, isMain: true },
    ];
  }

  const [cols, rows] = getGridDims(config.layoutMode, feeds.length, config.customCols);
  const maxItems = config.layoutMode === 'auto' || config.layoutMode === 'custom'
    ? feeds.length
    : cols * rows;
  const shown = feeds.slice(0, maxItems);
  const cellW = Math.max(10, (usableW - gap * (cols - 1)) / cols);
  const cellH = Math.max(10, (usableH - gap * (rows - 1)) / rows);

  return shown.map((feed, i) => {
    const col = i % cols;
    const row = Math.floor(i / cols);
    return {
      x: usableX + col * (cellW + gap),
      y: usableY + row * (cellH + gap),
      w: cellW,
      h: cellH,
      feed,
    };
  });
}

function fitAspectRect(
  x: number,
  y: number,
  w: number,
  h: number,
  aspect: CameraReturnTileAspect
): { x: number; y: number; w: number; h: number } {
  if (aspect === 'fill') return { x, y, w, h };
  const targetRatio = aspect === '16:9' ? 16 / 9 : aspect === '4:3' ? 4 / 3 : 9 / 16;
  const cellRatio = w / Math.max(1, h);
  if (cellRatio > targetRatio) {
    const nw = h * targetRatio;
    return { x: x + (w - nw) / 2, y, w: nw, h };
  }
  const nh = w / targetRatio;
  return { x, y: y + (h - nh) / 2, w, h: nh };
}

function drawVideoCover(
  ctx: CanvasRenderingContext2D,
  video: HTMLVideoElement,
  x: number,
  y: number,
  w: number,
  h: number,
  mirror: boolean
) {
  const vw = video.videoWidth;
  const vh = video.videoHeight;
  if (!vw || !vh) return false;
  const vr = vw / vh;
  const dr = w / Math.max(1, h);
  let sx = 0;
  let sy = 0;
  let sw = vw;
  let sh = vh;
  if (vr > dr) {
    sw = vh * dr;
    sx = (vw - sw) / 2;
  } else {
    sh = vw / dr;
    sy = (vh - sh) / 2;
  }
  ctx.save();
  if (mirror) {
    ctx.translate(x + w, y);
    ctx.scale(-1, 1);
    ctx.drawImage(video, sx, sy, sw, sh, 0, 0, w, h);
  } else {
    ctx.drawImage(video, sx, sy, sw, sh, x, y, w, h);
  }
  ctx.restore();
  return true;
}

const KIND_LABELS: Record<CameraFeedItem['kind'], string> = {
  camera: 'WEBCAM',
  phoneCam: 'MOBILE',
  guest: 'DUPLEX',
  screen: 'ÉCRAN',
  gameCapture: 'JEU',
  streamLink: 'FLUX',
};

export function renderCameraReturnCanvas(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  allFeeds: CameraFeedItem[],
  config: CameraReturnConfig,
  _nowMs: number = performance.now()
) {
  ctx.save();
  ctx.fillStyle = config.bgColor || '#090B0E';
  ctx.fillRect(0, 0, width, height);

  const visibleFeeds = sortAndFilterCameraFeeds(allFeeds, config);

  // Subtle top bar with clock and camera count
  if (config.showClock) {
    const barH = Math.max(24, Math.round(height * 0.05));
    ctx.fillStyle = '#0D1015';
    ctx.fillRect(0, 0, width, barH);
    ctx.fillStyle = '#1E242E';
    ctx.fillRect(0, barH - 1, width, 1);

    const fontPx = Math.max(10, Math.round(barH * 0.44));
    ctx.font = `600 ${fontPx}px "Manrope", system-ui, sans-serif`;
    ctx.textBaseline = 'middle';
    ctx.textAlign = 'left';
    ctx.fillStyle = '#CBD5E1';
    const liveCount = visibleFeeds.filter((f) => f.active).length;
    ctx.fillText(
      `RETOUR CAMÉRAS · ${liveCount}/${visibleFeeds.length} ACTIVES`,
      Math.max(10, Math.round(width * 0.015)),
      barH / 2
    );

    const timeStr = new Date().toLocaleTimeString('fr-FR', {
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
    });
    ctx.font = `600 ${fontPx}px "JetBrains Mono", monospace`;
    ctx.textAlign = 'right';
    ctx.fillStyle = '#94A3B8';
    ctx.fillText(timeStr, width - Math.max(10, Math.round(width * 0.015)), barH / 2);
  }

  if (visibleFeeds.length === 0) {
    ctx.fillStyle = '#64748B';
    ctx.font = `600 ${Math.max(14, Math.round(width * 0.02))}px "Manrope", system-ui, sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('Aucune caméra affichée dans le retour', width / 2, height / 2);
    ctx.restore();
    return;
  }

  const tiles = computeCameraReturnTiles(width, height, visibleFeeds, config);
  const radius = Math.max(4, Math.round(Math.min(width, height) * 0.008));

  tiles.forEach((tile, idx) => {
    const r = fitAspectRect(tile.x, tile.y, tile.w, tile.h, config.tileAspect);
    const { feed } = tile;

    // Tile background & rounded clip
    ctx.save();
    ctx.beginPath();
    ctx.roundRect(r.x, r.y, r.w, r.h, radius);
    ctx.clip();

    ctx.fillStyle = '#12161D';
    ctx.fillRect(r.x, r.y, r.w, r.h);

    let drew = false;
    if (feed.video && feed.active && feed.video.readyState >= 2 && feed.video.videoWidth > 0) {
      drew = drawVideoCover(
        ctx,
        feed.video,
        r.x,
        r.y,
        r.w,
        r.h,
        Boolean(config.mirrorAll || feed.mirror)
      );
    }

    if (!drew) {
      // Clean standby placeholder
      const titlePx = Math.max(10, Math.min(22, Math.round(r.h * 0.09)));
      ctx.fillStyle = '#1E2530';
      ctx.fillRect(r.x, r.y, r.w, r.h);

      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = '#475569';
      ctx.font = `700 ${Math.round(titlePx * 1.35)}px "JetBrains Mono", monospace`;
      ctx.fillText(`CAM ${idx + 1}`, r.x + r.w / 2, r.y + r.h / 2 - titlePx * 0.65);

      ctx.fillStyle = '#94A3B8';
      ctx.font = `600 ${Math.round(titlePx * 0.85)}px "Manrope", system-ui, sans-serif`;
      ctx.fillText(
        feed.active ? 'Signal en cours…' : 'En attente de signal',
        r.x + r.w / 2,
        r.y + r.h / 2 + titlePx * 0.75
      );
    }

    // Bottom label & telemetry strip
    if (config.showLabels) {
      const stripH = Math.max(20, Math.min(34, Math.round(r.h * 0.14)));
      const sy = r.y + r.h - stripH;
      ctx.fillStyle = 'rgba(9, 11, 14, 0.82)';
      ctx.fillRect(r.x, sy, r.w, stripH);

      const labelPx = Math.max(9, Math.min(14, Math.round(stripH * 0.48)));
      ctx.font = `600 ${labelPx}px "Manrope", system-ui, sans-serif`;
      ctx.textBaseline = 'middle';
      ctx.textAlign = 'left';

      // Tally dot
      let tx = r.x + 8;
      if (config.showTally) {
        const dotColor =
          feed.tally === 'live'
            ? '#E53935'
            : feed.tally === 'preview'
              ? '#22C55E'
              : feed.active
                ? '#3B82F6'
                : '#475569';
        ctx.fillStyle = dotColor;
        ctx.beginPath();
        ctx.arc(tx + 3, sy + stripH / 2, Math.max(3, labelPx * 0.28), 0, Math.PI * 2);
        ctx.fill();
        tx += Math.max(11, labelPx);
      }

      ctx.fillStyle = '#F8FAFC';
      const maxLabelChars = Math.max(8, Math.floor((r.w * 0.58) / Math.max(5, labelPx * 0.55)));
      const shortName =
        feed.name.length > maxLabelChars
          ? `${feed.name.slice(0, maxLabelChars - 1)}…`
          : feed.name;
      ctx.fillText(shortName, tx, sy + stripH / 2);

      // Right side metadata: tally badge / battery / zoom / kind
      const rightParts: string[] = [];
      if (config.showTally && feed.tally === 'live') rightParts.push('DIRECT');
      else if (config.showTally && feed.tally === 'preview') rightParts.push('APERÇU');
      else rightParts.push(KIND_LABELS[feed.kind]);

      if (feed.zoom && feed.zoom > 1.02) {
        rightParts.push(`${feed.zoom.toFixed(1)}×`);
      }
      if (config.showBattery && typeof feed.batteryPct === 'number') {
        rightParts.push(`${Math.round(feed.batteryPct)}%${feed.batteryCharging ? '⚡' : ''}`);
      }
      ctx.font = `600 ${Math.max(8, labelPx - 1)}px "JetBrains Mono", monospace`;
      ctx.textAlign = 'right';
      ctx.fillStyle =
        config.showTally && feed.tally === 'live'
          ? '#FCA5A5'
          : config.showTally && feed.tally === 'preview'
            ? '#86EFAC'
            : '#94A3B8';
      ctx.fillText(rightParts.join(' · '), r.x + r.w - 8, sy + stripH / 2);
    }

    ctx.restore();

    // Outer tally border
    ctx.save();
    ctx.beginPath();
    ctx.roundRect(r.x, r.y, r.w, r.h, radius);
    if (config.showTally && feed.tally === 'live') {
      ctx.strokeStyle = '#E53935';
      ctx.lineWidth = Math.max(2.5, Math.round(Math.min(width, height) * 0.0045));
    } else if (config.showTally && feed.tally === 'preview') {
      ctx.strokeStyle = '#22C55E';
      ctx.lineWidth = Math.max(2, Math.round(Math.min(width, height) * 0.0035));
    } else if (tile.isMain) {
      ctx.strokeStyle = '#3B82F6';
      ctx.lineWidth = 2;
    } else {
      ctx.strokeStyle = '#262B34';
      ctx.lineWidth = 1;
    }
    ctx.stroke();
    ctx.restore();
  });

  ctx.restore();
}
