import React, { useState } from 'react';
import {
  CheckCircle2,
  Download,
  FileText,
  Mail,
  ShieldCheck,
  X,
} from 'lucide-react';
import {
  CONTACT_EMAIL,
  LICENSE_PLAIN_TEXT,
  LICENSE_SECTIONS,
  LICENSE_UPDATED_AT,
  LICENSE_VERSION,
  SavedLicenseAcceptance,
  loadLicenseAcceptance,
  saveLicenseAcceptance,
} from '../data/licenseText';

interface LicenseModalProps {
  onClose: () => void;
  onAccepted?: (record: SavedLicenseAcceptance) => void;
}

export const LicenseModal: React.FC<LicenseModalProps> = ({
  onClose,
  onAccepted,
}) => {
  const [acceptance, setAcceptance] = useState<SavedLicenseAcceptance | null>(
    () => loadLicenseAcceptance()
  );

  const handleAccept = () => {
    const record = saveLicenseAcceptance();
    setAcceptance(record);
    onAccepted?.(record);
  };

  const handleDownload = () => {
    const blob = new Blob([LICENSE_PLAIN_TEXT], {
      type: 'text/plain;charset=utf-8',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `JT STUDIO 2026-Licence-v${LICENSE_VERSION}.txt`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  };

  const formattedDate = acceptance
    ? new Date(acceptance.acceptedAt).toLocaleDateString('fr-FR', {
        day: '2-digit',
        month: 'long',
        year: 'numeric',
      })
    : null;

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/75 backdrop-blur-sm sm:items-center sm:p-4">
      <div className="flex max-h-[92vh] w-full max-w-2xl flex-col overflow-hidden rounded-t-2xl border border-[#262B34] bg-[#13161B] text-[#F1F5F9] sm:rounded-xl">
        <div className="flex items-center justify-between gap-4 border-b border-[#232830] px-5 py-4">
          <div className="flex items-center gap-2.5 min-w-0">
            <FileText className="h-4 w-4 text-[#60A5FA] shrink-0" />
            <div className="min-w-0">
              <h2 className="font-[Manrope] text-base font-semibold text-white truncate">
                Licence d’utilisation — JT STUDIO 2026
              </h2>
              <p className="font-mono text-[11px] text-[#94A3B8]">
                CLUF / EULA · v{LICENSE_VERSION} · Mise à jour : {LICENSE_UPDATED_AT}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-md text-[#94A3B8] hover:bg-[#232830] hover:text-white"
            aria-label="Fermer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Status banner */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#232830] bg-[#101318] px-5 py-2.5 text-xs">
          {acceptance ? (
            <span className="flex items-center gap-1.5 font-medium text-[#4ADE80]">
              <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
              <span>
                Acceptée (v{acceptance.version}) le {formattedDate}
              </span>
            </span>
          ) : (
            <span className="flex items-center gap-1.5 text-[#CBD5E1]">
              <ShieldCheck className="h-3.5 w-3.5 text-[#60A5FA] shrink-0" />
              <span>
                Windows (.exe), Android (.apk / .aab), iOS (.ipa) et Web
              </span>
            </span>
          )}
          <button
            type="button"
            onClick={handleDownload}
            className="flex items-center gap-1.5 rounded-md border border-[#2C333F] bg-[#181C22] px-2.5 py-1 text-[11px] font-medium text-[#E2E8F0] hover:border-[#3B82F6] hover:text-white"
          >
            <Download className="h-3 w-3" />
            <span>Télécharger (.txt)</span>
          </button>
        </div>

        {/* License clauses */}
        <div className="flex-1 overflow-y-auto px-5 py-4 space-y-4">
          {LICENSE_SECTIONS.map((section) => (
            <div key={section.title} className="space-y-1">
              <h3 className="text-xs font-semibold text-white">
                {section.title}
              </h3>
              <p className="text-xs leading-relaxed text-[#CBD5E1]">
                {section.body}
              </p>
            </div>
          ))}
          <div className="rounded-lg border border-[#262B34] bg-[#181C22] p-3 text-[11px] leading-relaxed text-[#94A3B8]">
            Le fichier complet <code className="font-mono text-[#E2E8F0]">LICENSE.md</code> est
            inclus dans le dépôt et automatiquement intégré à l’installateur Windows (.exe),
            ainsi que les configurations de compilation <code className="font-mono text-[#E2E8F0]">electron-builder.yml</code>,{' '}
            <code className="font-mono text-[#E2E8F0]">capacitor.config.json</code> et{' '}
            <code className="font-mono text-[#E2E8F0]">.github/workflows/build-native.yml</code>.
          </div>
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[#3B82F6]/30 bg-[#131C2B] p-3 text-xs">
            <span className="text-[#CBD5E1]">
              Contact officiel pour toute question, licence ou support :
            </span>
            <a
              href={`mailto:${CONTACT_EMAIL}?subject=Contact%20JT STUDIO 2026`}
              className="flex items-center gap-1.5 font-mono font-semibold text-[#60A5FA] hover:underline"
            >
              <Mail className="h-3.5 w-3.5" />
              <span>{CONTACT_EMAIL}</span>
            </a>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-end gap-2 border-t border-[#232830] px-5 py-3">
          {!acceptance && (
            <button
              type="button"
              onClick={handleAccept}
              className="flex min-h-[38px] items-center gap-1.5 rounded-lg bg-[#16A34A] px-4 py-2 text-xs font-semibold text-white hover:bg-[#15803D]"
            >
              <CheckCircle2 className="h-3.5 w-3.5" />
              <span>J’accepte la licence</span>
            </button>
          )}
          <button
            type="button"
            onClick={onClose}
            className="min-h-[38px] rounded-lg bg-[#3B82F6] px-5 py-2 text-xs font-medium text-white hover:bg-[#2563EB]"
          >
            Fermer
          </button>
        </div>
      </div>
    </div>
  );
};
