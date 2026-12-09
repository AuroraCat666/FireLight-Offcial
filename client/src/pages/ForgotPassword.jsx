import {useState, useRef, useEffect} from'react';
import {Link} from'react-router-dom';
import {auth, verify} from'../api';
import CorptchaModal from'../components/CorptchaModal.jsx';
import AuthShell from'../components/AuthShell.jsx';

export default function ForgotPassword() {
  const countdownRef = useRef(null);

  useEffect(() => () => { if (countdownRef.current) clearInterval(countdownRef.current); }, []);
  const [step, setStep] = useState(1); // 1: send code, 2: reset
 const [email, setEmail] = useState('');
 const [verifyCode, setVerifyCode] = useState('');
 const [newPassword, setNewPassword] = useState('');
 const [confirmPassword, setConfirmPassword] = useState('');
 const [error, setError] = useState('');
 const [success, setSuccess] = useState('');
 const [loading, setLoading] = useState(false);
 const [sending, setSending] = useState(false);
 const [countdown, setCountdown] = useState(0);
 const [captchaOpen, setCaptchaOpen] = useState(false);

 const sendCode = async () => {
 const e = email.trim();
 if (!e) return setError('请输入邮箱');
 if (!e.endsWith('@qq.com')) return setError('仅支持 QQ 邮箱');
 setError('');
 setCaptchaOpen(true);
};

 const handleCaptchaVerify = async (captchaToken) => {
 setCaptchaOpen(false);
 setSending(true);
 try {
  await verify.send({email: email.trim(), type:'reset', captchaToken});
  setCountdown(180);
  if (countdownRef.current) clearInterval(countdownRef.current);
  countdownRef.current = setInterval(() => {
  setCountdown(c => {
  if (c <= 1) {if (countdownRef.current) clearInterval(countdownRef.current); countdownRef.current = null; return 0;}
  return c - 1;
});
}, 1000);
 setSuccess('验证码已发送，请注意查收');
} catch (err) {
 setError(err.response?.data?.error ||'发送失败');
} finally {
 setSending(false);
}
};

 const handleReset = async (e) => {
 e.preventDefault();
 setError('');
 setSuccess('');
 if (!email.endsWith('@qq.com')) return setError('仅支持 QQ 邮箱');
 if (!verifyCode.trim()) return setError('请输入验证码');
 if (newPassword.length < 6) return setError('新密码至少6位');
 if (newPassword !== confirmPassword) return setError('两次输入的密码不一致');

 setLoading(true);
 try {
 await auth.resetPassword({email, verify_code: verifyCode, new_password: newPassword});
 setSuccess('密码重置成功，即将跳转登录...');
  setTimeout(() => {window.location.hash ='#/login';}, 1500);
} catch (err) {
 setError(err.response?.data?.error ||'重置失败');
} finally {
 setLoading(false);
}
};

 return (
 <AuthShell title="找回密码" subtitle="通过 QQ 邮箱验证码重置密码">
<form onSubmit={handleReset} className="space-y-5">
 <div>
 <label className="field-label">QQ 邮箱</label>
 <input
 type="email"
 className="input-field"
 placeholder="1234567890@qq.com"
 value={email}
 onChange={(e) => setEmail(e.target.value)}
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
 value={verifyCode}
 onChange={(e) => setVerifyCode(e.target.value.replace(/\D/g,'').slice(0, 6))}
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
 <div>
 <label className="field-label">新密码</label>
 <input
 type="password"
 className="input-field"
 placeholder="至少6位"
 value={newPassword}
 onChange={(e) => setNewPassword(e.target.value)}
 required
 />
 </div>
 <div>
 <label className="field-label">确认新密码</label>
 <input
 type="password"
 className="input-field"
 placeholder="再次输入新密码"
 value={confirmPassword}
 onChange={(e) => setConfirmPassword(e.target.value)}
 required
 />
 </div>

 {error && (
 <div className="px-4 py-2.5 rounded-xl bg-rose-400/15 border border-rose-300/50 text-rose-700 text-sm font-medium">{error}</div>
)}
 {success && (
 <div className="px-4 py-2.5 rounded-xl bg-emerald-400/15 border border-emerald-300/50 text-emerald-800 text-sm font-medium">{success}</div>
)}

 <button type="submit"disabled={loading} className="btn-primary w-full">
 {loading ?'重置中...':'重置密码'}
 </button>

 <p className="text-center text-sm text-ink-500">
 想起密码了？<Link to="/login"className="text-accent-deep hover:underline">立即登录</Link>
 </p>
 </form>

 <CorptchaModal
 open={captchaOpen}
 purpose="reset"
 title="人机验证"
 hint="获取重置密码验证码前，请先完成人机验证。"
 onVerify={handleCaptchaVerify}
 onClose={() => setCaptchaOpen(false)}
 />
 </AuthShell>
);
}
