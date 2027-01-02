import React, { useEffect, useMemo, useState } from 'react';
import {
  Camera,
  Check,
  Copy,
  KeyRound,
  Lock,
  Monitor,
  Power,
  Radio,
  RefreshCw,
  Search,
  ShieldCheck,
  Smartphone,
  Trash2,
  Tv,
  UserCheck,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import { useStudioOwnerAuth } from './StudioOwnerGate';

interface UserManagementModalProps {
  radioRoomId: string;
  tvRoomId: string;
  camRoomId: string;
  onNotify: (msg: string, type?: 'success' | 'error' | 'info') => void;
  onClose: () => void;
}

function formatRelativeTime(ts: number): string {
  const diffSec = Math.max(0, Math.floor((Date.now() - ts) / 1000));
  if (diffSec < 60) return 'À l’instant';
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `Il y a ${diffMin} min`;
  const diffH = Math.floor(diffMin / 60);
  if (diffH < 24) return `Il y a ${diffH} h`;
  const d = new Date(ts);
  return d.toLocaleDateString('fr-FR', { day: '2-digit', month: 'short' });
}

function buildPublicUrl(param: 'radio' | 'tv' | 'cam', roomId: string): string {
  const u = new URL(window.location.href);
  u.search = '';
  u.hash = '';
  u.searchParams.set(param, roomId);
  return u.toString();
}

export const UserManagementModal: React.FC<UserManagementModalProps> = ({
  radioRoomId,
  tvRoomId,
  camRoomId,
  onNotify,
  onClose,
}) => {
  const auth = useStudioOwnerAuth();
  const [activeTab, setActiveTab] = useState<'users' | 'devices' | 'public'>('users');
  const [searchQuery, setSearchQuery] = useState('');
  const [busy, setBusy] = useState(false);

  // Add user form
  const [emailInput, setEmailInput] = useState('');
  const [labelInput, setLabelInput] = useState('');
  const [passcodeInput, setPasscodeInput] = useState('');

  // Inline reset password state
  const [resetTargetEmail, setResetTargetEmail] = useState<string | null>(null);
  const [resetPasscode, setResetPasscode] = useState('');

  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  useEffect(() => {
    if (auth.isPrimaryAdmin) {
      void auth.refreshMembers();
      void auth.refreshSessions();
    } else {
      onClose();
    }
  }, [auth.isPrimaryAdmin, auth.refreshMembers, auth.refreshSessions, onClose]);

  const filteredMembers = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return auth.members;
    return auth.members.filter(
      (m) =>
        m.email.toLowerCase().includes(q) ||
        (m.label && m.label.toLowerCase().includes(q))
    );
  }, [auth.members, searchQuery]);

  const onlineMembersCount = useMemo(
    () => auth.members.filter((m) => m.activeSessions > 0).length,
    [auth.members]
  );

  const publicLinks = useMemo(
    () => [
      {
        key: 'radio' as const,
        title: 'Radio en direct 24h/24',
        desc: 'Écoute publique sur téléphone et PC (fonctionne écran verrouillé). Aucun accès à la régie.',
        url: buildPublicUrl('radio', radioRoomId),
        icon: Radio,
        accent: 'text-[#38BDF8]',
      },
      {
        key: 'tv' as const,
        title: 'Chaîne TV en direct 24h/24',
        desc: 'Visionnage public du direct TV et du programme vidéo. Aucun accès à la régie.',
        url: buildPublicUrl('tv', tvRoomId),
        icon: Tv,
        accent: 'text-[#4ADE80]',
      },
      {
        key: 'cam' as const,
        title: 'Caméra mobile / PC distante',
        desc: 'Permet à un téléphone ou PC d’envoyer son image vers vos sources caméra, sans gérer la régie.',
        url: buildPublicUrl('cam', camRoomId),
        icon: Camera,
        accent: 'text-[#FBBF24]',
      },
    ],
    [radioRoomId, tvRoomId, camRoomId]
  );

  const handleCopy = async (key: string, value: string) => {
    try {
      await navigator.clipboard.writeText(value);
      setCopiedKey(key);
      onNotify('Lien copié dans le presse-papiers', 'success');
      window.setTimeout(() => {
        setCopiedKey((cur) => (cur === key ? null : cur));
      }, 1800);
    } catch {
      onNotify('Impossible de copier automatiquement ce lien', 'error');
    }
  };

  const handleAddUser = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanEmail = emailInput.trim().toLowerCase();
    if (!cleanEmail) return;
    setBusy(true);
    const res = await auth.grantMemberAccess(
      cleanEmail,
      labelInput,
      passcodeInput
    );
    setBusy(false);
    if (res.ok) {
      setEmailInput('');
      setLabelInput('');
      setPasscodeInput('');
      onNotify(`Accès accordé à ${cleanEmail}`, 'success');
    } else {
      onNotify(res.error || 'Impossible d’ajouter cet utilisateur', 'error');
    }
  };

  const handleResetPasswordSubmit = async (email: string) => {
    if (resetPasscode.trim().length < 8) {
      onNotify('Le nouveau mot de passe doit contenir au moins 8 caractères.', 'error');
      return;
    }
    setBusy(true);
    const res = await auth.resetMemberPassword(email, resetPasscode);
    setBusy(false);
    if (res.ok) {
      setResetTargetEmail(null);
      setResetPasscode('');
      onNotify(`Mot de passe mis à jour et sessions réinitialisées : ${email}`, 'success');
    } else {
      onNotify(res.error || 'Échec de la réinitialisation', 'error');
    }
  };

  if (!auth.isPrimaryAdmin) {
    return null;
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-3 sm:p-5 backdrop-blur-xs">
      <div className="flex max-h-[90vh] w-full max-w-3xl flex-col overflow-hidden rounded-xl border border-[#2C333F] bg-[#13161B] shadow-2xl">
        {/* Header */}
        <div className="flex items-center justify-between gap-3 border-b border-[#232830] bg-[#101318] px-5 py-3.5">
          <div className="flex items-center gap-3 min-w-0">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-[#3B82F6]/40 bg-[#1D4ED8]/15 text-[#60A5FA]">
              <Users className="h-5 w-5" />
            </div>
            <div className="min-w-0">
              <h2 className="font-[Manrope] text-base font-bold text-white truncate">
                Gestion des utilisateurs & accès
              </h2>
              <p className="text-[11px] text-[#94A3B8] truncate">
                Administrateur principal :{' '}
                <span className="font-medium text-[#E2E8F0]">
                  {auth.primaryAdminEmail || 'josuetsheleka@gmail.com'}
                </span>
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            {auth.isPrimaryAdmin && (
              <button
                type="button"
                onClick={() => {
                  void auth.refreshMembers();
                  void auth.refreshSessions();
                }}
                className="flex h-8 w-8 items-center justify-center rounded-lg border border-[#2C333F] bg-[#1A1E24] text-[#94A3B8] hover:text-white"
                title="Actualiser"
                aria-label="Actualiser"
              >
                <RefreshCw className="h-3.5 w-3.5" />
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              className="flex h-8 w-8 items-center justify-center rounded-lg border border-[#2C333F] bg-[#1A1E24] text-[#94A3B8] hover:text-white"
              aria-label="Fermer"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Non-admin safety guard */}
        {!auth.isPrimaryAdmin ? (
          <div className="p-6 text-center space-y-4">
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full border border-[#F59E0B]/40 bg-[#78350F]/20 text-[#FBBF24]">
              <Lock className="h-6 w-6" />
            </div>
            <div>
              <h3 className="text-sm font-semibold text-white">
                Accès réservé à l’administrateur principal
              </h3>
              <p className="mt-1 text-xs text-[#94A3B8]">
                Votre compte ({auth.ownerEmail}) dispose d’un accès autorisé à la
                régie, mais seul l’administrateur principal peut ajouter,
                suspendre ou déconnecter d’autres utilisateurs.
              </p>
            </div>
            <button
              type="button"
              onClick={() => {
                onClose();
                void auth.lockNow(false);
              }}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#7F1D1D]/60 bg-[#450A0A]/40 px-4 py-2 text-xs font-semibold text-[#FCA5A5] hover:bg-[#7F1D1D]/50"
            >
              <Power className="h-3.5 w-3.5" />
              <span>Se déconnecter de cet appareil</span>
            </button>
          </div>
        ) : (
          <>
            {/* Summary Strip */}
            <div className="grid grid-cols-3 gap-2.5 border-b border-[#232830] bg-[#0F1216] px-5 py-3">
              <div className="rounded-lg border border-[#232830] bg-[#13161B] px-3 py-2">
                <p className="text-[10px] font-medium uppercase tracking-wide text-[#64748B]">
                  Comptes autorisés
                </p>
                <p className="mt-0.5 font-mono text-lg font-bold text-white tabular-nums">
                  {auth.members.length + 1}
                </p>
              </div>
              <div className="rounded-lg border border-[#232830] bg-[#13161B] px-3 py-2">
                <p className="text-[10px] font-medium uppercase tracking-wide text-[#64748B]">
                  Appareils en ligne
                </p>
                <p className="mt-0.5 font-mono text-lg font-bold text-[#4ADE80] tabular-nums">
                  {auth.sessions.length || auth.activeSessionsCount}
                </p>
              </div>
              <div className="rounded-lg border border-[#232830] bg-[#13161B] px-3 py-2">
                <p className="text-[10px] font-medium uppercase tracking-wide text-[#64748B]">
                  Collaborateurs actifs
                </p>
                <p className="mt-0.5 font-mono text-lg font-bold text-[#60A5FA] tabular-nums">
                  {onlineMembersCount} / {auth.members.length}
                </p>
              </div>
            </div>

            {/* Tabs */}
            <div className="flex items-center gap-1 border-b border-[#232830] bg-[#13161B] px-5 pt-2">
              <button
                type="button"
                onClick={() => {
                  setActiveTab('users');
                  void auth.refreshMembers();
                }}
                className={`border-b-2 px-3 py-2 text-xs font-semibold transition-colors ${
                  activeTab === 'users'
                    ? 'border-[#3B82F6] text-white'
                    : 'border-transparent text-[#94A3B8] hover:text-white'
                }`}
              >
                Utilisateurs & accès
              </button>
              <button
                type="button"
                onClick={() => {
                  setActiveTab('devices');
                  void auth.refreshSessions();
                }}
                className={`border-b-2 px-3 py-2 text-xs font-semibold transition-colors ${
                  activeTab === 'devices'
                    ? 'border-[#3B82F6] text-white'
                    : 'border-transparent text-[#94A3B8] hover:text-white'
                }`}
              >
                Appareils connectés ({auth.sessions.length || auth.activeSessionsCount})
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('public')}
                className={`border-b-2 px-3 py-2 text-xs font-semibold transition-colors ${
                  activeTab === 'public'
                    ? 'border-[#3B82F6] text-white'
                    : 'border-transparent text-[#94A3B8] hover:text-white'
                }`}
              >
                Accès publics (Radio / TV / Cam)
              </button>
            </div>

            {/* Tab Content */}
            <div className="flex-1 overflow-y-auto p-5 space-y-4">
              {activeTab === 'users' && (
                <>
                  {/* Add User Form */}
                  <form
                    onSubmit={handleAddUser}
                    className="rounded-xl border border-[#2C333F] bg-[#0D0F12] p-4 space-y-3"
                  >
                    <div className="flex items-center gap-2 text-xs font-semibold text-[#93C5FD]">
                      <UserPlus className="h-4 w-4" />
                      <span>Autoriser un nouvel utilisateur</span>
                    </div>
                    <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
                      <input
                        type="email"
                        required
                        value={emailInput}
                        onChange={(e) => setEmailInput(e.target.value)}
                        placeholder="adresse@gmail.com"
                        className="rounded-lg border border-[#2C333F] bg-[#13161B] px-3 py-2 text-xs text-white placeholder-[#475569] focus:border-[#3B82F6] focus:outline-none"
                      />
                      <input
                        type="text"
                        value={labelInput}
                        onChange={(e) => setLabelInput(e.target.value)}
                        placeholder="Nom / Poste (ex: Régie son)"
                        className="rounded-lg border border-[#2C333F] bg-[#13161B] px-3 py-2 text-xs text-white placeholder-[#475569] focus:border-[#3B82F6] focus:outline-none"
                      />
                      <input
                        type="password"
                        minLength={8}
                        value={passcodeInput}
                        onChange={(e) => setPasscodeInput(e.target.value)}
                        placeholder="Mot de passe initial (optionnel)"
                        className="rounded-lg border border-[#2C333F] bg-[#13161B] px-3 py-2 text-xs text-white placeholder-[#475569] focus:border-[#3B82F6] focus:outline-none"
                      />
                    </div>
                    <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                      <p className="text-[11px] text-[#64748B]">
                        Si le mot de passe est laissé vide, l’utilisateur créera
                        son propre mot de passe (8 car. min.) lors de sa première
                        connexion.
                      </p>
                      <button
                        type="submit"
                        disabled={busy}
                        className="inline-flex shrink-0 items-center justify-center gap-1.5 rounded-lg bg-[#2563EB] px-4 py-2 text-xs font-semibold text-white hover:bg-[#1D4ED8] disabled:opacity-60"
                      >
                        <UserPlus className="h-3.5 w-3.5" />
                        <span>{busy ? 'Ajout…' : 'Donner accès'}</span>
                      </button>
                    </div>
                  </form>

                  {/* Protected Primary Admin Row */}
                  <div className="flex items-center justify-between gap-3 rounded-xl border border-[#3B82F6]/35 bg-[#1E3A8A]/15 px-4 py-3">
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-[#2563EB]/25 text-[#60A5FA]">
                        <ShieldCheck className="h-5 w-5" />
                      </div>
                      <div className="min-w-0">
                        <p className="truncate text-xs font-bold text-white">
                          {auth.primaryAdminEmail || 'josuetsheleka@gmail.com'}
                        </p>
                        <p className="text-[11px] text-[#93C5FD]">
                          Administrateur principal · Accès complet et permanent
                        </p>
                      </div>
                    </div>
                    <span className="inline-flex shrink-0 items-center gap-1 rounded-md border border-[#3B82F6]/40 bg-[#1D4ED8]/25 px-2 py-1 text-[10px] font-semibold text-[#BFDBFE]">
                      <Lock className="h-3 w-3" />
                      <span>Protégé</span>
                    </span>
                  </div>

                  {/* Search */}
                  {auth.members.length > 0 && (
                    <div className="relative">
                      <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#64748B]" />
                      <input
                        type="text"
                        value={searchQuery}
                        onChange={(e) => setSearchQuery(e.target.value)}
                        placeholder="Rechercher un utilisateur par nom ou e-mail…"
                        className="w-full rounded-lg border border-[#2C333F] bg-[#0D0F12] py-2 pl-9 pr-3 text-xs text-white placeholder-[#475569] focus:border-[#3B82F6] focus:outline-none"
                      />
                    </div>
                  )}

                  {/* Members List */}
                  {filteredMembers.length === 0 ? (
                    <div className="rounded-xl border border-dashed border-[#2C333F] bg-[#0D0F12]/60 px-4 py-8 text-center text-xs text-[#64748B]">
                      {auth.members.length === 0
                        ? 'Aucun autre utilisateur autorisé pour le moment. Utilisez le formulaire ci-dessus pour accorder un accès.'
                        : 'Aucun utilisateur ne correspond à votre recherche.'}
                    </div>
                  ) : (
                    <div className="space-y-2">
                      {filteredMembers.map((m) => (
                        <div
                          key={m.email}
                          className="rounded-xl border border-[#232830] bg-[#0D0F12] p-3.5 space-y-2.5"
                        >
                          <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                            <div className="min-w-0">
                              <div className="flex flex-wrap items-center gap-2">
                                <p className="truncate text-xs font-semibold text-white">
                                  {m.label || m.email}
                                </p>
                                <span
                                  className={`rounded px-1.5 py-0.5 text-[10px] font-semibold ${
                                    m.active
                                      ? 'bg-[#14532D]/50 text-[#86EFAC]'
                                      : 'bg-[#7F1D1D]/50 text-[#FCA5A5]'
                                  }`}
                                >
                                  {m.active ? 'Autorisé' : 'Suspendu'}
                                </span>
                                {m.activeSessions > 0 && (
                                  <span className="rounded bg-[#78350F]/60 px-1.5 py-0.5 text-[10px] font-semibold text-[#FCD34D]">
                                    En ligne · {m.activeSessions}
                                  </span>
                                )}
                                {!m.hasPassword && (
                                  <span className="rounded bg-[#1E293B] px-1.5 py-0.5 text-[10px] text-[#94A3B8]">
                                    Mot de passe à définir
                                  </span>
                                )}
                              </div>
                              <p className="mt-0.5 truncate text-[11px] text-[#94A3B8]">
                                {m.email} · Ajouté le{' '}
                                {new Date(m.addedAt).toLocaleDateString('fr-FR')}
                              </p>
                            </div>

                            <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                              <button
                                type="button"
                                disabled={busy}
                                onClick={async () => {
                                  setBusy(true);
                                  const r = await auth.disconnectMember(
                                    m.email,
                                    false
                                  );
                                  setBusy(false);
                                  if (r.ok) {
                                    onNotify(
                                      `Sessions déconnectées : ${m.email}`,
                                      'success'
                                    );
                                  } else {
                                    onNotify(r.error || 'Erreur', 'error');
                                  }
                                }}
                                className="inline-flex items-center gap-1 rounded-md border border-[#D97706]/40 bg-[#78350F]/25 px-2.5 py-1.5 text-[11px] font-semibold text-[#FCD34D] hover:bg-[#78350F]/45 disabled:opacity-50"
                              >
                                <Power className="h-3 w-3" />
                                <span>Déconnecter</span>
                              </button>
                              <button
                                type="button"
                                disabled={busy}
                                onClick={() => {
                                  setResetTargetEmail((cur) =>
                                    cur === m.email ? null : m.email
                                  );
                                  setResetPasscode('');
                                }}
                                className="inline-flex items-center gap-1 rounded-md border border-[#2C333F] bg-[#1A1E24] px-2.5 py-1.5 text-[11px] font-medium text-[#CBD5E1] hover:text-white disabled:opacity-50"
                                title="Définir un nouveau mot de passe"
                              >
                                <KeyRound className="h-3 w-3" />
                                <span>Mot de passe</span>
                              </button>
                              <button
                                type="button"
                                disabled={busy}
                                onClick={async () => {
                                  setBusy(true);
                                  const r = await auth.setMemberActive(
                                    m.email,
                                    !m.active
                                  );
                                  setBusy(false);
                                  if (r.ok) {
                                    onNotify(
                                      m.active
                                        ? `Accès suspendu : ${m.email}`
                                        : `Accès réactivé : ${m.email}`,
                                      'success'
                                    );
                                  } else {
                                    onNotify(r.error || 'Erreur', 'error');
                                  }
                                }}
                                className="inline-flex items-center gap-1 rounded-md border border-[#2C333F] bg-[#1A1E24] px-2.5 py-1.5 text-[11px] font-medium text-[#E2E8F0] hover:bg-[#232830] disabled:opacity-50"
                              >
                                <UserCheck className="h-3 w-3" />
                                <span>
                                  {m.active ? 'Suspendre' : 'Réactiver'}
                                </span>
                              </button>
                              <button
                                type="button"
                                disabled={busy}
                                onClick={async () => {
                                  setBusy(true);
                                  const r = await auth.removeMember(m.email);
                                  setBusy(false);
                                  if (r.ok) {
                                    onNotify(
                                      `Accès retiré et déconnecté : ${m.email}`,
                                      'success'
                                    );
                                  } else {
                                    onNotify(r.error || 'Erreur', 'error');
                                  }
                                }}
                                className="inline-flex items-center justify-center rounded-md border border-[#7F1D1D]/50 bg-[#450A0A]/30 p-1.5 text-[#FCA5A5] hover:bg-[#7F1D1D]/50 disabled:opacity-50"
                                title="Retirer définitivement l’accès"
                                aria-label="Retirer définitivement l’accès"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </button>
                            </div>
                          </div>

                          {resetTargetEmail === m.email && (
                            <div className="flex flex-col gap-2 border-t border-[#232830] pt-2.5 sm:flex-row sm:items-center">
                              <input
                                type="password"
                                minLength={8}
                                value={resetPasscode}
                                onChange={(e) => setResetPasscode(e.target.value)}
                                placeholder="Nouveau mot de passe (8 caractères min.)"
                                className="flex-1 rounded-md border border-[#2C333F] bg-[#13161B] px-2.5 py-1.5 text-xs text-white placeholder-[#475569] focus:border-[#3B82F6] focus:outline-none"
                              />
                              <div className="flex items-center gap-1.5">
                                <button
                                  type="button"
                                  disabled={busy}
                                  onClick={() => handleResetPasswordSubmit(m.email)}
                                  className="rounded-md bg-[#2563EB] px-3 py-1.5 text-[11px] font-semibold text-white hover:bg-[#1D4ED8] disabled:opacity-50"
                                >
                                  Enregistrer
                                </button>
                                <button
                                  type="button"
                                  onClick={() => {
                                    setResetTargetEmail(null);
                                    setResetPasscode('');
                                  }}
                                  className="rounded-md border border-[#2C333F] px-2.5 py-1.5 text-[11px] text-[#94A3B8] hover:text-white"
                                >
                                  Annuler
                                </button>
                              </div>
                            </div>
                          )}
                        </div>
                      ))}
                    </div>
                  )}
                </>
              )}

              {activeTab === 'devices' && (
                <div className="space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="text-xs text-[#94A3B8]">
                      Toutes les sessions actuellement connectées à la régie.
                    </p>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={async () => {
                        setBusy(true);
                        const ok = await auth.revokeAllOtherDevices();
                        setBusy(false);
                        if (ok) {
                          void auth.refreshSessions();
                          void auth.refreshMembers();
                          onNotify(
                            'Tous les autres téléphones et PC ont été déconnectés',
                            'success'
                          );
                        } else {
                          onNotify(
                            'Impossible de déconnecter les autres appareils',
                            'error'
                          );
                        }
                      }}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-[#D97706] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#B45309] disabled:opacity-50"
                    >
                      <ShieldCheck className="h-3.5 w-3.5" />
                      <span>Déconnecter tous les autres</span>
                    </button>
                  </div>

                  <div className="space-y-2">
                    {auth.sessions.length === 0 ? (
                      <div className="rounded-xl border border-[#232830] bg-[#0D0F12] px-4 py-6 text-center text-xs text-[#94A3B8]">
                        Cet appareil uniquement est connecté.
                      </div>
                    ) : (
                      auth.sessions.map((s) => {
                        const isMobile = /iPhone|iPad|Android/i.test(
                          s.deviceLabel
                        );
                        const DevIcon = isMobile ? Smartphone : Monitor;
                        return (
                          <div
                            key={s.id}
                            className="flex items-center justify-between gap-3 rounded-xl border border-[#232830] bg-[#0D0F12] px-4 py-3"
                          >
                            <div className="flex items-center gap-3 min-w-0">
                              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-[#232830] bg-[#13161B] text-[#CBD5E1]">
                                <DevIcon className="h-4 w-4" />
                              </div>
                              <div className="min-w-0">
                                <div className="flex flex-wrap items-center gap-2">
                                  <p className="truncate text-xs font-semibold text-white">
                                    {s.deviceLabel}
                                  </p>
                                  <span
                                    className={`rounded px-1.5 py-0.5 text-[10px] font-semibold ${
                                      s.role === 'owner'
                                        ? 'bg-[#1D4ED8]/25 text-[#93C5FD]'
                                        : 'bg-[#14532D]/40 text-[#86EFAC]'
                                    }`}
                                  >
                                    {s.role === 'owner'
                                      ? 'Admin principal'
                                      : 'Autorisé'}
                                  </span>
                                  {s.current && (
                                    <span className="rounded bg-[#064E3B] px-1.5 py-0.5 text-[10px] font-semibold text-[#6EE7B7]">
                                      Cet appareil
                                    </span>
                                  )}
                                </div>
                                <p className="mt-0.5 truncate text-[11px] text-[#94A3B8]">
                                  {s.email} · Actif{' '}
                                  {formatRelativeTime(s.lastSeenAt)}
                                </p>
                              </div>
                            </div>

                            {!s.current && (
                              <button
                                type="button"
                                disabled={busy}
                                onClick={async () => {
                                  setBusy(true);
                                  const ok = await auth.revokeSessionById(s.id);
                                  setBusy(false);
                                  if (ok) {
                                    onNotify(
                                      `Appareil déconnecté : ${s.deviceLabel}`,
                                      'success'
                                    );
                                  }
                                }}
                                className="inline-flex shrink-0 items-center gap-1 rounded-md border border-[#7F1D1D]/60 bg-[#450A0A]/40 px-2.5 py-1.5 text-[11px] font-semibold text-[#FCA5A5] hover:bg-[#7F1D1D]/50 disabled:opacity-50"
                              >
                                <Power className="h-3 w-3" />
                                <span>Déconnecter</span>
                              </button>
                            )}
                          </div>
                        );
                      })
                    )}
                  </div>

                  <div className="flex flex-wrap items-center justify-end gap-2 border-t border-[#232830] pt-3">
                    <button
                      type="button"
                      onClick={() => {
                        onClose();
                        void auth.lockNow(false);
                      }}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-[#2C333F] bg-[#1A1E24] px-3 py-2 text-xs font-medium text-[#E2E8F0] hover:bg-[#232830]"
                    >
                      <Lock className="h-3.5 w-3.5" />
                      <span>Verrouiller cet appareil</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        onClose();
                        void auth.lockNow(true);
                      }}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-[#7F1D1D]/60 bg-[#450A0A]/40 px-3 py-2 text-xs font-semibold text-[#FCA5A5] hover:bg-[#7F1D1D]/50"
                    >
                      <Power className="h-3.5 w-3.5" />
                      <span>Tout déconnecter et verrouiller</span>
                    </button>
                  </div>
                </div>
              )}

              {activeTab === 'public' && (
                <div className="space-y-3">
                  <p className="text-xs leading-relaxed text-[#94A3B8]">
                    Ces liens restent accessibles à tous les téléphones et PC
                    sans compte et sans donner aucun accès à la gestion de la
                    régie.
                  </p>
                  {publicLinks.map((item) => {
                    const Icon = item.icon;
                    const isCopied = copiedKey === item.key;
                    return (
                      <div
                        key={item.key}
                        className="rounded-xl border border-[#232830] bg-[#0D0F12] p-3.5 space-y-2"
                      >
                        <div className="flex items-start justify-between gap-3">
                          <div className="flex items-start gap-2.5 min-w-0">
                            <Icon className={`mt-0.5 h-4 w-4 shrink-0 ${item.accent}`} />
                            <div className="min-w-0">
                              <p className="text-xs font-semibold text-white">
                                {item.title}
                              </p>
                              <p className="text-[11px] text-[#94A3B8]">
                                {item.desc}
                              </p>
                            </div>
                          </div>
                          <button
                            type="button"
                            onClick={() => handleCopy(item.key, item.url)}
                            className="inline-flex shrink-0 items-center gap-1 rounded-md border border-[#2C333F] bg-[#1A1E24] px-2.5 py-1.5 text-[11px] font-semibold text-[#E2E8F0] hover:bg-[#232830]"
                          >
                            {isCopied ? (
                              <>
                                <Check className="h-3 w-3 text-[#4ADE80]" />
                                <span>Copié</span>
                              </>
                            ) : (
                              <>
                                <Copy className="h-3 w-3" />
                                <span>Copier</span>
                              </>
                            )}
                          </button>
                        </div>
                        <p className="truncate rounded-md border border-[#1E242D] bg-[#13161B] px-2.5 py-1.5 font-mono text-[10px] text-[#94A3B8]">
                          {item.url}
                        </p>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </>
        )}
      </div>
    </div>
  );
};
