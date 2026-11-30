import { useEffect, useState } from 'react';
import { NavLink, Navigate, Route, Routes } from 'react-router-dom';
import type { Session } from '@supabase/supabase-js';
import { isConfigured, supabase } from './lib/supabase';
import { clearLocalPantry, syncPantry, usePantry } from './lib/pantryStore';
import Login from './pages/Login';
import Ideas from './pages/Ideas';
import Pantry from './pages/Pantry';
import Browse from './pages/Browse';
import RecipeView from './pages/RecipeView';
import RecipeForm from './pages/RecipeForm';

export default function App() {
  const [session, setSession] = useState<Session | null>(null);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => {
      setSession(data.session);
      setReady(true);
    });
    const { data } = supabase.auth.onAuthStateChange((_e, s) => setSession(s));
    return () => data.subscription.unsubscribe();
  }, []);

  useEffect(() => {
    if (session) void syncPantry();
  }, [session?.user.id]);

  if (!isConfigured) return <SetupNeeded />;
  if (!ready) return <div className="center muted">Loading…</div>;
  if (!session) return <Login />;

  return (
    <div className="app">
      <Header email={session.user.email ?? ''} />
      <main>
        <Routes>
          <Route path="/" element={<Ideas />} />
          <Route path="/pantry" element={<Pantry />} />
          <Route path="/recipes" element={<Browse />} />
          <Route path="/recipe/:id" element={<RecipeView />} />
          <Route path="/new" element={<RecipeForm />} />
          <Route path="/edit/:id" element={<RecipeForm />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </main>
      <nav className="tabbar">
        <NavLink to="/" end>🍽️<span>Ideas</span></NavLink>
        <NavLink to="/pantry">🧺<span>Pantry</span></NavLink>
        <NavLink to="/recipes">📖<span>Recipes</span></NavLink>
        <NavLink to="/new">➕<span>Add</span></NavLink>
      </nav>
    </div>
  );
}

function Header({ email }: { email: string }) {
  const { status } = usePantry();
  const label = { synced: 'Synced', pending: 'Saving…', syncing: 'Syncing…', offline: 'Offline – will sync' }[status];
  return (
    <header className="topbar">
      <strong>Pantry Chef</strong>
      <span className={`sync sync-${status}`} title={email}>{label}</span>
      <button
        className="link"
        onClick={async () => {
          if (!confirm('Sign out on this device?')) return;
          clearLocalPantry();
          await supabase.auth.signOut();
        }}
      >
        Sign out
      </button>
    </header>
  );
}

function SetupNeeded() {
  return (
    <div className="card narrow">
      <h1>Almost there</h1>
      <p>
        Add your Supabase URL and anon key to a <code>.env</code> file (copy <code>.env.example</code>), then restart
        <code> npm run dev</code>. The README has step-by-step instructions.
      </p>
    </div>
  );
}
