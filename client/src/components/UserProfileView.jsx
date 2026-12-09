import {useEffect, useState} from'react';
import {likes as likesApi, medals as medalsApi, registrations as regApi, stats as statsApi} from'../api';
import {useUI} from'../components/UIProvider.jsx';
import {fmtDateTime, fmtDate} from'../utils/date.js';
import {statusOf} from'../utils/status.js';
import resolveImageUrl from'../utils/imageUrl.js';
import MedalModal from'../components/MedalModal.jsx';

const TABS = [
  {key:'info', label:'基本信息'},
  {key:'registrations', label:'报名记录'},
  {key:'submissions', label:'提交记录'},
  {key:'medals', label:'勋章'},
];

export default function UserProfileView({user, headerExtra, likedCount}) {
  const {toast} = useUI();
  const [tab, setTab] = useState('info');
  const [profile, setProfile] = useState(null);
  const [registrations, setRegistrations] = useState([]);
  const [submissions, setSubmissions] = useState([]);
  const [medals, setMedals] = useState([]);
  const [medalsLoading, setMedalsLoading] = useState(false);
  const [medalsLoaded, setMedalsLoaded] = useState(false);
  const [selectedMedal, setSelectedMedal] = useState(null);
  const [loading, setLoading] = useState(true);

  const fmtScores = (sub) => {
    if (Array.isArray(sub.self_reported_scores)) return sub.self_reported_scores.join('/');
    if (sub.self_reported_scores) {
      try { return JSON.parse(sub.self_reported_scores).join('/'); } catch { return sub.self_reported_scores; }
    }
    return sub.self_reported_score ||'-';
  };

  useEffect(() => {
    setLoading(true);
    Promise.all([
      likesApi.user(user.id),
      regApi.userRegistrations(user.id),
      statsApi.userSubmissions(user.id),
    ]).then(([likeRes, regRes, subRes]) => {
      setProfile(likeRes.data);
      setRegistrations(regRes.data.registrations || []);
      setSubmissions(subRes.data.submissions || []);
    }).catch(() => toast.error('加载用户信息失败'))
      .finally(() => setLoading(false));
  }, [user.id]);

  const loadMedals = async () => {
    if (medalsLoaded) return;
    setMedalsLoading(true);
    try {
      const {data} = await medalsApi.byUser(user.id);
      setMedals(data.medals || []);
      setMedalsLoaded(true);
    } catch (err) {
      toast.error(err.response?.data?.error ||'加载勋章失败');
    } finally {
      setMedalsLoading(false);
    }
  };

  const switchTab = (k) => {
    setTab(k);
    if (k ==='medals') loadMedals();
  };

  const u = profile?.user || user;
  const roleBadge = u.is_root === 1
    ? <span className="px-2 py-0.5 rounded-full text-xs bg-gradient-to-r from-neon-blue to-neon-indigo text-white font-medium">根管理员</span>
    : u.role ==='admin'
    ? <span className="chip chip-accent">管理员</span>
    : <span className="chip">用户</span>;

  return (
    <div>
      {/* Header */}
      <div className="card p-8 sm:p-10 text-center relative overflow-hidden">
        <div className="absolute inset-x-0 top-0 h-24 bg-gradient-to-br from-accent/15 via-accent-soft/10 to-white/70"/>
        <div className="relative">
          {u.avatar ? (
            <img src={resolveImageUrl(u.avatar)} alt={u.nickname}
              className="w-24 h-24 rounded-full object-cover mx-auto mb-4 ring-4 ring-white shadow-[0_2px_8px_-4px_rgba(15,23,42,0.2)]"/>
          ) : (
            <div className="w-24 h-24 rounded-full bg-accent/10 border border-accent/15 flex items-center justify-center mx-auto mb-4 ring-4 ring-white shadow-[0_2px_8px_-4px_rgba(15,23,42,0.2)]">
              <span className="text-white font-bold text-3xl">{u.nickname?.[0]}</span>
            </div>
          )}

          <h1 className="text-2xl font-bold text-ink-900 flex items-center justify-center gap-2">
            {u.nickname}
            {roleBadge}
          </h1>
          <p className="text-xs text-ink-400 mt-1">{u.email ||'—'} · 加入于 {fmtDate(u.created_at)}</p>

          {/* Stats */}
          <div className="flex items-center justify-center gap-8 mt-6">
            <div>
              <p className="text-3xl font-bold text-neon-blue">{likedCount ?? profile?.received_likes ?? 0}</p>
              <p className="text-xs text-ink-500 mt-0.5">收到点赞</p>
            </div>
            <div>
              <p className="text-3xl font-bold text-ink-900">{submissions.length}</p>
              <p className="text-xs text-ink-500 mt-0.5">提交记录</p>
            </div>
            <div>
              <p className="text-3xl font-bold text-ink-900">{registrations.length}</p>
              <p className="text-xs text-ink-500 mt-0.5">报名记录</p>
            </div>
          </div>

          {headerExtra}
        </div>
      </div>

      {/* Tabs */}
      <div className="seg mt-6 flex-wrap">
        {TABS.map(t => (
          <button
            key={t.key}
            onClick={() => switchTab(t.key)}
            className={`seg-item${tab === t.key ? ' active' : ''}`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {/* Content */}
      <div className="mt-6">
        {loading ? (
          <div className="card p-12 text-center text-ink-500">加载中...</div>
        ) : (
          <>
            {/* Info tab */}
            {tab ==='info'&& (
              <div className="card p-6">
                <div className="grid grid-cols-2 gap-4 text-sm">
                  <div>
                    <p className="text-xs text-ink-500 mb-1">用户ID</p>
                    <p className="font-medium text-ink-900">{u.id}</p>
                  </div>
                  <div>
                    <p className="text-xs text-ink-500 mb-1">角色</p>
                    <p className="font-medium text-ink-900">{u.is_root === 1 ?'根管理员': u.role ==='admin'?'管理员':'普通用户'}</p>
                  </div>
                  <div>
                    <p className="text-xs text-ink-500 mb-1">昵称</p>
                    <p className="font-medium text-ink-900">{u.nickname}</p>
                  </div>
                  <div>
                    <p className="text-xs text-ink-500 mb-1">邮箱</p>
                    <p className="font-medium text-ink-900 break-all">{u.email ||'—'}</p>
                  </div>
                  <div>
                    <p className="text-xs text-ink-500 mb-1">注册时间</p>
                    <p className="font-medium text-ink-900">{fmtDateTime(u.created_at)}</p>
                  </div>
                  <div>
                    <p className="text-xs text-ink-500 mb-1">账号状态</p>
                    {user.banned ? (
                      <span className="chip chip-danger">已封禁</span>
                    ) : (
                      <span className="chip chip-success">正常</span>
                    )}
                  </div>
                </div>
              </div>
            )}

            {/* Registrations tab */}
            {tab ==='registrations'&& (
              <div className="space-y-3">
                {registrations.length === 0 ? (
                  <div className="card p-12 text-center text-ink-500"><p>暂无报名记录</p></div>
                ) : (
                  registrations.map((r, i) => {
                    const regSt = r.status ==='cancelled'
                      ? {label:'已取消', cls:'chip-danger'}
                      : {label:'已报名', cls:'chip-success'};
                    return (
                      <div key={r.id} className="card p-5 animate-slide-up flex gap-4" style={{animationDelay:`${i * 60}ms`}}>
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
                            <span className={`chip shrink-0 ${regSt.cls}`}>{regSt.label}</span>
                          </div>
                          <p className="text-xs text-ink-500 mt-0.5">{r.game_title ||''}</p>
                          <div className="flex flex-wrap gap-x-4 gap-y-1 mt-2 text-xs text-ink-600">
                            <span><span className="text-ink-400">选手编号：</span><span className="font-mono font-medium text-neon-blue">{r.player_number ||'—'}</span></span>
                            <span><span className="text-ink-400">比赛时间：</span>{fmtDateTime(r.start_date)} ~ {fmtDateTime(r.end_date)}</span>
                            <span className="w-full sm:w-auto"><span className="text-ink-400">报名时间：</span>{fmtDateTime(r.created_at)}</span>
                          </div>
                        </div>
                      </div>
                    );
                  })
                )}
              </div>
            )}

            {/* Submissions tab */}
            {tab ==='submissions'&& (
              <div className="space-y-3">
                {submissions.length === 0 ? (
                  <div className="card p-12 text-center text-ink-500"><p>暂无提交记录</p></div>
                ) : (
                  submissions.map((s, i) => {
                    const st = statusOf(s.status);
                    return (
                      <div key={s.id} className="card p-5 animate-slide-up" style={{animationDelay:`${i * 60}ms`}}>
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
                            <p className="font-medium text-ink-900 text-xs">{fmtDateTime(s.submitted_at)}</p>
                          </div>
                          <div>
                            <p className="text-xs text-ink-500 mb-0.5">游玩视频</p>
                            {s.video_url ? (
                              <a href={s.video_url} target="_blank" rel="noopener noreferrer" className="text-neon-blue hover:underline text-xs">查看</a>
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
                            s.promotion_status ==='advanced'?'bg-emerald-50 text-emerald-700':'bg-red-50 text-red-600'
                          }`}>
                            <svg className="w-4 h-4 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                              {s.promotion_status ==='advanced'
                                ? <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z"/>
                                : <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M10 14l2-2m0 0l2-2m-2 2l-2-2m2 2l2 2m7-2a9 9 0 11-18 0 9 9 0 0118 0z"/>}
                            </svg>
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
                  <div className="card p-12 text-center text-ink-500">加载中...</div>
                ) : medals.length === 0 ? (
                  <div className="card p-12 text-center text-ink-500"><p>暂无勋章</p></div>
                ) : (
                  <>
                    <div className="flex items-center justify-between mb-4">
                      <h3 className="text-lg font-bold text-ink-900">勋章图鉴</h3>
                      <span className="text-sm text-ink-500">
                        已获得 <span className="text-neon-blue font-bold">{medals.filter(m => m.owned).length}</span> / {medals.length}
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
                            <span className="chip chip-warn">已获得</span>
                          ) : (
                            <span className="chip">未获得</span>
                          )}
                        </div>
                      ))}
                    </div>
                  </>
                )}
              </div>
            )}
          </>
        )}
      </div>

      <MedalModal medal={selectedMedal} onClose={() => setSelectedMedal(null)} />
    </div>
  );
}
