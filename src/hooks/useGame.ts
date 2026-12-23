import { useCallback, useEffect, useRef, useState } from 'react';
import { rpc } from '../lib/api';
import type { Credentials, GameState, MissionStatus, PlayerHistory } from '../types';

const TOKEN_KEY = 'secret-task-token';
const POLL_MS = 10000;

export function useGame() {
  const [token, setToken] = useState(() => localStorage.getItem(TOKEN_KEY) ?? '');
  const [state, setState] = useState<GameState | null>(null);
  const [loading, setLoading] = useState(Boolean(token));
  const [toast, setToast] = useState('');
  const tokenRef = useRef(token);
  tokenRef.current = token;
  // Host only: which room the host is currently managing.
  const roomRef = useRef<string | null>(null);

  const notify = useCallback((s: string) => setToast(s), []);
  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(''), 3000);
    return () => clearTimeout(t);
  }, [toast]);

  const clearSession = useCallback(() => {
    localStorage.removeItem(TOKEN_KEY);
    roomRef.current = null;
    setToken('');
    setState(null);
  }, []);

  const refresh = useCallback(async () => {
    const t = tokenRef.current;
    if (!t) return;
    try {
      const next = await rpc<GameState>('get_state', { p_token: t, p_room: roomRef.current });
      if (tokenRef.current !== t) return;
      if (next.me.is_host) roomRef.current = next.game.id;
      setState(next);
    } catch (e) {
      if (e instanceof Error && e.message.includes('Not signed in')) clearSession();
    } finally {
      setLoading(false);
    }
  }, [clearSession]);

  // Load on sign-in, then poll while the tab is visible.
  useEffect(() => {
    if (!token) return;
    refresh();
    const id = setInterval(() => { if (!document.hidden) refresh(); }, POLL_MS);
    const onVisible = () => { if (!document.hidden) refresh(); };
    document.addEventListener('visibilitychange', onVisible);
    return () => { clearInterval(id); document.removeEventListener('visibilitychange', onVisible); };
  }, [token, refresh]);

  /** Run a server call with the session token; toast errors; refresh state afterwards. */
  const call = async <T,>(name: string, args: Record<string, unknown> = {}, okMessage?: string): Promise<T | undefined> => {
    try {
      const result = await rpc<T>(name, { p_token: token, ...args });
      if (okMessage) notify(okMessage);
      await refresh();
      return result;
    } catch (e) {
      const msg = e instanceof Error ? e.message : 'Something went wrong.';
      if (msg.includes('Not signed in')) clearSession(); else notify(msg);
      return undefined;
    }
  };

  const login = async (username: string, password: string) => {
    try {
      const { token: t } = await rpc<{ token: string }>('login', { p_username: username, p_password: password });
      localStorage.setItem(TOKEN_KEY, t);
      setLoading(true);
      setToken(t);
      return true;
    } catch (e) {
      notify(e instanceof Error ? e.message : 'Could not sign in.');
      return false;
    }
  };

  const logout = async () => {
    const t = token;
    clearSession();
    try { await rpc('logout', { p_token: t }); } catch { /* token expires on its own */ }
  };

  return {
    state, loading, toast, notify, signedIn: Boolean(token),
    login, logout,
    changePassword: async (oldPw: string, newPw: string) =>
      (await call('change_password', { p_old: oldPw, p_new: newPw }, 'Password changed.')) !== undefined,
    selectRoom: (id: string) => { roomRef.current = id; return refresh(); },
    createRoom: async (name: string) => {
      const r = await call<{ id: string }>('host_create_room', { p_name: name }, 'Room created.');
      if (r) { roomRef.current = r.id; await refresh(); }
      return Boolean(r);
    },
    deleteRoom: (id: string) => { if (roomRef.current === id) roomRef.current = null; return call('host_delete_room', { p_room: id }, 'Room deleted.'); },
    addMember: (name: string) => call<Credentials>('host_add_member', { p_room: roomRef.current, p_display_name: name }),
    resetPassword: (id: string) => call<Credentials>('host_reset_password', { p_member: id }),
    removeMember: (id: string) => call('host_remove_member', { p_member: id }),
    startGame: () => call('host_start', { p_room: roomRef.current }, 'Game started!'),
    revealGame: async (password: string) =>
      (await call('host_reveal', { p_room: roomRef.current, p_password: password }, 'The big reveal!')) !== undefined,
    resetGame: () => call('host_reset_game', { p_room: roomRef.current }, 'New round ready.'),
    savePick: async (receiver: string, image: string | null) =>
      (await call('save_pick', { p_receiver: receiver, p_image: image }, 'Your secret pick is saved.')) !== undefined,
    undoPick: () => call('undo_pick', {}, 'Pick removed. Choose again.'),
    requestChange: () => call('request_change_pick', {}, 'Request sent to the host.'),
    allowChange: (id: string, allow: boolean) => call('host_allow_change', { p_member: id, p_allow: allow }, allow ? 'Change approved.' : 'Request cleared.'),
    setPickImage: (image: string | null) => call('set_pick_image', { p_image: image }, image ? 'Photo saved.' : 'Photo removed.'),
    getPickImage: (giver: string) => call<string | null>('get_pick_image', { p_giver: giver }),
    sendMission: async (title: string, description: string, category: string) =>
      (await call('send_mission', { p_title: title, p_description: description, p_category: category }, 'Secret mission sent!')) !== undefined,
    removeMission: (id: string) => call('remove_mission', { p_mission: id }, 'Task removed.'),
    getHistory: (member: string) => call<PlayerHistory>('host_player_history', { p_member: member }),
    setMissionStatus: (id: string, status: MissionStatus) => call('set_mission_status', { p_mission: id, p_status: status }),
    sendChat: async (body: string) => !body.trim() ? false : (await call('send_message', { p_body: body })) !== undefined,
  };
}

export type Game = ReturnType<typeof useGame>;
