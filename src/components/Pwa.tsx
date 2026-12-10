import { useEffect, useState } from 'react';
import { useRegisterSW } from 'virtual:pwa-register/react';

/** Registers the service worker; shows a bar when the app works offline or a new version is ready. */
export function PwaStatus() {
  const { offlineReady: [offlineReady, setOfflineReady], needRefresh: [needRefresh, setNeedRefresh], updateServiceWorker } =
    useRegisterSW({
      onRegisteredSW(_url, reg) {
        // Look for a new version every hour while the app stays open.
        if (reg) setInterval(() => { reg.update().catch(() => {}); }, 60 * 60 * 1000);
      },
    });
  // The "ready offline" note is informative only: hide it after a few seconds.
  useEffect(() => {
    if (!offlineReady || needRefresh) return;
    const t = setTimeout(() => setOfflineReady(false), 4000);
    return () => clearTimeout(t);
  }, [offlineReady, needRefresh, setOfflineReady]);
  if (!offlineReady && !needRefresh) return null;
  return (
    <div className="pwa-toast" role="status">
      <span>{needRefresh ? 'Có phiên bản mới của web.' : 'Web đã sẵn sàng dùng offline.'}</span>
      {needRefresh && <button className="btn primary" onClick={() => updateServiceWorker(true)}>Cập nhật</button>}
      <button className="btn" onClick={() => { setOfflineReady(false); setNeedRefresh(false); }}>Đóng</button>
    </div>
  );
}

interface InstallPromptEvent extends Event { prompt(): Promise<void>; userChoice: Promise<{ outcome: string }> }

export function isStandalone(): boolean {
  return window.matchMedia?.('(display-mode: standalone)').matches || (navigator as { standalone?: boolean }).standalone === true;
}

function isIos(): boolean {
  return /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
}

/** "Cài lên điện thoại" panel: the browser's install prompt where there is one, step-by-step help otherwise. */
export function InstallPanel() {
  const [evt, setEvt] = useState<InstallPromptEvent | null>(null);
  const [installed, setInstalled] = useState(isStandalone());
  useEffect(() => {
    const onPrompt = (e: Event) => { e.preventDefault(); setEvt(e as InstallPromptEvent); };
    const onInstalled = () => setInstalled(true);
    window.addEventListener('beforeinstallprompt', onPrompt);
    window.addEventListener('appinstalled', onInstalled);
    return () => { window.removeEventListener('beforeinstallprompt', onPrompt); window.removeEventListener('appinstalled', onInstalled); };
  }, []);
  if (installed) return <p className="muted">Web đang chạy như một ứng dụng đã cài. Dùng được cả khi không có mạng.</p>;
  return (
    <div>
      {evt ? (
        <button className="btn primary" onClick={async () => { await evt.prompt(); const c = await evt.userChoice; if (c.outcome === 'accepted') setInstalled(true); setEvt(null); }}>
          Cài ứng dụng
        </button>
      ) : isIos() ? (
        <ol className="install-steps">
          <li>Mở web bằng <b>Safari</b>.</li>
          <li>Bấm nút <b>Chia sẻ</b> (ô vuông có mũi tên lên).</li>
          <li>Chọn <b>Thêm vào MH chính</b> (Add to Home Screen), rồi <b>Thêm</b>.</li>
        </ol>
      ) : (
        <ol className="install-steps">
          <li>Mở web bằng <b>Chrome</b> (Android) hoặc Chrome/Edge (máy tính).</li>
          <li>Bấm menu <b>⋮</b> → <b>Cài đặt ứng dụng</b> / <b>Thêm vào màn hình chính</b>.</li>
        </ol>
      )}
      <p className="muted small">Sau khi cài, web mở như một ứng dụng riêng, không có thanh địa chỉ và vẫn chạy khi mất mạng. Các gợi ý từ điển và collocation vẫn cần mạng.</p>
    </div>
  );
}
