import { NavLink, Route, Routes } from 'react-router-dom';
import { useLiveQuery } from 'dexie-react-hooks';
import { useEffect } from 'react';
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
import WordEdit from './pages/WordEdit';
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

export default function App() {
  useTheme();
  useEffect(() => { migrateVocabulary1().catch(e => console.error('Vocabulary 1 migration failed', e)); }, []);
  useCefrLevels();
  return (
    <div className="app">
      <nav className="nav">
        <div className="brand">Học từ vựng</div>
        <NavLink to="/" end>Hôm nay</NavLink>
        <NavLink to="/drill">Luyện tập</NavLink>
        <NavLink to="/grammar">Ngữ pháp</NavLink>
        <NavLink to="/folders">Thư mục</NavLink>
        <NavLink to="/decks">Bộ từ</NavLink>
        <NavLink to="/import">Nhập</NavLink>
        <NavLink to="/stats">Thống kê</NavLink>
        <NavLink to="/settings">Cài đặt</NavLink>
      </nav>
      <main className="main"><div className="content">
        <Routes>
          <Route path="/" element={<Today />} />
          <Route path="/session" element={<SessionPage />} />
          <Route path="/decks" element={<Decks />} />
          <Route path="/folders" element={<Folders />} />
          <Route path="/folders/:id" element={<FolderView />} />
          <Route path="/drill" element={<Drill />} />
          <Route path="/grammar" element={<Grammar />} />
          <Route path="/word/:id" element={<WordEdit />} />
          <Route path="/import" element={<Import />} />
          <Route path="/fill" element={<FillCollocations />} />
          <Route path="/stats" element={<Stats />} />
          <Route path="/settings" element={<SettingsPage />} />
        </Routes>
      </div></main>
    </div>
  );
}
