import React from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { ShieldAlert, ShieldCheck, X } from 'lucide-react';
import { useLanguage } from '../i18n/translations.tsx';

interface BackupReminderToastProps {
  mode: 'none' | 'gentle' | 'mandatory';
  onBackupNow: () => void;
  onDismiss: () => void;
}

/**
 * Unobtrusive corner backup reminder:
 * - Triggered after 1 hour of the app being open (and before exiting via browser beforeunload prompt)
 */
export const BackupReminderToast: React.FC<BackupReminderToastProps> = ({
  mode,
  onBackupNow,
  onDismiss,
}) => {
  const { lang, isRtl } = useLanguage();
  const isFa = lang === 'fa';

  return (
    <AnimatePresence>
      {mode !== 'none' && (
        <motion.aside
          role={mode === 'mandatory' ? 'alertdialog' : 'status'}
          aria-live={mode === 'mandatory' ? 'assertive' : 'polite'}
          initial={{ opacity: 0, y: 18, scale: 0.96 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          exit={{ opacity: 0, y: 18, scale: 0.96 }}
          transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
          className={`fixed bottom-4 ${isRtl ? 'left-4' : 'right-4'} z-40 w-[310px] max-w-[calc(100vw-2rem)] bg-white/97 dark:bg-[#0D1322]/96 border rounded-2xl p-3.5 shadow-2xl backdrop-blur-xl ${
            mode === 'mandatory'
              ? 'border-amber-500/70 shadow-[0_0_26px_rgba(245,158,11,0.28)]'
              : 'border-[#0369A1]/40 dark:border-[#38BDF8]/45'
          }`}
        >
          <div className="flex items-start gap-2.5">
            {mode === 'mandatory' ? (
              <ShieldAlert className="w-4 h-4 text-amber-500 dark:text-[#FFD43B] shrink-0 mt-0.5" />
            ) : (
              <ShieldCheck className="w-4 h-4 text-[#0369A1] dark:text-[#38BDF8] shrink-0 mt-0.5" />
            )}

            <div className="flex-1 min-w-0">
              <div className="text-xs font-bold text-slate-900 dark:text-slate-100">
                {mode === 'mandatory'
                  ? isFa
                    ? 'یادآور پشتیبان‌گیری کوردی (۱ ساعت)'
                    : 'Chordi Backup Reminder (1 Hour)'
                  : isFa
                  ? 'یادآور پشتیبان‌گیری کوردی'
                  : 'Chordi Backup Reminder'}
              </div>
              <p className="text-[11px] text-slate-600 dark:text-slate-300 mt-1 leading-relaxed">
                {mode === 'mandatory'
                  ? isFa
                    ? 'بیش از ۱ ساعت از باز بودن کوردی گذشته است. پیش از خروج از برنامه، لطفاً از پیانو رول و کتابخانه خود پشتیبان بگیرید.'
                    : 'Chordi has been open for over 1 hour. Please back up your Piano Roll and Library before exiting.'
                  : isFa
                  ? 'پیشنهاد می‌شود پیش از بستن برنامه، از پیانو رول و کتابخانه من یک فایل پشتیبان ذخیره کنید.'
                  : 'Consider saving a backup of your Piano Roll and My Library before closing.'}
              </p>
              <div className="mt-2.5 flex items-center gap-2">
                <button
                  type="button"
                  onClick={onBackupNow}
                  className="glass-btn-neon px-2.5 py-1 rounded-lg text-[11px] font-semibold"
                >
                  {isFa ? 'پشتیبان‌گیری' : 'Backup Now'}
                </button>
                <button
                  type="button"
                  onClick={onDismiss}
                  className="glass-btn px-2.5 py-1 rounded-lg text-[11px] text-slate-700 dark:text-slate-200"
                >
                  {mode === 'mandatory'
                    ? isFa
                      ? 'متوجه شدم'
                      : 'I Confirm'
                    : isFa
                    ? 'بعداً'
                    : 'Later'}
                </button>
              </div>
            </div>

            {mode === 'gentle' && (
              <button
                type="button"
                onClick={onDismiss}
                className="text-slate-400 hover:text-slate-900 dark:hover:text-white p-0.5 shrink-0"
                aria-label={isFa ? 'بستن' : 'Dismiss'}
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        </motion.aside>
      )}
    </AnimatePresence>
  );
};
