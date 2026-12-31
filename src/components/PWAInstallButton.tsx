import React, { useState } from 'react';
import { ChevronRight, Download } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';
import { InstallAppModal } from './InstallAppModal';

interface PWAInstallButtonProps {
  variant?: 'header' | 'panel';
}

export const PWAInstallButton: React.FC<PWAInstallButtonProps> = ({
  variant = 'header',
}) => {
  const { isInstallable, isInstalled, isIOS, isAndroid, isInIframe, install } =
    usePWAInstall();
  const [showModal, setShowModal] = useState(false);

  if (isInstalled) {
    return null;
  }

  return (
    <>
      {variant === 'panel' ? (
        <button
          type="button"
          onClick={() => setShowModal(true)}
          className="flex min-h-[34px] w-full items-center justify-between rounded-md border border-[#3B82F6]/40 bg-[#3B82F6]/10 px-3 text-xs font-medium text-[#93C5FD] hover:bg-[#3B82F6]/20 hover:text-white transition-colors"
        >
          <span className="flex items-center gap-2 whitespace-nowrap">
            <Download className="h-3.5 w-3.5 shrink-0" />
            <span>Télécharger l’app</span>
          </span>
          <ChevronRight className="h-3.5 w-3.5 text-[#60A5FA]" />
        </button>
      ) : (
        <button
          type="button"
          onClick={() => setShowModal(true)}
          className="flex items-center gap-1.5 rounded-md border border-[#2C333F] bg-[#1A1E24] px-2.5 sm:px-3 py-1.5 text-xs font-medium text-[#E2E8F0] transition-colors hover:border-[#3B82F6]/60 hover:bg-[#232830] hover:text-white whitespace-nowrap shrink-0 min-h-[36px] lg:min-h-[32px]"
          title="Télécharger ou installer JT STUDIO 2026 pour vos essais"
        >
          <Download className="h-3.5 w-3.5 shrink-0 text-[#60A5FA]" />
          <span className="hidden sm:inline">Télécharger l’app</span>
          <span className="sm:hidden">Installer</span>
        </button>
      )}

      {showModal && (
        <InstallAppModal
          onClose={() => setShowModal(false)}
          isInstallable={isInstallable}
          isIOS={isIOS}
          isAndroid={isAndroid}
          isInIframe={isInIframe}
          onNativeInstall={install}
        />
      )}
    </>
  );
};
