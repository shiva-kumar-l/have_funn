import { useState } from 'react';
import { Send } from 'lucide-react';
import type { Game } from '../../hooks/useGame';
import type { GameState } from '../../types';
import MissionCard from '../MissionCard';

const CATEGORIES = ['Funny', 'Creative', 'Social', 'Dare', 'Office', 'Random'];

export default function MissionsTab({ state, game, goOverview }: { state: GameState; game: Game; goOverview: () => void }) {
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [category, setCategory] = useState(CATEGORIES[0]);
  const { my_pick: pick, incoming, outgoing } = state;
  const phase = state.game.phase;

  const send = async () => {
    if (!description.trim()) return game.notify('Describe the task.');
    if (await game.sendMission(title, description, category)) { setTitle(''); setDescription(''); }
  };

  return (
    <>
      <div className="page-head">
        <div>
          <div className="section-kicker">A LITTLE MYSTERY</div>
          <h1>My <em>missions</em></h1>
          <p>Send a task to your person, or complete the one you received.</p>
        </div>
      </div>

      {phase === 'lobby' ? (
        <div className="content-card">
          <h3>{pick ? 'Missions unlock when the host starts' : 'Register your secret person first'}</h3>
          <p className="muted">{pick ? 'Your pick is saved. Hang tight in the waiting room.' : 'Go to Overview to choose the name you got on paper.'}</p>
          {!pick && <button className="primary" onClick={goOverview}>Go to overview</button>}
        </div>
      ) : (
        <>
          {phase === 'playing' && !pick && (
            <div className="content-card"><p className="muted">The person you picked was removed from the game, so you can't send a mission this round.</p></div>
          )}
          {phase === 'playing' && pick && (
            <div className="content-card">
              <div className="section-kicker">SEND A SECRET TASK</div>
              <h3>Your person: {pick?.receiver_name ?? 'Not registered'}</h3>
              <input value={title} onChange={e => setTitle(e.target.value)} placeholder="Mission title (optional)" maxLength={80} />
              <textarea value={description} onChange={e => setDescription(e.target.value)} placeholder="Describe the task…" rows={3} maxLength={500} />
              <select value={category} onChange={e => setCategory(e.target.value)}>
                {CATEGORIES.map(c => <option key={c}>{c}</option>)}
              </select>
              <button className="primary full" onClick={send}><Send size={16} /> Send secret mission</button>
            </div>
          )}
          <div className="mission-columns">
            <div>
              <h3>Tasks I sent</h3>
              {outgoing.length ? outgoing.map(m => <MissionCard key={m.id} mission={m} onRemove={() => window.confirm('Remove this task? Your person will no longer see it.') && game.removeMission(m.id)} />) : <p className="muted">No missions sent yet.</p>}
            </div>
            <div>
              <h3>Tasks I received</h3>
              {incoming.length
                ? incoming.map(m => <MissionCard key={m.id} mission={m} onStatus={s => game.setMissionStatus(m.id, s)} />)
                : <p className="muted">No missions received yet.</p>}
            </div>
          </div>
        </>
      )}
    </>
  );
}
