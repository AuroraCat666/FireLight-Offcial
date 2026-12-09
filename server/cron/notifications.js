import db from '../db/init.js';
import { notify } from '../utils/notify.js';
import { fmtDateTime } from '../utils/date.js';

const INTERVAL_MS = 5 * 60 * 1000; // 5 minutes

/**
 * Cron job: periodically check and send automatic notifications
 */
export function startNotificationCron() {
  // Run immediately on startup, then every 5 minutes
  runChecks();
  setInterval(runChecks, INTERVAL_MS);
  console.log('[Cron] Notification cron started (every 5 minutes)');
}

function runChecks() {
  try {
    checkRegistrationDeadlines();
    checkRoundDeadlines();
  } catch (err) {
    console.error('[Cron] Notification check error:', err);
  }
}

/**
 * Scene 1: Registration deadline approaching (< 30 minutes)
 * Notify UNREGISTERED users for tournaments whose deadline is within 30 minutes
 */
function checkRegistrationDeadlines() {
  const tournaments = db.prepare(`
    SELECT * FROM tournaments
    WHERE registration_deadline > datetime('now', 'localtime')
      AND registration_deadline <= datetime('now', 'localtime', '+30 minutes')
      AND (notification_deadline_sent_at IS NULL
           OR notification_deadline_sent_at < datetime(registration_deadline, '-30 minutes'))
  `).all();

  for (const t of tournaments) {
    // Only notify users who have NOT registered yet
    const users = db.prepare(`
      SELECT id, nickname FROM users
      WHERE id NOT IN (
        SELECT user_id FROM registrations
        WHERE tournament_id = ? AND status = 'active'
      )
      AND role = 'user'
      AND banned = 0
    `).all(t.id);

    if (users.length === 0) continue;

    const deadlineStr = fmtDateTime(t.registration_deadline);
    for (const user of users) {
      notify({
        userId: user.id,
        category: 'tournament',
        title: `报名即将截止：${t.name}`,
        content: `「${t.name}」报名截止时间即将到来（${deadlineStr}），您尚未报名，请尽快完成报名。`,
        relatedId: t.id,
        relatedType: 'tournament',
      });
    }

    db.prepare(`UPDATE tournaments SET notification_deadline_sent_at = datetime('now', 'localtime') WHERE id = ?`).run(t.id);
    console.log(`[Cron] Sent registration deadline reminder to ${users.length} unregistered users for tournament ${t.id} (${t.name})`);
  }
}

/**
 * Scene 4: Round deadline approaching (< 30 minutes)
 * Notify registered users (first round: all registered; subsequent rounds: only advanced users)
 */
function checkRoundDeadlines() {
  const rounds = db.prepare(`
    SELECT r.*, t.name as tournament_name FROM rounds r
    JOIN tournaments t ON t.id = r.tournament_id
    WHERE r.deadline > datetime('now', 'localtime')
      AND r.deadline <= datetime('now', 'localtime', '+30 minutes')
      AND r.manual_status != 'closed'
      AND (r.notification_deadline_sent_at IS NULL
           OR r.notification_deadline_sent_at < datetime(r.deadline, '-30 minutes'))
  `).all();

  for (const round of rounds) {
    // Find the previous round (by sort_order)
    const prevRound = db.prepare(`
      SELECT * FROM rounds
      WHERE tournament_id = ? AND sort_order < ?
      ORDER BY sort_order DESC LIMIT 1
    `).get(round.tournament_id, round.sort_order);

    let users;
    if (!prevRound) {
      // First round: notify all users registered for this tournament
      users = db.prepare(`
        SELECT DISTINCT r.user_id, u.nickname
        FROM registrations r
        JOIN users u ON u.id = r.user_id
        WHERE r.tournament_id = ? AND r.status = 'active'
      `).all(round.tournament_id);
    } else {
      // Subsequent round: only notify users who advanced from previous round
      users = db.prepare(`
        SELECT DISTINCT rr.user_id, u.nickname
        FROM round_results rr
        JOIN users u ON u.id = rr.user_id
        WHERE rr.round_id = ? AND rr.status = 'advanced'
      `).all(prevRound.id);
    }

    if (users.length === 0) continue;

    const deadlineStr = fmtDateTime(round.deadline);
    for (const user of users) {
      notify({
        userId: user.id,
        category: 'tournament',
        title: `赛次即将结束：${round.name}`,
        content: `「${round.tournament_name} - ${round.name}」提交截止时间即将到来（${deadlineStr}），请尽快完成成绩提交。`,
        relatedId: round.id,
        relatedType: 'round',
      });
    }

    db.prepare(`UPDATE rounds SET notification_deadline_sent_at = datetime('now', 'localtime') WHERE id = ?`).run(round.id);
    console.log(`[Cron] Sent round deadline notification for round ${round.id} (${round.name}) to ${users.length} users`);
  }
}
