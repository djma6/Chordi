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
 * - 'gentle': Shown on entry & every 30 min (dismissible quietly, never blocks UI)
 * - 'mandatory': Triggered after 2 hours without backup (requires explicit confirmation to close)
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
          className={`fixed bottom-4 ${isRtl ? 'left-4' : 'right-4'} z-40 w-[300px] max-w-[calc(100vw-2rem)] liquid-glass rounded-2xl p-3.5 ${
            mode === 'mandatory'
              ? 'border-[#FFD43B]/65 shadow-[0_0_26px_rgba(255,212,59,0.28)]'
              : 'border-[#38BDF8]/40'
          }`}
        >
          <div className="flex items-start gap-2.5">
            {mode === 'mandatory' ? (
              <ShieldAlert className="w-4 h-4 text-[#FFD43B] shrink-0 mt-0.5" />
            ) : (
              <ShieldCheck className="w-4 h-4 text-[#38BDF8] shrink-0 mt-0.5" />
            )}

            <div className="flex-1 min-w-0">
              <div className="text-xs font-semibold text-slate-100">
                {mode === 'mandatory'
                  ? isFa
                    ? 'تأیید یادآور پشتیبان‌گیری (۲ ساعت)'
                    : 'Backup Confirmation (2 Hours)'
                  : isFa
                  ? 'یادآور پشتیبان‌گیری کوردی'
                  : 'Chordi Backup Reminder'}
              </div>
              <p className="text-[11px] text-slate-300 mt-1 leading-relaxed">
                {mode === 'mandatory'
                  ? isFa
                    ? 'بیش از ۲ ساعت از آخرین پشتیبان‌گیری گذشته است. برای بستن این پیام لطفاً تأیید کنید یا همین الان بک‌آپ بگیرید.'
                    : 'More than 2 hours have passed since your last backup. Please confirm or create a backup now.'
                  : isFa
                  ? 'پیشنهاد می‌شود از کتابخانه من و تنظیمات خود یک فایل پشتیبان ذخیره کنید.'
                  : 'Consider saving a backup of My Library and your settings.'}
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
                  className="glass-btn px-2.5 py-1 rounded-lg text-[11px] text-slate-200"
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
                className="text-slate-400 hover:text-white p-0.5 shrink-0"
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
