// Game logic + storage, shared by the local server (server/index.mjs) and Vercel (api/rpc/[name].js).
// Storage: MongoDB when MONGODB_URI is set; else Upstash Redis when KV_REST_API_URL/TOKEN are set; else files in ./data.
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const SESSION_MS = 30 * 24 * 3600 * 1000;
const MAX_IMAGE = 800_000; // characters of data URL; keeps each stored value well under Redis request limits

// ------------------------------------------------------------------ key/value storage
async function makeKv() {
  const mongoUri = process.env.MONGODB_URI;
  if (mongoUri) {
    const { MongoClient } = await import('mongodb');
    // One shared connection per server instance (reused across warm serverless invocations).
    const col = () => (globalThis.__secretTaskMongo ??= new MongoClient(mongoUri, { maxPoolSize: 3, serverSelectionTimeoutMS: 8000 })
      .connect()
      .then(c => c.db(process.env.MONGODB_DB || 'secret_task').collection('kv'))
      .catch(() => { globalThis.__secretTaskMongo = undefined; throw new Error('Cannot reach MongoDB. Check MONGODB_URI and that Atlas Network Access allows your host.'); }));
    return {
      get: async k => (await (await col()).findOne({ _id: k }))?.value ?? null,
      set: async (k, v) => { await (await col()).replaceOne({ _id: k }, { _id: k, value: v }, { upsert: true }); },
      del: async k => { await (await col()).deleteOne({ _id: k }); },
    };
  }
  const url = process.env.KV_REST_API_URL || process.env.UPSTASH_REDIS_REST_URL;
  const token = process.env.KV_REST_API_TOKEN || process.env.UPSTASH_REDIS_REST_TOKEN;
  if (url && token) {
    const cmd = async (...args) => {
      const res = await fetch(url, { method: 'POST', headers: { Authorization: 'Bearer ' + token }, body: JSON.stringify(args) });
      const body = await res.json().catch(() => ({}));
      if (!res.ok || body.error) throw new Error('Storage error: ' + (body.error ?? res.status));
      return body.result;
    };
    return {
      get: async k => { const v = await cmd('GET', k); return v == null ? null : JSON.parse(v); },
      set: (k, v) => cmd('SET', k, JSON.stringify(v)),
      del: k => cmd('DEL', k),
    };
  }
  if (process.env.VERCEL) {
    const msg = 'No database connected. In Vercel add the MONGODB_URI environment variable (MongoDB Atlas connection string), then redeploy.';
    const no = async () => { throw new Error(msg); };
    return { get: no, set: no, del: no };
  }
  const dir = process.env.DATA_DIR || path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'data');
  const file = k => path.join(dir, k.replace(/[^a-zA-Z0-9_-]/g, '_') + '.json');
  return {
    get: async k => { try { return JSON.parse(fs.readFileSync(file(k), 'utf8')); } catch { return null; } },
    set: async (k, v) => { fs.mkdirSync(dir, { recursive: true }); const t = file(k) + '.tmp'; fs.writeFileSync(t, JSON.stringify(v)); fs.renameSync(t, file(k)); },
    del: async k => { try { fs.unlinkSync(file(k)); } catch { /* already gone */ } },
  };
}
const kv = await makeKv();
const imgKey = giver => 'img:' + giver;

// ------------------------------------------------------------------ per-request state
let db = null;
let dirty = false;
const save = () => { dirty = true; };
const emptyDb = () => ({ members: [], sessions: [], rooms: [], picks: [], missions: [], messages: [], nextMsgId: 1 });

async function loadDb() {
  const stored = await kv.get('db');
  const d = { ...emptyDb(), ...(stored ?? {}) };
  // Older data kept photos inline; move them to their own keys.
  for (const p of d.picks) {
    if (p.paper_image) { await kv.set(imgKey(p.giver_id), p.paper_image); delete p.paper_image; p.has_image = true; dirty = true; }
  }
  // Older data had a single game; turn it into the first room.
  if (stored && !stored.rooms) {
    const players = d.members.filter(m => !m.is_host);
    if (players.length || d.picks.length || d.missions.length) {
      const room = { id: crypto.randomUUID(), name: stored.game?.name || 'Room 1', phase: stored.game?.phase || 'lobby' };
      d.rooms.push(room);
      players.forEach(m => { m.room_id = room.id; });
      [d.picks, d.missions, d.messages].forEach(list => list.forEach(x => { x.room_id = room.id; }));
    }
    delete d.game;
    dirty = true;
  }
  return d;
}

// ------------------------------------------------------------------ helpers
const fail = msg => { throw new Error(msg); };
const hashPw = pw => { const salt = crypto.randomBytes(16); return salt.toString('hex') + ':' + crypto.scryptSync(pw, salt, 32).toString('hex'); };
const checkPw = (pw, stored) => {
  const [salt, hash] = stored.split(':');
  return crypto.timingSafeEqual(crypto.scryptSync(pw, Buffer.from(salt, 'hex'), 32), Buffer.from(hash, 'hex'));
};
const ALPHABET = 'abcdefghjkmnpqrstuvwxyz23456789';
const randomPassword = () => Array.from({ length: 8 }, () => ALPHABET[crypto.randomInt(ALPHABET.length)]).join('');
const slug = s => s.toLowerCase().replace(/[^a-z0-9]/g, '') || 'user';
// The user ID is simply the player's name (lowercase, letters and numbers only).
function newUsername(name) {
  const u = name.toLowerCase().replace(/[^a-z0-9]/g, '');
  if (!u) fail('Use letters or numbers in the name.');
  if (db.members.some(m => m.username === u)) fail(`The user ID "${u}" is already taken. Use a slightly different name (for example add a surname).`);
  return u;
}
const byId = id => db.members.find(m => m.id === id);
function member(token) {
  const s = db.sessions.find(s => s.token === token && s.expires > Date.now());
  return (s && byId(s.member_id)) || fail('Not signed in');
}
const host = token => { const m = member(token); if (!m.is_host) fail('Only the host can do that.'); return m; };
// The host only administers; players belong to exactly one room.
const notHost = m => { if (m.is_host) fail('The host does not play. Only players can do that.'); return m; };
const roomById = id => db.rooms.find(r => r.id === id);
const roomOf = m => roomById(m.room_id) ?? fail('Your room no longer exists. Ask the host.');
const hostRoom = id => roomById(id) ?? fail('Choose a room first.');
const players = roomId => db.members.filter(m => !m.is_host && m.room_id === roomId);
const hasPick = m => db.picks.some(p => p.giver_id === m.id);
const checkImage = img => { if (img != null && (typeof img !== 'string' || !img.startsWith('data:image/') || img.length > MAX_IMAGE)) fail('Image must be a picture under about 600 KB.'); };
const text = (v, max, what) => { const t = String(v ?? '').trim(); if (!t || t.length > max) fail(`${what} must be 1-${max} characters.`); return t; };
const creds = (m, pw) => ({ display_name: m.display_name, username: m.username, password: pw, room_name: roomById(m.room_id)?.name ?? '' });
const sleep = ms => new Promise(r => setTimeout(r, ms));
const pruneSessions = () => {
  const before = db.sessions.length;
  db.sessions = db.sessions.filter(s => s.expires > Date.now());
  if (db.sessions.length !== before) save();
};
/** Remove everything a set of players owns (picks and their photos, missions, messages, sessions, accounts). */
async function purgePlayers(ids) {
  const set = new Set(ids);
  for (const p of db.picks) if (set.has(p.giver_id) || set.has(p.receiver_id)) await kv.del(imgKey(p.giver_id));
  db.picks = db.picks.filter(p => !set.has(p.giver_id) && !set.has(p.receiver_id));
  db.missions = db.missions.filter(x => !set.has(x.sender_id) && !set.has(x.receiver_id));
  db.messages = db.messages.filter(x => !set.has(x.sender_id));
  db.sessions = db.sessions.filter(s => !set.has(s.member_id));
  db.members = db.members.filter(m => !set.has(m.id));
}

// ------------------------------------------------------------------ API
const api = {
  status: () => ({ has_host: db.members.some(m => m.is_host) }),

  setup_host({ p_username, p_password, p_display_name }) {
    if (db.members.some(m => m.is_host)) fail('A host already exists.');
    const username = slug(text(p_username, 24, 'User ID'));
    if (String(p_password ?? '').length < 6) fail('Use a password of at least 6 characters.');
    db.members.push({ id: crypto.randomUUID(), username, display_name: text(p_display_name, 24, 'Name'), password_hash: hashPw(p_password), is_host: true, created_at: Date.now() });
    save(); return {};
  },

  async login({ p_username, p_password }) {
    const m = db.members.find(x => x.username === String(p_username ?? '').trim().toLowerCase());
    if (!m || !checkPw(String(p_password ?? ''), m.password_hash)) { await sleep(1000); fail('Wrong user id or password.'); }
    pruneSessions();
    const token = crypto.randomBytes(32).toString('hex');
    db.sessions.push({ token, member_id: m.id, expires: Date.now() + SESSION_MS });
    save(); return { token };
  },
  logout({ p_token }) { db.sessions = db.sessions.filter(s => s.token !== p_token); save(); return null; },
  change_password({ p_token, p_old, p_new }) {
    const m = member(p_token);
    if (!checkPw(String(p_old ?? ''), m.password_hash)) fail('Current password is wrong.');
    if (String(p_new ?? '').length < 6) fail('New password must be at least 6 characters.');
    m.password_hash = hashPw(p_new);
    delete m.shared_password; // the host's copy is no longer valid
    save(); return null;
  },

  // ---- host: rooms
  host_create_room({ p_token, p_name }) {
    host(p_token);
    const name = text(p_name, 40, 'Room name');
    if (db.rooms.some(r => r.name.toLowerCase() === name.toLowerCase())) fail('You already have a room with that name.');
    const room = { id: crypto.randomUUID(), name, phase: 'lobby' };
    db.rooms.push(room); save(); return { id: room.id };
  },
  async host_delete_room({ p_token, p_room }) {
    host(p_token);
    hostRoom(p_room);
    await purgePlayers(players(p_room).map(m => m.id));
    db.rooms = db.rooms.filter(r => r.id !== p_room);
    db.missions = db.missions.filter(x => x.room_id !== p_room);
    db.messages = db.messages.filter(x => x.room_id !== p_room);
    save(); return null;
  },

  // ---- host: players
  host_add_member({ p_token, p_room, p_display_name }) {
    host(p_token);
    const room = hostRoom(p_room);
    if (room.phase !== 'lobby') fail('Players can only be added before the game starts.');
    const name = text(p_display_name, 24, 'Name');
    if (players(room.id).some(m => m.display_name.toLowerCase() === name.toLowerCase())) fail('That name is already in this room.');
    const pw = randomPassword();
    const m = { id: crypto.randomUUID(), username: newUsername(name), display_name: name, password_hash: hashPw(pw), shared_password: pw, is_host: false, room_id: room.id, created_at: Date.now() };
    db.members.push(m); save(); return creds(m, pw);
  },
  host_reset_password({ p_token, p_member }) {
    host(p_token);
    const m = byId(p_member);
    if (!m || m.is_host) fail('Unknown player.');
    const pw = randomPassword();
    m.password_hash = hashPw(pw);
    m.shared_password = pw;
    db.sessions = db.sessions.filter(s => s.member_id !== m.id);
    save(); return creds(m, pw);
  },
  async host_remove_member({ p_token, p_member }) {
    host(p_token);
    const m = byId(p_member);
    if (!m || m.is_host) fail('Unknown player.');
    await purgePlayers([m.id]);
    save(); return null;
  },

  // ---- host: game control (per room)
  host_start({ p_token, p_room }) {
    host(p_token);
    const room = hostRoom(p_room);
    if (room.phase !== 'lobby') fail('The game has already started.');
    const ps = players(room.id);
    if (ps.length < 3) fail('You need at least 3 players in this room.');
    const missing = ps.filter(m => !hasPick(m)).map(m => m.display_name);
    if (missing.length) fail('Still waiting for picks from: ' + missing.join(', '));
    room.phase = 'playing'; save(); return null;
  },
  async host_reveal({ p_token, p_room, p_password }) {
    const h = host(p_token);
    // Revealing can't be undone, so the host must re-enter their password.
    if (!checkPw(String(p_password ?? ''), h.password_hash)) { await sleep(1000); fail('Wrong host password. Nothing was revealed.'); }
    const room = hostRoom(p_room);
    if (room.phase !== 'playing') fail('The game is not live.');
    room.phase = 'reveal'; save(); return null;
  },
  async host_reset_game({ p_token, p_room }) {
    host(p_token);
    const room = hostRoom(p_room);
    for (const p of db.picks.filter(p => p.room_id === room.id)) await kv.del(imgKey(p.giver_id));
    db.picks = db.picks.filter(p => p.room_id !== room.id);
    db.missions = db.missions.filter(x => x.room_id !== room.id);
    players(room.id).forEach(m => { delete m.change_request; });
    room.phase = 'lobby'; save(); return null;
  },

  // ---- players: picks
  async save_pick({ p_token, p_receiver, p_image = null }) {
    const m = notHost(member(p_token));
    const room = roomOf(m);
    if (room.phase !== 'lobby') fail('Picks are locked once the game starts.');
    if (p_receiver === m.id) fail('You cannot pick yourself.');
    const target = byId(p_receiver);
    if (!target || target.is_host || target.room_id !== room.id) fail('That person is not a player in your room.');
    if (hasPick(m)) fail('You already saved a pick. Undo it first to change it.');
    if (db.picks.some(p => p.receiver_id === p_receiver)) fail("You can't pick that person. Please choose someone else.");
    checkImage(p_image);
    if (p_image) await kv.set(imgKey(m.id), p_image);
    db.picks.push({ giver_id: m.id, receiver_id: p_receiver, room_id: room.id, has_image: Boolean(p_image) });
    save(); return null;
  },
  // A saved pick can only be changed after the host approves.
  request_change_pick({ p_token }) {
    const m = notHost(member(p_token));
    if (roomOf(m).phase !== 'lobby') fail('Picks are locked once the game starts.');
    if (!hasPick(m)) fail('You have not saved a pick yet.');
    if (m.change_request === 'approved') fail('The host already approved a change.');
    m.change_request = 'requested'; save(); return null;
  },
  host_allow_change({ p_token, p_member, p_allow }) {
    host(p_token);
    const m = byId(p_member);
    if (!m || m.is_host) fail('Unknown player.');
    if (roomOf(m).phase !== 'lobby') fail('Picks are locked once the game starts.');
    if (p_allow) {
      if (!hasPick(m)) fail(`${m.display_name} has no saved pick to change.`);
      m.change_request = 'approved';
    } else delete m.change_request;
    save(); return null;
  },
  async undo_pick({ p_token }) {
    const m = notHost(member(p_token));
    if (roomOf(m).phase !== 'lobby') fail('Picks are locked once the game starts.');
    if (m.change_request !== 'approved') fail('Ask the host to approve a change first.');
    await kv.del(imgKey(m.id));
    db.picks = db.picks.filter(p => p.giver_id !== m.id);
    delete m.change_request; save(); return null;
  },
  async set_pick_image({ p_token, p_image }) {
    const m = notHost(member(p_token));
    checkImage(p_image);
    const pick = db.picks.find(p => p.giver_id === m.id) ?? fail('Save your pick first.');
    if (p_image) await kv.set(imgKey(m.id), p_image); else await kv.del(imgKey(m.id));
    pick.has_image = Boolean(p_image); save(); return null;
  },
  async get_pick_image({ p_token, p_giver }) {
    const m = member(p_token);
    const pick = db.picks.find(p => p.giver_id === p_giver);
    if (!pick) return null;
    if (p_giver !== m.id) {
      if (!m.is_host && pick.room_id !== m.room_id) fail('Not allowed.');
      if (roomById(pick.room_id)?.phase !== 'reveal') fail('Photos are revealed at the end of the game.');
    }
    return pick.has_image ? await kv.get(imgKey(p_giver)) : null;
  },

  // ---- players: missions and chat
  send_mission({ p_token, p_title, p_description, p_category }) {
    const m = notHost(member(p_token));
    if (roomOf(m).phase !== 'playing') fail('Missions can be sent while the game is live.');
    const pick = db.picks.find(p => p.giver_id === m.id) ?? fail('You have no pick registered.');
    db.missions.push({ id: crypto.randomUUID(), room_id: m.room_id, sender_id: m.id, receiver_id: pick.receiver_id, title: String(p_title ?? '').trim().slice(0, 80), description: text(p_description, 500, 'Task description'), category: String(p_category || 'Funny').slice(0, 20), status: 'Sent', created_at: Date.now() });
    save(); return null;
  },
  set_mission_status({ p_token, p_mission, p_status }) {
    const m = notHost(member(p_token));
    const ms = db.missions.find(x => x.id === p_mission && x.receiver_id === m.id) ?? fail('Mission not found.');
    if (!((ms.status === 'Sent' && p_status === 'Accepted') || (ms.status === 'Accepted' && p_status === 'Completed'))) fail('That status change is not allowed.');
    ms.status = p_status;
    ms[p_status === 'Accepted' ? 'accepted_at' : 'completed_at'] = Date.now();
    save(); return null;
  },
  // A sender can take back a task by mistake until the receiver accepts it. The host keeps it in history.
  remove_mission({ p_token, p_mission }) {
    const m = notHost(member(p_token));
    const ms = db.missions.find(x => x.id === p_mission && x.sender_id === m.id && !x.removed_at) ?? fail('Mission not found.');
    if (ms.status !== 'Sent') fail('The receiver already accepted this task, so it can no longer be removed.');
    ms.removed_at = Date.now(); save(); return null;
  },
  send_message({ p_token, p_body }) {
    const m = notHost(member(p_token));
    roomOf(m);
    db.messages.push({ id: db.nextMsgId++, room_id: m.room_id, sender_id: m.id, body: text(p_body, 500, 'Message'), created_at: new Date().toISOString() });
    if (db.messages.length > 2000) db.messages = db.messages.slice(-2000);
    save(); return null;
  },

  // Host only: everything one player sent and received, including tasks that were taken back.
  host_player_history({ p_token, p_member }) {
    host(p_token);
    const m = byId(p_member);
    if (!m || m.is_host) fail('Unknown player.');
    const name = id => byId(id)?.display_name ?? '(removed player)';
    const row = x => ({ id: x.id, title: x.title, description: x.description, category: x.category, status: x.status, created_at: x.created_at, accepted_at: x.accepted_at ?? null, completed_at: x.completed_at ?? null, removed_at: x.removed_at ?? null });
    const pick = db.picks.find(p => p.giver_id === m.id);
    return {
      name: m.display_name,
      picked: pick ? name(pick.receiver_id) : null,
      sent: db.missions.filter(x => x.sender_id === m.id).map(x => ({ ...row(x), to: name(x.receiver_id) })),
      received: db.missions.filter(x => x.receiver_id === m.id).map(x => ({ ...row(x), from: name(x.sender_id) })),
    };
  },

  get_state({ p_token, p_room }) {
    const m = member(p_token);
    const room = m.is_host ? (roomById(p_room) ?? db.rooms[0] ?? null) : roomOf(m);
    const rid = room?.id;
    const roomPicks = db.picks.filter(p => p.room_id === rid);
    const mine = roomPicks.find(p => p.giver_id === m.id);
    const name = id => byId(id)?.display_name ?? '?';
    const mission = x => ({ id: x.id, title: x.title, description: x.description, category: x.category, status: x.status });
    return {
      me: { id: m.id, display_name: m.display_name, is_host: m.is_host },
      game: { id: rid ?? null, name: room?.name ?? 'No room yet', phase: room?.phase ?? 'lobby' },
      rooms: m.is_host ? db.rooms.map(r => ({ id: r.id, name: r.name, phase: r.phase, players: players(r.id).length, picked: players(r.id).filter(hasPick).length })) : null,
      members: players(rid).map(x => ({ id: x.id, display_name: x.display_name, is_host: false, has_picked: hasPick(x), ...(m.is_host ? { username: x.username, password: x.shared_password ?? null, change_request: x.change_request ?? 'none' } : {}) })),
      my_change: m.change_request ?? 'none',
      my_pick: mine ? { receiver_id: mine.receiver_id, receiver_name: name(mine.receiver_id), has_image: Boolean(mine.has_image) } : null,
      incoming: db.missions.filter(x => x.receiver_id === m.id && !x.removed_at).map(mission),
      outgoing: db.missions.filter(x => x.sender_id === m.id && !x.removed_at).map(x => ({ ...mission(x), receiver_name: name(x.receiver_id) })),
      messages: db.messages.filter(x => x.room_id === rid).slice(-200).map(x => ({ id: x.id, sender_id: x.sender_id, name: name(x.sender_id), body: x.body, created_at: x.created_at })),
      reveal: room?.phase === 'reveal' ? roomPicks.map(p => ({ giver_id: p.giver_id, giver: name(p.giver_id), receiver: name(p.receiver_id), has_image: Boolean(p.has_image) })) : null,
    };
  },
};

export const has = name => typeof name === 'string' && Object.hasOwn(api, name);

// Requests run one at a time per process so read-modify-write cycles don't overlap.
let chain = Promise.resolve();
export function handle(name, args) {
  const run = chain.then(async () => {
    dirty = false;
    db = await loadDb();
    const out = await api[name](args ?? {});
    if (dirty) await kv.set('db', db);
    return out ?? null;
  });
  chain = run.catch(() => {});
  return run;
}
