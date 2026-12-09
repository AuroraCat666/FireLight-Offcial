import express from 'express';
import db from '../db/init.js';
import { authRequired, adminRequired } from '../middleware/auth.js';
import { notify } from '../utils/notify.js';

const router = express.Router();

// GET /api/rounds?tournament_id=
router.get('/', (req, res) => {
  const { tournament_id } = req.query;
  let rows;
  if (tournament_id) {
    rows = db.prepare('SELECT * FROM rounds WHERE tournament_id = ? ORDER BY sort_order ASC').all(tournament_id);
  } else {
    rows = db.prepare('SELECT * FROM rounds ORDER BY sort_order ASC').all();
  }
  rows.forEach(r => { r.effective_status = computeRoundStatus(r); });
  res.json({ rounds: rows });
});

// GET /api/rounds/:id
router.get('/:id', (req, res) => {
  const round = db.prepare(`
    SELECT r.*, t.name as tournament_name, t.game_title, t.id as tournament_id
    FROM rounds r
    JOIN tournaments t ON t.id = r.tournament_id
    WHERE r.id = ?
  `).get(req.params.id);
  if (!round) return res.status(404).json({ error: '赛次不存在' });
  round.effective_status = computeRoundStatus(round);
  res.json({ round });
});

// POST /api/rounds — admin create
router.post('/', authRequired, adminRequired, (req, res) => {
  const { tournament_id, name, start_date, deadline, submit_requirement, image_count, sort_order, advance_mode, advance_value } = req.body;
  if (!tournament_id || !name || !deadline) {
    return res.status(400).json({ error: '比赛ID、赛次名称、截止时间为必填' });
  }
  const t = db.prepare('SELECT id FROM tournaments WHERE id = ?').get(tournament_id);
  if (!t) return res.status(404).json({ error: '关联比赛不存在' });
  const imgCount = Math.max(1, Math.min(6, image_count || 1));
  const info = db.prepare(`
    INSERT INTO rounds (tournament_id, name, start_date, deadline, submit_requirement, image_count, sort_order, manual_status, advance_mode, advance_value)
    VALUES (?, ?, ?, ?, ?, ?, ?, 'auto', ?, ?)
  `).run(tournament_id, name, start_date || null, deadline, submit_requirement || null, imgCount, sort_order || 0, advance_mode || 'none', advance_value || null);
  const round = db.prepare('SELECT * FROM rounds WHERE id = ?').get(info.lastInsertRowid);
  round.effective_status = computeRoundStatus(round);
  res.json({ round });
});

// PUT /api/rounds/:id — admin update
router.put('/:id', authRequired, adminRequired, (req, res) => {
  const { name, start_date, deadline, submit_requirement, image_count, sort_order, advance_mode, advance_value } = req.body;
  const exists = db.prepare('SELECT id FROM rounds WHERE id = ?').get(req.params.id);
  if (!exists) return res.status(404).json({ error: '赛次不存在' });
  const imgCount = Math.max(1, Math.min(6, image_count || 1));
  db.prepare('UPDATE rounds SET name=?, start_date=?, deadline=?, submit_requirement=?, image_count=?, sort_order=?, advance_mode=?, advance_value=? WHERE id=?')
    .run(name, start_date || null, deadline, submit_requirement || null, imgCount, sort_order || 0, advance_mode || 'none', advance_value || null, req.params.id);
  const round = db.prepare('SELECT * FROM rounds WHERE id = ?').get(req.params.id);
  round.effective_status = computeRoundStatus(round);
  res.json({ round });
});

// PATCH /api/rounds/:id/manual-status — admin override round status
router.patch('/:id/manual-status', authRequired, adminRequired, (req, res) => {
  const { manual_status } = req.body;
  if (!['auto', 'open', 'closed'].includes(manual_status)) {
    return res.status(400).json({ error: 'manual_status 必须为 auto / open / closed' });
  }
  const round = db.prepare('SELECT * FROM rounds WHERE id = ?').get(req.params.id);
  if (!round) return res.status(404).json({ error: '赛次不存在' });
  const t = db.prepare('SELECT name FROM tournaments WHERE id = ?').get(round.tournament_id);
  const prevStatus = round.manual_status || 'auto';
  const oldEffective = computeRoundStatus(round);
  db.prepare('UPDATE rounds SET manual_status = ? WHERE id = ?').run(manual_status, req.params.id);
  const updated = db.prepare('SELECT * FROM rounds WHERE id = ?').get(req.params.id);
  updated.effective_status = computeRoundStatus(updated);
  // Scene 2: round opened (or started early) — notify registered users
  if (manual_status === 'open' && prevStatus !== 'open') {
    notifyRoundStatusChange(round.id, round.name, t.name, 'started', '赛次已开始，现在可以提交成绩了！');
  }
  // Scene 3: round closed early — notify users who have submitted
  else if (manual_status === 'closed' && prevStatus !== 'closed') {
    notifyRoundStatusChange(round.id, round.name, t.name, 'closed_early', '赛次已提前结束，不再接受成绩提交。');
  }
  res.json({ round: updated });
});

// DELETE /api/rounds/:id — admin delete
router.delete('/:id', authRequired, adminRequired, (req, res) => {
  db.prepare('DELETE FROM rounds WHERE id = ?').run(req.params.id);
  res.json({ ok: true });
});

// ---- Songs CRUD ----

function getSongPublishInfo(round) {
  const status = round.song_publish_status || 'hidden';
  if (status === 'published') return { visible: true };
  if (status === 'scheduled') {
    const publishAt = round.song_publish_at ? new Date(round.song_publish_at) : null;
    const now = new Date();
    if (publishAt && now >= publishAt) return { visible: true };
    return { visible: false, publishAt: round.song_publish_at };
  }
  return { visible: false };
}

// GET /api/rounds/:id/songs — public: list songs for a round
router.get('/:id/songs', (req, res) => {
  const round = db.prepare('SELECT * FROM rounds WHERE id = ?').get(req.params.id);
  if (!round) return res.status(404).json({ error: '赛次不存在' });
  const info = getSongPublishInfo(round);
  if (!info.visible) {
    return res.json({ songs: [], publish_status: round.song_publish_status || 'hidden', publish_at: round.song_publish_at || null });
  }
  const songs = db.prepare('SELECT * FROM songs WHERE round_id = ? ORDER BY sort_order ASC').all(req.params.id);
  res.json({ songs, publish_status: 'published', publish_at: null });
});

// GET /api/rounds/:id/songs/admin — admin: list all songs
router.get('/:id/songs/admin', authRequired, adminRequired, (req, res) => {
  const round = db.prepare('SELECT * FROM rounds WHERE id = ?').get(req.params.id);
  if (!round) return res.status(404).json({ error: '赛次不存在' });
  const songs = db.prepare('SELECT * FROM songs WHERE round_id = ? ORDER BY sort_order ASC').all(req.params.id);
  res.json({ songs, publish_status: round.song_publish_status || 'hidden', publish_at: round.song_publish_at || null });
});

// PATCH /api/rounds/:id/song-publish — admin: set song publish status
router.patch('/:id/song-publish', authRequired, adminRequired, (req, res) => {
  const { song_publish_status, song_publish_at } = req.body;
  if (!['hidden', 'scheduled', 'published'].includes(song_publish_status)) {
    return res.status(400).json({ error: 'song_publish_status 必须为 hidden / scheduled / published' });
  }
  const round = db.prepare('SELECT * FROM rounds WHERE id = ?').get(req.params.id);
  if (!round) return res.status(404).json({ error: '赛次不存在' });
  const publishAt = song_publish_status === 'scheduled' ? (song_publish_at || null) : null;
  db.prepare('UPDATE rounds SET song_publish_status = ?, song_publish_at = ? WHERE id = ?')
    .run(song_publish_status, publishAt, req.params.id);
  const updated = db.prepare('SELECT * FROM rounds WHERE id = ?').get(req.params.id);
  updated.effective_status = computeRoundStatus(updated);
  res.json({ round: updated });
});

const VALID_DIFFICULTIES = ['EZ', 'HD', 'IN', 'AT'];

// POST /api/rounds/:id/songs — admin: add song
router.post('/:id/songs', authRequired, adminRequired, (req, res) => {
  const { title, artist, difficulty, chart_level, note, sort_order } = req.body;
  if (!title) return res.status(400).json({ error: '曲目名称为必填' });
  if (!difficulty || !VALID_DIFFICULTIES.includes(difficulty)) {
    return res.status(400).json({ error: '难度必须为 EZ / HD / IN / AT 之一' });
  }
  const level = Number(chart_level);
  if (!chart_level || isNaN(level) || level < 1 || level > 17) {
    return res.status(400).json({ error: '等级必须为 1-17 之间的整数' });
  }
  const round = db.prepare('SELECT id FROM rounds WHERE id = ?').get(req.params.id);
  if (!round) return res.status(404).json({ error: '赛次不存在' });
  const info = db.prepare('INSERT INTO songs (round_id, title, artist, difficulty, chart_level, note, sort_order) VALUES (?, ?, ?, ?, ?, ?, ?)')
    .run(req.params.id, title, artist || null, difficulty, level, note || null, sort_order || 0);
  const song = db.prepare('SELECT * FROM songs WHERE id = ?').get(info.lastInsertRowid);
  res.json({ song });
});

// PUT /api/rounds/:id/songs/:songId — admin update song
router.put('/:id/songs/:songId', authRequired, adminRequired, (req, res) => {
  const { title, artist, difficulty, chart_level, note, sort_order } = req.body;
  if (!difficulty || !VALID_DIFFICULTIES.includes(difficulty)) {
    return res.status(400).json({ error: '难度必须为 EZ / HD / IN / AT 之一' });
  }
  const level = Number(chart_level);
  if (!chart_level || isNaN(level) || level < 1 || level > 17) {
    return res.status(400).json({ error: '等级必须为 1-17 之间的整数' });
  }
  db.prepare('UPDATE songs SET title=?, artist=?, difficulty=?, chart_level=?, note=?, sort_order=? WHERE id=?')
    .run(title, artist || null, difficulty, level, note || null, sort_order || 0, req.params.songId);
  const song = db.prepare('SELECT * FROM songs WHERE id = ?').get(req.params.songId);
  res.json({ song });
});

// DELETE /api/rounds/:id/songs/:songId — admin delete song
router.delete('/:id/songs/:songId', authRequired, adminRequired, (req, res) => {
  db.prepare('DELETE FROM songs WHERE id = ?').run(req.params.songId);
  res.json({ ok: true });
});

// ---- helper: compute effective round status ----
function computeRoundStatus(round) {
  if (round.manual_status === 'open') return 'open';
  if (round.manual_status === 'closed') return 'closed';
  const now = new Date();
  // If start_date is set and hasn't arrived yet → upcoming
  if (round.start_date) {
    const start = new Date(round.start_date);
    if (now < start) return 'upcoming';
    // start_date has passed, check deadline
  }
  // start_date passed (or not set) and deadline not yet → open
  const deadline = new Date(round.deadline);
  if (now < deadline) return 'open';
  return 'closed';
}

/**
 * Notify users about round status changes (started / closed early)
 */
function notifyRoundStatusChange(roundId, roundName, tournamentName, action, detailMsg) {
  // Get all registered users for this tournament
  const users = db.prepare(`
    SELECT DISTINCT u.id, u.nickname
    FROM registrations r
    JOIN users u ON u.id = r.user_id
    JOIN rounds ro ON ro.tournament_id = r.tournament_id
    WHERE ro.id = ? AND r.status = 'active'
  `).all(roundId);

  if (users.length === 0) return;

  const titleMap = {
    started: `赛次开始：${roundName}`,
    closed_early: `赛次提前结束：${roundName}`,
  };

  const actionTitle = titleMap[action] || `赛次状态变更：${roundName}`;

  for (const user of users) {
    notify({
      userId: user.id,
      category: 'tournament',
      title: actionTitle,
      content: `「${tournamentName}」的赛次「${roundName}」${detailMsg}`,
      relatedId: roundId,
      relatedType: 'round',
    });
  }
}

export default router;