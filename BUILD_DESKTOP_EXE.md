# راهنمای ساخت فایل نصبی ویندوز (`EXE`) برای کوردی (Chordi)

## روش سریع و بدون نیاز به نصب هیچ ابزاری (پیشنهادی)

۱. روی دکمه **GitHub** در چت کلیک کنید تا پروژه روی حساب GitHub شما ذخیره شود.
۲. در صفحه مخزن GitHub، به تب **Actions** بروید.
۳. ورک‌فلوی **Build Chordi Windows Installer (Clean)** به‌صورت خودکار و بدون کش قدیمی اجرا می‌شود (یا می‌توانید دکمه **Run workflow** را بزنید).
۴. پس از اتمام بیلد (چند دقیقه)، از پایین صفحه روی `Chordi-v1.0.1-<commit>-Windows-Installer` کلیک کنید تا فایل‌های آماده نصب دانلود شوند:
   - فایل نصبی اصلی ویندوز: `Chordi_1.0.1_x64-setup.exe`
   - فایل نصبی `MSI`: `Chordi_1.0.1_x64_en-US.msi`

---

## روش ساخت روی کامپیوتر خودتان (آفلاین)

اگر روی ویندوز **Node.js** و **Rust** نصب دارید، داخل پوشه پروژه این دستورها را بزنید:

```bash
npm install --legacy-peer-deps
npx --yes @tauri-apps/cli@2 build --bundles nsis,msi
```

فایل نصبی نهایی در مسیر زیر ساخته می‌شود:
`src-tauri/target/release/bundle/nsis/`
