import { useEffect, useRef, useState } from 'react';
import { useModalBehavior } from '../utils/useModal.js';

/* ============================================================
   Corptcha 人机验证弹窗（替代原 SliderCaptcha）
   - Site ID 是公开的，可以出现在前端；Secret 只在服务端
   - 组件回调拿到的是**一次性 token**，由调用方随业务请求提交，
     后端调 /v1/verify 核验后才放行
   ============================================================ */

const SITE_KEY = import.meta.env.VITE_CORPTCHA_SITE_ID;
const API_BASE = import.meta.env.VITE_CORPTCHA_API_BASE || 'https://cpt-api.25y.cn';
const SDK_SRC = import.meta.env.VITE_CORPTCHA_SDK_URL || '/vendor/corptcha.iife.js';
const SDK_TIMEOUT_MS = 10000;

let sdkLoading = null;

/** 等待 window.Corptcha 就绪；若 script 未注入则动态兜底加载 */
function loadSdk() {
  if (typeof window !== 'undefined' && window.Corptcha) return Promise.resolve(window.Corptcha);
  if (sdkLoading) return sdkLoading;

  sdkLoading = new Promise((resolve, reject) => {
    const startedAt = Date.now();
    const timer = setInterval(() => {
      if (window.Corptcha) {
        clearInterval(timer);
        resolve(window.Corptcha);
      } else if (Date.now() - startedAt > SDK_TIMEOUT_MS) {
        clearInterval(timer);
        reject(new Error('人机验证组件加载超时，请检查网络后重试'));
      }
    }, 120);

    if (!document.querySelector('script[data-corptcha-sdk]')) {
      const script = document.createElement('script');
      script.src = SDK_SRC;
      script.async = true;
      script.defer = true;
      script.dataset.corptchaSdk = '1';
      script.onerror = () => {
        clearInterval(timer);
        reject(new Error('人机验证组件加载失败，请刷新页面重试'));
      };
      document.head.appendChild(script);
    }
  });

  return sdkLoading;
}

export default function CorptchaModal({
  open,
  purpose = 'default',
  title = '人机验证',
  hint = '为确认是真人操作，请完成下方验证。',
  onVerify,
  onClose,
}) {
  const boxRef = useRef(null);
  const widgetRef = useRef(null);
  const onVerifyRef = useRef(onVerify);
  onVerifyRef.current = onVerify;

  const [error, setError] = useState('');
  const [ready, setReady] = useState(false);

  useModalBehavior(open, onClose);

  useEffect(() => {
    if (!open) return undefined;
    if (!SITE_KEY) {
      setError('此站点尚未配置人机验证');
      return undefined;
    }
    let cancelled = false;
    setError('');
    setReady(false);

    loadSdk()
      .then((sdk) => {
        if (cancelled || !boxRef.current) return;
        boxRef.current.innerHTML = '';
        widgetRef.current = sdk.render(boxRef.current, {
          apiBaseUrl: API_BASE,
          siteKey: SITE_KEY,
          purpose,
          language: 'zh-CN',
          theme: { mode: 'auto' },
          onSuccess: (token) => {
            if (cancelled) return;
            onVerifyRef.current?.(token);
          },
          onError: (err) => {
            if (cancelled) return;
            console.error('[Corptcha]', err?.errorCode, err?.message);
            setError(err?.message || '验证失败，请重试');
          },
          onExpired: () => {
            if (!cancelled) setError('验证已过期，请重新验证');
          },
        });
        setReady(true);
      })
      .catch((err) => {
        if (!cancelled) setError(err?.message || '人机验证组件加载失败');
      });

    return () => {
      cancelled = true;
      try {
        widgetRef.current?.destroy?.();
      } catch {}
      widgetRef.current = null;
      if (boxRef.current) boxRef.current.innerHTML = '';
    };
  }, [open, purpose]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-[130] bg-black/30 backdrop-blur-sm flex items-center justify-center p-4 animate-fade-in"
      onClick={onClose}
    >
      <div
        className="glass rounded-2xl p-5 w-full max-w-sm animate-modal-pop"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between mb-1">
          <h2 className="text-lg font-bold text-ink-900">{title}</h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="关闭"
            className="p-1.5 rounded-lg text-ink-400 hover:text-ink-700 hover:bg-ink-100 transition-colors"
          >
            <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
            </svg>
          </button>
        </div>
        <p className="text-xs text-ink-500 mb-3">{hint}</p>

        <div ref={boxRef} className="min-h-[88px] flex items-center justify-center" />

        {!ready && !error && (
          <p className="text-center text-sm text-ink-400 py-3">验证组件加载中…</p>
        )}
        {error && <p className="mt-1 text-sm text-rose-600 leading-relaxed">{error}</p>}

        <button type="button" onClick={onClose} className="btn-ghost w-full mt-3">取消</button>
      </div>
    </div>
  );
}
