import {useEffect, useState} from'react';
import {Link} from'react-router-dom';
import {stats as statsApi, admin as adminApi} from'../api';
import resolveImageUrl from'../utils/imageUrl.js';
import Icon from'../components/Icon.jsx';

export default function AdminDashboard() {
 const [overview, setOverview] = useState(null);
 const [recent, setRecent] = useState([]);
 const [loading, setLoading] = useState(true);

 useEffect(() => {
 Promise.all([
 statsApi.overview(),
 adminApi.submissions({status:'pending'}),
 ]).then(([ovRes, subRes]) => {
 setOverview(ovRes.data);
 setRecent(subRes.data.submissions.slice(0, 5));
}).finally(() => setLoading(false));
}, []);

 if (loading || !overview) return <div className="text-center py-20 text-ink-500">加载中...</div>;

 const fmtScores = (s) => {
 if (Array.isArray(s.self_reported_scores)) return s.self_reported_scores.join('/');
 if (s.self_reported_scores) {
 try {return JSON.parse(s.self_reported_scores).join('/');} catch {return s.self_reported_scores;}
}
 return s.self_reported_score ||'-';
};

const cards = [
  {label:'注册用户', value: overview.totalUsers, color:'from-neon-blue to-neon-cyan', icon:'user'},
  {label:'赛事总数', value: overview.totalTournaments, color:'from-neon-indigo to-neon-blue', icon:'trophy'},
  {label:'赛次总数', value: overview.totalRounds, color:'from-neon-cyan to-neon-indigo', icon:'layers'},
  {label:'提交总数', value: overview.totalSubmissions, color:'from-neon-blue to-neon-indigo', icon:'upload'},
  ];

 return (
 <div className="animate-fade-in">
 <h1 className="text-2xl font-bold mb-6 text-ink-900">仪表盘</h1>

 {/* Stat cards */}
 <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 mb-8">
 {cards.map((c, i) => (
<div key={i} className="card p-5 animate-slide-up"style={{animationDelay:`${i * 60}ms`}}>
  <div className={`w-10 h-10 rounded-xl bg-gradient-to-br ${c.color} flex items-center justify-center shadow-[0_4px_12px_-4px_rgba(0,0,0,0.6)] mb-3`}>
  <Icon name={c.icon} className="w-5 h-5 text-white" strokeWidth={1.8} />
  </div>
  <p className="text-2xl font-bold text-ink-900">{c.value}</p>
  <p className="text-sm text-ink-500">{c.label}</p>
  </div>
))}
 </div>

 {/* Submission status overview */}
 <div className="grid grid-cols-1 lg:grid-cols-3 gap-4 mb-8">
 <div className="card p-5">
 <div className="flex items-center justify-between mb-2">
 <span className="text-sm text-ink-500">待审核</span>
 <span className="w-2 h-2 rounded-full bg-amber-400"></span>
 </div>
 <p className="text-2xl font-bold text-amber-600">{overview.pendingCount}</p>
 </div>
 <div className="card p-5">
 <div className="flex items-center justify-between mb-2">
 <span className="text-sm text-ink-500">已通过</span>
 <span className="w-2 h-2 rounded-full bg-emerald-400"></span>
 </div>
 <p className="text-2xl font-bold text-emerald-600">{overview.approvedCount}</p>
 </div>
 <div className="card p-5">
 <div className="flex items-center justify-between mb-2">
 <span className="text-sm text-ink-500">已驳回</span>
 <span className="w-2 h-2 rounded-full bg-red-400"></span>
 </div>
 <p className="text-2xl font-bold text-red-600">{overview.rejectedCount}</p>
 </div>
 </div>

 {/* Recent pending submissions */}
 <div className="card p-6">
 <div className="flex items-center justify-between mb-4">
 <h2 className="font-bold text-ink-900">最新待审核提交</h2>
 <Link to="/admin/review"className="text-sm text-neon-blue hover:underline">查看全部</Link>
 </div>
 {recent.length === 0 ? (
 <p className="text-sm text-ink-500 py-8 text-center">暂无待审核提交</p>
) : (
 <div className="space-y-3">
 {recent.map(s => {
 const imgs = Array.isArray(s.score_image_urls) ? s.score_image_urls : [];
 return (
 <div key={s.id} className="flex items-center gap-3 py-2 border-b border-ink-100 last:border-0">
 <img src={resolveImageUrl(imgs[0])} alt=""className="w-10 h-10 rounded-lg object-cover"/>
 <div className="flex-1 min-w-0">
 <p className="text-sm font-medium text-ink-900"><Link to={`/user/${s.user_id}`} className="hover:text-neon-blue transition-colors">{s.user_nickname}</Link></p>
 <p className="text-xs text-ink-500">{s.tournament_name} / {s.round_name}</p>
 </div>
 <span className="text-xs text-ink-500">{fmtScores(s)}</span>
 </div>
);
})}
 </div>
)}
 </div>
 </div>
);
}
