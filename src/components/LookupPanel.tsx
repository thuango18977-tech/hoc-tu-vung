import { useEffect, useState } from 'react';
import { clearHttpCache, httpCacheSize } from '../lib/httpcache';
import { corpusSize } from '../lib/corpus';

/** Settings: the offline sentence data (with credit) and the lookup cache. */
export function LookupPanel() {
  const [cached, setCached] = useState<number | null>(null);
  const [sentences, setSentences] = useState<number | null>(null);
  useEffect(() => {
    httpCacheSize().then(setCached);
    corpusSize().then(setSentences);
  }, []);
  return (
    <div className="stack">
      <div className="small">
        <b>Câu ví dụ có sẵn:</b> {sentences === null ? '…' : sentences ? `${sentences.toLocaleString('vi-VN')} câu Anh–Việt do người dịch` : 'chưa tải được (cần mạng lần đầu)'}.
        <span className="muted"> Tìm ngay trong máy, không cần mạng; chỉ hỏi Tatoeba trên mạng khi thiếu. Nguồn: <a href="https://tatoeba.org" target="_blank" rel="noopener">Tatoeba</a>, giấy phép <a href="https://creativecommons.org/licenses/by/2.0/fr/" target="_blank" rel="noopener">CC BY 2.0 FR</a>.</span>
      </div>
      <div className="small">
        <b>Bộ nhớ tra cứu:</b> {cached === null ? '…' : `${cached.toLocaleString('vi-VN')} kết quả đã lưu`}.
        <span className="muted"> Từ đã tra (nghĩa, IPA, câu, bản dịch) được giữ 60 ngày nên lần sau hiện ngay. Nút “Tra lại” luôn lấy bản mới.</span>
      </div>
      <div className="row">
        <button className="btn" disabled={!cached} onClick={async () => { await clearHttpCache(); setCached(0); }}>Xoá bộ nhớ tra cứu</button>
      </div>
    </div>
  );
}
