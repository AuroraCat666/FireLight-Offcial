import nodemailer from 'nodemailer';
import path from 'path';
import { fileURLToPath } from 'url';
import fs from 'fs';
import db from '../db/init.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const logPath = path.join(__dirname, '..', 'verification-emails.log');

const RATE_LIMIT_MS = 60 * 1000; // 1 minute

// Rate limit map: email -> last sent timestamp
const rateLimitMap = new Map();

function checkRateLimit(email) {
  const now = Date.now();
  const lastSent = rateLimitMap.get(email);
  if (lastSent && (now - lastSent) < RATE_LIMIT_MS) {
    const waitSeconds = Math.ceil((RATE_LIMIT_MS - (now - lastSent)) / 1000);
    return { limited: true, waitSeconds };
  }
  return { limited: false };
}

function recordSend(email) {
  rateLimitMap.set(email, Date.now());
}

// Build transporter from database config (if available) or env vars
export function getMailerConfig() {
  const rows = db.prepare("SELECT key, value FROM settings WHERE key LIKE 'smtp_%'").all();
  const cfg = {};
  for (const row of rows) cfg[row.key] = row.value;

  const host = cfg.smtp_host || process.env.FIRELIGHT_SMTP_HOST;
  const portStr = cfg.smtp_port || process.env.FIRELIGHT_SMTP_PORT;
  const port = portStr ? parseInt(portStr) : 587;
  const user = cfg.smtp_user || process.env.FIRELIGHT_SMTP_USER;
  const pass = cfg.smtp_pass || process.env.FIRELIGHT_SMTP_PASS;
  const secure = (cfg.smtp_secure === 'true') || (process.env.FIRELIGHT_SMTP_SECURE === 'true');
  const from = cfg.smtp_from || process.env.FIRELIGHT_SMTP_FROM || 'noreply@firelight.com';

  const hasRealSMTP = !!(host && user && pass);
  return { hasRealSMTP, host, port, user, pass, secure, from };
}

export function buildTransporter() {
  const { hasRealSMTP, host, port, user, pass, secure } = getMailerConfig();
  if (!hasRealSMTP) return null;
  return nodemailer.createTransport({
    host,
    port,
    secure,
    auth: { user, pass },
    connectionTimeout: 15000,
    greetingTimeout: 15000,
    socketTimeout: 15000,
  });
}

export function hasRealSMTP() {
  return getMailerConfig().hasRealSMTP;
}

export function generateCode() {
  return Math.floor(100000 + Math.random() * 900000).toString();
}

export async function sendVerificationEmail(to, code, type = 'register') {
  // Rate limit check
  const rateCheck = checkRateLimit(to);
  if (rateCheck.limited) {
    throw new Error(`发送过于频繁，请 ${rateCheck.waitSeconds} 秒后重试`);
  }

  const config = getMailerConfig();
  const from = config.from;
  const subject = type === 'register'
    ? 'FireLight 注册验证码'
    : type === 'reset'
      ? 'FireLight 密码重置验证码'
      : type === 'admin_reset'
        ? 'FireLight 管理员工单重置验证码'
        : type === 'cancel_register'
          ? 'FireLight 取消报名验证码'
          : type === 'unreg_setting'
            ? 'FireLight 安全设置验证码'
            : 'FireLight 登录验证码';

  const html = `
    <div style="font-family:system-ui,-apple-system,sans-serif;max-width:480px;margin:0 auto;padding:24px;color:#333">
      <h2 style="color:#4f8cff">FireLight 音游赛事平台</h2>
      <p>您的验证码为：</p>
      <div style="font-size:32px;font-weight:bold;letter-spacing:8px;padding:16px 0;color:#4f8cff">${code}</div>
      <p>验证码有效期 <strong>5 分钟</strong>，过期后需重新获取。</p>
      <p>验证码错误超过 3 次将自动失效。</p>
      <p style="color:#999;font-size:12px">如非您本人操作，请忽略此邮件。</p>
    </div>
  `;

  const transporter = buildTransporter();
  if (transporter) {
    try {
      await transporter.sendMail({ from, to, subject, html });
      recordSend(to);
      return { sent: true, mode: 'smtp' };
    } catch (err) {
      console.warn('[SMTP] Send failed:', err.message);
      // fallthrough to log mode
    }
  }

  // Fallback: log to console + file
  const logEntry = `[${new Date().toISOString()}] To: ${to} | Type: ${type} | Code: ${code}\n`;
  console.log('[MAILER][FALLBACK]', logEntry.trim());
  try { fs.appendFileSync(logPath, logEntry); } catch {}
  recordSend(to);
  return { sent: true, mode: 'log', code };
}

// Send a test email that throws on failure (used by admin SMTP test)
/**
 * Send notification email to user (站内信通知邮件)
 */
export async function sendNotificationEmail({ to, nickname, title, content, category = 'general' }) {
  const config = getMailerConfig();
  if (!config.hasRealSMTP) {
    console.warn('[Notify] SMTP not configured, skipping email notification');
    return;
  }

  console.log(`[Notify] Preparing email to ${to} | category=${category} | title="${title}"`);

  const from = config.from;
  const subjectMap = {
    tournament: 'FireLight 赛事通知',
    review: 'FireLight 成绩审核通知',
    appeal: 'FireLight 工单通知',
    ticket: 'FireLight 工单通知',
    ban: 'FireLight 账号状态通知',
    promotion: 'FireLight 晋级通知',
    general: 'FireLight 站内通知',
  };

  const html = `
    <div style="font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;max-width:520px;margin:24px auto;background:#ffffff;border:1px solid #e9ecef;border-radius:12px;box-shadow:0 2px 8px rgba(0,0,0,0.06);overflow:hidden;color:#1a1c20">
      <div style="background:linear-gradient(135deg,#1a1c20,#2d3748);padding:28px 24px;text-align:center">
        <h2 style="color:#ffffff;margin:0;font-size:20px;font-weight:700;letter-spacing:0.5px">FireLight 音游赛事平台</h2>
        <p style="color:#a0aec0;margin:8px 0 0;font-size:13px">节奏不息 · 光影永恒</p>
      </div>
      <div style="padding:24px 28px">
        <p style="font-size:14px;color:#4a5568;margin:0 0 16px">尊敬的 <strong style="color:#1a1c20">${nickname || '用户'}</strong>，您好：</p>
        <h3 style="color:#1a1c20;margin:0 0 12px;font-size:17px;font-weight:700">${title}</h3>
        <div style="background:#f7fafc;border:1px solid #edf2f7;border-radius:8px;padding:16px 20px;font-size:14px;line-height:1.7;color:#2d3748">
          ${content.replace(/\n/g, '<br>')}
        </div>
        <div style="text-align:center;margin-top:20px">
          <a href="https://firelight.asia" style="display:inline-block;background:#4f8cff;color:#ffffff;padding:10px 24px;border-radius:8px;text-decoration:none;font-size:14px;font-weight:500">立即登录查看</a>
        </div>
      </div>
      <div style="border-top:1px solid #edf2f7;padding:16px 28px;background:#f8fafc">
        <p style="color:#a0aec0;font-size:12px;line-height:1.6;margin:0">
          此邮件由 FireLight 系统自动发送，请勿直接回复。<br>
          您可以登录 <a href="https://firelight.asia" style="color:#4f8cff;text-decoration:none">firelight.asia</a> 查看详细内容。
        </p>
      </div>
    </div>
  `;

  const transporter = buildTransporter();
  if (!transporter) {
    console.error('[Notify] Failed to build transporter');
    return;
  }

  try {
    const info = await transporter.sendMail({
      from,
      to,
      subject: subjectMap[category] || subjectMap.general,
      html,
    });
    console.log(`[Notify] Email sent to ${to}: ${title} | messageId=${info.messageId}`);
  } catch (err) {
    console.error(`[Notify] Send email FAILED to ${to}: code=${err.code} msg=${err.message}`);
    throw err;
  }
}

export async function sendTestEmail(to) {
  const config = getMailerConfig();
  const from = config.from;

  if (!config.hasRealSMTP) {
    throw new Error('未配置 SMTP，请先填写 SMTP 服务器信息');
  }

  const html = `
    <div style="font-family:system-ui,-apple-system,sans-serif;max-width:480px;margin:0 auto;padding:24px;color:#333">
      <h2 style="color:#4f8cff">FireLight SMTP 测试邮件</h2>
      <p>这是一封测试邮件，用于验证 SMTP 配置是否正确。</p>
      <p>如果收到此邮件，说明邮件发送功能已正常工作。</p>
      <p style="color:#999;font-size:12px">发送时间: ${new Date().toLocaleString('zh-CN')}</p>
    </div>
  `;

  const transporter = nodemailer.createTransport({
    host: config.host,
    port: config.port,
    secure: config.secure,
    auth: { user: config.user, pass: config.pass },
    // Connection timeout: 10s
    connectionTimeout: 10000,
    greetingTimeout: 10000,
    socketTimeout: 10000,
  });

  try {
    const info = await transporter.sendMail({ from, to, subject: 'FireLight SMTP 测试邮件', html });
    return { sent: true, messageId: info.messageId, mode: 'smtp' };
  } catch (err) {
    console.error('[SMTP TEST] Send failed:', err.message);
    // Provide user-friendly error messages
    if (err.code === 'EAUTH') {
      throw new Error(`SMTP 认证失败: 请检查邮箱账号和授权码/密码是否正确 (${err.message})`);
    } else if (err.code === 'ECONNECTION' || err.code === 'ETIMEDOUT') {
      throw new Error(`无法连接到 SMTP 服务器: 请检查服务器地址和端口是否正确 (${err.message})`);
    } else if (err.code === 'ESOCKET') {
      throw new Error(`SMTP 连接被拒绝: 请检查服务器是否支持该端口，或尝试切换 SSL/TLS 设置 (${err.message})`);
    } else {
      throw new Error(`邮件发送失败: ${err.message}`);
    }
  }
}
