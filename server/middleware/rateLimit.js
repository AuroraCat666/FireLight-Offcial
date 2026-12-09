/**
 * 轻量内存限流器（零依赖）
 * 用于保护登录 / 注册 / 发送验证码等敏感接口，降低爆破与短信轰炸风险。
 * 单进程内存计数，PM2 单实例下足够；重启即清零。
 */
const buckets = new Map();

// 定期清理过期桶，避免内存膨胀
const SWEEP_INTERVAL = 5 * 60 * 1000;
let lastSweep = Date.now();
function sweep(now) {
  if (now - lastSweep < SWEEP_INTERVAL) return;
  lastSweep = now;
  for (const [key, b] of buckets) {
    if (b.resetAt <= now) buckets.delete(key);
  }
}

/**
 * @param {object} opts
 * @param {number} opts.windowMs  时间窗（毫秒）
 * @param {number} opts.max       窗口内最大请求数
 * @param {string} opts.keyPrefix 计数键前缀（区分不同接口）
 * @param {string} opts.message   超限提示
 */
export function rateLimit({ windowMs = 60_000, max = 10, keyPrefix = 'rl', message = '操作过于频繁，请稍后再试' } = {}) {
  return function rateLimitMiddleware(req, res, next) {
    const now = Date.now();
    sweep(now);

    // 按真实客户端 IP 计数（Caddy 会带 X-Forwarded-For）
    const fwd = (req.headers['x-forwarded-for'] || '').split(',')[0].trim();
    const ip = fwd || req.ip || req.socket?.remoteAddress || 'unknown';
    const key = `${keyPrefix}:${ip}`;

    let bucket = buckets.get(key);
    if (!bucket || bucket.resetAt <= now) {
      bucket = { count: 0, resetAt: now + windowMs };
      buckets.set(key, bucket);
    }
    bucket.count += 1;

    const remaining = Math.max(0, max - bucket.count);
    res.setHeader('X-RateLimit-Limit', String(max));
    res.setHeader('X-RateLimit-Remaining', String(remaining));
    res.setHeader('X-RateLimit-Reset', String(Math.ceil(bucket.resetAt / 1000)));

    if (bucket.count > max) {
      const retryAfter = Math.ceil((bucket.resetAt - now) / 1000);
      res.setHeader('Retry-After', String(retryAfter));
      return res.status(429).json({ error: `${message}（${retryAfter} 秒后可重试）` });
    }
    next();
  };
}
