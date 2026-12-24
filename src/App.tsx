import { fillMissingIpa } from './lib/ipa';
import { NavLink, Route, Routes, useLocation } from 'react-router-dom';
import { useLiveQuery } from 'dexie-react-hooks';
import { useEffect, useState } from 'react';
import { PwaStatus } from './components/Pwa';
import { useAutoSync } from './components/SyncPanel';
import { migrateVocabulary1 } from './lib/folders';
import { db, getSettings } from './lib/db';
import { fillMissingLevels } from './lib/cefr';
import Today from './pages/Today';
import SessionPage from './pages/Session';
import Decks from './pages/Decks';
import Folders from './pages/Folders';
import FolderView from './pages/FolderView';
import Drill from './pages/Drill';
import Grammar from './pages/Grammar';
import TenseLesson from './pages/TenseLesson';
import Mistakes from './pages/Mistakes';
import SenseCheck from './pages/SenseCheck';
import WordEdit from './pages/WordEdit';
import WordPractice from './pages/WordPractice';
import Import from './pages/Import';
import FillCollocations from './pages/FillCollocations';
import Stats from './pages/Stats';
import SettingsPage from './pages/Settings';

function useTheme() {
  const settings = useLiveQuery(getSettings);
  useEffect(() => {
    const t = settings?.theme ?? 'system';
    const apply = () => {
      const dark = t === 'dark' || (t === 'system' && window.matchMedia('(prefers-color-scheme: dark)').matches);
      document.documentElement.dataset.theme = dark ? 'dark' : 'light';
    };
    apply();
    const mq = window.matchMedia('(prefers-color-scheme: dark)');
    mq.addEventListener('change', apply);
    return () => mq.removeEventListener('change', apply);
  }, [settings?.theme]);
}

/** Looks up the CEFR level of any word that has none yet (new, imported or restored words). */
function useCefrLevels() {
  const pending = useLiveQuery(() => db.words.filter(w => w.level === undefined).count(), []);
  useEffect(() => { if (pending) fillMissingLevels().catch(() => {}); }, [pending]);
}

/** Gives words without a phonetic transcription one, in the background, now and after every import. */
function useIpaBackfill() {
  const total = useLiveQuery(() => db.words.count(), []);
  useEffect(() => {
    if (!total) return;
    const t = setTimeout(() => { fillMissingIpa().catch(() => {}); }, 3000);
    return () => clearTimeout(t);
  }, [total]);
}

const NAV: [string, string, string][] = [
  ['/', 'Hôm nay', '🏠'], ['/drill', 'Luyện tập', '🎯'], ['/folders', 'Thư mục', '📁'], ['/decks', 'Bộ từ', '📚'],
  ['/mistakes', 'Từ hay sai', '❗'], ['/grammar', 'Ngữ pháp', '✍️'], ['/import', 'Nhập', '📥'], ['/stats', 'Thống kê', '📊'], ['/settings', 'Cài đặt', '⚙️'],
];
const TAB_COUNT = 4;

/** Bottom tab bar on small screens: the first four pages, the rest under "Thêm". */
function MobileNav() {
  const [open, setOpen] = useState(false);
  const { pathname } = useLocation();
  useEffect(() => setOpen(false), [pathname]);
  const more = NAV.slice(TAB_COUNT);
  const moreActive = more.some(([to]) => pathname.startsWith(to));
  return (
    <>
      {open && <div className="more-sheet-backdrop" onClick={() => setOpen(false)}>
        <div className="more-sheet" onClick={e => e.stopPropagation()}>
          {more.map(([to, label, icon]) => <NavLink key={to} to={to}><span className="tab-icon">{icon}</span>{label}</NavLink>)}
        </div>
      </div>}
      <nav className="tabbar">
        {NAV.slice(0, TAB_COUNT).map(([to, label, icon]) => (
          <NavLink key={to} to={to} end={to === '/'}><span className="tab-icon">{icon}</span><span>{label}</span></NavLink>
        ))}
        <button className={moreActive || open ? 'active' : ''} onClick={() => setOpen(o => !o)}>
          <span className="tab-icon">☰</span><span>Thêm</span>
        </button>
      </nav>
    </>
  );
}

export default function App() {
  useTheme();
  useEffect(() => { migrateVocabulary1().catch(e => console.error('Vocabulary 1 migration failed', e)); }, []);
  useCefrLevels();
  useIpaBackfill();
  useAutoSync();
  return (
    <div className="app">
      <nav className="nav">
        <div className="brand"><span className="brand-mark" aria-hidden="true">Aa</span>Học từ vựng</div>
        {NAV.map(([to, label, icon]) => <NavLink key={to} to={to} end={to === '/'}><span className="nav-icon" aria-hidden="true">{icon}</span>{label}</NavLink>)}
      </nav>
      <MobileNav />
      <main className="main"><div className="content">
        <Routes>
          <Route path="/" element={<Today />} />
          <Route path="/session" element={<SessionPage />} />
          <Route path="/decks" element={<Decks />} />
          <Route path="/folders" element={<Folders />} />
          <Route path="/folders/:id" element={<FolderView />} />
          <Route path="/drill" element={<Drill />} />
          <Route path="/grammar" element={<Grammar />} />
          <Route path="/grammar/lessons/:id" element={<TenseLesson />} />
          <Route path="/grammar/tenses/:id" element={<TenseLesson />} />
          <Route path="/mistakes" element={<Mistakes />} />
          <Route path="/check" element={<SenseCheck />} />
          <Route path="/word/:id" element={<WordEdit />} />
          <Route path="/word/:id/learn" element={<WordPractice />} />
          <Route path="/import" element={<Import />} />
          <Route path="/fill" element={<FillCollocations />} />
          <Route path="/stats" element={<Stats />} />
          <Route path="/settings" element={<SettingsPage />} />
        </Routes>
      </div></main>
      <PwaStatus />
    </div>
  );
}
