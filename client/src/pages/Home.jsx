import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { tournaments as tournamentApi } from '../api';
import { fmtDate, parseCnTime } from '../utils/date.js';
import resolveImageUrl from '../utils/imageUrl.js';
import Icon from '../components/Icon.jsx';
import useGlassDrag from '../components/useGlassDrag.js';

const statusTabs = [
  { key: 'all', label: '全部' },
  { key: 'ongoing', label: '进行中' },
  { key: 'upcoming', label: '未开始' },
  { key: 'ended', label: '已结束' },
];

function getTournamentStatus(t) {
  const now = new Date();
  const start = parseCnTime(t.start_date);
  const end = parseCnTime(t.end_date);
  if (start && now < start) return 'upcoming';
  if (end && now > end) return 'ended';
  return 'ongoing';
}

const statusBadge = {
  upcoming: { label: '未开始', cls: 'chip-accent' },
  ongoing: { label: '进行中', cls: 'chip-success' },
  ended: { label: '已结束', cls: 'chip' },
};

const STEPS = [
  { icon: 'user', title: '邮箱验证报名', desc: '注册账号并通过邮箱验证，选择心仪赛事报名' },
  { icon: 'upload', title: '上传成绩', desc: '按赛次要求上传成绩截图或录屏，填写曲目与分数' },
  { icon: 'shield', title: '人工审核公示', desc: '管理员逐曲审核，通过后成绩实时公示排名' },
];

export default function Home() {
  const [list, setList] = useState([]);
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);
  const { preview, dragHandlers } = useGlassDrag();
  const [filter, setFilter] = useState('all');
  const [stats, setStats] = useState({ count: 0, regs: 0, rounds: 0 });

  useEffect(() => {
    let current = true;
    setFailed(false);
    setLoading(true);
    tournamentApi.list(filter)
      .then(({ data }) => { if (current) setList(data?.tournaments || []); })
      .catch(() => { if (current) setFailed(true); })
      .finally(() => { if (current) setLoading(false); });
    return () => { current = false; };
  }, [filter]);

  // 全站统计（用于 Hero 数据条）
  useEffect(() => {
    tournamentApi
      .list('all')
      .then(({ data }) => {
        const all = data?.tournaments || [];
        setStats({
          count: all.length,
          regs: all.reduce((s, t) => s + (t.registration_count || 0), 0),
          rounds: all.reduce((s, t) => s + (t.round_count || 0), 0),
        });
      })
      .catch(() => {});
  }, []);

  const featured = failed ? null : list.find(t => getTournamentStatus(t) !== 'ended') || list[0];
  const rest = list.filter(t => t !== featured);

  return (
    <div className="w-full max-w-6xl mx-auto px-4 sm:px-6 relative z-10">
      {/* ============ Hero：不对称双栏 ============ */}
      <section className="relative pt-6 animate-fade-in">
        {/* 装饰光斑 */}

        <div className="relative grid lg:grid-cols-12 gap-10 lg:gap-8 items-center">
          {/* 左栏 */}
          <div className="lg:col-span-7">
            <span className="eyebrow">
              Rhythm Game Tournament
            </span>
            <h1 className="home-title mt-5 text-ink-900">
              光影与节奏<br />
              交织的<span className="neon-text">音游竞技舞台</span>
            </h1>
            <p className="mt-5 text-base sm:text-lg text-ink-600 max-w-lg leading-relaxed">
              FireLight 为音游社区打造线上赛事管理系统——报名、成绩上传、逐曲人工审核到排名公示，全流程公平透明。
            </p>
            <div className="mt-8 flex items-center gap-3 flex-wrap">
              <Link to="/rankings" className="btn-primary">
                查看成绩公示
                <Icon name="arrow-right" className="w-4 h-4" strokeWidth={2.2} />
              </Link>
              <button
                type="button"
                onClick={() => document.getElementById('tournaments')?.scrollIntoView()}
                className="btn-ghost"
              >
                浏览赛事
              </button>
            </div>

            {/* 数据条 */}
            <div className="mt-9 grid grid-cols-3 gap-3 max-w-md">
              {[
                { icon: 'trophy', value: stats.count, label: '累计赛事' },
                { icon: 'users', value: stats.regs, label: '报名人次' },
                { icon: 'layers', value: stats.rounds, label: '赛次总数' },
              ].map(s => (
                <div key={s.label} className="glass rounded-2xl px-4 py-3.5 text-center">
                  <Icon name={s.icon} className="w-4 h-4 mx-auto mb-1.5 text-accent-deep" strokeWidth={2} />
                  <p className="text-2xl font-extrabold text-ink-900 leading-none tabular-nums">{s.value}</p>
                  <p className="mt-1.5 text-[11px] font-semibold text-ink-500 tracking-wide">{s.label}</p>
                </div>
              ))}
            </div>
          </div>

          {/* 右栏：焦点赛事卡 */}
          <div className="lg:col-span-5">
            {featured ? (
              <Link to={`/tournament/${featured.id}`} className="block group">
                <div className="panel">
                  <div className="relative h-44 overflow-hidden rounded-t-2xl home-cover">
                    {featured.cover_image ? (
                      <img
                        src={resolveImageUrl(featured.cover_image)}
                        alt={featured.name}
                        className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
                      />
                    ) : (
                      <div className="w-full h-full flex items-center justify-center">
                        <span className="text-7xl font-extrabold text-white/70">{featured.name[0]}</span>
                      </div>
                    )}
                    <div className="absolute inset-0 bg-gradient-to-t from-ink-900/70 via-transparent to-transparent" />
                    <span className={`absolute top-3 left-3 chip ${statusBadge[getTournamentStatus(featured)].cls}`}>
                      <span className="w-1.5 h-1.5 rounded-full bg-current" />
                      {statusBadge[getTournamentStatus(featured)].label}
                    </span>
                  </div>
                  <div className="p-5">
                    <p className="text-[11px] font-bold tracking-[0.16em] uppercase text-accent-deep">焦点赛事</p>
                    <h3 className="mt-1.5 text-xl font-bold text-ink-900 group-hover:text-accent-deep transition-colors line-clamp-1">
                      {featured.name}
                    </h3>
                    <p className="mt-1 text-sm text-ink-500 line-clamp-1">{featured.game_title}</p>
                    <div className="mt-4 flex items-center gap-2 flex-wrap">
                      <span className="chip">
                        <Icon name="calendar" className="w-3.5 h-3.5" />
                        {fmtDate(featured.start_date)}
                      </span>
                      <span className="chip">
                        <Icon name="layers" className="w-3.5 h-3.5" />
                        {featured.round_count} 个赛次
                      </span>
                      <span className="chip chip-accent">
                        <Icon name="users" className="w-3.5 h-3.5" />
                        {featured.registration_count || 0} 人报名
                      </span>
                    </div>
                  </div>
                </div>
              </Link>
            ) : loading ? (
              <div className="h-72 skeleton" role="status" aria-label="正在加载赛事" />
            ) : failed ? (
              <div className="panel page-notice" role="alert">暂时无法加载赛事，请稍后重试。</div>
            ) : (
              <div className="panel p-8 text-center">
                <div className="w-16 h-16 mx-auto rounded-2xl bg-white/70 border border-white/80 flex items-center justify-center text-accent-deep">
                  <Icon name="gamepad" className="w-8 h-8" />
                </div>
                <h3 className="mt-4 text-lg font-bold text-ink-900">赛事筹备中</h3>
                <p className="mt-1.5 text-sm text-ink-500">新的音游赛事正在赶来，敬请期待</p>
              </div>
            )}
          </div>
        </div>
      </section>

      {/* ============ 赛事列表 ============ */}
      <section id="tournaments" className="home-section-gap pb-4 scroll-mt-28">
        <div className="flex items-end justify-between mb-7 flex-wrap gap-4">
          <div>
            <h2 className="text-2xl sm:text-3xl font-extrabold text-ink-900">所有赛事</h2>
            <p className="mt-1.5 text-sm text-ink-500">选择状态筛选，点击卡片查看赛次与报名</p>
          </div>
          <div className="seg" role="group" aria-label="赛事状态" {...dragHandlers}>
            {statusTabs.map(tab => (
              <button
                key={tab.key}
                data-glass-item={tab.key}
                data-preview={preview === tab.key || undefined}
                aria-pressed={filter === tab.key}
                onClick={() => setFilter(tab.key)}
                className={`seg-item ${filter === tab.key ? 'active' : ''}`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>

        {loading ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6" role="status" aria-label="正在加载赛事">
            {[1, 2, 3, 4, 5, 6].map(i => (
              <div key={i} className="h-72 skeleton" />
            ))}
          </div>
        ) : failed ? (
          <div className="panel page-notice" role="alert">暂时无法加载赛事，请稍后重试。</div>
        ) : list.length === 0 ? (
          <div className="panel py-16 flex flex-col items-center justify-center text-center">
            <div className="w-20 h-20 rounded-3xl bg-white/70 border border-white/80 flex items-center justify-center text-ink-400">
              <Icon name="inbox" className="w-9 h-9" strokeWidth={1.5} />
            </div>
            <p className="mt-5 text-base font-bold text-ink-700">该分类下暂无赛事</p>
            <p className="mt-1.5 text-sm text-ink-500">敬请期待更多音游赛事</p>
          </div>
        ) : (
          <>
            {/* 特色赛事：横向大卡 */}
            {featured && (
              <Link to={`/tournament/${featured.id}`} className="block group mb-6">
                <div className="panel md:h-56 flex flex-col md:flex-row overflow-hidden transition-transform duration-300 hover:-translate-y-1">
                  <div className="relative md:w-2/5 h-40 md:h-full overflow-hidden home-cover shrink-0">
                    {featured.cover_image ? (
                      <img src={resolveImageUrl(featured.cover_image)} alt={featured.name} className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500" />
                    ) : (
                      <div className="w-full h-full flex items-center justify-center">
                        <span className="text-6xl font-extrabold text-white/70">{featured.name[0]}</span>
                      </div>
                    )}
                    <span className={`absolute top-3 left-3 chip ${statusBadge[getTournamentStatus(featured)].cls}`}>
                      {statusBadge[getTournamentStatus(featured)].label}
                    </span>
                  </div>
                  <div className="flex-1 p-6 flex flex-col justify-center">
                    <p className="text-[11px] font-bold tracking-[0.16em] uppercase text-accent-deep">最新动态</p>
                    <h3 className="mt-1.5 text-2xl font-extrabold text-ink-900 group-hover:text-accent-deep transition-colors">{featured.name}</h3>
                    <p className="mt-1.5 text-sm text-ink-500">{featured.game_title}</p>
                    <p className="mt-4 text-sm text-ink-600 leading-relaxed line-clamp-2">
                      {fmtDate(featured.start_date)} 开赛，共 {featured.round_count} 个赛次，
                      {featured.registration_count > 0 ? `已有 ${featured.registration_count} 人报名` : '报名通道已开放'}。
                    </p>
                    <div className="mt-5">
                      <span className="btn-soft">
                        进入赛事
                        <Icon name="arrow-right" className="w-3.5 h-3.5" strokeWidth={2.4} />
                      </span>
                    </div>
                  </div>
                </div>
              </Link>
            )}

            {/* 网格卡 */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
              {rest.map((t, i) => {
                const st = getTournamentStatus(t);
                const badge = statusBadge[st];
                return (
                  <Link
                    key={t.id}
                    to={`/tournament/${t.id}`}
                    className="panel overflow-hidden group animate-slide-up"
                    style={{ animationDelay: `${Math.min(i * 60, 480)}ms` }}
                  >
                    <div className="relative aspect-[16/9] overflow-hidden home-cover">
                      {t.cover_image ? (
                        <img src={resolveImageUrl(t.cover_image)} alt={t.name} loading="lazy" decoding="async" className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500" />
                      ) : (
                        <div className="w-full h-full flex items-center justify-center">
                          <span className="text-5xl font-extrabold text-white/70 group-hover:scale-110 transition-transform duration-500">{t.name[0]}</span>
                        </div>
                      )}
                      <div className="absolute inset-x-0 bottom-0 h-20 bg-gradient-to-t from-ink-900/65 to-transparent" />
                      <span className={`absolute top-3 left-3 chip ${badge.cls}`}>{badge.label}</span>
                      <span className="absolute bottom-3 right-3 chip !bg-white/85 !text-ink-700">
                        <Icon name="layers" className="w-3.5 h-3.5" />
                        {t.round_count} 赛次
                      </span>
                    </div>
                    <div className="p-5">
                      <h3 className="font-bold text-lg text-ink-900 group-hover:text-accent-deep transition-colors line-clamp-1">{t.name}</h3>
                      <p className="mt-1 text-sm text-ink-500 line-clamp-1">{t.game_title}</p>
                      <div className="mt-4 pt-4 border-t border-white/55 flex items-center justify-between gap-2 text-xs text-ink-500">
                        <span className="truncate">{fmtDate(t.start_date)} ~ {fmtDate(t.end_date)}</span>
                        <span className={`shrink-0 font-bold ${t.registration_count > 0 ? 'text-accent-deep' : 'text-ink-400'}`}>
                          {t.registration_count > 0 ? `${t.registration_count} 人报名` : '暂无报名'}
                        </span>
                      </div>
                    </div>
                  </Link>
                );
              })}
            </div>
          </>
        )}
      </section>

      {/* ============ 流程条 ============ */}
      <section className="home-section-gap pb-8">
        <div className="text-center mb-9">
          <h2 className="text-2xl sm:text-3xl font-extrabold text-ink-900">三步参与赛事</h2>
          <p className="mt-2 text-sm text-ink-500">从报名到公示，全流程线上完成</p>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
          {STEPS.map(s => (
            <div key={s.title} className="panel p-6 relative overflow-hidden">
              <div className="relative w-12 h-12 rounded-2xl bg-accent/10 border border-accent/15 flex items-center justify-center text-accent-deep">
                <Icon name={s.icon} className="w-6 h-6" strokeWidth={1.8} />
              </div>
              <h3 className="relative mt-4 text-lg font-bold text-ink-900">{s.title}</h3>
              <p className="relative mt-2 text-sm text-ink-600 leading-relaxed">{s.desc}</p>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
