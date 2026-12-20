import React, { useState } from 'react';
import { Download, Laptop, Share, WifiOff, X, CheckCircle2 } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { useLanguage } from '../i18n/translations.tsx';
import { useOnlineStatus, usePWAInstall } from '../hooks/usePWAInstall.ts';

interface PWAInstallButtonProps {
  variant?: 'compact' | 'card';
}

export const PWAInstallButton: React.FC<PWAInstallButtonProps> = ({ variant = 'compact' }) => {
  const { lang } = useLanguage();
  const isFa = lang === 'fa';
  const { canPromptNatively, isInstalled, isIos, promptInstall } = usePWAInstall();
  const [showGuide, setShowGuide] = useState(false);

  if (isInstalled) {
    if (variant === 'card') {
      return (
        <div className="flex items-center gap-2 text-xs font-semibold text-emerald-600 dark:text-emerald-400">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{isFa ? 'کوردی روی این دستگاه نصب شده است.' : 'Chordi is installed on this device.'}</span>
        </div>
      );
    }
    return null;
  }

  const handleClick = async () => {
    if (canPromptNatively) {
      const outcome = await promptInstall();
      if (outcome === 'unavailable') {
        setShowGuide(true);
      }
      return;
    }
    setShowGuide(true);
  };

  return (
    <>
      {variant === 'compact' ? (
        <button
          type="button"
          onClick={() => void handleClick()}
          title={isFa ? 'نصب کوردی روی سیستم یا گوشی' : 'Install Chordi on your device'}
          className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl text-xs font-semibold bg-gradient-to-r from-[#0EA5E9]/18 to-[#EC4899]/18 hover:from-[#0EA5E9]/28 hover:to-[#EC4899]/28 border border-[#0284C7]/45 dark:border-[#38BDF8]/45 text-[#0369A1] dark:text-[#7DD3FC] whitespace-nowrap shrink-0 transition-all"
        >
          <Download className="w-3.5 h-3.5 shrink-0 text-[#DB2777] dark:text-[#F472B6]" />
          <span>{isFa ? 'نصب' : 'Install'}</span>
        </button>
      ) : (
        <button
          type="button"
          onClick={() => void handleClick()}
          className="inline-flex items-center justify-center gap-2 px-4 py-2 rounded-xl text-xs font-bold bg-gradient-to-r from-[#0EA5E9] to-[#EC4899] hover:opacity-95 text-white shadow-md transition-all whitespace-nowrap"
        >
          <Download className="w-4 h-4 shrink-0" />
          <span>{isFa ? 'نصب کوردی روی سیستم' : 'Install Chordi App'}</span>
        </button>
      )}

      <AnimatePresence>
        {showGuide && (
          <>
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.08 }}
              onClick={() => setShowGuide(false)}
              className="fixed inset-0 bg-slate-900/50 dark:bg-black/75 backdrop-blur-sm z-[120]"
            />
            <motion.div
              role="dialog"
              aria-modal="true"
              aria-label={isFa ? 'راهنمای نصب کوردی' : 'Install Chordi Guide'}
              initial={{ opacity: 0, scale: 0.96, y: 10 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.96, y: 10 }}
              transition={{ duration: 0.1 }}
              className="fixed inset-x-4 top-1/2 -translate-y-1/2 md:inset-x-auto md:left-1/2 md:-translate-x-1/2 md:w-[440px] z-[130] rounded-3xl bg-white dark:bg-[#0D1322] border border-slate-200 dark:border-white/15 shadow-2xl p-6"
              dir={isFa ? 'rtl' : 'ltr'}
            >
              <div className="flex items-start justify-between gap-3 mb-4">
                <div className="flex items-center gap-2.5">
                  <img
                    src="/pwa-192x192.png"
                    alt="Chordi"
                    className="w-10 h-10 rounded-xl shadow-md shrink-0"
                  />
                  <div>
                    <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">
                      {isFa ? 'نصب کوردی روی سیستم یا گوشی' : 'Install Chordi'}
                    </h3>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400">
                      {isFa ? 'اجرای آفلاین و مستقل مثل یک نرم‌افزار کامل' : 'Standalone window & offline ready'}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setShowGuide(false)}
                  className="p-1.5 rounded-lg text-slate-500 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-white/10"
                  aria-label={isFa ? 'بستن' : 'Close'}
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {isIos ? (
                <div className="space-y-2.5 text-xs text-slate-700 dark:text-slate-300 leading-relaxed">
                  <div className="flex items-start gap-2.5 p-3 rounded-xl bg-slate-100 dark:bg-white/5 border border-slate-200 dark:border-white/10">
                    <Share className="w-4 h-4 text-[#0284C7] dark:text-[#38BDF8] shrink-0 mt-0.5" />
                    <span>
                      {isFa
                        ? '۱. در مرورگر سافاری روی دکمه اشتراک‌گذاری (Share) بزنید.'
                        : '1. Tap the Share button in Safari.'}
                    </span>
                  </div>
                  <div className="flex items-start gap-2.5 p-3 rounded-xl bg-slate-100 dark:bg-white/5 border border-slate-200 dark:border-white/10">
                    <Download className="w-4 h-4 text-[#DB2777] dark:text-[#EC4899] shrink-0 mt-0.5" />
                    <span>
                      {isFa
                        ? '۲. گزینه «Add to Home Screen» را انتخاب و تأیید کنید.'
                        : '2. Choose "Add to Home Screen" and confirm.'}
                    </span>
                  </div>
                </div>
              ) : (
                <div className="space-y-2.5 text-xs text-slate-700 dark:text-slate-300 leading-relaxed">
                  <div className="flex items-start gap-2.5 p-3 rounded-xl bg-slate-100 dark:bg-white/5 border border-slate-200 dark:border-white/10">
                    <Laptop className="w-4 h-4 text-[#0284C7] dark:text-[#38BDF8] shrink-0 mt-0.5" />
                    <span>
                      {isFa
                        ? 'در کروم یا اج، از نوار آدرس بالای مرورگر روی آیکون «نصب / Install» کلیک کنید (یا از منوی سه‌نقطه گزینه Install Chordi را بزنید).'
                        : 'In Chrome or Edge, click the Install icon in the address bar (or open the browser menu and select "Install Chordi").'}
                    </span>
                  </div>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400 px-1">
                    {isFa
                      ? 'اگر داخل پیش‌نمایش هستید، ابتدا برنامه را در یک تب مستقل باز کنید تا آیکون نصب نمایش داده شود.'
                      : 'If you are viewing inside an embedded preview, open the published app URL in its own tab to trigger the browser install prompt.'}
                  </p>
                </div>
              )}

              <div className="mt-5 flex justify-end">
                <button
                  type="button"
                  onClick={() => setShowGuide(false)}
                  className="px-4 py-2 rounded-xl text-xs font-semibold bg-slate-900 text-white dark:bg-white dark:text-slate-900 hover:opacity-90 transition-opacity"
                >
                  {isFa ? 'متوجه شدم' : 'Got it'}
                </button>
              </div>
            </motion.div>
          </>
        )}
      </AnimatePresence>
    </>
  );
};

export const OfflineIndicator: React.FC = () => {
  const isOnline = useOnlineStatus();
  const { lang } = useLanguage();
  const isFa = lang === 'fa';

  if (isOnline) return null;

  return (
    <div
      role="status"
      aria-live="polite"
      className="fixed bottom-4 left-1/2 -translate-x-1/2 z-[110] inline-flex items-center gap-2 px-4 py-2 rounded-2xl bg-amber-500 text-slate-950 text-xs font-bold shadow-xl border border-amber-300"
      dir={isFa ? 'rtl' : 'ltr'}
    >
      <WifiOff className="w-4 h-4 shrink-0" />
      <span>
        {isFa
          ? 'حالت آفلاین فعال است — کوردی بدون اینترنت هم کار می‌کند'
          : 'Offline mode — Chordi continues working locally'}
      </span>
    </div>
  );
};
