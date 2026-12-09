import Database from 'better-sqlite3';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const dbPath = path.join(__dirname, 'firelight.db');

const db = new Database(dbPath);
db.pragma('journal_mode = WAL');
db.pragma('foreign_keys = ON');

// ---- Schema ----
db.exec(`
CREATE TABLE IF NOT EXISTS users (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  email TEXT UNIQUE NOT NULL,
  password TEXT NOT NULL,
  nickname TEXT NOT NULL,
  avatar TEXT,
  role TEXT NOT NULL DEFAULT 'user',
  banned INTEGER NOT NULL DEFAULT 0,
  ban_until TEXT,
  token_version INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS tournaments (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,
  cover_image TEXT,
  game_title TEXT NOT NULL,
  start_date TEXT NOT NULL,
  end_date TEXT NOT NULL,
  prize_info TEXT,
  description TEXT,
  visibility TEXT NOT NULL DEFAULT 'visible',
  registration_deadline TEXT,
  prevent_rejoin INTEGER NOT NULL DEFAULT 1,
  registration_start TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS rounds (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  tournament_id INTEGER NOT NULL,
  name TEXT NOT NULL,
  start_date TEXT,
  deadline TEXT NOT NULL,
  submit_requirement TEXT,
  image_count INTEGER NOT NULL DEFAULT 1,
  sort_order INTEGER NOT NULL DEFAULT 0,
  manual_status TEXT NOT NULL DEFAULT 'auto',
  song_publish_status TEXT NOT NULL DEFAULT 'hidden',
  song_publish_at TEXT,
  advance_mode TEXT NOT NULL DEFAULT 'none',
  advance_value TEXT,
  settled_at TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  FOREIGN KEY (tournament_id) REFERENCES tournaments(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS songs (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  round_id INTEGER NOT NULL,
  title TEXT NOT NULL,
  artist TEXT,
  difficulty TEXT,
  chart_level INTEGER,
  note TEXT,
  sort_order INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  FOREIGN KEY (round_id) REFERENCES rounds(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS links (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,
  url TEXT NOT NULL,
  sort_order INTEGER NOT NULL DEFAULT 0,
  visible INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS settings (
  key TEXT PRIMARY KEY,
  value TEXT,
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS verify_codes (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  email TEXT NOT NULL,
  code TEXT NOT NULL,
  type TEXT NOT NULL DEFAULT 'register',
  used INTEGER NOT NULL DEFAULT 0,
  attempts INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  expires_at TEXT NOT NULL DEFAULT (datetime('now', '+5 minutes'))
);
CREATE INDEX IF NOT EXISTS idx_verify_codes_email ON verify_codes(email, type, created_at);

CREATE TABLE IF NOT EXISTS registrations (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER NOT NULL,
  tournament_id INTEGER NOT NULL,
  player_number TEXT,
  status TEXT NOT NULL DEFAULT 'active',
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
  FOREIGN KEY (tournament_id) REFERENCES tournaments(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS submissions (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER NOT NULL,
  round_id INTEGER NOT NULL,
  score_image_urls TEXT NOT NULL,
  self_reported_scores TEXT NOT NULL,
  video_url TEXT,
  admin_verified_score TEXT,
  status TEXT NOT NULL DEFAULT 'pending',
  reject_reason TEXT,
  is_cancelled INTEGER NOT NULL DEFAULT 0,
  submitted_at TEXT NOT NULL DEFAULT (datetime('now')),
  reviewed_at TEXT,
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
  FOREIGN KEY (round_id) REFERENCES rounds(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS tickets (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER NOT NULL,
  title TEXT NOT NULL,
  content TEXT NOT NULL,
  category TEXT NOT NULL DEFAULT 'general',
  status TEXT NOT NULL DEFAULT 'pending',
  admin_reply TEXT,
  replied_at TEXT,
  last_message_at TEXT,
  user_replied_after_admin INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS ticket_messages (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  ticket_id INTEGER NOT NULL,
  sender_id INTEGER,
  sender_name TEXT NOT NULL DEFAULT '',
  sender_role TEXT NOT NULL DEFAULT 'user',
  content TEXT NOT NULL,
  is_auto INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  FOREIGN KEY (ticket_id) REFERENCES tickets(id) ON DELETE CASCADE,
  FOREIGN KEY (sender_id) REFERENCES users(id) ON DELETE SET NULL
);
CREATE INDEX IF NOT EXISTS idx_ticket_messages_ticket ON ticket_messages(ticket_id, created_at);

CREATE TABLE IF NOT EXISTS round_results (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  round_id INTEGER NOT NULL,
  user_id INTEGER NOT NULL,
  total_score TEXT,
  rank INTEGER,
  status TEXT NOT NULL DEFAULT 'eliminated',
  scores TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  FOREIGN KEY (round_id) REFERENCES rounds(id) ON DELETE CASCADE,
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
  UNIQUE(round_id, user_id)
);

CREATE TABLE IF NOT EXISTS messages (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  sender_id INTEGER,
  sender_name TEXT NOT NULL DEFAULT '系统',
  recipient_id INTEGER,
  type TEXT NOT NULL DEFAULT 'auto',
  category TEXT NOT NULL DEFAULT 'general',
  title TEXT NOT NULL,
  content TEXT NOT NULL,
  is_read INTEGER NOT NULL DEFAULT 0,
  is_all INTEGER NOT NULL DEFAULT 0,
  related_id INTEGER,
  related_type TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime')),
  FOREIGN KEY (sender_id) REFERENCES users(id) ON DELETE SET NULL,
  FOREIGN KEY (recipient_id) REFERENCES users(id) ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS idx_messages_recipient ON messages(recipient_id, is_read, created_at);
CREATE INDEX IF NOT EXISTS idx_messages_all ON messages(is_all, created_at);

CREATE TABLE IF NOT EXISTS push_tokens (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER NOT NULL,
  registration_id TEXT NOT NULL,
  platform TEXT NOT NULL DEFAULT 'android',
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  UNIQUE(user_id, registration_id),
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS idx_push_tokens_user ON push_tokens(user_id);

CREATE TABLE IF NOT EXISTS likes (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  giver_id INTEGER NOT NULL,
  target_id INTEGER NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime')),
  FOREIGN KEY (giver_id) REFERENCES users(id) ON DELETE CASCADE,
  FOREIGN KEY (target_id) REFERENCES users(id) ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS idx_likes_giver_target ON likes(giver_id, target_id, created_at);
CREATE INDEX IF NOT EXISTS idx_likes_target ON likes(target_id, created_at);

CREATE TABLE IF NOT EXISTS medals (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,
  image TEXT,
  icon TEXT,
  description TEXT,
  how_to_get TEXT,
  is_builtin INTEGER NOT NULL DEFAULT 0,
  claimable INTEGER NOT NULL DEFAULT 0,
  sort_order INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS user_medals (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER NOT NULL,
  medal_id INTEGER NOT NULL,
  awarded_at TEXT NOT NULL DEFAULT (datetime('now')),
  UNIQUE(user_id, medal_id),
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
  FOREIGN KEY (medal_id) REFERENCES medals(id) ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS idx_user_medals_user ON user_medals(user_id);

-- 站内信附件（勋章）领取记录：广播消息全员共享一行，领取状态必须按用户隔离
CREATE TABLE IF NOT EXISTS message_claims (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  message_id INTEGER NOT NULL,
  user_id INTEGER NOT NULL,
  claimed_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime')),
  UNIQUE(message_id, user_id),
  FOREIGN KEY (message_id) REFERENCES messages(id) ON DELETE CASCADE,
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS idx_message_claims_user ON message_claims(user_id);

-- 站内信广播的"个人删除"记录：广播全员共享一行，用户删除只是对自己不可见（软删除）
CREATE TABLE IF NOT EXISTS message_dismissals (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  message_id INTEGER NOT NULL,
  user_id INTEGER NOT NULL,
  deleted_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime')),
  UNIQUE(message_id, user_id),
  FOREIGN KEY (message_id) REFERENCES messages(id) ON DELETE CASCADE,
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS idx_message_dismissals_user ON message_dismissals(user_id);
`);

// ---- migrations: add columns if missing (for existing DBs) ----
const cols = db.prepare("PRAGMA table_info(tournaments)").all();

// 站内信附件：关联的勋章 id（NULL 表示无附件）
const msgCols = db.prepare("PRAGMA table_info(messages)").all();
if (!msgCols.find(c => c.name === 'attachment_medal_id')) {
  db.exec("ALTER TABLE messages ADD COLUMN attachment_medal_id INTEGER");
  console.log('[DB] Added messages.attachment_medal_id');
}
if (!cols.find(c => c.name === 'visibility')) {
  db.exec("ALTER TABLE tournaments ADD COLUMN visibility TEXT NOT NULL DEFAULT 'visible'");
}
if (!cols.find(c => c.name === 'registration_deadline')) {
  db.exec("ALTER TABLE tournaments ADD COLUMN registration_deadline TEXT");
}
if (!cols.find(c => c.name === 'prevent_rejoin')) {
  db.exec("ALTER TABLE tournaments ADD COLUMN prevent_rejoin INTEGER NOT NULL DEFAULT 1");
}
if (!cols.find(c => c.name === 'registration_start')) {
  db.exec("ALTER TABLE tournaments ADD COLUMN registration_start TEXT");
  console.log('[DB] Added registration_start to tournaments');
}

const roundCols = db.prepare("PRAGMA table_info(rounds)").all();
if (!roundCols.find(c => c.name === 'image_count')) {
  db.exec("ALTER TABLE rounds ADD COLUMN image_count INTEGER NOT NULL DEFAULT 1");
}
if (!roundCols.find(c => c.name === 'manual_status')) {
  db.exec("ALTER TABLE rounds ADD COLUMN manual_status TEXT NOT NULL DEFAULT 'auto'");
}
if (!roundCols.find(c => c.name === 'song_publish_status')) {
  db.exec("ALTER TABLE rounds ADD COLUMN song_publish_status TEXT NOT NULL DEFAULT 'hidden'");
}
if (!roundCols.find(c => c.name === 'song_publish_at')) {
  db.exec("ALTER TABLE rounds ADD COLUMN song_publish_at TEXT");
}
// NEW: promotion fields
if (!roundCols.find(c => c.name === 'advance_mode')) {
  db.exec("ALTER TABLE rounds ADD COLUMN advance_mode TEXT NOT NULL DEFAULT 'none'");
}
if (!roundCols.find(c => c.name === 'advance_value')) {
  db.exec("ALTER TABLE rounds ADD COLUMN advance_value TEXT");
}
if (!roundCols.find(c => c.name === 'settled_at')) {
  db.exec("ALTER TABLE rounds ADD COLUMN settled_at TEXT");
}
// NEW: start_date field for rounds
if (!roundCols.find(c => c.name === 'start_date')) {
  db.exec("ALTER TABLE rounds ADD COLUMN start_date TEXT");
}

const userCols = db.prepare("PRAGMA table_info(users)").all();
if (!userCols.find(c => c.name === 'ban_until')) {
  db.exec("ALTER TABLE users ADD COLUMN ban_until TEXT");
}
if (!userCols.find(c => c.name === 'is_root')) {
  db.exec("ALTER TABLE users ADD COLUMN is_root INTEGER NOT NULL DEFAULT 0");
  // Set id=1 admin as root admin if exists
  const rootCandidate = db.prepare("SELECT id FROM users WHERE id = 1 AND role = 'admin'").get();
  if (rootCandidate) {
    db.prepare("UPDATE users SET is_root = 1 WHERE id = 1").run();
    console.log('[DB] Set id=1 as root admin');
  }
}

if (!userCols.find(c => c.name === 'token_version')) {
  db.exec("ALTER TABLE users ADD COLUMN token_version INTEGER NOT NULL DEFAULT 1");
}
if (!userCols.find(c => c.name === 'avatar')) {
  db.exec("ALTER TABLE users ADD COLUMN avatar TEXT");
  console.log('[DB] Added avatar column to users');
}

// Migrate tournaments: add notification_deadline_sent_at
const tourCols = db.prepare("PRAGMA table_info(tournaments)").all();
if (!tourCols.find(c => c.name === 'notification_deadline_sent_at')) {
  db.exec("ALTER TABLE tournaments ADD COLUMN notification_deadline_sent_at TEXT");
  console.log('[DB] Added notification_deadline_sent_at to tournaments');
}

// Migrate rounds: add notification_deadline_sent_at
// Re-fetch round columns since they may have changed above
const roundCols2 = db.prepare("PRAGMA table_info(rounds)").all();
if (!roundCols2.find(c => c.name === 'notification_deadline_sent_at')) {
  db.exec("ALTER TABLE rounds ADD COLUMN notification_deadline_sent_at TEXT");
  console.log('[DB] Added notification_deadline_sent_at to rounds');
}

  const regCols = db.prepare("PRAGMA table_info(registrations)").all();
  // migration for verify_codes: add attempts column
  const vcCols = db.prepare("PRAGMA table_info(verify_codes)").all();
  if (!vcCols.find(c => c.name === 'attempts')) {
    db.exec("ALTER TABLE verify_codes ADD COLUMN attempts INTEGER NOT NULL DEFAULT 0");
    console.log('[DB] Added attempts to verify_codes');
  }

  // NEW: cancel_verify for users — require email verification before unregister
  const userCols2 = db.prepare("PRAGMA table_info(users)").all();
  if (!userCols2.find(c => c.name === 'cancel_verify')) {
    db.exec("ALTER TABLE users ADD COLUMN cancel_verify INTEGER NOT NULL DEFAULT 1");
    console.log('[DB] Added cancel_verify to users');
  }

  // NEW: claimable for medals — whether users can claim the medal themselves
  const medalCols = db.prepare("PRAGMA table_info(medals)").all();
  if (!medalCols.find(c => c.name === 'claimable')) {
    db.exec("ALTER TABLE medals ADD COLUMN claimable INTEGER NOT NULL DEFAULT 0");
    console.log('[DB] Added claimable to medals');
  }

  // Seed built-in medals on first run
  const medalCount = db.prepare('SELECT COUNT(*) AS c FROM medals').get().c;
  if (medalCount === 0) {
    const builtinMedals = [
      { icon: '🏆', name: '首战报名', description: '报名参加你的第一场比赛', how_to_get: '成功报名任意一场比赛' },
      { icon: '🎯', name: '高分达人', description: '在一场比赛中取得极高分数', how_to_get: '任一场次成绩达到 990000 分以上' },
      { icon: '📸', name: '首份成绩', description: '提交你的第一份成绩记录', how_to_get: '提交任意一场比赛的成绩' },
      { icon: '⭐', name: '赛事常客', description: '积极参与多场比赛', how_to_get: '累计报名 5 场比赛' },
      { icon: '💎', name: '资深玩家', description: '长期活跃的资深选手', how_to_get: '累计报名 10 场比赛' },
      { icon: '🔥', name: '人气之星', description: '深受大家喜爱', how_to_get: '累计收到 100 个赞' },
    ];
    const stmt = db.prepare('INSERT INTO medals (name, image, icon, description, how_to_get, is_builtin, sort_order) VALUES (?, NULL, ?, ?, ?, 1, ?)');
    builtinMedals.forEach((m, i) => stmt.run(m.name, m.icon, m.description, m.how_to_get, i));
    console.log('[DB] Seeded built-in medals');
  }

  if (!regCols.find(c => c.name === 'status')) {
  db.exec("ALTER TABLE registrations ADD COLUMN status TEXT NOT NULL DEFAULT 'active'");
}

  // NEW: player_number for registrations
  if (!regCols.find(c => c.name === 'player_number')) {
    db.exec("ALTER TABLE registrations ADD COLUMN player_number TEXT");
    console.log('[DB] Added player_number to registrations');
  }

const songCols = db.prepare("PRAGMA table_info(songs)").all();
if (!songCols.find(c => c.name === 'chart_level') || songCols.find(c => c.name === 'chart_level')?.type === 'TEXT') {
  if (!songCols.find(c => c.name === 'chart_level')) {
    db.exec("ALTER TABLE songs ADD COLUMN chart_level INTEGER");
  }
}

const subCols = db.prepare("PRAGMA table_info(submissions)").all();
if (!subCols.find(c => c.name === 'score_image_urls')) {
  db.exec("ALTER TABLE submissions ADD COLUMN score_image_urls TEXT");
  const oldRows = db.prepare("SELECT id, score_image_url FROM submissions WHERE score_image_urls IS NULL").all();
  for (const row of oldRows) {
    if (row.score_image_url) {
      db.prepare("UPDATE submissions SET score_image_urls = ? WHERE id = ?").run(
        JSON.stringify([row.score_image_url]), row.id
      );
    }
  }
}
if (!subCols.find(c => c.name === 'self_reported_scores')) {
  db.exec("ALTER TABLE submissions ADD COLUMN self_reported_scores TEXT");
  const oldRows = db.prepare("SELECT id, self_reported_score FROM submissions WHERE self_reported_scores IS NULL AND self_reported_score IS NOT NULL").all();
  for (const row of oldRows) {
    db.prepare("UPDATE submissions SET self_reported_scores = ? WHERE id = ?").run(
      JSON.stringify([row.self_reported_score]), row.id
    );
  }
}
// NEW: is_cancelled
if (!subCols.find(c => c.name === 'is_cancelled')) {
  db.exec("ALTER TABLE submissions ADD COLUMN is_cancelled INTEGER NOT NULL DEFAULT 0");
}

// NEW: round_results table (already in CREATE TABLE above, but handle if DB created before this migration)
try {
  db.prepare("SELECT 1 FROM round_results LIMIT 1").get();
} catch {
  db.exec(`
    CREATE TABLE round_results (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      round_id INTEGER NOT NULL,
      user_id INTEGER NOT NULL,
      total_score TEXT,
      rank INTEGER,
      status TEXT NOT NULL DEFAULT 'eliminated',
      scores TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (round_id) REFERENCES rounds(id) ON DELETE CASCADE,
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
      UNIQUE(round_id, user_id)
    )
  `);
}

// ---- Migrate tickets: create ticket_messages + migrate admin_reply ----
const tmCols = db.prepare("PRAGMA table_info(ticket_messages)").all();
if (tmCols.length === 0) {
  db.exec(`
    CREATE TABLE ticket_messages (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      ticket_id INTEGER NOT NULL,
      sender_id INTEGER,
      sender_name TEXT NOT NULL DEFAULT '',
      sender_role TEXT NOT NULL DEFAULT 'user',
      content TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (ticket_id) REFERENCES tickets(id) ON DELETE CASCADE,
      FOREIGN KEY (sender_id) REFERENCES users(id) ON DELETE SET NULL
    );
    CREATE INDEX idx_ticket_messages_ticket ON ticket_messages(ticket_id, created_at);
  `);
  console.log('[DB] Created ticket_messages table');

  // Migrate existing admin_reply entries into ticket_messages as admin messages
  const ticketsWithReply = db.prepare("SELECT id, admin_reply, replied_at, user_id, title FROM tickets WHERE admin_reply IS NOT NULL AND admin_reply != ''").all();
  const adminUser = db.prepare("SELECT id, nickname FROM users WHERE role = 'admin' ORDER BY id LIMIT 1").get();
  const stmt = db.prepare("INSERT INTO ticket_messages (ticket_id, sender_id, sender_name, sender_role, content, created_at) VALUES (?, ?, ?, ?, ?, ?)");
  for (const t of ticketsWithReply) {
    stmt.run(t.id, adminUser?.id || null, adminUser?.nickname || '管理员', 'admin', t.admin_reply, t.replied_at || t.created_at);
  }
  if (ticketsWithReply.length > 0) {
    console.log(`[DB] Migrated ${ticketsWithReply.length} admin replies to ticket_messages`);
  }
}

// Seed default ticket auto-reply settings
const autoReplyEnabled = db.prepare("SELECT value FROM settings WHERE key = 'ticket_auto_reply_enabled'").get();
if (!autoReplyEnabled) {
  db.prepare("INSERT INTO settings (key, value, updated_at) VALUES (?, ?, datetime('now'))").run('ticket_auto_reply_enabled', 'false');
  db.prepare("INSERT INTO settings (key, value, updated_at) VALUES (?, ?, datetime('now'))").run('ticket_auto_reply_content', '感谢您提交工单！我们已收到您的反馈，客服团队将尽快为您处理。');
  console.log('[DB] Seeded default ticket auto-reply settings');
}
// Migrate: add is_auto to ticket_messages if missing
const tmCols2 = db.prepare("PRAGMA table_info(ticket_messages)").all();
if (!tmCols2.find(c => c.name === 'is_auto')) {
  db.exec("ALTER TABLE ticket_messages ADD COLUMN is_auto INTEGER NOT NULL DEFAULT 0");
  console.log('[DB] Added is_auto to ticket_messages');
}

const ticketCols2 = db.prepare("PRAGMA table_info(tickets)").all();
if (!ticketCols2.find(c => c.name === 'last_message_at')) {
  db.exec("ALTER TABLE tickets ADD COLUMN last_message_at TEXT");
  const ticketsAll = db.prepare("SELECT id, created_at FROM tickets").all();
  const updateStmt = db.prepare("UPDATE tickets SET last_message_at = ? WHERE id = ?");
  for (const t of ticketsAll) {
    const lastMsg = db.prepare("SELECT MAX(created_at) as last_at FROM ticket_messages WHERE ticket_id = ?").get(t.id);
    updateStmt.run(lastMsg?.last_at || t.created_at, t.id);
  }
  console.log('[DB] Added last_message_at to tickets');
}

// Migrate: add user_replied_after_admin to tickets if missing
const ticketCols3 = db.prepare("PRAGMA table_info(tickets)").all();
if (!ticketCols3.find(c => c.name === 'user_replied_after_admin')) {
  db.exec("ALTER TABLE tickets ADD COLUMN user_replied_after_admin INTEGER NOT NULL DEFAULT 0");
  console.log('[DB] Added user_replied_after_admin to tickets');
}


// ---- seed default links (friendship links) ----
const linkExists = db.prepare('SELECT COUNT(*) as c FROM links').get();
if (linkExists.c === 0) {
  db.prepare(`INSERT INTO links (name, url, sort_order, visible) VALUES (?, ?, ?, ?)`).run(
    'Phigros 官方网站', 'https://pigeon-games.com/phigros', 1, 1
  );
  db.prepare(`INSERT INTO links (name, url, sort_order, visible) VALUES (?, ?, ?, ?)`).run(
    'Arcaea 官方网站', 'https://arcaea.lowiro.com', 2, 1
  );
  db.prepare(`INSERT INTO links (name, url, sort_order, visible) VALUES (?, ?, ?, ?)`).run(
    'Muse Dash 官方网站', 'https://musedash.peropero.net', 3, 1
  );
  console.log('[DB] Seeded default links');
}

export default db;
