import { spawn } from 'child_process';
import crypto from 'crypto';
import dns from 'dns';
import fs from 'fs';
import http from 'http';
import { createRequire } from 'module';
import net from 'net';
import os from 'os';
import path from 'path';
import tls from 'tls';
import { fileURLToPath } from 'url';
import express from 'express';
import JSZip from 'jszip';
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

  // --- Studio Owner Lock, Authorized Emails RBAC & Live Session Revocation (server-side only) ---
  const OWNER_AUTH_FILE = path.join(__dirname, '.studio-owner-auth.json');
  function stripEnvQuotes(raw: string): string {
    const trimmed = raw.trim();
    if (
      trimmed.length >= 2 &&
      ((trimmed.startsWith('"') && trimmed.endsWith('"')) ||
        (trimmed.startsWith("'") && trimmed.endsWith("'")))
    ) {
      return trimmed.slice(1, -1).trim();
    }
    return trimmed;
  }
  const PRIMARY_OWNER_EMAIL = 'josuetsheleka@gmail.com';
  const RAW_ENV_OWNER_EMAIL = stripEnvQuotes(process.env.STUDIO_OWNER_EMAIL || '')
    .replace(/^mailto:/i, '')
    .trim()
    .toLowerCase();
  // Always keep josuetsheleka@gmail.com as primary administrator so a malformed/mismatched secret cannot lock out the owner.
  const OWNER_EMAIL = PRIMARY_OWNER_EMAIL;
  const ENV_OWNER_PASSCODE = stripEnvQuotes(process.env.STUDIO_OWNER_PASSCODE || '');
  const STUDIO_SESSION_SECRET =
    stripEnvQuotes(process.env.STUDIO_SESSION_SECRET || '') ||
    crypto.randomBytes(32).toString('hex');
  const SESSION_TTL_MS = 12 * 60 * 60 * 1000;
  const BASIC_EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
  if (RAW_ENV_OWNER_EMAIL && RAW_ENV_OWNER_EMAIL !== PRIMARY_OWNER_EMAIL) {
    console.warn(
      `[studio-auth] STUDIO_OWNER_EMAIL ne correspond pas à l’administrateur principal (${PRIMARY_OWNER_EMAIL}) — ignoré pour éviter le blocage.`
    );
  }

  type StudioAuthRole = 'owner' | 'member';

  interface AuthorizedMember {
    email: string;
    label: string;
    passwordSalt: string | null;
    passwordHash: string | null;
    active: boolean;
    sessionVersion: number;
    addedAt: number;
    addedBy: string;
  }

  interface PersistedOwnerAuth {
    ownerEmail: string;
    passwordSalt: string | null;
    passwordHash: string | null;
    sessionVersion: number;
    authorizedMembers: AuthorizedMember[];
    updatedAt: number;
  }

  interface ActiveOwnerSession {
    sid: string;
    email: string;
    role: StudioAuthRole;
    ver: number;
    deviceLabel: string;
    createdAt: number;
    lastSeenAt: number;
  }

  interface OwnerTokenPayload {
    email: string;
    role: StudioAuthRole;
    sid: string;
    ver: number;
    iat: number;
    exp: number;
  }

  function sanitizeMemberRecord(raw: unknown): AuthorizedMember | null {
    if (!raw || typeof raw !== 'object') return null;
    const obj = raw as Partial<AuthorizedMember>;
    const email = sanitizeText(obj.email, 160).toLowerCase();
    if (!email || !BASIC_EMAIL_RE.test(email) || email === OWNER_EMAIL) return null;
    const ver =
      typeof obj.sessionVersion === 'number' &&
      Number.isInteger(obj.sessionVersion) &&
      obj.sessionVersion >= 1
        ? obj.sessionVersion
        : 1;
    return {
      email,
      label: sanitizeText(obj.label, 80),
      passwordSalt:
        typeof obj.passwordSalt === 'string' && obj.passwordSalt
          ? obj.passwordSalt
          : null,
      passwordHash:
        typeof obj.passwordHash === 'string' && obj.passwordHash
          ? obj.passwordHash
          : null,
      active: obj.active !== false,
      sessionVersion: ver,
      addedAt: typeof obj.addedAt === 'number' ? obj.addedAt : Date.now(),
      addedBy: OWNER_EMAIL,
    };
  }

  function loadOwnerAuthState(): PersistedOwnerAuth {
    try {
      if (fs.existsSync(OWNER_AUTH_FILE)) {
        const raw = JSON.parse(
          fs.readFileSync(OWNER_AUTH_FILE, 'utf8')
        ) as Partial<PersistedOwnerAuth>;
        const ver =
          typeof raw.sessionVersion === 'number' &&
          Number.isInteger(raw.sessionVersion) &&
          raw.sessionVersion >= 1
            ? raw.sessionVersion
            : 1;
        const membersRaw = Array.isArray(raw.authorizedMembers)
          ? raw.authorizedMembers
          : [];
        const seen = new Set<string>();
        const members: AuthorizedMember[] = [];
        for (const item of membersRaw) {
          const clean = sanitizeMemberRecord(item);
          if (clean && !seen.has(clean.email)) {
            seen.add(clean.email);
            members.push(clean);
          }
        }
        return {
          ownerEmail: OWNER_EMAIL,
          passwordSalt:
            typeof raw.passwordSalt === 'string' && raw.passwordSalt
              ? raw.passwordSalt
              : null,
          passwordHash:
            typeof raw.passwordHash === 'string' && raw.passwordHash
              ? raw.passwordHash
              : null,
          sessionVersion: ver,
          authorizedMembers: members,
          updatedAt: typeof raw.updatedAt === 'number' ? raw.updatedAt : Date.now(),
        };
      }
    } catch {
      // fallback to fresh locked state
    }
    return {
      ownerEmail: OWNER_EMAIL,
      passwordSalt: null,
      passwordHash: null,
      sessionVersion: 1,
      authorizedMembers: [],
      updatedAt: Date.now(),
    };
  }

  function saveOwnerAuthState(state: PersistedOwnerAuth): void {
    try {
      fs.writeFileSync(OWNER_AUTH_FILE, JSON.stringify(state, null, 2), {
        mode: 0o600,
      });
    } catch {
      // ignore read-only fs errors; in-memory state still enforces lock
    }
  }

  const ownerAuthState: PersistedOwnerAuth = loadOwnerAuthState();
  const activeOwnerSessions = new Map<string, ActiveOwnerSession>();
  const ownerLoginAttempts = new Map<string, { count: number; resetAt: number }>();

  function findMemberByEmail(email: string): AuthorizedMember | undefined {
    const clean = email.trim().toLowerCase();
    return ownerAuthState.authorizedMembers.find((m) => m.email === clean);
  }

  interface OwnerAuthSocket extends WebSocket {
    isAlive?: boolean;
    sessionId?: string;
    sessionEmail?: string;
    sessionRole?: StudioAuthRole;
    sessionVer?: number;
  }

  const studioAuthWss = new WebSocketServer({
    noServer: true,
    maxPayload: 8 * 1024,
  });

  function hashOwnerPasscode(
    passcode: string,
    saltHex?: string
  ): { salt: string; hash: string } {
    const salt = saltHex || crypto.randomBytes(16).toString('hex');
    const derived = crypto
      .scryptSync(passcode, Buffer.from(salt, 'hex'), 64)
      .toString('hex');
    return { salt, hash: derived };
  }

  function verifyStoredPasscode(
    passcode: string,
    saltHex: string,
    expectedHashHex: string
  ): boolean {
    try {
      const derived = crypto.scryptSync(
        passcode,
        Buffer.from(saltHex, 'hex'),
        64
      );
      const expected = Buffer.from(expectedHashHex, 'hex');
      if (derived.length !== expected.length) return false;
      return crypto.timingSafeEqual(derived, expected);
    } catch {
      return false;
    }
  }

  function verifyEnvPasscode(passcode: string, expected: string): boolean {
    if (!expected) return false;
    const a = crypto.createHash('sha256').update(passcode).digest();
    const b = crypto.createHash('sha256').update(expected).digest();
    return crypto.timingSafeEqual(a, b);
  }

  function signOwnerToken(payload: OwnerTokenPayload): string {
    const data = Buffer.from(JSON.stringify(payload), 'utf8').toString(
      'base64url'
    );
    const sig = crypto
      .createHmac('sha256', STUDIO_SESSION_SECRET)
      .update(data)
      .digest('base64url');
    return `${data}.${sig}`;
  }

  function isSessionStillValid(sess: ActiveOwnerSession): boolean {
    if (sess.email === OWNER_EMAIL) {
      return sess.role === 'owner' && sess.ver === ownerAuthState.sessionVersion;
    }
    const member = findMemberByEmail(sess.email);
    if (!member || !member.active) return false;
    return sess.role === 'member' && sess.ver === member.sessionVersion;
  }

  function verifyOwnerToken(
    token: string | null | undefined
  ): OwnerTokenPayload | null {
    if (!token || typeof token !== 'string') return null;
    const parts = token.split('.');
    if (parts.length !== 2) return null;
    const [data, sig] = parts;
    if (!data || !sig) return null;
    const expectedSig = crypto
      .createHmac('sha256', STUDIO_SESSION_SECRET)
      .update(data)
      .digest('base64url');
    const sigBuf = Buffer.from(sig);
    const expBuf = Buffer.from(expectedSig);
    if (
      sigBuf.length !== expBuf.length ||
      !crypto.timingSafeEqual(sigBuf, expBuf)
    ) {
      return null;
    }
    try {
      const parsed = JSON.parse(
        Buffer.from(data, 'base64url').toString('utf8')
      ) as Partial<OwnerTokenPayload>;
      if (
        typeof parsed.email !== 'string' ||
        typeof parsed.sid !== 'string' ||
        typeof parsed.ver !== 'number' ||
        typeof parsed.iat !== 'number' ||
        typeof parsed.exp !== 'number'
      ) {
        return null;
      }
      if (parsed.exp < Date.now()) return null;
      const role: StudioAuthRole =
        parsed.role === 'owner' && parsed.email === OWNER_EMAIL
          ? 'owner'
          : 'member';
      if (parsed.email === OWNER_EMAIL) {
        if (parsed.role !== 'owner' || parsed.ver !== ownerAuthState.sessionVersion) {
          return null;
        }
      } else {
        const member = findMemberByEmail(parsed.email);
        if (!member || !member.active || parsed.ver !== member.sessionVersion) {
          return null;
        }
      }
      const active = activeOwnerSessions.get(parsed.sid);
      if (!active || active.email !== parsed.email || !isSessionStillValid(active)) {
        return null;
      }
      active.lastSeenAt = Date.now();
      return {
        email: parsed.email,
        role,
        sid: parsed.sid,
        ver: parsed.ver,
        iat: parsed.iat,
        exp: parsed.exp,
      };
    } catch {
      return null;
    }
  }

  function extractBearerToken(req: express.Request): string | null {
    const header = req.headers.authorization;
    if (!header || typeof header !== 'string') return null;
    if (!header.startsWith('Bearer ')) return null;
    return header.slice(7).trim() || null;
  }

  function requireOwnerAuth(
    req: express.Request,
    res: express.Response,
    next: express.NextFunction
  ): void {
    const token = extractBearerToken(req);
    const payload = verifyOwnerToken(token);
    if (!payload) {
      res.status(401).json({
        ok: false,
        error: 'Accès refusé. Veuillez vous connecter avec un compte autorisé.',
      });
      return;
    }
    (req as express.Request & { ownerSession?: OwnerTokenPayload }).ownerSession =
      payload;
    next();
  }

  function requirePrimaryAdmin(
    req: express.Request,
    res: express.Response,
    next: express.NextFunction
  ): void {
    requireOwnerAuth(req, res, () => {
      const ownerSession = (
        req as express.Request & { ownerSession?: OwnerTokenPayload }
      ).ownerSession;
      if (
        !ownerSession ||
        ownerSession.role !== 'owner' ||
        ownerSession.email !== OWNER_EMAIL
      ) {
        res.status(403).json({
          ok: false,
          error:
            'Action réservée exclusivement à l’administrateur principal.',
        });
        return;
      }
      next();
    });
  }

  function deriveDeviceLabel(req: express.Request, explicit?: unknown): string {
    const cleanExplicit = sanitizeText(explicit, 80);
    if (cleanExplicit) return cleanExplicit;
    const ua = String(req.headers['user-agent'] || '');
    if (/iPhone/i.test(ua)) return 'iPhone';
    if (/iPad/i.test(ua)) return 'iPad';
    if (/Android/i.test(ua)) return 'Téléphone Android';
    if (/Windows/i.test(ua)) return 'PC Windows';
    if (/Mac OS X|Macintosh/i.test(ua)) return 'Mac';
    if (/Linux/i.test(ua)) return 'PC Linux';
    return 'Appareil inconnu';
  }

  function checkRateLimit(req: express.Request): boolean {
    const ip = String(
      req.headers['x-forwarded-for'] || req.socket.remoteAddress || 'unknown'
    )
      .split(',')[0]
      .trim();
    const now = Date.now();
    const existing = ownerLoginAttempts.get(ip);
    if (!existing || existing.resetAt < now) {
      ownerLoginAttempts.set(ip, { count: 0, resetAt: now + 10 * 60 * 1000 });
      return true;
    }
    return existing.count < 10;
  }

  function recordFailedLogin(req: express.Request): void {
    const ip = String(
      req.headers['x-forwarded-for'] || req.socket.remoteAddress || 'unknown'
    )
      .split(',')[0]
      .trim();
    const now = Date.now();
    const existing = ownerLoginAttempts.get(ip);
    if (!existing || existing.resetAt < now) {
      ownerLoginAttempts.set(ip, { count: 1, resetAt: now + 10 * 60 * 1000 });
    } else {
      existing.count += 1;
    }
  }

  function clearFailedLogin(req: express.Request): void {
    const ip = String(
      req.headers['x-forwarded-for'] || req.socket.remoteAddress || 'unknown'
    )
      .split(',')[0]
      .trim();
    ownerLoginAttempts.delete(ip);
  }

  function issueStudioSession(
    email: string,
    role: StudioAuthRole,
    sessionVersion: number,
    deviceLabel: string
  ): {
    token: string;
    session: ActiveOwnerSession;
    expiresAt: number;
  } {
    const now = Date.now();
    const expiresAt = now + SESSION_TTL_MS;
    const sid = crypto.randomBytes(16).toString('base64url');
    const session: ActiveOwnerSession = {
      sid,
      email,
      role,
      ver: sessionVersion,
      deviceLabel,
      createdAt: now,
      lastSeenAt: now,
    };
    activeOwnerSessions.set(sid, session);
    const token = signOwnerToken({
      email,
      role,
      sid,
      ver: sessionVersion,
      iat: now,
      exp: expiresAt,
    });
    return { token, session, expiresAt };
  }

  function pruneExpiredSessions(): void {
    const cutoff = Date.now() - SESSION_TTL_MS;
    activeOwnerSessions.forEach((sess, sid) => {
      if (sess.createdAt < cutoff || !isSessionStillValid(sess)) {
        activeOwnerSessions.delete(sid);
      }
    });
  }

  function broadcastSessionRevoked(exceptSid?: string): void {
    studioAuthWss.clients.forEach((raw) => {
      const client = raw as OwnerAuthSocket;
      if (client.readyState !== WebSocket.OPEN) return;
      if (exceptSid && client.sessionId === exceptSid) return;
      sendJson(client, {
        type: 'auth:revoked',
        sessionVersion: ownerAuthState.sessionVersion,
        reason: 'Votre session a été déconnectée par l’administrateur principal.',
      });
      try {
        client.close(4001, 'Revoked by primary admin');
      } catch {
        // ignore close errors
      }
    });
  }

  function broadcastEmailRevoked(targetEmail: string, reason: string): void {
    const clean = targetEmail.trim().toLowerCase();
    activeOwnerSessions.forEach((sess, sid) => {
      if (sess.email === clean) {
        activeOwnerSessions.delete(sid);
      }
    });
    studioAuthWss.clients.forEach((raw) => {
      const client = raw as OwnerAuthSocket;
      if (client.readyState !== WebSocket.OPEN) return;
      if (client.sessionEmail === clean) {
        sendJson(client, {
          type: 'auth:revoked',
          reason,
        });
        try {
          client.close(4001, 'Revoked by primary admin');
        } catch {
          // ignore close errors
        }
      }
    });
  }

  function broadcastSessionIdRevoked(targetSid: string, reason: string): void {
    activeOwnerSessions.delete(targetSid);
    studioAuthWss.clients.forEach((raw) => {
      const client = raw as OwnerAuthSocket;
      if (client.readyState !== WebSocket.OPEN) return;
      if (client.sessionId === targetSid) {
        sendJson(client, {
          type: 'auth:revoked',
          reason,
        });
        try {
          client.close(4001, 'Revoked by primary admin');
        } catch {
          // ignore close errors
        }
      }
    });
  }

  function serializeMembersForAdmin() {
    pruneExpiredSessions();
    const counts = new Map<string, number>();
    activeOwnerSessions.forEach((sess) => {
      counts.set(sess.email, (counts.get(sess.email) || 0) + 1);
    });
    return ownerAuthState.authorizedMembers.map((m) => ({
      email: m.email,
      label: m.label,
      active: m.active,
      hasPassword: Boolean(m.passwordHash && m.passwordSalt),
      activeSessions: counts.get(m.email) || 0,
      addedAt: m.addedAt,
    }));
  }

  studioAuthWss.on('connection', (rawWs: WebSocket) => {
    const ws = rawWs as OwnerAuthSocket;
    ws.isAlive = true;
    ws.on('pong', () => {
      ws.isAlive = true;
    });
    ws.on('message', (raw) => {
      try {
        const msg = JSON.parse(raw.toString('utf8')) as {
          type?: string;
          token?: string;
        };
        if (msg.type === 'auth' && typeof msg.token === 'string') {
          const payload = verifyOwnerToken(msg.token);
          if (!payload) {
            sendJson(ws, {
              type: 'auth:revoked',
              sessionVersion: ownerAuthState.sessionVersion,
              reason: 'Session invalide ou expirée.',
            });
            ws.close(4001, 'Invalid session');
            return;
          }
          ws.sessionId = payload.sid;
          ws.sessionEmail = payload.email;
          ws.sessionRole = payload.role;
          ws.sessionVer = payload.ver;
          const isOwner =
            payload.role === 'owner' && payload.email === OWNER_EMAIL;
          sendJson(ws, {
            type: 'auth:ok',
            role: isOwner ? 'owner' : 'member',
            ...(isOwner
              ? {
                  sessionVersion: ownerAuthState.sessionVersion,
                  activeSessionsCount: activeOwnerSessions.size,
                }
              : {}),
          });
        }
      } catch {
        // ignore malformed message
      }
    });
  });

  app.get('/api/studio-auth/status', (_req, res) => {
    pruneExpiredSessions();
    const envPasscodeSet = ENV_OWNER_PASSCODE.length > 0;
    const claimed = Boolean(
      ownerAuthState.passwordHash && ownerAuthState.passwordSalt
    );
    res.setHeader('Cache-Control', 'no-store');
    res.json({
      ok: true,
      envPasscodeSet,
      claimed,
      requiresSetup: !envPasscodeSet && !claimed,
      sessionVersion: ownerAuthState.sessionVersion,
    });
  });

  app.post('/api/studio-auth/claim', (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    if (
      ENV_OWNER_PASSCODE.length > 0 ||
      (ownerAuthState.passwordHash && ownerAuthState.passwordSalt)
    ) {
      res.status(409).json({
        ok: false,
        error:
          'Le mot de passe de l’administrateur principal est déjà configuré. Connectez-vous.',
      });
      return;
    }
    if (!checkRateLimit(req)) {
      res.status(429).json({
        ok: false,
        error: 'Trop de tentatives. Réessayez dans quelques minutes.',
      });
      return;
    }
    const body = (req.body || {}) as {
      email?: unknown;
      passcode?: unknown;
      deviceLabel?: unknown;
    };
    const email = sanitizeText(body.email, 160).toLowerCase();
    const passcode =
      typeof body.passcode === 'string' ? body.passcode.trim() : '';
    if (email !== OWNER_EMAIL) {
      recordFailedLogin(req);
      res.status(403).json({
        ok: false,
        error:
          'Adresse e-mail non autorisée. Seul l’administrateur principal peut activer JT STUDIO 2026.',
      });
      return;
    }
    if (passcode.length < 8 || passcode.length > 128) {
      res.status(400).json({
        ok: false,
        error: 'Le mot de passe doit contenir au moins 8 caractères.',
      });
      return;
    }
    const { salt, hash } = hashOwnerPasscode(passcode);
    ownerAuthState.passwordSalt = salt;
    ownerAuthState.passwordHash = hash;
    ownerAuthState.sessionVersion += 1;
    ownerAuthState.updatedAt = Date.now();
    activeOwnerSessions.clear();
    saveOwnerAuthState(ownerAuthState);
    clearFailedLogin(req);

    const buildOfflinePass = (
      userEmail: string,
      role: 'owner' | 'member',
      plainPasscode: string
    ) => {
      const salt = crypto.randomBytes(16);
      const iterations = 100000;
      const hash = crypto.pbkdf2Sync(plainPasscode, salt, iterations, 32, 'sha256');
      return {
        email: userEmail.toLowerCase(),
        role,
        saltHex: salt.toString('hex'),
        hashHex: hash.toString('hex'),
        iterations,
        grantedAt: Date.now(),
        expiresAt: Date.now() + 30 * 24 * 60 * 60 * 1000,
      };
    };

    const { token, session, expiresAt } = issueStudioSession(
      OWNER_EMAIL,
      'owner',
      ownerAuthState.sessionVersion,
      deriveDeviceLabel(req, body.deviceLabel)
    );
    broadcastSessionRevoked(session.sid);
    res.json({
      ok: true,
      token,
      userEmail: OWNER_EMAIL,
      ownerEmail: OWNER_EMAIL,
      role: 'owner',
      sessionId: session.sid,
      sessionVersion: ownerAuthState.sessionVersion,
      expiresAt,
      activeSessionsCount: activeOwnerSessions.size,
      offlinePass: buildOfflinePass(OWNER_EMAIL, 'owner', passcode),
    });
  });

  app.post('/api/studio-auth/member-setup', (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    if (!checkRateLimit(req)) {
      res.status(429).json({
        ok: false,
        error: 'Trop de tentatives. Réessayez dans quelques minutes.',
      });
      return;
    }
    const body = (req.body || {}) as {
      email?: unknown;
      passcode?: unknown;
      deviceLabel?: unknown;
    };
    const email = sanitizeText(body.email, 160).toLowerCase();
    const passcode =
      typeof body.passcode === 'string' ? body.passcode.trim() : '';
    if (email === OWNER_EMAIL) {
      res.status(403).json({
        ok: false,
        error:
          'Action non autorisée pour ce compte.',
      });
      return;
    }
    const member = findMemberByEmail(email);
    if (!member || !member.active) {
      recordFailedLogin(req);
      res.status(403).json({
        ok: false,
        error:
          'Cette adresse e-mail n’est pas autorisée. Demandez l’accès à l’administrateur principal.',
      });
      return;
    }
    if (member.passwordHash && member.passwordSalt) {
      res.status(409).json({
        ok: false,
        error: 'Ce compte possède déjà un mot de passe. Connectez-vous.',
      });
      return;
    }
    if (passcode.length < 8 || passcode.length > 128) {
      res.status(400).json({
        ok: false,
        error: 'Le mot de passe doit contenir au moins 8 caractères.',
      });
      return;
    }
    const { salt, hash } = hashOwnerPasscode(passcode);
    member.passwordSalt = salt;
    member.passwordHash = hash;
    member.sessionVersion += 1;
    ownerAuthState.updatedAt = Date.now();
    saveOwnerAuthState(ownerAuthState);
    clearFailedLogin(req);

    const { token, session, expiresAt } = issueStudioSession(
      member.email,
      'member',
      member.sessionVersion,
      deriveDeviceLabel(req, body.deviceLabel)
    );
    const offlineSalt = crypto.randomBytes(16);
    const offlineIterations = 100000;
    const offlineHash = crypto.pbkdf2Sync(passcode, offlineSalt, offlineIterations, 32, 'sha256');
    res.json({
      ok: true,
      token,
      userEmail: member.email,
      ownerEmail: member.email,
      role: 'member',
      sessionId: session.sid,
      expiresAt,
      offlinePass: {
        email: member.email.toLowerCase(),
        role: 'member',
        saltHex: offlineSalt.toString('hex'),
        hashHex: offlineHash.toString('hex'),
        iterations: offlineIterations,
        grantedAt: Date.now(),
        expiresAt: Date.now() + 30 * 24 * 60 * 60 * 1000,
      },
    });
  });

  app.post('/api/studio-auth/login', (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    if (!checkRateLimit(req)) {
      res.status(429).json({
        ok: false,
        error: 'Trop de tentatives. Réessayez dans quelques minutes.',
      });
      return;
    }
    const body = (req.body || {}) as {
      email?: unknown;
      passcode?: unknown;
      deviceLabel?: unknown;
    };
    const email = sanitizeText(body.email, 160).toLowerCase();
    const passcode =
      typeof body.passcode === 'string' ? body.passcode.trim() : '';

    // 1) Primary administrator (josuetsheleka@gmail.com)
    if (email === OWNER_EMAIL) {
      const envPasscodeSet = ENV_OWNER_PASSCODE.length > 0;
      const claimed = Boolean(
        ownerAuthState.passwordHash && ownerAuthState.passwordSalt
      );
      if (!envPasscodeSet && !claimed) {
        res.status(409).json({
          ok: false,
          error:
            'Aucun mot de passe défini pour l’administrateur principal. Activez d’abord le verrouillage.',
        });
        return;
      }
      const envMatch = envPasscodeSet
        ? verifyEnvPasscode(passcode, ENV_OWNER_PASSCODE)
        : false;
      const storedMatch = claimed
        ? verifyStoredPasscode(
            passcode,
            ownerAuthState.passwordSalt as string,
            ownerAuthState.passwordHash as string
          )
        : false;
      const valid = envMatch || storedMatch;
      if (!valid) {
        recordFailedLogin(req);
        res.status(401).json({
          ok: false,
          error: 'Mot de passe incorrect.',
        });
        return;
      }
      clearFailedLogin(req);
      pruneExpiredSessions();
      const { token, session, expiresAt } = issueStudioSession(
        OWNER_EMAIL,
        'owner',
        ownerAuthState.sessionVersion,
        deriveDeviceLabel(req, body.deviceLabel)
      );
      const offlineSalt = crypto.randomBytes(16);
      const offlineIterations = 100000;
      const offlineHash = crypto.pbkdf2Sync(passcode, offlineSalt, offlineIterations, 32, 'sha256');
      res.json({
        ok: true,
        token,
        userEmail: OWNER_EMAIL,
        ownerEmail: OWNER_EMAIL,
        role: 'owner',
        sessionId: session.sid,
        sessionVersion: ownerAuthState.sessionVersion,
        expiresAt,
        activeSessionsCount: activeOwnerSessions.size,
        offlinePass: {
          email: OWNER_EMAIL.toLowerCase(),
          role: 'owner',
          saltHex: offlineSalt.toString('hex'),
          hashHex: offlineHash.toString('hex'),
          iterations: offlineIterations,
          grantedAt: Date.now(),
          expiresAt: Date.now() + 30 * 24 * 60 * 60 * 1000,
        },
      });
      return;
    }

    // 2) Authorized email member
    const member = findMemberByEmail(email);
    if (!member) {
      recordFailedLogin(req);
      res.status(403).json({
        ok: false,
        error:
          'Cet appareil ou e-mail n’est pas autorisé. Demandez l’accès à l’administrateur principal.',
      });
      return;
    }
    if (!member.active) {
      recordFailedLogin(req);
      res.status(403).json({
        ok: false,
        error:
          'Votre accès a été suspendu par l’administrateur principal.',
      });
      return;
    }
    if (!member.passwordHash || !member.passwordSalt) {
      res.status(409).json({
        ok: false,
        needsMemberSetup: true,
        error:
          'Première connexion : créez votre mot de passe personnel pour activer cet accès.',
      });
      return;
    }
    if (!verifyStoredPasscode(passcode, member.passwordSalt, member.passwordHash)) {
      recordFailedLogin(req);
      res.status(401).json({
        ok: false,
        error: 'Mot de passe incorrect.',
      });
      return;
    }
    clearFailedLogin(req);
    pruneExpiredSessions();
    const { token, session, expiresAt } = issueStudioSession(
      member.email,
      'member',
      member.sessionVersion,
      deriveDeviceLabel(req, body.deviceLabel)
    );
    const offlineSalt = crypto.randomBytes(16);
    const offlineIterations = 100000;
    const offlineHash = crypto.pbkdf2Sync(passcode, offlineSalt, offlineIterations, 32, 'sha256');
    res.json({
      ok: true,
      token,
      userEmail: member.email,
      ownerEmail: member.email,
      role: 'member',
      sessionId: session.sid,
      expiresAt,
      offlinePass: {
        email: member.email.toLowerCase(),
        role: 'member',
        saltHex: offlineSalt.toString('hex'),
        hashHex: offlineHash.toString('hex'),
        iterations: offlineIterations,
        grantedAt: Date.now(),
        expiresAt: Date.now() + 30 * 24 * 60 * 60 * 1000,
      },
    });
  });

  app.get('/api/studio-auth/verify', requireOwnerAuth, (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    pruneExpiredSessions();
    const ownerSession = (
      req as express.Request & { ownerSession: OwnerTokenPayload }
    ).ownerSession;
    const isOwner =
      ownerSession.role === 'owner' && ownerSession.email === OWNER_EMAIL;
    res.json({
      ok: true,
      userEmail: ownerSession.email,
      ownerEmail: ownerSession.email,
      role: isOwner ? 'owner' : 'member',
      sessionId: ownerSession.sid,
      expiresAt: ownerSession.exp,
      ...(isOwner
        ? {
            sessionVersion: ownerSession.ver,
            activeSessionsCount: activeOwnerSessions.size,
          }
        : {}),
    });
  });

  app.get('/api/studio-auth/sessions', requirePrimaryAdmin, (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    pruneExpiredSessions();
    const ownerSession = (
      req as express.Request & { ownerSession: OwnerTokenPayload }
    ).ownerSession;
    const list = Array.from(activeOwnerSessions.values())
      .sort((a, b) => b.lastSeenAt - a.lastSeenAt)
      .map((s) => ({
        id: s.sid,
        email: s.email,
        role: s.role,
        deviceLabel: s.deviceLabel,
        createdAt: s.createdAt,
        lastSeenAt: s.lastSeenAt,
        current: s.sid === ownerSession.sid,
      }));
    res.json({
      ok: true,
      sessionVersion: ownerAuthState.sessionVersion,
      sessions: list,
      activeSessionsCount: list.length,
    });
  });

  app.post(
    '/api/studio-auth/sessions/:sid/revoke',
    requirePrimaryAdmin,
    (req, res) => {
      res.setHeader('Cache-Control', 'no-store');
      const ownerSession = (
        req as express.Request & { ownerSession: OwnerTokenPayload }
      ).ownerSession;
      const targetSid = sanitizeText(req.params.sid, 64);
      if (!targetSid) {
        res.status(400).json({ ok: false, error: 'Session invalide.' });
        return;
      }
      if (targetSid === ownerSession.sid) {
        res.status(400).json({
          ok: false,
          error: 'Utilisez « Verrouiller cet appareil » pour cette session.',
        });
        return;
      }
      broadcastSessionIdRevoked(
        targetSid,
        'Cet appareil a été déconnecté par l’administrateur principal.'
      );
      pruneExpiredSessions();
      res.json({
        ok: true,
        activeSessionsCount: activeOwnerSessions.size,
      });
    }
  );

  // --- Authorized Emails Management (Primary Admin ONLY) ---
  app.get('/api/studio-auth/members', requirePrimaryAdmin, (_req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    res.json({
      ok: true,
      primaryAdminEmail: OWNER_EMAIL,
      members: serializeMembersForAdmin(),
    });
  });

  app.post('/api/studio-auth/members', requirePrimaryAdmin, (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    const body = (req.body || {}) as {
      email?: unknown;
      label?: unknown;
      passcode?: unknown;
    };
    const email = sanitizeText(body.email, 160).toLowerCase();
    const label = sanitizeText(body.label, 80);
    const passcode =
      typeof body.passcode === 'string' ? body.passcode.trim() : '';

    if (!email || !BASIC_EMAIL_RE.test(email)) {
      res.status(400).json({ ok: false, error: 'Adresse e-mail invalide.' });
      return;
    }
    if (email === OWNER_EMAIL) {
      res.status(400).json({
        ok: false,
        error: 'Cette adresse est déjà l’administrateur principal.',
      });
      return;
    }
    if (findMemberByEmail(email)) {
      res.status(409).json({
        ok: false,
        error: 'Cette adresse e-mail possède déjà un accès.',
      });
      return;
    }
    if (passcode && (passcode.length < 8 || passcode.length > 128)) {
      res.status(400).json({
        ok: false,
        error:
          'Le mot de passe initial doit contenir au moins 8 caractères (ou rester vide).',
      });
      return;
    }
    const creds = passcode ? hashOwnerPasscode(passcode) : null;
    ownerAuthState.authorizedMembers.push({
      email,
      label,
      passwordSalt: creds ? creds.salt : null,
      passwordHash: creds ? creds.hash : null,
      active: true,
      sessionVersion: 1,
      addedAt: Date.now(),
      addedBy: OWNER_EMAIL,
    });
    ownerAuthState.updatedAt = Date.now();
    saveOwnerAuthState(ownerAuthState);
    res.json({
      ok: true,
      members: serializeMembersForAdmin(),
    });
  });

  app.patch('/api/studio-auth/members', requirePrimaryAdmin, (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    const body = (req.body || {}) as {
      email?: unknown;
      label?: unknown;
      active?: unknown;
      passcode?: unknown;
    };
    const email = sanitizeText(body.email, 160).toLowerCase();
    if (email === OWNER_EMAIL) {
      res.status(400).json({
        ok: false,
        error: 'Impossible de modifier ou suspendre l’administrateur principal.',
      });
      return;
    }
    const member = findMemberByEmail(email);
    if (!member) {
      res.status(404).json({ ok: false, error: 'Compte autorisé introuvable.' });
      return;
    }
    if (typeof body.label === 'string') {
      member.label = sanitizeText(body.label, 80);
    }
    if (typeof body.active === 'boolean') {
      member.active = body.active;
      if (!member.active) {
        member.sessionVersion += 1;
        broadcastEmailRevoked(
          member.email,
          'Votre accès a été suspendu par l’administrateur principal.'
        );
      }
    }
    if (typeof body.passcode === 'string' && body.passcode.trim().length > 0) {
      const nextPass = body.passcode.trim();
      if (nextPass.length < 8 || nextPass.length > 128) {
        res.status(400).json({
          ok: false,
          error: 'Le mot de passe doit contenir au moins 8 caractères.',
        });
        return;
      }
      const { salt, hash } = hashOwnerPasscode(nextPass);
      member.passwordSalt = salt;
      member.passwordHash = hash;
      member.sessionVersion += 1;
      broadcastEmailRevoked(
        member.email,
        'Votre mot de passe a été réinitialisé par l’administrateur principal.'
      );
    }
    ownerAuthState.updatedAt = Date.now();
    saveOwnerAuthState(ownerAuthState);
    res.json({
      ok: true,
      members: serializeMembersForAdmin(),
      activeSessionsCount: activeOwnerSessions.size,
    });
  });

  app.post(
    '/api/studio-auth/members/disconnect',
    requirePrimaryAdmin,
    (req, res) => {
      res.setHeader('Cache-Control', 'no-store');
      const body = (req.body || {}) as {
        email?: unknown;
        suspend?: unknown;
      };
      const email = sanitizeText(body.email, 160).toLowerCase();
      if (email === OWNER_EMAIL) {
        res.status(400).json({
          ok: false,
          error:
            'Utilisez « Déconnecter tous les autres » pour vos appareils d’administrateur principal.',
        });
        return;
      }
      const member = findMemberByEmail(email);
      if (!member) {
        res.status(404).json({ ok: false, error: 'Compte autorisé introuvable.' });
        return;
      }
      member.sessionVersion += 1;
      if (body.suspend === true) {
        member.active = false;
      }
      ownerAuthState.updatedAt = Date.now();
      saveOwnerAuthState(ownerAuthState);
      broadcastEmailRevoked(
        member.email,
        body.suspend === true
          ? 'Votre accès a été suspendu et déconnecté par l’administrateur principal.'
          : 'Votre session a été déconnectée par l’administrateur principal.'
      );
      res.json({
        ok: true,
        members: serializeMembersForAdmin(),
        activeSessionsCount: activeOwnerSessions.size,
      });
    }
  );

  app.delete('/api/studio-auth/members', requirePrimaryAdmin, (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    const body = (req.body || {}) as { email?: unknown };
    const email = sanitizeText(body.email, 160).toLowerCase();
    if (email === OWNER_EMAIL) {
      res.status(400).json({
        ok: false,
        error: 'Impossible de supprimer l’administrateur principal.',
      });
      return;
    }
    const idx = ownerAuthState.authorizedMembers.findIndex(
      (m) => m.email === email
    );
    if (idx === -1) {
      res.status(404).json({ ok: false, error: 'Compte autorisé introuvable.' });
      return;
    }
    ownerAuthState.authorizedMembers.splice(idx, 1);
    ownerAuthState.updatedAt = Date.now();
    saveOwnerAuthState(ownerAuthState);
    broadcastEmailRevoked(
      email,
      'Votre accès à JT STUDIO 2026 a été retiré par l’administrateur principal.'
    );
    res.json({
      ok: true,
      members: serializeMembersForAdmin(),
      activeSessionsCount: activeOwnerSessions.size,
    });
  });

  app.post('/api/studio-auth/logout', requireOwnerAuth, (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    const ownerSession = (
      req as express.Request & { ownerSession: OwnerTokenPayload }
    ).ownerSession;
    activeOwnerSessions.delete(ownerSession.sid);
    res.json({ ok: true });
  });

  app.post('/api/studio-auth/revoke-all', requirePrimaryAdmin, (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    const body = (req.body || {}) as {
      keepCurrent?: unknown;
      deviceLabel?: unknown;
    };
    const keepCurrent = body.keepCurrent !== false;

    ownerAuthState.sessionVersion += 1;
    ownerAuthState.authorizedMembers.forEach((m) => {
      m.sessionVersion += 1;
    });
    ownerAuthState.updatedAt = Date.now();
    activeOwnerSessions.clear();
    saveOwnerAuthState(ownerAuthState);

    if (keepCurrent) {
      const { token, session, expiresAt } = issueStudioSession(
        OWNER_EMAIL,
        'owner',
        ownerAuthState.sessionVersion,
        deriveDeviceLabel(req, body.deviceLabel)
      );
      broadcastSessionRevoked(session.sid);
      res.json({
        ok: true,
        token,
        userEmail: OWNER_EMAIL,
        ownerEmail: OWNER_EMAIL,
        role: 'owner',
        sessionId: session.sid,
        sessionVersion: ownerAuthState.sessionVersion,
        expiresAt,
        activeSessionsCount: activeOwnerSessions.size,
      });
      return;
    }

    broadcastSessionRevoked();
    res.json({
      ok: true,
      token: null,
      sessionVersion: ownerAuthState.sessionVersion,
      activeSessionsCount: 0,
    });
  });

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

  app.get('/api/bible/full/:translation', async (req, res) => {
    const rawTranslation = String(req.params.translation || 'ls1910')
      .trim()
      .toLowerCase();
    const translation = /^[a-z0-9_-]{2,24}$/.test(rawTranslation)
      ? rawTranslation
      : 'ls1910';
    try {
      const upstreamUrl = `https://api.getbible.net/v2/${encodeURIComponent(translation)}.json`;
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 30000);
      const upstream = await fetch(upstreamUrl, {
        signal: controller.signal,
        headers: { Accept: 'application/json' },
      });
      clearTimeout(timeout);
      if (!upstream.ok) {
        res.status(404).json({ error: 'Version biblique complète introuvable.' });
        return;
      }
      const text = await upstream.text();
      res.setHeader('Content-Type', 'application/json; charset=utf-8');
      res.setHeader('Cache-Control', 'public, max-age=86400');
      res.send(text);
    } catch {
      res.status(502).json({
        error: 'Impossible de télécharger cette version biblique (vérifiez votre connexion).',
      });
    }
  });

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
    // Prefer dynamically linked system FFmpeg (avoids static glibc DNS quirks)
    candidates.push(
      { path: '/usr/bin/ffmpeg', source: 'system' },
      { path: '/usr/local/bin/ffmpeg', source: 'system' },
      { path: '/bin/ffmpeg', source: 'system' }
    );
    // Fallback to bundled ffmpeg-static (always present on minimal hosted servers)
    if (bundledPath) {
      candidates.push({ path: bundledPath, source: 'bundled' });
    }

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
      loopbackBridge: true,
    });
  });

  // Helper to safely bundle whitelisted workspace paths into a downloadable ZIP
  const addPathToZip = (zip: JSZip, absPath: string, zipRelPath: string) => {
    if (!fs.existsSync(absPath)) return;
    const stat = fs.statSync(absPath);
    if (stat.isDirectory()) {
      const entries = fs.readdirSync(absPath);
      for (const entry of entries) {
        if (entry === 'node_modules' || entry === '.git' || entry === '.env') continue;
        addPathToZip(zip, path.join(absPath, entry), `${zipRelPath}/${entry}`);
      }
    } else if (stat.isFile()) {
      zip.file(zipRelPath, fs.readFileSync(absPath));
    }
  };

  app.get('/api/download/desktop-bundle', async (_req, res) => {
    try {
      const zip = new JSZip();
      const pkgPath = path.join(__dirname, 'package.json');
      let version = '1.0.0';
      try {
        const pkg = JSON.parse(fs.readFileSync(pkgPath, 'utf8')) as { version?: string };
        if (pkg.version) version = pkg.version;
      } catch {
        // default version
      }

      const safeEntries = [
        'dist',
        'public',
        'electron',
        'electron-builder.yml',
        'capacitor.config.json',
        'build-windows.bat',
        'package.json',
        'tsconfig.json',
        'vite.config.ts',
        'index.html',
        'server.ts',
        'LICENSE.txt',
        'LICENSE.md',
        'PACKAGING_GUIDE.md',
        'store',
        '.github/workflows',
      ];
      for (const rel of safeEntries) {
        addPathToZip(zip, path.join(__dirname, rel), `CastFlowJT/${rel}`);
      }

      const winLauncher = [
        '@echo off',
        'chcp 65001 >nul',
        'title CastFlowJT Studio',
        'cd /d "%~dp0"',
        'where node >nul 2>nul',
        'if errorlevel 1 (',
        '  echo Node.js est requis pour lancer le relais RTMP local.',
        '  echo Installez Node.js LTS depuis https://nodejs.org puis relancez ce fichier.',
        '  pause',
        '  exit /b 1',
        ')',
        'if not exist "node_modules" (',
        '  echo Installation des dependances locales (1ere execution)...',
        '  call npm install --legacy-peer-deps',
        ')',
        'start "" "http://127.0.0.1:3000"',
        'call npx tsx server.ts',
        '',
      ].join('\r\n');
      zip.file('CastFlowJT/Lancer-CastFlowJT-Windows.bat', winLauncher);

      const unixLauncher = [
        '#!/usr/bin/env bash',
        'set -e',
        'cd "$(dirname "$0")"',
        'if ! command -v node >/dev/null 2>&1; then',
        '  echo "Node.js est requis. Installez Node.js LTS depuis https://nodejs.org"',
        '  exit 1',
        'fi',
        'if [ ! -d "node_modules" ]; then',
        '  npm install --legacy-peer-deps',
        'fi',
        '(sleep 2 && (open http://127.0.0.1:3000 2>/dev/null || xdg-open http://127.0.0.1:3000 2>/dev/null || true)) &',
        'npx tsx server.ts',
        '',
      ].join('\n');
      zip.file('CastFlowJT/Lancer-CastFlowJT-Mac-Linux.sh', unixLauncher, {
        unixPermissions: '755',
      });

      const readme = [
        '==============================================================',
        `  CastFlowJT Studio v${version} — Pack Logiciel Local & Installable`,
        '==============================================================',
        '',
        '1. LANCEMENT IMMEDIAT (avec relais RTMP/RTMPS local sans blocage)',
        '   - Windows : double-cliquez sur Lancer-CastFlowJT-Windows.bat',
        '   - Mac/Linux : lancez ./Lancer-CastFlowJT-Mac-Linux.sh',
        '   -> Le studio s ouvre sur http://127.0.0.1:3000 avec FFmpeg integre.',
        '',
        '2. GENERER UN INSTALLATEUR WINDOWS (.exe Installateur & Portable)',
        '   - Double-cliquez sur build-windows.bat',
        '   -> Vos fichiers .exe seront dans release/windows/',
        '',
        '3. GENERER UN APK ANDROID (.apk / .aab Google Play)',
        '   - Utilisez le workflow .github/workflows/build-native.yml',
        '     sur GitHub Actions, ou PWABuilder avec votre URL HTTPS.',
        '',
        'Contact : josuetsheleka@gmail.com',
        '',
      ].join('\r\n');
      zip.file('CastFlowJT/LISEZMOI-INSTALLATION.txt', readme);

      const buf = await zip.generateAsync({
        type: 'nodebuffer',
        compression: 'DEFLATE',
        compressionOptions: { level: 6 },
      });

      res.setHeader('Content-Type', 'application/zip');
      res.setHeader(
        'Content-Disposition',
        `attachment; filename="CastFlowJT-Logiciel-v${version}.zip"`
      );
      res.setHeader('Content-Length', String(buf.length));
      res.end(buf);
    } catch (err) {
      console.error('[download/desktop-bundle]', err);
      res.status(500).json({ error: 'Impossible de générer le pack logiciel.' });
    }
  });

  app.get('/api/download/android-apk-kit', async (_req, res) => {
    try {
      const zip = new JSZip();
      const pkgPath = path.join(__dirname, 'package.json');
      let version = '1.0.0';
      try {
        const pkg = JSON.parse(fs.readFileSync(pkgPath, 'utf8')) as { version?: string };
        if (pkg.version) version = pkg.version;
      } catch {
        // default version
      }

      const androidEntries = [
        'dist',
        'public',
        'capacitor.config.json',
        'package.json',
        'LICENSE.md',
        'LICENSE.txt',
        '.github/workflows/build-native.yml',
        'store',
      ];
      for (const rel of androidEntries) {
        addPathToZip(zip, path.join(__dirname, rel), `CastFlowJT-Android/${rel}`);
      }

      const winApkScript = [
        '@echo off',
        'chcp 65001 >nul',
        'title CastFlowJT - Compilation APK Android',
        'cd /d "%~dp0"',
        'echo ======================================================',
        'echo   CastFlowJT - Generation de l APK Android (.apk)',
        'echo ======================================================',
        'where node >nul 2>nul || (echo [ERREUR] Node.js requis : https://nodejs.org && pause && exit /b 1)',
        'where java >nul 2>nul || (echo [ERREUR] Java JDK 21 requis : https://adoptium.net && pause && exit /b 1)',
        'if not exist "node_modules\\@capacitor\\cli" (',
        '  call npm install --no-save --legacy-peer-deps @capacitor/core @capacitor/cli @capacitor/android',
        ')',
        'if not exist "android" (',
        '  call npx cap add android',
        ')',
        'call npx cap sync android',
        'cd android',
        'call gradlew.bat assembleDebug',
        'echo.',
        'echo [SUCCES] APK genere dans : android\\app\\build\\outputs\\apk\\debug\\app-debug.apk',
        'pause',
        '',
      ].join('\r\n');
      zip.file('CastFlowJT-Android/Construire-APK-Android.bat', winApkScript);

      const unixApkScript = [
        '#!/usr/bin/env bash',
        'set -e',
        'cd "$(dirname "$0")"',
        'command -v node >/dev/null 2>&1 || { echo "Node.js requis"; exit 1; }',
        'command -v java >/dev/null 2>&1 || { echo "Java JDK 21 requis"; exit 1; }',
        'if [ ! -d "node_modules/@capacitor/cli" ]; then',
        '  npm install --no-save --legacy-peer-deps @capacitor/core @capacitor/cli @capacitor/android',
        'fi',
        'if [ ! -d "android" ]; then',
        '  npx cap add android',
        'fi',
        'npx cap sync android',
        'cd android && chmod +x gradlew && ./gradlew assembleDebug',
        'echo "APK pret : android/app/build/outputs/apk/debug/app-debug.apk"',
        '',
      ].join('\n');
      zip.file('CastFlowJT-Android/Construire-APK-Android.sh', unixApkScript, {
        unixPermissions: '755',
      });

      const apkReadme = [
        '==============================================================',
        `  CastFlowJT Studio v${version} — Kit Android (.apk & .aab)`,
        '==============================================================',
        '',
        'OPTION 1 — LA PLUS RAPIDE (sans ordinateur, en 1 minute) :',
        '  1. Ouvrez https://www.pwabuilder.com',
        '  2. Collez l URL HTTPS de votre application CastFlowJT publiee',
        '  3. Cliquez sur "Package for Stores" -> "Android" -> Download (.apk + .aab)',
        '',
        'OPTION 2 — INSTALLATION DIRECTE PWA SUR ANDROID (2 secondes) :',
        '  Ouvrez CastFlowJT dans Chrome sur votre telephone -> Menu 3 points -> Installer l application.',
        '',
        'OPTION 3 — COMPILATION LOCALE (avec Java JDK 21 + Android SDK) :',
        '  - Windows : double-cliquez sur Construire-APK-Android.bat',
        '  - Mac/Linux : lancez ./Construire-APK-Android.sh',
        '',
        'OPTION 4 — COMPILATION AUTOMATIQUE CLOUD (GitHub Actions) :',
        '  Poussez ce projet sur GitHub puis lancez le workflow',
        '  .github/workflows/build-native.yml pour recuperer .apk et .aab.',
        '',
      ].join('\r\n');
      zip.file('CastFlowJT-Android/LISEZMOI-APK.txt', apkReadme);

      const buf = await zip.generateAsync({
        type: 'nodebuffer',
        compression: 'DEFLATE',
        compressionOptions: { level: 6 },
      });

      res.setHeader('Content-Type', 'application/zip');
      res.setHeader(
        'Content-Disposition',
        `attachment; filename="CastFlowJT-Android-APK-Kit-v${version}.zip"`
      );
      res.setHeader('Content-Length', String(buf.length));
      res.end(buf);
    } catch (err) {
      console.error('[download/android-apk-kit]', err);
      res.status(500).json({ error: 'Impossible de générer le kit Android APK.' });
    }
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
    'instagram',
    'whatsapp',
    'twitch',
    'kick',
    'x',
    'radio',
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

  // === WhatsApp Business Cloud API bridge (server-side proxy only; no secrets in UI) ===
  const getWaConfig = () => ({
    accessToken: (process.env.WHATSAPP_ACCESS_TOKEN || '').trim(),
    phoneNumberId: (process.env.WHATSAPP_PHONE_NUMBER_ID || '').trim(),
    verifyToken: (process.env.WHATSAPP_VERIFY_TOKEN || '').trim(),
    defaultRoomId: (process.env.WHATSAPP_DEFAULT_ROOM_ID || '').trim(),
  });

  app.get('/api/whatsapp/status', (_req, res) => {
    const cfg = getWaConfig();
    res.json({
      configured: Boolean(cfg.accessToken && cfg.phoneNumberId),
      webhookConfigured: Boolean(cfg.verifyToken),
      webhookPath: '/api/whatsapp/webhook',
    });
  });

  app.get('/api/whatsapp/webhook', (req, res) => {
    const cfg = getWaConfig();
    const mode = String(req.query['hub.mode'] || '');
    const token = String(req.query['hub.verify_token'] || '');
    const challenge = String(req.query['hub.challenge'] || '');
    if (mode === 'subscribe' && cfg.verifyToken && token === cfg.verifyToken) {
      res.status(200).send(challenge);
      return;
    }
    res.status(403).end();
  });

  app.post('/api/whatsapp/webhook', (req, res) => {
    try {
      const cfg = getWaConfig();
      const body = req.body as {
        entry?: Array<{
          changes?: Array<{
            value?: {
              contacts?: Array<{ wa_id?: string; profile?: { name?: string } }>;
              messages?: Array<{
                from?: string;
                text?: { body?: string };
                type?: string;
              }>;
            };
          }>;
        }>;
      };
      const entries = Array.isArray(body?.entry) ? body.entry : [];
      const targetRooms: string[] = [];
      if (cfg.defaultRoomId && ROOM_ID_RE.test(cfg.defaultRoomId)) {
        targetRooms.push(cfg.defaultRoomId);
      } else {
        chatRooms.forEach((_room, rid) => {
          targetRooms.push(rid);
        });
      }

      for (const entry of entries) {
        const changes = Array.isArray(entry?.changes) ? entry.changes : [];
        for (const ch of changes) {
          const val = ch?.value;
          const contacts = Array.isArray(val?.contacts) ? val.contacts : [];
          const messages = Array.isArray(val?.messages) ? val.messages : [];
          for (const m of messages) {
            const text = sanitizeText(m?.text?.body, 400);
            if (!text) continue;
            const from = sanitizeText(m?.from, 24);
            const matchedContact = contacts.find((c) => c.wa_id === m.from);
            const author =
              sanitizeText(matchedContact?.profile?.name, 32) ||
              (from ? `+${from}` : 'WhatsApp');
            const chatEntry: ChatRoomMessage = {
              id: `wa-${Date.now()}-${crypto.randomBytes(3).toString('hex')}`,
              author,
              text,
              platform: 'whatsapp',
              timestamp: Date.now(),
            };
            const payload = JSON.stringify({ type: 'chat:message', message: chatEntry });
            for (const rid of targetRooms) {
              let room = chatRooms.get(rid);
              if (!room) {
                room = { messages: [], clients: new Set() };
                chatRooms.set(rid, room);
              }
              room.messages.push(chatEntry);
              if (room.messages.length > 200) {
                room.messages.splice(0, room.messages.length - 200);
              }
              room.clients.forEach((client) => {
                if (client.readyState === WebSocket.OPEN) {
                  client.send(payload);
                }
              });
            }
          }
        }
      }
      res.status(200).json({ ok: true });
    } catch {
      res.status(200).json({ ok: false });
    }
  });

  app.post('/api/whatsapp/send', requireOwnerAuth, async (req, res) => {
    const cfg = getWaConfig();
    if (!cfg.accessToken || !cfg.phoneNumberId) {
      res.status(503).json({
        ok: false,
        error: 'Passerelle WhatsApp Cloud API non configurée sur le serveur.',
      });
      return;
    }
    const rawTo = String((req.body as { to?: unknown })?.to || '').replace(/\D/g, '');
    const text = sanitizeText((req.body as { text?: unknown })?.text, 1000);
    if (rawTo.length < 6 || rawTo.length > 20 || !text) {
      res.status(400).json({ ok: false, error: 'Numéro ou message invalide.' });
      return;
    }
    try {
      const apiRes = await fetch(
        `https://graph.facebook.com/v21.0/${encodeURIComponent(cfg.phoneNumberId)}/messages`,
        {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${cfg.accessToken}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            messaging_product: 'whatsapp',
            to: rawTo,
            type: 'text',
            text: { body: text },
          }),
        }
      );
      if (!apiRes.ok) {
        res.status(502).json({ ok: false, error: 'Refus de l’API WhatsApp.' });
        return;
      }
      res.json({ ok: true });
    } catch {
      res.status(502).json({ ok: false, error: 'Erreur réseau WhatsApp Cloud API.' });
    }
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

  interface RtmpBridgeHandle {
    localUrl: string;
    tcUrl: string;
    app: string;
    targetHost: string;
    targetPort: number;
    isTls: boolean;
    getLastError: () => string;
    close: () => void;
  }

  const createRtmpLoopbackBridge = async (
    serverUrl: string,
    streamKey: string
  ): Promise<RtmpBridgeHandle> => {
    const normalized = serverUrl.trim().replace(/\/+$/, '');
    const parsed = new URL(normalized);
    const isTls = parsed.protocol === 'rtmps:';
    const targetHost = parsed.hostname;
    const targetPort = parsed.port ? Number(parsed.port) : isTls ? 443 : 1935;
    const app = parsed.pathname.replace(/^\/+|\/+$/g, '');
    const tcUrl = app
      ? `${parsed.protocol}//${targetHost}${parsed.port ? `:${targetPort}` : ''}/${app}`
      : `${parsed.protocol}//${targetHost}${parsed.port ? `:${targetPort}` : ''}`;

    // Resolve DNS via Node.js to avoid static glibc SIGSEGV in ffmpeg-static
    let resolvedIp = targetHost;
    if (net.isIP(targetHost) === 0) {
      try {
        const res4 = await dns.promises.lookup(targetHost, { family: 4 });
        resolvedIp = res4.address;
      } catch {
        const resAny = await dns.promises.lookup(targetHost);
        resolvedIp = resAny.address;
      }
    }

    let lastUpstreamError = '';
    const sockets = new Set<net.Socket>();

    const tcpServer = net.createServer((localSock) => {
      sockets.add(localSock);
      let upstream: net.Socket | tls.TLSSocket;
      try {
        if (isTls) {
          upstream = tls.connect({
            host: resolvedIp,
            port: targetPort,
            servername: net.isIP(targetHost) === 0 ? targetHost : undefined,
          });
        } else {
          upstream = net.connect({
            host: resolvedIp,
            port: targetPort,
          });
        }
      } catch (err) {
        const e = err as Error;
        lastUpstreamError = e.message || 'Impossible d’ouvrir la connexion RTMP.';
        localSock.destroy();
        return;
      }
      sockets.add(upstream);

      const destroyBoth = () => {
        try { localSock.destroy(); } catch { /* ignore */ }
        try { upstream.destroy(); } catch { /* ignore */ }
      };

      // Shorter timeout during initial TCP/TLS handshake, relaxed once connected
      upstream.setTimeout(12000, () => {
        if (!lastUpstreamError) {
          lastUpstreamError = `ETIMEDOUT ${targetHost}:${targetPort}`;
        }
        destroyBoth();
      });

      const onConnected = () => {
        upstream.setTimeout(30000);
      };
      upstream.on(isTls ? 'secureConnect' : 'connect', onConnected);

      upstream.on('error', (err: NodeJS.ErrnoException) => {
        lastUpstreamError = `${err.code || 'NET_ERR'}: ${err.message} (${targetHost}:${targetPort})`;
        destroyBoth();
      });

      localSock.on('error', () => {
        destroyBoth();
      });

      localSock.on('close', () => {
        sockets.delete(localSock);
        try { upstream.end(); } catch { /* ignore */ }
      });

      upstream.on('close', () => {
        sockets.delete(upstream);
        try { localSock.end(); } catch { /* ignore */ }
      });

      localSock.pipe(upstream);
      upstream.pipe(localSock);
    });

    await new Promise<void>((resolve, reject) => {
      tcpServer.once('error', reject);
      tcpServer.listen(0, '127.0.0.1', () => resolve());
    });

    const addr = tcpServer.address();
    const localPort = typeof addr === 'object' && addr ? addr.port : 0;
    const safeAppPath = app ? `/${app}` : '';
    const localUrl = `rtmp://127.0.0.1:${localPort}${safeAppPath}/${streamKey}`;

    return {
      localUrl,
      tcUrl,
      app,
      targetHost,
      targetPort,
      isTls,
      getLastError: () => lastUpstreamError,
      close: () => {
        for (const s of sockets) {
          try { s.destroy(); } catch { /* ignore */ }
        }
        sockets.clear();
        try { tcpServer.close(); } catch { /* ignore */ }
      },
    };
  };

  const translateRtmpError = (raw: string, platform: string): string => {
    const low = raw.toLowerCase();
    const label = platform ? platform.charAt(0).toUpperCase() + platform.slice(1) : 'la plateforme';
    if (low.includes('sigsegv') || low.includes('exit 139')) {
      return `Erreur interne du moteur FFmpeg vers ${label} (signal 139). Réessayez ou utilisez un relais externe wss://.`;
    }
    if (low.includes('badname') || low.includes('403') || low.includes('unauthorized') || low.includes('forbidden') || low.includes('rejected')) {
      return `Clé de stream refusée ou session non prête sur ${label}.`;
    }
    if (low.includes('enotfound') || low.includes('eai_again') || low.includes('failed to resolve') || low.includes('name or service not known')) {
      return `Impossible de résoudre l’adresse du serveur RTMP de ${label}.`;
    }
    if (low.includes('econnrefused') || low.includes('connection refused')) {
      return `Connexion refusée par le serveur de ${label}. Vérifiez l’URL RTMP/RTMPS et le port.`;
    }
    if (low.includes('etimedout') || low.includes('timed out') || low.includes('timeout')) {
      return `Délai de connexion dépassé vers ${label}. Ce serveur hébergé bloque peut-être le port RTMP/RTMPS sortant — utilisez le pack logiciel local ou un relais externe wss://.`;
    }
    if (low.includes('ehostunreach') || low.includes('enetunreach')) {
      return `Réseau de ${label} inaccessible depuis cet hébergement. Utilisez le pack logiciel local ou un relais externe wss://.`;
    }
    if (low.includes('connection reset') || low.includes('econnreset') || low.includes('broken pipe') || low.includes('end of file')) {
      return `Connexion interrompue par ${label}. Vérifiez votre clé de stream et que le direct est créé sur la plateforme.`;
    }
    if (low.includes('tls') || low.includes('ssl') || low.includes('cert_')) {
      return `Erreur TLS/SSL lors de la connexion RTMPS vers ${label}.`;
    }
    if (low.includes('404') || low.includes('not found')) {
      return `Chemin RTMP introuvable sur ${label}.`;
    }
    if (low.includes('invalid data') || low.includes('error opening input') || low.includes('no filtered frames')) {
      return 'Format vidéo du navigateur non reconnu par le relais FFmpeg.';
    }
    return `Échec de la diffusion vers ${label}. Vérifiez votre URL et votre clé de stream.`;
  };

  rtmpWss.on('connection', (rawWs: WebSocket) => {
    const ws = rawWs as TaggedSocket;
    ws.isAlive = true;

    let ffmpegProc: ReturnType<typeof spawn> | null = null;
    let rtmpBridge: RtmpBridgeHandle | null = null;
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
      const bridge = rtmpBridge;
      rtmpBridge = null;
      const proc = ffmpegProc;
      ffmpegProc = null;
      if (proc) {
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
      }
      if (bridge) {
        setTimeout(() => bridge.close(), 300).unref();
      }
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
          if (pendingChunks.length < 32) pendingChunks.push(buf);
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

        // Spin up local TCP/TLS loopback bridge so FFmpeg connects to 127.0.0.1
        // (prevents static glibc DNS SIGSEGV and handles RTMPS TLS/SNI via Node.js)
        let bridge: RtmpBridgeHandle;
        try {
          bridge = await createRtmpLoopbackBridge(serverUrl, streamKey);
          rtmpBridge = bridge;
        } catch (bridgeErr) {
          initializing = false;
          pendingChunks = [];
          const errMsg = bridgeErr instanceof Error ? bridgeErr.message : String(bridgeErr);
          sendJson(ws, {
            type: 'rtmp:error',
            id: destId,
            message: translateRtmpError(errMsg, platform),
          });
          return;
        }

        const args: string[] = [
          '-hide_banner',
          '-loglevel', 'warning',
          '-stats',
          '-fflags', '+genpts',
          '-analyzeduration', '2000000',
          '-probesize', '2000000',
          '-thread_queue_size', '1024',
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
          args.push('-flvflags', 'no_duration_filesize');
        } else if (ffmpegFormat === 'mp4') {
          args.push('-movflags', '+frag_keyframe+empty_moov+default_base_moof');
        }
        // Preserve exact target tcUrl/app for YouTube, Facebook, Twitch, Kick, TikTok, etc.
        args.push('-rtmp_tcurl', bridge.tcUrl);
        if (bridge.app) args.push('-rtmp_app', bridge.app);
        args.push(bridge.localUrl);

        sendJson(ws, { type: 'rtmp:connecting', id: destId });

        const ffmpegBin = resolveFfmpegBin();
        let proc: ReturnType<typeof spawn>;
        try {
          proc = spawn(ffmpegBin, args, { stdio: ['pipe', 'ignore', 'pipe'] });
        } catch (syncErr) {
          const e = syncErr as NodeJS.ErrnoException;
          console.error('[ws/rtmp] sync spawn error:', e.code || e.message);
          bridge.close();
          rtmpBridge = null;
          initializing = false;
          pendingChunks = [];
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

        proc.on('close', (code, signal) => {
          const upstreamErr = rtmpBridge?.getLastError() || '';
          if (rtmpBridge) {
            rtmpBridge.close();
            rtmpBridge = null;
          }
          if (ffmpegProc === proc) ffmpegProc = null;
          if (closingByClient) return;
          if (code !== 0 || !confirmedLive) {
            const detail = upstreamErr || lastErrorLine || (signal ? `${signal}` : `Exit ${code}`);
            console.error(`[ws/rtmp] ${platform} failed (${code ?? signal}):`, maskSecret(detail));
            sendJson(ws, {
              type: 'rtmp:error',
              id: destId,
              message: translateRtmpError(detail, platform),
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

  // === 24/7 Web Radio WebSocket Relay (/ws/radio) ===
  // Uses tagged binary frames:
  //   0x01 + Int16LE PCM payload (universal playback on ALL browsers including iOS Safari)
  //   0x02 + WebM/Opus payload (legacy/fallback)
  interface HttpRadioListener {
    res: import('express').Response;
    lastWriteAt: number;
    alive: boolean;
  }
  interface RadioRoomState {
    hostWs: WebSocket | null;
    hostDisconnectTimer: ReturnType<typeof setTimeout> | null;
    listeners: Set<WebSocket>;
    httpListeners: Set<HttpRadioListener>;
    mp3Listeners: Set<HttpRadioListener>;
    mp3Ffmpeg: ReturnType<typeof spawn> | null;
    mp3FfmpegKey: string;
    mp3RecentChunks: Buffer[];
    onAir: boolean;
    stationName: string;
    stationSlogan: string;
    nowPlaying: string;
    sampleRate: number;
    channels: 1 | 2;
    outputFormat: 'wav' | 'mp3';
    bitrateKbps: number;
    audioMode: 'pcm' | 'webm';
    lastAudioAt: number;
    lastChunks: Buffer[];
    initChunk: Buffer | null;
  }
  const radioRooms = new Map<string, RadioRoomState>();
  const radioWss = new WebSocketServer({
    noServer: true,
    maxPayload: 512 * 1024,
  });

  const buildStreamingWavHeader = (sampleRate: number, channels: 1 | 2 = 1): Buffer => {
    const numChannels = channels;
    const bitsPerSample = 16;
    const byteRate = sampleRate * numChannels * (bitsPerSample / 8);
    const blockAlign = numChannels * (bitsPerSample / 8);
    const dataSize = 0x7ffff000; // ~2GB streaming hint for continuous iOS/Android/desktop playback
    const buf = Buffer.alloc(44);
    buf.write('RIFF', 0);
    buf.writeUInt32LE(dataSize + 36, 4);
    buf.write('WAVE', 8);
    buf.write('fmt ', 12);
    buf.writeUInt32LE(16, 16); // PCM chunk size
    buf.writeUInt16LE(1, 20); // PCM format
    buf.writeUInt16LE(numChannels, 22);
    buf.writeUInt32LE(sampleRate, 24);
    buf.writeUInt32LE(byteRate, 28);
    buf.writeUInt16LE(blockAlign, 32);
    buf.writeUInt16LE(bitsPerSample, 34);
    buf.write('data', 36);
    buf.writeUInt32LE(dataSize, 40);
    return buf;
  };

  const clampRadioRate = (val: unknown, fallback = 24000): number => {
    const allowed = [16000, 24000, 32000, 44100, 48000];
    if (typeof val === 'number' && allowed.includes(Math.round(val))) return Math.round(val);
    if (typeof val === 'number' && val >= 8000 && val <= 48000) return Math.round(val);
    return fallback;
  };

  const clampRadioChannels = (val: unknown, fallback: 1 | 2 = 1): 1 | 2 =>
    val === 2 ? 2 : val === 1 ? 1 : fallback;

  const clampRadioBitrate = (val: unknown, fallback = 128): number => {
    if (typeof val === 'number' && Number.isFinite(val)) {
      return Math.max(32, Math.min(320, Math.round(val)));
    }
    return fallback;
  };

  const stopRadioMp3Encoder = (room: RadioRoomState) => {
    if (room.mp3Ffmpeg) {
      const proc = room.mp3Ffmpeg;
      room.mp3Ffmpeg = null;
      room.mp3FfmpegKey = '';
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
    }
    room.mp3RecentChunks = [];
  };

  const ensureRadioMp3Encoder = (room: RadioRoomState) => {
    if (!room.onAir || room.audioMode !== 'pcm' || room.mp3Listeners.size === 0) {
      stopRadioMp3Encoder(room);
      return null;
    }
    const desiredKey = `${room.sampleRate}:${room.channels}:${room.bitrateKbps}`;
    if (room.mp3Ffmpeg && room.mp3FfmpegKey === desiredKey && !room.mp3Ffmpeg.killed) {
      return room.mp3Ffmpeg;
    }
    stopRadioMp3Encoder(room);
    const ffmpegBin = resolveFfmpegBin();
    try {
      const proc = spawn(
        ffmpegBin,
        [
          '-hide_banner',
          '-loglevel',
          'error',
          '-f',
          's16le',
          '-ar',
          String(room.sampleRate),
          '-ac',
          String(room.channels),
          '-i',
          'pipe:0',
          '-c:a',
          'libmp3lame',
          '-b:a',
          `${room.bitrateKbps}k`,
          '-write_xing',
          '0',
          '-flush_packets',
          '1',
          '-f',
          'mp3',
          'pipe:1',
        ],
        { stdio: ['pipe', 'pipe', 'ignore'] }
      );
      room.mp3Ffmpeg = proc;
      room.mp3FfmpegKey = desiredKey;
      proc.stdin?.on('error', () => {
        // ignore broken pipe during shutdown/reconfigure
      });
      proc.stdout?.on('data', (chunk: Buffer) => {
        if (!chunk || chunk.length === 0) return;
        room.mp3RecentChunks.push(chunk);
        if (room.mp3RecentChunks.length > 6) room.mp3RecentChunks.shift();
        const now = Date.now();
        room.mp3Listeners.forEach((h) => {
          if (!h.alive || h.res.writableEnded || h.res.destroyed) {
            room.mp3Listeners.delete(h);
            return;
          }
          try {
            h.res.write(chunk);
            h.lastWriteAt = now;
          } catch {
            h.alive = false;
            room.mp3Listeners.delete(h);
          }
        });
      });
      proc.on('close', () => {
        if (room.mp3Ffmpeg === proc) {
          room.mp3Ffmpeg = null;
          room.mp3FfmpegKey = '';
        }
      });
      proc.on('error', () => {
        if (room.mp3Ffmpeg === proc) {
          room.mp3Ffmpeg = null;
          room.mp3FfmpegKey = '';
        }
      });
      return proc;
    } catch {
      return null;
    }
  };

  const getOrCreateRadioRoom = (rid: string): RadioRoomState => {
    let room = radioRooms.get(rid);
    if (!room) {
      room = {
        hostWs: null,
        hostDisconnectTimer: null,
        listeners: new Set(),
        httpListeners: new Set(),
        mp3Listeners: new Set(),
        mp3Ffmpeg: null,
        mp3FfmpegKey: '',
        mp3RecentChunks: [],
        onAir: false,
        stationName: 'JT STUDIO 2026 Radio',
        stationSlogan: '24h/24 en direct',
        nowPlaying: 'En attente de la mise en onde...',
        sampleRate: 24000,
        channels: 1,
        outputFormat: 'wav',
        bitrateKbps: 128,
        audioMode: 'pcm',
        lastAudioAt: 0,
        lastChunks: [],
        initChunk: null,
      };
      radioRooms.set(rid, room);
    }
    return room;
  };

  const getRadioListenerCount = (room: RadioRoomState): number =>
    room.listeners.size + room.httpListeners.size + room.mp3Listeners.size;

  const isRadioRoomIdle = (room: RadioRoomState): boolean =>
    !room.hostWs &&
    !room.hostDisconnectTimer &&
    room.listeners.size === 0 &&
    room.httpListeners.size === 0 &&
    room.mp3Listeners.size === 0;

  const broadcastRadioMeta = (room: RadioRoomState) => {
    const audioActive = room.onAir && Date.now() - room.lastAudioAt < 4000;
    const payload = JSON.stringify({
      type: 'radio:meta',
      onAir: room.onAir,
      audioActive,
      stationName: room.stationName,
      stationSlogan: room.stationSlogan,
      nowPlaying: room.nowPlaying,
      sampleRate: room.sampleRate,
      channels: room.channels,
      outputFormat: room.outputFormat,
      bitrateKbps: room.bitrateKbps,
      audioMode: room.audioMode,
      listeners: getRadioListenerCount(room),
    });
    if (room.hostWs && room.hostWs.readyState === WebSocket.OPEN) {
      room.hostWs.send(payload);
    }
    room.listeners.forEach((client) => {
      if (client.readyState === WebSocket.OPEN) client.send(payload);
    });
  };

  app.get('/api/radio/status/:roomId', (req, res) => {
    const rid = req.params.roomId;
    if (!ROOM_ID_RE.test(rid)) {
      res.status(400).json({ error: 'Invalid roomId' });
      return;
    }
    const room = radioRooms.get(rid);
    if (!room) {
      res.json({ onAir: false, audioActive: false, listeners: 0 });
      return;
    }
    res.json({
      onAir: room.onAir,
      audioActive: room.onAir && Date.now() - room.lastAudioAt < 4000,
      stationName: room.stationName,
      stationSlogan: room.stationSlogan,
      nowPlaying: room.nowPlaying,
      sampleRate: room.sampleRate,
      channels: room.channels,
      outputFormat: room.outputFormat,
      bitrateKbps: room.bitrateKbps,
      listeners: getRadioListenerCount(room),
    });
  });

  const handleRadioHttpStream = (
    req: import('express').Request,
    res: import('express').Response,
    forcedFormat?: 'wav' | 'mp3'
  ) => {
    const rid = req.params.roomId;
    if (!ROOM_ID_RE.test(rid)) {
      res.status(400).end('Invalid roomId');
      return;
    }
    const room = getOrCreateRadioRoom(rid);
    const queryFmt = String(req.query.format || '').toLowerCase();
    const fmt: 'wav' | 'mp3' =
      forcedFormat ||
      (queryFmt === 'mp3' ? 'mp3' : queryFmt === 'wav' ? 'wav' : room.outputFormat);
    const rate = room.sampleRate || 24000;
    const ch = room.channels || 1;

    res.status(200);
    res.setHeader('Content-Type', fmt === 'mp3' ? 'audio/mpeg' : 'audio/wav');
    res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
    res.setHeader('Pragma', 'no-cache');
    res.setHeader('Connection', 'keep-alive');
    res.setHeader('X-Accel-Buffering', 'no');
    res.setHeader('Accept-Ranges', 'none');
    res.flushHeaders();

    if (fmt === 'mp3') {
      const entry: HttpRadioListener = { res, lastWriteAt: Date.now(), alive: true };
      room.mp3Listeners.add(entry);
      ensureRadioMp3Encoder(room);
      broadcastRadioMeta(room);

      if (room.mp3RecentChunks.length > 0) {
        for (const c of room.mp3RecentChunks.slice(-3)) {
          try {
            res.write(c);
            entry.lastWriteAt = Date.now();
          } catch {
            // ignore
          }
        }
      }

      const silenceBytes = Math.max(1600, Math.floor((rate * ch * 2) / 10));
      const silenceBuf = Buffer.alloc(silenceBytes);
      const keepaliveTimer = setInterval(() => {
        if (!entry.alive || res.writableEnded || res.destroyed) return;
        if (room.onAir && room.audioMode === 'pcm' && Date.now() - room.lastAudioAt > 260) {
          const proc = ensureRadioMp3Encoder(room);
          if (proc?.stdin && !proc.stdin.destroyed && proc.stdin.writable) {
            try {
              proc.stdin.write(silenceBuf);
            } catch {
              // ignore
            }
          }
        }
      }, 220);

      const cleanup = () => {
        if (!entry.alive) return;
        entry.alive = false;
        clearInterval(keepaliveTimer);
        room.mp3Listeners.delete(entry);
        if (room.mp3Listeners.size === 0) stopRadioMp3Encoder(room);
        broadcastRadioMeta(room);
        if (isRadioRoomIdle(room)) {
          stopRadioMp3Encoder(room);
          radioRooms.delete(rid);
        }
      };
      req.on('close', cleanup);
      req.on('aborted', cleanup);
      res.on('error', cleanup);
      return;
    }

    // Native HTTP continuous audio/wav stream for locked-screen / background mobile listening
    res.write(buildStreamingWavHeader(rate, ch));

    const entry: HttpRadioListener = { res, lastWriteAt: Date.now(), alive: true };
    room.httpListeners.add(entry);
    broadcastRadioMeta(room);

    // Warm-start with recent PCM chunks so sound starts instantly
    if (room.onAir && room.audioMode === 'pcm' && room.lastChunks.length > 0) {
      for (const chBuf of room.lastChunks.slice(-4)) {
        if (chBuf.length > 1) {
          try {
            res.write(chBuf.subarray(1));
            entry.lastWriteAt = Date.now();
          } catch {
            // ignore
          }
        }
      }
    }

    // Keepalive silence packets prevent iOS Safari / Android Chrome from stalling during brief silences
    const silenceBytes = Math.max(1600, Math.floor((rate * ch * 2) / 10)); // 100ms 16-bit silence
    const silenceBuf = Buffer.alloc(silenceBytes);
    const keepaliveTimer = setInterval(() => {
      if (!entry.alive || res.writableEnded || res.destroyed) return;
      if (Date.now() - entry.lastWriteAt >= 180) {
        try {
          res.write(silenceBuf);
          entry.lastWriteAt = Date.now();
        } catch {
          entry.alive = false;
        }
      }
    }, 180);

    const cleanup = () => {
      if (!entry.alive) return;
      entry.alive = false;
      clearInterval(keepaliveTimer);
      room.httpListeners.delete(entry);
      broadcastRadioMeta(room);
      if (isRadioRoomIdle(room)) {
        stopRadioMp3Encoder(room);
        radioRooms.delete(rid);
      }
    };
    req.on('close', cleanup);
    req.on('aborted', cleanup);
    res.on('error', cleanup);
  };

  app.get('/api/radio/stream/:roomId.mp3', (req, res) => {
    handleRadioHttpStream(req, res, 'mp3');
  });

  app.get('/api/radio/stream/:roomId.wav', (req, res) => {
    handleRadioHttpStream(req, res, 'wav');
  });

  app.get('/api/radio/stream/:roomId', (req, res) => {
    handleRadioHttpStream(req, res);
  });

  radioWss.on('connection', (rawWs: WebSocket) => {
    const ws = rawWs as TaggedSocket;
    ws.isAlive = true;
    let role: 'host' | 'listener' | null = null;
    let roomId: string | null = null;

    ws.on('pong', () => {
      ws.isAlive = true;
    });

    ws.on('message', (data, isBinary) => {
      ws.isAlive = true;
      if (isBinary) {
        if (role !== 'host' || !roomId) return;
        const room = radioRooms.get(roomId);
        if (!room || !room.onAir) return;
        const buf = Buffer.isBuffer(data)
          ? data
          : Array.isArray(data)
            ? Buffer.concat(data)
            : Buffer.from(data as ArrayBuffer);
        if (buf.length < 2) return;
        room.lastAudioAt = Date.now();
        if (buf[0] === 0x01) {
          room.lastChunks.push(buf);
          if (room.lastChunks.length > 8) room.lastChunks.shift();
          // Stream raw PCM straight to native HTTP WAV <audio> listeners (locked-screen phones)
          const pcmPayload = buf.subarray(1);
          const now = Date.now();
          room.httpListeners.forEach((h) => {
            if (!h.alive || h.res.writableEnded || h.res.destroyed) {
              room.httpListeners.delete(h);
              return;
            }
            try {
              h.res.write(pcmPayload);
              h.lastWriteAt = now;
            } catch {
              h.alive = false;
              room.httpListeners.delete(h);
            }
          });
          // Feed shared MP3 transcoder only when MP3 listeners are connected
          if (room.mp3Listeners.size > 0) {
            const proc = ensureRadioMp3Encoder(room);
            if (proc?.stdin && !proc.stdin.destroyed && proc.stdin.writable) {
              try {
                proc.stdin.write(pcmPayload);
              } catch {
                // ignore
              }
            }
          }
        } else if (buf[0] === 0x02 && !room.initChunk) {
          room.initChunk = buf;
        }
        room.listeners.forEach((listener) => {
          if (listener.readyState === WebSocket.OPEN && listener.bufferedAmount < 512 * 1024) {
            listener.send(buf, { binary: true });
          }
        });
        return;
      }

      let msg: Record<string, unknown>;
      try {
        msg = JSON.parse(data.toString()) as Record<string, unknown>;
      } catch {
        return;
      }
      if (msg.type === 'radio:ping') {
        if (ws.readyState === WebSocket.OPEN) {
          ws.send(JSON.stringify({ type: 'radio:pong', t: Date.now() }));
        }
        return;
      }
      const rid = typeof msg.roomId === 'string' && ROOM_ID_RE.test(msg.roomId) ? msg.roomId : null;

      if (msg.type === 'radio:host-start' && rid) {
        role = 'host';
        roomId = rid;
        const sampleRate = clampRadioRate(msg.sampleRate, 24000);
        const channels = clampRadioChannels(msg.channels, 1);
        const outputFormat: 'wav' | 'mp3' = msg.outputFormat === 'mp3' ? 'mp3' : 'wav';
        const bitrateKbps = clampRadioBitrate(msg.bitrateKbps, 128);
        const audioMode: 'pcm' | 'webm' = msg.audioMode === 'webm' ? 'webm' : 'pcm';
        const room = getOrCreateRadioRoom(rid);
        if (room.hostDisconnectTimer) {
          clearTimeout(room.hostDisconnectTimer);
          room.hostDisconnectTimer = null;
        }
        room.hostWs = ws;
        room.onAir = true;
        room.initChunk = null;
        room.lastChunks = [];
        room.lastAudioAt = Date.now();
        room.sampleRate = sampleRate;
        room.channels = channels;
        room.outputFormat = outputFormat;
        room.bitrateKbps = bitrateKbps;
        room.audioMode = audioMode;
        if (msg.stationName) room.stationName = sanitizeText(msg.stationName, 80);
        if (msg.stationSlogan) room.stationSlogan = sanitizeText(msg.stationSlogan, 120);
        if (msg.nowPlaying) room.nowPlaying = sanitizeText(msg.nowPlaying, 120);
        if (room.mp3Listeners.size > 0) ensureRadioMp3Encoder(room);
        broadcastRadioMeta(room);
      } else if (msg.type === 'radio:host-config' && roomId) {
        const room = radioRooms.get(roomId);
        if (!room || role !== 'host') return;
        const nextRate = clampRadioRate(msg.sampleRate, room.sampleRate);
        const nextCh = clampRadioChannels(msg.channels, room.channels);
        const nextFmt: 'wav' | 'mp3' =
          msg.outputFormat === 'mp3' ? 'mp3' : msg.outputFormat === 'wav' ? 'wav' : room.outputFormat;
        const nextBitrate = clampRadioBitrate(msg.bitrateKbps, room.bitrateKbps);
        const pcmChanged = nextRate !== room.sampleRate || nextCh !== room.channels;
        room.sampleRate = nextRate;
        room.channels = nextCh;
        room.outputFormat = nextFmt;
        room.bitrateKbps = nextBitrate;
        if (pcmChanged) {
          room.lastChunks = [];
        }
        if (room.mp3Listeners.size > 0) ensureRadioMp3Encoder(room);
        broadcastRadioMeta(room);
      } else if (msg.type === 'radio:host-meta' && roomId) {
        const room = radioRooms.get(roomId);
        if (!room || role !== 'host') return;
        if (msg.stationName) room.stationName = sanitizeText(msg.stationName, 80);
        if (msg.stationSlogan) room.stationSlogan = sanitizeText(msg.stationSlogan, 120);
        if (msg.nowPlaying) room.nowPlaying = sanitizeText(msg.nowPlaying, 120);
        broadcastRadioMeta(room);
      } else if (msg.type === 'radio:host-stop' && roomId) {
        const room = radioRooms.get(roomId);
        if (!room || role !== 'host') return;
        if (room.hostDisconnectTimer) {
          clearTimeout(room.hostDisconnectTimer);
          room.hostDisconnectTimer = null;
        }
        room.onAir = false;
        room.initChunk = null;
        room.lastChunks = [];
        stopRadioMp3Encoder(room);
        broadcastRadioMeta(room);
      } else if (msg.type === 'radio:listen' && rid) {
        role = 'listener';
        roomId = rid;
        const room = getOrCreateRadioRoom(rid);
        room.listeners.add(ws);
        broadcastRadioMeta(room);
        if (room.onAir && ws.readyState === WebSocket.OPEN) {
          if (room.audioMode === 'pcm' && room.lastChunks.length > 0) {
            for (const ch of room.lastChunks.slice(-4)) {
              if (ws.readyState === WebSocket.OPEN) ws.send(ch, { binary: true });
            }
          } else if (room.audioMode === 'webm' && room.initChunk) {
            ws.send(room.initChunk, { binary: true });
          }
        }
      }
    });

    ws.on('close', () => {
      if (!roomId) return;
      const room = radioRooms.get(roomId);
      if (!room) return;
      if (role === 'host' && room.hostWs === ws) {
        room.hostWs = null;
        // 6-second grace period so momentary network blips don't cut off listeners
        if (room.hostDisconnectTimer) clearTimeout(room.hostDisconnectTimer);
        const targetRid = roomId;
        room.hostDisconnectTimer = setTimeout(() => {
          const r = radioRooms.get(targetRid);
          if (!r || r.hostWs) return;
          r.hostDisconnectTimer = null;
          r.onAir = false;
          r.initChunk = null;
          r.lastChunks = [];
          stopRadioMp3Encoder(r);
          broadcastRadioMeta(r);
          if (isRadioRoomIdle(r)) {
            radioRooms.delete(targetRid);
          }
        }, 6000);
      } else if (role === 'listener') {
        room.listeners.delete(ws);
        broadcastRadioMeta(room);
        if (isRadioRoomIdle(room)) {
          stopRadioMp3Encoder(room);
          radioRooms.delete(roomId);
        }
      }
    });
  });

  // === 24/7 Online TV Channel WebSocket Relay (/ws/tv) ===
  // Universal tagged binary frames so EVERY device (Chrome, Firefox, Edge, Safari/iOS) plays live TV + sound:
  //   0x01 + Int16LE PCM audio chunk (24 kHz mono)
  //   0x02 + JPEG video frame snapshot (instant live video, zero MSE/codec failures)
  //   0x03 + WebM/VP8 chunk (optional high-fps stream)
  interface TvStreamOverlay {
    url: string;
    title: string;
    muted: boolean;
    x: number;
    y: number;
    width: number;
    height: number;
    opacity: number;
    maskShape?: string;
    startedAt: number;
  }
  const sanitizeStreamOverlay = (raw: unknown): TvStreamOverlay | null => {
    if (!raw || typeof raw !== 'object') return null;
    const obj = raw as Record<string, unknown>;
    const rawUrl = typeof obj.url === 'string' ? obj.url.trim() : '';
    if (!rawUrl) return null;
    try {
      const parsed = new URL(rawUrl);
      if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') return null;
      const clamp01 = (v: unknown, fallback: number) =>
        typeof v === 'number' && Number.isFinite(v)
          ? Math.max(0, Math.min(1, v))
          : fallback;
      const allowedShapes = new Set(['none', 'rounded', 'circle', 'oval', 'parallelogram', 'cinema']);
      const shape = typeof obj.maskShape === 'string' && allowedShapes.has(obj.maskShape)
        ? obj.maskShape
        : 'none';
      return {
        url: parsed.toString(),
        title: sanitizeText(obj.title, 120) || 'Diffusion en direct',
        muted: Boolean(obj.muted),
        x: clamp01(obj.x, 0),
        y: clamp01(obj.y, 0),
        width: Math.max(0.08, clamp01(obj.width, 1)),
        height: Math.max(0.08, clamp01(obj.height, 1)),
        opacity: clamp01(obj.opacity, 1),
        maskShape: shape,
        startedAt:
          typeof obj.startedAt === 'number' && Number.isFinite(obj.startedAt)
            ? obj.startedAt
            : Date.now(),
      };
    } catch {
      return null;
    }
  };
  interface TvRoomState {
    hostWs: WebSocket | null;
    hostDisconnectTimer: ReturnType<typeof setTimeout> | null;
    viewers: Set<WebSocket>;
    onAir: boolean;
    broadcastMode: 'program' | 'playlist';
    channelName: string;
    channelSlogan: string;
    nowPlaying: string;
    programSchedule: string[];
    streamOverlay: TvStreamOverlay | null;
    hasOverlay: boolean;
    bitrateKbps: number;
    sampleRate: number;
    lastFrame: Buffer | null;
    lastOverlayFrame: Buffer | null;
    initChunk: Buffer | null;
    mimeType: string;
  }
  const tvRooms = new Map<string, TvRoomState>();
  const tvWss = new WebSocketServer({
    noServer: true,
    maxPayload: 2 * 1024 * 1024,
  });

  const broadcastTvMeta = (room: TvRoomState) => {
    const payload = JSON.stringify({
      type: 'tv:meta',
      onAir: room.onAir,
      broadcastMode: room.broadcastMode,
      channelName: room.channelName,
      channelSlogan: room.channelSlogan,
      nowPlaying: room.nowPlaying,
      programSchedule: room.programSchedule,
      streamOverlay: room.onAir ? room.streamOverlay : null,
      hasOverlay: Boolean(room.onAir && room.hasOverlay),
      bitrateKbps: room.bitrateKbps,
      sampleRate: room.sampleRate,
      mimeType: room.mimeType,
      viewers: room.viewers.size,
    });
    if (room.hostWs && room.hostWs.readyState === WebSocket.OPEN) {
      room.hostWs.send(payload);
    }
    room.viewers.forEach((client) => {
      if (client.readyState === WebSocket.OPEN) client.send(payload);
    });
  };

  app.get('/api/tv/status/:roomId', (req, res) => {
    const rid = req.params.roomId;
    if (!ROOM_ID_RE.test(rid)) {
      res.status(400).json({ error: 'Invalid roomId' });
      return;
    }
    const room = tvRooms.get(rid);
    if (!room) {
      res.json({ onAir: false, viewers: 0, programSchedule: [] });
      return;
    }
    res.json({
      onAir: room.onAir,
      broadcastMode: room.broadcastMode,
      channelName: room.channelName,
      channelSlogan: room.channelSlogan,
      nowPlaying: room.nowPlaying,
      programSchedule: room.programSchedule,
      streamOverlay: room.onAir ? room.streamOverlay : null,
      hasOverlay: Boolean(room.onAir && room.hasOverlay),
      hasFrame: Boolean(room.lastFrame),
      bitrateKbps: room.bitrateKbps,
      viewers: room.viewers.size,
    });
  });

  tvWss.on('connection', (rawWs: WebSocket) => {
    const ws = rawWs as TaggedSocket;
    ws.isAlive = true;
    let role: 'host' | 'viewer' | null = null;
    let roomId: string | null = null;

    ws.on('pong', () => {
      ws.isAlive = true;
    });

    ws.on('message', (data, isBinary) => {
      ws.isAlive = true;
      if (isBinary) {
        if (role !== 'host' || !roomId) return;
        const room = tvRooms.get(roomId);
        if (!room || !room.onAir) return;
        const buf = Buffer.isBuffer(data)
          ? data
          : Array.isArray(data)
            ? Buffer.concat(data)
            : Buffer.from(data as ArrayBuffer);
        if (buf.length < 2) return;
        const tag = buf[0];
        if (tag === 0x02) {
          room.lastFrame = buf;
        } else if (tag === 0x04) {
          room.lastOverlayFrame = buf;
          room.hasOverlay = true;
        } else if (tag === 0x03 && !room.initChunk) {
          room.initChunk = buf;
        }
        const maxBuf = tag === 0x01 ? 512 * 1024 : 1536 * 1024;
        room.viewers.forEach((viewer) => {
          if (viewer.readyState === WebSocket.OPEN && viewer.bufferedAmount < maxBuf) {
            viewer.send(buf, { binary: true });
          }
        });
        return;
      }

      let msg: Record<string, unknown>;
      try {
        msg = JSON.parse(data.toString()) as Record<string, unknown>;
      } catch {
        return;
      }
      if (msg.type === 'tv:ping') {
        if (ws.readyState === WebSocket.OPEN) {
          ws.send(JSON.stringify({ type: 'tv:pong', t: Date.now() }));
        }
        return;
      }
      const rid = typeof msg.roomId === 'string' && ROOM_ID_RE.test(msg.roomId) ? msg.roomId : null;
      const sanitizeSchedule = (val: unknown): string[] => {
        if (!Array.isArray(val)) return [];
        return val
          .slice(0, 30)
          .map((item) => sanitizeText(item, 80))
          .filter(Boolean);
      };

      if (msg.type === 'tv:host-start' && rid) {
        role = 'host';
        roomId = rid;
        const bitrate =
          typeof msg.bitrateKbps === 'number' && Number.isFinite(msg.bitrateKbps)
            ? Math.max(100, Math.min(100000, Math.round(msg.bitrateKbps)))
            : 1500;
        const sampleRate =
          typeof msg.sampleRate === 'number' && msg.sampleRate >= 8000 && msg.sampleRate <= 48000
            ? Math.round(msg.sampleRate)
            : 24000;
        const mimeType =
          typeof msg.mimeType === 'string' && msg.mimeType.startsWith('video/webm')
            ? sanitizeText(msg.mimeType, 80)
            : 'video/webm;codecs=vp8,opus';
        const broadcastMode: 'program' | 'playlist' =
          msg.broadcastMode === 'playlist' ? 'playlist' : 'program';
        const programSchedule = sanitizeSchedule(msg.programSchedule);
        const streamOverlay =
          broadcastMode === 'playlist'
            ? null
            : sanitizeStreamOverlay(msg.streamOverlay);
        let room = tvRooms.get(rid);
        if (!room) {
          room = {
            hostWs: ws,
            hostDisconnectTimer: null,
            viewers: new Set(),
            onAir: true,
            broadcastMode,
            channelName: sanitizeText(msg.channelName, 80) || 'JT STUDIO 2026 TV',
            channelSlogan: sanitizeText(msg.channelSlogan, 120) || 'Votre chaîne en direct 24h/24',
            nowPlaying: sanitizeText(msg.nowPlaying, 120) || 'Émission en direct',
            programSchedule,
            streamOverlay,
            hasOverlay: Boolean(broadcastMode === 'program' && msg.hasOverlay),
            bitrateKbps: bitrate,
            sampleRate,
            lastFrame: null,
            lastOverlayFrame: null,
            initChunk: null,
            mimeType,
          };
          tvRooms.set(rid, room);
        } else {
          if (room.hostDisconnectTimer) {
            clearTimeout(room.hostDisconnectTimer);
            room.hostDisconnectTimer = null;
          }
          room.hostWs = ws;
          room.onAir = true;
          room.broadcastMode = broadcastMode;
          room.programSchedule = programSchedule;
          if (broadcastMode === 'playlist') {
            room.streamOverlay = null;
            room.hasOverlay = false;
            room.lastOverlayFrame = null;
          } else if ('streamOverlay' in msg) {
            room.streamOverlay = streamOverlay;
          }
          if ('hasOverlay' in msg) {
            room.hasOverlay = Boolean(broadcastMode === 'program' && msg.hasOverlay);
            if (!room.hasOverlay) room.lastOverlayFrame = null;
          }
          room.lastFrame = null;
          room.lastOverlayFrame = null;
          room.initChunk = null;
          room.bitrateKbps = bitrate;
          room.sampleRate = sampleRate;
          room.mimeType = mimeType;
          if (msg.channelName) room.channelName = sanitizeText(msg.channelName, 80);
          if (msg.channelSlogan) room.channelSlogan = sanitizeText(msg.channelSlogan, 120);
          if (msg.nowPlaying) room.nowPlaying = sanitizeText(msg.nowPlaying, 120);
        }
        broadcastTvMeta(room);
      } else if (msg.type === 'tv:host-meta' && roomId) {
        const room = tvRooms.get(roomId);
        if (!room || role !== 'host') return;
        if (msg.channelName) room.channelName = sanitizeText(msg.channelName, 80);
        if (msg.channelSlogan) room.channelSlogan = sanitizeText(msg.channelSlogan, 120);
        if (msg.nowPlaying) room.nowPlaying = sanitizeText(msg.nowPlaying, 120);
        if (msg.broadcastMode === 'program' || msg.broadcastMode === 'playlist') {
          room.broadcastMode = msg.broadcastMode;
          if (msg.broadcastMode === 'playlist') {
            room.streamOverlay = null;
          }
        }
        if (Array.isArray(msg.programSchedule)) {
          room.programSchedule = sanitizeSchedule(msg.programSchedule);
        }
        if (room.broadcastMode === 'playlist') {
          room.streamOverlay = null;
          room.hasOverlay = false;
          room.lastOverlayFrame = null;
        } else {
          if ('streamOverlay' in msg) {
            room.streamOverlay = sanitizeStreamOverlay(msg.streamOverlay);
            if (!room.streamOverlay) {
              room.hasOverlay = false;
              room.lastOverlayFrame = null;
            }
          }
          if ('hasOverlay' in msg) {
            room.hasOverlay = Boolean(msg.hasOverlay);
            if (!room.hasOverlay) {
              room.lastOverlayFrame = null;
            }
          }
        }
        if (typeof msg.bitrateKbps === 'number' && Number.isFinite(msg.bitrateKbps)) {
          room.bitrateKbps = Math.max(100, Math.min(100000, Math.round(msg.bitrateKbps)));
        }
        broadcastTvMeta(room);
      } else if (msg.type === 'tv:host-stop' && roomId) {
        const room = tvRooms.get(roomId);
        if (!room || role !== 'host') return;
        if (room.hostDisconnectTimer) {
          clearTimeout(room.hostDisconnectTimer);
          room.hostDisconnectTimer = null;
        }
        room.onAir = false;
        room.streamOverlay = null;
        room.hasOverlay = false;
        room.lastFrame = null;
        room.lastOverlayFrame = null;
        room.initChunk = null;
        broadcastTvMeta(room);
      } else if (msg.type === 'tv:watch' && rid) {
        role = 'viewer';
        roomId = rid;
        let room = tvRooms.get(rid);
        if (!room) {
          room = {
            hostWs: null,
            hostDisconnectTimer: null,
            viewers: new Set(),
            onAir: false,
            broadcastMode: 'program',
            channelName: 'JT STUDIO 2026 TV',
            channelSlogan: 'Votre chaîne en direct 24h/24',
            nowPlaying: 'En attente du direct...',
            programSchedule: [],
            streamOverlay: null,
            hasOverlay: false,
            bitrateKbps: 1500,
            sampleRate: 24000,
            lastFrame: null,
            lastOverlayFrame: null,
            initChunk: null,
            mimeType: 'video/webm;codecs=vp8,opus',
          };
          tvRooms.set(rid, room);
        }
        room.viewers.add(ws);
        broadcastTvMeta(room);
        if (room.onAir && room.lastFrame && ws.readyState === WebSocket.OPEN) {
          ws.send(room.lastFrame, { binary: true });
        }
        if (
          room.onAir &&
          room.hasOverlay &&
          room.lastOverlayFrame &&
          ws.readyState === WebSocket.OPEN
        ) {
          ws.send(room.lastOverlayFrame, { binary: true });
        }
        if (room.onAir && room.hostWs && room.hostWs.readyState === WebSocket.OPEN) {
          room.hostWs.send(JSON.stringify({ type: 'tv:viewer-joined', viewers: room.viewers.size }));
        }
      }
    });

    ws.on('close', () => {
      if (!roomId) return;
      const room = tvRooms.get(roomId);
      if (!room) return;
      if (role === 'host' && room.hostWs === ws) {
        room.hostWs = null;
        if (room.hostDisconnectTimer) clearTimeout(room.hostDisconnectTimer);
        const targetRid = roomId;
        room.hostDisconnectTimer = setTimeout(() => {
          const r = tvRooms.get(targetRid);
          if (!r || r.hostWs) return;
          r.hostDisconnectTimer = null;
          r.onAir = false;
          r.lastFrame = null;
          r.initChunk = null;
          broadcastTvMeta(r);
          if (!r.hostWs && r.viewers.size === 0) {
            tvRooms.delete(targetRid);
          }
        }, 15000);
      } else if (role === 'viewer') {
        room.viewers.delete(ws);
        broadcastTvMeta(room);
        if (!room.hostWs && !room.hostDisconnectTimer && room.viewers.size === 0) {
          tvRooms.delete(roomId);
        }
      }
    });
  });

  // === 100-Participant Videoconference WebSocket Room (/ws/conference) ===
  const MAX_CONF_PARTICIPANTS = 100;
  interface ConfParticipantState {
    id: string;
    name: string;
    role: 'host' | 'speaker' | 'participant';
    muted: boolean;
    camOff: boolean;
    screenSharing: boolean;
    handRaised: boolean;
    joinedAt: number;
    ws: WebSocket;
  }
  interface ConfChatMessage {
    id: string;
    author: string;
    text: string;
    at: number;
  }
  interface ConfRoomState {
    participants: Map<string, ConfParticipantState>;
    chat: ConfChatMessage[];
    locked: boolean;
  }
  const confRooms = new Map<string, ConfRoomState>();
  const confWss = new WebSocketServer({
    noServer: true,
    maxPayload: 128 * 1024,
  });

  const broadcastConfList = (room: ConfRoomState) => {
    const list = Array.from(room.participants.values()).map((p) => ({
      id: p.id,
      name: p.name,
      role: p.role,
      muted: p.muted,
      camOff: p.camOff,
      screenSharing: p.screenSharing,
      handRaised: p.handRaised,
      joinedAt: p.joinedAt,
    }));
    const msg = JSON.stringify({
      type: 'conf:state',
      locked: room.locked,
      participants: list,
      maxParticipants: MAX_CONF_PARTICIPANTS,
    });
    room.participants.forEach((p) => {
      if (p.ws.readyState === WebSocket.OPEN) p.ws.send(msg);
    });
  };

  confWss.on('connection', (rawWs: WebSocket) => {
    const ws = rawWs as TaggedSocket;
    ws.isAlive = true;
    let joinedRoomId: string | null = null;
    let participantId: string | null = null;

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

      if (msg.type === 'conf:join') {
        const rid = typeof msg.roomId === 'string' && ROOM_ID_RE.test(msg.roomId) ? msg.roomId : null;
        if (!rid) return;
        let room = confRooms.get(rid);
        if (!room) {
          room = { participants: new Map(), chat: [], locked: false };
          confRooms.set(rid, room);
        }
        const wantsRole = msg.role === 'host' ? 'host' : msg.role === 'speaker' ? 'speaker' : 'participant';
        if (room.locked && wantsRole !== 'host') {
          ws.send(JSON.stringify({ type: 'conf:error', message: 'La salle est verrouillée par l’hôte.' }));
          return;
        }
        if (room.participants.size >= MAX_CONF_PARTICIPANTS) {
          ws.send(JSON.stringify({ type: 'conf:error', message: 'Capacité maximale atteinte (100 participants).' }));
          return;
        }
        joinedRoomId = rid;
        participantId = `cf-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
        const entry: ConfParticipantState = {
          id: participantId,
          name: sanitizeText(msg.name, 48) || 'Participant',
          role: wantsRole,
          muted: Boolean(msg.muted),
          camOff: Boolean(msg.camOff),
          screenSharing: Boolean(msg.screenSharing),
          handRaised: false,
          joinedAt: Date.now(),
          ws,
        };
        room.participants.set(participantId, entry);
        ws.send(JSON.stringify({
          type: 'conf:welcome',
          selfId: participantId,
          chat: room.chat.slice(-50),
        }));
        broadcastConfList(room);
      } else if (msg.type === 'conf:update' && joinedRoomId && participantId) {
        const room = confRooms.get(joinedRoomId);
        const me = room?.participants.get(participantId);
        if (!room || !me) return;
        if (typeof msg.muted === 'boolean') me.muted = msg.muted;
        if (typeof msg.camOff === 'boolean') me.camOff = msg.camOff;
        if (typeof msg.screenSharing === 'boolean') me.screenSharing = msg.screenSharing;
        if (typeof msg.handRaised === 'boolean') me.handRaised = msg.handRaised;
        broadcastConfList(room);
      } else if (msg.type === 'conf:chat' && joinedRoomId && participantId) {
        const room = confRooms.get(joinedRoomId);
        const me = room?.participants.get(participantId);
        const text = sanitizeText(msg.text, 280);
        if (!room || !me || !text) return;
        const chatMsg: ConfChatMessage = {
          id: `cm-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          author: me.name,
          text,
          at: Date.now(),
        };
        room.chat.push(chatMsg);
        if (room.chat.length > 100) room.chat.shift();
        const payload = JSON.stringify({ type: 'conf:chat', message: chatMsg });
        room.participants.forEach((p) => {
          if (p.ws.readyState === WebSocket.OPEN) p.ws.send(payload);
        });
      } else if (msg.type === 'conf:host-action' && joinedRoomId && participantId) {
        const room = confRooms.get(joinedRoomId);
        const me = room?.participants.get(participantId);
        if (!room || !me || me.role !== 'host') return;
        if (msg.action === 'muteAll') {
          room.participants.forEach((p) => {
            if (p.role !== 'host') p.muted = true;
          });
          broadcastConfList(room);
        } else if (msg.action === 'toggleLock') {
          room.locked = !room.locked;
          broadcastConfList(room);
        } else if (msg.action === 'kick' && typeof msg.targetId === 'string') {
          const target = room.participants.get(msg.targetId);
          if (target) {
            target.ws.send(JSON.stringify({ type: 'conf:kicked' }));
            target.ws.close();
            room.participants.delete(msg.targetId);
            broadcastConfList(room);
          }
        }
      } else if (msg.type === 'conf:signal' && joinedRoomId && participantId && typeof msg.targetId === 'string') {
        const room = confRooms.get(joinedRoomId);
        const target = room?.participants.get(msg.targetId);
        if (target && target.ws.readyState === WebSocket.OPEN) {
          target.ws.send(JSON.stringify({
            type: 'conf:signal',
            fromId: participantId,
            signal: msg.signal,
          }));
        }
      }
    });

    ws.on('close', () => {
      if (!joinedRoomId || !participantId) return;
      const room = confRooms.get(joinedRoomId);
      if (!room) return;
      room.participants.delete(participantId);
      if (room.participants.size === 0) {
        confRooms.delete(joinedRoomId);
      } else {
        broadcastConfList(room);
      }
    });
  });

  server.on('upgrade', (request, socket, head) => {
    const urlPath = (request.url || '').split('?')[0];
    if (urlPath === '/ws/studio-auth') {
      studioAuthWss.handleUpgrade(request, socket, head, (ws) => {
        studioAuthWss.emit('connection', ws, request);
      });
      return;
    }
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
    if (urlPath === '/ws/radio') {
      radioWss.handleUpgrade(request, socket, head, (ws) => {
        radioWss.emit('connection', ws, request);
      });
      return;
    }
    if (urlPath === '/ws/tv') {
      tvWss.handleUpgrade(request, socket, head, (ws) => {
        tvWss.emit('connection', ws, request);
      });
      return;
    }
    if (urlPath === '/ws/conference') {
      confWss.handleUpgrade(request, socket, head, (ws) => {
        confWss.emit('connection', ws, request);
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
        const inviteToken = sanitizeText(msg.inviteToken, 32);
        if (peerRole === 'camera' && inviteToken) {
          sendJson(room.hostWs, {
            type: 'camera:slot-used',
            inviteToken,
            guestId: guest.id,
            name: guest.name,
          });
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
