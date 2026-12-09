import express from 'express';
import db from '../db/init.js';
import { authRequired, adminRequired } from '../middleware/auth.js';

const router = express.Router();

// GET /api/links — public: list visible links ordered by sort_order
router.get('/', (req, res) => {
  const rows = db.prepare('SELECT id, name, url, sort_order FROM links WHERE visible = 1 ORDER BY sort_order ASC, id ASC').all();
  res.json({ links: rows });
});

// GET /api/links/admin — admin: list all links
router.get('/admin', authRequired, adminRequired, (req, res) => {
  const rows = db.prepare('SELECT id, name, url, sort_order, visible, created_at FROM links ORDER BY sort_order ASC, id ASC').all();
  res.json({ links: rows });
});

// POST /api/links — admin create
router.post('/', authRequired, adminRequired, (req, res) => {
  const { name, url, sort_order, visible } = req.body;
  if (!name || !url) return res.status(400).json({ error: '链接名称和URL为必填' });
  if (!/^https?:\/\/.+/i.test(String(url))) return res.status(400).json({ error: 'URL 必须以 http:// 或 https:// 开头' });
  const vis = visible === false || visible === 0 || visible === '0' ? 0 : 1;
  const info = db.prepare('INSERT INTO links (name, url, sort_order, visible) VALUES (?, ?, ?, ?)')
    .run(name, url, sort_order || 0, vis);
  const link = db.prepare('SELECT * FROM links WHERE id = ?').get(info.lastInsertRowid);
  res.json({ link });
});

// PUT /api/links/:id — admin update
router.put('/:id', authRequired, adminRequired, (req, res) => {
  const { name, url, sort_order, visible } = req.body;
  const exists = db.prepare('SELECT id FROM links WHERE id = ?').get(req.params.id);
  if (!exists) return res.status(404).json({ error: '链接不存在' });
  if (url && !/^https?:\/\/.+/i.test(String(url))) return res.status(400).json({ error: 'URL 必须以 http:// 或 https:// 开头' });
  const vis = visible === false || visible === 0 || visible === '0' ? 0 : 1;
  db.prepare('UPDATE links SET name=?, url=?, sort_order=?, visible=? WHERE id=?')
    .run(name, url, sort_order || 0, vis, req.params.id);
  const link = db.prepare('SELECT * FROM links WHERE id = ?').get(req.params.id);
  res.json({ link });
});

// DELETE /api/links/:id — admin delete
router.delete('/:id', authRequired, adminRequired, (req, res) => {
  db.prepare('DELETE FROM links WHERE id = ?').run(req.params.id);
  res.json({ ok: true });
});

export default router;