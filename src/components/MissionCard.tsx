import { Check } from 'lucide-react';
import type { Mission, MissionStatus } from '../types';

type Props = { mission: Mission; onStatus?: (s: MissionStatus) => void; onRemove?: () => void };

export default function MissionCard({ mission: m, onStatus, onRemove }: Props) {
  return (
    <div className="mission-card">
      <div className="mission-top">
        <span>{m.category}</span>
        <span className={'status ' + m.status.toLowerCase()}>{m.status}</span>
      </div>
      {m.title && <h4>{m.title}</h4>}
      <p>{m.description}</p>
      <small>{onStatus ? 'From a secret person' : 'Sent to ' + m.receiver_name}</small>
      {onRemove && m.status === 'Sent' && (
        <button className="small-action" onClick={onRemove}>Remove (sent by mistake)</button>
      )}
      {onStatus && m.status !== 'Completed' && (
        <button className="small-action" onClick={() => onStatus(m.status === 'Sent' ? 'Accepted' : 'Completed')}>
          {m.status === 'Sent' ? 'Accept mission' : 'Mark completed'} <Check size={14} />
        </button>
      )}
    </div>
  );
}
