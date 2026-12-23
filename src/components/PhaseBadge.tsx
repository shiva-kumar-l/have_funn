import type { Phase } from '../types';

const LABELS: Record<Phase, string> = { lobby: 'Waiting room', playing: 'Game live', reveal: 'Reveal' };

export default function PhaseBadge({ phase }: { phase: Phase }) {
  return <span className={'phase ' + phase}>{LABELS[phase]}</span>;
}
