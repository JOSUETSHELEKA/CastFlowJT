import crypto from 'crypto';
import fs from 'fs';
import http from 'http';
import os from 'os';
import path from 'path';
import { fileURLToPath } from 'url';
import express from 'express';
import { WebSocket, WebSocketServer } from 'ws';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const IS_PROD = process.env.NODE_ENV === 'production';

const ROOM_ID_RE = /^[A-Za-z0-9_-]{6,32}$/;
const MAX_ROOMS = 200;
const MAX_GUESTS_PER_ROOM = 24;
const MAX_MESSAGE_BYTES = 256 * 1024;

type PeerRole = 'guest' | 'camera';
type TallyState = 'standby' | 'preview' | 'live';

interface GuestRecord {
  id: string;
  name: string;
  role: PeerRole;
  tally: TallyState;
  audioMuted: boolean;
  videoMuted: boolean;
  onAir: boolean;
  zoom: number;
  qualityLabel: string;
  joinedAt: number;
  ws: WebSocket;
}

interface RoomState {
  id: string;
  hostWs: WebSocket | null;
  guests: Map<string, GuestRecord>;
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

  server.on('upgrade', (request, socket, head) => {
    const urlPath = (request.url || '').split('?')[0];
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

      // 3. Guest self-media status update
      if (type === 'guest:media' && ws.role === 'guest' && ws.peerId) {
        const guest = room.guests.get(ws.peerId);
        if (!guest) return;
        if (typeof msg.audioMuted === 'boolean') guest.audioMuted = msg.audioMuted;
        if (typeof msg.videoMuted === 'boolean') guest.videoMuted = msg.videoMuted;
        if (typeof msg.zoom === 'number' && Number.isFinite(msg.zoom)) {
          guest.zoom = Math.max(1, Math.min(8, msg.zoom));
        }
        if (typeof msg.qualityLabel === 'string') {
          guest.qualityLabel = sanitizeText(msg.qualityLabel, 24);
        }
        broadcastRoomState(room);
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
