import { useEffect, useState } from 'react';
import { Gift, MessageCircle, Settings, Sparkles, Users } from 'lucide-react';
import type { Game } from '../hooks/useGame';
import type { GameState } from '../types';
import PhaseBadge from './PhaseBadge';
import OverviewTab from './room/OverviewTab';
import MissionsTab from './room/MissionsTab';
import ChatTab from './room/ChatTab';
import TeamTab from './room/TeamTab';

type Tab = 'overview' | 'mission' | 'chat' | 'team';

export default function RoomPage({ state, game }: { state: GameState; game: Game }) {
  const [tab, setTab] = useState<Tab>(state.me.is_host ? 'team' : 'overview');
  const { me, members } = state;
  const phase = state.game.phase;

  useEffect(() => { window.scrollTo(0, 0); }, [tab]);

  const tabs: { id: Tab; icon: React.ReactNode; label: string; count?: number }[] = me.is_host
    ? [{ id: 'team', icon: <Settings size={20} />, label: 'Host controls' }]
    : [
        { id: 'overview', icon: <Users size={20} />, label: 'Overview' },
        { id: 'mission', icon: <Gift size={20} />, label: 'Missions', count: state.incoming.length },
        { id: 'chat', icon: <MessageCircle size={20} />, label: 'Chat' },
      ];

  const nav = (id: Tab, icon: React.ReactNode, label: string, extra?: React.ReactNode) => (
    <button className={tab === id ? 'selected' : ''} onClick={() => setTab(id)}>{icon} {label} {extra}</button>
  );

  return (
    <div className="room-layout">
      <aside className="room-side">
        <div className="room-brand">
          <div className="room-emblem"><Gift /></div>
          <div><div className="section-kicker">SIGNED IN AS {me.display_name.toUpperCase()}</div><h2>{state.game.name}</h2></div>
        </div>
        <nav className="room-nav">
          {me.is_host ? nav('team', <Settings size={17} />, 'Host controls') : (
            <>
              {nav('overview', <Users size={17} />, 'Overview')}
              {nav('mission', <Gift size={17} />, 'My missions', <span className="nav-count">{state.incoming.length}</span>)}
              {nav('chat', <MessageCircle size={17} />, 'Group chat')}
            </>
          )}
        </nav>
        <div className="side-people">
          <div className="side-heading">PLAYERS <span>{members.length}</span></div>
          {members.map((p, i) => (
            <div className="person-row" key={p.id}>
              <span className={'mini-avatar av' + (i % 5)}>{p.display_name.slice(0, 1).toUpperCase()}</span>
              <span>{p.display_name}</span>
              <i />
            </div>
          ))}
        </div>
        <div className="side-tip"><Sparkles size={16} /><span>{me.is_host ? 'You run the game from behind the scenes. You are not a player.' : 'Keep your pick a secret. The reveal is worth the wait!'}</span></div>
      </aside>

      <section className="room-main">
        <div className="mobile-room-head">
          <div><span className="section-kicker">{me.display_name}</span><h2>{state.game.name}</h2></div>
          <PhaseBadge phase={phase} />
        </div>
        {tab === 'overview' && <OverviewTab state={state} game={game} />}
        {tab === 'mission' && <MissionsTab state={state} game={game} goOverview={() => setTab('overview')} />}
        {tab === 'chat' && <ChatTab state={state} game={game} />}
        {tab === 'team' && me.is_host && <TeamTab state={state} game={game} />}
      </section>

      {/* Phone navigation: the sidebar is hidden on small screens. */}
      {tabs.length > 1 && (
        <nav className="mobile-nav" aria-label="Sections">
          {tabs.map(t => (
            <button key={t.id} className={tab === t.id ? 'selected' : ''} onClick={() => setTab(t.id)}>
              {t.icon}
              <span>{t.label}</span>
              {!!t.count && <span className="nav-count">{t.count}</span>}
            </button>
          ))}
        </nav>
      )}
    </div>
  );
}
