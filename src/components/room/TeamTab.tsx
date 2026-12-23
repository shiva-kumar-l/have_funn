import { useState } from 'react';
import { ArrowRight, Check, Clock, Copy, History, KeyRound, Plus, RotateCcw, Trash2 } from 'lucide-react';
import type { Game } from '../../hooks/useGame';
import type { Credentials, GameState, PlayerHistory } from '../../types';
import PhaseBadge from '../PhaseBadge';
import AccountCard from './AccountCard';

const shareText = (c: Credentials) =>
  `Hi ${c.display_name}! You're in the room "${c.room_name}". Open ${window.location.origin} and sign in.\nUser ID: ${c.username}\nPassword: ${c.password}`;

const fmt = (t: number) => new Date(t).toLocaleString([], { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });

function Timeline({ x }: { x: { created_at: number; accepted_at: number | null; completed_at: number | null; removed_at: number | null } }) {
  return (
    <small style={{ opacity: 0.75 }}>
      sent {fmt(x.created_at)}
      {x.accepted_at && ` · accepted ${fmt(x.accepted_at)}`}
      {x.completed_at && ` · completed ${fmt(x.completed_at)}`}
      {x.removed_at && ` · removed by sender ${fmt(x.removed_at)}`}
    </small>
  );
}

function HistoryPanel({ h }: { h: PlayerHistory }) {
  const item = (key: string, who: string, x: PlayerHistory['sent'][number] | PlayerHistory['received'][number]) => (
    <div key={key} style={{ padding: '8px 10px', margin: '6px 0', borderRadius: 10, background: 'rgba(128,128,128,.12)', opacity: x.removed_at ? 0.6 : 1 }}>
      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'baseline' }}>
        <b>{who}</b>
        <small>{x.category} · {x.removed_at ? 'REMOVED' : x.status}</small>
      </div>
      {x.title && <div style={{ fontWeight: 600 }}>{x.title}</div>}
      <div style={{ textDecoration: x.removed_at ? 'line-through' : 'none' }}>{x.description}</div>
      <Timeline x={x} />
    </div>
  );
  return (
    <div style={{ marginTop: 8, padding: 10, borderRadius: 12, border: '1px solid rgba(128,128,128,.3)' }}>
      <div className="section-kicker">HISTORY: {h.name.toUpperCase()}</div>
      <p className="muted" style={{ margin: '4px 0' }}>Picked: <b>{h.picked ?? 'nobody yet'}</b></p>
      <b>Sent ({h.sent.length})</b>
      {h.sent.length === 0 && <p className="muted">Nothing sent.</p>}
      {h.sent.map(x => item(x.id, 'To: ' + x.to, x))}
      <div style={{ marginTop: 10 }}><b>Received ({h.received.length})</b></div>
      {h.received.length === 0 && <p className="muted">Nothing received.</p>}
      {h.received.map(x => item(x.id, 'From: ' + x.from, x))}
    </div>
  );
}

export default function TeamTab({ state, game }: { state: GameState; game: Game }) {
  const [roomName, setRoomName] = useState('');
  const [name, setName] = useState('');
  const [creds, setCreds] = useState<Credentials | null>(null);
  const [historyFor, setHistoryFor] = useState<string | null>(null);
  const [histories, setHistories] = useState<Record<string, PlayerHistory>>({});
  const [askReveal, setAskReveal] = useState(false);
  const [revealPw, setRevealPw] = useState('');
  const rooms = state.rooms ?? [];
  const roomId = state.game.id;
  const phase = state.game.phase;
  const lobby = phase === 'lobby';
  const picked = state.members.filter(m => m.has_picked).length;
  const requests = state.members.filter(m => m.change_request === 'requested').length;

  const createRoom = async () => {
    if (!roomName.trim()) return game.notify('Enter a room name.');
    if (await game.createRoom(roomName)) setRoomName('');
  };
  const add = async () => {
    if (!name.trim()) return game.notify("Enter the player's name.");
    const c = await game.addMember(name);
    if (c) { setCreds(c); setName(''); }
  };
  const reset = async (id: string) => {
    const c = await game.resetPassword(id);
    if (c) setCreds(c);
  };
  const toggleHistory = async (id: string) => {
    if (historyFor === id) return setHistoryFor(null);
    const h = await game.getHistory(id);
    if (h) { setHistories(prev => ({ ...prev, [id]: h })); setHistoryFor(id); }
  };
  const copy = (c: Credentials) =>
    navigator.clipboard?.writeText(shareText(c)).then(() => game.notify('Copied. Paste it into a private message.'), () => game.notify('Could not copy; select the text instead.'));

  return (
    <>
      <div className="page-head">
        <div>
          <div className="section-kicker">HOST CONTROLS</div>
          <h1>Your <em>rooms</em></h1>
          <p>Each room is its own game with its own players, picks, missions and chat.</p>
        </div>
      </div>

      <div className="content-card">
        <div className="section-kicker">ROOMS</div>
        {rooms.length === 0 && <p className="muted">No rooms yet. Create your first one below.</p>}
        {rooms.map(r => (
          <div
            key={r.id}
            onClick={() => game.selectRoom(r.id)}
            style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '10px 12px', margin: '6px 0', borderRadius: 12, cursor: 'pointer', border: r.id === roomId ? '2px solid #8b5cf6' : '1px solid rgba(128,128,128,.35)' }}
          >
            <b style={{ flex: 1 }}>{r.name}</b>
            <small>{r.picked}/{r.players} picked</small>
            <PhaseBadge phase={r.phase} />
          </div>
        ))}
        <form className="add-row" onSubmit={e => { e.preventDefault(); createRoom(); }}>
          <input value={roomName} onChange={e => setRoomName(e.target.value)} placeholder="New room name (e.g. Design team)" maxLength={40} />
          <button type="submit" className="primary"><Plus size={16} /> Create room</button>
        </form>
      </div>

      {roomId && (
        <>
          <div className="content-card">
            <div className="card-head">
              <div><div className="section-kicker">MANAGING: {state.game.name.toUpperCase()}</div><h3>{picked}/{state.members.length} players have picked</h3>{lobby && requests > 0 && <small>{requests} change request{requests > 1 ? 's' : ''} waiting below</small>}</div>
              <PhaseBadge phase={phase} />
            </div>
            <p className="muted">You are the host, not a player. Pairings stay hidden in the list; open a player's <b>History</b> to see what they sent and received.</p>
            {lobby && <button className="primary start-button" onClick={game.startGame}>Start game <ArrowRight size={17} /></button>}
            {phase === 'playing' && !askReveal && (
              <button className="primary start-button" onClick={() => setAskReveal(true)}>Reveal everyone <ArrowRight size={17} /></button>
            )}
            {phase === 'playing' && askReveal && (
              <form
                style={{ marginTop: 16 }}
                onSubmit={async e => {
                  e.preventDefault();
                  if (!revealPw) return game.notify('Enter your host password.');
                  if (await game.revealGame(revealPw)) { setAskReveal(false); setRevealPw(''); }
                }}
              >
                <p className="muted">Revealing shows everyone who picked whom and can't be undone. Enter your host password to confirm.</p>
                <input type="password" autoFocus value={revealPw} onChange={e => setRevealPw(e.target.value)} placeholder="Host password" autoComplete="current-password" />
                <div style={{ display: 'flex', gap: 8, marginTop: 8 }}>
                  <button type="submit" className="primary">Confirm reveal</button>
                  <button type="button" className="small-action" onClick={() => { setAskReveal(false); setRevealPw(''); }}>Cancel</button>
                </div>
              </form>
            )}
            {phase === 'reveal' && state.reveal && (
              <div className="players-grid">
                {state.reveal.map(r => <div className="player-card" key={r.giver_id}><b>{r.giver}</b><small>picked {r.receiver}</small></div>)}
              </div>
            )}
          </div>

          {creds && (
            <div className="content-card">
              <div className="section-kicker">SHARE THIS NOW</div>
              <h3>{creds.display_name}'s login</h3>
              <pre style={{ whiteSpace: 'pre-wrap', margin: '8px 0' }}>{shareText(creds)}</pre>
              <p className="muted">You can see this login again any time in the player list below.</p>
              <div style={{ display: 'flex', gap: 8 }}>
                <button className="primary" onClick={() => copy(creds)}><Copy size={15} /> Copy message</button>
                <button className="small-action" onClick={() => setCreds(null)}>Done</button>
              </div>
            </div>
          )}

          {lobby && (
            <div className="content-card">
              <div className="section-kicker">ADD A PLAYER TO THIS ROOM</div>
              <form className="add-row" onSubmit={e => { e.preventDefault(); add(); }}>
                <input value={name} onChange={e => setName(e.target.value)} placeholder="Player's name" maxLength={24} />
                <button type="submit" className="primary"><Plus size={16} /> Add</button>
              </form>
            </div>
          )}

          <div className="content-card">
            <div className="card-head"><div><div className="section-kicker">THE PLAYERS</div><h3>{state.members.length} in this room</h3></div></div>
            {state.members.length === 0 && <p className="muted">No players yet. Add your first one above.</p>}
            {state.members.map(m => (
              <div key={m.id} style={{ padding: '10px 0', borderBottom: '1px solid rgba(128,128,128,.25)' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                  <b style={{ flex: 1, minWidth: 90 }}>{m.display_name}</b>
                  <span
                    style={{
                      display: 'inline-flex', alignItems: 'center', gap: 4, padding: '4px 10px', borderRadius: 20, fontSize: 11, fontWeight: 700,
                      background: m.has_picked ? '#19342b' : '#2c2836', color: m.has_picked ? '#8fe0b4' : '#a39cb0',
                    }}
                  >
                    {m.has_picked ? <><Check size={12} /> Picked</> : <><Clock size={12} /> Waiting</>}
                  </span>
                  {/* <button className="icon-btn" title="History: tasks sent and received" onClick={() => toggleHistory(m.id)}><History size={15} /></button> */}
                  {m.password && <button className="icon-btn" title="Copy login message" onClick={() => copy({ display_name: m.display_name, username: m.username ?? '', password: m.password!, room_name: state.game.name })}><Copy size={15} /></button>}
                  <button className="icon-btn" title="Generate a new password" onClick={() => window.confirm(`Generate a new password for ${m.display_name}? Their old one stops working.`) && reset(m.id)}><KeyRound size={15} /></button>
                  <button
                    className="icon-btn"
                    title="Remove player"
                    onClick={() => window.confirm(lobby
                      ? `Remove ${m.display_name} from this room?`
                      : `Remove ${m.display_name} while the game is running? Their pick, missions and messages are deleted, and anyone who picked them will have no target.`) && game.removeMember(m.id)}
                  ><Trash2 size={15} /></button>
                </div>
                {lobby && m.has_picked && m.change_request === 'requested' && (
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginTop: 6, flexWrap: 'wrap' }}>
                    <small><b>{m.display_name}</b> wants to change their pick.</small>
                    <button className="small-action" onClick={() => game.allowChange(m.id, true)}>Approve</button>
                    <button className="small-action" onClick={() => game.allowChange(m.id, false)}>Deny</button>
                  </div>
                )}
                {lobby && m.has_picked && m.change_request === 'approved' && (
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginTop: 6 }}>
                    <small>Change approved. Waiting for them to choose again.</small>
                    <button className="small-action" onClick={() => game.allowChange(m.id, false)}>Cancel</button>
                  </div>
                )}
                {lobby && m.has_picked && (m.change_request ?? 'none') === 'none' && (
                  <button className="small-action" style={{ marginTop: 6 }} onClick={() => game.allowChange(m.id, true)}>Allow them to change pick</button>
                )}
                {historyFor === m.id && histories[m.id] && <HistoryPanel h={histories[m.id]} />}
                <div style={{ fontFamily: 'monospace', fontSize: 13, marginTop: 4, opacity: 0.9, wordBreak: 'break-all' }}>
                  User ID: <b>{m.username}</b> &nbsp;·&nbsp; Password: {m.password ? <b>{m.password}</b> : <i>not available (changed by the player, or reset to see a new one)</i>}
                </div>
              </div>
            ))}
          </div>

          <div className="content-card">
            <div className="section-kicker">ROOM TOOLS</div>
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
              {!lobby && (
                <button className="small-action" onClick={() => window.confirm('Start a new round? All picks and missions in this room will be deleted.') && game.resetGame()}>
                  <RotateCcw size={14} /> New round
                </button>
              )}
              <button className="small-action" onClick={() => window.confirm(`Delete the room "${state.game.name}" with all its players, picks, missions and chat? This cannot be undone.`) && game.deleteRoom(roomId)}>
                <Trash2 size={14} /> Delete room
              </button>
            </div>
          </div>
        </>
      )}

      <AccountCard game={game} />
    </>
  );
}
