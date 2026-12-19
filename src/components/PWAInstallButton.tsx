import { useState } from 'react';
import { Download, MoreVertical, Share, Smartphone } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';
import { Modal } from './Modal';

interface PWAInstallButtonProps {
  variant?: 'sidebar' | 'light';
  className?: string;
}

export function PWAInstallButton({ variant = 'light', className = '' }: PWAInstallButtonProps) {
  const { isInstallable, isInstalled, isIOS, isAndroid, install } = usePWAInstall();
  const [guideOpen, setGuideOpen] = useState(false);

  if (isInstalled) return null;

  const handleClick = async () => {
    if (isInstallable) {
      await install();
      return;
    }
    setGuideOpen(true);
  };

  const buttonClass =
    variant === 'sidebar'
      ? 'w-full flex items-center gap-2.5 px-3.5 py-2 text-sm text-[#FCD34D] bg-[#D97706]/15 hover:bg-[#D97706]/25 border border-[#D97706]/35 rounded-lg transition-colors cursor-pointer whitespace-nowrap'
      : 'inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-[#221610] bg-white hover:bg-[#FFFBF4] border border-[#D8CEC0] rounded-lg transition-colors cursor-pointer whitespace-nowrap';

  const label = isInstallable
    ? 'Install Android App'
    : variant === 'sidebar'
      ? 'Install App'
      : 'Get App';

  return (
    <>
      <button
        type="button"
        onClick={() => void handleClick()}
        className={`${buttonClass} ${className}`}
      >
        {isInstallable ? (
          <Download className="w-4 h-4 shrink-0" aria-hidden="true" />
        ) : (
          <Smartphone className="w-4 h-4 shrink-0" aria-hidden="true" />
        )}
        <span>{label}</span>
      </button>

      <Modal
        open={guideOpen}
        onClose={() => setGuideOpen(false)}
        title="Install RoastLedger on Your Phone"
        description="Run RoastLedger full-screen like a native Android or iOS app with offline support and instant launch from your home screen."
        maxWidthClass="max-w-md"
      >
        <div className="space-y-4 text-sm text-[#221610]">
          {!isIOS ? (
            <div className="space-y-3">
              <div className="rounded-xl border border-[#E7DCCB] bg-[#FBF6EE] p-4 space-y-2.5">
                <p className="text-xs font-semibold uppercase tracking-wide text-[#B45309]">
                  {isAndroid ? 'Android (Chrome)' : 'Android & Desktop (Chrome / Edge)'}
                </p>
                <ol className="space-y-2 text-xs text-[#4D433B] leading-relaxed">
                  <li className="flex items-start gap-2">
                    <span className="w-5 h-5 rounded-full bg-[#24140D] text-[#FCD34D] text-[10px] font-semibold flex items-center justify-center shrink-0 mt-0.5">
                      1
                    </span>
                    <span>
                      Open this app in <strong>Google Chrome</strong> on your Android phone (or Edge/Chrome on desktop).
                    </span>
                  </li>
                  <li className="flex items-start gap-2">
                    <span className="w-5 h-5 rounded-full bg-[#24140D] text-[#FCD34D] text-[10px] font-semibold flex items-center justify-center shrink-0 mt-0.5">
                      2
                    </span>
                    <span className="inline-flex items-center flex-wrap gap-1">
                      Tap the browser menu icon
                      <MoreVertical className="w-3.5 h-3.5 text-[#221610] inline" aria-hidden="true" />
                      in the top-right corner.
                    </span>
                  </li>
                  <li className="flex items-start gap-2">
                    <span className="w-5 h-5 rounded-full bg-[#24140D] text-[#FCD34D] text-[10px] font-semibold flex items-center justify-center shrink-0 mt-0.5">
                      3
                    </span>
                    <span>
                      Choose <strong>Install app</strong> or <strong>Add to Home screen</strong> and confirm.
                    </span>
                  </li>
                </ol>
              </div>
              <p className="text-[11px] text-[#66554A] leading-relaxed">
                Need a downloadable <strong>.APK</strong> or Google Play Store package? After publishing this app, paste its public URL into <strong>PWABuilder</strong> to generate a signed Android APK / AAB directly from this installable app.
              </p>
            </div>
          ) : (
            <div className="rounded-xl border border-[#E7DCCB] bg-[#FBF6EE] p-4 space-y-2.5">
              <p className="text-xs font-semibold uppercase tracking-wide text-[#B45309]">
                iPhone &amp; iPad (Safari)
              </p>
              <ol className="space-y-2 text-xs text-[#4D433B] leading-relaxed">
                <li className="flex items-start gap-2">
                  <span className="w-5 h-5 rounded-full bg-[#24140D] text-[#FCD34D] text-[10px] font-semibold flex items-center justify-center shrink-0 mt-0.5">
                    1
                  </span>
                  <span className="inline-flex items-center flex-wrap gap-1">
                    Tap the <strong>Share</strong> icon
                    <Share className="w-3.5 h-3.5 text-[#221610] inline" aria-hidden="true" />
                    at the bottom of Safari.
                  </span>
                </li>
                <li className="flex items-start gap-2">
                  <span className="w-5 h-5 rounded-full bg-[#24140D] text-[#FCD34D] text-[10px] font-semibold flex items-center justify-center shrink-0 mt-0.5">
                    2
                  </span>
                  <span>
                    Scroll down and tap <strong>Add to Home Screen</strong>, then tap <strong>Add</strong>.
                  </span>
                </li>
              </ol>
            </div>
          )}

          <div className="flex justify-end pt-1">
            <button
              type="button"
              onClick={() => setGuideOpen(false)}
              className="px-4 py-2 text-xs font-medium bg-[#24140D] text-[#FAF3E8] rounded-lg hover:bg-[#341E14] transition-colors cursor-pointer"
            >
              Got it
            </button>
          </div>
        </div>
      </Modal>
    </>
  );
}
