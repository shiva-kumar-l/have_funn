import { useState } from 'react';
import type { Game } from '../../hooks/useGame';

export default function AccountCard({ game }: { game: Game }) {
  const [oldPw, setOldPw] = useState('');
  const [newPw, setNewPw] = useState('');
  const [open, setOpen] = useState(false);

  const change = async () => {
    if (await game.changePassword(oldPw, newPw)) { setOldPw(''); setNewPw(''); setOpen(false); }
  };

  return (
    <div className="content-card">
      <div className="card-head"><div><div className="section-kicker">YOUR ACCOUNT</div><h3>Account</h3></div></div>
      {open && (
        <form className="form-body" onSubmit={e => { e.preventDefault(); change(); }}>
          <input type="password" value={oldPw} onChange={e => setOldPw(e.target.value)} placeholder="Current password" autoComplete="current-password" />
          <input type="password" value={newPw} onChange={e => setNewPw(e.target.value)} placeholder="New password (6+ characters)" autoComplete="new-password" />
          <button type="submit" className="primary">Save new password</button>
        </form>
      )}
      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
        <button className="small-action" onClick={() => setOpen(!open)}>Change password</button>
        <button className="small-action" onClick={game.logout}>Sign out</button>
      </div>
    </div>
  );
}
