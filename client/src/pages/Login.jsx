import {useState, useRef, useEffect} from'react';
import {Link, useNavigate} from'react-router-dom';
import {auth, verify} from'../api';
import {onLoginStartNotifications} from'../utils/notifications.js';
import {onLoginInitPush} from'../utils/jpush.js';
import CorptchaModal from'../components/CorptchaModal.jsx';
import AuthShell from'../components/AuthShell.jsx';

export default function Login() {
  const navigate = useNavigate();
  const countdownRef = useRef(null);

  useEffect(() => () => { if (countdownRef.current) clearInterval(countdownRef.current); }, []);
 const [mode, setMode] = useState('password'); //'password'|'code'
 const [form, setForm] = useState({email:'', password:'', verify_code:''});
 const [error, setError] = useState('');
 const [loading, setLoading] = useState(false);
 const [sending, setSending] = useState(false);
  const [countdown, setCountdown] = useState(0);
  const [captchaOpen, setCaptchaOpen] = useState(false);
  const [agreed, setAgreed] = useState(false);

 const handleLoginSuccess = (data) => {
 localStorage.setItem('firelight_token', data.token);
 localStorage.setItem('firelight_user', JSON.stringify(data.user));
 onLoginStartNotifications();
 onLoginInitPush(data.user.id, data.user.email);
 const target = data.user.role ==='admin'?'/admin':'/';
 window.location.hash =`#${target}`;
 window.location.reload();
};

 const sendCode = async () => {
 const email = form.email.trim();
 if (!email) return setError('请先填写邮箱');
 if (!email.endsWith('@qq.com')) return setError('仅支持 QQ 邮箱');
 setError('');
 setCaptchaOpen(true);
};

 const handleCaptchaVerify = async (captchaToken) => {
 setCaptchaOpen(false);
 setSending(true);
 try {
  await verify.send({email: form.email.trim(), type:'login', captchaToken});
  setCountdown(180);
  if (countdownRef.current) clearInterval(countdownRef.current);
  countdownRef.current = setInterval(() => {
  setCountdown((c) => {
  if (c <= 1) {if (countdownRef.current) clearInterval(countdownRef.current); countdownRef.current = null; return 0;}
  return c - 1;
});
}, 1000);
} catch (err) {
 setError(err.response?.data?.error ||'发送失败');
} finally {
 setSending(false);
}
};

 const submit = async (e) => {
 e.preventDefault();
 if (!agreed) return setError('请先阅读并同意用户协议和隐私政策');
 setError('');
 setLoading(true);
 try {
 let data;
 if (mode ==='password') {
 ({data} = await auth.login({email: form.email, password: form.password}));
} else {
 if (!form.verify_code.trim()) {
 setError('请输入验证码');
 setLoading(false);
 return;
}
 ({data} = await auth.loginByCode({email: form.email, verify_code: form.verify_code}));
}
 handleLoginSuccess(data);
} catch (err) {
 setError(err.response?.data?.error ||'登录失败');
 setLoading(false);
}
};

 return (
 <AuthShell title="欢迎回来" subtitle="登录 FireLight 音游赛事平台">
{/* Mode switch */}
  <div className="seg mb-6 w-full">
  <button
  type="button"
  onClick={() => {setMode('password'); setError('');}}
  className={`seg-item flex-1 ${mode ==='password' ?'active':''}`}
  >
  邮箱密码登录
  </button>
  <button
  type="button"
  onClick={() => {setMode('code'); setError('');}}
  className={`seg-item flex-1 ${mode ==='code' ?'active':''}`}
  >
  验证码登录
  </button>
  </div>

 <form onSubmit={submit} className="space-y-5">
 <div>
 <label className="field-label">邮箱</label>
 <input
 type="email"
 className="input-field"
 placeholder="your@email.com"
 value={form.email}
 onChange={(e) => setForm({...form, email: e.target.value})}
 required
 />
 </div>

 {mode ==='password'? (
 <div>
 <label className="field-label">密码</label>
 <input
 type="password"
 className="input-field"
 placeholder="至少6位"
 value={form.password}
 onChange={(e) => setForm({...form, password: e.target.value})}
 required
 />
 </div>
) : (
 <div>
 <label className="field-label">邮箱验证码</label>
 <div className="flex gap-2">
 <input
 type="text"
 className="input-field flex-1"
 placeholder="6位数字"
 value={form.verify_code}
 onChange={(e) => setForm({...form, verify_code: e.target.value.replace(/\D/g,'').slice(0, 6)})}
 required
 />
<button
  type="button"
  onClick={sendCode}
  disabled={sending || countdown > 0 || !form.email.trim()}
  className="btn-soft whitespace-nowrap disabled:opacity-50 disabled:cursor-not-allowed"
  >
  {countdown > 0 ?`${countdown}s`: (sending ?'发送中...':'获取验证码')}
  </button>
 </div>
 </div>
)}

 {error && (
 <div className="px-4 py-2.5 rounded-xl bg-rose-400/15 border border-rose-300/50 text-rose-700 text-sm font-medium">{error}</div>
)}

  <div className="flex items-center justify-between text-sm">
  <span className="text-ink-500">仅支持邮箱注册</span>
  <Link to="/forgot-password"className="text-accent-deep hover:underline">忘记密码?</Link>
  </div>

  <label className="flex items-start gap-2 cursor-pointer select-none">
  <input
  type="checkbox"
  checked={agreed}
  onChange={(e) => setAgreed(e.target.checked)}
  className="mt-0.5 w-4 h-4 accent-accent-strong"
  />
  <span className="text-xs leading-relaxed text-ink-500">
  我已阅读并同意
  <Link to="/terms"className="text-neon-blue hover:underline mx-0.5">《用户协议》</Link>
  和
  <Link to="/privacy"className="text-neon-blue hover:underline mx-0.5">《隐私政策》</Link>
  </span>
  </label>

  <button type="submit"disabled={loading} className="btn-primary w-full">
  {loading ?'登录中...':'登录'}
  </button>

 <p className="text-center text-sm text-ink-500">
 还没有账号？<Link to="/register"className="text-accent-deep hover:underline">立即注册</Link>
 </p>
 </form>

 <CorptchaModal
 open={captchaOpen}
 purpose="login"
 title="人机验证"
 hint="获取登录验证码前，请先完成人机验证。"
 onVerify={handleCaptchaVerify}
 onClose={() => setCaptchaOpen(false)}
 />
 </AuthShell>
);
}
