import { spawn } from 'child_process';
import crypto from 'crypto';
import fs from 'fs';
import http from 'http';
import { createRequire } from 'module';
import os from 'os';
import path from 'path';
import { fileURLToPath } from 'url';
import express from 'express';
import { WebSocket, WebSocketServer } from 'ws';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const require = createRequire(import.meta.url);

const PORT = Number(process.env.PORT) || 3000;
const IS_PROD = process.env.NODE_ENV === 'production';

const ROOM_ID_RE = /^[A-Za-z0-9_-]{6,32}$/;
const MAX_ROOMS = 200;
const MAX_GUESTS_PER_ROOM = 24;
const MAX_MESSAGE_BYTES = 256 * 1024;

type PeerRole = 'guest' | 'camera';
type TallyState = 'standby' | 'preview' | 'live';

interface IntercomEntry {
  id: string;
  sender: 'studio' | 'camera';
  senderId: string;
  senderName: string;
  targetId?: string;
  text: string;
  at: number;
}

interface GuestRecord {
  id: string;
  name: string;
  role: PeerRole;
  tally: TallyState;
  audioMuted: boolean;
  videoMuted: boolean;
  onAir: boolean;
  zoom: number;
  zoomMin: number;
  zoomMax: number;
  zoomHw: boolean;
  batteryLevel: number | null;
  batteryCharging: boolean | null;
  qualityLabel: string;
  joinedAt: number;
  ws: WebSocket;
}

interface RoomState {
  id: string;
  hostWs: WebSocket | null;
  guests: Map<string, GuestRecord>;
  intercom: IntercomEntry[];
  createdAt: number;
}

interface TaggedSocket extends WebSocket {
  isAlive?: boolean;
  roomId?: string;
  role?: 'host' | 'guest';
  peerId?: string;
}

const rooms = new Map<string, RoomState>();

function isPrivateLanIpv4(ip: string): boolean {
  if (ip.startsWith('10.') || ip.startsWith('192.168.')) return true;
  if (ip.startsWith('172.')) {
    const second = Number.parseInt(ip.split('.')[1] || '', 10);
    return second >= 16 && second <= 31;
  }
  return false;
}

function getLanIpv4Addresses(): string[] {
  const ifaces = os.networkInterfaces();
  const ips: string[] = [];
  for (const entries of Object.values(ifaces)) {
    if (!entries) continue;
    for (const addr of entries) {
      if (addr.family === 'IPv4' && !addr.internal && isPrivateLanIpv4(addr.address)) {
        ips.push(addr.address);
      }
    }
  }
  return Array.from(new Set(ips));
}

function sanitizeText(raw: unknown, maxLen: number): string {
  if (typeof raw !== 'string') return '';
  return raw
    .replace(/[\u0000-\u001F\u007F]/g, '')
    .trim()
    .slice(0, maxLen);
}

function sendJson(ws: WebSocket | null | undefined, payload: unknown): void {
  if (!ws || ws.readyState !== WebSocket.OPEN) return;
  try {
    ws.send(JSON.stringify(payload));
  } catch {
    // ignore closed socket race
  }
}

function serializeGuests(room: RoomState) {
  return Array.from(room.guests.values()).map((g) => ({
    id: g.id,
    name: g.name,
    role: g.role,
    tally: g.tally,
    audioMuted: g.audioMuted,
    videoMuted: g.videoMuted,
    onAir: g.onAir,
    zoom: g.zoom,
    zoomMin: g.zoomMin,
    zoomMax: g.zoomMax,
    zoomHw: g.zoomHw,
    batteryLevel: g.batteryLevel,
    batteryCharging: g.batteryCharging,
    qualityLabel: g.qualityLabel,
    joinedAt: g.joinedAt,
  }));
}

function broadcastRoomState(room: RoomState): void {
  const guests = serializeGuests(room);
  sendJson(room.hostWs, {
    type: 'room:state',
    roomId: room.id,
    hostConnected: !!room.hostWs && room.hostWs.readyState === WebSocket.OPEN,
    guests,
  });

  room.guests.forEach((guest) => {
    sendJson(guest.ws, {
      type: 'guest:state',
      roomId: room.id,
      hostConnected: !!room.hostWs && room.hostWs.readyState === WebSocket.OPEN,
      self: {
        id: guest.id,
        name: guest.name,
        role: guest.role,
        tally: guest.tally,
        audioMuted: guest.audioMuted,
        videoMuted: guest.videoMuted,
        onAir: guest.onAir,
        zoom: guest.zoom,
        zoomMin: guest.zoomMin,
        zoomMax: guest.zoomMax,
        zoomHw: guest.zoomHw,
        batteryLevel: guest.batteryLevel,
        batteryCharging: guest.batteryCharging,
        qualityLabel: guest.qualityLabel,
      },
      guestCount: room.guests.size,
    });
  });
}

function getOrCreateRoom(roomId: string): RoomState | null {
  const existing = rooms.get(roomId);
  if (existing) return existing;
  if (rooms.size >= MAX_ROOMS) return null;

  const created: RoomState = {
    id: roomId,
    hostWs: null,
    guests: new Map(),
    intercom: [],
    createdAt: Date.now(),
  };
  rooms.set(roomId, created);
  return created;
}

function cleanupPeer(ws: TaggedSocket): void {
  const roomId = ws.roomId;
  if (!roomId) return;
  const room = rooms.get(roomId);
  if (!room) return;

  if (ws.role === 'host' && room.hostWs === ws) {
    room.hostWs = null;
  } else if (ws.role === 'guest' && ws.peerId) {
    const current = room.guests.get(ws.peerId);
    if (current && current.ws === ws) {
      room.guests.delete(ws.peerId);
      sendJson(room.hostWs, { type: 'guest:left', guestId: ws.peerId });
    }
  }

  if (!room.hostWs && room.guests.size === 0) {
    rooms.delete(roomId);
  } else {
    broadcastRoomState(room);
  }
}

async function startServer() {
  const app = express();
  app.disable('x-powered-by');
  app.use(express.json({ limit: '64kb' }));

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, activeRooms: rooms.size });
  });

  app.post('/api/duplex/room', (_req, res) => {
    const roomId = crypto.randomBytes(6).toString('base64url');
    res.json({ roomId });
  });

  app.get('/api/network/info', (_req, res) => {
    const ips = getLanIpv4Addresses();
    res.json({
      port: PORT,
      lanIps: ips,
    });
  });

  app.get('/api/duplex/room/:roomId', (req, res) => {
    const roomId = String(req.params.roomId || '');
    if (!ROOM_ID_RE.test(roomId)) {
      res.status(400).json({ error: 'Identifiant de salle invalide.' });
      return;
    }
    const room = rooms.get(roomId);
    res.json({
      roomId,
      hostConnected: !!(room?.hostWs && room.hostWs.readyState === WebSocket.OPEN),
      guestCount: room ? room.guests.size : 0,
    });
  });

  // Cached public-domain French Bible (Louis Segond 1910) proxy
  const bibleCache = new Map<
    string,
    {
      translation: string;
      bookNr: number;
      bookName: string;
      chapter: number;
      verses: Array<{ verse: number; text: string }>;
    }
  >();

  app.get('/api/bible/:book/:chapter', async (req, res) => {
    const book = Number.parseInt(String(req.params.book || ''), 10);
    const chapter = Number.parseInt(String(req.params.chapter || ''), 10);
    const rawTranslation = String(req.query.translation || 'ls1910')
      .trim()
      .toLowerCase();
    const translation = /^[a-z0-9_-]{2,24}$/.test(rawTranslation)
      ? rawTranslation
      : 'ls1910';

    if (
      !Number.isInteger(book) ||
      book < 1 ||
      book > 66 ||
      !Number.isInteger(chapter) ||
      chapter < 1 ||
      chapter > 150
    ) {
      res.status(400).json({ error: 'Référence biblique invalide.' });
      return;
    }

    const cacheKey = `${translation}:${book}:${chapter}`;
    const cached = bibleCache.get(cacheKey);
    if (cached) {
      res.json(cached);
      return;
    }

    try {
      const upstreamUrl = `https://api.getbible.net/v2/${encodeURIComponent(translation)}/${book}/${chapter}.json`;
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 8000);
      const upstream = await fetch(upstreamUrl, {
        signal: controller.signal,
        headers: { Accept: 'application/json' },
      });
      clearTimeout(timeout);

      if (!upstream.ok) {
        res.status(404).json({ error: 'Chapitre introuvable.' });
        return;
      }

      const raw = (await upstream.json()) as {
        translation?: string;
        book_nr?: number;
        book_name?: string;
        chapter?: number;
        verses?: Array<{ verse?: number; text?: string }>;
      };

      const verses = Array.isArray(raw.verses)
        ? raw.verses
            .filter(
              (v) =>
                typeof v.verse === 'number' && typeof v.text === 'string'
            )
            .map((v) => ({
              verse: v.verse as number,
              text: (v.text as string).replace(/\s+/g, ' ').trim(),
            }))
        : [];

      const payload = {
        translation: raw.translation || translation.toUpperCase(),
        bookNr: raw.book_nr || book,
        bookName: raw.book_name || '',
        chapter: raw.chapter || chapter,
        verses,
      };

      if (verses.length > 0) {
        if (bibleCache.size > 300) {
          const oldest = bibleCache.keys().next().value;
          if (oldest) bibleCache.delete(oldest);
        }
        bibleCache.set(cacheKey, payload);
      }

      res.json(payload);
    } catch {
      res.status(502).json({
        error: 'Impossible de charger ce chapitre pour le moment.',
      });
    }
  });

  // Media conversion, trimming, cropping & filtering via FFmpeg
  const ALLOWED_CONVERT_FORMATS = new Set([
    'mp4',
    'webm',
    'mov',
    'mkv',
    'avi',
    'gif',
    'mp3',
    'wav',
  ]);
  const ALLOWED_EXTS = new Set([
    'mp4',
    'webm',
    'mov',
    'mkv',
    'avi',
    'm4v',
    'mp3',
    'wav',
    'ogg',
    'm4a',
    'aac',
    'flac',
  ]);
  const CONVERT_MIME: Record<string, string> = {
    mp4: 'video/mp4',
    webm: 'video/webm',
    mov: 'video/quicktime',
    mkv: 'video/x-matroska',
    avi: 'video/x-msvideo',
    gif: 'image/gif',
    mp3: 'audio/mpeg',
    wav: 'audio/wav',
  };

  let resolvedFfmpegPathCache: string | null | undefined = undefined;
  let resolvedFfmpegSource: 'env' | 'bundled' | 'system' | 'path' | null = null;
  const resolveFfmpegBin = (): string => {
    if (resolvedFfmpegPathCache !== undefined) {
      return resolvedFfmpegPathCache || 'ffmpeg';
    }
    let bundledPath: string | null = null;
    try {
      const mod = require('ffmpeg-static') as string | { default?: string };
      const maybe = typeof mod === 'string' ? mod : mod?.default;
      if (typeof maybe === 'string' && maybe.trim()) bundledPath = maybe.trim();
    } catch {
      bundledPath = null;
    }

    const candidates: Array<{ path: string; source: 'env' | 'bundled' | 'system' }> = [];
    if (process.env.FFMPEG_PATH?.trim()) {
      candidates.push({ path: process.env.FFMPEG_PATH.trim(), source: 'env' });
    }
    if (bundledPath) {
      candidates.push({ path: bundledPath, source: 'bundled' });
    }
    candidates.push(
      { path: '/usr/bin/ffmpeg', source: 'system' },
      { path: '/usr/local/bin/ffmpeg', source: 'system' },
      { path: '/bin/ffmpeg', source: 'system' }
    );

    for (const item of candidates) {
      try {
        if (fs.existsSync(item.path)) {
          fs.accessSync(item.path, fs.constants.X_OK);
          resolvedFfmpegPathCache = item.path;
          resolvedFfmpegSource = item.source;
          return item.path;
        }
      } catch {
        // try next candidate
      }
    }
    resolvedFfmpegPathCache = null;
    resolvedFfmpegSource = 'path';
    return 'ffmpeg';
  };

  let ffmpegAvailableCache: boolean | null = null;
  let ffmpegVersionCache: string | null = null;
  let ffmpegLastError: string | null = null;
  let ffmpegEncodersCache: string[] | null = null;

  const checkFfmpegAvailable = (): Promise<boolean> => {
    if (ffmpegAvailableCache !== null) return Promise.resolve(ffmpegAvailableCache);
    return new Promise((resolve) => {
      const bin = resolveFfmpegBin();
      const proc = spawn(bin, ['-version']);
      let out = '';
      proc.stdout?.on('data', (chunk: Buffer) => {
        if (out.length < 400) out += chunk.toString('utf8');
      });
      proc.on('error', (err: NodeJS.ErrnoException) => {
        ffmpegAvailableCache = false;
        ffmpegVersionCache = null;
        ffmpegLastError =
          err.code === 'ENOENT'
            ? 'FFmpeg est introuvable sur ce serveur (utilisez un relais externe wss://).'
            : err.code === 'EACCES'
              ? 'Droits insuffisants pour exécuter FFmpeg sur ce serveur.'
              : `Erreur FFmpeg (${err.code || err.message}).`;
        resolve(false);
      });
      proc.on('close', (code) => {
        ffmpegAvailableCache = code === 0;
        if (code === 0) {
          ffmpegLastError = null;
          const m = out.match(/ffmpeg version\s+([^\s]+)/i);
          ffmpegVersionCache = m ? m[1] : 'ok';
        } else {
          ffmpegLastError = `FFmpeg a retourné le code ${code ?? 'inconnu'}.`;
        }
        resolve(ffmpegAvailableCache);
      });
    });
  };

  const probeFfmpegEncoders = async (): Promise<string[]> => {
    if (ffmpegEncodersCache !== null) return ffmpegEncodersCache;
    const ok = await checkFfmpegAvailable();
    if (!ok) return [];
    const wanted = [
      'libx264',
      'h264_nvenc',
      'h264_qsv',
      'h264_vaapi',
      'libvpx',
      'libvpx-vp9',
      'aac',
      'libmp3lame',
      'libopus',
    ];
    return new Promise((resolve) => {
      const proc = spawn(resolveFfmpegBin(), ['-hide_banner', '-encoders']);
      let out = '';
      proc.stdout?.on('data', (chunk: Buffer) => {
        out += chunk.toString('utf8');
      });
      proc.on('error', () => {
        ffmpegEncodersCache = ['libx264', 'aac'];
        resolve(ffmpegEncodersCache);
      });
      proc.on('close', () => {
        const found = wanted.filter((name) =>
          new RegExp(`\\b${name}\\b`).test(out)
        );
        ffmpegEncodersCache = found.length > 0 ? found : ['libx264', 'aac'];
        resolve(ffmpegEncodersCache);
      });
    });
  };

  app.get('/api/media/capabilities', async (_req, res) => {
    const ffmpeg = await checkFfmpegAvailable();
    res.json({
      ffmpeg,
      version: ffmpegVersionCache,
      source: resolvedFfmpegSource,
      formats: Array.from(ALLOWED_CONVERT_FORMATS),
    });
  });

  app.get('/api/rtmp/capabilities', async (_req, res) => {
    const ffmpeg = await checkFfmpegAvailable();
    const encoders = ffmpeg ? await probeFfmpegEncoders() : [];
    res.json({
      builtInRelay: ffmpeg,
      ffmpeg,
      ffmpegPathFound: Boolean(resolvedFfmpegPathCache),
      source: resolvedFfmpegSource,
      version: ffmpegVersionCache,
      encoders,
      reason: ffmpeg ? null : ffmpegLastError,
      protocols: ['rtmp', 'rtmps'],
      streamFormats: ['flv', 'mpegts', 'mkv', 'mp4'],
    });
  });

  app.post(
    '/api/media/convert',
    express.raw({ type: '*/*', limit: '250mb' }),
    async (req, res) => {
      const hasFfmpeg = await checkFfmpegAvailable();
      if (!hasFfmpeg) {
        res.status(503).json({
          error:
            'Le moteur de conversion FFmpeg n’est pas disponible sur ce serveur.',
        });
        return;
      }

      const body = req.body as Buffer | undefined;
      if (!Buffer.isBuffer(body) || body.length === 0) {
        res.status(400).json({ error: 'Aucun fichier média reçu.' });
        return;
      }

      const formatRaw = String(req.query.format || 'mp4').toLowerCase();
      if (!ALLOWED_CONVERT_FORMATS.has(formatRaw)) {
        res.status(400).json({ error: 'Format de sortie non pris en charge.' });
        return;
      }
      const inExtRaw = String(req.query.ext || 'webm')
        .toLowerCase()
        .replace(/[^a-z0-9]/g, '');
      const inExt = ALLOWED_EXTS.has(inExtRaw) ? inExtRaw : 'webm';

      const numParam = (
        val: unknown,
        def: number,
        min: number,
        max: number
      ): number => {
        const n = Number(val);
        if (!Number.isFinite(n)) return def;
        return Math.max(min, Math.min(max, n));
      };

      const startSec = numParam(req.query.start, 0, 0, 86400);
      const endSec = numParam(req.query.end, 0, 0, 86400);
      const speed = numParam(req.query.speed, 1, 0.5, 2.0);
      const brightness = numParam(req.query.brightness, 0, -0.6, 0.6);
      const contrast = numParam(req.query.contrast, 1, 0.3, 2.2);
      const saturation = numParam(req.query.saturation, 1, 0, 2.5);
      const volume = numParam(req.query.volume, 1, 0, 2.0);
      const mute = req.query.mute === '1' || req.query.mute === 'true';
      const flipH = req.query.flipH === '1' || req.query.flipH === 'true';
      const rotationRaw = Number(req.query.rotation || 0);
      const rotation =
        rotationRaw === 90 || rotationRaw === 180 || rotationRaw === 270
          ? rotationRaw
          : 0;
      const scaleRaw = String(req.query.scale || 'source');
      const audioBitrate = numParam(req.query.audioBitrate, 192, 64, 320);
      const videoBitrate = numParam(req.query.videoBitrate, 4500, 500, 18000);

      // Crop format: "top,right,bottom,left" normalized 0..0.45
      const cropParts = String(req.query.crop || '0,0,0,0')
        .split(',')
        .map((p) => numParam(p, 0, 0, 0.45));
      const [cTop, cRight, cBottom, cLeft] = [
        cropParts[0] || 0,
        cropParts[1] || 0,
        cropParts[2] || 0,
        cropParts[3] || 0,
      ];

      const tmpId = crypto.randomUUID();
      const tmpDir = os.tmpdir();
      const inputPath = path.join(tmpDir, `castflow-in-${tmpId}.${inExt}`);
      const outputPath = path.join(tmpDir, `castflow-out-${tmpId}.${formatRaw}`);

      const cleanupFiles = () => {
        fs.promises.unlink(inputPath).catch(() => {});
        fs.promises.unlink(outputPath).catch(() => {});
      };

      try {
        await fs.promises.writeFile(inputPath, body);

        const args: string[] = ['-y', '-hide_banner', '-loglevel', 'error'];
        if (startSec > 0) {
          args.push('-ss', startSec.toFixed(3));
        }
        args.push('-i', inputPath);
        if (endSec > startSec && endSec > 0) {
          args.push('-t', (endSec - startSec).toFixed(3));
        }

        const isAudioOnly = formatRaw === 'mp3' || formatRaw === 'wav';
        const isGif = formatRaw === 'gif';

        if (!isAudioOnly) {
          const vFilters: string[] = [];
          if (cTop > 0.002 || cRight > 0.002 || cBottom > 0.002 || cLeft > 0.002) {
            const wFactor = Math.max(0.1, 1 - cLeft - cRight).toFixed(4);
            const hFactor = Math.max(0.1, 1 - cTop - cBottom).toFixed(4);
            const xFactor = cLeft.toFixed(4);
            const yFactor = cTop.toFixed(4);
            vFilters.push(
              `crop=trunc(iw*${wFactor}/2)*2:trunc(ih*${hFactor}/2)*2:trunc(iw*${xFactor}):trunc(ih*${yFactor})`
            );
          }
          if (rotation === 90) vFilters.push('transpose=1');
          else if (rotation === 180) vFilters.push('transpose=1,transpose=1');
          else if (rotation === 270) vFilters.push('transpose=2');
          if (flipH) vFilters.push('hflip');

          if (scaleRaw === '1080p') vFilters.push('scale=-2:1080');
          else if (scaleRaw === '720p') vFilters.push('scale=-2:720');
          else if (scaleRaw === '480p') vFilters.push('scale=-2:480');
          else if (isGif) vFilters.push('scale=min(640\\,iw):-2:flags=lanczos');
          else vFilters.push('scale=trunc(iw/2)*2:trunc(ih/2)*2');

          if (
            Math.abs(brightness) > 0.01 ||
            Math.abs(contrast - 1) > 0.01 ||
            Math.abs(saturation - 1) > 0.01
          ) {
            vFilters.push(
              `eq=brightness=${brightness.toFixed(3)}:contrast=${contrast.toFixed(3)}:saturation=${saturation.toFixed(3)}`
            );
          }
          if (Math.abs(speed - 1) > 0.01) {
            vFilters.push(`setpts=${(1 / speed).toFixed(4)}*PTS`);
          }
          if (isGif) {
            vFilters.push('fps=12');
          }
          if (vFilters.length > 0) {
            args.push('-vf', vFilters.join(','));
          }
        }

        if (!isGif && !mute) {
          const aFilters: string[] = [];
          if (Math.abs(speed - 1) > 0.01) {
            aFilters.push(`atempo=${speed.toFixed(3)}`);
          }
          if (Math.abs(volume - 1) > 0.01) {
            aFilters.push(`volume=${volume.toFixed(3)}`);
          }
          if (aFilters.length > 0) {
            args.push('-af', aFilters.join(','));
          }
        }

        switch (formatRaw) {
          case 'mp4':
          case 'mov':
          case 'mkv':
            args.push(
              '-c:v',
              'libx264',
              '-preset',
              'veryfast',
              '-pix_fmt',
              'yuv420p',
              '-b:v',
              `${Math.round(videoBitrate)}k`
            );
            if (formatRaw === 'mp4' || formatRaw === 'mov') {
              args.push('-movflags', '+faststart');
            }
            if (mute) args.push('-an');
            else args.push('-c:a', 'aac', '-b:a', `${Math.round(audioBitrate)}k`);
            break;
          case 'webm':
            args.push(
              '-c:v',
              'libvpx-vp9',
              '-deadline',
              'realtime',
              '-cpu-used',
              '5',
              '-b:v',
              `${Math.round(videoBitrate)}k`
            );
            if (mute) args.push('-an');
            else args.push('-c:a', 'libopus', '-b:a', `${Math.round(audioBitrate)}k`);
            break;
          case 'avi':
            args.push('-c:v', 'mpeg4', '-q:v', '4');
            if (mute) args.push('-an');
            else args.push('-c:a', 'libmp3lame', '-b:a', `${Math.round(audioBitrate)}k`);
            break;
          case 'gif':
            args.push('-an');
            break;
          case 'mp3':
            args.push(
              '-vn',
              '-c:a',
              'libmp3lame',
              '-b:a',
              `${Math.round(audioBitrate)}k`
            );
            break;
          case 'wav':
            args.push('-vn', '-c:a', 'pcm_s16le');
            break;
        }

        args.push(outputPath);

        const stderrChunks: string[] = [];
        const exitCode = await new Promise<number>((resolve, reject) => {
          const proc = spawn(resolveFfmpegBin(), args);
          const timeout = setTimeout(() => {
            proc.kill('SIGKILL');
            reject(new Error('Délai dépassé lors de la conversion vidéo.'));
          }, 180000);
          proc.stderr.on('data', (chunk) => {
            if (stderrChunks.length < 20) stderrChunks.push(String(chunk));
          });
          proc.on('error', (err) => {
            clearTimeout(timeout);
            reject(err);
          });
          proc.on('close', (code) => {
            clearTimeout(timeout);
            resolve(code ?? 1);
          });
        });

        if (exitCode !== 0) {
          cleanupFiles();
          const detail = stderrChunks.join('').trim();
          const noAudio =
            /matches no streams|does not contain any stream/i.test(detail);
          res.status(422).json({
            error: noAudio && isAudioOnly
              ? 'Ce fichier ne contient aucune piste audio exploitable pour l’export MP3/WAV.'
              : detail
                ? `Conversion échouée : ${detail.slice(0, 200)}`
                : 'La conversion vidéo a échoué.',
          });
          return;
        }

        const stat = await fs.promises.stat(outputPath);
        res.setHeader(
          'Content-Type',
          CONVERT_MIME[formatRaw] || 'application/octet-stream'
        );
        res.setHeader('Content-Length', String(stat.size));
        res.setHeader(
          'Content-Disposition',
          `attachment; filename="castflow-export.${formatRaw}"`
        );

        const stream = fs.createReadStream(outputPath);
        stream.on('close', cleanupFiles);
        stream.on('error', () => {
          cleanupFiles();
          if (!res.headersSent) {
            res.status(500).json({ error: 'Erreur de lecture du fichier converti.' });
          }
        });
        res.on('close', cleanupFiles);
        stream.pipe(res);
      } catch (err) {
        cleanupFiles();
        res.status(500).json({
          error:
            err instanceof Error
              ? err.message
              : 'Erreur serveur pendant le traitement vidéo.',
        });
      }
    }
  );

  const server = http.createServer(app);

  // Attach WebSocket signaling server on /ws/duplex
  const wss = new WebSocketServer({
    noServer: true,
    maxPayload: MAX_MESSAGE_BYTES,
  });

  // Attach WebSocket live viewer chat server on /ws/chat
  interface ChatRoomMessage {
    id: string;
    author: string;
    text: string;
    platform: string;
    timestamp: number;
  }
  interface ChatRoomState {
    messages: ChatRoomMessage[];
    clients: Set<WebSocket>;
  }
  const chatRooms = new Map<string, ChatRoomState>();
  const ALLOWED_CHAT_PLATFORMS = new Set([
    'web',
    'youtube',
    'facebook',
    'tiktok',
    'twitch',
    'kick',
    'x',
    'manual',
  ]);
  const chatWss = new WebSocketServer({
    noServer: true,
    maxPayload: 8192,
  });

  chatWss.on('connection', (rawWs: WebSocket) => {
    const ws = rawWs as TaggedSocket;
    ws.isAlive = true;
    let joinedRoomId: string | null = null;

    ws.on('pong', () => {
      ws.isAlive = true;
    });

    ws.on('message', (data) => {
      ws.isAlive = true;
      let msg: Record<string, unknown>;
      try {
        msg = JSON.parse(data.toString()) as Record<string, unknown>;
      } catch {
        return;
      }
      const type = typeof msg.type === 'string' ? msg.type : '';
      if (type === 'ping') {
        sendJson(ws, { type: 'pong', ts: Date.now() });
        return;
      }
      if (type === 'chat:join') {
        const roomId = sanitizeText(msg.roomId, 32);
        if (!ROOM_ID_RE.test(roomId)) {
          sendJson(ws, { type: 'error', message: 'Code de chat invalide.' });
          return;
        }
        if (joinedRoomId && joinedRoomId !== roomId) {
          chatRooms.get(joinedRoomId)?.clients.delete(ws);
        }
        let room = chatRooms.get(roomId);
        if (!room) {
          if (chatRooms.size >= MAX_ROOMS * 2) {
            sendJson(ws, { type: 'error', message: 'Limite de chats atteinte.' });
            return;
          }
          room = { messages: [], clients: new Set() };
          chatRooms.set(roomId, room);
        }
        joinedRoomId = roomId;
        room.clients.add(ws);
        sendJson(ws, {
          type: 'chat:history',
          roomId,
          messages: room.messages,
        });
        return;
      }
      if (type === 'chat:send') {
        const roomId = sanitizeText(msg.roomId || joinedRoomId || '', 32);
        if (!ROOM_ID_RE.test(roomId)) return;
        let room = chatRooms.get(roomId);
        if (!room) {
          room = { messages: [], clients: new Set() };
          chatRooms.set(roomId, room);
        }
        const author = sanitizeText(msg.author, 32) || 'Internaute';
        const text = sanitizeText(msg.text, 400);
        if (!text) return;
        const rawPlat = String(msg.platform || 'web').toLowerCase();
        const platform = ALLOWED_CHAT_PLATFORMS.has(rawPlat) ? rawPlat : 'web';
        const entry: ChatRoomMessage = {
          id: `msg-${Date.now()}-${crypto.randomBytes(3).toString('hex')}`,
          author,
          text,
          platform,
          timestamp: Date.now(),
        };
        room.messages.push(entry);
        if (room.messages.length > 200) {
          room.messages.splice(0, room.messages.length - 200);
        }
        const payload = JSON.stringify({ type: 'chat:message', message: entry });
        room.clients.forEach((client) => {
          if (client.readyState === WebSocket.OPEN) {
            client.send(payload);
          }
        });
        return;
      }
      if (type === 'chat:delete') {
        const roomId = sanitizeText(msg.roomId || joinedRoomId || '', 32);
        const messageId = sanitizeText(msg.messageId, 48);
        const room = chatRooms.get(roomId);
        if (!room || !messageId) return;
        room.messages = room.messages.filter((m) => m.id !== messageId);
        const payload = JSON.stringify({ type: 'chat:deleted', messageId });
        room.clients.forEach((client) => {
          if (client.readyState === WebSocket.OPEN) {
            client.send(payload);
          }
        });
      }
    });

    const leave = () => {
      if (joinedRoomId) {
        const room = chatRooms.get(joinedRoomId);
        if (room) {
          room.clients.delete(ws);
          if (room.clients.size === 0 && room.messages.length === 0) {
            chatRooms.delete(joinedRoomId);
          }
        }
        joinedRoomId = null;
      }
    };
    ws.on('close', leave);
    ws.on('error', leave);
  });

  // Attach WebSocket live projector relay server on /ws/projector
  interface ProjectorRoomState {
    host: WebSocket | null;
    viewers: Set<WebSocket>;
    lastMeta: Record<string, unknown> | null;
    lastFrame: string | null;
  }
  const projectorRooms = new Map<string, ProjectorRoomState>();
  const projectorWss = new WebSocketServer({
    noServer: true,
    maxPayload: 2 * 1024 * 1024,
  });

  projectorWss.on('connection', (rawWs: WebSocket) => {
    const ws = rawWs as TaggedSocket;
    ws.isAlive = true;
    let joinedRoomId: string | null = null;
    let clientRole: 'host' | 'viewer' = 'viewer';

    ws.on('pong', () => {
      ws.isAlive = true;
    });

    ws.on('message', (data) => {
      ws.isAlive = true;
      let msg: Record<string, unknown>;
      try {
        msg = JSON.parse(data.toString()) as Record<string, unknown>;
      } catch {
        return;
      }
      const type = typeof msg.type === 'string' ? msg.type : '';
      if (type === 'ping') {
        sendJson(ws, { type: 'pong', ts: Date.now() });
        return;
      }
      if (type === 'projector:join') {
        const roomId = sanitizeText(msg.roomId, 32);
        if (!ROOM_ID_RE.test(roomId)) {
          sendJson(ws, { type: 'error', message: 'Code de projection invalide.' });
          return;
        }
        clientRole = msg.role === 'host' ? 'host' : 'viewer';
        joinedRoomId = roomId;
        let room = projectorRooms.get(roomId);
        if (!room) {
          if (projectorRooms.size >= MAX_ROOMS * 2) return;
          room = { host: null, viewers: new Set(), lastMeta: null, lastFrame: null };
          projectorRooms.set(roomId, room);
        }
        if (clientRole === 'host') {
          room.host = ws;
          sendJson(ws, { type: 'projector:host-ready', roomId, viewers: room.viewers.size });
        } else {
          room.viewers.add(ws);
          sendJson(ws, {
            type: 'projector:viewer-ready',
            roomId,
            hostOnline: !!room.host && room.host.readyState === WebSocket.OPEN,
            meta: room.lastMeta,
            frame: room.lastFrame,
          });
          sendJson(room.host, {
            type: 'projector:viewers',
            count: room.viewers.size,
          });
        }
        return;
      }
      if (!joinedRoomId) return;
      const room = projectorRooms.get(joinedRoomId);
      if (!room) return;

      if (type === 'projector:frame' && clientRole === 'host') {
        const frame = typeof msg.frame === 'string' ? msg.frame : '';
        if (!frame || frame.length > 1_800_000) return;
        room.lastFrame = frame;
        if (msg.meta && typeof msg.meta === 'object') {
          room.lastMeta = msg.meta as Record<string, unknown>;
        }
        const payload = JSON.stringify({
          type: 'projector:frame',
          frame,
          meta: room.lastMeta,
          ts: Date.now(),
        });
        room.viewers.forEach((v) => {
          if (v.readyState === WebSocket.OPEN) v.send(payload);
        });
        return;
      }
      if (type === 'projector:stop' && clientRole === 'host') {
        room.lastFrame = null;
        const payload = JSON.stringify({ type: 'projector:stopped' });
        room.viewers.forEach((v) => {
          if (v.readyState === WebSocket.OPEN) v.send(payload);
        });
      }
    });

    const leaveProjector = () => {
      if (!joinedRoomId) return;
      const room = projectorRooms.get(joinedRoomId);
      if (!room) return;
      if (clientRole === 'host' && room.host === ws) {
        room.host = null;
        const payload = JSON.stringify({ type: 'projector:stopped' });
        room.viewers.forEach((v) => {
          if (v.readyState === WebSocket.OPEN) v.send(payload);
        });
      } else {
        room.viewers.delete(ws);
        sendJson(room.host, {
          type: 'projector:viewers',
          count: room.viewers.size,
        });
      }
      if (!room.host && room.viewers.size === 0) {
        projectorRooms.delete(joinedRoomId);
      }
      joinedRoomId = null;
    };
    ws.on('close', leaveProjector);
    ws.on('error', leaveProjector);
  });

  // Attach built-in WebSocket -> FFmpeg -> RTMP/RTMPS live relay on /ws/rtmp
  const RTMP_URL_RE = /^rtmps?:\/\/[a-zA-Z0-9.-]+(:\d{1,5})?(\/[a-zA-Z0-9._~:/?#[\]@!$&'()*+,;=%-]*)?$/;
  const rtmpWss = new WebSocketServer({
    noServer: true,
    maxPayload: 8 * 1024 * 1024,
  });

  const translateRtmpError = (raw: string, platform: string): string => {
    const low = raw.toLowerCase();
    const label = platform ? platform.charAt(0).toUpperCase() + platform.slice(1) : 'la plateforme';
    if (low.includes('badname') || low.includes('403') || low.includes('unauthorized') || low.includes('forbidden')) {
      return `Clé de stream refusée ou invalide par ${label}.`;
    }
    if (low.includes('failed to resolve') || low.includes('name or service not known')) {
      return `Impossible de résoudre l’adresse du serveur RTMP de ${label}.`;
    }
    if (low.includes('connection refused')) {
      return `Connexion refusée par le serveur de ${label}. Vérifiez l’URL RTMP/RTMPS.`;
    }
    if (low.includes('connection reset') || low.includes('broken pipe') || low.includes('end of file')) {
      return `Connexion interrompue par ${label}. Vérifiez votre clé de stream et la session en direct.`;
    }
    if (low.includes('tls') || low.includes('ssl')) {
      return `Erreur TLS/SSL lors de la connexion RTMPS vers ${label}.`;
    }
    if (low.includes('404') || low.includes('not found')) {
      return `Chemin RTMP introuvable sur ${label}.`;
    }
    if (low.includes('invalid data') || low.includes('error opening input')) {
      return 'Format vidéo du navigateur non reconnu par le relais FFmpeg.';
    }
    if (low.includes('timed out') || low.includes('timeout')) {
      return `Délai de connexion dépassé vers ${label}.`;
    }
    return `Échec de la diffusion vers ${label}. Vérifiez votre URL et votre clé de stream.`;
  };

  rtmpWss.on('connection', (rawWs: WebSocket) => {
    const ws = rawWs as TaggedSocket;
    ws.isAlive = true;

    let ffmpegProc: ReturnType<typeof spawn> | null = null;
    let destId = '';
    let platform = 'plateforme';
    let streamKeySecret = '';
    let confirmedLive = false;
    let closingByClient = false;
    let lastStatsSentAt = 0;
    let lastErrorLine = '';
    let stderrBuf = '';
    let initializing = false;
    let pendingChunks: Buffer[] = [];

    const maskSecret = (text: string): string => {
      if (!streamKeySecret || streamKeySecret.length < 4) return text;
      return text.split(streamKeySecret).join('***');
    };

    const cleanupProc = () => {
      initializing = false;
      pendingChunks = [];
      const proc = ffmpegProc;
      ffmpegProc = null;
      if (!proc) return;
      try {
        proc.stdin?.end();
      } catch {
        // ignore
      }
      try {
        proc.kill('SIGTERM');
      } catch {
        // ignore
      }
      setTimeout(() => {
        try {
          if (proc.exitCode === null) proc.kill('SIGKILL');
        } catch {
          // ignore
        }
      }, 2000).unref();
    };

    ws.on('pong', () => {
      ws.isAlive = true;
    });

    ws.on('message', async (data, isBinary) => {
      ws.isAlive = true;

      // Binary chunk from MediaRecorder -> pipe straight into FFmpeg stdin
      if (isBinary) {
        const buf = Buffer.isBuffer(data) ? data : Buffer.from(data as ArrayBuffer);
        if (buf.length === 0) return;
        if (initializing) {
          if (pendingChunks.length < 16) pendingChunks.push(buf);
          return;
        }
        if (!ffmpegProc || !ffmpegProc.stdin || ffmpegProc.stdin.destroyed) return;
        try {
          ffmpegProc.stdin.write(buf);
        } catch {
          // ignore pipe error, close listener will report
        }
        return;
      }

      let msg: Record<string, unknown>;
      try {
        msg = JSON.parse(data.toString()) as Record<string, unknown>;
      } catch {
        return;
      }
      const type = typeof msg.type === 'string' ? msg.type : '';

      if (type === 'ping') {
        sendJson(ws, { type: 'pong', ts: Date.now() });
        return;
      }

      if (type === 'stop') {
        closingByClient = true;
        cleanupProc();
        sendJson(ws, { type: 'rtmp:stopped', id: destId });
        return;
      }

      if (type === 'init') {
        if (ffmpegProc) cleanupProc();
        confirmedLive = false;
        closingByClient = false;
        lastErrorLine = '';
        stderrBuf = '';

        const rawDest =
          msg.destination && typeof msg.destination === 'object'
            ? (msg.destination as Record<string, unknown>)
            : Array.isArray(msg.destinations) && msg.destinations[0] && typeof msg.destinations[0] === 'object'
              ? (msg.destinations[0] as Record<string, unknown>)
              : null;

        if (!rawDest) {
          sendJson(ws, { type: 'rtmp:error', id: '', message: 'Destination manquante.' });
          return;
        }

        destId = sanitizeText(rawDest.id, 64);
        platform = sanitizeText(rawDest.platform, 32) || 'plateforme';
        const serverUrl = typeof rawDest.serverUrl === 'string' ? rawDest.serverUrl.trim() : '';
        const streamKey = typeof rawDest.streamKey === 'string' ? rawDest.streamKey.trim() : '';
        streamKeySecret = streamKey;

        if (!RTMP_URL_RE.test(serverUrl)) {
          sendJson(ws, {
            type: 'rtmp:error',
            id: destId,
            message: 'URL RTMP/RTMPS invalide. Elle doit commencer par rtmp:// ou rtmps://.',
          });
          return;
        }
        if (!streamKey) {
          sendJson(ws, {
            type: 'rtmp:error',
            id: destId,
            message: `Clé de stream manquante pour ${platform}.`,
          });
          return;
        }

        const bitrateRaw = Number(rawDest.bitrateKbps ?? 4000);
        const bitrateKbps = Number.isFinite(bitrateRaw)
          ? Math.max(500, Math.min(16000, Math.round(bitrateRaw)))
          : 4000;
        const audioBitrateRaw = Number(msg.audioBitrateKbps ?? rawDest.audioBitrateKbps ?? 128);
        const audioBitrateKbps = Number.isFinite(audioBitrateRaw)
          ? Math.max(64, Math.min(320, Math.round(audioBitrateRaw)))
          : 128;
        const fpsRaw = Number(msg.fps ?? 30);
        const fps = Number.isFinite(fpsRaw)
          ? Math.max(15, Math.min(60, Math.round(fpsRaw)))
          : 30;
        const hasAudio = msg.hasAudio !== false;

        const ALLOWED_STREAM_FORMATS = new Set(['flv', 'mpegts', 'mkv', 'mp4']);
        const rawStreamFmt = typeof msg.streamFormat === 'string' ? msg.streamFormat.toLowerCase() : 'flv';
        const streamFormat = ALLOWED_STREAM_FORMATS.has(rawStreamFmt) ? rawStreamFmt : 'flv';

        const isStandardRtmpPlatform = ['facebook', 'youtube', 'twitch', 'kick', 'tiktok', 'x'].includes(
          platform.toLowerCase()
        );
        const effectiveFormat = isStandardRtmpPlatform ? 'flv' : streamFormat;
        const containerMap: Record<string, string> = {
          flv: 'flv',
          mpegts: 'mpegts',
          mkv: 'matroska',
          mp4: 'mp4',
        };
        const ffmpegFormat = containerMap[effectiveFormat] || 'flv';

        const availableEncoders = new Set(await (async () => {
          initializing = true;
          return probeFfmpegEncoders();
        })());
        const ALLOWED_VIDEO_ENCODERS = new Set([
          'libx264',
          'h264_nvenc',
          'h264_qsv',
          'h264_vaapi',
          'libvpx',
          'copy',
        ]);
        let videoEncoder =
          typeof msg.videoEncoder === 'string' && ALLOWED_VIDEO_ENCODERS.has(msg.videoEncoder)
            ? msg.videoEncoder
            : 'libx264';

        // Safety fallbacks so live broadcast never crashes on unsupported codec/container combinations
        if (videoEncoder === 'libvpx' && effectiveFormat === 'flv') {
          videoEncoder = 'libx264';
        }
        if (videoEncoder === 'copy' && effectiveFormat === 'flv' && String(msg.inputMime || '').includes('vp')) {
          videoEncoder = 'libx264';
        }
        if (videoEncoder !== 'copy' && !availableEncoders.has(videoEncoder)) {
          videoEncoder = 'libx264';
        }

        const ALLOWED_AUDIO_ENCODERS = new Set(['aac', 'libmp3lame', 'opus']);
        let audioEncoder =
          typeof msg.audioEncoder === 'string' && ALLOWED_AUDIO_ENCODERS.has(msg.audioEncoder)
            ? msg.audioEncoder
            : 'aac';
        if (audioEncoder === 'opus' && effectiveFormat === 'flv') {
          audioEncoder = 'aac';
        }
        const ffmpegAudioCodec = audioEncoder === 'opus' ? 'libopus' : audioEncoder;

        const ALLOWED_PRESETS = new Set([
          'ultrafast',
          'superfast',
          'veryfast',
          'faster',
          'fast',
          'medium',
        ]);
        const x264Preset =
          typeof msg.x264Preset === 'string' && ALLOWED_PRESETS.has(msg.x264Preset)
            ? msg.x264Preset
            : 'ultrafast';

        const ALLOWED_PROFILES = new Set(['baseline', 'main', 'high']);
        const x264Profile =
          typeof msg.x264Profile === 'string' && ALLOWED_PROFILES.has(msg.x264Profile)
            ? msg.x264Profile
            : 'main';

        const ALLOWED_TUNES = new Set(['zerolatency', 'film', 'animation', 'none']);
        const x264Tune =
          typeof msg.x264Tune === 'string' && ALLOWED_TUNES.has(msg.x264Tune)
            ? msg.x264Tune
            : 'zerolatency';

        const keyIntSecRaw = Number(msg.keyframeIntervalSec ?? 2);
        const keyIntSec = Number.isFinite(keyIntSecRaw)
          ? Math.max(1, Math.min(4, Math.round(keyIntSecRaw)))
          : 2;
        const gopSize = Math.max(15, fps * keyIntSec);

        const sampleRate = Number(msg.audioSampleRate) === 48000 ? 48000 : 44100;
        const rateControl =
          msg.rateControl === 'CRF' || msg.rateControl === 'VBR' ? msg.rateControl : 'CBR';
        const crfRaw = Number(msg.crfValue ?? 23);
        const crf = Number.isFinite(crfRaw) ? Math.max(16, Math.min(32, Math.round(crfRaw))) : 23;

        const base = serverUrl.replace(/\/+$/, '');
        const rtmpTarget = `${base}/${streamKey}`;

        const args: string[] = [
          '-hide_banner',
          '-loglevel', 'warning',
          '-stats',
          '-fflags', '+genpts+nobuffer',
          '-analyzeduration', '1000000',
          '-probesize', '1000000',
          '-i', 'pipe:0',
        ];
        if (!hasAudio) {
          args.push(
            '-f', 'lavfi',
            '-i', `anullsrc=channel_layout=stereo:sample_rate=${sampleRate}`,
            '-map', '0:v:0',
            '-map', '1:a:0',
            '-shortest'
          );
        }

        if (videoEncoder === 'copy') {
          args.push('-c:v', 'copy');
        } else if (videoEncoder === 'libvpx') {
          args.push(
            '-c:v', 'libvpx',
            '-deadline', 'realtime',
            '-cpu-used', '6',
            '-b:v', `${bitrateKbps}k`,
            '-g', String(gopSize)
          );
        } else {
          args.push('-c:v', videoEncoder);
          if (videoEncoder === 'libx264') {
            args.push('-preset', x264Preset, '-profile:v', x264Profile);
            if (x264Tune !== 'none') args.push('-tune', x264Tune);
            args.push('-threads', '2');
          }
          args.push('-pix_fmt', 'yuv420p');
          if (rateControl === 'CRF' && videoEncoder === 'libx264') {
            args.push('-crf', String(crf), '-maxrate', `${bitrateKbps}k`, '-bufsize', `${bitrateKbps * 2}k`);
          } else if (rateControl === 'VBR') {
            args.push('-b:v', `${bitrateKbps}k`, '-maxrate', `${Math.round(bitrateKbps * 1.25)}k`, '-bufsize', `${bitrateKbps * 2}k`);
          } else {
            args.push('-b:v', `${bitrateKbps}k`, '-maxrate', `${bitrateKbps}k`, '-bufsize', `${bitrateKbps * 2}k`);
          }
          args.push(
            '-g', String(gopSize),
            '-keyint_min', String(gopSize),
            '-sc_threshold', '0'
          );
        }

        args.push(
          '-c:a', ffmpegAudioCodec,
          '-b:a', `${audioBitrateKbps}k`,
          '-ar', String(sampleRate),
          '-ac', '2',
          '-f', ffmpegFormat
        );
        if (ffmpegFormat === 'flv') {
          args.push('-flvflags', 'no_duration_filesize', '-rtmp_live', 'live');
        } else if (ffmpegFormat === 'mp4') {
          args.push('-movflags', '+frag_keyframe+empty_moov+default_base_moof');
        }
        args.push(rtmpTarget);

        sendJson(ws, { type: 'rtmp:connecting', id: destId });

        const ffmpegBin = resolveFfmpegBin();
        let proc: ReturnType<typeof spawn>;
        try {
          proc = spawn(ffmpegBin, args, { stdio: ['pipe', 'ignore', 'pipe'] });
        } catch (syncErr) {
          const e = syncErr as NodeJS.ErrnoException;
          console.error('[ws/rtmp] sync spawn error:', e.code || e.message);
          const msg =
            e.code === 'ENOENT'
              ? 'FFmpeg est introuvable sur ce serveur (installez FFmpeg ou utilisez un relais externe wss://).'
              : e.code === 'EACCES'
                ? 'Droits insuffisants pour exécuter FFmpeg sur ce serveur.'
                : `Le relais FFmpeg n’a pas pu démarrer (${e.code || 'erreur'}).`;
          sendJson(ws, { type: 'rtmp:error', id: destId, message: msg });
          return;
        }
        ffmpegProc = proc;
        initializing = false;
        proc.stdin?.on('error', () => {
          // ignore broken pipe errors when FFmpeg exits before the WebSocket closes
        });
        // Flush any MediaRecorder header chunks buffered during encoder probe
        if (pendingChunks.length > 0 && proc.stdin && !proc.stdin.destroyed) {
          const queued = pendingChunks;
          pendingChunks = [];
          for (const chunk of queued) {
            try {
              proc.stdin.write(chunk);
            } catch {
              break;
            }
          }
        }

        proc.on('error', (err: NodeJS.ErrnoException) => {
          console.error('[ws/rtmp] spawn error:', err.code || err.message);
          if (!closingByClient) {
            const msg =
              err.code === 'ENOENT'
                ? 'FFmpeg est introuvable sur ce serveur (installez FFmpeg ou utilisez un relais externe wss://).'
                : err.code === 'EACCES'
                  ? 'Droits insuffisants pour exécuter FFmpeg sur ce serveur.'
                  : `Le relais FFmpeg n’a pas pu démarrer (${err.code || err.message || 'erreur'}).`;
            sendJson(ws, {
              type: 'rtmp:error',
              id: destId,
              message: msg,
            });
          }
          cleanupProc();
        });

        proc.stderr?.on('data', (chunk: Buffer) => {
          stderrBuf += maskSecret(chunk.toString('utf8'));
          // FFmpeg emits \r for progress updates and \n for errors
          const parts = stderrBuf.split(/[\r\n]+/);
          stderrBuf = parts.pop() || '';
          for (const rawLine of parts) {
            const line = rawLine.trim();
            if (!line) continue;
            const frameMatch = line.match(/frame=\s*(\d+)/);
            if (frameMatch) {
              const frames = parseInt(frameMatch[1], 10) || 0;
              const fpsMatch = line.match(/fps=\s*([\d.]+)/);
              const brMatch = line.match(/bitrate=\s*([\d.]+)\s*kbits\/s/);
              const curFps = fpsMatch ? Math.round(parseFloat(fpsMatch[1])) : 0;
              const curBr = brMatch ? Math.round(parseFloat(brMatch[1])) : 0;

              // Confirm LIVE strictly AFTER real video frames start being pushed to the target platform
              if (!confirmedLive && frames >= 1) {
                confirmedLive = true;
                sendJson(ws, {
                  type: 'rtmp:live',
                  id: destId,
                  startedAt: Date.now(),
                  frames,
                  fps: curFps || fps,
                  bitrateKbps: curBr || bitrateKbps,
                });
                lastStatsSentAt = Date.now();
              } else if (confirmedLive && Date.now() - lastStatsSentAt >= 1000) {
                lastStatsSentAt = Date.now();
                sendJson(ws, {
                  type: 'rtmp:stats',
                  id: destId,
                  frames,
                  fps: curFps,
                  bitrateKbps: curBr,
                });
              }
            } else {
              // Track last meaningful diagnostic line (masked)
              if (
                /error|refused|reset|invalid|failed|unauthorized|forbidden|403|404|badname|timeout|tls|ssl|broken pipe|end of file/i.test(line)
              ) {
                lastErrorLine = line;
              }
            }
          }
        });

        proc.on('close', (code) => {
          if (ffmpegProc === proc) ffmpegProc = null;
          if (closingByClient) return;
          if (code !== 0 || !confirmedLive) {
            sendJson(ws, {
              type: 'rtmp:error',
              id: destId,
              message: translateRtmpError(lastErrorLine || `Exit ${code}`, platform),
            });
          } else {
            sendJson(ws, { type: 'rtmp:stopped', id: destId });
          }
        });
      }
    });

    const onDisconnect = () => {
      closingByClient = true;
      cleanupProc();
    };
    ws.on('close', onDisconnect);
    ws.on('error', onDisconnect);
  });

  server.on('upgrade', (request, socket, head) => {
    const urlPath = (request.url || '').split('?')[0];
    if (urlPath === '/ws/rtmp') {
      rtmpWss.handleUpgrade(request, socket, head, (ws) => {
        rtmpWss.emit('connection', ws, request);
      });
      return;
    }
    if (urlPath === '/ws/projector') {
      projectorWss.handleUpgrade(request, socket, head, (ws) => {
        projectorWss.emit('connection', ws, request);
      });
      return;
    }
    if (urlPath === '/ws/chat') {
      chatWss.handleUpgrade(request, socket, head, (ws) => {
        chatWss.emit('connection', ws, request);
      });
      return;
    }
    if (urlPath !== '/ws/duplex') {
      // Allow other upgrade paths (e.g., Vite HMR if ever enabled) to pass through
      return;
    }
    wss.handleUpgrade(request, socket, head, (ws) => {
      wss.emit('connection', ws, request);
    });
  });

  wss.on('connection', (rawWs: WebSocket) => {
    const ws = rawWs as TaggedSocket;
    ws.isAlive = true;

    ws.on('pong', () => {
      ws.isAlive = true;
    });

    ws.on('message', (data) => {
      ws.isAlive = true;
      let msg: Record<string, unknown>;
      try {
        msg = JSON.parse(data.toString()) as Record<string, unknown>;
      } catch {
        sendJson(ws, { type: 'error', message: 'Message invalide.' });
        return;
      }

      const type = typeof msg.type === 'string' ? msg.type : '';

      // Application-level keepalive so mobile & proxy connections stay open indefinitely
      if (type === 'ping') {
        sendJson(ws, { type: 'pong', ts: Date.now() });
        return;
      }

      // 1. Host joins room
      if (type === 'host:join') {
        const roomId = sanitizeText(msg.roomId, 32);
        if (!ROOM_ID_RE.test(roomId)) {
          sendJson(ws, { type: 'error', message: 'Code de salle invalide.' });
          return;
        }
        const room = getOrCreateRoom(roomId);
        if (!room) {
          sendJson(ws, { type: 'error', message: 'Limite de salles atteinte.' });
          return;
        }

        // Replace previous host socket cleanly if reconnecting
        if (room.hostWs && room.hostWs !== ws) {
          const oldHost = room.hostWs as TaggedSocket;
          oldHost.roomId = undefined;
          oldHost.close();
        }

        ws.roomId = roomId;
        ws.role = 'host';
        ws.peerId = 'host';
        room.hostWs = ws;

        sendJson(ws, { type: 'host:joined', roomId });
        if (room.intercom.length > 0) {
          sendJson(ws, { type: 'intercom:history', messages: room.intercom });
        }
        broadcastRoomState(room);
        return;
      }

      // 2. Remote guest joins room via invite link
      if (type === 'guest:join') {
        const roomId = sanitizeText(msg.roomId, 32);
        if (!ROOM_ID_RE.test(roomId)) {
          sendJson(ws, { type: 'error', message: 'Lien de duplex invalide.' });
          return;
        }
        const room = getOrCreateRoom(roomId);
        if (!room) {
          sendJson(ws, { type: 'error', message: 'Limite de salles atteinte.' });
          return;
        }
        const guestId =
          sanitizeText(msg.guestId, 24) ||
          `g-${crypto.randomBytes(4).toString('hex')}`;
        const existing = room.guests.get(guestId);
        if (!existing && room.guests.size >= MAX_GUESTS_PER_ROOM) {
          sendJson(ws, {
            type: 'error',
            message: 'Ce duplex a atteint le nombre maximal de caméras.',
          });
          return;
        }
        const peerRole: PeerRole =
          msg.role === 'camera' ? 'camera' : 'guest';
        const name =
          sanitizeText(msg.name, 40) ||
          (peerRole === 'camera' ? 'Caméra mobile' : 'Invité');

        // Cleanly close any stale socket for this same guestId before replacing
        if (existing && existing.ws !== ws) {
          const oldWs = existing.ws as TaggedSocket;
          oldWs.roomId = undefined;
          oldWs.peerId = undefined;
          try {
            oldWs.close();
          } catch {
            // ignore
          }
        }
        const initZoom =
          typeof msg.zoom === 'number' && Number.isFinite(msg.zoom)
            ? Math.max(1, Math.min(8, msg.zoom))
            : existing
              ? existing.zoom
              : 1;
        const initZoomMin =
          typeof msg.zoomMin === 'number' && Number.isFinite(msg.zoomMin)
            ? Math.max(0.5, Math.min(2, msg.zoomMin))
            : existing?.zoomMin ?? 1;
        const initZoomMax =
          typeof msg.zoomMax === 'number' && Number.isFinite(msg.zoomMax)
            ? Math.max(1.5, Math.min(10, msg.zoomMax))
            : existing?.zoomMax ?? 4;
        const initBattery =
          typeof msg.batteryLevel === 'number' && Number.isFinite(msg.batteryLevel)
            ? Math.max(0, Math.min(100, Math.round(msg.batteryLevel)))
            : existing?.batteryLevel ?? null;
        const initCharging =
          typeof msg.batteryCharging === 'boolean'
            ? msg.batteryCharging
            : existing?.batteryCharging ?? null;
        const initQuality =
          sanitizeText(msg.qualityLabel, 24) ||
          (existing ? existing.qualityLabel : '');
        const guest: GuestRecord = {
          id: guestId,
          name,
          role: peerRole,
          tally: existing ? existing.tally : 'standby',
          audioMuted: Boolean(msg.audioMuted),
          videoMuted: Boolean(msg.videoMuted),
          onAir: existing ? existing.onAir : false,
          zoom: initZoom,
          zoomMin: initZoomMin,
          zoomMax: initZoomMax,
          zoomHw: Boolean(msg.zoomHw),
          batteryLevel: initBattery,
          batteryCharging: initCharging,
          qualityLabel: initQuality,
          joinedAt: existing ? existing.joinedAt : Date.now(),
          ws,
        };

        ws.roomId = roomId;
        ws.role = 'guest';
        ws.peerId = guestId;
        room.guests.set(guestId, guest);

        sendJson(ws, {
          type: 'guest:joined',
          roomId,
          guestId,
          name,
          role: peerRole,
        });
        const relevantHistory = room.intercom.filter(
          (m) =>
            m.senderId === guestId ||
            m.targetId === guestId ||
            m.targetId === 'all'
        );
        if (relevantHistory.length > 0) {
          sendJson(ws, { type: 'intercom:history', messages: relevantHistory });
        }
        sendJson(room.hostWs, {
          type: 'guest:joined',
          guest: {
            id: guest.id,
            name: guest.name,
            role: guest.role,
            tally: guest.tally,
            audioMuted: guest.audioMuted,
            videoMuted: guest.videoMuted,
            onAir: guest.onAir,
            zoom: guest.zoom,
            zoomMin: guest.zoomMin,
            zoomMax: guest.zoomMax,
            zoomHw: guest.zoomHw,
            batteryLevel: guest.batteryLevel,
            batteryCharging: guest.batteryCharging,
            qualityLabel: guest.qualityLabel,
            joinedAt: guest.joinedAt,
          },
        });
        broadcastRoomState(room);
        return;
      }

      // All following events require an active joined room
      const room = ws.roomId ? rooms.get(ws.roomId) : undefined;
      if (!room) {
        sendJson(ws, { type: 'error', message: 'Aucune salle active.' });
        return;
      }

      // 3. Guest self-media status & battery/zoom capability update
      if (type === 'guest:media' && ws.role === 'guest' && ws.peerId) {
        const guest = room.guests.get(ws.peerId);
        if (!guest) return;
        if (typeof msg.audioMuted === 'boolean') guest.audioMuted = msg.audioMuted;
        if (typeof msg.videoMuted === 'boolean') guest.videoMuted = msg.videoMuted;
        if (typeof msg.zoom === 'number' && Number.isFinite(msg.zoom)) {
          guest.zoom = Math.max(1, Math.min(8, msg.zoom));
        }
        if (typeof msg.zoomMin === 'number' && Number.isFinite(msg.zoomMin)) {
          guest.zoomMin = Math.max(0.5, Math.min(2, msg.zoomMin));
        }
        if (typeof msg.zoomMax === 'number' && Number.isFinite(msg.zoomMax)) {
          guest.zoomMax = Math.max(1.5, Math.min(10, msg.zoomMax));
        }
        if (typeof msg.zoomHw === 'boolean') {
          guest.zoomHw = msg.zoomHw;
        }
        if (typeof msg.batteryLevel === 'number' && Number.isFinite(msg.batteryLevel)) {
          guest.batteryLevel = Math.max(0, Math.min(100, Math.round(msg.batteryLevel)));
        }
        if (typeof msg.batteryCharging === 'boolean') {
          guest.batteryCharging = msg.batteryCharging;
        }
        if (typeof msg.qualityLabel === 'string') {
          guest.qualityLabel = sanitizeText(msg.qualityLabel, 24);
        }
        broadcastRoomState(room);
        return;
      }

      // 3b. Private off-air intercom message FROM phone camera / guest TO studio host
      if (type === 'guest:message' && ws.role === 'guest' && ws.peerId) {
        const guest = room.guests.get(ws.peerId);
        if (!guest) return;
        const text = sanitizeText(msg.text, 300);
        if (!text) return;
        const entry: IntercomEntry = {
          id: `ic-${Date.now()}-${crypto.randomBytes(3).toString('hex')}`,
          sender: 'camera',
          senderId: guest.id,
          senderName: guest.name,
          targetId: 'studio',
          text,
          at: Date.now(),
        };
        room.intercom.push(entry);
        if (room.intercom.length > 100) {
          room.intercom.splice(0, room.intercom.length - 100);
        }
        // Strictly private: only sent to host and echoed to sender, never to other guests or Program
        sendJson(room.hostWs, { type: 'intercom:message', message: entry });
        sendJson(guest.ws, { type: 'intercom:message', message: entry });
        return;
      }

      // 4. WebRTC Signaling Relay (strictly scoped to same room)
      if (
        type === 'webrtc:offer' ||
        type === 'webrtc:answer' ||
        type === 'webrtc:ice'
      ) {
        if (ws.role === 'guest' && ws.peerId) {
          const guest = room.guests.get(ws.peerId);
          sendJson(room.hostWs, {
            type,
            fromId: ws.peerId,
            role: guest?.role || 'guest',
            sdp: msg.sdp,
            candidate: msg.candidate,
          });
          return;
        }
        if (ws.role === 'host') {
          const targetId = sanitizeText(msg.targetId, 32);
          const guest = room.guests.get(targetId);
          if (guest) {
            sendJson(guest.ws, {
              type,
              fromId: 'host',
              sdp: msg.sdp,
              candidate: msg.candidate,
            });
          }
          return;
        }
      }

      // 5. Host-only authoritative controls
      if (ws.role !== 'host') return;

      if (type === 'host:set-onair') {
        const guestId = sanitizeText(msg.guestId, 32);
        const guest = room.guests.get(guestId);
        if (!guest) return;
        guest.onAir = Boolean(msg.onAir);
        guest.tally = guest.onAir ? 'live' : 'standby';
        broadcastRoomState(room);
        return;
      }

      if (type === 'host:set-tally') {
        const guestId = sanitizeText(msg.guestId, 32);
        const guest = room.guests.get(guestId);
        if (!guest) return;
        const rawTally = msg.tally;
        const nextTally: TallyState =
          rawTally === 'live' || rawTally === 'preview' ? rawTally : 'standby';
        guest.tally = nextTally;
        guest.onAir = nextTally === 'live';
        broadcastRoomState(room);
        return;
      }

      if (type === 'host:mute-guest') {
        const guestId = sanitizeText(msg.guestId, 32);
        const guest = room.guests.get(guestId);
        if (!guest) return;
        const muted = Boolean(msg.muted);
        guest.audioMuted = muted;
        sendJson(guest.ws, { type: 'director:mute', muted });
        broadcastRoomState(room);
        return;
      }

      if (type === 'host:kick-guest') {
        const guestId = sanitizeText(msg.guestId, 32);
        const guest = room.guests.get(guestId);
        if (!guest) return;
        sendJson(guest.ws, { type: 'director:kicked' });
        room.guests.delete(guestId);
        try {
          guest.ws.close();
        } catch {
          // ignore
        }
        sendJson(room.hostWs, { type: 'guest:left', guestId });
        broadcastRoomState(room);
        return;
      }

      if (type === 'host:cue') {
        const text = sanitizeText(msg.text, 160);
        if (!text) return;
        const targetId = sanitizeText(msg.targetId, 32);
        if (targetId && targetId !== 'all') {
          const guest = room.guests.get(targetId);
          sendJson(guest?.ws, { type: 'director:cue', text, at: Date.now() });
        } else {
          room.guests.forEach((guest) => {
            sendJson(guest.ws, { type: 'director:cue', text, at: Date.now() });
          });
        }
        return;
      }

      // Private off-air intercom message FROM studio host TO phone camera / guest
      if (type === 'host:message') {
        const text = sanitizeText(msg.text, 300);
        if (!text) return;
        const targetId = sanitizeText(msg.targetId, 32) || 'all';
        const entry: IntercomEntry = {
          id: `ic-${Date.now()}-${crypto.randomBytes(3).toString('hex')}`,
          sender: 'studio',
          senderId: 'studio',
          senderName: 'Régie',
          targetId,
          text,
          at: Date.now(),
        };
        room.intercom.push(entry);
        if (room.intercom.length > 100) {
          room.intercom.splice(0, room.intercom.length - 100);
        }
        sendJson(room.hostWs, { type: 'intercom:message', message: entry });
        if (targetId !== 'all') {
          const guest = room.guests.get(targetId);
          sendJson(guest?.ws, { type: 'intercom:message', message: entry });
        } else {
          room.guests.forEach((guest) => {
            sendJson(guest.ws, { type: 'intercom:message', message: entry });
          });
        }
        return;
      }

      // Remote zoom command from studio control room to a phone camera
      if (type === 'host:set-zoom') {
        const guestId = sanitizeText(msg.guestId, 32);
        const guest = room.guests.get(guestId);
        if (!guest) return;
        const rawZoom = Number(msg.zoom);
        if (!Number.isFinite(rawZoom)) return;
        const clamped = Math.max(
          guest.zoomMin || 1,
          Math.min(guest.zoomMax || 8, Number(rawZoom.toFixed(2)))
        );
        sendJson(guest.ws, { type: 'director:zoom', zoom: clamped });
        if (!guest.zoomHw) {
          guest.zoom = clamped;
          broadcastRoomState(room);
        }
      }
    });

    ws.on('close', () => cleanupPeer(ws));
    ws.on('error', () => cleanupPeer(ws));
  });

  // Periodic keep-alive ping to clean stale mobile connections
  const heartbeat = setInterval(() => {
    wss.clients.forEach((raw) => {
      const ws = raw as TaggedSocket;
      if (ws.isAlive === false) {
        cleanupPeer(ws);
        ws.terminate();
        return;
      }
      ws.isAlive = false;
      ws.ping();
    });
  }, 30000);

  wss.on('close', () => clearInterval(heartbeat));

  if (!IS_PROD) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true, hmr: false, ws: false },
      appType: 'spa',
    });
    // Vite 8 still serves /@vite/client opening a failing ws://...:24678 socket
    // even with hmr: false / ws: false in middlewareMode. Serve a clean stub
    // preserving style injection and no-op hot context without any dead WS.
    app.get('/@vite/client', (_req, res) => {
      res.setHeader('Content-Type', 'application/javascript; charset=utf-8');
      res.setHeader('Cache-Control', 'no-store');
      res.send(`
const sheetsMap = new Map();
export function updateStyle(id, content) {
  let style = sheetsMap.get(id);
  if (!style) {
    style = document.createElement('style');
    style.setAttribute('type', 'text/css');
    style.setAttribute('data-vite-dev-id', id);
    style.textContent = content;
    document.head.appendChild(style);
    sheetsMap.set(id, style);
  } else {
    style.textContent = content;
  }
}
export function removeStyle(id) {
  const style = sheetsMap.get(id);
  if (style) {
    document.head.removeChild(style);
    sheetsMap.delete(id);
  }
}
export function injectQuery(url, queryToInject) {
  if (!url.startsWith('.') && !url.startsWith('/')) return url;
  const [base, hash = ''] = url.split('#');
  const [pathname, search = ''] = base.split('?');
  const sep = search ? '&' : '';
  return pathname + '?' + queryToInject + sep + search + (hash ? '#' + hash : '');
}
export function createHotContext() {
  const noop = () => {};
  return {
    data: {},
    accept: noop,
    acceptExports: noop,
    dispose: noop,
    prune: noop,
    invalidate: noop,
    on: noop,
    off: noop,
    send: noop,
  };
}
export class ErrorOverlay extends HTMLElement {}
`);
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(
      express.static(distDir, {
        setHeaders: (res, filePath) => {
          if (filePath.endsWith('.webmanifest')) {
            res.setHeader('Content-Type', 'application/manifest+json');
          } else if (
            filePath.endsWith('sw.js') ||
            filePath.endsWith('registerSW.js')
          ) {
            res.setHeader('Cache-Control', 'no-cache');
          }
        },
      })
    );
    app.get('*', (_req, res) => {
      const indexFile = path.join(distDir, 'index.html');
      if (fs.existsSync(indexFile)) {
        res.sendFile(indexFile);
      } else {
        res.status(404).send('Build not found');
      }
    });
  }

  server.listen(PORT, '0.0.0.0', () => {
    console.log(`CastFlowJT server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
