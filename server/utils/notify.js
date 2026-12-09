import db from '../db/init.js';
import { sendNotificationEmail } from './mailer.js';

/**
 * Send a system notification to user (站内信 + SMTP邮件)
 * JPush 推送已移除。
 * @param {Object} options
 * @param {number} options.userId - target user ID (required)
 * @param {string} options.category - tournament|review|appeal|ticket|ban|promotion|general
 * @param {string} options.title
 * @param {string} options.content
 * @param {number|null} options.relatedId - related entity id
 * @param {string|null} options.relatedType - tournament|submission|appeal|ticket|user
 */
export async function notify({ userId, category = 'general', title, content, relatedId = null, relatedType = null, senderId = null, senderName = '系统', attachmentMedalId = null }) {
  // 1. Write in-app message to DB
  db.prepare(`
    INSERT INTO messages (sender_id, sender_name, recipient_id, title, content, type, category, is_all, related_id, related_type, attachment_medal_id, created_at)
    VALUES (?, ?, ?, ?, ?, 'auto', ?, 0, ?, ?, ?, datetime('now', 'localtime'))
  `).run(
    senderId, senderName,
    userId, title, content,
    category, relatedId, relatedType, attachmentMedalId
  );

  // 2. Send SMTP email to user
  try {
    const user = db.prepare('SELECT email, nickname FROM users WHERE id = ?').get(userId);
    if (user && user.email) {
      await sendNotificationEmail({
        to: user.email,
        nickname: user.nickname,
        title,
        content,
        category,
      });
    }
  } catch (err) {
    // Email failure should not block the message
    console.error('[Notify] Email error (non-critical):', err.message);
  }
}

/**
 * Send system broadcast to all users (广播 — 站内信 + SMTP邮件)
 */
export async function notifyAll({ category = 'general', title, content, relatedId = null, relatedType = null, attachmentMedalId = null }) {
  const isAll = 1;

  // 1. Create a single broadcast message record in DB
  db.prepare(`
    INSERT INTO messages (sender_id, sender_name, recipient_id, title, content, type, category, is_all, related_id, related_type, attachment_medal_id, created_at)
    VALUES (?, ?, ?, ?, ?, 'auto', ?, ?, ?, ?, ?, datetime('now', 'localtime'))
  `).run(
    null, '系统',
    null, title, content,
    category, isAll, relatedId, relatedType, attachmentMedalId
  );

  // 2. Send SMTP email to ALL active users (concurrent batches of 10)
  try {
    const users = db.prepare('SELECT id, email, nickname FROM users WHERE banned = 0 AND email IS NOT NULL').all();
    console.log(`[Notify] Broadcasting to ${users.length} users via SMTP`);

    const BATCH = 10;
    for (let i = 0; i < users.length; i += BATCH) {
      const batch = users.slice(i, i + BATCH);
      await Promise.all(batch.map(async (user) => {
        try {
          await sendNotificationEmail({
            to: user.email,
            nickname: user.nickname,
            title,
            content,
            category,
          });
          console.log(`[Notify] Email sent to user ${user.id}: ${user.email}`);
        } catch (err) {
          console.error(`[Notify] Email failed for user ${user.id}:`, err.message);
        }
      }));
    }
  } catch (err) {
    console.error('[Notify] Broadcast email error (non-critical):', err.message);
  }
}
