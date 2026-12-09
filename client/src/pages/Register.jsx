import {useState, useRef, useEffect} from'react';
import {Link, useNavigate} from'react-router-dom';
import {auth, verify} from'../api';
import CorptchaModal from'../components/CorptchaModal.jsx';
import AuthShell from'../components/AuthShell.jsx';

export default function Register() {
  const navigate = useNavigate();
  const countdownRef = useRef(null);

  useEffect(() => () => { if (countdownRef.current) clearInterval(countdownRef.current); }, []);
 const [form, setForm] = useState({email:'', password:'', nickname:'', verify_code:''});
 const [error, setError] = useState('');
 const [loading, setLoading] = useState(false);
 const [sending, setSending] = useState(false);
  const [countdown, setCountdown] = useState(0);
  const [captchaOpen, setCaptchaOpen] = useState(false);
  const [agreed, setAgreed] = useState(false);

 const sendCode = async () => {
 const email = form.email.trim();
 if (!email) return setError('请先填写邮箱');
 if (!email.endsWith('@qq.com')) return setError('仅支持 QQ 邮箱注册');
 setError('');
 setCaptchaOpen(true);
};

 const handleCaptchaVerify = async (captchaToken) => {
 setCaptchaOpen(false);
 setSending(true);
 try {
  await verify.send({email: form.email.trim(), type:'register', captchaToken});
  setCountdown(180);
  if (countdownRef.current) clearInterval(countdownRef.current);
  countdownRef.current = setInterval(() => {
  setCountdown(c => {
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
 if (!form.email.endsWith('@qq.com')) return setError('仅支持 QQ 邮箱注册');
 setLoading(true);
 try {
 const {data} = await auth.register(form);
 localStorage.setItem('firelight_token', data.token);
 localStorage.setItem('firelight_user', JSON.stringify(data.user));
 navigate('/');
 window.location.reload();
} catch (err) {
 setError(err.response?.data?.error ||'注册失败');
} finally {
 setLoading(false);
}
};

 return (
 <AuthShell title="加入 FireLight" subtitle="注册你的音游赛事账号">
<form onSubmit={submit} className="space-y-5">
 <div>
 <label className="field-label">昵称</label>
 <input
 type="text"
 className="input-field"
 placeholder="你的昵称"
 value={form.nickname}
 onChange={(e) => setForm({...form, nickname: e.target.value})}
 required
 />
 </div>
 <div>
 <label className="field-label">QQ 邮箱</label>
 <input
 type="email"
 className="input-field"
 placeholder="1234567890@qq.com"
 value={form.email}
 onChange={(e) => setForm({...form, email: e.target.value})}
 required
 />
 <p className="text-xs text-ink-500 mt-1">仅支持 @qq.com 邮箱注册</p>
 </div>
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
  disabled={sending || countdown > 0}
  className="btn-soft whitespace-nowrap disabled:opacity-50 disabled:cursor-not-allowed"
  >
  {countdown > 0 ?`${countdown}s`: (sending ?'发送中...':'获取验证码')}
  </button>
 </div>
 </div>

  {error && (
  <div className="px-4 py-2.5 rounded-xl bg-rose-400/15 border border-rose-300/50 text-rose-700 text-sm font-medium">{error}</div>
)}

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
  {loading ?'注册中...':'注册'}
  </button>

 <p className="text-center text-sm text-ink-500">
 已有账号？<Link to="/login"className="text-accent-deep hover:underline">立即登录</Link>
 </p>
 </form>

 <CorptchaModal
 open={captchaOpen}
 purpose="register"
 title="人机验证"
 hint="获取注册验证码前，请先完成人机验证。"
 onVerify={handleCaptchaVerify}
 onClose={() => setCaptchaOpen(false)}
 />
 </AuthShell>
);
}
