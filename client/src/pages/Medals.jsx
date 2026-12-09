import {useEffect, useState} from'react';
import {medals as medalsApi} from'../api';
import {useUI} from'../components/UIProvider.jsx';
import resolveImageUrl from'../utils/imageUrl.js';
import MedalModal from'../components/MedalModal.jsx';

export default function Medals() {
  const {toast} = useUI();
  const [medals, setMedals] = useState([]);
  const [loading, setLoading] = useState(true);
  const [nickname, setNickname] = useState('');
  const [selected, setSelected] = useState(null);

  useEffect(() => {
    let u = null;
    try { u = JSON.parse(localStorage.getItem('firelight_user') || 'null'); } catch {}
    if (u) setNickname(u.nickname || '');
    medalsApi.mine().then(({data}) => {
      setMedals(data.medals || []);
    }).catch((err) => {
      toast.error(err.response?.data?.error || '加载勋章失败');
    }).finally(() => setLoading(false));
  }, []);

  const ownedCount = medals.filter(m => m.owned).length;

  const load = () => {
    medalsApi.mine().then(({data}) => {
      setMedals(data.medals || []);
    }).catch((err) => {
      toast.error(err.response?.data?.error || '加载勋章失败');
    });
  };

  const handleClaimed = () => {
    load();
  };

  return (
    <div className="w-full max-w-6xl mx-auto px-4 sm:px-6 relative z-10 animate-fade-in">
      {/* Hero：左标题右统计 */}
      <div className="panel relative overflow-hidden p-6 sm:p-8 mb-6 animate-pop-in">
        <div className="absolute -top-20 -right-20 w-56 h-56 rounded-full bg-gradient-to-br from-accent-strong/20 via-accent-deep/10 to-accent-pink/20 blur-2xl pointer-events-none" />
        <div className="relative flex flex-col sm:flex-row sm:items-center justify-between gap-5">
          <div>
            <p className="eyebrow mb-2">勋章图鉴</p>
            <h1 className="text-2xl sm:text-3xl font-bold text-ink-900">我的勋章</h1>
            {nickname && <p className="text-sm text-ink-500 mt-1">{nickname} 的勋章图鉴</p>}
          </div>
          {!loading && medals.length > 0 && (
            <div className="flex items-center gap-3">
              <div className="glass rounded-2xl px-5 py-3 text-center min-w-[76px]">
                <p className="text-2xl font-bold text-accent-deep">{ownedCount}</p>
                <p className="text-xs text-ink-500 mt-0.5">已获得</p>
              </div>
              <div className="glass rounded-2xl px-5 py-3 text-center min-w-[76px]">
                <p className="text-2xl font-bold text-ink-900">{medals.length}</p>
                <p className="text-xs text-ink-500 mt-0.5">勋章总数</p>
              </div>
            </div>
          )}
        </div>
        {!loading && medals.length > 0 && (
          <div className="relative mt-5 h-2 rounded-full bg-ink-100/80 overflow-hidden">
            <div
              className="h-full rounded-full bg-gradient-to-r from-accent-strong via-accent-soft to-accent-pink"
              style={{width: `${Math.round((ownedCount / medals.length) * 100)}%`}}
            />
          </div>
        )}
      </div>

      {loading ? (
        <div className="panel p-12 text-center text-ink-500">加载中...</div>
      ) : medals.length === 0 ? (
        <div className="panel p-12 text-center text-ink-500">
          <svg className="w-12 h-12 mx-auto mb-2 text-ink-300" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z" /></svg>
          <p>暂无勋章</p>
        </div>
      ) : (
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-4">
          {medals.map((m, i) => (
            <div
              key={m.id}
              onClick={() => setSelected(m)}
              className={`medal-card p-5 flex flex-col items-center text-center animate-pop-in cursor-pointer ${m.owned ? 'ring-2 ring-amber-300/70' : ''}`}
              style={{animationDelay: `${i * 40}ms`}}
            >
              <div className={`w-16 h-16 rounded-2xl flex items-center justify-center text-4xl mb-3 ${m.owned ? 'bg-gradient-to-br from-amber-100 to-orange-100 ring-2 ring-amber-300/60 shadow-[0_8px_20px_-8px_rgba(245,158,11,0.5)]' : 'bg-ink-100 ring-2 ring-ink-200 grayscale opacity-60'}`}>
                {m.image ? (
                  <img
                    src={resolveImageUrl(m.image)}
                    alt={m.name}
                    className={`w-14 h-14 rounded-2xl object-cover ${m.owned ? '' : 'grayscale opacity-60'}`}
                  />
                ) : (
                  <span className={m.owned ? '' : 'grayscale opacity-60'}>{m.icon || '🎖️'}</span>
                )}
              </div>
              <p className={`text-sm font-medium mb-1 ${m.owned ? 'text-ink-900' : 'text-ink-400'}`}>{m.name}</p>
              <p className={`text-xs leading-relaxed mb-2 ${m.owned ? 'text-ink-500' : 'text-ink-400/70'}`}>{m.description}</p>
              {m.owned ? (
                <span className="chip chip-warn mt-auto">已获得</span>
              ) : (
                <span className="chip chip-glass mt-auto">未获得</span>
              )}
            </div>
          ))}
        </div>
      )}

      {!loading && medals.length > 0 && (
        <div className="mt-8 px-6 py-6 rounded-2xl border-2 border-dashed border-accent-strong/25 bg-gradient-to-r from-accent-strong/5 via-accent-deep/5 to-accent-pink/5 text-center animate-fade-in">
          <span className="text-2xl align-middle mr-2">✨</span>
          <span className="text-sm sm:text-base text-ink-500">更多勋章正在来的路上~</span>
        </div>
      )}

      <MedalModal medal={selected} onClose={() => setSelected(null)} onClaimed={handleClaimed} />
    </div>
  );
}
