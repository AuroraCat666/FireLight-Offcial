import express from 'express';
import db from '../db/init.js';
import { authRequired, adminRequired, optionalAuth } from '../middleware/auth.js';
import { notifyAll } from '../utils/notify.js';
import { fmtDateTime } from '../utils/date.js';

const router = express.Router();

// GET /api/tournaments — public list, supports status filter
router.get('/', optionalAuth, (req, res) => {
  const { status } = req.query;

  let conditions = [];

  // admin sees all including hidden; public sees only visible
  if (req.user?.role !== 'admin') {
    conditions.push("t.visibility = 'visible'");
  }

  // status filter
  if (status === 'ongoing') {
    conditions.push("datetime(t.start_date) <= datetime('now', 'localtime') AND datetime(t.end_date) >= datetime('now', 'localtime')");
  } else if (status === 'upcoming') {
    conditions.push("datetime(t.start_date) > datetime('now', 'localtime')");
  } else if (status === 'ended') {
    conditions.push("datetime(t.end_date) < datetime('now', 'localtime')");
  }

  let whereClause = conditions.length ? 'WHERE ' + conditions.join(' AND ') : '';

  // Count rounds and registrations as subqueries to avoid cartesian product
  const sql = `
    SELECT t.*,
      (SELECT COUNT(*) FROM rounds r WHERE r.tournament_id = t.id) as round_count,
      (SELECT COUNT(*) FROM registrations reg WHERE reg.tournament_id = t.id AND reg.status = 'active') as registration_count
    FROM tournaments t
    ${whereClause}
    ORDER BY t.created_at DESC
  `;

  const items = db.prepare(sql).all();
  res.json({ tournaments: items });
});

// GET /api/tournaments/:id — public detail + nested rounds
router.get('/:id', (req, res) => {
  const t = db.prepare('SELECT * FROM tournaments WHERE id = ?').get(req.params.id);
  if (!t) return res.status(404).json({ error: '比赛不存在' });
  if (t.visibility === 'hidden' && req.user?.role !== 'admin') {
    return res.status(404).json({ error: '比赛不存在' });
  }
  const rounds = db.prepare('SELECT * FROM rounds WHERE tournament_id = ? ORDER BY sort_order ASC').all(t.id);
  // compute effective status for each round
  rounds.forEach(r => {
    if (r.manual_status === 'open') r.effective_status = 'open';
    else if (r.manual_status === 'closed') r.effective_status = 'closed';
    else {
      const now = new Date();
      // If start_date is set and hasn't arrived yet → upcoming
      if (r.start_date) {
        const start = new Date(r.start_date);
        if (now < start) { r.effective_status = 'upcoming'; return; }
      }
      // start_date passed (or not set) and deadline not yet → open
      const deadline = new Date(r.deadline);
      r.effective_status = now < deadline ? 'open' : 'closed';
    }
  });
  // active registration count
  const regCount = db.prepare("SELECT COUNT(*) as c FROM registrations WHERE tournament_id = ? AND status = 'active'").get(t.id);
  res.json({ tournament: t, rounds, registrationCount: regCount.c });
});

// POST /api/tournaments — admin create
router.post('/', authRequired, adminRequired, (req, res) => {
  const { name, cover_image, game_title, start_date, end_date, prize_info, description, visibility, registration_deadline, registration_start, prevent_rejoin } = req.body;
  if (!name || !game_title || !start_date || !end_date) {
    return res.status(400).json({ error: '名称、游戏名称、起止时间为必填' });
  }
  if (!registration_deadline) {
    return res.status(400).json({ error: '报名截止时间为必填' });
  }
  const info = db.prepare(`
    INSERT INTO tournaments (name, cover_image, game_title, start_date, end_date, prize_info, description, visibility, registration_deadline, registration_start, prevent_rejoin)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(name, cover_image || null, game_title, start_date, end_date, prize_info || null, description || null, visibility || 'visible', registration_deadline, registration_start || null, prevent_rejoin ? 1 : 0);
  const tournament = db.prepare('SELECT * FROM tournaments WHERE id = ?').get(info.lastInsertRowid);
  res.json({ tournament });
});

// PUT /api/tournaments/:id — admin update
router.put('/:id', authRequired, adminRequired, (req, res) => {
  const { name, cover_image, game_title, start_date, end_date, prize_info, description, visibility, registration_deadline, registration_start, prevent_rejoin } = req.body;
  const exists = db.prepare('SELECT id FROM tournaments WHERE id = ?').get(req.params.id);
  if (!exists) return res.status(404).json({ error: '比赛不存在' });
  if (registration_deadline === undefined) {
    return res.status(400).json({ error: '报名截止时间为必填' });
  }
  db.prepare(`
    UPDATE tournaments SET name=?, cover_image=?, game_title=?, start_date=?, end_date=?, prize_info=?, description=?, visibility=?, registration_deadline=?, registration_start=?, prevent_rejoin=?
    WHERE id=?
  `).run(name, cover_image || null, game_title, start_date, end_date, prize_info || null, description || null, visibility || 'visible', registration_deadline || null, registration_start || null, prevent_rejoin ? 1 : 0, req.params.id);
  const tournament = db.prepare('SELECT * FROM tournaments WHERE id = ?').get(req.params.id);
  res.json({ tournament });
});

// PATCH /api/tournaments/:id/visibility — admin toggle visibility
router.patch('/:id/visibility', authRequired, adminRequired, (req, res) => {
  const { visibility } = req.body;
  if (!['visible', 'hidden'].includes(visibility)) {
    return res.status(400).json({ error: 'visibility 必须为 visible 或 hidden' });
  }
  const t = db.prepare('SELECT * FROM tournaments WHERE id = ?').get(req.params.id);
  if (!t) return res.status(404).json({ error: '比赛不存在' });
  const wasVisible = t.visibility === 'visible';
  db.prepare('UPDATE tournaments SET visibility = ? WHERE id = ?').run(visibility, req.params.id);
  // Notify all users when tournament becomes visible
  if (!wasVisible && visibility === 'visible') {
    notifyAll({
      category: 'tournament',
      title: `新赛事上线：${t.name}`,
      content: `「${t.name}」现已开放报名！游戏：${t.game_title}。报名截止时间：${fmtDateTime(t.registration_deadline) || fmtDateTime(t.start_date)}。`,
      relatedId: t.id,
      relatedType: 'tournament',
    });
  }
  res.json({ ok: true });
});

// DELETE /api/tournaments/:id — admin delete
router.delete('/:id', authRequired, adminRequired, (req, res) => {
  db.prepare('DELETE FROM tournaments WHERE id = ?').run(req.params.id);
  res.json({ ok: true });
});

export default router;
