import express from 'express';
import multer from 'multer';
import path from 'path';
import { fileURLToPath } from 'url';
import db from '../db/init.js';
import { authRequired, banCheck } from '../middleware/auth.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

const storage = multer.diskStorage({
  destination: path.join(__dirname, '..', 'uploads'),
  filename: (_req, file, cb) => {
    const ext = path.extname(file.originalname);
    cb(null, `score-${Date.now()}-${Math.round(Math.random() * 1e9)}${ext}`);
  },
});
const upload = multer({
  storage,
  limits: { fileSize: 10 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    if (/^image\//.test(file.mimetype)) cb(null, true);
    else cb(new Error('仅支持图片文件'));
  },
});

const router = express.Router();

// POST /api/submissions/upload — user uploads score images (multi)
// Form fields: round_id, self_reported_scores (JSON array), video_url, images[] (1-6 files)
router.post('/upload', authRequired, banCheck, upload.array('images', 6), (req, res) => {
  if (!req.files || req.files.length === 0) {
    return res.status(400).json({ error: '请上传成绩截图' });
  }
  const { round_id, self_reported_scores, video_url } = req.body;
  if (!round_id) {
    return res.status(400).json({ error: '赛次为必填' });
  }
  if (video_url && !/^https?:\/\/.+/i.test(String(video_url))) {
    return res.status(400).json({ error: '视频链接必须以 http:// 或 https:// 开头' });
  }

  const round = db.prepare('SELECT * FROM rounds WHERE id = ?').get(Number(round_id));
  if (!round) return res.status(404).json({ error: '赛次不存在' });

  // check round status (manual override + start/deadline)
  const manual = round.manual_status || 'auto';
  let canSubmit = false;
  if (manual === 'open') {
    canSubmit = true;
  } else if (manual === 'closed') {
    canSubmit = false;
  } else {
    const now = new Date();
    // If start_date is set, must be past start_date to submit
    if (round.start_date && now < new Date(round.start_date)) {
      canSubmit = false;
    } else {
      canSubmit = now < new Date(round.deadline);
    }
  }
  if (!canSubmit) {
    if (round.start_date && new Date() < new Date(round.start_date)) {
      return res.status(400).json({ error: '该赛次尚未开放提交' });
    }
    return res.status(400).json({ error: '该赛次提交已截止' });
  }

  // check registration — must be registered for the tournament (active)
  const reg = db.prepare("SELECT id FROM registrations WHERE user_id = ? AND tournament_id = ? AND status = 'active'").get(req.user.id, round.tournament_id);
  if (!reg) {
    return res.status(403).json({ error: '请先报名该比赛后再提交成绩' });
  }

  // check promotion — if this is not the first round, user must have advanced from previous round
  const allRounds = db.prepare('SELECT id FROM rounds WHERE tournament_id = ? ORDER BY sort_order ASC, id ASC').all(round.tournament_id);
  const roundIndex = allRounds.findIndex(r => r.id === round.id);
  if (roundIndex > 0) {
    const prevRound = allRounds[roundIndex - 1];
    const prevResult = db.prepare('SELECT status FROM round_results WHERE round_id = ? AND user_id = ?').get(prevRound.id, req.user.id);
    if (!prevResult || prevResult.status !== 'advanced') {
      return res.status(403).json({ error: '您未通过上一赛次的晋级，无法参加本轮比赛' });
    }
  }

  // check duplicate submission — pending/approved forbidden; rejected allowed to re-submit
  const existingSub = db.prepare(`
    SELECT s.*
    FROM submissions s
    WHERE s.user_id = ? AND s.round_id = ? AND s.is_cancelled = 0
    ORDER BY s.submitted_at DESC
    LIMIT 1
  `).get(req.user.id, round.id);
  if (existingSub) {
    if (existingSub.status === 'pending') {
      return res.status(409).json({ error: '您已提交过成绩，正在审核中，请勿重复提交' });
    }
    if (existingSub.status === 'approved') {
      return res.status(409).json({ error: '您的成绩已通过审核，无需再次提交' });
    }
    // rejected → allow re-submit
  }

  // validate image count
  const required = round.image_count || 1;
  if (req.files.length !== required) {
    return res.status(400).json({ error: `本赛次要求上传 ${required} 张图片，当前上传了 ${req.files.length} 张` });
  }

  // parse self_reported_scores — should be a JSON array with `required` elements
  let scores;
  try {
    scores = JSON.parse(self_reported_scores);
    if (!Array.isArray(scores) || scores.length !== required) {
      return res.status(400).json({ error: `需要输入 ${required} 个成绩` });
    }
    // Validate each score: must be a valid number, 0-1000000
    for (let i = 0; i < scores.length; i++) {
      const raw = String(scores[i]).trim();
      const num = Number(raw);
      if (raw === '' || isNaN(num) || !/^\d+(\.\d+)?$/.test(raw)) {
        return res.status(400).json({ error: `第 ${i + 1} 项成绩必须是数字` });
      }
      if (!(num >= 0 && num <= 1000000)) {
        return res.status(400).json({ error: `第 ${i + 1} 项成绩必须在 0 - 1,000,000 之间（含边界）` });
      }
      // store as clean number string
      scores[i] = String(num);
    }
  } catch {
    return res.status(400).json({ error: '成绩格式错误' });
  }

  const imageUrls = req.files.map(f => `/uploads/${f.filename}`);
  const info = db.prepare(`
    INSERT INTO submissions (user_id, round_id, score_image_urls, self_reported_scores, video_url)
    VALUES (?, ?, ?, ?, ?)
  `).run(req.user.id, Number(round_id), JSON.stringify(imageUrls), JSON.stringify(scores), video_url || null);

  const submission = db.prepare(`
    SELECT s.*, r.name as round_name, t.name as tournament_name
    FROM submissions s
    JOIN rounds r ON r.id = s.round_id
    JOIN tournaments t ON t.id = r.tournament_id
    WHERE s.id = ?
  `).get(info.lastInsertRowid);
  submission.score_image_urls = JSON.parse(submission.score_image_urls);
  submission.self_reported_scores = JSON.parse(submission.self_reported_scores);
  res.json({ submission });
});

// GET /api/submissions/my — current user's submissions
router.get('/my', authRequired, (req, res) => {
  const rows = db.prepare(`
    SELECT s.*, r.name as round_name, r.settled_at as round_settled_at, t.name as tournament_name, t.game_title,
           rr.status as promotion_status, rr.rank as promotion_rank, rr.total_score as promotion_total
    FROM submissions s
    JOIN rounds r ON r.id = s.round_id
    JOIN tournaments t ON t.id = r.tournament_id
    LEFT JOIN round_results rr ON rr.round_id = s.round_id AND rr.user_id = s.user_id
    WHERE s.user_id = ?
    ORDER BY s.submitted_at DESC
  `).all(req.user.id);
  rows.forEach(r => {
    r.score_image_urls = JSON.parse(r.score_image_urls);
    try { r.self_reported_scores = JSON.parse(r.self_reported_scores); } catch { r.self_reported_scores = [r.self_reported_score].filter(Boolean); }
  });
  res.json({ submissions: rows });
});

// GET /api/submissions/round/:roundId — public submissions for a round (approved only)
router.get('/round/:roundId', (req, res) => {
  const rows = db.prepare(`
    SELECT s.id, s.admin_verified_score, s.status, s.submitted_at,
           u.id AS user_id, u.nickname
    FROM submissions s
    JOIN users u ON u.id = s.user_id
    WHERE s.round_id = ? AND s.status = 'approved'
    ORDER BY CAST(s.admin_verified_score AS REAL) DESC
  `).all(req.params.roundId);
  res.json({ submissions: rows });
});

// GET /api/submissions/:id — single submission detail (for appeal)
router.get('/:id', authRequired, (req, res) => {
  const sub = db.prepare(`
    SELECT s.*, r.name as round_name, t.name as tournament_name
    FROM submissions s
    JOIN rounds r ON r.id = s.round_id
    JOIN tournaments t ON t.id = r.tournament_id
    WHERE s.id = ?
  `).get(req.params.id);
  if (!sub) return res.status(404).json({ error: '提交记录不存在' });
  if (sub.user_id !== req.user.id && req.user.role !== 'admin') {
    return res.status(403).json({ error: '无权查看' });
  }
  sub.score_image_urls = JSON.parse(sub.score_image_urls);
  try { sub.self_reported_scores = JSON.parse(sub.self_reported_scores); } catch { sub.self_reported_scores = []; }
  res.json({ submission: sub });
});

export default router;
