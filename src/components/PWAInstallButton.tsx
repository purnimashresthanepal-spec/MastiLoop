import React, { useState } from 'react';
import { Download, Share, X } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';

interface PWAInstallButtonProps {
  compact?: boolean;
  fullWidth?: boolean;
  className?: string;
}

export const PWAInstallButton: React.FC<PWAInstallButtonProps> = ({
  compact = false,
  fullWidth = false,
  className = '',
}) => {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showIOSGuide, setShowIOSGuide] = useState(false);

  if (isInstalled) {
    return null;
  }

  if (!isInstallable && !isIOS) {
    return null;
  }

  const handleClick = () => {
    if (isInstallable) {
      void install();
    } else if (isIOS) {
      setShowIOSGuide(true);
    }
  };

  return (
    <>
      <button
        type="button"
        onClick={handleClick}
        aria-label="Install MastiLoop app"
        className={`inline-flex items-center justify-center gap-1.5 rounded-[12px] bg-[#6C4CF1] text-white font-semibold shadow-sm hover:bg-[#5738DB] transition-colors whitespace-nowrap shrink-0 ${
          compact ? 'h-9 px-2.5 text-xs' : 'min-h-[40px] px-3.5 text-xs'
        } ${fullWidth ? 'w-full' : ''} ${className}`}
      >
        <Download className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
        <span>{compact ? 'Install' : isIOS ? 'Add to Home Screen' : 'Install app'}</span>
      </button>

      {showIOSGuide && (
        <div
          className="fixed inset-0 z-[70] flex items-center justify-center bg-black/55 p-4 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
          aria-labelledby="ios-install-title"
        >
          <div className="w-full max-w-sm rounded-[22px] border border-[#E7E3F3] bg-white p-5 shadow-2xl space-y-4">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-3">
                <img
                  src="/apple-touch-icon.png"
                  alt="MastiLoop icon"
                  className="h-11 w-11 rounded-2xl border border-[#E7E3F3] object-cover"
                />
                <div>
                  <h3
                    id="ios-install-title"
                    className="brand-wordmark text-lg font-extrabold text-[#201C2B]"
                  >
                    Install MastiLoop
                  </h3>
                  <p className="text-xs text-[#716D7D]">Add to your iPhone or iPad</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowIOSGuide(false)}
                aria-label="Close install guide"
                className="inline-flex h-9 w-9 items-center justify-center rounded-xl text-[#716D7D] hover:bg-[#F3F0FF]"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>

            <ol className="space-y-2.5 text-sm text-[#524E5E]">
              <li className="flex items-start gap-2.5">
                <span className="mt-0.5 inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[#F3F0FF] text-xs font-bold text-[#6C4CF1]">
                  1
                </span>
                <span>
                  Tap the <strong className="inline-flex items-center gap-1 text-[#201C2B]">Share <Share className="h-3.5 w-3.5 text-[#6C4CF1]" aria-hidden="true" /></strong> button in Safari.
                </span>
              </li>
              <li className="flex items-start gap-2.5">
                <span className="mt-0.5 inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[#F3F0FF] text-xs font-bold text-[#6C4CF1]">
                  2
                </span>
                <span>
                  Scroll down and tap <strong className="text-[#201C2B]">Add to Home Screen</strong>.
                </span>
              </li>
            </ol>

            <button
              type="button"
              onClick={() => setShowIOSGuide(false)}
              className="w-full min-h-[42px] rounded-xl bg-[#6C4CF1] text-sm font-semibold text-white hover:bg-[#5738DB]"
            >
              Got it
            </button>
          </div>
        </div>
      )}
    </>
  );
};
