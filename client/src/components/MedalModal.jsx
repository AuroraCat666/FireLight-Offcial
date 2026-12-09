import {useState, useEffect} from'react';
import {useModalBehavior} from'../utils/useModal.js';
import {medals as medalsApi} from'../api';
import {useUI} from'../components/UIProvider.jsx';
import resolveImageUrl from'../utils/imageUrl.js';

export default function MedalModal({medal, onClose, onClaimed}) {
  const {toast} = useUI();
  const [owned, setOwned] = useState(medal ? !!medal.owned : false);
  const [claiming, setClaiming] = useState(false);
  useModalBehavior(!!medal, onClose);
  useEffect(() => {
    setOwned(medal ? !!medal.owned : false);
  }, [medal?.id]);
  if (!medal) return null;

  const handleClaim = async () => {
    if (claiming) return;
    setClaiming(true);
    try {
      await medalsApi.claim(medal.id);
      setOwned(true);
      toast.success(`已领取「${medal.name}」勋章！`);
      if (onClaimed) onClaimed();
      window.dispatchEvent(new Event('firelight_unread_refresh'));
    } catch (err) {
      toast.error(err.response?.data?.error ||'领取失败');
    } finally {
      setClaiming(false);
    }
  };

  const isOwned = owned;

  return (
    <div className="fixed inset-0 z-[140] bg-ink-900/45 backdrop-blur-md flex items-center justify-center p-4 animate-fade-in" onClick={onClose}>
      <div className="glass rounded-2xl p-6 w-full max-w-sm animate-modal-pop text-center" onClick={e => e.stopPropagation()}>
        <div className="flex items-center justify-end mb-2">
          <button onClick={onClose} className="p-2 rounded-lg text-ink-400 hover:text-ink-700 hover:bg-ink-100 transition-colors" aria-label="关闭">
            <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" /></svg>
          </button>
        </div>

        <div className={`w-28 h-28 mx-auto mb-4 rounded-2xl flex items-center justify-center ${isOwned ? 'bg-gradient-to-br from-amber-100 to-orange-100 ring-2 ring-amber-300/60 shadow-[0_12px_28px_-10px_rgba(245,158,11,0.6)]' : 'bg-ink-100 ring-2 ring-ink-200'}`}>
          {medal.image ? (
            <img
              src={resolveImageUrl(medal.image)}
              alt={medal.name}
              className={`w-24 h-24 rounded-xl object-cover ${isOwned ? '' : 'grayscale opacity-50'}`}
            />
          ) : (
            <span className={`text-7xl ${isOwned ? '' : 'grayscale opacity-50'}`}>{medal.icon || '🎖️'}</span>
          )}
        </div>

        <h3 className={`text-xl font-bold mb-1 ${isOwned ? 'text-ink-900' : 'text-ink-500'}`}>{medal.name}</h3>
        <span className={`chip mb-4 ${isOwned ? 'chip-warn' : ''}`}>
          {isOwned ? '已获得' : '未获得'}
        </span>

        {medal.description && (
          <div className="mb-4 px-4 py-3 rounded-xl bg-ink-50/70 border border-ink-200/50 text-left">
            <p className="text-xs text-ink-500 mb-1">勋章介绍</p>
            <p className="text-sm text-ink-700 leading-relaxed">{medal.description}</p>
          </div>
        )}

        {medal.how_to_get && (
          <div className="px-4 py-3 rounded-xl bg-neon-blue/5 border border-neon-blue/15 text-left">
            <p className="text-xs text-ink-500 mb-1">获取方式</p>
            <p className="text-sm text-ink-700 leading-relaxed">{medal.how_to_get}</p>
          </div>
        )}

        {!isOwned && medal.claimable === 1 && (
          <button
            onClick={handleClaim}
            disabled={claiming}
            className="mt-5 w-full px-4 py-2.5 rounded-xl font-medium bg-gradient-to-r from-amber-400 to-orange-400 text-white shadow-[0_8px_20px_-8px_rgba(245,158,11,0.6)] hover:brightness-105 disabled:opacity-50 disabled:cursor-not-allowed transition-all"
          >
            {claiming ? '领取中...' : '立即领取'}
          </button>
        )}

        <button onClick={onClose} className={`btn-ghost w-full ${!isOwned && medal.claimable === 1 ? 'mt-2' : 'mt-5'}`}>知道了</button>
      </div>
    </div>
  );
}
