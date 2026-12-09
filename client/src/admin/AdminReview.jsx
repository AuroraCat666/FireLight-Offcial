import {useEffect, useState} from 'react';
import {Link} from 'react-router-dom';
import {admin as adminApi} from '../api';
import {useUI} from '../components/UIProvider.jsx';
import resolveImageUrl from '../utils/imageUrl.js';

export default function AdminReview() {
  const {toast} = useUI();
  const [view, setView] = useState('tournaments'); // 'tournaments' | 'list' | 'detail'
  const [tournaments, setTournaments] = useState([]);
  const [selectedTournament, setSelectedTournament] = useState(null);
  const [submissions, setSubmissions] = useState([]);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState('pending');
  const [selected, setSelected] = useState(null);
  const [verifiedScore, setVerifiedScore] = useState('');
  const [verifiedSongScores, setVerifiedSongScores] = useState([]);
  const [roundSongs, setRoundSongs] = useState([]);
  const [rejectReason, setRejectReason] = useState('');
  const [reviewMode, setReviewMode] = useState(null);
  const [reviewing, setReviewing] = useState(false);
  const [imageIdx, setImageIdx] = useState(0);

  useEffect(() => {
    setLoading(true);
    adminApi.tournamentsWithPending().then(({data}) => {
      setTournaments(data.tournaments || []);
      setLoading(false);
    });
  }, []);

  const loadSubmissions = (status, tournamentId) => {
    setLoading(true);
    adminApi.submissions({status, tournament_id: tournamentId}).then(({data}) => {
      setSubmissions(data?.submissions || []);
      setLoading(false);
    });
  };

  const selectTournament = (t) => {
    setSelectedTournament(t);
    setView('list');
    setFilter('pending');
    loadSubmissions('pending', t.id);
  };

  useEffect(() => {
    if (view === 'list' && selectedTournament) {
      loadSubmissions(filter, selectedTournament.id);
    }
  }, [filter]);

  const fmtScores = (s) => {
    if (Array.isArray(s.self_reported_scores)) return s.self_reported_scores.join('/');
    if (s.self_reported_scores) {
      try {return JSON.parse(s.self_reported_scores).join('/');} catch {return s.self_reported_scores;}
    }
    return s.self_reported_score || '-';
  };

  const openDetail = (s) => {
    setSelected(s);
    setReviewMode(null);
    setImageIdx(0);

    // 根据赛次的图片数量（= 歌曲数量）初始化输入框
    const songCount = s.round_image_count || 1;
    setRoundSongs(Array.from({length: songCount}, (_, i) => ({title: `歌曲 ${i + 1}`})));

    // 如果有已保存的确认分数，尝试拆分为每首歌的分数
    if (s.admin_verified_score) {
      const total = s.admin_verified_score;
      setVerifiedScore(String(total));
      // 尝试解析已有的分数（如果之前是数组格式）
      let songScores = [];
      try {
        if (s.verified_song_scores) {
          const parsed = JSON.parse(s.verified_song_scores);
          if (Array.isArray(parsed) && parsed.length === songCount) {
            songScores = parsed;
          }
        }
      } catch {}

      if (songScores.length === songCount) {
        setVerifiedSongScores(songScores);
      } else {
        // 初始化空数组
        setVerifiedSongScores(new Array(songCount).fill(''));
      }
    } else {
      // 没有已保存分数，初始化空数组
      setVerifiedSongScores(new Array(songCount).fill(''));
      setVerifiedScore('');
    }

    setRejectReason(s.reject_reason || '');
    setView('detail');
  };

  const doReview = async () => {
    if (!selected) return;
    let finalScore = '';
    if (reviewMode === 'approve') {
      const songCount = selected.round_image_count || 1;
      if (songCount > 1) {
        // Multi-song round: validate each song score
        const validScores = verifiedSongScores.map(s => String(s || '').trim()).filter(s => s !== '');
        if (validScores.length !== songCount) {
          toast.error(`请输入所有 ${songCount} 首歌的确认分数`);
          return;
        }
        // Validate each score is a valid number
        for (let i = 0; i < verifiedSongScores.length; i++) {
          const score = String(verifiedSongScores[i] || '').trim();
          const num = Number(score);
          if (isNaN(num) || !/^\d+(\.\d+)?$/.test(score)) {
            toast.error(`第 ${i + 1} 首歌的分数格式无效`);
            return;
          }
          if (!(num >= 0 && num <= 1000000)) {
            toast.error(`第 ${i + 1} 首歌的分数必须在 0 - 1,000,000 之间（含边界）`);
            return;
          }
        }
        // Calculate total
        finalScore = String(verifiedSongScores.reduce((sum, s) => sum + (Number(String(s || '').trim()) || 0), 0));
      } else {
        // Single song round: validate simple score
        if (!verifiedScore || !verifiedScore.trim()) {toast.error('请输入确认分数'); return;}
        const num = Number(verifiedScore.trim());
        if (isNaN(num) || !/^\d+(\.\d+)?$/.test(verifiedScore.trim())) {toast.error('确认分数必须是数字'); return;}
        if (!(num >= 0 && num <= 1000000)) {toast.error('确认分数必须在 0 - 1,000,000 之间（含边界）'); return;}
        finalScore = verifiedScore.trim();
      }
    }
    if (reviewMode === 'reject' && !rejectReason) {toast.error('请填写驳回理由'); return;}
    setReviewing(true);
    try {
      await adminApi.review(selected.id, {
        status: reviewMode === 'approve' ? 'approved' : 'rejected',
        admin_verified_score: reviewMode === 'approve' ? finalScore : null,
        reject_reason: reviewMode === 'reject' ? rejectReason : null,
      });
      toast.success(reviewMode === 'approve' ? '已通过' : '已驳回');
      loadSubmissions(filter, selectedTournament.id);
      setView('list');
      setSelected(null);
    } catch (err) {
      toast.error(err.response?.data?.error || '操作失败');
    } finally {
      setReviewing(false);
    }
  };

  const filterTabs = [
    {key: 'pending', label: '待审核'},
    {key: 'approved', label: '已通过'},
    {key: 'rejected', label: '已驳回'},
  ];

  // ---- Tournament selection view ----
  if (view === 'tournaments') {
    return (
      <div className="animate-fade-in">
        <h1 className="text-2xl font-bold mb-6 text-ink-900">审核管理</h1>
        <p className="text-sm text-ink-500 mb-4">选择一个比赛查看待审核的提交记录</p>

        {loading ? (
          <div className="text-center py-20 text-ink-500">加载中...</div>
        ) : tournaments.length === 0 ? (
          <div className="card p-12 text-center text-ink-500">暂无比赛数据</div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {tournaments.map((t, i) => (
              <button
                key={t.id}
                onClick={() => selectTournament(t)}
                className="card p-5 text-left transition-all hover:shadow-md hover:ring-2 hover:ring-neon-blue/30 animate-slide-up"
                style={{animationDelay: `${i * 60}ms`}}
              >
                <div className="aspect-[16/9] rounded-xl bg-gradient-to-br from-neon-blue/10 via-neon-indigo/5 to-ink-100 flex items-center justify-center mb-3 overflow-hidden relative">
                  {t.cover_image ? (
                    <img src={resolveImageUrl(t.cover_image)} alt={t.name} className="w-full h-full object-cover"/>
                  ) : (
                    <div className="text-5xl font-bold text-neon-blue/20">{t.name[0]}</div>
                  )}
                  <span className={`absolute top-2 left-2 px-2 py-0.5 rounded-full text-xs font-medium ${
                    t.visibility === 'visible'
                    ? 'bg-emerald-100 text-emerald-700'
                    : 'bg-amber-100 text-amber-700'
                  }`}>
                    {t.visibility === 'visible' ? '公开' : '隐藏'}
                  </span>
                  {t.pending_count > 0 && (
                    <span className="absolute top-2 right-2 min-w-[1.5rem] h-6 px-1.5 rounded-full bg-red-500 text-white text-xs font-bold flex items-center justify-center">
                      {t.pending_count}
                    </span>
                  )}
                </div>
                <h3 className="font-bold text-ink-900 text-sm mb-1">{t.name}</h3>
                <p className="text-xs text-ink-500">{t.game_title}</p>
                <p className="text-xs text-ink-500 mt-1">{t.start_date} ~ {t.end_date}</p>
                {t.pending_count > 0 && (
                  <p className="text-xs text-red-600 mt-1 font-medium">{t.pending_count} 条待审核</p>
                )}
              </button>
            ))}
          </div>
        )}
      </div>
    );
  }

  // ---- List view ----
  if (view === 'list') {
    return (
      <div className="animate-fade-in">
        <div className="flex items-center gap-3 mb-6">
          <button
            onClick={() => setView('tournaments')}
            className="text-sm text-ink-500 hover:text-neon-blue"
          >
            ← 返回比赛列表
          </button>
        </div>
        <h1 className="text-2xl font-bold mb-1 text-ink-900">{selectedTournament.name}</h1>
        <p className="text-sm text-ink-500 mb-4">选择提交记录查看详情并进行审核</p>

        <div className="flex gap-2 mb-4">
          {filterTabs.map(tab => (
            <button
              key={tab.key}
              onClick={() => setFilter(tab.key)}
              className={`px-4 py-2 rounded-xl text-sm font-medium transition-all ${
                filter === tab.key
                ? 'bg-gradient-to-r from-neon-blue to-neon-indigo text-white'
                : 'bg-white border border-ink-200 text-ink-700 hover:border-neon-blue/30'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <div className="space-y-2 max-h-[calc(100vh-220px)] overflow-y-auto">
          {loading ? (
            <div className="text-center py-8 text-ink-500">加载中...</div>
          ) : submissions.length === 0 ? (
            <div className="card p-8 text-center text-ink-500">暂无记录</div>
          ) : (
            submissions.map(s => {
              const imgs = Array.isArray(s.score_image_urls) ? s.score_image_urls : [];
              return (
                <button
                  key={s.id}
                  onClick={() => openDetail(s)}
                  className={`card p-3 w-full text-left flex items-center gap-3 transition-all hover:shadow-md ${
                    s.status === 'pending' ? 'border-l-4 border-l-amber-400' : ''
                  }`}
                >
                  <img src={resolveImageUrl(imgs[0])} alt="" className="w-12 h-12 rounded-lg object-cover shrink-0"/>
                  <div className="flex-1 min-w-0">
                    <p className="text-sm font-medium text-ink-900 truncate"><Link to={`/user/${s.user_id}`} className="hover:text-neon-blue transition-colors">{s.user_nickname}</Link></p>
                    <p className="text-xs text-ink-500 truncate">{s.round_name}</p>
                    <p className="text-xs text-ink-500">{imgs.length} 张图</p>
                  </div>
                  <span className="text-xs text-ink-500 shrink-0">{fmtScores(s)}</span>
                  {s.status === 'pending' && (
                    <span className="px-2 py-0.5 rounded-full text-xs bg-amber-100 text-amber-700 shrink-0">待审核</span>
                  )}
                </button>
              );
            })
          )}
        </div>
      </div>
    );
  }

  // ---- Detail view ----
  if (!selected) return null;
  const imgs = Array.isArray(selected.score_image_urls) ? selected.score_image_urls : [];

  return (
    <div className="animate-fade-in">
      <div className="flex items-center gap-3 mb-6">
        <button
          onClick={() => setView('list')}
          className="text-sm text-ink-500 hover:text-neon-blue"
        >
          ← 返回提交列表
        </button>
      </div>
      <h1 className="text-2xl font-bold mb-1 text-ink-900">审核详情</h1>
      <p className="text-sm text-ink-500 mb-6">{selectedTournament.name} / {selected.round_name}</p>

      <div className="card p-6 animate-fade-in">
        {/* Images */}
        <div className="mb-4">
          <a href={resolveImageUrl(imgs[imageIdx])} target="_blank" rel="noreferrer">
            <img
              src={resolveImageUrl(imgs[imageIdx])}
              alt={`score-${imageIdx}`}
              className="w-full max-h-64 sm:max-h-96 object-contain rounded-xl bg-ink-50"
            />
          </a>
          {imgs.length > 1 && (
            <div className="flex gap-2 mt-2 justify-center">
              {imgs.map((url, i) => (
                <button
                  key={i}
                  onClick={() => setImageIdx(i)}
                  className={`w-12 h-12 rounded-lg overflow-hidden border-2 transition-all ${
                    imageIdx === i ? 'border-neon-blue' : 'border-transparent opacity-60'
                  }`}
                >
                  <img src={resolveImageUrl(url)} alt={`thumb-${i}`} className="w-full h-full object-cover"/>
                </button>
              ))}
            </div>
          )}
          <p className="text-xs text-ink-500 mt-1 text-center">第 {imageIdx + 1} / {imgs.length} 张 · 点击查看大图</p>
        </div>

        {/* Info */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 mb-4">
          <div className="px-3 py-2 rounded-lg bg-ink-50">
            <p className="text-xs text-ink-500">用户</p>
            <p className="text-sm font-medium text-ink-900"><Link to={`/user/${selected.user_id}`} className="hover:text-neon-blue transition-colors">{selected.user_nickname}</Link></p>
            <p className="text-xs text-ink-500">{selected.user_email}</p>
          </div>
          <div className="px-3 py-2 rounded-lg bg-ink-50">
            <p className="text-xs text-ink-500">赛次</p>
            <p className="text-sm font-medium text-ink-900">{selected.tournament_name}</p>
            <p className="text-xs text-ink-500">{selected.round_name}（需 {selected.round_image_count} 张图）</p>
          </div>
          <div className="px-3 py-2 rounded-lg bg-ink-50">
            <p className="text-xs text-ink-500">自报分数</p>
            <p className="text-lg font-bold text-neon-blue">{fmtScores(selected)}</p>
          </div>
          <div className="px-3 py-2 rounded-lg bg-ink-50">
            <p className="text-xs text-ink-500">提交时间</p>
            <p className="text-sm text-ink-700">{selected.submitted_at}</p>
          </div>
        </div>

        {selected.video_url && (
          <a href={selected.video_url} target="_blank" rel="noreferrer" className="block px-3 py-2 rounded-lg bg-neon-blue/5 border border-neon-blue/10 text-sm text-neon-blue mb-4">
            查看游玩视频链接 →
          </a>
        )}

        {/* Current status */}
        {selected.status !== 'pending' && (
          <div className={`px-4 py-2 rounded-xl mb-4 text-sm ${
            selected.status === 'approved'
            ? 'bg-emerald-50 text-emerald-700'
            : 'bg-red-50 text-red-700'
          }`}>
            当前状态：{selected.status === 'approved' ? '已通过' : '已驳回'}
            {selected.admin_verified_score && ` | 确认分数：${selected.admin_verified_score}`}
            {selected.reject_reason && ` | 驳回理由：${selected.reject_reason}`}
          </div>
        )}

        {/* Review actions */}
        {selected.status === 'pending' && (
          <div className="space-y-3 pt-4 border-t border-ink-100">
            <div className="flex gap-2">
              <button
                onClick={() => setReviewMode('approve')}
                className={`flex-1 px-4 py-2.5 rounded-xl text-sm font-medium transition-all ${
                  reviewMode === 'approve'
                  ? 'bg-emerald-500 text-white shadow-lg shadow-emerald-500/25'
                  : 'bg-emerald-50 text-emerald-700 hover:bg-emerald-100'
                }`}
              >
                通过
              </button>
              <button
                onClick={() => setReviewMode('reject')}
                className={`flex-1 px-4 py-2.5 rounded-xl text-sm font-medium transition-all ${
                  reviewMode === 'reject'
                  ? 'bg-red-500 text-white shadow-lg shadow-red-500/25'
                  : 'bg-red-50 text-red-700 hover:bg-red-100'
                }`}
              >
                驳回
              </button>
            </div>

            {reviewMode === 'approve' && (
              <div className="animate-slide-up">
                {roundSongs.length > 0 ? (
                  <div className="space-y-3">
                    <label className="block text-sm font-medium text-ink-700">
                      确认分数 * <span className="text-xs text-ink-400 font-normal">（共 {roundSongs.length} 首歌，总分自动计算）</span>
                    </label>
                    {roundSongs.map((song, i) => (
                      <div key={song.id || i} className="flex items-center gap-3">
                        <div className="flex-1">
                          <div className="text-xs text-ink-500 mb-1 truncate">
                            {song.title || `歌曲 ${i + 1}`}
                            {song.artist && <span className="text-ink-400"> · {song.artist}</span>}
                            {song.difficulty && <span className="text-ink-400"> [{song.difficulty}]</span>}
                          </div>
                          <input
                            type="text"
                            inputMode="decimal"
                            className="input-field w-full"
                            placeholder={`输入第 ${i + 1} 首歌的分数`}
                            value={verifiedSongScores[i] || ''}
                            onChange={e => {
                              const newScores = [...verifiedSongScores];
                              newScores[i] = e.target.value;
                              setVerifiedSongScores(newScores);
                              // Auto-calculate total
                              const total = newScores.reduce((sum, s) => sum + (Number(String(s || '').trim()) || 0), 0);
                              setVerifiedScore(String(total));
                            }}
                          />
                        </div>
                      </div>
                    ))}
                    <div className="flex items-center justify-between px-3 py-2 rounded-lg bg-neon-blue/5 border border-neon-blue/10">
                      <span className="text-sm font-medium text-ink-700">自动计算总分</span>
                      <span className="text-lg font-bold text-neon-blue">{verifiedScore || '0'}</span>
                    </div>
                  </div>
                ) : (
                  <div>
                    <label className="block text-sm font-medium text-ink-700 mb-1">确认分数 *</label>
                    <input
                      className="input-field"
                      placeholder="输入最终确认分数"
                      value={verifiedScore}
                      onChange={e => setVerifiedScore(e.target.value)}
                    />
                  </div>
                )}
                <button onClick={doReview} disabled={reviewing} className="btn-primary w-full mt-2 bg-gradient-to-r from-emerald-500 to-emerald-600">
                  {reviewing ? '处理中...' : '确认通过并提交'}
                </button>
              </div>
            )}

            {reviewMode === 'reject' && (
              <div className="animate-slide-up">
                <label className="block text-sm font-medium text-ink-700 mb-1">驳回理由 *</label>
                <textarea
                  className="input-field"
                  rows={2}
                  placeholder="如：成绩截图模糊、分数与截图不符等"
                  value={rejectReason}
                  onChange={e => setRejectReason(e.target.value)}
                />
                <button onClick={doReview} disabled={reviewing} className="btn-danger w-full mt-2">
                  {reviewing ? '处理中...' : '确认驳回'}
                </button>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
