import express from 'express';
import db from '../db/init.js';
import { authRequired, adminRequired } from '../middleware/auth.js';
import { notify } from '../utils/notify.js';

const router = express.Router();

// GET /api/medals?userId=N — all medals + owned state (own by default; any user may view another's public profile)
router.get('/', authRequired, (req, res) => {
  const targetId = req.query.userId ? Number(req.query.userId) : null;
  const uid = targetId || req.user.id;
  const rows = db.prepare('SELECT * FROM medals ORDER BY sort_order ASC, id ASC').all();
  const ownedRows = db.prepare('SELECT medal_id FROM user_medals WHERE user_id = ?').all(uid);
  const ownedSet = new Set(ownedRows.map(r => r.medal_id));
  const medals = rows.map(m => ({ ...m, owned: ownedSet.has(m.id) }));
  res.json({ medals });
});

// POST /api/medals/:id/claim — user claims a claimable medal
router.post('/:id/claim', authRequired, async (req, res) => {
  const medal = db.prepare('SELECT * FROM medals WHERE id = ?').get(req.params.id);
  if (!medal) return res.status(404).json({ error: '勋章不存在' });
  if (!medal.claimable) return res.status(400).json({ error: '该勋章无法直接领取，需由管理员授予' });
  const exists = db.prepare('SELECT id FROM user_medals WHERE user_id = ? AND medal_id = ?').get(req.user.id, req.params.id);
  if (exists) return res.status(409).json({ error: '您已拥有此勋章' });
  db.prepare('INSERT INTO user_medals (user_id, medal_id) VALUES (?, ?)').run(req.user.id, req.params.id);

  // Send in-app notification (站内信) + SMTP email to the claiming user
  try {
    await notify({
      userId: req.user.id,
      category: 'general',
      title: `获得新勋章：${medal.name}`,
      content: `恭喜您获得「${medal.name}」勋章！\n\n${medal.description ? '勋章介绍：' + medal.description + '\n' : ''}${medal.how_to_get ? '获取方式：' + medal.how_to_get : ''}\n\n前往个人中心查看您的勋章图鉴吧！`,
      relatedId: req.params.id,
      relatedType: 'medal',
    });
  } catch (e) {
    console.warn('[Medal] Notify failed:', e.message);
  }

  res.json({ ok: true });
});

// ---- Admin endpoints ----

// GET /api/medals/admin — list with owner counts
router.get('/admin', authRequired, adminRequired, (req, res) => {
  const rows = db.prepare(`
    SELECT m.*, (SELECT COUNT(*) FROM user_medals um WHERE um.medal_id = m.id) AS owner_count
    FROM medals m ORDER BY m.sort_order ASC, m.id ASC
  `).all();
  res.json({ medals: rows });
});

// POST /api/medals/admin — create
router.post('/admin', authRequired, adminRequired, (req, res) => {
  const { name, image, icon, description, how_to_get, claimable, sort_order } = req.body;
  if (!name || !name.trim()) return res.status(400).json({ error: '勋章名称不能为空' });
  if (!image && !icon) return res.status(400).json({ error: '请上传勋章图片或选择内置图标' });
  const result = db.prepare(
    'INSERT INTO medals (name, image, icon, description, how_to_get, is_builtin, claimable, sort_order) VALUES (?, ?, ?, ?, ?, 0, ?, ?)'
  ).run(name.trim(), image || null, icon || null, description || null, how_to_get || null, claimable ? 1 : 0, Number(sort_order) || 0);
  res.json({ ok: true, id: result.lastInsertRowid });
});

// PUT /api/medals/admin/:id — update
router.put('/admin/:id', authRequired, adminRequired, (req, res) => {
  const medal = db.prepare('SELECT id FROM medals WHERE id = ?').get(req.params.id);
  if (!medal) return res.status(404).json({ error: '勋章不存在' });
  const { name, image, icon, description, how_to_get, claimable, sort_order } = req.body;
  if (!name || !name.trim()) return res.status(400).json({ error: '勋章名称不能为空' });
  if (!image && !icon) return res.status(400).json({ error: '请上传勋章图片或选择内置图标' });
  db.prepare(
    'UPDATE medals SET name = ?, image = ?, icon = ?, description = ?, how_to_get = ?, claimable = ?, sort_order = ? WHERE id = ?'
  ).run(name.trim(), image || null, icon || null, description || null, how_to_get || null, claimable ? 1 : 0, Number(sort_order) || 0, req.params.id);
  res.json({ ok: true });
});

// DELETE /api/medals/admin/:id — delete (cascades user_medals)
router.delete('/admin/:id', authRequired, adminRequired, (req, res) => {
  const medal = db.prepare('SELECT id FROM medals WHERE id = ?').get(req.params.id);
  if (!medal) return res.status(404).json({ error: '勋章不存在' });
  db.prepare('DELETE FROM medals WHERE id = ?').run(req.params.id);
  res.json({ ok: true });
});

// GET /api/medals/admin/:id/users — owners of a medal
router.get('/admin/:id/users', authRequired, adminRequired, (req, res) => {
  const medal = db.prepare('SELECT id FROM medals WHERE id = ?').get(req.params.id);
  if (!medal) return res.status(404).json({ error: '勋章不存在' });
  const rows = db.prepare(`
    SELECT um.user_id, um.awarded_at, u.nickname, u.email
    FROM user_medals um
    JOIN users u ON u.id = um.user_id
    WHERE um.medal_id = ?
    ORDER BY um.awarded_at DESC
  `).all(req.params.id);
  res.json({ users: rows });
});

// POST /api/medals/admin/:id/grant — grant medal to a user
router.post('/admin/:id/grant', authRequired, adminRequired, async (req, res) => {
  const { user_id } = req.body;
  if (!user_id) return res.status(400).json({ error: '请选择用户' });
  const medal = db.prepare('SELECT * FROM medals WHERE id = ?').get(req.params.id);
  if (!medal) return res.status(404).json({ error: '勋章不存在' });
  const user = db.prepare('SELECT id, email, nickname FROM users WHERE id = ?').get(user_id);
  if (!user) return res.status(404).json({ error: '用户不存在' });
  const exists = db.prepare('SELECT id FROM user_medals WHERE user_id = ? AND medal_id = ?').get(user_id, req.params.id);
  if (exists) return res.status(409).json({ error: '该用户已拥有此勋章' });
  db.prepare('INSERT INTO user_medals (user_id, medal_id) VALUES (?, ?)').run(user_id, req.params.id);

  // Send in-app notification (站内信) + SMTP email to the awarded user
  try {
    await notify({
      userId: user_id,
      category: 'general',
      title: `获得新勋章：${medal.name}`,
      content: `恭喜您获得「${medal.name}」勋章！\n\n${medal.description ? '勋章介绍：' + medal.description + '\n' : ''}${medal.how_to_get ? '获取方式：' + medal.how_to_get : ''}\n\n前往个人中心查看您的勋章图鉴吧！`,
      relatedId: req.params.id,
      relatedType: 'medal',
    });
  } catch (e) {
    console.warn('[Medal] Notify failed:', e.message);
  }

  res.json({ ok: true });
});

// DELETE /api/medals/admin/:id/users/:userId — revoke medal
router.delete('/admin/:id/users/:userId', authRequired, adminRequired, async (req, res) => {
  const medal = db.prepare('SELECT * FROM medals WHERE id = ?').get(req.params.id);
  if (!medal) return res.status(404).json({ error: '勋章不存在' });
  const target = db.prepare('SELECT id, nickname FROM users WHERE id = ?').get(req.params.userId);
  if (!target) return res.status(404).json({ error: '用户不存在' });

  const result = db.prepare('DELETE FROM user_medals WHERE user_id = ? AND medal_id = ?')
    .run(req.params.userId, req.params.id);
  if (!result.changes) {
    return res.status(404).json({ error: '该用户未拥有此勋章' });
  }

  // 站内信告知用户（避免勋章无声消失）
  try {
    await notify({
      userId: Number(req.params.userId),
      category: 'general',
      title: `勋章已收回：${medal.name}`,
      content: `您的「${medal.name}」勋章已被管理员收回。\n\n如有疑问，请通过工单中心联系管理员。`,
      relatedId: medal.id,
      relatedType: 'medal',
    });
  } catch (e) {
    console.warn('[Medal] Revoke notify failed:', e.message);
  }

  res.json({ ok: true, revoked: result.changes });
});

export default router;
