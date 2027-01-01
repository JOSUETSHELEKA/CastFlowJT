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
} from 'lucide-react';

export interface OwnerSessionInfo {
  id: string;
  deviceLabel: string;
  createdAt: number;
  lastSeenAt: number;
  current: boolean;
}

interface StudioOwnerAuthContextValue {
  token: string | null;
  ownerEmail: string | null;
  sessionVersion: number;
  activeSessionsCount: number;
  sessions: OwnerSessionInfo[];
  refreshSessions: () => Promise<void>;
  revokeAllOtherDevices: () => Promise<boolean>;
  lockNow: (revokeEveryone?: boolean) => Promise<void>;
}

const StudioOwnerAuthContext = createContext<StudioOwnerAuthContextValue>({
  token: null,
  ownerEmail: null,
  sessionVersion: 1,
  activeSessionsCount: 0,
  sessions: [],
  refreshSessions: async () => {},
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
  const [sessionVersion, setSessionVersion] = useState(1);

  // Security: session token lives ONLY in React memory (never localStorage/sessionStorage).
  const [token, setToken] = useState<string | null>(null);
  const [ownerEmail, setOwnerEmail] = useState<string | null>(null);
  const [activeSessionsCount, setActiveSessionsCount] = useState(0);
  const [sessions, setSessions] = useState<OwnerSessionInfo[]>([]);

  const [emailInput, setEmailInput] = useState('');
  const [passwordInput, setPasswordInput] = useState('');
  const [confirmPasswordInput, setConfirmPasswordInput] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [noticeMsg, setNoticeMsg] = useState<string | null>(null);

  const tokenRef = useRef<string | null>(null);
  tokenRef.current = token;
  const wsRef = useRef<WebSocket | null>(null);

  const loadStatus = useCallback(async () => {
    setStatusLoading(true);
    try {
      const res = await fetch('/api/studio-auth/status', {
        cache: 'no-store',
      });
      if (res.ok) {
        const data = (await res.json()) as AuthStatusResponse;
        setRequiresSetup(Boolean(data.requiresSetup));
        if (typeof data.sessionVersion === 'number') {
          setSessionVersion(data.sessionVersion);
        }
      }
    } catch {
      setErrorMsg('Impossible de joindre le serveur de sécurité.');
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
    setActiveSessionsCount(0);
    setSessions([]);
    setPasswordInput('');
    setConfirmPasswordInput('');
    if (reason) {
      setNoticeMsg(reason);
    }
  }, []);

  const refreshSessions = useCallback(async () => {
    const current = tokenRef.current;
    if (!current) return;
    try {
      const res = await fetch('/api/studio-auth/sessions', {
        cache: 'no-store',
        headers: { Authorization: `Bearer ${current}` },
      });
      if (res.status === 401) {
        clearAuthLocal('Votre session a été déconnectée par le propriétaire.');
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

  // Real-time WebSocket revocation listener + 6s verification fallback
  useEffect(() => {
    if (!token) return;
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
          activeSessionsCount?: number;
          sessionVersion?: number;
        };
        if (msg.type === 'auth:revoked') {
          clearAuthLocal(
            msg.reason || 'Votre session a été déconnectée par le propriétaire.'
          );
        } else if (msg.type === 'auth:ok') {
          if (typeof msg.activeSessionsCount === 'number') {
            setActiveSessionsCount(msg.activeSessionsCount);
          }
          if (typeof msg.sessionVersion === 'number') {
            setSessionVersion(msg.sessionVersion);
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
          clearAuthLocal('Votre session a été déconnectée par le propriétaire.');
          return;
        }
        if (res.ok) {
          const data = (await res.json()) as {
            activeSessionsCount?: number;
            sessionVersion?: number;
          };
          if (typeof data.activeSessionsCount === 'number') {
            setActiveSessionsCount(data.activeSessionsCount);
          }
          if (typeof data.sessionVersion === 'number') {
            setSessionVersion(data.sessionVersion);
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

    const cleanEmail = emailInput.trim().toLowerCase();
    const cleanPass = passwordInput.trim();

    if (!cleanEmail || !cleanPass) {
      setErrorMsg('Renseignez votre adresse e-mail et votre mot de passe.');
      return;
    }

    if (requiresSetup) {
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
      const endpoint = requiresSetup
        ? '/api/studio-auth/claim'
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
        ownerEmail?: string;
        sessionVersion?: number;
        activeSessionsCount?: number;
        error?: string;
      };
      if (!res.ok || !data.ok || !data.token) {
        setErrorMsg(
          data.error ||
            'Accès refusé. Cet appareil n’est pas autorisé à gérer le studio.'
        );
        if (res.status === 409) {
          void loadStatus();
        }
        return;
      }
      setRequiresSetup(false);
      setToken(data.token);
      setOwnerEmail(data.ownerEmail || cleanEmail);
      setSessionVersion(data.sessionVersion || 1);
      setActiveSessionsCount(data.activeSessionsCount || 1);
      setPasswordInput('');
      setConfirmPasswordInput('');
    } catch {
      setErrorMsg('Erreur réseau lors de la vérification.');
    } finally {
      setSubmitting(false);
    }
  };

  const revokeAllOtherDevices = useCallback(async (): Promise<boolean> => {
    const current = tokenRef.current;
    if (!current) return false;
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
          if (revokeEveryone) {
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
          : 'Régie verrouillée.'
      );
      void loadStatus();
    },
    [clearAuthLocal, loadStatus]
  );

  useEffect(() => {
    if (token) {
      void refreshSessions();
    }
  }, [token, refreshSessions]);

  if (token) {
    return (
      <StudioOwnerAuthContext.Provider
        value={{
          token,
          ownerEmail,
          sessionVersion,
          activeSessionsCount,
          sessions,
          refreshSessions,
          revokeAllOtherDevices,
          lockNow,
        }}
      >
        {children}
      </StudioOwnerAuthContext.Provider>
    );
  }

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
              Accès privé propriétaire — Licence requise
            </p>
          </div>
        </div>

        <div className="mt-5 rounded-lg border border-[#F59E0B]/30 bg-[#78350F]/20 px-3.5 py-2.5 text-xs leading-relaxed text-[#FDE68A]">
          <div className="flex items-center gap-1.5 font-semibold text-[#FBBF24]">
            <Lock className="h-3.5 w-3.5 shrink-0" />
            <span>Gestion de la régie verrouillée</span>
          </div>
          <p className="mt-1 text-[#FEF3C7]/90">
            Tous les autres téléphones et PC sont déconnectés. Seul le compte
            propriétaire peut ouvrir et gérer ce logiciel pendant la phase de
            conception et d’essais (revente avec licence).
          </p>
        </div>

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
                  Première activation : définissez votre mot de passe privé
                </span>
              ) : (
                <span>Connectez-vous avec votre e-mail propriétaire</span>
              )}
            </div>

            <div>
              <label
                htmlFor="owner-email"
                className="block text-[11px] font-medium text-[#94A3B8] mb-1"
              >
                Adresse e-mail propriétaire
              </label>
              <input
                id="owner-email"
                type="email"
                autoComplete="email"
                required
                value={emailInput}
                onChange={(e) => setEmailInput(e.target.value)}
                placeholder="votre@email.com"
                className="w-full rounded-lg border border-[#2C333F] bg-[#0D0F12] px-3 py-2.5 text-sm text-white placeholder-[#475569] focus:border-[#3B82F6] focus:outline-none"
              />
            </div>

            <div>
              <label
                htmlFor="owner-password"
                className="block text-[11px] font-medium text-[#94A3B8] mb-1"
              >
                {requiresSetup
                  ? 'Créer un mot de passe privé (8 caractères min.)'
                  : 'Mot de passe propriétaire'}
              </label>
              <input
                id="owner-password"
                type="password"
                autoComplete={requiresSetup ? 'new-password' : 'current-password'}
                required
                minLength={requiresSetup ? 8 : 1}
                value={passwordInput}
                onChange={(e) => setPasswordInput(e.target.value)}
                placeholder="••••••••"
                className="w-full rounded-lg border border-[#2C333F] bg-[#0D0F12] px-3 py-2.5 text-sm text-white placeholder-[#475569] focus:border-[#3B82F6] focus:outline-none"
              />
            </div>

            {requiresSetup && (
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

            <button
              type="submit"
              disabled={submitting}
              className="flex w-full items-center justify-center gap-2 rounded-lg bg-[#2563EB] px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-[#1D4ED8] disabled:opacity-60"
            >
              {requiresSetup ? (
                <>
                  <KeyRound className="h-4 w-4" />
                  <span>
                    {submitting
                      ? 'Activation…'
                      : 'Activer et ouvrir mon studio'}
                  </span>
                </>
              ) : (
                <>
                  <LogOut className="h-4 w-4 rotate-180" />
                  <span>
                    {submitting
                      ? 'Vérification…'
                      : 'Déverrouiller ma régie'}
                  </span>
                </>
              )}
            </button>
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
