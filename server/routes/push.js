import express from 'express';
import { authRequired } from '../middleware/auth.js';
import { savePushToken, removePushToken } from '../utils/push.js';

const router = express.Router();

/**
 * POST /api/push/register
 * Register device push token after JPush initialization
 */
router.post('/register', authRequired, (req, res) => {
  const { registrationId } = req.body;

  if (!registrationId || typeof registrationId !== 'string') {
    return res.status(400).json({ error: '缺少 registrationId' });
  }

  const ok = savePushToken(req.user.id, registrationId);
  if (ok) {
    res.json({ ok: true });
  } else {
    res.status(500).json({ error: '保存推送令牌失败' });
  }
});

/**
 * POST /api/push/unregister
 * Remove device push token on logout
 */
router.post('/unregister', authRequired, (req, res) => {
  const { registrationId } = req.body;

  if (!registrationId || typeof registrationId !== 'string') {
    return res.status(400).json({ error: '缺少 registrationId' });
  }

  const ok = removePushToken(req.user.id, registrationId);
  if (ok) {
    res.json({ ok: true });
  } else {
    res.status(500).json({ error: '移除推送令牌失败' });
  }
});

export default router;
