import express from 'express';
import db from '../db/init.js';
import { authRequired, adminRequired, banCheck } from '../middleware/auth.js';
import { notify } from '../utils/notify.js';
import { fmtDateTime } from '../utils/date.js';
import { generateCode, sendVerificationEmail } from '../utils/mailer.js';
import { requireCaptcha } from '../utils/corptcha.js';

const router = express.Router();

// POST /api/registrations/register — register for a tournament
router.post('/register', authRequired, banCheck, (req, res) => {
  const { tournament_id } = req.body;
  if (!tournament_id) return res.status(400).json({ error: '缺少比赛ID' });
  const t = db.prepare('SELECT * FROM tournaments WHERE id = ?').get(tournament_id);
  if (!t) return res.status(404).json({ error: '比赛不存在' });
  if (t.visibility === 'hidden') return res.status(403).json({ error: '该比赛不可报名' });

  // Check if any round in this tournament has already started
  const openRound = db.prepare(`
    SELECT id, name FROM rounds
    WHERE tournament_id = ?
      AND (manual_status = 'open'
           OR (manual_status = 'auto' AND datetime(start_date) <= datetime('now', 'localtime'))
           OR (manual_status = 'auto' AND start_date IS NULL AND datetime(deadline) <= datetime('now', 'localtime')))
    LIMIT 1
  `).get(tournament_id);
  if (openRound) {
    return res.status(403).json({ error: `比赛已开始，赛次「${openRound.name}」已开放或已截止，禁止报名` });
  }

  if (t.registration_deadline) {
    if (new Date(t.registration_deadline) <= new Date()) {
      return res.status(403).json({ error: '报名已截止' });
    }
  }

  if (t.registration_start) {
    if (new Date(t.registration_start) > new Date()) {
      return res.status(403).json({ error: '报名尚未开始' });
    }
  }

  const existing = db.prepare('SELECT id, status, player_number FROM registrations WHERE user_id = ? AND tournament_id = ?').get(req.user.id, tournament_id);
  if (existing) {
    if (existing.status === 'active') return res.status(409).json({ error: '已报名该比赛' });
    if (existing.status === 'cancelled') {
      if (t.prevent_rejoin) return res.status(403).json({ error: '该比赛已开启"取消报名后不可再次报名"，无法重新报名' });
    }
  }

  // Generate player number: tournamentID(2-digit) + 4 random digits, unique per tournament
  const prefix = String(tournament_id).padStart(2, '0');
  let playerNumber;
  let attempts = 0;
  do {
    const randomDigits = Math.floor(1000 + Math.random() * 9000);
    playerNumber = `${prefix}${randomDigits}`;
    attempts++;
    const dup = db.prepare('SELECT 1 FROM registrations WHERE tournament_id = ? AND player_number = ? AND id != ?').get(tournament_id, playerNumber, existing?.id || 0);
    if (!dup) break;
  } while (attempts < 100);

  if (existing && existing.status === 'cancelled') {
    // Reactivate the cancelled registration with a new player_number
    db.prepare("UPDATE registrations SET status = 'active', player_number = ? WHERE id = ?").run(playerNumber, existing.id);
  } else {
    db.prepare('INSERT INTO registrations (user_id, tournament_id, player_number, status) VALUES (?, ?, ?, ?)').run(req.user.id, tournament_id, playerNumber, 'active');
  }
  res.json({ ok: true, message: '报名成功', player_number: playerNumber });
});

// POST /api/registrations/unregister/send-code — send unregister email verification code
router.post('/unregister/send-code', authRequired, requireCaptcha('unregister'), async (req, res) => {
  const user = db.prepare('SELECT email FROM users WHERE id = ?').get(req.user.id);
  if (!user?.email) return res.status(404).json({ error: '用户不存在' });

  // Rate limit: max 1 code per email per 3 minutes (per type, independent)
  const recent = db.prepare(`
    SELECT id FROM verify_codes
    WHERE email = ? AND type = 'cancel_register' AND created_at > datetime('now', '-3 minutes')
  `).get(user.email);
  if (recent) return res.status(429).json({ error: '发送过于频繁，请3分钟后再试' });

  const code = generateCode();
  db.prepare(`
    INSERT INTO verify_codes (email, code, type, expires_at)
    VALUES (?, ?, 'cancel_register', datetime('now', '+5 minutes'))
  `).run(user.email, code);

  const result = await sendVerificationEmail(user.email, code, 'cancel_register');
  res.json({ ok: true, mode: result.mode });
});

// POST /api/registrations/unregister — unregister (soft delete)
router.post('/unregister', authRequired, (req, res) => {
  const { tournament_id, verify_code } = req.body;
  const reg = db.prepare('SELECT id, status FROM registrations WHERE user_id = ? AND tournament_id = ?').get(req.user.id, tournament_id);
  if (!reg) return res.status(404).json({ error: '未找到报名记录' });
  if (reg.status === 'cancelled') return res.status(400).json({ error: '已取消报名' });

  // Email verification gate (user setting, default on)
  const user = db.prepare('SELECT email, cancel_verify FROM users WHERE id = ?').get(req.user.id);
  const needVerify = user?.cancel_verify !== 0;
  if (needVerify) {
    if (!verify_code) return res.status(400).json({ error: '取消报名需要邮箱验证，请输入验证码' });
    const codeRow = db.prepare(`
      SELECT id, code, attempts FROM verify_codes
      WHERE email = ? AND type = 'cancel_register' AND used = 0 AND expires_at > datetime('now')
      ORDER BY id DESC LIMIT 1
    `).get(user.email);
    if (!codeRow) return res.status(400).json({ error: '验证码错误，请重新获取' });
    if (codeRow.attempts >= 3) {
      db.prepare('UPDATE verify_codes SET used = 1 WHERE id = ?').run(codeRow.id);
      return res.status(400).json({ error: '验证码错误次数过多，请重新获取' });
    }
    if (codeRow.code !== verify_code) {
      db.prepare('UPDATE verify_codes SET attempts = attempts + 1 WHERE id = ?').run(codeRow.id);
      const left = 3 - (codeRow.attempts + 1);
      if (left <= 0) {
        db.prepare('UPDATE verify_codes SET used = 1 WHERE id = ?').run(codeRow.id);
        return res.status(400).json({ error: '验证码错误次数过多，请重新获取' });
      }
      return res.status(400).json({ error: `验证码错误，剩余 ${left} 次尝试机会` });
    }
    db.prepare('UPDATE verify_codes SET used = 1 WHERE id = ?').run(codeRow.id);
  }

  // Mark all user submissions for rounds in this tournament as cancelled (soft delete)
  // This preserves approved records for stats/history while excluding them from active rankings
  const roundIds = db.prepare('SELECT id FROM rounds WHERE tournament_id = ?').all(tournament_id);
  if (roundIds.length > 0) {
    const placeholders = roundIds.map(() => '?').join(',');
    db.prepare(`UPDATE submissions SET is_cancelled = 1 WHERE user_id = ? AND round_id IN (${placeholders})`).run(req.user.id, ...roundIds.map(r => r.id));
  }

  db.prepare("UPDATE registrations SET status = 'cancelled', player_number = NULL WHERE user_id = ? AND tournament_id = ?").run(req.user.id, tournament_id);
  res.json({ ok: true });
});

// GET /api/registrations/check?tournament_id=
router.get('/check', authRequired, (req, res) => {
  const reg = db.prepare('SELECT id, status, player_number, created_at FROM registrations WHERE user_id = ? AND tournament_id = ?').get(req.user.id, req.query.tournament_id);
  if (reg) {
    res.json({ registered: reg.status === 'active', cancelled: reg.status === 'cancelled', player_number: reg.player_number, registration: reg });
  } else {
    res.json({ registered: false, cancelled: false, player_number: null, registration: null });
  }
});

// GET /api/registrations/my — current user's registrations
router.get('/my', authRequired, (req, res) => {
  const rows = db.prepare(`
    SELECT r.*, t.name as tournament_name, t.game_title, t.cover_image, t.start_date, t.end_date
    FROM registrations r
    JOIN tournaments t ON t.id = r.tournament_id
    WHERE r.user_id = ?
    ORDER BY r.created_at DESC
  `).all(req.user.id);
  res.json({ registrations: rows });
});

// ---- Admin endpoints ----

// GET /api/registrations/user/:userId — all registrations of a user (any logged-in user may view public profile info)
router.get('/user/:userId', authRequired, (req, res) => {
  const userId = Number(req.params.userId);
  if (!Number.isInteger(userId) || userId <= 0) return res.status(400).json({ error: '参数错误' });
  const rows = db.prepare(`
    SELECT r.*, t.name as tournament_name, t.game_title, t.cover_image, t.start_date, t.end_date
    FROM registrations r
    JOIN tournaments t ON t.id = r.tournament_id
    WHERE r.user_id = ?
    ORDER BY r.created_at DESC
  `).all(userId);
  res.json({ registrations: rows });
});

// GET /api/registrations/admin?tournament_id= — admin view registrations for a tournament
router.get('/admin', authRequired, adminRequired, (req, res) => {
  const { tournament_id, page = 1, pageSize = 20, q } = req.query;
  if (!tournament_id) return res.status(400).json({ error: '缺少比赛ID' });

  const limit = Math.min(Number(pageSize), 100);
  const offset = (Math.max(Number(page), 1) - 1) * limit;

  let countSql = 'SELECT COUNT(*) as total FROM registrations WHERE tournament_id = ? AND status = \'active\'';
  let sql = `
    SELECT r.id, r.user_id, r.created_at, r.player_number,
           u.email, u.nickname
    FROM registrations r
    JOIN users u ON u.id = r.user_id
    WHERE r.tournament_id = ? AND r.status = 'active'
  `;
  let params = [tournament_id];
  let countParams = [tournament_id];

  if (q) {
    const condition = ' AND (u.email LIKE ? OR u.nickname LIKE ?)';
    sql += condition;
    countSql += condition;
    const like = `%${q}%`;
    params.push(like, like);
    countParams.push(like, like);
  }

  sql += ' ORDER BY r.created_at DESC LIMIT ? OFFSET ?';
  params.push(limit, offset);

  const total = db.prepare(countSql).get(...countParams).total;
  const rows = db.prepare(sql).all(...params);
  res.json({ registrations: rows, total, page: Number(page), pageSize: limit });
});

// POST /api/registrations/admin/add — admin add a user to a tournament
router.post('/admin/add', authRequired, adminRequired, (req, res) => {
  const { tournament_id, user_id } = req.body;
  if (!tournament_id || !user_id) return res.status(400).json({ error: '比赛ID和用户ID为必填' });

  const t = db.prepare('SELECT id, name, game_title, start_date FROM tournaments WHERE id = ?').get(tournament_id);
  if (!t) return res.status(404).json({ error: '比赛不存在' });
  const u = db.prepare('SELECT id, nickname FROM users WHERE id = ?').get(user_id);
  if (!u) return res.status(404).json({ error: '用户不存在' });

  const existing = db.prepare('SELECT id, status, player_number FROM registrations WHERE user_id = ? AND tournament_id = ?').get(user_id, tournament_id);
  if (existing) {
    if (existing.status === 'active') return res.status(409).json({ error: '该用户已报名此比赛' });
    // If cancelled, re-activate it (admin override)
    // Always generate a new player_number
    const prefix = String(tournament_id).padStart(2, '0');
    let pn;
    let attempts = 0;
    do {
      const randomDigits = Math.floor(1000 + Math.random() * 9000);
      pn = `${prefix}${randomDigits}`;
      attempts++;
      const dup = db.prepare('SELECT 1 FROM registrations WHERE tournament_id = ? AND player_number = ?').get(tournament_id, pn);
      if (!dup) break;
    } while (attempts < 100);
    db.prepare("UPDATE registrations SET status = 'active', player_number = ? WHERE id = ?").run(pn, existing.id);
    // Scene 6: notify user that admin re-registered them
    notify({
      userId: user_id,
      category: 'tournament',
      title: `重新报名：${t.name}`,
      content: `管理员已将您重新报名「${t.name}」（${t.game_title}），比赛开始时间：${fmtDateTime(t.start_date)}。`,
      relatedId: tournament_id,
      relatedType: 'tournament',
    });
    res.json({ ok: true, message: '已重新激活该用户的报名' });
    return;
  }

  // Generate player number: tournamentID(2-digit) + 4 random digits, unique per tournament
  const prefix = String(tournament_id).padStart(2, '0');
  let playerNumber;
  let attempts = 0;
  do {
    const randomDigits = Math.floor(1000 + Math.random() * 9000);
    playerNumber = `${prefix}${randomDigits}`;
    attempts++;
    const dup = db.prepare('SELECT 1 FROM registrations WHERE tournament_id = ? AND player_number = ?').get(tournament_id, playerNumber);
    if (!dup) break;
  } while (attempts < 100);

  db.prepare('INSERT INTO registrations (user_id, tournament_id, player_number, status) VALUES (?, ?, ?, ?)').run(user_id, tournament_id, playerNumber, 'active');
  // Scene 6: notify user that admin registered them
  notify({
    userId: user_id,
    category: 'tournament',
    title: `报名成功：${t.name}`,
      content: `管理员已为您报名「${t.name}」（${t.game_title}），比赛开始时间：${fmtDateTime(t.start_date)}。`,
    relatedId: tournament_id,
    relatedType: 'tournament',
  });
  res.json({ ok: true, message: '报名添加成功' });
});

// DELETE /api/registrations/admin/:id — admin remove a registration
router.delete('/admin/:id', authRequired, adminRequired, (req, res) => {
  const reg = db.prepare('SELECT * FROM registrations WHERE id = ?').get(req.params.id);
  if (!reg) return res.status(404).json({ error: '报名记录不存在' });
  // Soft delete — clear player_number
  db.prepare("UPDATE registrations SET status = 'cancelled', player_number = NULL WHERE id = ?").run(req.params.id);
  res.json({ ok: true });
});

router.get('/lookup/:player_number', (req, res) => {
  const { player_number } = req.params;
  if (!player_number) return res.status(400).json({ error: '缺少选手编号' });

  // Find registration by player_number (get the most recent one)
  const reg = db.prepare("SELECT * FROM registrations WHERE player_number = ? AND status = 'active' ORDER BY created_at DESC LIMIT 1").get(player_number);
  if (!reg) return res.status(404).json({ error: '未找到该选手编号的报名记录' });

  const tournament = db.prepare('SELECT * FROM tournaments WHERE id = ?').get(reg.tournament_id);
  if (!tournament) return res.status(404).json({ error: '比赛不存在' });

  const user = db.prepare('SELECT id, email, nickname FROM users WHERE id = ?').get(reg.user_id);

  const rounds = db.prepare('SELECT * FROM rounds WHERE tournament_id = ? ORDER BY sort_order ASC').all(tournament.id);
  const results = rounds.map(r => {
    const sub = db.prepare(`
      SELECT id, score_image_urls, self_reported_scores, admin_verified_score, status, reject_reason, submitted_at, reviewed_at, is_cancelled
      FROM submissions
      WHERE user_id = ? AND round_id = ?
      ORDER BY submitted_at DESC LIMIT 1
    `).get(reg.user_id, r.id);
    return {
      round: r,
      submission: sub || null
    };
  });

  res.json({
    player_number: reg.player_number,
    player: user,
    tournament: tournament,
    rounds: results
  });
});

export default router;