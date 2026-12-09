import { Router } from 'express';
import db from '../db/init.js';

const router = Router();

// GET /api/users?page=1&page_size=20&q= — public user directory ordered by id
router.get('/', (req, res) => {
  const page = Math.max(1, parseInt(req.query.page, 10) || 1);
  const pageSize = Math.min(100, Math.max(1, parseInt(req.query.page_size, 10) || 20));
  const q = (req.query.q || '').trim();
  const where = q ? ' WHERE nickname LIKE ?' : '';
  const params = q ? [`%${q}%`] : [];
  const total = db.prepare(`SELECT COUNT(*) AS c FROM users${where}`).get(...params).c;
  const users = db.prepare(`
    SELECT id, nickname, avatar FROM users
    ${where}
    ORDER BY id ASC LIMIT ? OFFSET ?
  `).all(...params, pageSize, (page - 1) * pageSize);
  res.json({ total, page, page_size: pageSize, users });
});

export default router;