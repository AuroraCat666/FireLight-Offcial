import express from 'express';
import db from '../db/init.js';
import { authRequired, adminRequired, rootRequired } from '../middleware/auth.js';
import { notify } from '../utils/notify.js';

const router = express.Router();

// Public route (auth required, no admin needed) — must be before adminRequired middleware
// GET /api/stats/promotion/:roundId/:userId — check if user advanced from previous round
router.get('/promotion/:roundId/:userId', authRequired, (req, res) => {
  const roundId = Number(req.params.roundId);
  const userId = Number(req.params.userId);

  const round = db.prepare('SELECT * FROM rounds WHERE id = ?').get(roundId);
  if (!round) return res.status(404).json({ error: '赛次不存在' });

  // Find previous round in same tournament
  const prevRound = db.prepare(`
    SELECT * FROM rounds
    WHERE tournament_id = ? AND sort_order < ?
    ORDER BY sort_order DESC LIMIT 1
  `).get(round.tournament_id, round.sort_order);

  if (!prevRound) {
    // No previous round, everyone can participate
    return res.json({ can_participate: true, status: 'first_round', reason: 'first_round' });
  }

  // Check if previous round is settled
  if (!prevRound.settled_at) {
    return res.json({ can_participate: false, status: 'pending', reason: 'previous_round_not_settled', message: '上一赛次尚未结算' });
  }

  // Check if user advanced from previous round
  const result = db.prepare("SELECT status FROM round_results WHERE round_id = ? AND user_id = ?").get(prevRound.id, userId);
  if (!result) {
    return res.json({ can_participate: false, status: 'eliminated', reason: 'no_submission', message: '未参加上一赛次' });
  }

  if (result.status === 'advanced') {
    return res.json({ can_participate: true, status: 'advanced', reason: 'advanced' });
  } else {
    return res.json({ can_participate: false, status: 'eliminated', reason: 'eliminated', message: '淘汰，无法参加后续赛程' });
  }
});

// === Public stats routes (no auth needed) ===
// GET /api/stats/public/tournaments — list visible tournaments only
router.get('/public/tournaments', (_req, res) => {
  const rows = db.prepare(`
    SELECT id, name, cover_image, game_title, start_date, end_date
    FROM tournaments
    WHERE visibility = 'visible'
    ORDER BY created_at DESC
  `).all();
  res.json({ tournaments: rows });
});

// GET /api/stats/public/rounds/:tournamentId — list rounds (exclude upcoming)
router.get('/public/rounds/:tournamentId', (req, res) => {
  const rows = db.prepare(`
    SELECT id, name, deadline, image_count, sort_order, advance_mode, advance_value, settled_at, manual_status, start_date
    FROM rounds WHERE tournament_id = ?
    ORDER BY sort_order ASC
  `).all(req.params.tournamentId);

  const now = new Date();
  const visible = [];
  for (const r of rows) {
    const ms = r.manual_status || 'auto';
    if (ms === 'open') { r.effective_status = 'open'; }
    else if (ms === 'closed') { r.effective_status = 'closed'; }
    else {
      if (r.start_date) {
        const start = new Date(r.start_date);
        if (now < start) { continue; } // skip upcoming
      }
      r.effective_status = now < new Date(r.deadline) ? 'open' : 'closed';
    }
    visible.push(r);
  }
  res.json({ rounds: visible });
});

// GET /api/stats/public/rankings/:roundId — public ranking (no email, only approved + scored)
router.get('/public/rankings/:roundId', (req, res) => {
  const roundId = Number(req.params.roundId);
  const round = db.prepare('SELECT * FROM rounds WHERE id = ?').get(roundId);
  if (!round) return res.status(404).json({ error: '赛次不存在' });

  const rows = db.prepare(`
    SELECT s.id as submission_id, s.user_id, s.self_reported_scores,
           s.admin_verified_score, s.status, s.submitted_at,
           u.nickname,
           rr.status as promotion_status, rr.total_score as result_total, rr.rank as result_rank, rr.scores as result_scores
    FROM submissions s
    JOIN users u ON u.id = s.user_id
    LEFT JOIN round_results rr ON rr.round_id = s.round_id AND rr.user_id = s.user_id
    WHERE s.round_id = ? AND s.is_cancelled = 0 AND s.status = 'approved'
    ORDER BY CAST(s.admin_verified_score AS REAL) DESC NULLS LAST, s.submitted_at ASC
  `).all(roundId);

  rows.forEach((r, idx) => {
    try { r.self_reported_scores = JSON.parse(r.self_reported_scores) || []; } catch { r.self_reported_scores = []; }
    try { r.result_scores = JSON.parse(r.result_scores) || []; } catch { r.result_scores = []; }
    const songScores = r.result_scores.length > 0 ? r.result_scores : r.self_reported_scores;
    r.song_scores = songScores;
    r.display_rank = idx + 1;
    if (r.result_total) { r.total_score = r.result_total; }
    else if (r.admin_verified_score) { r.total_score = r.admin_verified_score; }
    else { r.total_score = null; }
    // Do not expose email
    delete r.email;
  });

  res.json({ round, rankings: rows });
});

// GET /api/stats/submissions/user/:userId — all submissions by user across all rounds (any logged-in user)
router.get('/submissions/user/:userId', authRequired, (req, res) => {
  const userId = Number(req.params.userId);
  if (!Number.isInteger(userId) || userId <= 0) return res.status(400).json({ error: '参数错误' });
  const rows = db.prepare(`
    SELECT s.id, s.score_image_urls, s.self_reported_scores, s.admin_verified_score,
           s.status, s.reject_reason, s.submitted_at, s.reviewed_at, s.is_cancelled, s.video_url,
           r.name as round_name, r.deadline as round_deadline, r.image_count,
           t.name as tournament_name,
           rr.status as promotion_status, rr.rank as promotion_rank
    FROM submissions s
    JOIN rounds r ON r.id = s.round_id
    JOIN tournaments t ON t.id = r.tournament_id
    LEFT JOIN round_results rr ON rr.round_id = s.round_id AND rr.user_id = s.user_id
    WHERE s.user_id = ?
    ORDER BY s.submitted_at DESC
  `).all(userId);
  rows.forEach(r => {
    try { r.score_image_urls = JSON.parse(r.score_image_urls) || []; } catch { r.score_image_urls = []; }
    try { r.self_reported_scores = JSON.parse(r.self_reported_scores) || []; } catch { r.self_reported_scores = []; }
  });
  res.json({ submissions: rows });
});

// All routes below require auth + admin
router.use(authRequired, adminRequired);

// GET /api/stats/tournaments — list all tournaments for stats selection
router.get('/tournaments', (_req, res) => {
  const rows = db.prepare(`
    SELECT id, name, cover_image, game_title, start_date, end_date, visibility
    FROM tournaments
    ORDER BY created_at DESC
  `).all();
  res.json({ tournaments: rows });
});

// GET /api/stats/rounds/:tournamentId — list rounds for a tournament
router.get('/rounds/:tournamentId', (req, res) => {
  const rows = db.prepare(`
    SELECT id, name, deadline, image_count, sort_order, advance_mode, advance_value, settled_at, manual_status
    FROM rounds WHERE tournament_id = ?
    ORDER BY sort_order ASC
  `).all(req.params.tournamentId);

  // Add pending count and effective status for each round
  for (const r of rows) {
    const pending = db.prepare("SELECT COUNT(*) as c FROM submissions WHERE round_id = ? AND status = 'pending' AND is_cancelled = 0").get(r.id);
    r.pending_count = pending.c;
    const total = db.prepare("SELECT COUNT(*) as c FROM submissions WHERE round_id = ? AND is_cancelled = 0").get(r.id);
    r.total_count = total.c;
    const approved = db.prepare("SELECT COUNT(*) as c FROM submissions WHERE round_id = ? AND status = 'approved' AND is_cancelled = 0").get(r.id);
    r.approved_count = approved.c;
    // compute effective status
    const ms = r.manual_status || 'auto';
    if (ms === 'open') r.effective_status = 'open';
    else if (ms === 'closed') r.effective_status = 'closed';
    else {
      const now = new Date();
      if (r.start_date) {
        const start = new Date(r.start_date);
        if (now < start) { r.effective_status = 'upcoming'; continue; }
      }
      r.effective_status = now < new Date(r.deadline) ? 'open' : 'closed';
    }
  }

  res.json({ rounds: rows });
});

// GET /api/stats/rankings/:roundId — detailed ranking table for a round
router.get('/rankings/:roundId', (req, res) => {
  const roundId = Number(req.params.roundId);
  const round = db.prepare('SELECT * FROM rounds WHERE id = ?').get(roundId);
  if (!round) return res.status(404).json({ error: '赛次不存在' });

    // All approved submissions for this round (not cancelled), ordered by score desc
    const rows = db.prepare(`
      SELECT s.id as submission_id, s.user_id, s.score_image_urls, s.self_reported_scores,
             s.admin_verified_score, s.status, s.is_cancelled, s.submitted_at,
             u.nickname, u.email,
             rr.status as promotion_status, rr.total_score as result_total, rr.rank as result_rank, rr.scores as result_scores
      FROM submissions s
      JOIN users u ON u.id = s.user_id
      LEFT JOIN round_results rr ON rr.round_id = s.round_id AND rr.user_id = s.user_id
      WHERE s.round_id = ? AND s.is_cancelled = 0 AND s.status = 'approved'
      ORDER BY CAST(s.admin_verified_score AS REAL) DESC NULLS LAST, s.submitted_at ASC
    `).all(roundId);

  rows.forEach((r, idx) => {
    try { r.score_image_urls = JSON.parse(r.score_image_urls) || []; } catch { r.score_image_urls = []; }
    try { r.self_reported_scores = JSON.parse(r.self_reported_scores) || []; } catch { r.self_reported_scores = []; }
    try { r.result_scores = JSON.parse(r.result_scores) || []; } catch { r.result_scores = []; }
    // Fill per-song scores array to match image_count
    const songScores = r.result_scores.length > 0 ? r.result_scores : r.self_reported_scores;
    r.song_scores = songScores;
    // Rank (1-based)
    r.display_rank = idx + 1;
    // Total score
    if (r.result_total) {
      r.total_score = r.result_total;
    } else if (r.admin_verified_score) {
      r.total_score = r.admin_verified_score;
    } else {
      r.total_score = null;
    }
  });

  res.json({ round, rankings: rows });
});

// PUT /api/stats/submissions/:id/score — ROOT admin updates verified song scores (auto-calculates total)
router.put('/submissions/:id/score', rootRequired, (req, res) => {
  const { admin_verified_score, verified_song_scores } = req.body;
  if (!admin_verified_score || !String(admin_verified_score).trim()) {
    return res.status(400).json({ error: '请输入确认分数' });
  }
  const num = Number(String(admin_verified_score).trim());
  // 查询赛次的图片数量（= 歌曲数量），总分上限 = 歌曲数 × 1,000,000
  const sub0 = db.prepare('SELECT round_id FROM submissions WHERE id = ?').get(req.params.id);
  const round0 = sub0 ? db.prepare('SELECT image_count FROM rounds WHERE id = ?').get(sub0.round_id) : null;
  const songCount0 = round0?.image_count || 1;
  const maxScore0 = songCount0 * 1000000;
  if (isNaN(num) || !(num >= 0 && num <= maxScore0)) {
    return res.status(400).json({ error: `确认分数必须在 0 - ${maxScore0.toLocaleString()} 之间（${songCount0} 首歌）` });
  }
  const sub = db.prepare('SELECT * FROM submissions WHERE id = ?').get(req.params.id);
  if (!sub) return res.status(404).json({ error: '提交不存在' });

  // Update verified song scores array if provided
  if (verified_song_scores && Array.isArray(verified_song_scores)) {
    db.prepare('UPDATE submissions SET self_reported_scores = ?, admin_verified_score = ? WHERE id = ?').run(
      JSON.stringify(verified_song_scores), String(num), req.params.id
    );
  } else {
    db.prepare('UPDATE submissions SET admin_verified_score = ? WHERE id = ?').run(String(num), req.params.id);
  }

  // If round is already settled, update round_results too
  const round = db.prepare('SELECT * FROM rounds WHERE id = ?').get(sub.round_id);
  if (round.settled_at) {
    recalculateRoundResults(sub.round_id);
  }

  const updated = db.prepare('SELECT * FROM submissions WHERE id = ?').get(req.params.id);
  res.json({ submission: updated });
});

// PUT /api/stats/submissions/:id/cancel — root admin cancels a submission
router.put('/submissions/:id/cancel', rootRequired, (req, res) => {
  const sub = db.prepare('SELECT * FROM submissions WHERE id = ?').get(req.params.id);
  if (!sub) return res.status(404).json({ error: '提交不存在' });
  db.prepare('UPDATE submissions SET is_cancelled = 1 WHERE id = ?').run(req.params.id);
  // Remove from round_results if settled
  db.prepare('DELETE FROM round_results WHERE round_id = ? AND user_id = ?').run(sub.round_id, sub.user_id);
  res.json({ ok: true });
});

// PUT /api/stats/submissions/:id/restore — root admin restores a cancelled submission
router.put('/submissions/:id/restore', rootRequired, (req, res) => {
  const sub = db.prepare('SELECT * FROM submissions WHERE id = ?').get(req.params.id);
  if (!sub) return res.status(404).json({ error: '提交不存在' });
  db.prepare('UPDATE submissions SET is_cancelled = 0 WHERE id = ?').run(req.params.id);
  // If round is settled, recalculate
  const round = db.prepare('SELECT * FROM rounds WHERE id = ?').get(sub.round_id);
  if (round.settled_at) {
    recalculateRoundResults(sub.round_id);
  }
  res.json({ ok: true });
});

// POST /api/stats/settle/:roundId — root admin calculates promotion results
router.post('/settle/:roundId', rootRequired, (req, res) => {
  const roundId = Number(req.params.roundId);
  const round = db.prepare('SELECT * FROM rounds WHERE id = ?').get(roundId);
  if (!round) return res.status(404).json({ error: '赛次不存在' });
  if (round.advance_mode === 'none') {
    return res.status(400).json({ error: '本赛次未配置晋级模式' });
  }

  // Check all submissions are reviewed (no pending)
  const pending = db.prepare("SELECT COUNT(*) as c FROM submissions WHERE round_id = ? AND status = 'pending' AND is_cancelled = 0").get(roundId);
  if (pending.c > 0) {
    return res.status(400).json({ error: `还有 ${pending.c} 条提交未审核，无法结算` });
  }

  // Get all approved submissions ordered by score
  const rows = db.prepare(`
    SELECT s.id, s.user_id, s.admin_verified_score
    FROM submissions s
    WHERE s.round_id = ? AND s.status = 'approved' AND s.is_cancelled = 0
    ORDER BY CAST(s.admin_verified_score AS REAL) DESC
  `).all(roundId);

  if (rows.length === 0) {
    return res.status(400).json({ error: '没有可结算的已审核成绩' });
  }

  const total = rows.length;
  let advanced = [];

  if (round.advance_mode === 'percentage') {
    const pct = Number(round.advance_value) || 50;
    const count = Math.max(1, Math.ceil(total * pct / 100));
    advanced = rows.slice(0, count);
  } else if (round.advance_mode === 'rank') {
    const rankLimit = Number(round.advance_value) || 1;
    advanced = rows.slice(0, Math.min(rankLimit, total));
  } else if (round.advance_mode === 'score') {
    const threshold = Number(round.advance_value) || 0;
    advanced = rows.filter(r => Number(r.admin_verified_score) >= threshold);
  }

  // Clear old results
  db.prepare('DELETE FROM round_results WHERE round_id = ?').run(roundId);

  // Insert new results
  const stmt = db.prepare(`
    INSERT INTO round_results (round_id, user_id, total_score, rank, status, scores)
    VALUES (?, ?, ?, ?, ?, ?)
  `);

  for (let i = 0; i < rows.length; i++) {
    const r = rows[i];
    const isAdvanced = advanced.some(a => a.user_id === r.user_id);
    const sub = db.prepare('SELECT self_reported_scores FROM submissions WHERE id = ?').get(r.id);
    let scores = [];
    try { scores = JSON.parse(sub.self_reported_scores); } catch { scores = []; }
    stmt.run(roundId, r.user_id, r.admin_verified_score, i + 1, isAdvanced ? 'advanced' : 'eliminated', JSON.stringify(scores));
  }

  // Mark round as settled
  db.prepare("UPDATE rounds SET settled_at = datetime('now', 'localtime') WHERE id = ?").run(roundId);

  // Get updated round + results
  const results = db.prepare(`
    SELECT rr.*, u.nickname, u.email
    FROM round_results rr
    JOIN users u ON u.id = rr.user_id
    WHERE rr.round_id = ?
    ORDER BY rr.rank ASC
  `).all(roundId);

  // Notify users of promotion/elimination
  for (const rr of results) {
    if (rr.status === 'advanced') {
      notify({
        userId: rr.user_id,
        category: 'promotion',
        title: `恭喜晋级：${round.name}`,
        content: `您在「${round.name}」中排名第 ${rr.rank}，成功晋级下一赛次！`,
        relatedId: roundId,
        relatedType: 'round',
      });
    } else {
      notify({
        userId: rr.user_id,
        category: 'promotion',
        title: `淘汰通知：${round.name}`,
        content: `您在「${round.name}」中排名第 ${rr.rank}，未能晋级下一赛次。`,
        relatedId: roundId,
        relatedType: 'round',
      });
    }
  }

  res.json({ round_id: roundId, settled_at: new Date().toISOString(), total, advanced_count: advanced.length, results });
});

// Helper: recalculate round results after score change
function recalculateRoundResults(roundId) {
  const round = db.prepare('SELECT * FROM rounds WHERE id = ?').get(roundId);
  if (!round || !round.settled_at || round.advance_mode === 'none') return;

  const rows = db.prepare(`
    SELECT s.id, s.user_id, s.admin_verified_score
    FROM submissions s
    WHERE s.round_id = ? AND s.status = 'approved' AND s.is_cancelled = 0
    ORDER BY CAST(s.admin_verified_score AS REAL) DESC
  `).all(roundId);

  const total = rows.length;
  let advanced = [];

  if (round.advance_mode === 'percentage') {
    const pct = Number(round.advance_value) || 50;
    const count = Math.max(1, Math.ceil(total * pct / 100));
    advanced = rows.slice(0, count);
  } else if (round.advance_mode === 'rank') {
    const rankLimit = Number(round.advance_value) || 1;
    advanced = rows.slice(0, Math.min(rankLimit, total));
  } else if (round.advance_mode === 'score') {
    const threshold = Number(round.advance_value) || 0;
    advanced = rows.filter(r => Number(r.admin_verified_score) >= threshold);
  }

  db.prepare('DELETE FROM round_results WHERE round_id = ?').run(roundId);
  const stmt = db.prepare(`
    INSERT INTO round_results (round_id, user_id, total_score, rank, status, scores)
    VALUES (?, ?, ?, ?, ?, ?)
  `);

  for (let i = 0; i < rows.length; i++) {
    const r = rows[i];
    const isAdvanced = advanced.some(a => a.user_id === r.user_id);
    const sub = db.prepare('SELECT self_reported_scores FROM submissions WHERE id = ?').get(r.id);
    let scores = [];
    try { scores = JSON.parse(sub.self_reported_scores); } catch { scores = []; }
    stmt.run(roundId, r.user_id, r.admin_verified_score, i + 1, isAdvanced ? 'advanced' : 'eliminated', JSON.stringify(scores));
  }
}

// GET /api/stats/overview — keep for dashboard compatibility
router.get('/overview', (_req, res) => {
  const totalUsers = db.prepare('SELECT COUNT(*) as c FROM users').get().c;
  const totalTournaments = db.prepare('SELECT COUNT(*) as c FROM tournaments').get().c;
  const totalRounds = db.prepare('SELECT COUNT(*) as c FROM rounds').get().c;
  const totalSubmissions = db.prepare('SELECT COUNT(*) as c FROM submissions').get().c;
  const pendingCount = db.prepare("SELECT COUNT(*) as c FROM submissions WHERE status = 'pending'").get().c;
  const approvedCount = db.prepare("SELECT COUNT(*) as c FROM submissions WHERE status = 'approved'").get().c;
  const rejectedCount = db.prepare("SELECT COUNT(*) as c FROM submissions WHERE status = 'rejected'").get().c;
  res.json({
    totalUsers, totalTournaments, totalRounds,
    totalSubmissions, pendingCount, approvedCount, rejectedCount
  });
});

// GET /api/stats/round-participation — keep for dashboard compatibility
router.get('/round-participation', (_req, res) => {
  const rows = db.prepare(`
    SELECT r.name as round_name,
           t.name as tournament_name,
           COUNT(s.id) as participant_count,
           AVG(CASE WHEN s.admin_verified_score IS NOT NULL
               THEN CAST(s.admin_verified_score AS REAL) END) as avg_score
    FROM rounds r
    LEFT JOIN submissions s ON s.round_id = r.id AND s.is_cancelled = 0
    JOIN tournaments t ON t.id = r.tournament_id
    GROUP BY r.id
    ORDER BY r.sort_order ASC
  `).all();
  res.json({ rounds: rows });
});

export default router;
