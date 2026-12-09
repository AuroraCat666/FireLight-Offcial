import express from 'express';
import db from '../db/init.js';
import { authRequired, adminRequired, rootRequired } from '../middleware/auth.js';
import { notify } from '../utils/notify.js';
import { generateCode, sendVerificationEmail } from '../utils/mailer.js';
import { requireCaptcha } from '../utils/corptcha.js';

const router = express.Router();

// Helper: get ticket messages
function getTicketMessages(ticketId) {
  return db.prepare(`
    SELECT tm.*,
      u.nickname as user_nickname,
      u.avatar as user_avatar
    FROM ticket_messages tm
    LEFT JOIN users u ON u.id = tm.sender_id
    WHERE tm.ticket_id = ?
    ORDER BY tm.created_at ASC
  `).all(ticketId);
}

// Helper: update ticket last_message_at
function updateTicketLastMessage(ticketId) {
  const last = db.prepare("SELECT MAX(created_at) as last_at FROM ticket_messages WHERE ticket_id = ?").get(ticketId);
  db.prepare("UPDATE tickets SET last_message_at = ? WHERE id = ?").run(last?.last_at || new Date().toISOString(), ticketId);
}

// === User endpoints ===

// POST /api/tickets — user creates a new ticket (first message = content)
router.post('/', authRequired, (req, res) => {
  const { title, content, category = 'general' } = req.body;
  if (!title?.trim() || !content?.trim()) {
    return res.status(400).json({ error: '标题和内容均为必填' });
  }

  const now = new Date().toISOString();
  const info = db.prepare(
    'INSERT INTO tickets (user_id, title, content, category, last_message_at) VALUES (?, ?, ?, ?, ?)'
  ).run(req.user.id, title.trim(), content.trim(), category, now);
  const ticketId = info.lastInsertRowid;

  // Insert first message as user
  db.prepare(
    'INSERT INTO ticket_messages (ticket_id, sender_id, sender_name, sender_role, content, created_at) VALUES (?, ?, ?, ?, ?, ?)'
  ).run(ticketId, req.user.id, req.user.nickname || '用户', 'user', content.trim(), now);

  // Auto-reply: check settings and auto-reply if enabled (NO notify call)
  try {
    const autoReplyEnabled = db.prepare("SELECT value FROM settings WHERE key = 'ticket_auto_reply_enabled'").get();
    if (autoReplyEnabled?.value === 'true') {
      const autoReplyContent = db.prepare("SELECT value FROM settings WHERE key = 'ticket_auto_reply_content'").get();
      const replyContent = autoReplyContent?.value || '感谢您提交工单！我们已收到您的反馈，客服团队将尽快为您处理。';
      const autoNow = new Date().toISOString();
      db.prepare(
        'INSERT INTO ticket_messages (ticket_id, sender_id, sender_name, sender_role, content, is_auto, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)'
      ).run(ticketId, null, '系统自动回复', 'admin', replyContent, 1, autoNow);
      db.prepare('UPDATE tickets SET last_message_at = ? WHERE id = ?').run(autoNow, ticketId);
    }
  } catch (_e) {
    // Silently ignore auto-reply errors to not block ticket creation
  }

  const ticket = db.prepare('SELECT * FROM tickets WHERE id = ?').get(ticketId);
  res.json({ ticket });
});

// GET /api/tickets/my — list user's own tickets with last message preview
router.get('/my', authRequired, (req, res) => {
  const rows = db.prepare(`
    SELECT t.*,
      CASE WHEN t.status = 'pending' THEN '待处理'
           WHEN t.status = 'resolved' THEN '已解决'
           ELSE '已关闭' END as status_label,
      (SELECT content FROM ticket_messages
       WHERE ticket_id = t.id AND sender_role = 'admin'
       ORDER BY created_at DESC LIMIT 1) as last_admin_reply,
      (SELECT content FROM ticket_messages
       WHERE ticket_id = t.id
       ORDER BY created_at DESC LIMIT 1) as last_message_preview
    FROM tickets t
    WHERE t.user_id = ?
    ORDER BY t.last_message_at DESC
  `).all(req.user.id);
  res.json({ tickets: rows });
});

// GET /api/tickets/:id — user views ticket detail with all messages
router.get('/:id', authRequired, (req, res) => {
  const row = db.prepare(`
    SELECT t.*, u.email as user_email, u.nickname as user_nickname, u.avatar as user_avatar
    FROM tickets t
    JOIN users u ON u.id = t.user_id
    WHERE t.id = ? AND t.user_id = ?
  `).get(req.params.id, req.user.id);
  if (!row) return res.status(404).json({ error: '工单不存在' });

  const messages = getTicketMessages(req.params.id);
  res.json({ ticket: row, messages });
});

// POST /api/tickets/:id/messages — user replies in a ticket
router.post('/:id/messages', authRequired, (req, res) => {
  const { content } = req.body;
  if (!content?.trim()) {
    return res.status(400).json({ error: '回复内容不能为空' });
  }
  const ticket = db.prepare('SELECT * FROM tickets WHERE id = ? AND user_id = ?').get(req.params.id, req.user.id);
  if (!ticket) return res.status(404).json({ error: '工单不存在' });
  if (ticket.status === 'closed') {
    return res.status(400).json({ error: '工单已关闭，无法继续回复' });
  }

  const now = new Date().toISOString();
  db.prepare(
    'INSERT INTO ticket_messages (ticket_id, sender_id, sender_name, sender_role, content, created_at) VALUES (?, ?, ?, ?, ?, ?)'
  ).run(req.params.id, req.user.id, req.user.nickname || '用户', 'user', content.trim(), now);

  // If ticket was resolved, reopen to pending when user replies
  if (ticket.status === 'resolved') {
    db.prepare("UPDATE tickets SET status = 'pending', last_message_at = ?, user_replied_after_admin = 1 WHERE id = ?").run(now, req.params.id);
  } else {
    db.prepare("UPDATE tickets SET last_message_at = ?, user_replied_after_admin = 1 WHERE id = ?").run(now, req.params.id);
  }

  updateTicketLastMessage(req.params.id);

  const messages = getTicketMessages(req.params.id);
  const updated = db.prepare('SELECT * FROM tickets WHERE id = ?').get(req.params.id);
  res.json({ ticket: updated, messages });
});

// PUT /api/tickets/:id/close — user closes their own ticket
router.put('/:id/close', authRequired, (req, res) => {
  const ticket = db.prepare('SELECT * FROM tickets WHERE id = ? AND user_id = ?').get(req.params.id, req.user.id);
  if (!ticket) return res.status(404).json({ error: '工单不存在' });
  if (ticket.status === 'closed') {
    return res.status(400).json({ error: '工单已关闭' });
  }
  const now = new Date().toISOString();
  db.prepare("UPDATE tickets SET status = 'closed', last_message_at = ? WHERE id = ?").run(now, req.params.id);
  res.json({ ok: true });
});

// === Admin endpoints ===

// GET /api/admin/tickets — list all tickets with last message info
router.get('/admin/list', authRequired, adminRequired, (req, res) => {
  const { status, q, page = 1, pageSize = 20 } = req.query;
  const limit = Math.min(Number(pageSize), 100);
  const offset = (Math.max(Number(page), 1) - 1) * limit;

  let where = 'WHERE 1=1';
  const params = [];

  if (status && ['pending', 'resolved', 'closed'].includes(status)) {
    where += ' AND t.status = ?';
    params.push(status);
  }
  if (q) {
    where += ' AND (t.title LIKE ? OR t.content LIKE ? OR u.email LIKE ? OR u.nickname LIKE ?)';
    const like = `%${q}%`;
    params.push(like, like, like, like);
  }

  const countSql = `SELECT COUNT(*) as total FROM tickets t JOIN users u ON u.id = t.user_id ${where}`;
  const total = db.prepare(countSql).get(...params).total;

  const sql = `
    SELECT t.*, u.email as user_email, u.nickname as user_nickname, u.avatar as user_avatar,
      (SELECT content FROM ticket_messages WHERE ticket_id = t.id ORDER BY created_at DESC LIMIT 1) as last_message_preview,
      (SELECT COUNT(*) FROM ticket_messages WHERE ticket_id = t.id AND sender_role = 'user' AND created_at > COALESCE(t.last_message_at, t.created_at)) as unread_count
    FROM tickets t
    JOIN users u ON u.id = t.user_id
    ${where}
    ORDER BY t.user_replied_after_admin DESC, CASE t.status WHEN 'pending' THEN 0 ELSE 1 END, t.last_message_at DESC
    LIMIT ? OFFSET ?
  `;
  const rows = db.prepare(sql).all(...params, limit, offset);

  res.json({ tickets: rows, total, page: Number(page), pageSize: limit });
});

// GET /api/admin/tickets/:id — admin views ticket detail with all messages
router.get('/admin/:id', authRequired, adminRequired, (req, res) => {
  const row = db.prepare(`
    SELECT t.*, u.email as user_email, u.nickname as user_nickname, u.avatar as user_avatar
    FROM tickets t
    JOIN users u ON u.id = t.user_id
    WHERE t.id = ?
  `).get(req.params.id);
  if (!row) return res.status(404).json({ error: '工单不存在' });

  // Reset user_replied_after_admin flag when admin opens the ticket
  if (row.user_replied_after_admin === 1) {
    db.prepare("UPDATE tickets SET user_replied_after_admin = 0 WHERE id = ?").run(req.params.id);
    row.user_replied_after_admin = 0;
  }

  const messages = getTicketMessages(req.params.id);
  res.json({ ticket: row, messages });
});

// POST /api/admin/tickets/:id/messages — admin replies in a ticket
router.post('/admin/:id/messages', authRequired, adminRequired, (req, res) => {
  const { content, status } = req.body;
  if (!content?.trim()) {
    return res.status(400).json({ error: '回复内容不能为空' });
  }
  const ticket = db.prepare('SELECT * FROM tickets WHERE id = ?').get(req.params.id);
  if (!ticket) return res.status(404).json({ error: '工单不存在' });

  const newStatus = status && ['pending', 'resolved', 'closed'].includes(status) ? status : 'pending';
  const now = new Date().toISOString();

  db.prepare(
    'INSERT INTO ticket_messages (ticket_id, sender_id, sender_name, sender_role, content, created_at) VALUES (?, ?, ?, ?, ?, ?)'
  ).run(req.params.id, req.user.id, req.user.nickname || '管理员', 'admin', content.trim(), now);

  db.prepare("UPDATE tickets SET status = ?, last_message_at = ?, user_replied_after_admin = 0 WHERE id = ?").run(newStatus, now, req.params.id);

  // Send notification to user (站内信 + SMTP)
  notify({
    userId: ticket.user_id,
    category: 'ticket',
    title: `工单 #${ticket.id} 新回复`,
    content: `您提交的编号为 ${ticket.id} 的工单得到了管理员的新回复，请尽快上线处理！`,
    relatedId: ticket.id,
    relatedType: 'ticket',
  });

  const messages = getTicketMessages(req.params.id);
  const updated = db.prepare('SELECT * FROM tickets WHERE id = ?').get(req.params.id);
  res.json({ ticket: updated, messages });
});

// PUT /api/admin/tickets/:id/resolve — admin resolves ticket without reply
router.put('/admin/:id/resolve', authRequired, adminRequired, (req, res) => {
  const ticket = db.prepare('SELECT * FROM tickets WHERE id = ?').get(req.params.id);
  if (!ticket) return res.status(404).json({ error: '工单不存在' });
  const now = new Date().toISOString();
  db.prepare("UPDATE tickets SET status = 'resolved', last_message_at = ? WHERE id = ?").run(now, req.params.id);
  res.json({ ok: true });
});

// PUT /api/admin/tickets/:id/close — admin closes ticket without reply
router.put('/admin/:id/close', authRequired, adminRequired, (req, res) => {
  const ticket = db.prepare('SELECT * FROM tickets WHERE id = ?').get(req.params.id);
  if (!ticket) return res.status(404).json({ error: '工单不存在' });
  const now = new Date().toISOString();
  db.prepare("UPDATE tickets SET status = 'closed', last_message_at = ? WHERE id = ?").run(now, req.params.id);
  res.json({ ok: true });
});

// POST /api/admin/tickets/send-reset-code — send verification code to admin's own email
router.post('/admin/send-reset-code', authRequired, rootRequired, requireCaptcha('admin'), async (req, res) => {
  try {
    const adminUser = db.prepare('SELECT email FROM users WHERE id = ?').get(req.user.id);
    if (!adminUser || !adminUser.email) {
      return res.status(400).json({ error: '管理员账号未绑定邮箱' });
    }

    const email = adminUser.email;

    // Rate limit: 1 code per email per 3 minutes
    const recent = db.prepare(`
      SELECT id FROM verify_codes
      WHERE email = ? AND type = 'admin_reset' AND created_at > datetime('now', '-3 minutes')
    `).get(email);
    if (recent) return res.status(429).json({ error: '发送过于频繁，请3分钟后再试' });

    const code = generateCode();
    db.prepare(`
      INSERT INTO verify_codes (email, code, type, expires_at)
      VALUES (?, ?, ?, datetime('now', '+5 minutes'))
    `).run(email, code, 'admin_reset');

    const result = await sendVerificationEmail(email, code, 'admin_reset');
    res.json({ ok: true, mode: result.mode, email });
  } catch (err) {
    res.status(500).json({ error: '验证码发送失败: ' + err.message });
  }
});

// POST /api/admin/tickets/reset — delete all tickets + messages, reset autoincrement
router.post('/admin/reset', authRequired, rootRequired, (req, res) => {
  const { verify_code } = req.body;
  if (!verify_code) {
    return res.status(400).json({ error: '请输入验证码' });
  }

  // Get admin's email
  const adminUser = db.prepare('SELECT email FROM users WHERE id = ?').get(req.user.id);
  if (!adminUser || !adminUser.email) {
    return res.status(400).json({ error: '管理员账号未绑定邮箱' });
  }

  // Verify the code
  const codeRow = db.prepare(`
    SELECT id, code, attempts FROM verify_codes
    WHERE email = ? AND type = 'admin_reset' AND used = 0 AND expires_at > datetime('now')
    ORDER BY id DESC LIMIT 1
  `).get(adminUser.email);

  if (!codeRow) {
    return res.status(400).json({ error: '验证码错误或已过期，请重新获取' });
  }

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

  // Code correct — mark as used
  db.prepare('UPDATE verify_codes SET used = 1 WHERE id = ?').run(codeRow.id);

  // Delete all ticket data
  db.exec('DELETE FROM ticket_messages');
  db.exec('DELETE FROM tickets');
  // Reset autoincrement counters
  db.exec("DELETE FROM sqlite_sequence WHERE name IN ('tickets', 'ticket_messages')");

  res.json({ ok: true, message: '所有工单数据已清除，编号已重置' });
});

export default router;
