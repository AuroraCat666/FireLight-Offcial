import {useEffect, useState, useRef} from'react';
import {useParams, Link} from'react-router-dom';
import {tournaments as tournamentApi, submissions as submissionApi, registrations as regApi, rounds as roundApi, stats as statsApi, verify} from'../api';
import {useUI} from'../components/UIProvider.jsx';
import {fmtDateTime} from'../utils/date.js';
import resolveImageUrl from'../utils/imageUrl.js';
import Icon from'../components/Icon.jsx';
import {useModalBehavior} from'../utils/useModal.js';
import CorptchaModal from'../components/CorptchaModal.jsx';

function getTournamentStatus(t) {
 const now = new Date();
 const start = new Date(t.start_date);
 const end = new Date(t.end_date);
 if (now < start) return {label:'未开始', cls:'bg-blue-100 text-blue-700'};
 if (now > end) return {label:'已结束', cls:'bg-ink-100 text-ink-500'};
 return {label:'进行中', cls:'bg-emerald-100 text-emerald-700'};
}

const roundStatusMap = {
 upcoming: {label:'即将开放', cls:'bg-blue-100 text-blue-700'},
 open: {label:'开放中', cls:'bg-emerald-100 text-emerald-700'},
 closed: {label:'已截止', cls:'bg-ink-100 text-ink-500'},
};

const DIFFICULTY_CLS = {
 EZ:'badge-ez',
 HD:'badge-hd',
 IN:'badge-in',
 AT:'badge-at',
};

export default function TournamentDetail() {
 const {id} = useParams();
 const {toast, confirm, celebrate} = useUI();
 const [data, setData] = useState(null);
 const [loading, setLoading] = useState(true);
 const [leaderboard, setLeaderboard] = useState({});
 const [registered, setRegistered] = useState(false);
 const [regLoading, setRegLoading] = useState(false);
 const [user, setUser] = useState(null);

 const [showRegConfirm, setShowRegConfirm] = useState(false);
 const [mySubmissions, setMySubmissions] = useState({}); // {[roundId]: submission}

const [songsModal, setSongsModal] = useState(null);
  const [songsLoading, setSongsLoading] = useState(false);
  const [songsData, setSongsData] = useState([]);
  const [scheduledModal, setScheduledModal] = useState(null);
  useModalBehavior(!!songsModal, () => setSongsModal(null));
  useModalBehavior(!!scheduledModal, () => setScheduledModal(null));
  useModalBehavior(showRegConfirm, () => setShowRegConfirm(false));
 const [promotionStatus, setPromotionStatus] = useState({}); // {[roundId]: {canParticipate, status, reason, prevRoundName}}

  const [playerNumber, setPlayerNumber] = useState(null);
  const pollRef = useRef(null);

  // unregister email verification flow
  const [verifyModal, setVerifyModal] = useState(false);
  const [unregCode, setUnregCode] = useState('');
  const [unregSending, setUnregSending] = useState(false);
  const [unregCountdown, setUnregCountdown] = useState(0);
  const [unregVerifyLoading, setUnregVerifyLoading] = useState(false);
  const [finalConfirmOpen, setFinalConfirmOpen] = useState(false);
  const [finalCountdown, setFinalCountdown] = useState(5);
  const countdownRef = useRef(null);
  const finalCountdownRef = useRef(null);
  const [unregCaptchaOpen, setUnregCaptchaOpen] = useState(false);
  useModalBehavior(verifyModal, () => setVerifyModal(false));
  useModalBehavior(finalConfirmOpen, () => { if (finalCountdown <= 0) setFinalConfirmOpen(false); });

  useEffect(() => () => {
    if (countdownRef.current) clearInterval(countdownRef.current);
    if (finalCountdownRef.current) clearInterval(finalCountdownRef.current);
  }, []);

  const loadRegistrationStatus = (u) => {
 if (!u) return;
 regApi.check(id).then(({data}) => {
 console.log('报名状态返回:', data);
 setRegistered(data.registered);
 if (data.player_number) setPlayerNumber(data.player_number);
}).catch((err) => {
 console.error('报名状态查询失败:', err);
});
};

  const loadData = (u) => {
  tournamentApi.get(id)
  .then(({data}) => {
  setData(data);
  data.rounds.forEach(r => {
  submissionApi.byRound(r.id).then(({data: d}) => {
  setLeaderboard(prev => ({...prev, [r.id]: d.submissions}));
});
});
  // Check promotion status for each round (except first round)
  if (u) {
  data.rounds.forEach((r, idx) => {
  if (idx === 0) return;
  statsApi.promotion(r.id, u.id).then(({data: pd}) => {
  setPromotionStatus(prev => ({...prev, [r.id]: pd}));
}).catch(() => {});
});
}
})
  .catch(() => {})
  .finally(() => setLoading(false));

  loadRegistrationStatus(u);
  // Load user's own submissions for this tournament
  if (u) {
  submissionApi.my().then(({data}) => {
  const map = {};
  (data?.submissions || []).forEach(s => {map[s.round_id] = s;});
  setMySubmissions(map);
}).catch(() => {});
}
 };

useEffect(() => {
  let u = null;
  try { u = JSON.parse(localStorage.getItem('firelight_user') ||'null'); } catch {}
  setUser(u);
  loadData(u);

  // Poll every 5 seconds
  pollRef.current = setInterval(() => {
  loadData(u);
}, 5000);

  return () => {
  if (pollRef.current) clearInterval(pollRef.current);
};
 }, [id]);

 const handleRegisterClick = () => {
 setShowRegConfirm(true);
};

 const handleRegisterConfirm = async () => {
 setShowRegConfirm(false);
 setRegLoading(true);
 try {
 const {data: regData} = await regApi.register(id);
 setRegistered(true);
 if (regData.player_number) {
 setPlayerNumber(regData.player_number);
}
 await celebrate({title:'报名成功！', subtitle:`欢迎参与 ${data.tournament.name}`});
} catch (err) {
 toast.error(err.response?.data?.error ||'报名失败');
} finally {
 setRegLoading(false);
}
};

  const doUnregister = async (code) => {
  setRegLoading(true);
  try {
  await regApi.unregister(id, code);
  setRegistered(false);
  toast.success('已取消报名');
  setVerifyModal(false);
  setFinalConfirmOpen(false);
  setUnregCode('');
 } catch (err) {
  toast.error(err.response?.data?.error ||'取消失败');
 } finally {
  setRegLoading(false);
 }
};

 const handleUnregister = async () => {
  const needVerify = user?.cancel_verify !== 0;
  if (!needVerify) {
  const ok = await confirm({
  title:'取消报名',
  message: data?.tournament?.prevent_rejoin
  ? '确认取消报名？\n本比赛已开启「取消报名后不可再次报名」，取消后将无法重新报名，已提交的成绩将被取消。'
  : '确认取消报名？\n取消后可以重新报名此比赛，已提交的成绩将被取消。',
  confirmText:'确认取消',
  danger: true,
  });
  if (!ok) return;
  await doUnregister();
  return;
  }
  setUnregCode('');
  setUnregCountdown(0);
  setVerifyModal(true);
 };

 const sendUnregCode = async () => {
  setUnregCaptchaOpen(true);
 };

 const doSendUnregCode = async (captchaToken) => {
  setUnregCaptchaOpen(false);
  setUnregSending(true);
  try {
  await regApi.unregisterSendCode(captchaToken);
  toast.success('验证码已发送，请查收邮件');
  setUnregCountdown(180);
  if (countdownRef.current) clearInterval(countdownRef.current);
  countdownRef.current = setInterval(() => {
  setUnregCountdown((c) => {
  if (c <= 1) { if (countdownRef.current) clearInterval(countdownRef.current); countdownRef.current = null; return 0;}
  return c - 1;
});
}, 1000);
} catch (err) {
  toast.error(err.response?.data?.error ||'发送失败');
 } finally {
  setUnregSending(false);
 }
};

 const handleUnregVerify = async () => {
  if (!unregCode.trim()) return toast.error('请输入邮箱验证码');
  const email = user?.email;
  if (!email) return toast.error('无法获取邮箱信息');
  setUnregVerifyLoading(true);
  try {
  await verify.check({email, code: unregCode.trim(), type:'cancel_register'});
  setVerifyModal(false);
  if (data?.tournament?.prevent_rejoin) {
  // Must show a final reminder; confirm button unlocks after 5 seconds
  setFinalCountdown(5);
  setFinalConfirmOpen(true);
  if (finalCountdownRef.current) clearInterval(finalCountdownRef.current);
  finalCountdownRef.current = setInterval(() => {
  setFinalCountdown((c) => {
  if (c <= 1) { if (finalCountdownRef.current) clearInterval(finalCountdownRef.current); finalCountdownRef.current = null; return 0;}
  return c - 1;
});
}, 1000);
} else {
  await doUnregister(unregCode.trim());
}
} catch (err) {
  toast.error(err.response?.data?.error ||'验证码验证失败');
 } finally {
  setUnregVerifyLoading(false);
 }
};

 const handleFinalConfirm = () => {
  if (finalCountdown > 0) return;
  doUnregister(unregCode.trim());
};

 const openSongs = async (roundId, roundName) => {
 setSongsModal({roundId, roundName});
 setSongsLoading(true);
 try {
 const {data} = await roundApi.songs(roundId);
 setSongsData(data.songs || []);
} catch {
 toast.error('加载曲目失败');
 setSongsData([]);
} finally {
 setSongsLoading(false);
}
};

 if (loading) return <div className="w-full max-w-7xl mx-auto px-4 py-20 text-center text-ink-500">加载中...</div>;
 if (!data) return <div className="w-full max-w-7xl mx-auto px-4 py-20 text-center text-ink-500">赛事不存在</div>;

 const {tournament: t, rounds} = data;
 const tStatus = getTournamentStatus(t);

  // Check if any round has already started (open or closed)
  const hasStartedRound = rounds.some(r => r.effective_status !=='upcoming');
  const now = new Date();
  const regStart = t.registration_start ? new Date(t.registration_start) : null;
  const regNotStarted = regStart && now < regStart;
  const regDeadlinePassed = t.registration_deadline && new Date(t.registration_deadline) <= now;
  const canRegister = tStatus.label !=='已结束'&& !hasStartedRound && !regNotStarted && !regDeadlinePassed;

 return (
 <div className="w-full max-w-6xl mx-auto px-4 sm:px-6 py-8 relative z-10 animate-fade-in">
 {/* Cover */}
 <div className="panel overflow-hidden mb-6">
 <div className="aspect-[16/9] sm:aspect-[21/9] home-cover flex items-center justify-center relative overflow-hidden">
 {t.cover_image ? (
 <img src={resolveImageUrl(t.cover_image)} alt={t.name} className="w-full h-full object-cover"/>
) : (
 <div className="text-8xl font-semibold text-white/70">{t.name[0]}</div>
)}
 <div className="absolute top-3 left-3">
 <span className={`chip ${tStatus.cls}`}>{tStatus.label}</span>
 </div>
 </div>
 <div className="p-6">
 <div className="flex items-start justify-between flex-wrap gap-4">
 <div className="flex-1 min-w-[200px]">
  <div className="flex items-center gap-3 flex-wrap mb-2">
  <h1 className="text-2xl sm:text-3xl font-bold text-ink-900">{t.name}</h1>
  {!!t.prevent_rejoin && (
  <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-rose-400/15 border border-rose-300/50 text-rose-700 text-xs font-semibold">
  <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-2.5L13.732 4c-.77-.833-1.732-.833-2.464 0L4.35 16.5c-.77.833.192 2.5 1.732 2.5z"/>
  </svg>
  该比赛取消报名后无法再次报名
  </span>
)}
  </div>
  <div className="flex flex-wrap gap-2 mb-4">
  <span className="chip"><Icon name="gamepad" className="w-3.5 h-3.5" />游戏：{t.game_title}</span>
  <span className="chip"><Icon name="calendar" className="w-3.5 h-3.5" />{fmtDateTime(t.start_date)} ~ {fmtDateTime(t.end_date)}</span>
  </div>
 {t.prize_info && (
 <div className="px-4 py-3 rounded-xl bg-accent/10 border border-accent/25 mb-4">
 <p className="text-sm text-ink-700"><strong>奖品池：</strong>{t.prize_info}</p>
 </div>
)}
   {t.registration_start && regNotStarted && (
   <div className="px-4 py-3 rounded-xl bg-accent/12 border border-accent/25 mb-4">
   <p className="text-sm text-blue-700"><strong>报名开始：</strong>{fmtDateTime(t.registration_start)}</p>
   </div>
 )}
   {t.registration_deadline && !regNotStarted && (
   <div className="px-4 py-3 rounded-xl bg-amber-400/15 border border-amber-300/50 mb-4">
   <p className="text-sm text-amber-700"><strong>报名截止：</strong>{fmtDateTime(t.registration_deadline)}</p>
   </div>
 )}
 {t.description && <p className="text-ink-700 leading-relaxed">{t.description}</p>}
 </div>

 {/* Registration panel */}
 <div className="w-full sm:w-auto shrink-0 p-4 rounded-2xl bg-white/50 border border-white/65 shadow-[inset_0_1px_0_rgba(255,255,255,0.7)]">
 {user ? (
 registered ? (
  <div className="flex flex-col items-center space-y-2">
  <div className="px-4 py-2 rounded-xl bg-emerald-400/15 border border-emerald-300/50 text-emerald-800 text-sm font-bold flex items-center justify-center gap-2">
  <svg className="w-5 h-5"fill="none"stroke="currentColor"viewBox="0 0 24 24"><path strokeLinecap="round"strokeLinejoin="round"strokeWidth={2} d="M5 13l4 4L19 7"/></svg>
  已报名
  </div>
 {playerNumber && (
 <div className="px-3 py-1 rounded-xl bg-accent/12 border border-accent/25">
 <span className="text-xs text-ink-500">选手编号</span>
 <span className="text-sm font-bold text-neon-blue ml-1">{playerNumber}</span>
 </div>
)}
 <button onClick={handleUnregister} disabled={regLoading} className="text-xs text-red-500 hover:underline">
 {regLoading ?'处理中...':'取消报名'}
 </button>
 </div>
) : (
  <button
  onClick={handleRegisterClick}
  disabled={regLoading || !canRegister}
  className={`whitespace-nowrap ${canRegister ?'btn-primary':'px-6 py-2.5 rounded-xl bg-ink-200 text-ink-400 font-medium cursor-not-allowed'}`}
  title={!canRegister ? (regNotStarted ?'报名未开始': (hasStartedRound ?'比赛已开始，不再接受报名':'报名已截止')) :''}
  >
  {regLoading ?'报名中...': (canRegister ?'立即报名': (regNotStarted ?'报名未开始': (hasStartedRound ?'报名已截止':'报名已截止')))}
  </button>
)
) : (
 <Link to="/login"className="btn-primary whitespace-nowrap">登录后报名</Link>
)}
 </div>
 </div>
 </div>
 </div>

 {/* Rounds */}
 <div className="flex items-end justify-between mb-5 flex-wrap gap-3">
  <div>
   <span className="eyebrow">Rounds</span>
   <h2 className="mt-2 text-2xl font-extrabold text-ink-900">赛次详情</h2>
  </div>
  <span className="chip">共 {rounds.length} 个赛次</span>
 </div>
 <div className="space-y-4">
 {rounds.length === 0 && (
 <div className="panel py-14 text-center text-ink-500">
 <svg className="w-12 h-12 mx-auto mb-3 text-ink-300"fill="none"stroke="currentColor"viewBox="0 0 24 24">
 <path strokeLinecap="round"strokeLinejoin="round"strokeWidth={1.5} d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2"/>
 </svg>
 <p className="text-sm font-medium">暂无赛次</p>
 <p className="text-xs mt-1">请等待管理员添加</p>
 </div>
)}
 {rounds.map((r, idx) => {
 const rs = roundStatusMap[r.effective_status] || roundStatusMap.upcoming;
 const canSubmit = r.effective_status ==='open';
 const promo = promotionStatus[r.id];
 const isEliminated = promo && promo.status ==='eliminated';
 const isAdvanced = promo && promo.status ==='advanced';
 return (
 <div key={r.id} className="panel p-6 animate-slide-up"style={{animationDelay:`${idx * 80}ms`}}>
 {isAdvanced && (
 <div className="mb-4 px-4 py-3 rounded-xl bg-emerald-400/12 border border-emerald-300/50 flex items-center gap-2">
 <svg className="w-5 h-5 text-emerald-600 shrink-0"fill="none"stroke="currentColor"viewBox="0 0 24 24"><path strokeLinecap="round"strokeLinejoin="round"strokeWidth={2} d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z"/></svg>
 <p className="text-sm text-emerald-700 font-medium">恭喜晋级！您已通过上一赛次，可以参加本轮比赛</p>
 </div>
)}
 {isEliminated && (
 <div className="mb-4 px-4 py-3 rounded-xl bg-rose-400/12 border border-rose-300/50 flex items-center gap-2">
 <svg className="w-5 h-5 text-red-500 shrink-0"fill="none"stroke="currentColor"viewBox="0 0 24 24"><path strokeLinecap="round"strokeLinejoin="round"strokeWidth={2} d="M10 14l2-2m0 0l2-2m-2 2l-2-2m2 2l2 2m7-2a9 9 0 11-18 0 9 9 0 0118 0z"/></svg>
 <p className="text-sm text-red-600 font-medium">很遗憾，您未通过上一赛次的晋级线，无法参加本轮比赛</p>
 </div>
)}
 <div className="flex items-start justify-between flex-wrap gap-4">
 <div className="flex-1 min-w-[200px]">
 <div className="flex items-center gap-3 mb-2 flex-wrap">
 <span className="w-8 h-8 rounded-xl bg-gradient-to-br from-accent-strong to-accent-soft text-white text-sm font-bold flex items-center justify-center shadow-[0_2px_6px_-2px_rgba(15,23,42,0.25)]">
 {idx + 1}
 </span>
 <h3 className="text-lg font-bold text-ink-900">{r.name}</h3>
 <span className={`px-2 py-0.5 rounded-full text-xs font-medium ${rs.cls}`}>{rs.label}</span>
 <span className="px-2 py-0.5 rounded-full text-xs bg-accent-soft/15 text-accent-deep font-semibold">
 需 {r.image_count} 张图
 </span>
 </div>
 <div className="text-sm text-ink-500 ml-10 space-y-1">
 {r.start_date && <p>开始时间：{fmtDateTime(r.start_date)}</p>}
 <p>截止时间：{fmtDateTime(r.deadline)}</p>
 {r.submit_requirement && <p>提交要求：{r.submit_requirement}</p>}
 </div>
 </div>
 <div className="flex items-center gap-2">
 {r.song_publish_status ==='published'? (
 <button
 onClick={() => openSongs(r.id, r.name)}
 className="btn-soft flex items-center gap-1.5"
 >
 <svg className="w-4 h-4"fill="none"stroke="currentColor"viewBox="0 0 24 24">
 <path strokeLinecap="round"strokeLinejoin="round"strokeWidth={2} d="M9 19V6l12-3v13M9 19c0 1.105-1.343 2-3 2s-3-.895-3-2 1.343-2 3-2 3 .895 3 2zm12-3c0 1.105-1.343 2-3 2s-3-.895-3-2 1.343-2 3-2 3 .895 3 2zM9 10l12-3"/>
 </svg>
 查看曲目
 </button>
) : r.song_publish_status ==='scheduled'? (
 <button
 onClick={() => setScheduledModal({roundName: r.name, publishAt: r.song_publish_at})}
 className="px-4 py-2 rounded-xl bg-amber-400/15 border border-amber-300/50 text-amber-800 text-sm font-semibold hover:bg-amber-400/25 transition-all flex items-center gap-1.5"
 >
 <svg className="w-4 h-4"fill="none"stroke="currentColor"viewBox="0 0 24 24">
 <path strokeLinecap="round"strokeLinejoin="round"strokeWidth={2} d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z"/>
 </svg>
 曲目即将公布
 </button>
) : (
 <span className="px-4 py-2 rounded-xl bg-ink-50 border border-ink-200 text-ink-500 text-sm font-medium flex items-center gap-1.5">
 <svg className="w-4 h-4"fill="none"stroke="currentColor"viewBox="0 0 24 24">
 <path strokeLinecap="round"strokeLinejoin="round"strokeWidth={2} d="M13 16h-1v-4h-1m1-4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z"/>
 </svg>
 曲目即将公布
 </span>
)}
 {user && (
 canSubmit && registered && !isEliminated ? (
 (() => {
 const mySub = mySubmissions[r.id];
 if (mySub) {
 if (mySub.status ==='pending') {
 return <span className="text-sm text-amber-600 px-4 py-2.5 whitespace-nowrap">审核中</span>;
}
 if (mySub.status ==='approved') {
 return <span className="text-sm text-emerald-600 px-4 py-2.5 whitespace-nowrap">已通过</span>;
}
 if (mySub.status ==='rejected') {
 return <Link to={`/upload/${r.id}`} className="btn-primary text-sm whitespace-nowrap bg-gradient-to-r from-amber-500 to-orange-500 shadow-lg shadow-amber-500/25 hover:shadow-amber-500/40">
 重新上传
 </Link>;
}
}
 return <Link to={`/upload/${r.id}`} className="btn-primary text-sm whitespace-nowrap">
 上传成绩
 </Link>;
})()
) : canSubmit && !registered ? (
 <span className="text-sm text-ink-500 px-4 py-2.5">需先报名</span>
) : canSubmit && isEliminated ? (
 <span className="text-sm text-red-500 px-4 py-2.5">淘汰</span>
) : (
 <span className="text-sm text-ink-500 px-4 py-2.5">{rs.label}</span>
)
)}
 </div>
 </div>

 {/* Leaderboard */}
 {leaderboard[r.id]?.length > 0 && (
 <div className="mt-4 ml-10">
 <p className="text-xs text-ink-500 mb-2">排行榜（已审核通过）</p>
 <div className="space-y-1.5">
 {leaderboard[r.id].slice(0, 5).map((s, i) => (
 <div key={s.id} className="flex items-center justify-between px-3 py-1.5 rounded-lg bg-ink-50 text-sm">
<span className="flex items-center gap-2">
  <span className="text-ink-500 font-mono w-5">#{i + 1}</span>
  <Link to={`/user/${s.user_id}`} className="text-ink-700 hover:text-neon-blue transition-colors">{s.nickname}</Link>
  </span>
 <span className="font-bold text-neon-blue">{s.admin_verified_score}</span>
 </div>
))}
 </div>
 </div>
)}
 </div>
);
})}
 </div>

 {/* Registration Confirm Modal */}
 {showRegConfirm && (
 <div className="fixed inset-0 z-[110] bg-black/30 backdrop-blur-sm flex items-center justify-center p-4 animate-fade-in">
 <div className="card p-6 w-full max-w-sm animate-modal-pop">
 <div className="flex items-start gap-3 mb-5">
 <div className="w-12 h-12 rounded-xl bg-gradient-to-br from-neon-blue/15 to-neon-indigo/15 flex items-center justify-center shrink-0">
 <svg className="w-6 h-6 text-neon-blue"fill="none"stroke="currentColor"viewBox="0 0 24 24">
 <path strokeLinecap="round"strokeLinejoin="round"strokeWidth={2} d="M16 7a4 4 0 11-8 0 4 4 0 018 0zM12 14a7 7 0 00-7 7h14a7 7 0 00-7-7z"/>
 </svg>
 </div>
 <div className="flex-1 min-w-0">
 <h3 className="font-bold text-ink-900">确认报名信息</h3>
 <p className="text-xs text-ink-500 mt-0.5">请核实以下账号信息</p>
 </div>
 </div>
 <div className="space-y-3 mb-5">
 <div className="px-4 py-3 rounded-xl bg-ink-50 flex items-center gap-3">
 <img src="/logo192.png"alt={user?.nickname ||'User'} className="w-10 h-10 rounded-full object-cover shrink-0"/>
 <div className="min-w-0">
 <p className="text-sm font-medium text-ink-900 truncate">{user?.nickname}</p>
 <p className="text-xs text-ink-500 truncate">{user?.email}</p>
 </div>
 </div>
 <div className="px-4 py-2.5 rounded-xl bg-neon-blue/5 border border-neon-blue/10">
 <p className="text-xs text-ink-700">即将报名赛事：<span className="font-medium text-ink-900">{t.name}</span></p>
 </div>
 </div>
 <div className="flex gap-2">
 <button onClick={handleRegisterConfirm} className="flex-1 px-4 py-2.5 rounded-xl text-sm font-medium text-white bg-gradient-to-r from-neon-blue to-neon-indigo shadow-lg shadow-neon-blue/25 hover:shadow-neon-blue/40 transition-all">
 确认报名
 </button>
 <button onClick={() => setShowRegConfirm(false)} className="flex-1 px-4 py-2.5 rounded-xl text-sm font-medium border border-ink-200 text-ink-700 hover:bg-ink-50 transition-all">
 取消
 </button>
 </div>
 </div>
 </div>
)}

 {/* Songs Modal */}
 {songsModal && (
 <div className="fixed inset-0 z-[110] bg-black/30 backdrop-blur-sm flex items-center justify-center p-4 animate-fade-in"onClick={() => setSongsModal(null)}>
 <div className="card p-6 w-full max-w-lg max-h-[80vh] overflow-y-auto animate-modal-pop"onClick={e => e.stopPropagation()}>
 <div className="flex items-center justify-between mb-4">
 <div className="flex items-center gap-2">
 <svg className="w-5 h-5 text-neon-purple"fill="none"stroke="currentColor"viewBox="0 0 24 24">
 <path strokeLinecap="round"strokeLinejoin="round"strokeWidth={2} d="M9 19V6l12-3v13M9 19c0 1.105-1.343 2-3 2s-3-.895-3-2 1.343-2 3-2 3 .895 3 2zm12-3c0 1.105-1.343 2-3 2s-3-.895-3-2 1.343-2 3-2 3 .895 3 2zM9 10l12-3"/>
 </svg>
 <h3 className="font-bold text-ink-900">曲目列表</h3>
 <span className="text-sm text-ink-500">— {songsModal.roundName}</span>
 </div>
 <button onClick={() => setSongsModal(null)} className="w-8 h-8 rounded-lg hover:bg-ink-100 flex items-center justify-center text-ink-500">
 <svg className="w-5 h-5"fill="none"stroke="currentColor"viewBox="0 0 24 24"><path strokeLinecap="round"strokeLinejoin="round"strokeWidth={2} d="M6 18L18 6M6 6l12 12"/></svg>
 </button>
 </div>
 {songsLoading ? (
 <div className="py-8 text-center text-ink-500">加载中...</div>
) : songsData.length === 0 ? (
 <div className="py-8 text-center text-ink-500">
 <svg className="w-12 h-12 mx-auto mb-2 text-ink-300"fill="none"stroke="currentColor"viewBox="0 0 24 24"><path strokeLinecap="round"strokeLinejoin="round"strokeWidth={1.5} d="M9 19V6l12-3v13M9 19c0 1.105-1.343 2-3 2s-3-.895-3-2 1.343-2 3-2 3 .895 3 2z"/></svg>
 <p className="text-sm">暂未发布曲目</p>
 </div>
) : (
 <div className="space-y-3">
 {songsData.map((song, i) => (
 <div key={song.id} className="px-4 py-3 rounded-xl bg-white/5 border border-white/10 animate-slide-up"style={{animationDelay:`${i * 50}ms`}}>
 <div className="flex items-start gap-3">
 <span className="w-8 h-8 rounded-lg bg-gradient-to-br from-neon-purple/20 to-neon-blue/10 text-neon-purple text-sm font-bold flex items-center justify-center shrink-0">
 {i + 1}
 </span>
 <div className="flex-1 min-w-0">
 <div className="flex items-center gap-2 flex-wrap">
 <span className="font-medium text-ink-900 text-sm">{song.title}</span>
 {song.difficulty && DIFFICULTY_CLS[song.difficulty] && (
 <span className={`px-1.5 py-0.5 rounded text-xs font-medium ${DIFFICULTY_CLS[song.difficulty]}`}>
 {song.difficulty} Lv.{song.chart_level}
 </span>
)}
 </div>
 {song.artist && <p className="text-xs text-ink-500 mt-0.5">{song.artist}</p>}
 {song.note && <p className="text-xs text-ink-500 mt-1 leading-relaxed">{song.note}</p>}
 </div>
 </div>
 </div>
))}
 </div>
)}
 </div>
 </div>
)}

 {/* Scheduled Songs Preview Modal */}
 {scheduledModal && (
 <div className="fixed inset-0 z-[110] bg-black/30 backdrop-blur-sm flex items-center justify-center p-4 animate-fade-in"onClick={() => setScheduledModal(null)}>
 <div className="card p-6 w-full max-w-sm animate-modal-pop text-center"onClick={e => e.stopPropagation()}>
 <div className="w-14 h-14 rounded-2xl bg-amber-50 flex items-center justify-center mx-auto mb-4">
 <svg className="w-7 h-7 text-amber-600"fill="none"stroke="currentColor"viewBox="0 0 24 24">
 <path strokeLinecap="round"strokeLinejoin="round"strokeWidth={2} d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z"/>
 </svg>
 </div>
 <h3 className="font-bold text-ink-900 mb-1">曲目即将公布</h3>
 <p className="text-sm text-ink-500 mb-4">{scheduledModal.roundName}</p>
 <div className="px-4 py-3 rounded-xl bg-amber-400/15 border border-amber-300/50 mb-4">
 <p className="text-xs text-amber-700 mb-0.5">发布时间</p>
 <p className="text-lg font-bold text-amber-800">{fmtDateTime(scheduledModal.publishAt) ||'待定'}</p>
 </div>
  <button onClick={() => setScheduledModal(null)} className="btn-ghost w-full">知道了</button>
  </div>
  </div>
)}

  {/* Unregister email verification modal */}
  {verifyModal && (
  <div className="fixed inset-0 z-[120] bg-black/30 backdrop-blur-sm flex items-center justify-center p-4 animate-fade-in"onClick={() => setVerifyModal(false)}>
  <div className="card p-6 w-full max-w-md animate-modal-pop"onClick={e => e.stopPropagation()}>
  <div className="flex items-center gap-2 mb-3">
  <svg className="w-5 h-5 text-neon-blue"fill="none"stroke="currentColor"viewBox="0 0 24 24">
  <path strokeLinecap="round"strokeLinejoin="round"strokeWidth={2} d="M3 8l7.89 5.26a2 2 0 002.22 0L21 8M5 19h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v10a2 2 0 002 2z"/>
  </svg>
  <h2 className="text-lg font-bold text-ink-900">邮箱验证</h2>
  </div>
  <p className="text-sm text-ink-500 mb-4">确认取消报名「{t.name}」需通过邮箱验证，验证码有效期 5 分钟。</p>
  {!!t.prevent_rejoin && (
  <div className="mb-4 px-3 py-2.5 rounded-xl bg-red-50 border border-red-100 text-red-600 text-xs leading-relaxed">
  该比赛已开启「取消报名后无法再次报名」，取消后将无法重新报名，已提交的成绩将被取消。
  </div>
  )}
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
  value={unregCode}
  onChange={(e) => setUnregCode(e.target.value.replace(/\D/g,'').slice(0, 6))}
  />
  <button
  type="button"
  onClick={sendUnregCode}
  disabled={unregSending || unregCountdown > 0}
  className="px-4 py-2 rounded-xl bg-white border border-neon-blue/30 text-neon-blue text-sm font-medium hover:bg-neon-blue/5 hover:border-neon-blue/60 disabled:opacity-50 disabled:cursor-not-allowed whitespace-nowrap transition-all"
  >
  {unregCountdown > 0 ?`${unregCountdown}s`: (unregSending ?'发送中...':'获取验证码')}
  </button>
  </div>
  </div>
  <div className="flex gap-2 mt-6">
  <button onClick={() => setVerifyModal(false)} className="flex-1 px-4 py-2 rounded-xl bg-ink-100 text-ink-600 hover:bg-ink-200 transition-colors">取消</button>
  <button onClick={handleUnregVerify} disabled={unregVerifyLoading || !unregCode.trim()} className="flex-1 btn-primary disabled:opacity-50">
  {unregVerifyLoading ?'验证中...':'确认取消'}
  </button>
  </div>
  </div>
  </div>
)}

  {/* Final confirm modal (prevent_rejoin): 5s before confirm enabled */}
  {finalConfirmOpen && (
  <div className="fixed inset-0 z-[130] bg-black/30 backdrop-blur-sm flex items-center justify-center p-4 animate-fade-in">
  <div className="card p-6 w-full max-w-md animate-modal-pop text-center">
  <div className="w-14 h-14 rounded-2xl bg-red-50 flex items-center justify-center mx-auto mb-4">
  <svg className="w-7 h-7 text-red-600"fill="none"stroke="currentColor"viewBox="0 0 24 24">
  <path strokeLinecap="round"strokeLinejoin="round"strokeWidth={2} d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-2.5L13.732 4c-.77-.833-1.732-.833-2.464 0L4.35 16.5c-.77.833.192 2.5 1.732 2.5z"/>
  </svg>
  </div>
  <h3 className="text-lg font-bold text-ink-900 mb-2">最后确认</h3>
  <p className="text-sm text-ink-600 leading-relaxed mb-6">
  该比赛已开启「取消报名后无法再次报名」，取消后将<b>无法重新报名</b>，且已提交的成绩将被取消。请确认是否继续取消报名？
  </p>
  <button
  onClick={handleFinalConfirm}
  disabled={finalCountdown > 0 || regLoading}
  className="w-full px-4 py-2.5 rounded-xl bg-red-500 text-white font-medium hover:bg-red-600 transition-colors disabled:opacity-50"
  >
  {regLoading ?'处理中...': (finalCountdown > 0 ?`请仔细阅读确认内容（${finalCountdown}s）`:'确认取消报名')}
  </button>
  <button onClick={() => setFinalConfirmOpen(false)} className="mt-2 w-full px-4 py-2.5 rounded-xl bg-ink-100 text-ink-600 hover:bg-ink-200 transition-colors">返回</button>
  </div>
  </div>
)}

  <CorptchaModal
  open={unregCaptchaOpen}
  purpose="unregister"
  title="人机验证"
  hint="获取取消报名验证码前，请先完成人机验证。"
  onVerify={doSendUnregCode}
  onClose={() => setUnregCaptchaOpen(false)}
  />
  </div>
);
}
