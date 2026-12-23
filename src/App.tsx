import { Gift, Sparkles } from 'lucide-react';
import { useGame } from './hooks/useGame';
import Login from './components/Login';
import RoomPage from './components/RoomPage';

export default function App() {
  const game = useGame();
  const { state } = game;

  let body;
  if (!game.signedIn) body = <Login game={game} />;
  else if (!state) body = <div className="empty-state"><p className="muted">{game.loading ? 'Loading…' : 'Could not load the game.'}</p></div>;
  else body = <RoomPage state={state} game={game} />;

  return (
    <div className="app-shell">
      <header className="topbar">
        <span className="brand">
          <span className="brand-icon"><Gift size={19} /></span>
          <span>secret<span className="brand-accent">task</span></span>
        </span>
        <div className="top-right">
          <span className="live-dot" /> <span className="top-label">A little mystery. A lot of fun.</span>
          {state && <button className="avatar" title="Sign out" aria-label="Sign out" onClick={() => window.confirm('Sign out?') && game.logout()}>{state.me.display_name.slice(0, 1).toUpperCase()}</button>}
        </div>
      </header>
      <main>{body}</main>
      {game.toast && <div className="toast"><Sparkles size={16} />{game.toast}</div>}
      <footer>Made for friends,, teams & harmless mischief <span>✦</span></footer>
    </div>
  );
}
