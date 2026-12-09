import {useEffect, useState} from 'react';
import {Link} from 'react-router-dom';
import {stats as statsApi} from '../api';
import {useUI} from '../components/UIProvider.jsx';
import {fmtDate, fmtDateTime} from '../utils/date.js';
import resolveImageUrl from '../utils/imageUrl.js';
import {useModalBehavior} from '../utils/useModal.js';

export default function AdminStats() {
  const {toast, confirm} = useUI();
  const [isRoot, setIsRoot] = useState(false);
  const [tournaments, setTournaments] = useState([]);
  const [selectedTournament, setSelectedTournament] = useState(null);
  const [rounds, setRounds] = useState([]);
  const [selectedRound, setSelectedRound] = useState(null);
  const [rankings, setRankings] = useState([]);
  const [loading, setLoading] = useState(true);
  const [loadingRankings, setLoadingRankings] = useState(false);
  const [editingScore, setEditingScore] = useState(null);
  const [editScoreVal, setEditScoreVal] = useState('');
  const [historyModal, setHistoryModal] = useState(null);
  const [historyData, setHistoryData] = useState([]);
  const [historyLoading, setHistoryLoading] = useState(false);
  useModalBehavior(!!historyModal, () => setHistoryModal(null));

  useEffect(() => {
    let user = null;
    try { user = JSON.parse(localStorage.getItem('firelight_user') || '{}'); } catch {}
    setIsRoot(!!(user.is_root === 1 || (user.role === 'admin' && user.is_root)));
  }, []);

  useEffect(() => {
    statsApi.tournaments().then(({data}) => {
      setTournaments(data.tournaments || []);
    }).catch(() => {}).finally(() => setLoading(false));
  }, []);

  const selectTournament = async (t) => {
    setSelectedTournament(t);
    setSelectedRound(null);
    setRankings([]);
    setLoadingRankings(true);
    try {
      const {data} = await statsApi.rounds(t.id);
      setRounds(data.rounds || []);
    } finally {
      setLoadingRankings(false);
    }
  };

  const selectRound = async (r) => {
    setSelectedRound(r);
    setLoadingRankings(true);
    try {
      const {data} = await statsApi.rankings(r.id);
      setRankings(data.rankings || []);
    } finally {
      setLoadingRankings(false);
    }
  };

  const fmtScores = (scores) => {
    if (!scores) return [];
    if (Array.isArray(scores)) return scores;
    try {return JSON.parse(scores);} catch {return [];}
  };

  const handleEditScore = (row) => {
    setEditingScore(row.submission_id);
    // Initialize with song scores (verified > self-reported)
    const songScores = row.result_scores?.length > 0 ? row.result_scores : row.self_reported_scores;
    setEditScoreVal(songScores.join(' / ') || '');
  };

  const handleSaveScore = async (submissionId) => {
    if (!editScoreVal.trim()) {toast.error('请输入分数'); return;}
    // Parse score string like "980000 / 995000"
    const rawScores = editScoreVal.trim().split(/\s*\/\s*/).map(s => s.trim()).filter(Boolean);
    const scores = rawScores.map(s => Number(s));
    if (scores.some(isNaN)) {toast.error('分数格式不正确'); return;}
    if (scores.some(s => !(s >= 0 && s <= 1000000))) {toast.error('每首歌分数必须在 0 - 1,000,000 之间（含边界）'); return;}
    const total = scores.reduce((a, b) => a + b, 0);
    try {
      await statsApi.updateScore(submissionId, total, scores);
      toast.success('分数已更新');
      setEditingScore(null);
      if (selectedRound) await selectRound(selectedRound);
    } catch (err) {
      toast.error(err.response?.data?.error || '更新失败');
    }
  };

  const handleCancel = async (row) => {
    const ok = await confirm({
      title: '取消成绩',
      message: `确认取消「${row.nickname}」的成绩？此操作会将其排除在排名之外。`,
      danger: true,
      confirmText: '确认取消',
    });
    if (!ok) return;
    try {
      await statsApi.cancelSubmission(row.submission_id);
      toast.success('成绩已取消');
      if (selectedRound) await selectRound(selectedRound);
    } catch (err) {
      toast.error(err.response?.data?.error || '操作失败');
    }
  };

  const handleRestore = async (row) => {
    try {
      await statsApi.restoreSubmission(row.submission_id);
      toast.success('成绩已恢复');
      if (selectedRound) await selectRound(selectedRound);
    } catch (err) {
      toast.error(err.response?.data?.error || '操作失败');
    }
  };

  const handleSettle = async () => {
    if (!selectedRound) return;
    const ok = await confirm({
      title: '结算赛次',
      message: `确认结算「${selectedRound.name}」？\n\n按${getAdvanceModeLabel(selectedRound.advance_mode)}：${selectedRound.advance_value}${getAdvanceUnit(selectedRound.advance_mode)}\n\n结算后将不可撤销，请确保所有审核已完成。`,
      danger: true,
      confirmText: '确认结算',
    });
    if (!ok) return;
    try {
      const {data: result} = await statsApi.settle(selectedRound.id);
      toast.success(`赛次已结算！晋级 ${result.advanced_count} 人 / 共 ${result.total} 人`);
      if (selectedTournament) {
        const {data: rd} = await statsApi.rounds(selectedTournament.id);
        setRounds(rd.rounds || []);
      }
      const {data: rk} = await statsApi.rankings(selectedRound.id);
      const updatedRound = rk.round;
      setSelectedRound(updatedRound);
      setRankings(rk.rankings || []);
    } catch (err) {
      toast.error(err.response?.data?.error || '结算失败');
    }
  };

  const openHistory = async (row) => {
    setHistoryModal(row);
    setHistoryLoading(true);
    try {
      const {data} = await statsApi.userSubmissions(row.user_id);
      setHistoryData(data.submissions || []);
    } catch (err) {
      toast.error(err.response?.data?.error || '加载失败');
      setHistoryData([]);
    } finally {
      setHistoryLoading(false);
    }
  };

  const getAdvanceModeLabel = (mode) => {
    switch (mode) {
      case 'percentage': return '百分比';
      case 'rank': return '名次';
      case 'score': return '分数';
      default: return '未设置';
    }
  };

  const getAdvanceUnit = (mode) => {
    switch (mode) {
      case 'percentage': return '%';
      case 'rank': return '名';
      case 'score': return '分';
      default: return '';
    }
  };

  const promotionCls = (status) => {
    switch (status) {
      case 'advanced': return 'bg-emerald-100 text-emerald-700';
      case 'eliminated': return 'bg-red-100 text-red-700';
      default: return 'bg-amber-100 text-amber-700';
    }
  };

  const promotionLabel = (status) => {
    switch (status) {
      case 'advanced': return '晋级';
      case 'eliminated': return '淘汰';
      default: return '待定';
    }
  };

  const statusLabel = (s) => {
    switch (s) {
      case 'pending': return {text: '待审核', cls: 'bg-amber-100 text-amber-700'};
      case 'approved': return {text: '已通过', cls: 'bg-emerald-100 text-emerald-700'};
      case 'rejected': return {text: '已驳回', cls: 'bg-red-100 text-red-700'};
      default: return {text: s, cls: 'bg-ink-100 text-ink-600'};
    }
  };

  // ---- Tournament selection view ----
  if (!selectedTournament) {
    return (
      <div className="animate-fade-in">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between mb-6 gap-3">
          <h1 className="text-2xl font-bold text-ink-900">数据统计</h1>
        </div>

        {loading ? (
          <div className="text-center py-20 text-ink-500">加载中...</div>
        ) : tournaments.length === 0 ? (
          <div className="card p-12 text-center text-ink-500">暂无比赛数据</div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {tournaments.map((t, i) => (
              <button
                key={t.id}
                onClick={() => selectTournament(t)}
                className="card p-5 w-full text-left transition-all hover:shadow-md hover:ring-2 hover:ring-neon-blue/30 animate-slide-up"
                style={{animationDelay: `${i * 60}ms`}}
              >
                <div className="flex items-start gap-3 mb-3">
                  <div className="w-14 h-14 rounded-xl bg-gradient-to-br from-neon-blue/10 to-neon-indigo/5 flex items-center justify-center text-lg font-bold text-neon-blue/40 shrink-0 overflow-hidden">
                    {t.cover_image ? <img src={resolveImageUrl(t.cover_image)} alt="" className="w-full h-full object-cover"/> : t.name[0]}
                  </div>
                  <div className="flex-1 min-w-0">
                    <h3 className="font-bold text-ink-900 text-sm mb-1">{t.name}</h3>
                    <p className="text-xs text-ink-500">{t.game_title}</p>
                  </div>
                </div>
                <div className="relative rounded-xl overflow-hidden aspect-video bg-ink-100">
                  {t.cover_image ? (
                    <img src={resolveImageUrl(t.cover_image)} alt="" className="w-full h-full object-cover"/>
                  ) : (
                    <div className="w-full h-full flex items-center justify-center text-ink-300 text-4xl font-bold">{t.name[0]}</div>
                  )}
                  <span className={`absolute top-2 left-2 px-2 py-0.5 rounded-full text-xs font-medium ${
                    t.visibility === 'visible'
                    ? 'bg-emerald-100 text-emerald-700'
                    : 'bg-amber-100 text-amber-700'
                  }`}>
                    {t.visibility === 'visible' ? '公开' : '隐藏'}
                  </span>
                </div>
                <h3 className="font-bold text-ink-900 text-sm mb-1">{t.name}</h3>
                <p className="text-xs text-ink-500">{t.game_title}</p>
                <p className="text-xs text-ink-500 mt-1">{fmtDate(t.start_date)} ~ {fmtDate(t.end_date)}</p>
              </button>
            ))}
          </div>
        )}
      </div>
    );
  }

  // ---- Round selection view ----
  if (!selectedRound) {
    return (
      <div className="animate-fade-in">
        <div className="flex items-center gap-3 mb-6">
          <button
            onClick={() => {setSelectedTournament(null); setRounds([]);}}
            className="text-sm text-ink-500 hover:text-neon-blue"
          >
            ← 返回比赛列表
          </button>
        </div>
        <h1 className="text-2xl font-bold mb-1 text-ink-900">{selectedTournament.name}</h1>
        <p className="text-sm text-ink-500 mb-6">选择赛次查看排名详情</p>

        {loadingRankings ? (
          <div className="text-center py-20 text-ink-500">加载中...</div>
        ) : rounds.length === 0 ? (
          <div className="card p-12 text-center text-ink-500">该比赛暂无赛次</div>
        ) : (
          <div className="space-y-3">
            {rounds.map((r, i) => {
              const isSettled = !!r.settled_at;
              const hasPending = r.pending_count > 0;
              const isClosed = r.effective_status === 'closed' || new Date(r.deadline) < new Date();
              const canSettle = isClosed && !hasPending && !isSettled && r.advance_mode !== 'none';
              return (
                <button
                  key={r.id}
                  onClick={() => selectRound(r)}
                  className="card p-5 w-full text-left transition-all hover:shadow-md hover:ring-2 hover:ring-neon-blue/30 flex items-center gap-4 animate-slide-up"
                  style={{animationDelay: `${i * 60}ms`}}
                >
                  <span className="w-10 h-10 rounded-xl bg-gradient-to-br from-neon-blue to-neon-indigo text-white text-lg font-bold flex items-center justify-center shrink-0">
                    {i + 1}
                  </span>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2">
                      <h3 className="font-bold text-ink-900">{r.name}</h3>
                      {isSettled && (
                        <span className="px-2 py-0.5 rounded-full text-xs bg-neon-purple/10 text-neon-purple font-medium">已结算</span>
                      )}
                      {hasPending && (
                        <span className="px-2 py-0.5 rounded-full text-xs bg-amber-100 text-amber-700 font-medium">{r.pending_count} 条待审核</span>
                      )}
                    </div>
                    <p className="text-sm text-ink-500 mt-0.5">
                      截止时间：{fmtDateTime(r.deadline)}
                      {r.start_date && ` · 开始时间：${fmtDateTime(r.start_date)}`}
                    </p>
                    <div className="flex items-center gap-2 mt-1">
                      <span className="text-xs text-ink-500">
                        晋级模式：{getAdvanceModeLabel(r.advance_mode)} {r.advance_value}{getAdvanceUnit(r.advance_mode)}
                      </span>
                      <span className={`text-xs px-1.5 py-0.5 rounded ${
                        r.effective_status === 'open' ? 'bg-emerald-100 text-emerald-700'
                        : r.effective_status === 'upcoming' ? 'bg-blue-100 text-blue-700'
                        : 'bg-ink-100 text-ink-500'
                      }`}>
                        {r.effective_status === 'open' ? '开放中' : r.effective_status === 'upcoming' ? '即将开放' : '已截止'}
                      </span>
                    </div>
                  </div>
                  {canSettle && (
                    <span className="text-xs text-neon-blue font-medium">可结算 →</span>
                  )}
                </button>
              );
            })}
          </div>
        )}
      </div>
    );
  }

  // ---- Rankings view ----
  const imageCount = selectedRound.image_count || 1;

  return (
    <div className="animate-fade-in">
      <div className="flex items-center gap-3 mb-6">
        <button
          onClick={() => {setSelectedRound(null); setRankings([]);}}
          className="text-sm text-ink-500 hover:text-neon-blue"
        >
          ← 返回赛次列表
        </button>
      </div>

      <div className="flex items-center justify-between flex-wrap gap-3 mb-6">
        <div>
          <h1 className="text-2xl font-bold text-ink-900">{selectedTournament.name} / {selectedRound.name}</h1>
          <div className="flex items-center gap-3 text-sm text-ink-500 mt-1">
            <span>共 {rankings.length} 位选手</span>
            <span>晋级模式：{getAdvanceModeLabel(selectedRound.advance_mode)} {selectedRound.advance_value}{getAdvanceUnit(selectedRound.advance_mode)}</span>
            {selectedRound.settled_at && (
              <span className="px-2 py-0.5 rounded-full text-xs bg-neon-purple/10 text-neon-purple font-medium">已结算</span>
            )}
          </div>
        </div>

        {isRoot && !selectedRound.settled_at && (
          <div className="flex items-center gap-2">
            {selectedRound.pending_count > 0 ? (
              <span className="text-sm text-amber-600">
                还有 {selectedRound.pending_count} 条待审核
              </span>
            ) : (
              <button
                onClick={handleSettle}
                className="btn-primary text-sm"
                disabled={selectedRound.advance_mode === 'none'}
              >
                结算赛次
              </button>
            )}
          </div>
        )}
      </div>

      {loadingRankings ? (
        <div className="text-center py-20 text-ink-500">加载中...</div>
      ) : rankings.length === 0 ? (
        <div className="card p-12 text-center text-ink-500">
          <p>该赛次暂无已审核的成绩</p>
          <p className="text-xs mt-2">请先完成审核流程</p>
        </div>
      ) : (
        <div className="card overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full min-w-max text-sm">
              <thead>
                <tr className="border-b border-ink-200 bg-ink-50">
                  <th className="px-4 py-3 text-left font-semibold text-ink-700 w-14">序号</th>
                  <th className="px-4 py-3 text-left font-semibold text-ink-700">选手</th>
                  {[...Array(imageCount)].map((_, i) => (
                    <th key={i} className="px-3 py-3 text-right font-semibold text-ink-700 whitespace-nowrap">
                      第{i + 1}首
                    </th>
                  ))}
                  <th className="px-4 py-3 text-right font-semibold text-ink-700">总成绩</th>
                  <th className="px-4 py-3 text-center font-semibold text-ink-700 w-14">排名</th>
                  <th className="px-4 py-3 text-center font-semibold text-ink-700 w-20">情况</th>
                  <th className="px-4 py-3 text-left font-semibold text-ink-700 w-32">操作</th>
                </tr>
              </thead>
              <tbody>
                {rankings.map((row, idx) => {
                  const scores = fmtScores(row.song_scores);
                  const isEditing = editingScore === row.submission_id;
                  return (
                    <tr
                      key={row.submission_id}
                      className={`border-b border-ink-100 transition-colors ${
                        idx % 2 === 0 ? 'bg-white' : 'bg-ink-50/50'
                      } hover:bg-neon-blue/5`}
                    >
                      <td className="px-4 py-3 text-ink-500 text-center">{idx + 1}</td>
                      <td className="px-4 py-3">
                        <Link to={`/user/${row.user_id}`} className="font-medium text-ink-900 hover:text-neon-blue transition-colors">{row.nickname}</Link>
                        <div className="text-xs text-ink-500">{row.email}</div>
                      </td>
                      {[...Array(imageCount)].map((_, i) => (
                        <td key={i} className="px-3 py-3 text-right font-mono text-ink-700">
                          {isEditing ? (
                            <input
                              type="text"
                              className="input-field w-20 text-right text-sm py-1 px-1"
                              defaultValue={scores[i] || ''}
                              onChange={(e) => {
                                const newScores = [...scores];
                                newScores[i] = e.target.value;
                                setEditScoreVal(newScores.join(' / '));
                              }}
                              autoFocus={i === 0}
                            />
                          ) : (
                            scores[i] || '-'
                          )}
                        </td>
                      ))}
                      <td className="px-4 py-3 text-right">
                        {isEditing ? (
                          <div className="flex items-center gap-2 justify-end">
                            <input
                              type="text"
                              className="input-field w-28 text-right text-sm py-1 px-2"
                              value={editScoreVal}
                              readOnly
                              title="自动计算总分"
                            />
                          </div>
                        ) : (
                          <span className="font-bold text-neon-blue font-mono">{row.total_score || '-'}</span>
                        )}
                      </td>
                      <td className="px-4 py-3 text-center">
                        <span className="w-7 h-7 rounded-full bg-gradient-to-br from-neon-blue/15 to-neon-indigo/10 text-neon-blue text-xs font-bold inline-flex items-center justify-center">
                          {row.display_rank || idx + 1}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-center">
                        <span className={`px-2 py-0.5 rounded text-xs font-medium ${promotionCls(row.promotion_status || (selectedRound.settled_at ? 'eliminated' : ''))}`}>
                          {promotionLabel(row.promotion_status || (selectedRound.settled_at ? 'eliminated' : ''))}
                        </span>
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex flex-wrap gap-1">
                          {isEditing ? (
                            <>
                              <button onClick={() => handleSaveScore(row.submission_id)} className="text-xs text-emerald-600 hover:underline">保存</button>
                              <button onClick={() => setEditingScore(null)} className="text-xs text-ink-500 hover:underline">取消</button>
                            </>
                          ) : (
                            <>
                              {isRoot && (
                                <button onClick={() => handleEditScore(row)} className="text-xs text-neon-blue hover:underline">修改</button>
                              )}
                              <button onClick={() => openHistory(row)} className="text-xs text-ink-600 hover:underline">提交历史</button>
                              {isRoot && (row.is_cancelled ? (
                                <button onClick={() => handleRestore(row)} className="text-xs text-emerald-600 hover:underline">恢复</button>
                              ) : (
                                <button onClick={() => handleCancel(row)} className="text-xs text-red-500 hover:underline">取消</button>
                              ))}
                              {!isRoot && row.is_cancelled && (
                                <span className="text-xs text-ink-400">已取消</span>
                              )}
                            </>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* ---- Submission history modal ---- */}
      {historyModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4" onClick={() => setHistoryModal(null)}>
          <div className="bg-white rounded-2xl shadow-2xl max-w-2xl w-full max-h-[80vh] overflow-y-auto p-6" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-xl font-bold text-ink-900">提交历史</h2>
              <button onClick={() => setHistoryModal(null)} className="text-ink-500 hover:text-ink-900 text-2xl">&times;</button>
            </div>
            <p className="text-sm text-ink-500 mb-4"><Link to={`/user/${historyModal.user_id}`} className="text-neon-blue hover:underline">{historyModal.nickname}</Link>（{historyModal.email}）</p>

            {historyLoading ? (
              <div className="text-center py-8 text-ink-500">加载中...</div>
            ) : historyData.length === 0 ? (
              <div className="text-center py-8 text-ink-500">暂无提交记录</div>
            ) : (
              <div className="space-y-3">
                {historyData.map((s) => {
                  const st = statusLabel(s.status);
                  const imgs = Array.isArray(s.score_image_urls) ? s.score_image_urls : [];
                  const scores = fmtScores(s.self_reported_scores);
                  return (
                    <div key={s.id} className="card p-4">
                      <div className="flex items-center justify-between mb-2">
                        <div>
                          <span className="font-bold text-ink-900">{s.tournament_name}</span>
                          <span className="text-ink-500 mx-1">/</span>
                          <span className="text-sm text-ink-600">{s.round_name}</span>
                        </div>
                        <span className={`px-2 py-0.5 rounded-full text-xs font-medium ${st.cls}`}>{st.text}</span>
                      </div>
                      <div className="flex gap-2 mb-2">
                        {imgs.slice(0, 3).map((url, i) => (
                          <a key={i} href={resolveImageUrl(url)} target="_blank" rel="noreferrer">
                            <img src={resolveImageUrl(url)} alt="" className="w-16 h-16 rounded-lg object-cover border border-ink-100"/>
                          </a>
                        ))}
                        {imgs.length > 3 && <span className="text-xs text-ink-500 self-end">+{imgs.length - 3} 张</span>}
                      </div>
                      <div className="flex gap-4 text-xs text-ink-500">
                        <span>自报分数：{scores.join(' / ') || '-'}</span>
                        <span>确认分数：{s.admin_verified_score || '-'}</span>
                        <span>提交时间：{fmtDateTime(s.submitted_at)}</span>
                      </div>
                      {s.reject_reason && (
                        <div className="mt-2 text-xs text-red-600 bg-red-50 px-2 py-1 rounded">驳回原因：{s.reject_reason}</div>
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
  );
}
