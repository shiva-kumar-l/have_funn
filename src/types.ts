export type Phase = 'lobby' | 'playing' | 'reveal';
export type MissionStatus = 'Sent' | 'Accepted' | 'Completed';

export type Me = { id: string; display_name: string; is_host: boolean };
export type ChangeStatus = 'none' | 'requested' | 'approved';

export type Member = {
  id: string; display_name: string; is_host: boolean; has_picked: boolean;
  /** host only */
  username?: string;
  /** host only; null once the player changed it or for accounts made before this was stored */
  password?: string | null;
  /** host only: has this player asked to change their pick? */
  change_request?: ChangeStatus;
};

export type Mission = {
  id: string;
  title: string;
  description: string;
  category: string;
  status: MissionStatus;
  /** only on missions you sent */
  receiver_name?: string;
};

export type HistoryMission = {
  id: string; title: string; description: string; category: string; status: MissionStatus;
  created_at: number; accepted_at: number | null; completed_at: number | null; removed_at: number | null;
};
export type PlayerHistory = {
  name: string;
  picked: string | null;
  sent: (HistoryMission & { to: string })[];
  received: (HistoryMission & { from: string })[];
};

export type ChatMessage = { id: number; sender_id: string; name: string; body: string; created_at: string };
export type RevealRow = { giver_id: string; giver: string; receiver: string; has_image: boolean };

export type GameState = {
  me: Me;
  game: { id: string | null; name: string; phase: Phase };
  /** host only: every room */
  rooms: RoomSummary[] | null;
  members: Member[];
  my_change: ChangeStatus;
  my_pick: { receiver_id: string; receiver_name: string; has_image: boolean } | null;
  incoming: Mission[];
  outgoing: Mission[];
  messages: ChatMessage[];
  reveal: RevealRow[] | null;
};

export type Credentials = { display_name: string; username: string; password: string; room_name: string };
export type RoomSummary = { id: string; name: string; phase: Phase; players: number; picked: number };
