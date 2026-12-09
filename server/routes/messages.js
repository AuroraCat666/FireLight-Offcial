import express from 'express';
import db from '../db/init.js';
import { authRequired } from '../middleware/auth.js';

const router = express.Router();

// GET /api/messages — current user's messages with pagination
router.get('/', authRequired, (req, res) => {
  // [FIX 2026-11-01] 严格归一化分页参数：NaN / 负数 / 0 一律回退默认值。
  // 原实现 Number("abc") = NaN 直接传给 better-sqlite3 -> SqliteError: datatype mismatch -> HTTP 500
  const rawPage = Number.parseInt(req.query.page, 10);
  const rawSize = Number.parseInt(req.query.pageSize, 10);
  const page = Number.isFinite(rawPage) && rawPage > 0 ? rawPage : 1;
  const limit = Number.isFinite(rawSize) && rawSize > 0 ? Math.min(rawSize, 100) : 20;
  const offset = (page - 1) * limit;

  // Count total: personal messages + broadcast messages
  const total = db.prepare(`
    SELECT COUNT(*) as c FROM messages
    WHERE ((recipient_id = ? AND is_all = 0)
           OR (is_all = 1 AND id NOT IN (SELECT message_id FROM message_dismissals WHERE user_id = ?)))
  `).get(req.user.id, req.user.id).c;

  // Get messages: personal + broadcast, ordered by newest
  // 附带勋章附件信息 + 当前用户的领取状态（广播全员共享一行，领取状态按用户隔离）
  const rows = db.prepare(`
    SELECT m.*,
           CASE WHEN m.is_all = 1 THEN '所有用户' ELSE m.sender_name END as display_sender,
           md.id AS medal_id,
           md.name AS medal_name,
           md.image AS medal_image,
           md.icon AS medal_icon,
           md.description AS medal_description,
           CASE WHEN mc.id IS NULL THEN 0 ELSE 1 END AS attachment_claimed,
           CASE WHEN um.id IS NULL THEN 0 ELSE 1 END AS medal_owned
    FROM messages m
    LEFT JOIN medals md ON md.id = m.attachment_medal_id
    LEFT JOIN message_claims mc ON mc.message_id = m.id AND mc.user_id = ?
    LEFT JOIN user_medals um ON um.medal_id = m.attachment_medal_id AND um.user_id = ?
    WHERE (m.recipient_id = ? AND m.is_all = 0)
       OR (m.is_all = 1 AND m.id NOT IN (SELECT message_id FROM message_dismissals WHERE user_id = ?))
    ORDER BY m.created_at DESC
    LIMIT ? OFFSET ?
  `).all(req.user.id, req.user.id, req.user.id, req.user.id, limit, offset);

  // Mark user's own read status for broadcast messages
  // (We use is_read on the message row for simplicity; for broadcasts it applies to all)
  res.json({ messages: rows, total, page: Number(page), pageSize: limit });
});

// GET /api/messages/unread-count — unread message count
router.get('/unread-count', authRequired, (req, res) => {
  const row = db.prepare(`
    SELECT COUNT(*) as c FROM messages
    WHERE is_read = 0 AND ((recipient_id = ? AND is_all = 0) OR is_all = 1)
  `).get(req.user.id);
  res.json({ count: row.c });
});

// PUT /api/messages/:id/read — mark as read
router.put('/:id/read', authRequired, (req, res) => {
  const msg = db.prepare('SELECT * FROM messages WHERE id = ?').get(req.params.id);
  if (!msg) return res.status(404).json({ error: '消息不存在' });
  // Must be recipient or broadcast
  if (!msg.is_all && msg.recipient_id !== req.user.id) {
    return res.status(403).json({ error: '无权操作' });
  }
  db.prepare('UPDATE messages SET is_read = 1 WHERE id = ?').run(req.params.id);
  res.json({ ok: true });
});

// PUT /api/messages/read-all — mark all as read
router.put('/read-all', authRequired, (req, res) => {
  db.prepare(`
    UPDATE messages SET is_read = 1
    WHERE is_read = 0 AND ((recipient_id = ? AND is_all = 0) OR is_all = 1)
  `).run(req.user.id);
  res.json({ ok: true });
});

// DELETE /api/messages/read-all — delete all read personal messages (broadcasts are shared and never deleted by users)
router.delete('/read-all', authRequired, (req, res) => {
  const uid = Number(req.user.id);
  if (!Number.isInteger(uid)) return res.status(401).json({ error: '无效的用户身份' });
  // 附件守卫：无附件或附件已领取
  const safe = `attachment_medal_id IS NULL OR id IN (SELECT message_id FROM message_claims WHERE user_id = ${uid})`;

  // 1) 个人已读消息：真删除
  const result = db.prepare(`
    DELETE FROM messages
    WHERE is_read = 1 AND recipient_id = ? AND is_all = 0 AND (${safe})
  `).run(uid);

  // 2) 已读广播：仅删除自己的可见副本（软删除）
  const dismissed = db.prepare(`
    INSERT OR IGNORE INTO message_dismissals (message_id, user_id)
    SELECT id, ? FROM messages
    WHERE is_all = 1 AND is_read = 1
      AND id NOT IN (SELECT message_id FROM message_dismissals WHERE user_id = ?)
      AND (${safe})
  `).run(uid, uid);

  // 3) 因未领附件被跳过的数量（个人 + 广播）
  const skipped = db.prepare(`
    SELECT COUNT(*) AS c FROM messages
    WHERE is_read = 1
      AND ((recipient_id = ? AND is_all = 0)
           OR (is_all = 1 AND id NOT IN (SELECT message_id FROM message_dismissals WHERE user_id = ?)))
      AND attachment_medal_id IS NOT NULL
      AND id NOT IN (SELECT message_id FROM message_claims WHERE user_id = ?)
  `).get(uid, uid, uid).c;

  res.json({ ok: true, deleted: result.changes, dismissed: dismissed.changes, skipped });
});

// DELETE /api/messages/:id — delete a personal message; broadcasts cannot be deleted by users
router.delete('/:id', authRequired, (req, res) => {
  const msg = db.prepare('SELECT * FROM messages WHERE id = ?').get(req.params.id);
  if (!msg) return res.status(404).json({ error: '消息不存在' });
  if (!msg.is_all && msg.recipient_id !== req.user.id) {
    return res.status(403).json({ error: '无权操作' });
  }
  if (!msg.is_read) return res.status(403).json({ error: '只能删除已读消息' });
  // 含附件且未领取：必须先领取附件才能删除
  if (msg.attachment_medal_id) {
    const claimed = db.prepare('SELECT id FROM message_claims WHERE message_id = ? AND user_id = ?')
      .get(req.params.id, req.user.id);
    if (!claimed) {
      return res.status(403).json({ error: '请先领取附件勋章后再删除' });
    }
  }
  if (msg.is_all) {
    // 广播：仅删除自己的可见副本（软删除），不影响其他用户
    db.prepare('INSERT OR IGNORE INTO message_dismissals (message_id, user_id) VALUES (?, ?)')
      .run(req.params.id, req.user.id);
    return res.json({ ok: true, dismissed: true });
  }
  db.prepare('DELETE FROM messages WHERE id = ?').run(req.params.id);
  res.json({ ok: true });
});

// POST /api/messages/:id/claim-attachment — 领取消息附件（勋章）
router.post('/:id/claim-attachment', authRequired, (req, res) => {
  const msg = db.prepare('SELECT * FROM messages WHERE id = ?').get(req.params.id);
  if (!msg) return res.status(404).json({ error: '消息不存在' });
  if (!msg.is_all && msg.recipient_id !== req.user.id) {
    return res.status(403).json({ error: '无权操作' });
  }
  if (!msg.attachment_medal_id) {
    return res.status(400).json({ error: '该消息没有附件' });
  }
  // 已领取则直接返回（幂等）
  const already = db.prepare('SELECT id FROM message_claims WHERE message_id = ? AND user_id = ?')
    .get(req.params.id, req.user.id);
  if (already) {
    // 已领取过：一次性，不再重复发放（即使勋章被后台收回也不补发）
    const claimedMedal = db.prepare('SELECT id, name FROM medals WHERE id = ?').get(msg.attachment_medal_id);
    const stillOwned = db.prepare('SELECT id FROM user_medals WHERE user_id = ? AND medal_id = ?')
      .get(req.user.id, msg.attachment_medal_id);
    return res.json({
      ok: true,
      already_claimed: true,
      medal: claimedMedal || null,
      still_owned: !!stillOwned,
    });
  }
  const medal = db.prepare('SELECT * FROM medals WHERE id = ?').get(msg.attachment_medal_id);
  if (!medal) return res.status(404).json({ error: '附件勋章不存在' });

  // 发勋章（已拥有则不重复发，但仍记录领取）
  const owned = db.prepare('SELECT id FROM user_medals WHERE user_id = ? AND medal_id = ?')
    .get(req.user.id, medal.id);
  if (!owned) {
    db.prepare('INSERT INTO user_medals (user_id, medal_id) VALUES (?, ?)').run(req.user.id, medal.id);
  }
  db.prepare('INSERT INTO message_claims (message_id, user_id) VALUES (?, ?)').run(req.params.id, req.user.id);
  res.json({ ok: true, medal: { id: medal.id, name: medal.name }, already_owned: !!owned });
});

export default router;
