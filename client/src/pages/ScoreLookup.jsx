import {useRef, useState} from'react';
import {Link} from'react-router-dom';
import {registrations as regApi} from'../api';
import {useUI} from'../components/UIProvider.jsx';
import {fmtDateTime} from'../utils/date.js';
import {statusOf} from'../utils/status.js';
import Icon from'../components/Icon.jsx';
import GlassLayer from '../components/GlassLayer.jsx';

export default function ScoreLookup() {
 const {toast} = useUI();
 const [query, setQuery] = useState('');
 const searchInput = useRef(null);
 const [loading, setLoading] = useState(false);
 const [result, setResult] = useState(null);
 const [searched, setSearched] = useState(false);
 const [error, setError] = useState('');

 const handleSearch = async (e) => {
 e.preventDefault();
 if (loading || !query.trim()) return;
 setLoading(true);
 setSearched(true);
 setError('');
 setResult(null);
 try {
 const {data} = await regApi.lookup(query.trim());
 setResult(data);
} catch (err) {
 if (err.response?.status !== 404) {
  const message = err.response?.data?.error || '查询失败，请稍后重试';
  setError(message);
  toast.error(message);
 }
 setResult(null);
} finally {
 setLoading(false);
}
};

const formatScore = (score) => {
  if (!score || score ==='null'|| score ==='undefined') return'—';
  return score;
};

  const fmtScores = (raw) => {
  if (!raw) return'—';
  if (Array.isArray(raw)) return raw.join(',');
  try {
  const arr = JSON.parse(raw);
  return Array.isArray(arr) ? arr.join(',') : String(arr);
} catch {
  return String(raw);
}
};

 return (
 <div className="animate-fade-in flex flex-col items-center justify-center min-h-[calc(100vh-8rem)] px-4 py-8">
 <div className="w-full max-w-3xl">
 <div className="text-center mb-8">
 <h1 className="text-3xl font-bold text-ink-900 mb-2">成绩查询</h1>
 <p className="text-ink-500 text-sm">输入选手编号，查询所有赛次成绩</p>
 </div>

 <form onSubmit={handleSearch} className="search-scene flex items-center gap-2 mb-8">
 <GlassLayer className="glass-search flex items-center flex-1">
 <input
 ref={searchInput}
 type="search"
 aria-label="选手编号"
 className="input-field flex-1 text-center text-base tracking-wider"
 placeholder="如 FL0001"
 value={query}
 onChange={e => setQuery(e.target.value)}
 maxLength={10}
 />
 {query && (
  <button type="button" className="clear-search" aria-label="清除选手编号" onClick={() => {
   setQuery('');
   searchInput.current?.focus();
  }}>
   <Icon name="close" className="w-4 h-4" />
  </button>
 )}
 </GlassLayer>
 <button type="submit"disabled={loading || !query.trim()} className="btn-primary shrink-0">
 {loading ?'查询中...':'查询'}
 </button>
 </form>

 {loading && <div className="panel page-notice" role="status">正在查询成绩…</div>}
 {error && <div className="panel page-notice" role="alert">{error}</div>}
 {searched && !loading && !result && !error && (
<div className="panel py-14 flex flex-col items-center text-center text-ink-500">
  <Icon name="search" className="w-12 h-12 mx-auto mb-3 text-ink-300" strokeWidth={1.5} />
  <p className="text-sm font-medium">未找到该选手编号</p>
 <p className="text-xs mt-1">请检查编号是否正确</p>
 </div>
)}

 {result && (
 <div className="space-y-6">
 {/* Player info */}
 <div className="panel p-6">
 <div className="flex items-center gap-4">
 <div className="w-14 h-14 rounded-xl bg-accent/10 border border-accent/15 flex items-center justify-center text-accent-deep text-lg font-bold shrink-0">
 {result.player?.nickname?.[0]?.toUpperCase() ||'?'}
 </div>
 <div>
 <div className="flex items-center gap-2 flex-wrap">
 <Link to={`/user/${result.player?.id}`} className="text-lg font-bold text-ink-900 hover:text-accent-deep transition-colors">{result.player?.nickname ||'未知选手'}</Link>
 <span className="px-2 py-0.5 rounded-full bg-accent/15 text-accent-deep text-xs font-mono font-bold">{result.player_number}</span>
 </div>
 <p className="text-sm text-ink-500">{result.player?.email}</p>
 </div>
 </div>
 <div className="mt-4 pt-4 border-t border-ink-100">
 <p className="text-sm text-ink-700">
 <span className="text-ink-500">赛事：</span>
 <span className="font-medium">{result.tournament?.name}</span>
 </p>
 <p className="text-sm text-ink-500 mt-0.5">
 {result.tournament?.game_title} · {fmtDateTime(result.tournament?.start_date)} ~ {fmtDateTime(result.tournament?.end_date)}
 </p>
 </div>
 </div>

 {/* Results per round */}
 <div>
 <div className="flex items-end justify-between mb-4 flex-wrap gap-2">
  <div>
   <span className="eyebrow">Scores</span>
   <h3 className="mt-1.5 text-xl font-extrabold text-ink-900">赛次成绩</h3>
  </div>
  <span className="chip">共 {result.rounds.length} 轮</span>
 </div>
 {result.rounds.length === 0 ? (
 <div className="panel p-8 text-center text-ink-500 text-sm">
 该赛事暂无赛次成绩
 </div>
) : (
 <div className="space-y-3">
 {result.rounds.map((item, idx) => {
 const r = item.round;
 const sub = item.submission;
 const st = sub ? statusOf(sub.status) : null;
 return (
 <div key={r.id} className="panel p-5">
 <div className="flex items-center gap-3 mb-3">
 <span className="w-9 h-9 rounded-xl bg-gradient-to-br from-accent-strong to-accent-soft text-white text-sm font-bold flex items-center justify-center shrink-0">
 {idx + 1}
 </span>
 <div className="flex-1">
 <h4 className="font-medium text-ink-900">{r.name}</h4>
 <p className="text-xs text-ink-500">截止：{fmtDateTime(r.deadline)}</p>
 </div>
 </div>

 {sub ? (
 <div className="ml-11 space-y-2">
 <div className="flex items-center gap-2 flex-wrap">
 <span className="text-sm text-ink-500">自报分数：</span>
<span className="text-sm font-medium text-ink-900">
  {fmtScores(sub.self_reported_scores)}
  </span>
 </div>
 <div className="flex items-center gap-2 flex-wrap">
 <span className="text-sm text-ink-500">审核分数：</span>
 <span className="text-sm font-bold text-accent-deep">
 {formatScore(sub.admin_verified_score)}
 </span>
 </div>
 <div className="flex items-center gap-2">
<span className={`px-2 py-0.5 rounded text-xs font-medium ${st?.cls ||'chip'}`}>
  {st?.label ||'待审核'}
  </span>
 {sub.status ==='rejected'&& sub.reject_reason && (
 <span className="text-xs text-ink-500">原因：{sub.reject_reason}</span>
)}
 </div>
 <p className="text-xs text-ink-500">提交时间：{fmtDateTime(sub.submitted_at)}</p>
 </div>
) : (
 <div className="ml-11 text-sm text-ink-500">暂无提交</div>
)}
 </div>
);
})}
 </div>
)}
 </div>
 </div>
)}
 </div>
 </div>
);
}
