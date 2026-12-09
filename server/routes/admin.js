import express from 'express';
import bcrypt from 'bcryptjs';
import db from '../db/init.js';
import { authRequired, adminRequired, rootRequired } from '../middleware/auth.js';
import { notify, notifyAll } from '../utils/notify.js';

const router = express.Router();

// All routes require admin
router.use(authRequired, adminRequired);

// Helper: check if target user is root admin
function isRootUser(userId) {
  const row = db.prepare('SELECT is_root FROM users WHERE id = ?').get(userId);
  return row && row.is_root === 1;
}

// Helper: permission check for admin managing users
function canManageTarget(req, res, targetId) {
  const targetUser = db.prepare('SELECT is_root, role FROM users WHERE id = ?').get(targetId);
  if (!targetUser) {
    res.status(404).json({ error: '用户不存在' });
    return false;
  }
  // Root admin cannot ban/unban themselves
  if (req.user.is_root === 1 && req.user.id === targetId) {
    res.status(403).json({ error: '根管理员无法封禁或解封自己' });
    return false;
  }
  // Non-root admin: can only ban users (role=user), cannot ban any admin (role=admin)
  if (req.user.is_root !== 1) {
    if (targetUser.role === 'admin') {
      res.status(403).json({ error: '您无法封禁或解封管理员账号' });
      return false;
    }
  }
  return true;
}

// === Root-only: User Management ===

// GET /api/admin/users — with pagination, ordered by id DESC
router.get('/users', rootRequired, (req, res) => {
  const { q, page = 1, pageSize = 20 } = req.query;
  const limit = Math.min(Number(pageSize), 100);
  const offset = (Math.max(Number(page), 1) - 1) * limit;
  let countSql = 'SELECT COUNT(*) as total FROM users';
  let sql = `
    SELECT id, email, nickname, avatar, role, is_root, banned, ban_until, created_at
    FROM users
  `;
  let params = [];
  let countParams = [];
  if (q) {
    const condition = ' WHERE email LIKE ? OR nickname LIKE ?';
    sql += condition;
    countSql += condition;
    const like = `%${q}%`;
    params = [like, like];
    countParams = [like, like];
  }
  sql += ' ORDER BY id DESC LIMIT ? OFFSET ?';
  params.push(limit, offset);

  const total = db.prepare(countSql).get(...countParams).total;
  const rows = db.prepare(sql).all(...params);

  // Check if temporary bans have expired
  const now = new Date();
  rows.forEach(r => {
    if (r.banned && r.ban_until) {
      if (new Date(r.ban_until) <= now) {
        db.prepare('UPDATE users SET banned = 0, ban_until = NULL WHERE id = ?').run(r.id);
        r.banned = 0;
        r.ban_until = null;
      }
    }
  });
  res.json({ users: rows, total, page: Number(page), pageSize: limit });
});

// POST /api/admin/users — admin create new user
router.post('/users', rootRequired, (req, res) => {
  const { email, password, nickname, role } = req.body;
  if (!email || !password || !nickname) {
    return res.status(400).json({ error: '邮箱、密码和昵称为必填' });
  }
  const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
  if (!emailRegex.test(email)) {
    return res.status(400).json({ error: '邮箱格式不正确' });
  }
  if (password.length < 6) {
    return res.status(400).json({ error: '密码长度至少6位' });
  }
  const exists = db.prepare('SELECT id FROM users WHERE email = ?').get(email);
  if (exists) return res.status(409).json({ error: '该邮箱已注册' });
  const hash = bcrypt.hashSync(password, 10);
  const info = db.prepare('INSERT INTO users (email, password, nickname, role) VALUES (?, ?, ?, ?)').run(
    email, hash, nickname, role || 'user'
  );
  const user = db.prepare('SELECT id, email, nickname, role, created_at FROM users WHERE id = ?').get(info.lastInsertRowid);
  res.json({ user });
});

// PUT /api/admin/users/:id/ban — ban with optional duration
router.put('/users/:id/ban', rootRequired, (req, res) => {
  const { duration } = req.body;
  if (!canManageTarget(req, res, Number(req.params.id))) return;
  const user = db.prepare('SELECT id, email, nickname FROM users WHERE id = ?').get(req.params.id);
  let banUntil = null;
  if (duration && Number(duration) > 0) {
    const d = new Date();
    d.setHours(d.getHours() + Number(duration));
    banUntil = d.toISOString();
  }
  db.prepare('UPDATE users SET banned = 1, ban_until = ? WHERE id = ?').run(banUntil, req.params.id);
  const label = duration && Number(duration) > 0
    ? `封禁至 ${new Date(banUntil).toLocaleString('zh-CN')}`
    : '永久封禁';
  notify({
    userId: Number(req.params.id),
    category: 'ban',
    title: '账号被封禁',
    content: `您的账号已被${label}。如有疑问请联系管理员。`,
    relatedId: Number(req.params.id),
    relatedType: 'user',
  });
  res.json({ ok: true, ban_until: banUntil });
});

// PUT /api/admin/users/:id/unban
router.put('/users/:id/unban', rootRequired, (req, res) => {
  if (!canManageTarget(req, res, Number(req.params.id))) return;
  db.prepare('UPDATE users SET banned = 0, ban_until = NULL WHERE id = ?').run(req.params.id);
  notify({
    userId: Number(req.params.id),
    category: 'ban',
    title: '账号已解封',
    content: '您的账号已解除封禁，现在可以正常使用了。',
    relatedId: Number(req.params.id),
    relatedType: 'user',
  });
  res.json({ ok: true });
});

// PUT /api/admin/users/:id — edit user info (nickname, email, role, password optional)
router.put('/users/:id', adminRequired, (req, res) => {
  const { nickname, email, role, password, avatar } = req.body;
  const target = db.prepare('SELECT id, email, nickname, role, is_root FROM users WHERE id = ?').get(req.params.id);
  if (!target) return res.status(404).json({ error: '用户不存在' });
  // Non-root admin cannot manage root admin
  if (req.user.is_root !== 1 && target.is_root === 1) {
    return res.status(403).json({ error: '无法管理根管理员账号' });
  }
  // Only root admin can change role of admin users
  const roleChanging = role && role !== target.role;
  if (roleChanging && req.user.is_root !== 1 && (target.role === 'admin' || role === 'admin')) {
    return res.status(403).json({ error: '只有根管理员可以修改管理员角色' });
  }

  const updates = [];
  const params = [];

  if (email) {
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!emailRegex.test(email)) {
      return res.status(400).json({ error: '邮箱格式不正确' });
    }
    const dup = db.prepare('SELECT id FROM users WHERE email = ? AND id != ?').get(email, req.params.id);
    if (dup) return res.status(409).json({ error: '该邮箱已被其他用户使用' });
    updates.push('email = ?');
    params.push(email);
  }

  if (nickname) {
    updates.push('nickname = ?');
    params.push(nickname);
  }

  if (avatar !== undefined) {
    updates.push('avatar = ?');
    params.push(avatar);
  }

  if (role && ['user', 'admin'].includes(role)) {
    updates.push('role = ?');
    params.push(role);
  }

  if (password) {
    if (password.length < 6) {
      return res.status(400).json({ error: '密码长度至少6位' });
    }
    const hash = bcrypt.hashSync(password, 10);
    updates.push('password = ?');
    params.push(hash);
  }

  if (updates.length === 0) {
    return res.status(400).json({ error: '没有需要更新的字段' });
  }

  params.push(req.params.id);
  db.prepare(`UPDATE users SET ${updates.join(', ')} WHERE id = ?`).run(...params);

  const updated = db.prepare('SELECT id, email, nickname, avatar, role, created_at FROM users WHERE id = ?').get(req.params.id);
  res.json({ user: updated });
});

// DELETE /api/admin/users/:id — delete user
router.delete('/users/:id', rootRequired, (req, res) => {
  const target = db.prepare('SELECT id, role, is_root FROM users WHERE id = ?').get(req.params.id);
  if (!target) return res.status(404).json({ error: '用户不存在' });
  if (target.is_root === 1) {
    return res.status(403).json({ error: '不能删除根管理员账号' });
  }
  db.prepare('DELETE FROM users WHERE id = ?').run(req.params.id);
  res.json({ ok: true });
});

// POST /api/admin/users/batch/ban — batch ban
router.post('/users/batch/ban', rootRequired, (req, res) => {
  const { ids, duration } = req.body;
  if (!Array.isArray(ids) || ids.length === 0) {
    return res.status(400).json({ error: '请选择至少一个用户' });
  }
  let banUntil = null;
  if (duration && Number(duration) > 0) {
    const d = new Date();
    d.setHours(d.getHours() + Number(duration));
    banUntil = d.toISOString();
  }
  // Root admin: skip root admins AND cannot ban themselves
  const isRoot = req.user.is_root === 1;
  const selfId = req.user.id;
  let count = 0;
  for (const id of ids) {
    const target = db.prepare('SELECT id, role, is_root FROM users WHERE id = ?').get(id);
    if (!target) continue;
    if (target.is_root === 1) continue;
    if (isRoot && target.id === selfId) continue;
    if (!isRoot && target.role === 'admin') continue;
    db.prepare('UPDATE users SET banned = 1, ban_until = ? WHERE id = ?').run(banUntil, id);
    count++;
  }
  const label = duration && Number(duration) > 0 ? `封禁 ${duration} 小时` : '永久封禁';
  res.json({ ok: true, count, label });
});

// POST /api/admin/users/batch/unban — batch unban
router.post('/users/batch/unban', rootRequired, (req, res) => {
  const { ids } = req.body;
  if (!Array.isArray(ids) || ids.length === 0) {
    return res.status(400).json({ error: '请选择至少一个用户' });
  }
  let count = 0;
  const isRoot = req.user.is_root === 1;
  const selfId = req.user.id;
  for (const id of ids) {
    const target = db.prepare('SELECT id, role, is_root FROM users WHERE id = ?').get(id);
    if (!target) continue;
    if (target.is_root === 1) continue;
    if (isRoot && target.id === selfId) continue;
    if (!isRoot && target.role === 'admin') continue;
    db.prepare('UPDATE users SET banned = 0, ban_until = NULL WHERE id = ?').run(id);
    count++;
  }
  res.json({ ok: true, count });
});

// POST /api/admin/users/batch/delete — batch delete
router.post('/users/batch/delete', rootRequired, (req, res) => {
  const { ids } = req.body;
  if (!Array.isArray(ids) || ids.length === 0) {
    return res.status(400).json({ error: '请选择至少一个用户' });
  }
  let count = 0;
  for (const id of ids) {
    const target = db.prepare('SELECT id, role, is_root FROM users WHERE id = ?').get(id);
    if (!target) continue;
    if (target.is_root === 1) continue;
    if (req.user.is_root !== 1 && target.role === 'admin') continue;
    db.prepare('DELETE FROM users WHERE id = ?').run(id);
    count++;
  }
  res.json({ ok: true, count });
});

// GET /api/admin/tournaments-with-pending — list tournaments with pending submission count
router.get('/tournaments-with-pending', (_req, res) => {
  const rows = db.prepare(`
    SELECT t.id, t.name, t.cover_image, t.game_title, t.start_date, t.end_date, t.visibility,
           COUNT(DISTINCT s.id) as pending_count
    FROM tournaments t
    LEFT JOIN rounds r ON r.tournament_id = t.id
    LEFT JOIN submissions s ON s.round_id = r.id AND s.status = 'pending' AND s.is_cancelled = 0
    GROUP BY t.id
    ORDER BY t.created_at DESC
  `).all();
  res.json({ tournaments: rows });
});

// GET /api/admin/submissions
router.get('/submissions', (req, res) => {
  const { status, round_id, tournament_id } = req.query;
  const page = Math.max(Number(req.query.page) || 1, 1);
  const pageSize = Math.min(Math.max(Number(req.query.pageSize) || 20, 1), 100);
  let sql = `
    SELECT s.*, u.email as user_email, u.nickname as user_nickname,
           r.name as round_name, r.image_count as round_image_count,
           t.name as tournament_name
    FROM submissions s
    JOIN users u ON u.id = s.user_id
    JOIN rounds r ON r.id = s.round_id
    JOIN tournaments t ON t.id = r.tournament_id
  `;
  const conditions = [];
  const params = [];
  if (status) { conditions.push('s.status = ?'); params.push(status); }
  if (round_id) { conditions.push('s.round_id = ?'); params.push(Number(round_id)); }
  if (tournament_id) { conditions.push('t.id = ?'); params.push(Number(tournament_id)); }
  const where = conditions.length ? ' WHERE ' + conditions.join(' AND ') : '';
  const total = db.prepare(`
    SELECT COUNT(*) as c
    FROM submissions s
    JOIN users u ON u.id = s.user_id
    JOIN rounds r ON r.id = s.round_id
    JOIN tournaments t ON t.id = r.tournament_id
    ${where}
  `).get(...params).c;
  sql += where + ' ORDER BY s.submitted_at DESC LIMIT ? OFFSET ?';
  const rows = db.prepare(sql).all(...params, pageSize, (page - 1) * pageSize);
  rows.forEach(r => {
    try { r.score_image_urls = JSON.parse(r.score_image_urls); } catch { r.score_image_urls = []; }
    try { r.self_reported_scores = JSON.parse(r.self_reported_scores); } catch { r.self_reported_scores = []; }
  });
  res.json({ submissions: rows, total, page, pageSize });
});

// GET /api/admin/submissions/pending-count
router.get('/submissions/pending-count', (_req, res) => {
  const row = db.prepare("SELECT COUNT(*) as c FROM submissions WHERE status = 'pending'").get();
  res.json({ count: row.c });
});

// PUT /api/admin/submissions/:id/review
router.put('/submissions/:id/review', (req, res) => {
  const { status, admin_verified_score, reject_reason } = req.body;
  if (!status || !['approved', 'rejected'].includes(status)) {
    return res.status(400).json({ error: '状态必须为 approved 或 rejected' });
  }
  if (status === 'approved') {
    if (!admin_verified_score || !String(admin_verified_score).trim()) {
      return res.status(400).json({ error: '通过时必须输入确认分数' });
    }
    const num = Number(String(admin_verified_score).trim());
    // 查询赛次的图片数量（= 歌曲数量），总分上限 = 歌曲数 × 1,000,000
    const submissionRow = db.prepare('SELECT round_id FROM submissions WHERE id = ?').get(req.params.id);
    const roundRow = submissionRow ? db.prepare('SELECT image_count FROM rounds WHERE id = ?').get(submissionRow.round_id) : null;
    const songCount = roundRow?.image_count || 1;
    const maxScore = songCount * 1000000;
    if (isNaN(num) || !(num >= 0 && num <= maxScore)) {
      return res.status(400).json({ error: `确认分数必须在 0 - ${maxScore.toLocaleString()} 之间（${songCount} 首歌）` });
    }
  }
  if (status === 'rejected' && !reject_reason) {
    return res.status(400).json({ error: '驳回时必须填写理由' });
  }
  db.prepare(`
    UPDATE submissions
    SET status = ?, admin_verified_score = ?, reject_reason = ?, reviewed_at = datetime('now', 'localtime')
    WHERE id = ?
  `).run(
    status,
    status === 'approved' ? String(admin_verified_score) : null,
    status === 'rejected' ? reject_reason : null,
    req.params.id
  );
  const submission = db.prepare('SELECT * FROM submissions WHERE id = ?').get(req.params.id);
  const user = db.prepare('SELECT email, nickname FROM users WHERE id = ?').get(submission.user_id);
  const round = db.prepare('SELECT r.*, t.name as tournament_name FROM rounds r JOIN tournaments t ON t.id = r.tournament_id WHERE r.id = ?').get(submission.round_id);
  // Notify user
  if (status === 'approved') {
    notify({
      userId: submission.user_id,
      category: 'review',
      title: `成绩审核通过：${round?.name || '赛次'}`,
      content: `您在「${round?.tournament_name || '赛事'}」的「${round?.name || '赛次'}」成绩已通过审核，确认分数：${admin_verified_score}。`,
      relatedId: submission.id,
      relatedType: 'submission',
    });
  } else {
    notify({
      userId: submission.user_id,
      category: 'review',
      title: `成绩审核未通过：${round?.name || '赛次'}`,
      content: `您在「${round?.tournament_name || '赛事'}」的「${round?.name || '赛次'}」成绩审核未通过。原因：${reject_reason}。`,
      relatedId: submission.id,
      relatedType: 'submission',
    });
  }
  res.json({ submission });
});

// GET /api/admin/submissions/:id/next-pending
router.get('/submissions/:id/next-pending', (req, res) => {
  const row = db.prepare(`
    SELECT id FROM submissions
    WHERE status = 'pending' AND id > ?
    ORDER BY id ASC LIMIT 1
  `).get(req.params.id);
  res.json({ nextId: row ? row.id : null });
});

// ---- Messages (Admin) ----

// GET /api/admin/messages — list all messages with pagination
router.get('/messages', (req, res) => {
  const { page = 1, pageSize = 20 } = req.query;
  const limit = Math.min(Number(pageSize), 100);
  const offset = (Math.max(Number(page), 1) - 1) * limit;
  const total = db.prepare('SELECT COUNT(*) as total FROM messages').get().total;
  const rows = db.prepare(`
    SELECT m.*,
           CASE WHEN m.recipient_id IS NULL THEN '所有用户' ELSE u.nickname END as recipient_name,
           CASE WHEN m.recipient_id IS NULL THEN NULL ELSE u.email END as recipient_email
    FROM messages m
    LEFT JOIN users u ON u.id = m.recipient_id
    ORDER BY m.created_at DESC
    LIMIT ? OFFSET ?
  `).all(limit, offset);
  res.json({ messages: rows, total, page: Number(page), pageSize: limit });
});

// POST /api/admin/messages — send message to user(s) or all
router.post('/messages', async (req, res) => {
  const { recipient_ids, title, content, category = 'admin', attachment_medal_id } = req.body;
  if (!title || !content) {
    return res.status(400).json({ error: '标题和内容为必填' });
  }

  // 附件勋章校验（可选）
  let medalId = null;
  if (attachment_medal_id) {
    const medal = db.prepare('SELECT id, name FROM medals WHERE id = ?').get(Number(attachment_medal_id));
    if (!medal) return res.status(400).json({ error: '附件勋章不存在' });
    medalId = medal.id;
  }

  // If no recipient_ids provided or empty array, send to all users
  const isAll = !recipient_ids || recipient_ids.length === 0;

  try {
    if (isAll) {
      // 广播：创建广播记录 + SMTP邮件给所有用户
      await notifyAll({
        category,
        title,
        content,
        attachmentMedalId: medalId,
      });
      res.json({ ok: true, sent_count: 'all' });
    } else {
      // 单独发送：给每个指定用户创建站内信 + SMTP邮件
      let count = 0;
      for (const uid of recipient_ids) {
        await notify({
          userId: Number(uid),
          category,
          title,
          content,
          senderId: req.user.id,
          senderName: req.user.nickname || '管理员',
          attachmentMedalId: medalId,
        });
        count++;
      }
      res.json({ ok: true, sent_count: count });
    }
  } catch (err) {
    console.error('[Admin] Send message error:', err.message);
    // Still return ok since in-app message was written; email failure is non-critical
    res.json({ ok: true, warning: '站内信已发送，但邮件可能发送失败: ' + err.message });
  }
});

// GET /api/admin/messages/recipients — list users for selection
router.get('/messages/recipients', (req, res) => {
  const { q } = req.query;
  let sql = 'SELECT id, email, nickname FROM users WHERE 1=1';
  let params = [];
  if (q) {
    sql += ' AND (email LIKE ? OR nickname LIKE ?)';
    const like = `%${q}%`;
    params = [like, like];
  }
  sql += ' ORDER BY id DESC LIMIT 100';
  const rows = db.prepare(sql).all(...params);
  res.json({ users: rows });
});

export default router;
