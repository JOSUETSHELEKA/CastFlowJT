import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
} from 'react';
import {
  Camera,
  KeyRound,
  Lock,
  LogOut,
  Radio,
  ShieldCheck,
  Tv,
  WifiOff,
} from 'lucide-react';

interface OfflineAuthPass {
  email: string;
  role: StudioAuthRole;
  saltHex: string;
  hashHex: string;
  iterations: number;
  grantedAt: number;
  expiresAt: number;
}

const OFFLINE_PASS_STORAGE_KEY = 'jtstudio-offline-auth-v1';

function loadOfflinePasses(): OfflineAuthPass[] {
  try {
    const raw = localStorage.getItem(OFFLINE_PASS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    const now = Date.now();
    return (parsed as OfflineAuthPass[]).filter(
      (p) =>
        p &&
        typeof p.email === 'string' &&
        typeof p.saltHex === 'string' &&
        typeof p.hashHex === 'string' &&
        typeof p.expiresAt === 'number' &&
        p.expiresAt > now
    );
  } catch {
    return [];
  }
}

function saveOfflinePass(pass: OfflineAuthPass): void {
  try {
    const existing = loadOfflinePasses().filter(
      (p) => p.email.toLowerCase() !== pass.email.toLowerCase()
    );
    const next = [pass, ...existing].slice(0, 8);
    localStorage.setItem(OFFLINE_PASS_STORAGE_KEY, JSON.stringify(next));
  } catch {
    // ignore storage errors
  }
}

function removeOfflinePass(email: string): void {
  try {
    const next = loadOfflinePasses().filter(
      (p) => p.email.toLowerCase() !== email.toLowerCase()
    );
    localStorage.setItem(OFFLINE_PASS_STORAGE_KEY, JSON.stringify(next));
  } catch {
    // ignore
  }
}

function hexToBytes(hex: string): Uint8Array {
  const clean = hex.trim();
  const out = new Uint8Array(Math.floor(clean.length / 2));
  for (let i = 0; i < out.length; i++) {
    out[i] = parseInt(clean.slice(i * 2, i * 2 + 2), 16) || 0;
  }
  return out;
}

async function verifyOfflinePasscode(
  passcode: string,
  pass: OfflineAuthPass
): Promise<boolean> {
  if (typeof crypto === 'undefined' || !crypto.subtle) return false;
  try {
    const enc = new TextEncoder();
    const keyMaterial = await crypto.subtle.importKey(
      'raw',
      enc.encode(passcode),
      { name: 'PBKDF2' },
      false,
      ['deriveBits']
    );
    const saltBytes = hexToBytes(pass.saltHex);
    const bits = await crypto.subtle.deriveBits(
      {
        name: 'PBKDF2',
        salt: saltBytes.buffer as ArrayBuffer,
        iterations: pass.iterations || 100000,
        hash: 'SHA-256',
      },
      keyMaterial,
      256
    );
    const derived = new Uint8Array(bits);
    const expected = hexToBytes(pass.hashHex);
    if (derived.length !== expected.length) return false;
    let diff = 0;
    for (let i = 0; i < derived.length; i++) {
      diff |= derived[i] ^ expected[i];
    }
    return diff === 0;
  } catch {
    return false;
  }
}

export type StudioAuthRole = 'owner' | 'member';

export interface OwnerSessionInfo {
  id: string;
  email: string;
  role: StudioAuthRole;
  deviceLabel: string;
  createdAt: number;
  lastSeenAt: number;
  current: boolean;
}

export interface AuthorizedMemberInfo {
  email: string;
  label: string;
  active: boolean;
  hasPassword: boolean;
  activeSessions: number;
  addedAt: number;
}

interface ActionResult {
  ok: boolean;
  error?: string;
}

interface StudioOwnerAuthContextValue {
  token: string | null;
  ownerEmail: string | null;
  userRole: StudioAuthRole;
  isPrimaryAdmin: boolean;
  primaryAdminEmail: string | null;
  sessionVersion: number;
  activeSessionsCount: number;
  sessions: OwnerSessionInfo[];
  members: AuthorizedMemberInfo[];
  refreshSessions: () => Promise<void>;
  refreshMembers: () => Promise<void>;
  grantMemberAccess: (
    email: string,
    label: string,
    passcode: string
  ) => Promise<ActionResult>;
  setMemberActive: (email: string, active: boolean) => Promise<ActionResult>;
  disconnectMember: (
    email: string,
    suspend?: boolean
  ) => Promise<ActionResult>;
  resetMemberPassword: (
    email: string,
    passcode: string
  ) => Promise<ActionResult>;
  removeMember: (email: string) => Promise<ActionResult>;
  revokeSessionById: (sid: string) => Promise<boolean>;
  revokeAllOtherDevices: () => Promise<boolean>;
  lockNow: (revokeEveryone?: boolean) => Promise<void>;
}

const StudioOwnerAuthContext = createContext<StudioOwnerAuthContextValue>({
  token: null,
  ownerEmail: null,
  userRole: 'member',
  isPrimaryAdmin: false,
  primaryAdminEmail: null,
  sessionVersion: 1,
  activeSessionsCount: 0,
  sessions: [],
  members: [],
  refreshSessions: async () => {},
  refreshMembers: async () => {},
  grantMemberAccess: async () => ({ ok: false }),
  setMemberActive: async () => ({ ok: false }),
  disconnectMember: async () => ({ ok: false }),
  resetMemberPassword: async () => ({ ok: false }),
  removeMember: async () => ({ ok: false }),
  revokeSessionById: async () => false,
  revokeAllOtherDevices: async () => false,
  lockNow: async () => {},
});

export function useStudioOwnerAuth(): StudioOwnerAuthContextValue {
  return useContext(StudioOwnerAuthContext);
}

interface AuthStatusResponse {
  ok: boolean;
  envPasscodeSet: boolean;
  claimed: boolean;
  requiresSetup: boolean;
  sessionVersion: number;
}

function getDeviceLabel(): string {
  const ua = typeof navigator !== 'undefined' ? navigator.userAgent : '';
  if (/iPhone/i.test(ua)) return 'iPhone';
  if (/iPad/i.test(ua)) return 'iPad';
  if (/Android/i.test(ua)) return 'Téléphone Android';
  if (/Windows/i.test(ua)) return 'PC Windows';
  if (/Macintosh|Mac OS X/i.test(ua)) return 'Mac';
  if (/Linux/i.test(ua)) return 'PC Linux';
  return 'Appareil web';
}

export const StudioOwnerGate: React.FC<{ children: React.ReactNode }> = ({
  children,
}) => {
  const [statusLoading, setStatusLoading] = useState(true);
  const [requiresSetup, setRequiresSetup] = useState(false);
  const [memberSetupMode, setMemberSetupMode] = useState(false);
  const [offlineMode, setOfflineMode] = useState(false);
  const [offlinePassesCount, setOfflinePassesCount] = useState(0);
  const [sessionVersion, setSessionVersion] = useState(1);

  // Security: session token lives ONLY in React memory (never localStorage/sessionStorage).
  const [token, setToken] = useState<string | null>(null);
  const [ownerEmail, setOwnerEmail] = useState<string | null>(null);
  const [userRole, setUserRole] = useState<StudioAuthRole>('member');
  const [primaryAdminEmail, setPrimaryAdminEmail] = useState<string | null>(null);
  const [activeSessionsCount, setActiveSessionsCount] = useState(0);
  const [sessions, setSessions] = useState<OwnerSessionInfo[]>([]);
  const [members, setMembers] = useState<AuthorizedMemberInfo[]>([]);

  const [emailInput, setEmailInput] = useState('');
  const [passwordInput, setPasswordInput] = useState('');
  const [confirmPasswordInput, setConfirmPasswordInput] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [noticeMsg, setNoticeMsg] = useState<string | null>(null);

  const PRIMARY_ADMIN_EMAIL = 'josuetsheleka@gmail.com';
  const isPrimaryAdminEmail = (email: string | null | undefined) =>
    (email || '').trim().toLowerCase() === PRIMARY_ADMIN_EMAIL;

  const isPrimaryAdmin =
    userRole === 'owner' && isPrimaryAdminEmail(ownerEmail);

  const tokenRef = useRef<string | null>(null);
  tokenRef.current = token;
  const roleRef = useRef<StudioAuthRole>('member');
  roleRef.current = userRole;
  const ownerEmailRef = useRef<string | null>(null);
  ownerEmailRef.current = ownerEmail;
  const isPrimaryAdminRef = useRef<boolean>(false);
  isPrimaryAdminRef.current = isPrimaryAdmin;
  const wsRef = useRef<WebSocket | null>(null);

  const loadStatus = useCallback(async () => {
    setStatusLoading(true);
    const cachedPasses = loadOfflinePasses();
    setOfflinePassesCount(cachedPasses.length);
    if (typeof navigator !== 'undefined' && !navigator.onLine) {
      setOfflineMode(true);
      setStatusLoading(false);
      if (cachedPasses.length > 0) {
        setNoticeMsg(
          'Mode hors ligne détecté. Connectez-vous avec un compte déjà autorisé sur cet appareil.'
        );
      } else {
        setErrorMsg(
          'Aucune connexion internet et aucun accès hors ligne enregistré sur cet appareil.'
        );
      }
      return;
    }
    try {
      const res = await fetch('/api/studio-auth/status', {
        cache: 'no-store',
      });
      if (res.ok) {
        setOfflineMode(false);
        const data = (await res.json()) as AuthStatusResponse;
        setRequiresSetup(Boolean(data.requiresSetup));
        if (typeof data.sessionVersion === 'number') {
          setSessionVersion(data.sessionVersion);
        }
      } else {
        setOfflineMode(true);
      }
    } catch {
      setOfflineMode(true);
      if (cachedPasses.length > 0) {
        setNoticeMsg(
          'Serveur inaccessible : déverrouillage hors ligne disponible pour les comptes autorisés sur cet appareil.'
        );
      } else {
        setErrorMsg('Impossible de joindre le serveur de sécurité.');
      }
    } finally {
      setStatusLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadStatus();
  }, [loadStatus]);

  const clearAuthLocal = useCallback((reason?: string) => {
    if (wsRef.current) {
      try {
        wsRef.current.close();
      } catch {
        // ignore
      }
      wsRef.current = null;
    }
    setToken(null);
    setOwnerEmail(null);
    setUserRole('member');
    setPrimaryAdminEmail(null);
    setActiveSessionsCount(0);
    setSessions([]);
    setMembers([]);
    setMemberSetupMode(false);
    setPasswordInput('');
    setConfirmPasswordInput('');
    if (reason) {
      setNoticeMsg(reason);
    }
  }, []);

  const refreshSessions = useCallback(async () => {
    const current = tokenRef.current;
    if (!current || !isPrimaryAdminRef.current) return;
    try {
      const res = await fetch('/api/studio-auth/sessions', {
        cache: 'no-store',
        headers: { Authorization: `Bearer ${current}` },
      });
      if (res.status === 401) {
        clearAuthLocal(
          'Votre session a été déconnectée par l’administrateur principal.'
        );
        return;
      }
      if (!res.ok) return;
      const data = (await res.json()) as {
        ok?: boolean;
        sessions?: OwnerSessionInfo[];
        activeSessionsCount?: number;
        sessionVersion?: number;
      };
      if (Array.isArray(data.sessions)) setSessions(data.sessions);
      if (typeof data.activeSessionsCount === 'number') {
        setActiveSessionsCount(data.activeSessionsCount);
      }
      if (typeof data.sessionVersion === 'number') {
        setSessionVersion(data.sessionVersion);
      }
    } catch {
      // transient offline error
    }
  }, [clearAuthLocal]);

  const refreshMembers = useCallback(async () => {
    const current = tokenRef.current;
    if (!current || !isPrimaryAdminRef.current) return;
    try {
      const res = await fetch('/api/studio-auth/members', {
        cache: 'no-store',
        headers: { Authorization: `Bearer ${current}` },
      });
      if (res.status === 401) {
        clearAuthLocal(
          'Votre session a été déconnectée par l’administrateur principal.'
        );
        return;
      }
      if (!res.ok) return;
      const data = (await res.json()) as {
        ok?: boolean;
        primaryAdminEmail?: string;
        members?: AuthorizedMemberInfo[];
      };
      if (typeof data.primaryAdminEmail === 'string') {
        setPrimaryAdminEmail(data.primaryAdminEmail);
      }
      if (Array.isArray(data.members)) {
        setMembers(data.members);
      }
    } catch {
      // transient offline error
    }
  }, [clearAuthLocal]);

  // Real-time WebSocket revocation listener + 6s verification fallback (skips WS when unlocked offline)
  useEffect(() => {
    if (!token || token.startsWith('offline:')) return;
    let disposed = false;

    const proto = window.location.protocol === 'https:' ? 'wss' : 'ws';
    const ws = new WebSocket(`${proto}://${window.location.host}/ws/studio-auth`);
    wsRef.current = ws;

    ws.onopen = () => {
      if (disposed || ws.readyState !== WebSocket.OPEN) return;
      ws.send(JSON.stringify({ type: 'auth', token }));
    };

    ws.onmessage = (event) => {
      try {
        const msg = JSON.parse(String(event.data || '{}')) as {
          type?: string;
          reason?: string;
          role?: StudioAuthRole;
          activeSessionsCount?: number;
          sessionVersion?: number;
        };
        if (msg.type === 'auth:revoked') {
          clearAuthLocal(
            msg.reason ||
              'Votre session a été déconnectée par l’administrateur principal.'
          );
        } else if (msg.type === 'auth:ok') {
          if (isPrimaryAdminRef.current) {
            if (typeof msg.activeSessionsCount === 'number') {
              setActiveSessionsCount(msg.activeSessionsCount);
            }
            if (typeof msg.sessionVersion === 'number') {
              setSessionVersion(msg.sessionVersion);
            }
          }
        }
      } catch {
        // ignore malformed message
      }
    };

    const verifyOnce = async () => {
      if (disposed || !tokenRef.current) return;
      try {
        const res = await fetch('/api/studio-auth/verify', {
          cache: 'no-store',
          headers: { Authorization: `Bearer ${tokenRef.current}` },
        });
        if (res.status === 401) {
          clearAuthLocal(
            'Votre session a été déconnectée par l’administrateur principal.'
          );
          return;
        }
        if (res.ok) {
          const data = (await res.json()) as {
            role?: StudioAuthRole;
            activeSessionsCount?: number;
            sessionVersion?: number;
          };
          if (isPrimaryAdminRef.current) {
            if (typeof data.activeSessionsCount === 'number') {
              setActiveSessionsCount(data.activeSessionsCount);
            }
            if (typeof data.sessionVersion === 'number') {
              setSessionVersion(data.sessionVersion);
            }
          }
        }
      } catch {
        // ignore transient network failure
      }
    };

    const timer = window.setInterval(() => {
      void verifyOnce();
    }, 6000);

    const onVisible = () => {
      if (document.visibilityState === 'visible') {
        void verifyOnce();
      }
    };
    document.addEventListener('visibilitychange', onVisible);

    return () => {
      disposed = true;
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', onVisible);
      try {
        ws.close();
      } catch {
        // ignore
      }
      if (wsRef.current === ws) wsRef.current = null;
    };
  }, [token, clearAuthLocal]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setNoticeMsg(null);

    const isCreatingPassword = requiresSetup || memberSetupMode;
    const cleanEmail = emailInput.trim().toLowerCase();
    const cleanPass = passwordInput.trim();

    if (!cleanEmail || !cleanPass) {
      setErrorMsg('Renseignez votre adresse e-mail et votre mot de passe.');
      return;
    }

    if (isCreatingPassword) {
      if (cleanPass.length < 8) {
        setErrorMsg('Le mot de passe doit contenir au moins 8 caractères.');
        return;
      }
      if (cleanPass !== confirmPasswordInput.trim()) {
        setErrorMsg('Les deux mots de passe ne correspondent pas.');
        return;
      }
    }

    setSubmitting(true);
    try {
      // Offline verification path for previously authorized users on this device
      if (offlineMode || (typeof navigator !== 'undefined' && !navigator.onLine)) {
        const passes = loadOfflinePasses();
        const match = passes.find((p) => p.email.toLowerCase() === cleanEmail);
        if (!match) {
          setErrorMsg(
            'Hors ligne : cette adresse e-mail n’a pas encore été autorisée sur cet appareil.'
          );
          return;
        }
        const ok = await verifyOfflinePasscode(cleanPass, match);
        if (!ok) {
          setErrorMsg('Mot de passe incorrect.');
          return;
        }
        const offlineRole: StudioAuthRole =
          match.role === 'owner' && isPrimaryAdminEmail(match.email)
            ? 'owner'
            : 'member';
        setOfflineMode(true);
        setToken(`offline:${match.email}:${Date.now()}`);
        setUserRole(offlineRole);
        setOwnerEmail(match.email);
        if (offlineRole === 'owner') {
          setPrimaryAdminEmail(match.email);
        } else {
          setPrimaryAdminEmail(null);
          setSessions([]);
          setMembers([]);
          setActiveSessionsCount(0);
        }
        setPasswordInput('');
        setConfirmPasswordInput('');
        return;
      }

      const endpoint = requiresSetup
        ? '/api/studio-auth/claim'
        : memberSetupMode
          ? '/api/studio-auth/member-setup'
          : '/api/studio-auth/login';
      const res = await fetch(endpoint, {
        method: 'POST',
        cache: 'no-store',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: cleanEmail,
          passcode: cleanPass,
          deviceLabel: getDeviceLabel(),
        }),
      });
      const data = (await res.json()) as {
        ok?: boolean;
        token?: string;
        userEmail?: string;
        ownerEmail?: string;
        role?: StudioAuthRole;
        needsMemberSetup?: boolean;
        sessionVersion?: number;
        activeSessionsCount?: number;
        offlinePass?: OfflineAuthPass;
        error?: string;
      };
      if (!res.ok || !data.ok || !data.token) {
        if (res.status === 401 || res.status === 403) {
          removeOfflinePass(cleanEmail);
        }
        if (data.needsMemberSetup) {
          setMemberSetupMode(true);
          setPasswordInput('');
          setConfirmPasswordInput('');
          setNoticeMsg(
            data.error ||
              'Première connexion : créez votre mot de passe (8 caractères min.).'
          );
          return;
        }
        setErrorMsg(
          data.error ||
            'Accès refusé. Cet appareil n’est pas autorisé à gérer le studio.'
        );
        if (res.status === 409 && !data.needsMemberSetup) {
          void loadStatus();
        }
        return;
      }
      if (data.offlinePass && data.offlinePass.hashHex && data.offlinePass.saltHex) {
        saveOfflinePass(data.offlinePass);
        setOfflinePassesCount(loadOfflinePasses().length);
      }
      const resolvedEmail = (data.userEmail || data.ownerEmail || cleanEmail)
        .trim()
        .toLowerCase();
      const nextRole: StudioAuthRole =
        data.role === 'owner' && isPrimaryAdminEmail(resolvedEmail)
          ? 'owner'
          : 'member';
      setOfflineMode(false);
      setRequiresSetup(false);
      setMemberSetupMode(false);
      setToken(data.token);
      setUserRole(nextRole);
      setOwnerEmail(resolvedEmail);
      if (nextRole === 'owner') {
        setPrimaryAdminEmail(resolvedEmail);
        setSessionVersion(data.sessionVersion || 1);
        setActiveSessionsCount(data.activeSessionsCount || 1);
      } else {
        setPrimaryAdminEmail(null);
        setSessions([]);
        setMembers([]);
        setActiveSessionsCount(0);
      }
      setPasswordInput('');
      setConfirmPasswordInput('');
    } catch {
      // Fallback to offline pass if network dropped mid-submit
      const passes = loadOfflinePasses();
      const match = passes.find((p) => p.email.toLowerCase() === cleanEmail);
      if (match) {
        const ok = await verifyOfflinePasscode(cleanPass, match);
        if (ok) {
          const offlineRole: StudioAuthRole =
            match.role === 'owner' && isPrimaryAdminEmail(match.email)
              ? 'owner'
              : 'member';
          setOfflineMode(true);
          setToken(`offline:${match.email}:${Date.now()}`);
          setUserRole(offlineRole);
          setOwnerEmail(match.email);
          if (offlineRole === 'owner') {
            setPrimaryAdminEmail(match.email);
          } else {
            setPrimaryAdminEmail(null);
            setSessions([]);
            setMembers([]);
            setActiveSessionsCount(0);
          }
          setPasswordInput('');
          setConfirmPasswordInput('');
          return;
        }
      }
      setErrorMsg('Erreur réseau lors de la vérification.');
    } finally {
      setSubmitting(false);
    }
  };

  const grantMemberAccess = useCallback(
    async (
      email: string,
      label: string,
      passcode: string
    ): Promise<ActionResult> => {
      const current = tokenRef.current;
      if (!current || !isPrimaryAdminRef.current) {
        return { ok: false, error: 'Action réservée à l’administrateur principal.' };
      }
      try {
        const res = await fetch('/api/studio-auth/members', {
          method: 'POST',
          cache: 'no-store',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${current}`,
          },
          body: JSON.stringify({
            email: email.trim().toLowerCase(),
            label: label.trim(),
            passcode: passcode.trim(),
          }),
        });
        const data = (await res.json()) as {
          ok?: boolean;
          members?: AuthorizedMemberInfo[];
          error?: string;
        };
        if (res.ok && data.ok) {
          if (Array.isArray(data.members)) setMembers(data.members);
          return { ok: true };
        }
        return { ok: false, error: data.error || 'Ajout impossible.' };
      } catch {
        return { ok: false, error: 'Erreur réseau.' };
      }
    },
    []
  );

  const setMemberActive = useCallback(
    async (email: string, active: boolean): Promise<ActionResult> => {
      const current = tokenRef.current;
      if (!current || !isPrimaryAdminRef.current) {
        return { ok: false, error: 'Action réservée à l’administrateur principal.' };
      }
      try {
        const res = await fetch('/api/studio-auth/members', {
          method: 'PATCH',
          cache: 'no-store',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${current}`,
          },
          body: JSON.stringify({ email, active }),
        });
        const data = (await res.json()) as {
          ok?: boolean;
          members?: AuthorizedMemberInfo[];
          activeSessionsCount?: number;
          error?: string;
        };
        if (res.ok && data.ok) {
          if (Array.isArray(data.members)) setMembers(data.members);
          if (typeof data.activeSessionsCount === 'number') {
            setActiveSessionsCount(data.activeSessionsCount);
          }
          void refreshSessions();
          return { ok: true };
        }
        return { ok: false, error: data.error || 'Modification impossible.' };
      } catch {
        return { ok: false, error: 'Erreur réseau.' };
      }
    },
    [refreshSessions]
  );

  const resetMemberPassword = useCallback(
    async (email: string, passcode: string): Promise<ActionResult> => {
      const current = tokenRef.current;
      if (!current || !isPrimaryAdminRef.current) {
        return { ok: false, error: 'Action réservée à l’administrateur principal.' };
      }
      try {
        const res = await fetch('/api/studio-auth/members', {
          method: 'PATCH',
          cache: 'no-store',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${current}`,
          },
          body: JSON.stringify({ email, passcode: passcode.trim() }),
        });
        const data = (await res.json()) as {
          ok?: boolean;
          members?: AuthorizedMemberInfo[];
          activeSessionsCount?: number;
          error?: string;
        };
        if (res.ok && data.ok) {
          if (Array.isArray(data.members)) setMembers(data.members);
          if (typeof data.activeSessionsCount === 'number') {
            setActiveSessionsCount(data.activeSessionsCount);
          }
          void refreshSessions();
          return { ok: true };
        }
        return { ok: false, error: data.error || 'Réinitialisation impossible.' };
      } catch {
        return { ok: false, error: 'Erreur réseau.' };
      }
    },
    [refreshSessions]
  );

  const disconnectMember = useCallback(
    async (email: string, suspend = false): Promise<ActionResult> => {
      const current = tokenRef.current;
      if (!current || !isPrimaryAdminRef.current) {
        return { ok: false, error: 'Action réservée à l’administrateur principal.' };
      }
      try {
        const res = await fetch('/api/studio-auth/members/disconnect', {
          method: 'POST',
          cache: 'no-store',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${current}`,
          },
          body: JSON.stringify({ email, suspend }),
        });
        const data = (await res.json()) as {
          ok?: boolean;
          members?: AuthorizedMemberInfo[];
          activeSessionsCount?: number;
          error?: string;
        };
        if (res.ok && data.ok) {
          if (Array.isArray(data.members)) setMembers(data.members);
          if (typeof data.activeSessionsCount === 'number') {
            setActiveSessionsCount(data.activeSessionsCount);
          }
          void refreshSessions();
          return { ok: true };
        }
        return { ok: false, error: data.error || 'Déconnexion impossible.' };
      } catch {
        return { ok: false, error: 'Erreur réseau.' };
      }
    },
    [refreshSessions]
  );

  const removeMember = useCallback(
    async (email: string): Promise<ActionResult> => {
      const current = tokenRef.current;
      if (!current || !isPrimaryAdminRef.current) {
        return { ok: false, error: 'Action réservée à l’administrateur principal.' };
      }
      try {
        const res = await fetch('/api/studio-auth/members', {
          method: 'DELETE',
          cache: 'no-store',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${current}`,
          },
          body: JSON.stringify({ email }),
        });
        const data = (await res.json()) as {
          ok?: boolean;
          members?: AuthorizedMemberInfo[];
          activeSessionsCount?: number;
          error?: string;
        };
        if (res.ok && data.ok) {
          if (Array.isArray(data.members)) setMembers(data.members);
          if (typeof data.activeSessionsCount === 'number') {
            setActiveSessionsCount(data.activeSessionsCount);
          }
          void refreshSessions();
          return { ok: true };
        }
        return { ok: false, error: data.error || 'Suppression impossible.' };
      } catch {
        return { ok: false, error: 'Erreur réseau.' };
      }
    },
    [refreshSessions]
  );

  const revokeSessionById = useCallback(
    async (sid: string): Promise<boolean> => {
      const current = tokenRef.current;
      if (!current || !isPrimaryAdminRef.current) return false;
      try {
        const res = await fetch(
          `/api/studio-auth/sessions/${encodeURIComponent(sid)}/revoke`,
          {
            method: 'POST',
            cache: 'no-store',
            headers: { Authorization: `Bearer ${current}` },
          }
        );
        if (res.ok) {
          await Promise.all([refreshSessions(), refreshMembers()]);
          return true;
        }
        return false;
      } catch {
        return false;
      }
    },
    [refreshSessions, refreshMembers]
  );

  const revokeAllOtherDevices = useCallback(async (): Promise<boolean> => {
    const current = tokenRef.current;
    if (!current || !isPrimaryAdminRef.current) return false;
    try {
      const res = await fetch('/api/studio-auth/revoke-all', {
        method: 'POST',
        cache: 'no-store',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${current}`,
        },
        body: JSON.stringify({
          keepCurrent: true,
          deviceLabel: getDeviceLabel(),
        }),
      });
      if (res.status === 401) {
        clearAuthLocal('Votre session a expiré.');
        return false;
      }
      const data = (await res.json()) as {
        ok?: boolean;
        token?: string;
        sessionVersion?: number;
        activeSessionsCount?: number;
      };
      if (res.ok && data.ok && data.token) {
        setToken(data.token);
        if (typeof data.sessionVersion === 'number') {
          setSessionVersion(data.sessionVersion);
        }
        setActiveSessionsCount(data.activeSessionsCount || 1);
        return true;
      }
      return false;
    } catch {
      return false;
    }
  }, [clearAuthLocal]);

  const lockNow = useCallback(
    async (revokeEveryone = false) => {
      const current = tokenRef.current;
      if (current) {
        try {
          if (revokeEveryone && isPrimaryAdminRef.current) {
            await fetch('/api/studio-auth/revoke-all', {
              method: 'POST',
              cache: 'no-store',
              headers: {
                'Content-Type': 'application/json',
                Authorization: `Bearer ${current}`,
              },
              body: JSON.stringify({ keepCurrent: false }),
            });
          } else {
            await fetch('/api/studio-auth/logout', {
              method: 'POST',
              cache: 'no-store',
              headers: { Authorization: `Bearer ${current}` },
            });
          }
        } catch {
          // ignore logout network failure
        }
      }
      clearAuthLocal(
        revokeEveryone
          ? 'Tous les appareils ont été déconnectés.'
          : 'Session déconnectée.'
      );
      void loadStatus();
    },
    [clearAuthLocal, loadStatus]
  );

  useEffect(() => {
    if (token && isPrimaryAdmin) {
      void refreshSessions();
      void refreshMembers();
    }
  }, [token, isPrimaryAdmin, refreshSessions, refreshMembers]);

  if (token) {
    return (
      <StudioOwnerAuthContext.Provider
        value={{
          token,
          ownerEmail,
          userRole: isPrimaryAdmin ? 'owner' : 'member',
          isPrimaryAdmin,
          primaryAdminEmail: isPrimaryAdmin ? primaryAdminEmail : null,
          sessionVersion: isPrimaryAdmin ? sessionVersion : 1,
          activeSessionsCount: isPrimaryAdmin ? activeSessionsCount : 0,
          sessions: isPrimaryAdmin ? sessions : [],
          members: isPrimaryAdmin ? members : [],
          refreshSessions,
          refreshMembers,
          grantMemberAccess,
          setMemberActive,
          disconnectMember,
          resetMemberPassword,
          removeMember,
          revokeSessionById,
          revokeAllOtherDevices,
          lockNow,
        }}
      >
        {children}
      </StudioOwnerAuthContext.Provider>
    );
  }

  const isCreatingPassword = requiresSetup || memberSetupMode;

  return (
    <div className="flex min-h-dvh w-full items-center justify-center bg-[#0B0D11] px-4 py-8 text-[#F1F5F9]">
      <div className="w-full max-w-md rounded-xl border border-[#232830] bg-[#13161B] p-6 sm:p-8 shadow-2xl">
        <div className="flex items-center gap-3">
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg border border-[#3B82F6]/40 bg-[#1D4ED8]/15 text-[#60A5FA]">
            <ShieldCheck className="h-6 w-6" />
          </div>
          <div>
            <h1 className="font-[Manrope] text-lg font-bold tracking-tight text-white">
              JT STUDIO 2026
            </h1>
            <p className="text-xs text-[#94A3B8]">
              Accès privé sécurisé — Licence requise
            </p>
          </div>
        </div>

        <div className="mt-5 rounded-lg border border-[#F59E0B]/30 bg-[#78350F]/20 px-3.5 py-2.5 text-xs leading-relaxed text-[#FDE68A]">
          <div className="flex items-center gap-1.5 font-semibold text-[#FBBF24]">
            <Lock className="h-3.5 w-3.5 shrink-0" />
            <span>Gestion de la régie verrouillée</span>
          </div>
          <p className="mt-1 text-[#FEF3C7]/90">
            Seuls l’administrateur principal et les adresses e-mail autorisées
            peuvent ouvrir la régie.
          </p>
        </div>

        {offlineMode && (
          <div className="mt-4 flex items-center gap-2 rounded-lg border border-sky-500/40 bg-sky-950/35 px-3 py-2 text-xs text-sky-200">
            <WifiOff className="h-4 w-4 shrink-0 text-sky-400" />
            <span>
              Mode hors ligne actif
              {offlinePassesCount > 0
                ? ` — ${offlinePassesCount} compte${offlinePassesCount > 1 ? 's' : ''} autorisé${offlinePassesCount > 1 ? 's' : ''} disponible${offlinePassesCount > 1 ? 's' : ''} sur cet appareil.`
                : ' — connectez-vous une première fois en ligne pour activer l’accès hors ligne.'}
            </span>
          </div>
        )}

        {noticeMsg && (
          <div className="mt-4 rounded-lg border border-[#3B82F6]/40 bg-[#1E3A8A]/25 px-3 py-2 text-xs text-[#BFDBFE]">
            {noticeMsg}
          </div>
        )}

        {errorMsg && (
          <div className="mt-4 rounded-lg border border-[#EF4444]/40 bg-[#7F1D1D]/25 px-3 py-2 text-xs text-[#FECACA]">
            {errorMsg}
          </div>
        )}

        {statusLoading ? (
          <div className="mt-6 flex items-center justify-center py-8 text-xs text-[#94A3B8]">
            Vérification de la sécurité…
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="mt-5 space-y-4">
            <div className="text-xs font-medium text-[#CBD5E1]">
              {requiresSetup ? (
                <span className="flex items-center gap-1.5 text-[#60A5FA]">
                  <KeyRound className="h-3.5 w-3.5" />
                  Première activation : définissez le mot de passe de
                  l’administrateur principal
                </span>
              ) : memberSetupMode ? (
                <span className="flex items-center gap-1.5 text-[#60A5FA]">
                  <KeyRound className="h-3.5 w-3.5" />
                  Activation de votre accès autorisé
                </span>
              ) : (
                <span>
                  Connectez-vous avec votre adresse e-mail autorisée
                </span>
              )}
            </div>

            <div>
              <label
                htmlFor="owner-email"
                className="block text-[11px] font-medium text-[#94A3B8] mb-1"
              >
                {requiresSetup
                  ? 'Adresse e-mail administrateur principal'
                  : 'Adresse e-mail autorisée'}
              </label>
              <input
                id="owner-email"
                type="email"
                autoComplete="email"
                required
                readOnly={memberSetupMode}
                value={emailInput}
                onChange={(e) => setEmailInput(e.target.value)}
                placeholder="votre@email.com"
                className="w-full rounded-lg border border-[#2C333F] bg-[#0D0F12] px-3 py-2.5 text-sm text-white placeholder-[#475569] focus:border-[#3B82F6] focus:outline-none read-only:opacity-80"
              />
            </div>

            <div>
              <label
                htmlFor="owner-password"
                className="block text-[11px] font-medium text-[#94A3B8] mb-1"
              >
                {isCreatingPassword
                  ? 'Créer un mot de passe privé (8 caractères min.)'
                  : 'Mot de passe'}
              </label>
              <input
                id="owner-password"
                type="password"
                autoComplete={
                  isCreatingPassword ? 'new-password' : 'current-password'
                }
                required
                minLength={isCreatingPassword ? 8 : 1}
                value={passwordInput}
                onChange={(e) => setPasswordInput(e.target.value)}
                placeholder="••••••••"
                className="w-full rounded-lg border border-[#2C333F] bg-[#0D0F12] px-3 py-2.5 text-sm text-white placeholder-[#475569] focus:border-[#3B82F6] focus:outline-none"
              />
            </div>

            {isCreatingPassword && (
              <div>
                <label
                  htmlFor="owner-password-confirm"
                  className="block text-[11px] font-medium text-[#94A3B8] mb-1"
                >
                  Confirmer le mot de passe
                </label>
                <input
                  id="owner-password-confirm"
                  type="password"
                  autoComplete="new-password"
                  required
                  minLength={8}
                  value={confirmPasswordInput}
                  onChange={(e) => setConfirmPasswordInput(e.target.value)}
                  placeholder="••••••••"
                  className="w-full rounded-lg border border-[#2C333F] bg-[#0D0F12] px-3 py-2.5 text-sm text-white placeholder-[#475569] focus:border-[#3B82F6] focus:outline-none"
                />
              </div>
            )}

            <div className="space-y-2">
              <button
                type="submit"
                disabled={submitting}
                className="flex w-full items-center justify-center gap-2 rounded-lg bg-[#2563EB] px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-[#1D4ED8] disabled:opacity-60"
              >
                {isCreatingPassword ? (
                  <>
                    <KeyRound className="h-4 w-4" />
                    <span>
                      {submitting
                        ? 'Activation…'
                        : 'Activer et ouvrir la régie'}
                    </span>
                  </>
                ) : (
                  <>
                    <LogOut className="h-4 w-4 rotate-180" />
                    <span>
                      {submitting
                        ? 'Vérification…'
                        : 'Déverrouiller la régie'}
                    </span>
                  </>
                )}
              </button>
              {memberSetupMode && (
                <button
                  type="button"
                  onClick={() => {
                    setMemberSetupMode(false);
                    setErrorMsg(null);
                    setNoticeMsg(null);
                    setPasswordInput('');
                    setConfirmPasswordInput('');
                  }}
                  className="w-full text-center text-[11px] text-[#94A3B8] hover:text-white"
                >
                  Utiliser une autre adresse e-mail
                </button>
              )}
            </div>
          </form>
        )}

        <div className="mt-6 border-t border-[#232830] pt-4">
          <p className="text-[11px] font-medium text-[#94A3B8] mb-2">
            Accès ouverts aux autres téléphones (sans gestion du studio) :
          </p>
          <div className="grid grid-cols-3 gap-2 text-center text-[11px] text-[#CBD5E1]">
            <div className="flex flex-col items-center gap-1 rounded-lg border border-[#232830] bg-[#0D0F12] py-2">
              <Radio className="h-3.5 w-3.5 text-[#38BDF8]" />
              <span>Radio</span>
            </div>
            <div className="flex flex-col items-center gap-1 rounded-lg border border-[#232830] bg-[#0D0F12] py-2">
              <Tv className="h-3.5 w-3.5 text-[#4ADE80]" />
              <span>TV</span>
            </div>
            <div className="flex flex-col items-center gap-1 rounded-lg border border-[#232830] bg-[#0D0F12] py-2">
              <Camera className="h-3.5 w-3.5 text-[#FBBF24]" />
              <span>Caméra</span>
            </div>
          </div>
          <p className="mt-2.5 text-[10px] leading-snug text-[#64748B]">
            Utilisez les liens directs partagés depuis la régie (?radio=…, ?tv=…
            ou ?cam=…). Par sécurité, la session reste en mémoire et se
            verrouille au rechargement de la page.
          </p>
        </div>
      </div>
    </div>
  );
};
