import express from 'express';
import cors from 'cors';
import path from 'path';
import { fileURLToPath } from 'url';

import authRoutes from './routes/auth.js';
import { rateLimit } from './middleware/rateLimit.js';
import { SECRET } from './middleware/auth.js';
import tournamentRoutes from './routes/tournaments.js';
import roundRoutes from './routes/rounds.js';
import submissionRoutes from './routes/submissions.js';
import registrationRoutes from './routes/registrations.js';
import ticketRoutes from './routes/tickets.js';
import adminRoutes from './routes/admin.js';
import statsRoutes from './routes/stats.js';
import messageRoutes from './routes/messages.js';
import uploadRoutes from './routes/upload.js';
import linkRoutes from './routes/links.js';
import verifyRoutes from './routes/verify.js';
import settingsRoutes from './routes/settings.js';
import pushRoutes from './routes/push.js';
import likeRoutes from './routes/likes.js';
import userRoutes from './routes/users.js';
import medalRoutes from './routes/medals.js';
import { startNotificationCron } from './cron/notifications.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const app = express();
const PORT = 3210;
// 只监听回环：API 仅允许经 Caddy 反向代理访问，禁止公网直连（绕过 TLS / 限流）
const HOST = process.env.FIRELIGHT_HOST || '127.0.0.1';

const allowedOrigins = (process.env.FIRELIGHT_CORS_ORIGINS || 'http://localhost:5210,http://127.0.0.1:5210')
  .split(',').map(s => s.trim()).filter(Boolean);
app.use(cors({ origin: allowedOrigins }));
app.use(express.json({ limit: '10mb' }));
app.use('/uploads', express.static(path.join(__dirname, 'uploads')));

// ---- 敏感接口限流（防爆破 / 邮件轰炸；按 IP 计数）----
app.use('/api/auth/login', rateLimit({ windowMs: 60_000, max: 8, keyPrefix: 'login', message: '登录尝试过于频繁' }));
app.use('/api/auth/login-by-code', rateLimit({ windowMs: 60_000, max: 8, keyPrefix: 'logincode', message: '登录尝试过于频繁' }));
app.use('/api/auth/register', rateLimit({ windowMs: 600_000, max: 6, keyPrefix: 'register', message: '注册过于频繁' }));
app.use('/api/auth/reset-password', rateLimit({ windowMs: 600_000, max: 6, keyPrefix: 'reset', message: '重置密码过于频繁' }));
app.use('/api/verify/send', rateLimit({ windowMs: 600_000, max: 10, keyPrefix: 'vcode', message: '验证码发送过于频繁' }));

app.use('/api/auth', authRoutes);
app.use('/api/tournaments', tournamentRoutes);
app.use('/api/rounds', roundRoutes);
app.use('/api/submissions', submissionRoutes);
app.use('/api/registrations', registrationRoutes);
app.use('/api/tickets', ticketRoutes);
app.use('/api/admin', adminRoutes);
app.use('/api/stats', statsRoutes);
app.use('/api/upload', uploadRoutes);
app.use('/api/messages', messageRoutes);
app.use('/api/links', linkRoutes);
app.use('/api/verify', verifyRoutes);
app.use('/api/settings', settingsRoutes);
app.use('/api/push', pushRoutes);
app.use('/api/likes', likeRoutes);
app.use('/api/users', userRoutes);
app.use('/api/medals', medalRoutes);

// Middleware to pass req.user from token for GET routes (optional auth)
import jwt from 'jsonwebtoken';
app.use((req, _res, next) => {
  const header = req.headers.authorization;
  if (header && header.startsWith('Bearer ')) {
    try { req.user = jwt.verify(header.slice(7), SECRET); } catch {}
  }
  next();
});

app.get('/api/health', (_req, res) => res.json({ ok: true }));

app.listen(PORT, HOST, () => {
  console.log(`\n  FireLight Server running at http://${HOST}:${PORT}\n`);
  startNotificationCron();
});
