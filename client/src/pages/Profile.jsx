import {useEffect, useState, useRef} from'react';
import {Link} from'react-router-dom';
import {submissions as submissionApi, registrations as regApi, auth as authApi, upload, likes as likesApi, verify, medals as medalsApi} from'../api';
import {useUI} from'../components/UIProvider.jsx';
import {useModalBehavior} from'../utils/useModal.js';
import {fmtDateTime, fmtDate} from'../utils/date.js';
import {statusOf} from'../utils/status.js';
import resolveImageUrl from'../utils/imageUrl.js';
import Icon from'../components/Icon.jsx';
import CorptchaModal from'../components/CorptchaModal.jsx';
import MedalModal from'../components/MedalModal.jsx';

export default function Profile() {
  const {toast} = useUI();
  const [user, setUser] = useState(null);
  const [submissions, setSubmissions] = useState([]);
  const [registrations, setRegistrations] = useState([]);
  const [loading, setLoading] = useState(true);
  const [tab, setTab] = useState('info');

  // change password state
  const [pwForm, setPwForm] = useState({current_password:'', new_password:'', confirm_password:''});
  const [pwLoading, setPwLoading] = useState(false);

  // unregister email-verify setting
  const [cancelVerify, setCancelVerify] = useState(true);
  const [cancelVerifyLoading, setCancelVerifyLoading] = useState(false);

  // turning OFF the setting requires email verify + 5s confirm
  const [settingModal, setSettingModal] = useState(false);
  const [settingStage, setSettingStage] = useState('code'); // 'code' | 'confirm'
  const [settingCode, setSettingCode] = useState('');
  const [settingSending, setSettingSending] = useState(false);
  const [settingCountdown, setSettingCountdown] = useState(0);
  const [settingVerifyLoading, setSettingVerifyLoading] = useState(false);
  const [settingConfirmCountdown, setSettingConfirmCountdown] = useState(5);
  const [captchaOpen, setCaptchaOpen] = useState(false);
  const countdownRef = useRef(null);
  const confirmCountdownRef = useRef(null);

  useModalBehavior(settingModal, () => setSettingModal(false));
  useModalBehavior(captchaOpen, () => setCaptchaOpen(false));

  useEffect(() => () => {
    if (countdownRef.current) clearInterval(countdownRef.current);
    if (confirmCountdownRef.current) clearInterval(confirmCountdownRef.current);
  }, []);

// avatar state
  const [avatarUploading, setAvatarUploading] = useState(false);

  // like log state
  const [likeLogOpen, setLikeLogOpen] = useState(false);
  const [likeLog, setLikeLog] = useState({given: [], received: []});
  const [likeLoading, setLikeLoading] = useState(false);

  // medals state
  const [medals, setMedals] = useState([]);
  const [medalsLoading, setMedalsLoading] = useState(false);
  const [medalsLoaded, setMedalsLoaded] = useState(false);
  const [selectedMedal, setSelectedMedal] = useState(null);

  useModalBehavior(likeLogOpen, () => setLikeLogOpen(false));

  const openLikeLog = async () => {
    setLikeLogOpen(true);
    setLikeLoading(true);
    try {
      const {data} = await likesApi.log();
      setLikeLog(data);
    } catch (err) {
      toast.error(err.response?.data?.error ||'加载点赞记录失败');
      setLikeLogOpen(false);
    } finally {
      setLikeLoading(false);
    }
  };

  const loadMedals = async () => {
    if (medalsLoaded) return;
    setMedalsLoading(true);
    try {
      const {data} = await medalsApi.mine();
      setMedals(data.medals || []);
      setMedalsLoaded(true);
    } catch (err) {
      toast.error(err.response?.data?.error ||'加载勋章失败');
    } finally {
      setMedalsLoading(false);
    }
  };

useEffect(() => {
  let u = null;
  try { u = JSON.parse(localStorage.getItem('firelight_user') ||'null'); } catch {}
  setUser(u);
 Promise.all([
  submissionApi.my(),
  regApi.my(),
  authApi.me(),
  ]).then(([subRes, regRes, meRes]) => {
  setSubmissions(subRes.data.submissions);
  setRegistrations(regRes.data.registrations);
  // Update user with latest data including ban status
  const meUser = meRes.data.user;
  const merged = {...u, ...meUser};
  setUser(merged);
  if (meUser.cancel_verify !== undefined) setCancelVerify(meUser.cancel_verify !== 0);
}).catch(() => {})
  .finally(() => setLoading(false));
}, []);

  const handlePasswordChange = async () => {
 const {current_password, new_password, confirm_password} = pwForm;
 if (!current_password || !new_password || !confirm_password) {
 toast.error('请填写所有字段');
 return;
 }
 if (new_password.length < 6) {
 toast.error('新密码至少 6 位');
 return;
 }
 if (new_password !== confirm_password) {
 toast.error('两次输入的新密码不一致');
 return;
 }
 setPwLoading(true);
 try {
 await authApi.changePassword({current_password, new_password});
 toast.success('密码修改成功');
 setPwForm({current_password:'', new_password:'', confirm_password:''});
 } catch (err) {
  toast.error(err.response?.data?.error ||'密码修改失败');
 } finally {
  setPwLoading(false);
 }
};

 const handleToggleClick = () => {
  if (cancelVerify) {
  // Turning OFF requires email verification + 5s final confirm
  setSettingCode('');
  setSettingStage('code');
  setSettingCountdown(0);
  setSettingModal(true);
 } else {
  // Turning ON is safe — do it directly
  doUpdateCancelVerify(true, null);
 }
};

 const doUpdateCancelVerify = async (next, code) => {
  setCancelVerifyLoading(true);
  try {
  await authApi.updateProfile(code ? {cancel_verify: next, verify_code: code} : {cancel_verify: next});
  setCancelVerify(next);
  setUser((prev) => ({...prev, cancel_verify: next ? 1 : 0}));
  const cached = (() => { try { return JSON.parse(localStorage.getItem('firelight_user') ||'null'); } catch { return null; } })();
  if (cached) {
  localStorage.setItem('firelight_user', JSON.stringify({...cached, cancel_verify: next ? 1 : 0}));
  window.dispatchEvent(new Event('firelight_user_updated'));
  }
  toast.success(next ?'已开启取消报名邮箱验证':'已关闭取消报名邮箱验证');
  setSettingModal(false);
  setSettingStage('code');
  setSettingCode('');
 } catch (err) {
  toast.error(err.response?.data?.error ||'操作失败');
 } finally {
  setCancelVerifyLoading(false);
 }
};

 const sendSettingCode = () => {
  setCaptchaOpen(true);
};

 const doSendSettingCode = async (captchaToken) => {
  setCaptchaOpen(false);
  setSettingSending(true);
  try {
  await authApi.unregSettingSendCode(captchaToken);
  toast.success('验证码已发送，请查收邮件');
  setSettingCountdown(180);
  if (countdownRef.current) clearInterval(countdownRef.current);
  countdownRef.current = setInterval(() => {
  setSettingCountdown((c) => {
  if (c <= 1) { if (countdownRef.current) clearInterval(countdownRef.current); countdownRef.current = null; return 0;}
  return c - 1;
});
}, 1000);
} catch (err) {
  toast.error(err.response?.data?.error ||'发送失败');
 } finally {
  setSettingSending(false);
 }
};

 const handleSettingVerify = async () => {
  if (!settingCode.trim()) return toast.error('请输入邮箱验证码');
  const email = user?.email;
  if (!email) return toast.error('无法获取邮箱信息');
  setSettingVerifyLoading(true);
  try {
  await verify.check({email, code: settingCode.trim(), type:'unreg_setting'});
  setSettingStage('confirm');
  setSettingConfirmCountdown(5);
  if (confirmCountdownRef.current) clearInterval(confirmCountdownRef.current);
  confirmCountdownRef.current = setInterval(() => {
  setSettingConfirmCountdown((c) => {
  if (c <= 1) { if (confirmCountdownRef.current) clearInterval(confirmCountdownRef.current); confirmCountdownRef.current = null; return 0;}
  return c - 1;
});
}, 1000);
} catch (err) {
  toast.error(err.response?.data?.error ||'验证码验证失败');
 } finally {
  setSettingVerifyLoading(false);
 }
};

 const handleSettingConfirm = () => {
  if (settingConfirmCountdown > 0 || cancelVerifyLoading) return;
  doUpdateCancelVerify(false, settingCode.trim());
};

 const handleAvatarUpload = async (e) => {
 const file = e.target.files?.[0];
 if (!file) return;
 if (!['image/jpeg', 'image/png'].includes(file.type)) {
 toast.error('头像仅支持 jpg 和 png 格式');
 return;
 }
 if (file.size > 10 * 1024 * 1024) {
 toast.error('头像图片不能超过 10MB');
 return;
 }
 setAvatarUploading(true);
 try {
 const formData = new FormData();
 formData.append('avatar', file);
 const res = await upload.avatar(formData);
 const avatarUrl = res.data.url;
 // Save avatar to user profile
 await authApi.updateProfile({avatar: avatarUrl});
  // Update local state
  setUser(prev => ({...prev, avatar: avatarUrl}));
 // Update localStorage
  let stored = null;
  try { stored = JSON.parse(localStorage.getItem('firelight_user') ||'null'); } catch {}
  localStorage.setItem('firelight_user', JSON.stringify({...(stored || {}), avatar: avatarUrl}));
  window.dispatchEvent(new Event('firelight_user_updated'));
  toast.success('头像更新成功');
} catch (err) {
 toast.error(err.response?.data?.error ||'头像上传失败');
} finally {
 setAvatarUploading(false);
}
};

const AvatarDisplay = ({avatar, nickname, size ='w-16 h-16'}) => {
  if (avatar) {
  return (
  <img
  src={resolveImageUrl(avatar)}
  alt={nickname}
  className={`${size} rounded-full object-cover shrink-0`}
  />
);
}
  return (
  <img src={resolveImageUrl('/logo192.png')}alt={nickname ||'User'} className={`${size} rounded-full object-cover shrink-0`} />
);
};

 const fmtScores = (sub) => {
 if (Array.isArray(sub.self_reported_scores)) {
 return sub.self_reported_scores.join('/');
 }
 if (sub.self_reported_scores) {
 try {return JSON.parse(sub.self_reported_scores).join('/');} catch {return sub.self_reported_scores;}
 }
 return sub.self_reported_score ||'-';
};

  // Group likes by person + day: same person on same day -> one line "xxx 次"
  const groupLikes = (items) => {
    const groups = new Map();
    for (const it of items) {
      const date = String(it.created_at || '').slice(0, 10);
      const key = `${it.user_id}|${date}`;
      const g = groups.get(key) || {user_id: it.user_id, nickname: it.nickname, avatar: it.avatar, date, count: 0, lastAt: it.created_at || ''};
      g.count += 1;
      if (!g.lastAt || (it.created_at || '') > g.lastAt) g.lastAt = it.created_at || '';
      groups.set(key, g);
    }
    return [...groups.values()].sort((a, b) => String(b.lastAt).localeCompare(String(a.lastAt)));
  };

  const givenGroups = groupLikes(likeLog.given || []);
  const receivedGroups = groupLikes(likeLog.received || []);
  const givenTotal = (likeLog.given || []).length;
  const receivedTotal = (likeLog.received || []).length;

 if (loading) return <div className="w-full max-w-3xl mx-auto px-4 py-20 text-center text-ink-500">加载中...</div>;

 return (
 <div className="w-full max-w-3xl mx-auto px-4 py-10 relative z-10 animate-fade-in">
  {/* Public-profile style header card */}
  <div className="panel p-8 sm:p-10 text-center relative overflow-hidden mb-8">
    {/* Decorative gradient top */}
    <div className="absolute inset-x-0 top-0 h-24 bg-gradient-to-br from-neon-blue/10 via-neon-indigo/10 to-neon-purple/10"/>
    <div className="relative">
      {/* Avatar: click to open own public profile, hover to change */}
      <div className="relative w-24 h-24 mx-auto mb-4 group">
        <Link
          to={`/user/${user?.id}`}
          title="查看我的公开主页"
          className="block w-24 h-24 rounded-full ring-4 ring-white shadow-[0_2px_8px_-4px_rgba(15,23,42,0.2)] overflow-hidden"
        >
          <AvatarDisplay avatar={user?.avatar} nickname={user?.nickname} size="w-full h-full"/>
        </Link>
        <label className="absolute inset-0 flex items-center justify-center rounded-full bg-black/40 opacity-0 group-hover:opacity-100 cursor-pointer transition-opacity">
          <input
            type="file"
            accept="image/jpeg,image/png"
            className="hidden"
            onChange={handleAvatarUpload}
            disabled={avatarUploading}
          />
          <span className="text-white text-xs font-medium">{avatarUploading ?'上传中...':'更换'}</span>
        </label>
      </div>

      <h1 className="text-2xl font-bold text-ink-900 flex items-center justify-center gap-2">
        {user?.nickname}
        {user?.role ==='admin' && (
          <span className="px-2 py-0.5 rounded-full text-xs font-medium bg-neon-purple/10 text-neon-purple border border-neon-purple/20">管理员</span>
        )}
      </h1>
      {user?.created_at && <p className="text-xs text-ink-400 mt-1">加入于 {fmtDate(user.created_at)}</p>}

      {/* Stats + actions */}
      <div className="flex items-center justify-center gap-8 mt-6">
        <div>
          <p className="text-3xl font-bold text-accent-deep">{user?.likes_received ?? '-'}</p>
          <p className="text-xs text-ink-500 mt-0.5">收到点赞</p>
        </div>
      </div>

      <button
        type="button"
        onClick={openLikeLog}
        className="mt-6 px-8 py-3 rounded-xl font-medium transition-all inline-flex items-center gap-2 bg-gradient-to-r from-accent-strong to-accent-soft text-white shadow-[0_10px_24px_-10px_rgba(76,110,245,0.6)] hover:-translate-y-0.5"
      >
        <Icon name="check" className="w-5 h-5" strokeWidth={2.5} />
        我的点赞
      </button>
    </div>
  </div>

 {/* Temp ban notice */}
 {user?.banned === 1 && user?.ban_until && (
 <div className="panel p-4 mb-6 border-amber-300/70 bg-amber-400/12">
<div className="flex items-start gap-3">
  <Icon name="warning" className="w-5 h-5 text-amber-500 shrink-0 mt-0.5" strokeWidth={1.5} />
 <div>
 <p className="text-sm font-medium text-amber-800">账号处于限时封禁状态</p>
  <p className="text-xs text-amber-600 mt-1">您可以登录浏览，但在封禁期间无法参加比赛或提交成绩。解封时间：{fmtDateTime(user.ban_until)}</p>
 </div>
 </div>
 </div>
)}

 {/* Tabs */}
 <div className="flex gap-2 mb-4 border-b border-ink-200">
  {[
  {key:'info', label:'基本信息'},
  {key:'security', label:'账号安全'},
  {key:'registrations', label:'报名记录'},
  {key:'submissions', label:'提交记录'},
  {key:'medals', label:'勋章'},
  ].map(t => (
 <button
 key={t.key}
  onClick={() => { setTab(t.key); if (t.key ==='medals') loadMedals(); }}
  className={`px-4 py-2 text-sm font-medium border-b-2 transition-colors ${
  tab === t.key ?'border-neon-blue text-accent-deep':'border-transparent text-ink-500 hover:text-ink-700'
  }`}
 >
 {t.label}
 </button>
 ))}
 </div>

 {/* Submissions tab */}
 {tab ==='submissions'&& (
 <div className="space-y-3">
 {submissions.length === 0 ? (
 <div className="panel py-14 flex flex-col items-center text-center text-ink-500">
 <svg className="w-12 h-12 mx-auto mb-2 text-ink-300"fill="none"stroke="currentColor"viewBox="0 0 24 24"><path strokeLinecap="round"strokeLinejoin="round"strokeWidth={1.5} d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z"/></svg>
 <p>暂无提交记录</p>
 </div>
) : (
 submissions.map((s, i) => {
 const st = statusOf(s.status);
 return (
 <div key={s.id} className="panel p-5 animate-slide-up"style={{animationDelay:`${i * 60}ms`}}>
 <div className="flex items-start justify-between flex-wrap gap-3 mb-3">
 <div>
 <h3 className="font-semibold text-ink-900">{s.round_name}</h3>
 <p className="text-xs text-ink-500">{s.tournament_name}</p>
 </div>
 <span className={`px-2.5 py-0.5 rounded-full text-xs font-medium ${st.cls}`}>{st.label}</span>
 </div>
 <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-sm">
 <div>
 <p className="text-xs text-ink-500 mb-0.5">自报分数</p>
 <p className="font-medium text-ink-900">{fmtScores(s)}</p>
 </div>
 <div>
 <p className="text-xs text-ink-500 mb-0.5">确认分数</p>
 <p className="font-medium text-ink-900">{s.admin_verified_score ||'-'}</p>
 </div>
 <div>
 <p className="text-xs text-ink-500 mb-0.5">提交时间</p>
 <p className="font-medium text-ink-900 text-xs">{fmtDateTime(s.created_at)}</p>
 </div>
 <div>
 <p className="text-xs text-ink-500 mb-0.5">游玩视频</p>
 {s.video_url ? (
 <a href={s.video_url} target="_blank"rel="noopener noreferrer"className="text-accent-deep hover:underline text-xs">查看</a>
) : (
 <p className="text-ink-500 text-xs">无</p>
)}
 </div>
 </div>
 {s.status ==='rejected'&& s.reject_reason && (
 <div className="mt-3 px-3 py-2 rounded-lg bg-red-50 text-sm text-red-600">
 <strong>驳回理由：</strong>{s.reject_reason}
 </div>
)}
 {s.status ==='approved'&& s.promotion_status && (
 <div className={`mt-3 px-3 py-2 rounded-lg text-sm flex items-center gap-2 ${
 s.promotion_status ==='advanced'
 ?'bg-emerald-50 text-emerald-700'
 :'bg-red-50 text-red-600'
 }`}>
 {s.promotion_status ==='advanced'? (
 <svg className="w-4 h-4 shrink-0"fill="none"stroke="currentColor"viewBox="0 0 24 24"><path strokeLinecap="round"strokeLinejoin="round"strokeWidth={2} d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z"/></svg>
) : (
 <svg className="w-4 h-4 shrink-0"fill="none"stroke="currentColor"viewBox="0 0 24 24"><path strokeLinecap="round"strokeLinejoin="round"strokeWidth={2} d="M10 14l2-2m0 0l2-2m-2 2l-2-2m2 2l2 2m7-2a9 9 0 11-18 0 9 9 0 0118 0z"/></svg>
)}
 <span>
 {s.promotion_status ==='advanced'?`恭喜晋级！排名 #${s.promotion_rank}`:'很遗憾，淘汰'}
 </span>
 </div>
)}
 </div>
);
})
)}
  </div>
)}

 {/* Medals tab */}
 {tab ==='medals'&& (
  <div>
  {medalsLoading ? (
  <div className="panel py-14 flex flex-col items-center text-center text-ink-500">加载中...</div>
  ) : medals.length === 0 ? (
  <div className="panel py-14 flex flex-col items-center text-center text-ink-500">
  <svg className="w-12 h-12 mx-auto mb-2 text-ink-300"fill="none"stroke="currentColor"viewBox="0 0 24 24"><path strokeLinecap="round"strokeLinejoin="round"strokeWidth={1.5} d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z"/></svg>
  <p>暂无勋章</p>
  </div>
  ) : (
  <>
  <div className="flex items-center justify-between mb-4">
  <div className="flex items-end justify-between mb-4 flex-wrap gap-2">
   <div>
    <span className="eyebrow">Medals</span>
    <h3 className="mt-1.5 text-xl font-extrabold text-ink-900">勋章图鉴</h3>
   </div>
  </div>
  <span className="text-sm text-ink-500">
  已获得 <span className="text-accent-deep font-bold">{medals.filter(m => m.owned).length}</span> / {medals.length}
  </span>
  </div>
  <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-4">
  {medals.map((m, i) => (
  <div
  key={m.id}
  onClick={() => setSelectedMedal(m)}
  className={`card p-5 flex flex-col items-center text-center animate-slide-up cursor-pointer transition-all hover:-translate-y-0.5 hover:shadow-lg ${m.owned ?'':'opacity-90'}`}
  style={{animationDelay:`${i * 40}ms`}}
  >
  <div className={`w-16 h-16 rounded-full flex items-center justify-center text-4xl mb-3 ${m.owned ?'bg-gradient-to-br from-amber-100 to-orange-100 ring-2 ring-amber-300/60 shadow-[0_8px_20px_-8px_rgba(245,158,11,0.5)]':'bg-ink-100 ring-2 ring-ink-200'}`}>
  {m.image ? (
  <img
  src={resolveImageUrl(m.image)}
  alt={m.name}
  className={`w-14 h-14 rounded-full object-cover ${m.owned ?'':'grayscale opacity-50'}`}
  />
  ) : (
  <span className={m.owned ?'':'grayscale opacity-50'}>{m.icon || '🎖️'}</span>
  )}
  </div>
  <p className={`text-sm font-medium mb-1 ${m.owned ?'text-ink-900':'text-ink-400'}`}>{m.name}</p>
  <p className={`text-xs leading-relaxed mb-2 ${m.owned ?'text-ink-500':'text-ink-400/70'}`}>{m.description}</p>
  {m.owned ? (
  <span className="px-2 py-0.5 rounded-full text-xs font-medium bg-amber-100 text-amber-700">已获得</span>
  ) : (
  <span className="px-2 py-0.5 rounded-full text-xs font-medium bg-ink-100 text-ink-500">未获得</span>
  )}
  </div>
  ))}
  </div>
  </>
  )}
  </div>
)}

 <MedalModal medal={selectedMedal} onClose={() => setSelectedMedal(null)} />

 {/* Registrations tab */}
 {tab ==='registrations'&& (
 <div className="space-y-3">
 {registrations.length === 0 ? (
 <div className="panel py-14 flex flex-col items-center text-center text-ink-500">
 <p>暂无报名记录</p>
 </div>
) : (
registrations.map((r, i) => {
  const regSt = r.status ==='cancelled'
  ? {label:'已取消', cls:'bg-red-100 text-red-700'}
  : {label:'已报名', cls:'bg-emerald-100 text-emerald-700'};
  return (
  <Link key={r.id} to={`/tournament/${r.tournament_id}`} className="panel p-5 animate-slide-up flex gap-4 hover:shadow-md transition-shadow" style={{animationDelay:`${i * 60}ms`}}>
  {r.cover_image ? (
  <img src={resolveImageUrl(r.cover_image)} alt={r.tournament_name} className="w-20 h-20 rounded-xl object-cover shrink-0" />
  ) : (
  <div className="w-20 h-20 rounded-xl bg-gradient-to-br from-neon-blue/20 via-neon-indigo/20 to-neon-purple/20 flex items-center justify-center text-neon-indigo font-bold text-lg shrink-0">
  {r.tournament_name?.[0]}
  </div>
  )}
  <div className="flex-1 min-w-0">
  <div className="flex items-center justify-between gap-2 flex-wrap">
  <h3 className="font-semibold text-ink-900 truncate">{r.tournament_name}</h3>
  <span className={`px-2.5 py-0.5 rounded-full text-xs font-medium shrink-0 ${regSt.cls}`}>{regSt.label}</span>
  </div>
  <p className="text-xs text-ink-500 mt-0.5">{r.game_title ||''}</p>
  <div className="flex flex-wrap gap-x-4 gap-y-1 mt-2 text-xs text-ink-600">
  <span><span className="text-ink-400">选手编号：</span><span className="font-mono font-medium text-accent-deep">{r.player_number ||'—'}</span></span>
  <span><span className="text-ink-400">比赛时间：</span>{fmtDateTime(r.start_date)} ~ {fmtDateTime(r.end_date)}</span>
  <span className="w-full sm:w-auto"><span className="text-ink-400">报名时间：</span>{fmtDateTime(r.created_at)}</span>
  </div>
  </div>
  </Link>
  );
})
)}
 </div>
)}

 {/* Info tab */}
 {tab ==='info'&& (
 <div className="panel p-6 space-y-4">
 <div className="grid grid-cols-2 gap-4 text-sm">
 <div>
 <p className="text-xs text-ink-500 mb-1">用户ID</p>
 <p className="font-medium text-ink-900">{user?.id}</p>
 </div>
 <div>
 <p className="text-xs text-ink-500 mb-1">角色</p>
 <p className="font-medium text-ink-900">{user?.role ==='admin'?'管理员':'普通用户'}</p>
 </div>
 </div>
 </div>
)}

 {/* Security tab */}
 {tab ==='security'&& (
 <div className="panel p-6">
 <div className="flex items-center justify-between gap-4 py-3 border-b border-ink-100 mb-5">
 <div>
 <p className="text-sm font-medium text-ink-800">取消报名需要邮箱验证</p>
 <p className="text-xs text-ink-500 mt-0.5">开启后取消报名需输入邮箱验证码（验证码独立倒计时 180 秒）</p>
 </div>
 <button
 type="button"
 role="switch"
 aria-checked={cancelVerify}
 onClick={handleToggleClick}
 disabled={cancelVerifyLoading}
 className={`relative w-11 h-6 rounded-full transition-colors shrink-0 ${cancelVerify ?'bg-neon-blue':'bg-ink-200'} ${cancelVerifyLoading ?'opacity-60':'cursor-pointer'}`}
 >
 <span className={`absolute top-0.5 left-0.5 w-5 h-5 rounded-full bg-white shadow transition-transform ${cancelVerify ?'translate-x-5':''}`} />
 </button>
 </div>
 <div className="panel-head">
   <span className="w-9 h-9 rounded-xl bg-accent/15 border border-accent/25 flex items-center justify-center text-accent-deep"><Icon name="lock" className="w-4 h-4" /></span>
   <h3 className="panel-title">修改密码</h3>
  </div>
  <div className="panel-body">
 <div className="space-y-4">
 <div>
 <label className="block text-sm font-medium text-ink-700 mb-1">当前密码</label>
 <input
 type="password"
 className="input-field"
 placeholder="请输入当前密码"
 value={pwForm.current_password}
 onChange={(e) => setPwForm({...pwForm, current_password: e.target.value})}
 />
 </div>
 <div>
 <label className="block text-sm font-medium text-ink-700 mb-1">新密码</label>
 <input
 type="password"
 className="input-field"
 placeholder="至少 6 位"
 value={pwForm.new_password}
 onChange={(e) => setPwForm({...pwForm, new_password: e.target.value})}
 />
 </div>
 <div>
 <label className="block text-sm font-medium text-ink-700 mb-1">确认新密码</label>
 <input
 type="password"
 className="input-field"
 placeholder="再次输入新密码"
 value={pwForm.confirm_password}
 onChange={(e) => setPwForm({...pwForm, confirm_password: e.target.value})}
 />
 </div>
 <button
 onClick={handlePasswordChange}
 disabled={pwLoading}
 className="btn-primary w-full disabled:opacity-50"
 >
 {pwLoading ?'提交中...':'确认修改'}
 </button>
 </div>
 </div>
</div>
)}

  {/* Setting-off verification modal */}
  {settingModal && (
  <div className="fixed inset-0 z-[120] bg-black/30 backdrop-blur-sm flex items-center justify-center p-4 animate-fade-in"onClick={() => setSettingModal(false)}>
  <div className="glass rounded-2xl p-6 w-full max-w-md animate-modal-pop"onClick={e => e.stopPropagation()}>
  {settingStage ==='code'? (
  <>
  <div className="flex items-center gap-2 mb-3">
  <svg className="w-5 h-5 text-accent-deep"fill="none"stroke="currentColor"viewBox="0 0 24 24">
  <path strokeLinecap="round"strokeLinejoin="round"strokeWidth={2} d="M3 8l7.89 5.26a2 2 0 002.22 0L21 8M5 19h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v10a2 2 0 002 2z"/>
  </svg>
  <h2 className="text-lg font-bold text-ink-900">邮箱验证</h2>
  </div>
  <p className="text-sm text-ink-500 mb-4">关闭「取消报名需要邮箱验证」需通过邮箱验证，验证码有效期 5 分钟。</p>
  <div>
  <label className="block text-sm font-medium text-ink-700 mb-1.5">邮箱</label>
  <div className="input-field bg-ink-50 text-ink-500 truncate">{user?.email}</div>
  </div>
  <div className="mt-4">
  <label className="block text-sm font-medium text-ink-700 mb-1.5">邮箱验证码</label>
  <div className="flex gap-2">
  <input
  type="text"
  className="input-field flex-1"
  placeholder="6位数字"
  value={settingCode}
  onChange={(e) => setSettingCode(e.target.value.replace(/\D/g,'').slice(0, 6))}
  />
  <button
  type="button"
  onClick={sendSettingCode}
  disabled={settingSending || settingCountdown > 0}
  className="px-4 py-2 rounded-xl bg-white border border-neon-blue/30 text-accent-deep text-sm font-medium hover:bg-neon-blue/5 hover:border-neon-blue/60 disabled:opacity-50 disabled:cursor-not-allowed whitespace-nowrap transition-all"
  >
  {settingCountdown > 0 ?`${settingCountdown}s`: (settingSending ?'发送中...':'获取验证码')}
  </button>
  </div>
  </div>
  <div className="flex gap-2 mt-6">
  <button onClick={() => setSettingModal(false)} className="flex-1 px-4 py-2 rounded-xl bg-ink-100 text-ink-600 hover:bg-ink-200 transition-colors">取消</button>
  <button onClick={handleSettingVerify} disabled={settingVerifyLoading || !settingCode.trim()} className="flex-1 btn-primary disabled:opacity-50">
  {settingVerifyLoading ?'验证中...':'下一步'}
  </button>
  </div>
  </>
  ) : (
  <>
  <div className="w-14 h-14 rounded-2xl bg-red-50 flex items-center justify-center mx-auto mb-4">
  <svg className="w-7 h-7 text-red-600"fill="none"stroke="currentColor"viewBox="0 0 24 24">
  <path strokeLinecap="round"strokeLinejoin="round"strokeWidth={2} d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-2.5L13.732 4c-.77-.833-1.732-.833-2.464 0L4.35 16.5c-.77.833.192 2.5 1.732 2.5z"/>
  </svg>
  </div>
  <h3 className="text-lg font-bold text-ink-900 text-center mb-2">最后确认</h3>
  <p className="text-sm text-ink-600 leading-relaxed text-center mb-6">
  关闭后取消报名将不再需要邮箱验证。该操作降低账号安全性，是否确认关闭？
  </p>
  <button
  onClick={handleSettingConfirm}
  disabled={settingConfirmCountdown > 0 || cancelVerifyLoading}
  className="w-full px-4 py-2.5 rounded-xl bg-red-500 text-white font-medium hover:bg-red-600 transition-colors disabled:opacity-50"
  >
  {cancelVerifyLoading ?'处理中...': (settingConfirmCountdown > 0 ?`请仔细阅读确认内容（${settingConfirmCountdown}s）`:'确认关闭')}
  </button>
  <button onClick={() => setSettingModal(false)} className="mt-2 w-full px-4 py-2.5 rounded-xl bg-ink-100 text-ink-600 hover:bg-ink-200 transition-colors">返回</button>
  </>
  )}
  </div>
  </div>
)}

  <CorptchaModal
  open={captchaOpen}
  purpose="security"
  title="人机验证"
  hint="获取安全设置验证码前，请先完成人机验证。"
  onVerify={doSendSettingCode}
  onClose={() => setCaptchaOpen(false)}
  />

  {/* Like log modal */}
  {likeLogOpen && (
  <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
  <div className="absolute inset-0 bg-black/50" onClick={() => setLikeLogOpen(false)} />
  <div className="relative card w-full max-w-lg max-h-[80vh] overflow-y-auto p-6 animate-fade-in">
  <div className="flex items-center justify-between mb-4">
  <div className="panel-head">
   <span className="w-9 h-9 rounded-xl bg-accent/15 border border-accent/25 flex items-center justify-center text-accent-deep"><Icon name="star" className="w-4 h-4" /></span>
   <h2 className="panel-title">我的点赞</h2>
  </div>
  <button
  type="button"
  onClick={() => setLikeLogOpen(false)}
  className="p-2 rounded-lg text-ink-400 hover:text-ink-700 hover:bg-ink-100 transition-colors"
  aria-label="关闭"
  >
  <Icon name="close" className="w-5 h-5" />
  </button>
  </div>

  {likeLoading ? (
  <div className="py-12 text-center text-ink-500">加载中...</div>
  ) : (
  <div className="space-y-6">
  <div>
  <h3 className="text-sm font-medium text-ink-500 mb-2">我给出的赞（共 {givenTotal} 次）</h3>
  {givenGroups.length === 0 ? (
  <p className="text-sm text-ink-400">还没有给任何人点过赞</p>
  ) : (
  <div className="space-y-2">
  {givenGroups.map(item => (
  <Link key={`${item.user_id}-${item.date}`} to={`/user/${item.user_id}`} onClick={() => setLikeLogOpen(false)}
  className="flex items-center gap-3 p-2 rounded-xl hover:bg-ink-50 transition-colors">
  {item.avatar ? (
  <img src={resolveImageUrl(item.avatar)} alt={item.nickname} className="w-10 h-10 rounded-full object-cover" />
  ) : (
  <div className="w-10 h-10 rounded-full bg-accent/10 border border-accent/15 flex items-center justify-center text-accent-deep font-bold text-sm shrink-0">
  {item.nickname?.[0]}
  </div>
  )}
  <div className="flex-1 min-w-0">
  <p className="text-sm font-medium text-ink-900 truncate">你赞了 {item.nickname} <span className="text-accent-deep font-bold">{item.count} 次</span></p>
  <p className="text-xs text-ink-400">{fmtDate(item.date)}</p>
  </div>
  <Icon name="check" className="w-4 h-4 text-accent-deep shrink-0" strokeWidth={2.5} />
  </Link>
  ))}
  </div>
  )}
  </div>

  <div>
  <h3 className="text-sm font-medium text-ink-500 mb-2">我收到的赞（共 {receivedTotal} 次）</h3>
  {receivedGroups.length === 0 ? (
  <p className="text-sm text-ink-400">还没有人给你点过赞</p>
  ) : (
  <div className="space-y-2">
  {receivedGroups.map(item => (
  <Link key={`${item.user_id}-${item.date}`} to={`/user/${item.user_id}`} onClick={() => setLikeLogOpen(false)}
  className="flex items-center gap-3 p-2 rounded-xl hover:bg-ink-50 transition-colors">
  {item.avatar ? (
  <img src={resolveImageUrl(item.avatar)} alt={item.nickname} className="w-10 h-10 rounded-full object-cover" />
  ) : (
  <div className="w-10 h-10 rounded-full bg-gradient-to-br from-neon-purple to-neon-indigo flex items-center justify-center text-white font-bold text-sm shrink-0">
  {item.nickname?.[0]}
  </div>
  )}
  <div className="flex-1 min-w-0">
  <p className="text-sm font-medium text-ink-900 truncate">{item.nickname} 赞了你 <span className="text-neon-purple font-bold">{item.count} 次</span></p>
  <p className="text-xs text-ink-400">{fmtDate(item.date)}</p>
  </div>
  <Icon name="check" className="w-4 h-4 text-neon-purple shrink-0" strokeWidth={2.5} />
  </Link>
  ))}
  </div>
  )}
  </div>
  </div>
  )}
  </div>
  </div>
  )}
  </div>
);
}