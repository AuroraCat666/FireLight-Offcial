import {useEffect, useState} from'react';
import {useParams, Link, useNavigate} from'react-router-dom';
import {likes as likesApi} from'../api';
import {useUI} from'../components/UIProvider.jsx';
import Icon from'../components/Icon.jsx';
import UserProfileView from'../components/UserProfileView.jsx';

export default function PublicProfile() {
  const {id} = useParams();
  const navigate = useNavigate();
  const {toast} = useUI();
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [liking, setLiking] = useState(false);
  const [likedCount, setLikedCount] = useState(null);

  useEffect(() => {
    setLoading(true);
    setLoadError('');
    likesApi.user(id)
      .then(({data}) => setData(data))
      .catch((err) => setLoadError(err.response?.data?.error || '加载失败'))
      .finally(() => setLoading(false));
  }, [id]);

  const me = (() => {
    try { return JSON.parse(localStorage.getItem('firelight_user') || 'null'); } catch { return null; }
  })();

  const isSelf = me && String(me.id) === String(id);
  const remaining = data ? Math.max(0, data.daily_limit - data.my_today_likes) : 0;

  const handleLike = async () => {
    if (!me) {
      navigate('/login');
      return;
    }
    if (liking) return;
    setLiking(true);
    try {
      const {data: res} = await likesApi.give(id);
      setLikedCount(res.received);
      setData(d => ({...d, received_likes: res.received, my_today_likes: res.today_count}));
    } catch (err) {
      toast.error(err.response?.data?.error ||'点赞失败');
    } finally {
      setLiking(false);
    }
  };

  if (loading) {
    return (
      <div className="w-full max-w-6xl mx-auto px-4 sm:px-6 relative z-10 py-20 text-center text-ink-500">
        <div className="w-8 h-8 border-2 border-accent-strong border-t-transparent rounded-full animate-spin mx-auto mb-3"/>
        加载中...
      </div>
    );
  }

  if (loadError || !data) {
    return (
      <div className="w-full max-w-6xl mx-auto px-4 sm:px-6 relative z-10 py-20 text-center">
        <div className="panel max-w-md mx-auto p-10 animate-pop-in">
          <Icon name="warning" className="w-12 h-12 mx-auto mb-3 text-ink-300" strokeWidth={1.5} />
          <p className="text-ink-500 mb-5">{loadError ||'用户不存在'}</p>
          <Link to="/" className="btn-primary">返回首页</Link>
        </div>
      </div>
    );
  }

  const u = data.user;

  const likeExtra = (
    <>
      <div className="mt-6 flex items-center justify-center gap-3">
        <span className="chip">
          <Icon name="check" className="w-3.5 h-3.5" />今日已赞 {data.my_today_likes ?? 0}
        </span>
        <span className="chip chip-accent">
          <Icon name="zap" className="w-3.5 h-3.5" />今日剩余 {remaining}
        </span>
      </div>
      {isSelf ? (
        <p className="mt-3 text-sm text-ink-400">这是你自己的个人中心，不能给自己点赞</p>
      ) : (
    <button
      type="button"
      onClick={handleLike}
      disabled={liking || remaining <= 0}
      className={`mt-6 px-8 py-3 rounded-xl font-medium transition-all inline-flex items-center gap-2 ${
        remaining > 0
          ? 'btn-primary text-base'
          : 'bg-ink-100 text-ink-400 cursor-not-allowed'
      }`}
    >
        <Icon name="check" className="w-5 h-5" strokeWidth={2.5} />
        {me ? (liking ? '点赞中...' : remaining > 0 ? `点赞（今日剩 ${remaining}）` : '今日已点满') : '登录后点赞'}
      </button>
      )}
    </>
  );

  return (
    <div className="w-full max-w-6xl mx-auto px-4 sm:px-6 relative z-10 animate-fade-in">
      {/* 详情区：UserProfileView 自带头部名片（头像/昵称/统计/Tab），此处只挂点赞区 */}
      <UserProfileView user={u} headerExtra={likeExtra} likedCount={likedCount} />
    </div>
  );
}
