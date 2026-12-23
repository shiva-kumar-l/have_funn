import { useEffect, useRef, useState } from 'react';
import { LockKeyhole, MessageCircle, Send } from 'lucide-react';
import type { Game } from '../../hooks/useGame';
import type { GameState } from '../../types';

const EMOJIS = ['😂', '🎁', '🤫', '🎉', '👀', '😈'];
const fmtTime = (iso: string) => new Date(iso).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });

export default function ChatTab({ state, game }: { state: GameState; game: Game }) {
  const [text, setText] = useState('');
  const [emojiIdx, setEmojiIdx] = useState(0);
  const listRef = useRef<HTMLDivElement>(null);
  const { messages, members, me } = state;

  useEffect(() => {
    const el = listRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [messages.length]);

  const send = async () => {
    const body = text;
    if (!body.trim()) return;
    setText('');
    if (!(await game.sendChat(body))) setText(body);
  };

  return (
    <>
      <div className="page-head">
        <div>
          <div className="section-kicker">THE GROUP HANGOUT</div>
          <h1>Group <em>chat</em></h1>
          <p>Talk nonsense. Share laughs. Keep the secret.</p>
        </div>
        <span className="online-pill"><i /> {members.length} players</span>
      </div>
      <div className="chat-panel">
        <div className="chat-banner">
          <div className="chat-banner-icon"><MessageCircle /></div>
          <div><b>{state.game.name} lounge</b><small>Everyone on the team can see these messages</small></div>
          <span className="online-dot" />
        </div>
        <div className="chat-messages" ref={listRef}>
          {messages.map(m => {
            const mine = m.sender_id === me.id;
            return (
              <div className={'chat-message ' + (mine ? 'mine' : '')} key={m.id}>
                {!mine && <span className="chat-avatar">{m.name.slice(0, 1)}</span>}
                <div className="bubble-wrap">
                  {!mine && <small>{m.name}</small>}
                  <div className="bubble">{m.body}</div>
                  <time>{fmtTime(m.created_at)}</time>
                </div>
              </div>
            );
          })}
        </div>
        <div className="chat-compose">
          <button className="emoji-button" onClick={() => { setText(v => v + EMOJIS[emojiIdx % EMOJIS.length]); setEmojiIdx(i => i + 1); }} aria-label="Add emoji">☺</button>
          <input
            value={text}
            maxLength={500}
            onChange={e => setText(e.target.value)}
            onKeyDown={e => { if (e.key === 'Enter' && !e.nativeEvent.isComposing) send(); }}
            placeholder="Type something fun…"
          />
          <button className="send-button" onClick={send} aria-label="Send"><Send size={17} /></button>
        </div>
      </div>
      <p className="chat-privacy"><LockKeyhole size={14} /> Group chat is visible to the whole team. Secret picks and mission senders stay private.</p>
    </>
  );
}
