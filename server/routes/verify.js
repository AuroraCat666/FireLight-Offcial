import express from 'express';
import db from '../db/init.js';
import { generateCode, sendVerificationEmail } from '../utils/mailer.js';
import { requireCaptcha } from '../utils/corptcha.js';

const router = express.Router();

// 各发送场景的人机验证 purpose（必须与前端 CorptchaModal 的 purpose 完全一致）
const CAPTCHA_PURPOSES = new Set(['login', 'register', 'reset']);

function isQQEmail(email) {
  return email.endsWith('@qq.com');
}

// POST /api/verify/send — send verification code for registration
router.post('/send', (req, res, next) => {
  const type = req.body?.type || 'register';
  const purpose = CAPTCHA_PURPOSES.has(type) ? type : 'register';
  return requireCaptcha(purpose)(req, res, next);
}, async (req, res) => {
  const { email, type = 'register' } = req.body;
  if (!email) return res.status(400).json({ error: '请输入邮箱' });
  if (!isQQEmail(email)) return res.status(400).json({ error: '仅支持 QQ 邮箱注册' });

  // For login: must exist
  if (type === 'login') {
    const exists = db.prepare('SELECT id FROM users WHERE email = ?').get(email);
    if (!exists) return res.status(404).json({ error: '该邮箱未注册' });
  }
  // For register: check if already exists
  if (type === 'register') {
    const exists = db.prepare('SELECT id FROM users WHERE email = ?').get(email);
    if (exists) return res.status(409).json({ error: '该邮箱已注册' });
  }
  // For reset: must exist
  if (type === 'reset') {
    const exists = db.prepare('SELECT id FROM users WHERE email = ?').get(email);
    if (!exists) return res.status(404).json({ error: '该邮箱未注册' });
  }

  // Rate limit: max 1 code per email per 3 minutes (per type, independent)
  const recent = db.prepare(`
    SELECT id FROM verify_codes
    WHERE email = ? AND type = ? AND created_at > datetime('now', '-3 minutes')
  `).get(email, type);
  if (recent) return res.status(429).json({ error: '发送过于频繁，请3分钟后再试' });

  const code = generateCode();
  db.prepare(`
    INSERT INTO verify_codes (email, code, type, expires_at)
    VALUES (?, ?, ?, datetime('now', '+5 minutes'))
  `).run(email, code, type);

  const result = await sendVerificationEmail(email, code, type);
  res.json({ ok: true, mode: result.mode });
});

// POST /api/verify/check — check if code is valid (used by register & reset)
router.post('/check', (req, res) => {
  const { email, code, type = 'register' } = req.body;
  if (!email || !code) return res.status(400).json({ error: '邮箱和验证码均为必填' });

  // Find the latest unused, unexpired code for this email+type
  const row = db.prepare(`
    SELECT id, code, attempts FROM verify_codes
    WHERE email = ? AND type = ? AND used = 0 AND expires_at > datetime('now')
    ORDER BY id DESC LIMIT 1
  `).get(email, type);

  if (!row) return res.status(400).json({ error: '验证码错误，请重新获取' });

  // Already too many attempts
  if (row.attempts >= 3) {
    db.prepare('UPDATE verify_codes SET used = 1 WHERE id = ?').run(row.id);
    return res.status(400).json({ error: '验证码错误次数过多，请重新获取' });
  }

  if (row.code !== code) {
    db.prepare('UPDATE verify_codes SET attempts = attempts + 1 WHERE id = ?').run(row.id);
    const left = 3 - (row.attempts + 1);
    if (left <= 0) {
      db.prepare('UPDATE verify_codes SET used = 1 WHERE id = ?').run(row.id);
      return res.status(400).json({ error: '验证码错误次数过多，请重新获取' });
    }
    return res.status(400).json({ error: `验证码错误，剩余 ${left} 次尝试机会` });
  }

  res.json({ ok: true });
});

export default router;
