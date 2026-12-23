import { useEffect, useState } from 'react';
import { ArrowRight, LockKeyhole, Sparkles } from 'lucide-react';
import type { Game } from '../hooks/useGame';
import { rpc } from '../lib/api';

export default function Login({ game }: { game: Game }) {
  const [hasHost, setHasHost] = useState<boolean | null>(null);
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    rpc<{ has_host: boolean }>('status').then(s => setHasHost(s.has_host), () => game.notify('Cannot reach the game server.'));
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const submit = async () => {
    if (!username.trim() || !password) return game.notify('Enter a user ID and password.');
    setBusy(true);
    try {
      if (hasHost === false) {
        if (!displayName.trim()) { game.notify('Enter your name.'); return; }
        await rpc('setup_host', { p_username: username, p_password: password, p_display_name: displayName });
      }
      await game.login(username, password);
    } catch (e) {
      game.notify(e instanceof Error ? e.message : 'Something went wrong.');
    } finally {
      setBusy(false);
    }
  };

  const setup = hasHost === false;
  return (
    <div className="home-wrap">
      <section className="hero">
        <div className="eyebrow"><Sparkles size={14} /> THE SECRET IS IN THE FUN</div>
        <h1>Pick a person.<br /><em>Give them a mission.</em></h1>
        <p className="hero-copy">
          {setup ? 'First time here: create the host account. You will add your team from inside the app.' : 'Sign in with the user ID and password your host gave you.'}
        </p>
      </section>
      <section className="join-card">
        <form className="form-body" onSubmit={e => { e.preventDefault(); submit(); }}>
          {setup && (<><label>Your name</label><input value={displayName} onChange={e => setDisplayName(e.target.value)} placeholder="e.g. Jacob" maxLength={24} /></>)}
          <label>{setup ? 'Choose a host user ID' : 'User ID'}</label>
          <input value={username} onChange={e => setUsername(e.target.value)} autoCapitalize="none" autoCorrect="off" autoComplete="username" placeholder={setup ? 'e.g. host' : 'e.g. maya42'} />
          <label>{setup ? 'Choose a host password' : 'Password'}</label>
          <input type="password" value={password} onChange={e => setPassword(e.target.value)} autoComplete={setup ? 'new-password' : 'current-password'} placeholder={setup ? 'At least 6 characters' : 'Your password'} />
          <button type="submit" className="primary full" disabled={busy || hasHost === null}>
            {busy ? 'Please wait…' : setup ? 'Create host account' : 'Sign in'} <ArrowRight size={17} />
          </button>
          <p className="fine-print"><LockKeyhole size={13} /> Your secret pick stays private from everyone, including the host.</p>
        </form>
      </section>
    </div>
  );
}
