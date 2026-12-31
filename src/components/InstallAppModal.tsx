import React, { useEffect, useMemo, useState } from 'react';
import QRCode from 'qrcode';
import {
  Check,
  Copy,
  Download,
  ExternalLink,
  Laptop,
  Share,
  Smartphone,
  X,
} from 'lucide-react';

interface InstallAppModalProps {
  onClose: () => void;
  isInstallable: boolean;
  isIOS: boolean;
  isAndroid: boolean;
  isInIframe: boolean;
  onNativeInstall: () => Promise<boolean>;
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function triggerFileDownload(filename: string, content: string, mime: string) {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function buildHtmlLauncher(appUrl: string): string {
  const safeUrl = escapeHtml(appUrl);
  return `<!doctype html>
<html lang="fr">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <meta http-equiv="refresh" content="0; url=${safeUrl}" />
  <title>Lancer JT STUDIO 2026</title>
  <style>
    body {
      margin: 0;
      min-height: 100vh;
      display: flex;
      align-items: center;
      justify-content: center;
      background: #0d0f12;
      color: #f1f5f9;
      font-family: system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif;
      padding: 24px;
    }
    .card {
      max-width: 460px;
      width: 100%;
      background: #13161b;
      border: 1px solid #262b34;
      border-radius: 14px;
      padding: 28px;
    }
    h1 { margin: 0 0 8px; font-size: 20px; }
    p { margin: 0 0 18px; color: #94a3b8; font-size: 14px; line-height: 1.5; }
    a.btn {
      display: inline-block;
      background: #3b82f6;
      color: #fff;
      text-decoration: none;
      font-weight: 600;
      font-size: 14px;
      padding: 12px 18px;
      border-radius: 8px;
    }
    ol { margin: 18px 0 0; padding-left: 18px; color: #cbd5e1; font-size: 13px; line-height: 1.6; }
    code { color: #93c5fd; font-size: 12px; word-break: break-all; }
  </style>
</head>
<body>
  <div class="card">
    <h1>JT STUDIO 2026 — Lanceur d’essai</h1>
    <p>Ouverture automatique du studio de diffusion…</p>
    <a class="btn" href="${safeUrl}">Ouvrir JT STUDIO 2026</a>
    <ol>
      <li>Dans Chrome ou Edge, cliquez sur l’icône <strong>Installer</strong> dans la barre d’adresse pour créer l’application autonome.</li>
      <li>Sur Android (Chrome), ouvrez le menu <strong>⋮ → Installer l’application</strong>.</li>
      <li>Sur iPhone / iPad (Safari), appuyez sur <strong>Partager → Sur l’écran d’accueil</strong>.</li>
    </ol>
    <p style="margin-top:16px;margin-bottom:0;">URL directe : <code>${safeUrl}</code></p>
  </div>
</body>
</html>`;
}

export const InstallAppModal: React.FC<InstallAppModalProps> = ({
  onClose,
  isInstallable,
  isIOS,
  isAndroid,
  isInIframe,
  onNativeInstall,
}) => {
  const appUrl = useMemo(() => {
    try {
      return new URL('/', window.location.origin).toString();
    } catch {
      return window.location.href;
    }
  }, []);

  const [qrDataUrl, setQrDataUrl] = useState<string>('');
  const [copied, setCopied] = useState(false);
  const [installing, setInstalling] = useState(false);
  const [downloadedFile, setDownloadedFile] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    QRCode.toDataURL(appUrl, {
      width: 220,
      margin: 1,
      color: { dark: '#0D0F12', light: '#FFFFFF' },
    })
      .then((url) => {
        if (active) setQrDataUrl(url);
      })
      .catch(() => {
        if (active) setQrDataUrl('');
      });
    return () => {
      active = false;
    };
  }, [appUrl]);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(appUrl);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // ignore clipboard restrictions
    }
  };

  const handleInstallClick = async () => {
    setInstalling(true);
    try {
      const ok = await onNativeInstall();
      if (ok) onClose();
    } finally {
      setInstalling(false);
    }
  };

  const handleDownloadWindowsShortcut = () => {
    const content = `[InternetShortcut]\r\nURL=${appUrl}\r\nIconIndex=0\r\n`;
    triggerFileDownload(
      'JT STUDIO 2026.url',
      content,
      'application/internet-shortcut'
    );
    setDownloadedFile('JT STUDIO 2026.url');
  };

  const handleDownloadHtmlLauncher = () => {
    triggerFileDownload(
      'JT STUDIO 2026-Lanceur.html',
      buildHtmlLauncher(appUrl),
      'text/html;charset=utf-8'
    );
    setDownloadedFile('JT STUDIO 2026-Lanceur.html');
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-labelledby="install-app-title"
    >
      <div className="flex max-h-[90dvh] w-full max-w-xl flex-col overflow-hidden rounded-xl border border-[#262B34] bg-[#13161B] text-[#F1F5F9] shadow-2xl">
        <div className="flex items-center justify-between gap-4 border-b border-[#232830] px-5 py-4 shrink-0">
          <div>
            <h2
              id="install-app-title"
              className="font-[Manrope] text-base font-semibold text-white"
            >
              Télécharger &amp; installer JT STUDIO 2026
            </h2>
            <p className="text-xs text-[#94A3B8]">
              Application web installable (PWA) pour vos essais sur ordinateur,
              Android et iOS
            </p>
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

        <div className="flex-1 space-y-4 overflow-y-auto p-5">
          {/* 1. Native 1-click install or iframe notice */}
          {isInstallable ? (
            <div className="rounded-lg border border-[#3B82F6]/40 bg-[#3B82F6]/10 p-4">
              <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <div>
                  <p className="text-sm font-semibold text-white">
                    Installation directe prête
                  </p>
                  <p className="text-xs text-[#CBD5E1]">
                    Ajoutez JT STUDIO 2026 en fenêtre autonome avec accès hors ligne
                    et icône dédiée.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => void handleInstallClick()}
                  disabled={installing}
                  className="flex min-h-[40px] shrink-0 items-center justify-center gap-2 rounded-lg bg-[#3B82F6] px-4 text-xs font-semibold text-white transition-colors hover:bg-[#2563EB] disabled:opacity-60 whitespace-nowrap"
                >
                  <Download className="h-4 w-4" />
                  <span>{installing ? 'Installation…' : 'Installer maintenant'}</span>
                </button>
              </div>
            </div>
          ) : isInIframe ? (
            <div className="rounded-lg border border-amber-500/40 bg-amber-500/10 p-3.5 text-xs text-amber-100">
              <p className="font-semibold text-amber-200">
                Aperçu intégré détecté
              </p>
              <p className="mt-1 text-amber-100/90">
                Pour activer le bouton d’installation natif du navigateur,
                ouvrez JT STUDIO 2026 dans un onglet séparé ou téléchargez le lanceur
                ci-dessous.
              </p>
              <a
                href={appUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="mt-2.5 inline-flex min-h-[34px] items-center gap-1.5 rounded-md bg-amber-500/20 border border-amber-400/40 px-3 text-xs font-medium text-amber-100 hover:bg-amber-500/30"
              >
                <ExternalLink className="h-3.5 w-3.5" />
                <span>Ouvrir JT STUDIO 2026 dans un onglet</span>
              </a>
            </div>
          ) : null}

          {/* 2. Downloadable software packages (PC/Mac/Linux + Android APK Kit) */}
          <div className="space-y-3 rounded-lg border border-[#232830] bg-[#161A20] p-4">
            <div className="flex items-center gap-2 text-xs font-semibold text-white">
              <Laptop className="h-4 w-4 text-[#60A5FA]" />
              <span>Télécharger le logiciel &amp; le kit Android (.apk)</span>
            </div>

            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              <a
                href="/api/download/desktop-bundle"
                download="JT STUDIO 2026-Logiciel-v1.0.0.zip"
                onClick={() => setDownloadedFile('JT STUDIO 2026-Logiciel-v1.0.0.zip')}
                className="flex min-h-[48px] items-center justify-center gap-2 rounded-lg bg-[#2563EB] px-3 py-2 text-xs font-semibold text-white transition-colors hover:bg-[#1D4ED8]"
              >
                <Download className="h-4 w-4 shrink-0" />
                <span className="text-left leading-tight">
                  Pack Logiciel (.zip)
                  <span className="block text-[10px] font-normal text-blue-100">
                    PC / Mac / Linux + relais RTMP + .exe
                  </span>
                </span>
              </a>
              <a
                href="/api/download/android-apk-kit"
                download="JT STUDIO 2026-Android-APK-Kit-v1.0.0.zip"
                onClick={() =>
                  setDownloadedFile('JT STUDIO 2026-Android-APK-Kit-v1.0.0.zip')
                }
                className="flex min-h-[48px] items-center justify-center gap-2 rounded-lg bg-[#16A34A] px-3 py-2 text-xs font-semibold text-white transition-colors hover:bg-[#15803D]"
              >
                <Smartphone className="h-4 w-4 shrink-0" />
                <span className="text-left leading-tight">
                  Kit Android APK (.zip)
                  <span className="block text-[10px] font-normal text-green-100">
                    Capacitor + scripts .apk / .aab
                  </span>
                </span>
              </a>
            </div>

            <a
              href={`https://www.pwabuilder.com/reportcard?site=${encodeURIComponent(appUrl)}`}
              target="_blank"
              rel="noopener noreferrer"
              className="flex min-h-[40px] w-full items-center justify-center gap-2 rounded-lg border border-[#22C55E]/40 bg-[#22C55E]/10 px-3 py-2 text-xs font-semibold text-[#86EFAC] transition-colors hover:bg-[#22C55E]/20"
            >
              <ExternalLink className="h-3.5 w-3.5 shrink-0" />
              <span>Générer un .apk Android signé en ligne (PWABuilder)</span>
            </a>

            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              <button
                type="button"
                onClick={handleDownloadHtmlLauncher}
                className="flex min-h-[40px] items-center justify-center gap-2 rounded-lg border border-[#2C333F] bg-[#1E232B] px-3 py-2 text-xs font-medium text-white transition-colors hover:border-[#3B82F6]/60 hover:bg-[#232934]"
              >
                <Download className="h-3.5 w-3.5 text-[#60A5FA] shrink-0" />
                <span>Lanceur rapide (.html)</span>
              </button>
              <button
                type="button"
                onClick={handleDownloadWindowsShortcut}
                className="flex min-h-[40px] items-center justify-center gap-2 rounded-lg border border-[#2C333F] bg-[#1E232B] px-3 py-2 text-xs font-medium text-white transition-colors hover:border-[#3B82F6]/60 hover:bg-[#232934]"
              >
                <Download className="h-3.5 w-3.5 text-[#22C55E] shrink-0" />
                <span>Raccourci Windows (.url)</span>
              </button>
            </div>
            {downloadedFile && (
              <p className="flex items-center gap-1.5 text-[11px] text-[#4ADE80]">
                <Check className="h-3.5 w-3.5 shrink-0" />
                <span>
                  Téléchargement de <strong>{downloadedFile}</strong> lancé.
                  Décompressez le fichier ZIP et suivez <strong>LISEZMOI</strong>.
                </span>
              </p>
            )}
            <p className="text-[11px] leading-relaxed text-[#94A3B8]">
              Le <strong>Pack Logiciel</strong> contient l’application prête à
              l’emploi avec son relais RTMP/RTMPS local (plus{' '}
              <strong>build-windows.bat</strong> pour générer le <strong>.exe</strong>).
              Comme ce serveur web ne dispose pas du SDK Android, le binaire{' '}
              <strong>.apk</strong> se génère en 1 clic via{' '}
              <strong>PWABuilder</strong>, le workflow GitHub Actions ou les
              scripts inclus dans le <strong>Kit Android APK</strong>.
            </p>
            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#232830] pt-2.5 text-[11px] text-[#CBD5E1]">
              <span>
                Windows (.exe) · Android (.apk / .aab) · iOS (.ipa) · PWA
              </span>
              <a
                href="/privacy.html"
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 font-medium text-[#60A5FA] hover:underline"
              >
                <span>Politique de confidentialité</span>
                <ExternalLink className="h-3 w-3" />
              </a>
            </div>
          </div>

          {/* 3. Phone QR code & direct link */}
          <div className="flex flex-col gap-4 rounded-lg border border-[#232830] bg-[#161A20] p-4 sm:flex-row sm:items-center">
            {qrDataUrl && (
              <div className="shrink-0 self-center rounded-lg bg-white p-2">
                <img
                  src={qrDataUrl}
                  alt="QR Code pour ouvrir JT STUDIO 2026 sur téléphone"
                  className="h-28 w-28"
                />
              </div>
            )}
            <div className="min-w-0 flex-1 space-y-2.5">
              <div className="flex items-center gap-2 text-xs font-semibold text-white">
                <Smartphone className="h-4 w-4 text-[#22C55E]" />
                <span>Tester et installer sur téléphone</span>
              </div>
              <p className="text-[11px] text-[#94A3B8]">
                Scannez ce QR code ou copiez le lien sur votre téléphone pour
                installer JT STUDIO 2026 sur l’écran d’accueil :
              </p>
              <div className="flex items-center gap-1.5">
                <input
                  type="text"
                  readOnly
                  value={appUrl}
                  aria-label="Lien direct de JT STUDIO 2026"
                  className="min-w-0 flex-1 rounded-md border border-[#262B34] bg-[#0F1216] px-2.5 py-1.5 font-mono text-[11px] text-[#CBD5E1] outline-none"
                />
                <button
                  type="button"
                  onClick={() => void handleCopy()}
                  className="flex h-[32px] shrink-0 items-center gap-1 rounded-md border border-[#2C333F] bg-[#1E232B] px-2.5 text-[11px] font-medium text-white hover:bg-[#272E38]"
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
            </div>
          </div>

          {/* 4. Platform-specific quick steps */}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div
              className={`rounded-lg border p-3.5 text-xs ${
                isIOS
                  ? 'border-[#3B82F6]/50 bg-[#3B82F6]/10'
                  : 'border-[#232830] bg-[#161A20]'
              }`}
            >
              <p className="font-semibold text-white">iPhone / iPad (Safari)</p>
              <ol className="mt-2 space-y-1.5 text-[11px] text-[#CBD5E1]">
                <li>
                  1. Appuyez sur{' '}
                  <strong className="inline-flex items-center gap-1 text-white">
                    Partager <Share className="h-3 w-3 inline" />
                  </strong>
                  .
                </li>
                <li>
                  2. Choisissez{' '}
                  <strong className="text-white">Sur l’écran d’accueil</strong>.
                </li>
                <li>
                  3. Touchez <strong className="text-white">Ajouter</strong>.
                </li>
              </ol>
            </div>
            <div
              className={`rounded-lg border p-3.5 text-xs ${
                isAndroid
                  ? 'border-[#22C55E]/50 bg-[#22C55E]/10'
                  : 'border-[#232830] bg-[#161A20]'
              }`}
            >
              <p className="font-semibold text-white">
                Android / Chrome / Edge
              </p>
              <ol className="mt-2 space-y-1.5 text-[11px] text-[#CBD5E1]">
                <li>
                  1. Ouvrez le menu <strong className="text-white">⋮</strong>{' '}
                  ou l’icône d’installation dans la barre d’adresse.
                </li>
                <li>
                  2. Cliquez sur{' '}
                  <strong className="text-white">
                    Installer l’application
                  </strong>
                  .
                </li>
                <li>
                  3. Lancez <strong className="text-white">JT STUDIO 2026</strong> en
                  plein écran.
                </li>
              </ol>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
