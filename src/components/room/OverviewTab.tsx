import { useState } from 'react';
import { Check, Gift, LockKeyhole, Sparkles, Undo2, Users } from 'lucide-react';
import type { Game } from '../../hooks/useGame';
import type { GameState } from '../../types';
import PaperPhoto from '../PaperPhoto';
import PhotoViewer from '../PhotoViewer';
import PhaseBadge from '../PhaseBadge';
import AccountCard from './AccountCard';

export default function OverviewTab({ state, game }: { state: GameState; game: Game }) {
  const { me, members, my_pick: pick, reveal } = state;
  const phase = state.game.phase;
  const picked = members.filter(m => m.has_picked).length;
  const options = members.filter(m => m.id !== me.id);

  const [target, setTarget] = useState('');
  const [image, setImage] = useState<string | null>(null);
  const [myImage, setMyImage] = useState<string | null>(null);
  const [viewing, setViewing] = useState<string | null>(null);

  const save = async () => {
    if (!target) return game.notify('Choose the person you picked.');
    if (await game.savePick(target, image)) { setTarget(''); setImage(null); }
  };
  // Load my own saved photo on demand (it is not part of the polled state).
  const showMyPhoto = async () => setMyImage((await game.getPickImage(me.id)) ?? null);
  const replacePhoto = async (img: string | null) => { await game.setPickImage(img); setMyImage(img); };

  return (
    <>
      <div className="page-head">
        <div>
          <div className="section-kicker">THE CREW IS HERE</div>
          <h1>Game <em>overview</em></h1>
          <p>Everyone's here. Let the secret missions begin.</p>
        </div>
        <PhaseBadge phase={phase} />
      </div>

      <div className="stats-grid" style={{ gridTemplateColumns: 'repeat(2, minmax(0, 1fr))' }}>
        <div className="stat-card"><Users /><b>{members.length}</b><span>Players</span></div>
        <div className="stat-card"><Gift /><b>{state.outgoing.length}</b><span>Missions you sent</span></div>
      </div>

      <div className="content-card">
        <div className="card-head">
          <div>
            <div className="section-kicker">THE SECRET STARTS HERE</div>
            <h3>{phase === 'reveal' ? 'The big reveal' : pick ? 'Your secret person' : phase === 'lobby' ? 'Choose your person' : 'No target this round'}</h3>
          </div>
          <span className="card-icon"><Sparkles /></span>
        </div>

        {phase === 'lobby' && (
          <>
            <div className="progress-line"><span style={{ width: `${members.length ? (picked / members.length) * 100 : 0}%` }} /></div>
            <div className="progress-caption">{picked} of {members.length} players registered</div>
          </>
        )}

        {phase === 'playing' && !pick && (
          <p className="muted">The person you picked was removed from the game, so you have no mission target this round.</p>
        )}

        {phase === 'lobby' && !pick && (
          <>
            <p className="muted">Choose the person whose name you got on paper. Only you will ever see this until the reveal.</p>
            <div className="pick-row">
              <select value={target} onChange={e => setTarget(e.target.value)}>
                <option value="">Choose the person you picked…</option>
                {options.map(m => <option key={m.id} value={m.id}>{m.display_name}</option>)}
              </select>
              <button className="primary" onClick={save}>Save pick</button>
            </div>
            <PaperPhoto value={image} onChange={setImage} onError={game.notify} label="Add a photo of your paper (optional)" />
          </>
        )}

        {pick && phase !== 'reveal' && (
          <>
            <div className="saved-pick">
              <LockKeyhole size={17} />
              <div><small>Your secret person</small><b>{pick.receiver_name}</b></div>
              <Check size={18} />
            </div>
            {pick.has_image && myImage === null && (
              <button className="small-action" onClick={showMyPhoto}>Show my paper photo</button>
            )}
            {myImage && <img src={myImage} alt="Your paper slip" style={{ maxWidth: '100%', maxHeight: 220, borderRadius: 12, margin: '10px 0' }} />}
            {phase === 'lobby' && (
              <>
                <PaperPhoto value={myImage} onChange={replacePhoto} onError={game.notify} label={pick.has_image ? 'Change photo' : 'Add a photo of your paper (optional)'} />
                {state.my_change === 'none' && (
                  <button className="small-action" onClick={game.requestChange}>Ask the host to change my pick</button>
                )}
                {state.my_change === 'requested' && <p className="muted">Waiting for the host to approve a change…</p>}
                {state.my_change === 'approved' && (
                  <button className="small-action" onClick={() => { setMyImage(null); game.undoPick(); }}><Undo2 size={14} /> Change my pick (approved)</button>
                )}
              </>
            )}
          </>
        )}

        {phase === 'reveal' && reveal && (
          <div className="players-grid">
            {reveal.map(r => (
              <div className="player-card" key={r.giver_id}>
                <b>{r.giver}</b>
                <small>picked {r.receiver}</small>
                {r.has_image && <button className="small-action" onClick={async () => setViewing((await game.getPickImage(r.giver_id)) ?? null)}>Paper photo</button>}
              </div>
            ))}
          </div>
        )}

      </div>

      <AccountCard game={game} />
      {viewing && <PhotoViewer src={viewing} onClose={() => setViewing(null)} />}
    </>
  );
}
