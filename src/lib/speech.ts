import { getSettings } from './db';

let voiceURI: string | undefined;
export function setVoice(uri?: string) { voiceURI = uri; }
getSettings().then(s => { voiceURI = s.voiceURI; }).catch(() => {});

export function englishVoices(): SpeechSynthesisVoice[] {
  if (typeof speechSynthesis === 'undefined') return [];
  return speechSynthesis.getVoices().filter(v => v.lang.toLowerCase().startsWith('en'));
}

export function speak(text: string, rate = 0.95) {
  if (typeof speechSynthesis === 'undefined' || !text) return;
  speechSynthesis.cancel();
  const u = new SpeechSynthesisUtterance(text);
  u.lang = 'en-US';
  u.rate = rate;
  const v = englishVoices().find(x => x.voiceURI === voiceURI);
  if (v) { u.voice = v; u.lang = v.lang; }
  speechSynthesis.speak(u);
}

function Recognition(): any {
  const w = window as any;
  return w.SpeechRecognition || w.webkitSpeechRecognition;
}

export function isRecognitionSupported(): boolean {
  return typeof window !== 'undefined' && !!Recognition();
}

export class SpeechError extends Error {
  constructor(public code: string, message: string) { super(message); }
}

/** Listens for one utterance; resolves with the transcript. */
export function listenOnce(lang = 'en-US', timeoutMs = 15000): Promise<string> {
  return new Promise((resolve, reject) => {
    const R = Recognition();
    if (!R) return reject(new SpeechError('unsupported', 'Trình duyệt không hỗ trợ nhận giọng nói.'));
    const rec = new R();
    rec.lang = lang;
    rec.interimResults = false;
    rec.maxAlternatives = 1;
    let done = false;
    const finish = (fn: () => void) => { if (!done) { done = true; clearTimeout(timer); fn(); } };
    const timer = setTimeout(() => { try { rec.stop(); } catch {} finish(() => reject(new SpeechError('timeout', 'Không nghe thấy gì, thử lại nhé.'))); }, timeoutMs);
    rec.onresult = (e: any) => finish(() => resolve(e.results[0][0].transcript as string));
    rec.onerror = (e: any) => finish(() => {
      const denied = e.error === 'not-allowed' || e.error === 'service-not-allowed';
      reject(new SpeechError(denied ? 'denied' : e.error, denied ? 'Chưa cho phép dùng micro.' : e.error === 'no-speech' ? 'Không nghe thấy gì, thử lại nhé.' : 'Lỗi nhận giọng nói: ' + e.error));
    });
    rec.onend = () => finish(() => reject(new SpeechError('no-speech', 'Không nghe thấy gì, thử lại nhé.')));
    try { rec.start(); } catch (err) { finish(() => reject(new SpeechError('start', String(err)))); }
  });
}
