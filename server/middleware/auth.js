import jwt from 'jsonwebtoken';
import db from '../db/init.js';

export const SECRET = process.env.FIRELIGHT_JWT_SECRET;
if (!SECRET || SECRET.length < 32) {
  throw new Error('Set FIRELIGHT_JWT_SECRET to a random value of at least 32 characters before starting the server.');
}

export function signToken(user) {
  return jwt.sign(
    { id: user.id, email: user.email, role: user.role, nickname: user.nickname, is_root: user.is_root || 0, tv: user.token_version || 1 },
    SECRET,
    { expiresIn: '7d' }
  );
}

export function authRequired(req, res, next) {
  const header = req.headers.authorization;
  if (!header || !header.startsWith('Bearer ')) {
    return res.status(401).json({ error: '未登录' });
  }
  try {
    req.user = jwt.verify(header.slice(7), SECRET);
    // Real-time ban check + refresh role and is_root from DB
    const user = db.prepare('SELECT banned, ban_until, role, is_root, token_version FROM users WHERE id = ?').get(req.user.id);
    if (!user) return res.status(401).json({ error: '用户不存在' });

    // Token version check: if password changed after token issued, reject
    if (user.token_version && req.user.tv !== user.token_version) {
      return res.status(401).json({ error: '登录已过期，请重新登录' });
    }

    // Sync role and is_root from DB (in case they were changed after token issuance)
    req.user.role = user.role;
    req.user.is_root = user.is_root || 0;

    if (user.banned) {
      if (user.ban_until) {
        const now = new Date();
        const until = new Date(user.ban_until);
        if (until <= now) {
          // Auto unban expired temporary ban
          db.prepare('UPDATE users SET banned = 0, ban_until = NULL WHERE id = ?').run(req.user.id);
          req.user.is_temp_banned = false;
        } else {
          // Still temporarily banned
          req.user.is_temp_banned = true;
          req.user.ban_until = user.ban_until;
        }
      } else {
        // Permanent ban
        return res.status(403).json({ error: '账号已被永久封禁，请联系管理员' });
      }
    }
    next();
  } catch {
    return res.status(401).json({ error: '登录已过期，请重新登录' });
  }
}

export function adminRequired(req, res, next) {
  if (!req.user || req.user.role !== 'admin') {
    return res.status(403).json({ error: '需要管理员权限' });
  }
  next();
}

// Middleware: requires root admin (is_root === 1)
export function rootRequired(req, res, next) {
  if (!req.user || req.user.role !== 'admin' || req.user.is_root !== 1) {
    return res.status(403).json({ error: '需要根管理员权限' });
  }
  next();
}

// Middleware: optional auth — sets req.user if token present, but never rejects
export function optionalAuth(req, res, next) {
  const header = req.headers.authorization;
  if (header && header.startsWith('Bearer ')) {
    try {
      req.user = jwt.verify(header.slice(7), SECRET);
    } catch {}
  }
  next();
}

// Middleware: block temporarily-banned users from participating (register/submit)
export function banCheck(req, res, next) {
  if (req.user && req.user.is_temp_banned) {
    return res.status(403).json({ error: '账号处于封禁状态，无法参加比赛或提交成绩' });
  }
  next();
}
