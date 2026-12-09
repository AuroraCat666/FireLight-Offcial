import express from 'express';
import bcrypt from 'bcryptjs';
import db from '../db/init.js';
import { signToken, authRequired } from '../middleware/auth.js';
import { generateCode, sendVerificationEmail } from '../utils/mailer.js';
import { requireCaptcha } from '../utils/corptcha.js';

const router = express.Router();

// Simple in-memory login rate limiter: max 10 failed attempts per 15 min per (email + ip)
const LOGIN_MAX_FAILURES = 10;
const LOGIN_WINDOW_MS = 15 * 60 * 1000;
const loginFailures = new Map();

function loginKey(email, ip) {
  return `${(email || '').toLowerCase()}|${ip || ''}`;
}

function loginLockedSeconds(email, ip) {
  const key = loginKey(email, ip);
  const rec = loginFailures.get(key);
  if (!rec) return 0;
  if (rec.lockedUntil && Date.now() < rec.lockedUntil) {
    return Math.ceil((rec.lockedUntil - Date.now()) / 1000);
  }
  if (Date.now() - rec.firstAt > LOGIN_WINDOW_MS) {
    loginFailures.delete(key);
  }
  return 0;
}

function recordLoginFailure(email, ip) {
  const key = loginKey(email, ip);
  const now = Date.now();
  const rec = loginFailures.get(key);
  if (!rec || now - rec.firstAt > LOGIN_WINDOW_MS) {
    loginFailures.set(key, { firstAt: now, count: 1, lockedUntil: 0 });
  } else {
    rec.count += 1;
    if (rec.count >= LOGIN_MAX_FAILURES) rec.lockedUntil = now + LOGIN_WINDOW_MS;
    loginFailures.set(key, rec);
  }
}

function clearLoginFailures(email, ip) {
  loginFailures.delete(loginKey(email, ip));
}

function clientIp(req) {
  return (req.headers['x-forwarded-for'] || '').split(',')[0].trim() || req.socket.remoteAddress || '';
}

function isQQEmail(email) {
  return email.endsWith('@qq.com');
}

// helper: check and auto-unban expired bans
function checkBanExpiry(user) {
  if (user.banned && user.ban_until) {
    if (new Date(user.ban_until) <= new Date()) {
      db.prepare('UPDATE users SET banned = 0, ban_until = NULL WHERE id = ?').run(user.id);
      user.banned = 0;
      user.ban_until = null;
      return true;
    }
  }
  return false;
}

// POST /api/auth/register  — email + password + nickname + verify_code
router.post('/register', (req, res) => {
  const { email, password, nickname, verify_code } = req.body;
  if (!email || !password || !nickname || !verify_code) {
    return res.status(400).json({ error: '邮箱、密码、昵称和验证码均为必填' });
  }
  if (!isQQEmail(email)) {
    return res.status(400).json({ error: '仅支持 QQ 邮箱注册（@qq.com）' });
  }
  if (password.length < 6) {
    return res.status(400).json({ error: '密码长度至少6位' });
  }
  const exists = db.prepare('SELECT id FROM users WHERE email = ?').get(email);
  if (exists) return res.status(409).json({ error: '该邮箱已注册' });

  // Verify code with attempts limit
  const codeRow = db.prepare(`
    SELECT id, code, attempts FROM verify_codes
    WHERE email = ? AND type = 'register' AND used = 0 AND expires_at > datetime('now')
    ORDER BY id DESC LIMIT 1
  `).get(email);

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

  // Mark code as used
  db.prepare('UPDATE verify_codes SET used = 1 WHERE id = ?').run(codeRow.id);

  const hash = bcrypt.hashSync(password, 10);
  const info = db.prepare('INSERT INTO users (email, password, nickname) VALUES (?, ?, ?)').run(email, hash, nickname);
  const user = db.prepare('SELECT id, email, nickname, role, is_root FROM users WHERE id = ?').get(info.lastInsertRowid);
  const token = signToken(user);
  res.json({ token, user });
});

// POST /api/auth/login-by-code — login with email + verification code
router.post('/login-by-code', (req, res) => {
  const { email, verify_code } = req.body;
  if (!email || !verify_code) {
    return res.status(400).json({ error: '请输入邮箱和验证码' });
  }

  const user = db.prepare('SELECT id, email, password, nickname, role, is_root, banned, ban_until, token_version FROM users WHERE email = ?').get(email);
  if (!user) return res.status(401).json({ error: '该邮箱未注册' });
  if (user.role !== 'admin' && !isQQEmail(email)) {
    return res.status(400).json({ error: '仅支持 QQ 邮箱登录' });
  }

  // Check ban expiry
  checkBanExpiry(user);
  if (user.banned) {
    if (!user.ban_until) {
      return res.status(403).json({ error: '账号已被永久封禁，请联系管理员' });
    }
    return res.status(403).json({ error: `账号已被封禁至 ${new Date(user.ban_until).toLocaleString('zh-CN')}` });
  }

  // Verify code with attempts limit (same logic as register & reset)
  const codeRow = db.prepare(`
    SELECT id, code, attempts FROM verify_codes
    WHERE email = ? AND type = 'login' AND used = 0 AND expires_at > datetime('now')
    ORDER BY id DESC LIMIT 1
  `).get(email);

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

  // Mark code as used
  db.prepare('UPDATE verify_codes SET used = 1 WHERE id = ?').run(codeRow.id);

  const safe = { id: user.id, email: user.email, nickname: user.nickname, avatar: user.avatar, role: user.role, is_root: user.is_root || 0, token_version: user.token_version || 1 };
  const token = signToken(safe);
  res.json({ token, user: safe });
});

// POST /api/auth/login
router.post('/login', (req, res) => {
  const { email, password } = req.body;
  if (!email || !password) return res.status(400).json({ error: '请输入邮箱和密码' });

  const ip = clientIp(req);
  const locked = loginLockedSeconds(email, ip);
  if (locked > 0) {
    return res.status(429).json({ error: `尝试次数过多，请 ${Math.ceil(locked / 60)} 分钟后再试` });
  }

  const user = db.prepare('SELECT id, email, password, nickname, role, is_root, banned, ban_until, token_version FROM users WHERE email = ?').get(email);
  if (!user) {
    recordLoginFailure(email, ip);
    return res.status(401).json({ error: '邮箱或密码错误' });
  }
  // Only enforce QQ email for non-admin users
  if (user.role !== 'admin' && !isQQEmail(email)) {
    return res.status(400).json({ error: '仅支持 QQ 邮箱登录' });
  }
  // Check ban expiry
  checkBanExpiry(user);
  if (user.banned) {
    if (!user.ban_until) {
      return res.status(403).json({ error: '账号已被永久封禁，请联系管理员' });
    }
  }
  if (!bcrypt.compareSync(password, user.password)) {
    recordLoginFailure(email, ip);
    return res.status(401).json({ error: '邮箱或密码错误' });
  }
  clearLoginFailures(email, ip);
  const safe = { id: user.id, email: user.email, nickname: user.nickname, avatar: user.avatar, role: user.role, is_root: user.is_root || 0, token_version: user.token_version || 1 };
  const token = signToken(safe);
  res.json({ token, user: safe });
});

// GET /api/auth/me
router.get('/me', authRequired, (req, res) => {
  const user = db.prepare('SELECT id, email, nickname, avatar, role, is_root, banned, ban_until, created_at, cancel_verify FROM users WHERE id = ?').get(req.user.id);
  if (!user) return res.status(404).json({ error: '用户不存在' });
  checkBanExpiry(user);
  const likes_received = db.prepare('SELECT COUNT(*) AS c FROM likes WHERE target_id = ?').get(user.id).c;
  res.json({ user: {...user, likes_received} });
});

// PUT /api/auth/password — change password (authenticated)
router.put('/password', authRequired, (req, res) => {
  const { current_password, new_password } = req.body;
  if (!current_password || !new_password) {
    return res.status(400).json({ error: '当前密码和新密码均为必填' });
  }
  if (new_password.length < 6) {
    return res.status(400).json({ error: '新密码长度至少6位' });
  }
  const user = db.prepare('SELECT password, token_version FROM users WHERE id = ?').get(req.user.id);
  if (!user) return res.status(404).json({ error: '用户不存在' });
  if (!bcrypt.compareSync(current_password, user.password)) {
    return res.status(401).json({ error: '当前密码错误' });
  }
  const hash = bcrypt.hashSync(new_password, 10);
  const newTokenVersion = (user.token_version || 1) + 1;
  db.prepare('UPDATE users SET password = ?, token_version = ? WHERE id = ?').run(hash, newTokenVersion, req.user.id);
  res.json({ ok: true });
});

// POST /api/auth/unregister-setting/send-code — send code to turn OFF the unregister-email-verify setting
router.post('/unregister-setting/send-code', authRequired, requireCaptcha('security'), async (req, res) => {
  const user = db.prepare('SELECT email FROM users WHERE id = ?').get(req.user.id);
  if (!user?.email) return res.status(404).json({ error: '用户不存在' });

  // Rate limit: max 1 code per email per 3 minutes (per type, independent)
  const recent = db.prepare(`
    SELECT id FROM verify_codes
    WHERE email = ? AND type = 'unreg_setting' AND created_at > datetime('now', '-3 minutes')
  `).get(user.email);
  if (recent) return res.status(429).json({ error: '发送过于频繁，请3分钟后再试' });

  const code = generateCode();
  db.prepare(`
    INSERT INTO verify_codes (email, code, type, expires_at)
    VALUES (?, ?, 'unreg_setting', datetime('now', '+5 minutes'))
  `).run(user.email, code);

  const result = await sendVerificationEmail(user.email, code, 'unreg_setting');
  res.json({ ok: true, mode: result.mode });
});

// PUT /api/auth/profile — update own profile (avatar, nickname, settings)
router.put('/profile', authRequired, (req, res) => {
  const { nickname, avatar, cancel_verify, verify_code } = req.body;
  const updates = [];
  const params = [];

  if (nickname !== undefined) {
    updates.push('nickname = ?');
    params.push(nickname);
  }
  if (avatar !== undefined) {
    updates.push('avatar = ?');
    params.push(avatar);
  }
  if (cancel_verify !== undefined) {
    const val = cancel_verify ? 1 : 0;
    if (val === 0) {
      // Turning OFF requires email verification
      const user = db.prepare('SELECT email FROM users WHERE id = ?').get(req.user.id);
      if (!verify_code) return res.status(400).json({ error: '关闭此功能需要邮箱验证，请输入验证码' });
      const codeRow = db.prepare(`
        SELECT id, code, attempts FROM verify_codes
        WHERE email = ? AND type = 'unreg_setting' AND used = 0 AND expires_at > datetime('now')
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
    updates.push('cancel_verify = ?');
    params.push(val);
  }

  if (updates.length === 0) {
    return res.status(400).json({ error: '没有需要更新的字段' });
  }

  params.push(req.user.id);
  db.prepare(`UPDATE users SET ${updates.join(', ')} WHERE id = ?`).run(...params);

  const user = db.prepare('SELECT id, email, nickname, avatar, role, is_root, banned, ban_until, created_at, cancel_verify FROM users WHERE id = ?').get(req.user.id);
  res.json({ user });
});

// POST /api/auth/forgot-password — send reset code (handled by /api/verify)
// POST /api/auth/reset-password — verify code and reset
router.post('/reset-password', (req, res) => {
  const { email, verify_code, new_password } = req.body;
  if (!email || !verify_code || !new_password) {
    return res.status(400).json({ error: '邮箱、验证码和新密码均为必填' });
  }
  if (!isQQEmail(email)) {
    return res.status(400).json({ error: '仅支持 QQ 邮箱' });
  }
  if (new_password.length < 6) {
    return res.status(400).json({ error: '新密码长度至少6位' });
  }

  const user = db.prepare('SELECT id, role, token_version FROM users WHERE email = ?').get(email);
  if (!user) return res.status(404).json({ error: '该邮箱未注册' });

  // Admin protection: non-root users cannot reset admin password via this flow
  // (root admin can still self-reset since they own the email)
  if (user.role === 'admin') {
    // Allow if the reset is for the root admin's own email (self-service)
    // But block if someone else is trying to reset an admin account
    // Since this flow is email-based, the code was sent to the admin's own email,
    // so self-reset is fine. No additional block needed here.
    // However, we add a log for audit purposes.
    console.log(`[SECURITY] Admin password reset for ${email}`);
  }

  // Find the latest unused, unexpired reset code
  const codeRow = db.prepare(`
    SELECT id, code, attempts FROM verify_codes
    WHERE email = ? AND type = 'reset' AND used = 0 AND expires_at > datetime('now')
    ORDER BY id DESC LIMIT 1
  `).get(email);

  if (!codeRow) return res.status(400).json({ error: '验证码错误，请重新获取' });

  // Check attempts limit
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

  // Mark code as used
  db.prepare('UPDATE verify_codes SET used = 1 WHERE id = ?').run(codeRow.id);

  // Reset password and increment token_version to invalidate old tokens
  const hash = bcrypt.hashSync(new_password, 10);
  const newTokenVersion = (user.token_version || 1) + 1;
  db.prepare('UPDATE users SET password = ?, token_version = ? WHERE id = ?').run(hash, newTokenVersion, user.id);
  res.json({ ok: true });
});

export default router;
