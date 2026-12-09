import express from 'express';
import db from '../db/init.js';
import { authRequired, adminRequired } from '../middleware/auth.js';
import { sendTestEmail } from '../utils/mailer.js';

const router = express.Router();

const SMTP_KEYS = ['smtp_host', 'smtp_port', 'smtp_user', 'smtp_pass', 'smtp_secure', 'smtp_from'];

// GET /api/settings/smtp — read current SMTP config (admin only)
router.get('/smtp', authRequired, adminRequired, (req, res) => {
  const rows = db.prepare(`SELECT key, value FROM settings WHERE key IN (${SMTP_KEYS.map(() => '?').join(',')})`).all(...SMTP_KEYS);
  const config = {};
  for (const row of rows) config[row.key] = row.value || '';
  // Never return the plaintext password; mask it instead
  if (config.smtp_pass) config.smtp_pass = '******';
  // Return empty strings for missing keys
  for (const k of SMTP_KEYS) if (!config[k]) config[k] = '';
  res.json({ config });
});

// PUT /api/settings/smtp — save SMTP config (admin only)
router.put('/smtp', authRequired, adminRequired, (req, res) => {
  const { smtp_host, smtp_port, smtp_user, smtp_pass, smtp_secure, smtp_from } = req.body;
  const stmt = db.prepare('INSERT OR REPLACE INTO settings (key, value, updated_at) VALUES (?, ?, datetime(\'now\'))');
  stmt.run('smtp_host', (smtp_host || '').trim());
  stmt.run('smtp_port', (smtp_port || '').trim());
  stmt.run('smtp_user', (smtp_user || '').trim());
  // Masked or empty password means "keep the existing one"
  const pass = smtp_pass && smtp_pass !== '******' ? String(smtp_pass).trim() : '';
  if (pass) {
    stmt.run('smtp_pass', pass);
  }
  stmt.run('smtp_secure', smtp_secure === true || smtp_secure === 'true' ? 'true' : 'false');
  stmt.run('smtp_from', (smtp_from || '').trim());
  res.json({ ok: true });
});

// POST /api/settings/smtp/test — send a test email (admin only)
router.post('/smtp/test', authRequired, adminRequired, async (req, res) => {
  const { to } = req.body;
  if (!to || !to.includes('@')) {
    return res.status(400).json({ error: '请输入有效的收件邮箱' });
  }
  try {
    const result = await sendTestEmail(to.trim());
    res.json({ ok: true, ...result });
  } catch (err) {
    res.status(500).json({ error: err.message || '发送失败' });
  }
});

// --- Ticket Auto-Reply Settings ---

// GET /api/settings/ticket-auto-reply — read ticket auto-reply config (admin only)
router.get('/ticket-auto-reply', authRequired, adminRequired, (req, res) => {
  const enabled = db.prepare("SELECT value FROM settings WHERE key = 'ticket_auto_reply_enabled'").get();
  const content = db.prepare("SELECT value FROM settings WHERE key = 'ticket_auto_reply_content'").get();
  res.json({
    enabled: enabled?.value === 'true',
    content: content?.value || '感谢您提交工单！我们已收到您的反馈，客服团队将尽快为您处理。',
  });
});

// PUT /api/settings/ticket-auto-reply — save ticket auto-reply config (admin only)
router.put('/ticket-auto-reply', authRequired, adminRequired, (req, res) => {
  const { enabled, content } = req.body;
  const stmt = db.prepare('INSERT OR REPLACE INTO settings (key, value, updated_at) VALUES (?, ?, datetime(\'now\'))');
  stmt.run('ticket_auto_reply_enabled', enabled === true || enabled === 'true' ? 'true' : 'false');
  stmt.run('ticket_auto_reply_content', (content || '').trim() || '感谢您提交工单！我们已收到您的反馈，客服团队将尽快为您处理。');
  res.json({ ok: true });
});

export default router;
