/**
 * Corptcha 人机验证 —— 服务端校验
 * 文档: https://docs.corptcha.com/guide/quickstart.html
 *
 * 前端 Corptcha 组件拿到的是**一次性 token**，必须在服务端调用 /v1/verify 核验；
 * 绝不能信任前端传来的布尔值（如 captchaPassed: true）。
 *
 * 环境变量（server/.env，由 ecosystem.config.cjs 注入 pm2）：
 *   CORPTCHA_SITE_ID  cpt_xxx          站点 ID（公开）
 *   CORPTCHA_SECRET   xxx              站点密钥（仅服务端，绝不进前端）
 *   CORPTCHA_API_BASE https://cpt-api.25y.cn
 */
const API_BASE = (process.env.CORPTCHA_API_BASE || 'https://cpt-api.25y.cn').replace(/\/+$/, '');
const SITE_ID = process.env.CORPTCHA_SITE_ID || '';
const SECRET = process.env.CORPTCHA_SECRET || '';
const TIMEOUT_MS = 8000;

export function corptchaConfigured() {
  return Boolean(SITE_ID && SECRET);
}

/**
 * 校验一次性令牌。
 * @returns {Promise<{ok:boolean,errorCode?:string,riskLevel?:string,requestId?:string}>}
 */
export async function verifyCaptchaToken(token, purpose) {
  if (!token || typeof token !== 'string') return { ok: false, errorCode: 'TOKEN_MISSING' };
  if (!corptchaConfigured()) {
    console.error('[Corptcha] 未配置 CORPTCHA_SITE_ID / CORPTCHA_SECRET');
    return { ok: false, errorCode: 'NOT_CONFIGURED' };
  }

  let response;
  let data;
  try {
    response = await fetch(`${API_BASE}/v1/verify`, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        authorization: `Bearer ${SECRET}`,
      },
      body: JSON.stringify({ token, purpose, siteKey: SITE_ID }),
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    data = await response.json().catch(() => ({}));
  } catch (err) {
    console.error('[Corptcha] 校验请求异常:', err?.message || err);
    return { ok: false, errorCode: 'SERVICE_UNAVAILABLE' };
  }

  if (response.ok && data?.success === true) {
    return { ok: true, riskLevel: data.riskLevel, requestId: data.requestId };
  }

  console.warn(
    `[Corptcha] 校验未通过 purpose=${purpose} code=${data?.errorCode || `HTTP_${response.status}`}` +
    ` requestId=${data?.requestId || '-'}`
  );
  return {
    ok: false,
    errorCode: data?.errorCode || `HTTP_${response.status}`,
    message: data?.message || '',
    requestId: data?.requestId,
  };
}

/**
 * Express 中间件：要求请求携带有效 captchaToken。
 * 令牌来源：req.body.captchaToken 或请求头 x-captcha-token。
 */
export function requireCaptcha(purpose) {
  return async function corptchaGuard(req, res, next) {
    const token = req.body?.captchaToken || req.get('x-captcha-token') || '';
    const result = await verifyCaptchaToken(token, purpose);

    if (result.ok) {
      req.captcha = result;
      return next();
    }
    if (result.errorCode === 'SERVICE_UNAVAILABLE' || result.errorCode === 'NOT_CONFIGURED') {
      return res.status(503).json({
        error: '人机验证服务暂时不可用，请稍后重试',
        code: 'CAPTCHA_UNAVAILABLE',
      });
    }
    if (result.errorCode === 'TOKEN_MISSING') {
      return res.status(400).json({
        error: '请先完成人机验证',
        code: 'CAPTCHA_REQUIRED',
      });
    }
    return res.status(400).json({
      error: '人机验证未通过，请重新验证',
      code: 'CAPTCHA_FAILED',
      captchaError: result.errorCode,
    });
  };
}
