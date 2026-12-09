import {useEffect, useState} from 'react';
import {Link} from 'react-router-dom';
import {fmtDate, fmtDateTime} from '../utils/date.js';
import resolveImageUrl from '../utils/imageUrl.js';
import {stats as statsApi} from '../api';

export default function PublicStats() {
  const [tournaments, setTournaments] = useState([]);
  const [selectedTournament, setSelectedTournament] = useState(null);
  const [rounds, setRounds] = useState([]);
  const [selectedRound, setSelectedRound] = useState(null);
  const [rankings, setRankings] = useState([]);
  const [loading, setLoading] = useState(true);
  const [loadingRankings, setLoadingRankings] = useState(false);

  useEffect(() => {
    statsApi.publicTournaments()
      .then(({data}) => {
        setTournaments(data.tournaments || []);
      })
      .catch(() => {})
      .finally(() => setLoading(false));
  }, []);

  const selectTournament = async (t) => {
    setSelectedTournament(t);
    setSelectedRound(null);
    setRankings([]);
    setLoadingRankings(true);
    try {
      const {data} = await statsApi.publicRounds(t.id);
      setRounds(data.rounds || []);
    } catch {
      setRounds([]);
    } finally {
      setLoadingRankings(false);
    }
  };

  const selectRound = async (r) => {
    setSelectedRound(r);
    setLoadingRankings(true);
    try {
      const {data} = await statsApi.publicRankings(r.id);
      setRankings(data.rankings || []);
    } catch {
      setRankings([]);
    } finally {
      setLoadingRankings(false);
    }
  };

  const fmtScores = (scores) => {
    if (!scores) return [];
    if (Array.isArray(scores)) return scores;
    try {return JSON.parse(scores);} catch {return [];}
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

  // ---- Tournament selection view ----
  if (!selectedTournament) {
    return (
      <div className="animate-fade-in w-full max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-24 pb-12">
        <div className="mb-8">
          <h1 className="text-3xl font-bold text-ink-900">成绩公示</h1>
          <p className="text-ink-500 mt-2">选择比赛查看各赛次的排名详情</p>
        </div>

        {loading ? (
          <div className="text-center py-20 text-ink-500">加载中...</div>
        ) : tournaments.length === 0 ? (
          <div className="card p-12 text-center text-ink-500">
            <p>暂无公开比赛</p>
            <p className="text-sm mt-2">请稍后再来查看</p>
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {tournaments.map((t, i) => (
              <button
                key={t.id}
                onClick={() => selectTournament(t)}
                className="card p-5 w-full text-left transition-all hover:shadow-md hover:ring-2 hover:ring-neon-blue/30 animate-slide-up"
                style={{animationDelay: `${i * 60}ms`}}
              >
                <div className="relative rounded-xl overflow-hidden aspect-video bg-ink-100 mb-3">
                  {t.cover_image ? (
                    <img src={resolveImageUrl(t.cover_image)} alt="" loading="lazy" decoding="async" className="w-full h-full object-cover"/>
                  ) : (
                    <div className="w-full h-full flex items-center justify-center text-ink-300 text-4xl font-bold">{t.name[0]}</div>
                  )}
                  <span className="absolute top-2 left-2 px-2 py-0.5 rounded-full text-xs font-medium bg-emerald-100 text-emerald-700">
                    公开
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
      <div className="animate-fade-in w-full max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-24 pb-12">
        <div className="flex items-center gap-3 mb-6">
          <button
            onClick={() => {setSelectedTournament(null); setRounds([]);}}
            className="text-sm text-ink-500 hover:text-neon-blue"
          >
            ← 返回比赛列表
          </button>
        </div>
        <h1 className="text-2xl font-bold mb-1 text-ink-900">{selectedTournament.name}</h1>
        <p className="text-sm text-ink-500 mb-6">选择赛次查看排名</p>

        {loadingRankings ? (
          <div className="text-center py-20 text-ink-500">加载中...</div>
        ) : rounds.length === 0 ? (
          <div className="card p-12 text-center text-ink-500">该比赛暂无已开放的赛次</div>
        ) : (
          <div className="space-y-3">
            {rounds.map((r, i) => {
              const isSettled = !!r.settled_at;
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
                  <span className="text-xs text-neon-blue font-medium">查看排名 →</span>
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
    <div className="animate-fade-in w-full max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-24 pb-12">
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
      </div>

      {loadingRankings ? (
        <div className="text-center py-20 text-ink-500">加载中...</div>
      ) : rankings.length === 0 ? (
        <div className="card p-12 text-center text-ink-500">
          <p>该赛次暂无已审核的成绩</p>
          <p className="text-xs mt-2">比赛尚未结束或成绩尚未审核</p>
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
                </tr>
              </thead>
              <tbody>
                {rankings.map((row, idx) => {
                  const scores = fmtScores(row.song_scores);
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
                      </td>
                      {[...Array(imageCount)].map((_, i) => (
                        <td key={i} className="px-3 py-3 text-right font-mono text-ink-700">
                          {scores[i] || '-'}
                        </td>
                      ))}
                      <td className="px-4 py-3 text-right">
                        <span className="font-bold text-neon-blue font-mono">{row.total_score || '-'}</span>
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
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
