import { Router } from 'express';
import db from '../db/init.js';
import { authRequired, optionalAuth } from '../middleware/auth.js';

const router = Router();

const DAILY_LIMIT = 50;
const TARGET_DAILY_LIMIT = 10;

// POST /api/likes — give a like to another user
router.post('/', authRequired, (req, res) => {
  const target_id = Number(req.body?.target_id);
  if (!Number.isInteger(target_id) || target_id <= 0) {
    return res.status(400).json({ error: '参数错误' });
  }
  if (target_id === req.user.id) {
    return res.status(400).json({ error: '不能给自己点赞' });
  }
  const target = db.prepare('SELECT id, banned FROM users WHERE id = ?').get(target_id);
  if (!target) {
    return res.status(404).json({ error: '用户不存在' });
  }

  const todayTotal = db.prepare(`
    SELECT COUNT(*) AS c FROM likes
    WHERE giver_id = ? AND date(created_at) = date('now', 'localtime')
  `).get(req.user.id);
  if (todayTotal.c >= DAILY_LIMIT) {
    return res.status(400).json({ error: `今日点赞已满 ${DAILY_LIMIT} 个，明天再来吧` });
  }

  const todayToTarget = db.prepare(`
    SELECT COUNT(*) AS c FROM likes
    WHERE giver_id = ? AND target_id = ? AND date(created_at) = date('now', 'localtime')
  `).get(req.user.id, target_id);
  if (todayToTarget.c >= TARGET_DAILY_LIMIT) {
    return res.status(400).json({ error: `今天已给该用户点满 ${TARGET_DAILY_LIMIT} 个赞` });
  }

  db.prepare("INSERT INTO likes (giver_id, target_id, created_at) VALUES (?, ?, datetime('now', 'localtime'))")
    .run(req.user.id, target_id);

  const totals = db.prepare(`
    SELECT
      (SELECT COUNT(*) FROM likes WHERE target_id = ?) AS received,
      (SELECT COUNT(*) FROM likes WHERE giver_id = ? AND date(created_at) = date('now', 'localtime')) AS today_count
  `).get(target_id, req.user.id);

  res.json({
    ok: true,
    received: totals.received,
    today_count: totals.today_count,
    remaining: Math.max(0, DAILY_LIMIT - totals.today_count),
  });
});

// GET /api/likes/log — my like log (given + received)
router.get('/log', authRequired, (req, res) => {
  const given = db.prepare(`
    SELECT l.id, l.target_id AS user_id, u.nickname, u.avatar, l.created_at
    FROM likes l JOIN users u ON u.id = l.target_id
    WHERE l.giver_id = ? ORDER BY l.id DESC LIMIT 100
  `).all(req.user.id);
  const received = db.prepare(`
    SELECT l.id, l.giver_id AS user_id, u.nickname, u.avatar, l.created_at
    FROM likes l JOIN users u ON u.id = l.giver_id
    WHERE l.target_id = ? ORDER BY l.id DESC LIMIT 100
  `).all(req.user.id);
  res.json({ given, received });
});

// GET /api/likes/user/:id — public profile info + like counts (optional auth)
router.get('/user/:id', optionalAuth, (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id <= 0) {
    return res.status(400).json({ error: '参数错误' });
  }
  const user = db.prepare('SELECT id, nickname, avatar, created_at, role FROM users WHERE id = ?').get(id);
  if (!user) {
    return res.status(404).json({ error: '用户不存在' });
  }

  const received = db.prepare('SELECT COUNT(*) AS c FROM likes WHERE target_id = ?').get(id).c;
  const myToday = req.user
    ? db.prepare("SELECT COUNT(*) AS c FROM likes WHERE giver_id = ? AND date(created_at) = date('now', 'localtime')").get(req.user.id).c
    : 0;

  res.json({
    user: {
      id: user.id,
      nickname: user.nickname,
      avatar: user.avatar,
      created_at: user.created_at,
      role: user.role,
    },
    received_likes: received,
    my_today_likes: myToday,
    daily_limit: DAILY_LIMIT,
  });
});

export default router;