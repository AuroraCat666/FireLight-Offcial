import {useEffect, useRef, useState} from'react';
import {Link} from'react-router-dom';
import {users as usersApi} from'../api';
import resolveImageUrl from'../utils/imageUrl.js';
import Icon from'../components/Icon.jsx';
import GlassLayer from '../components/GlassLayer.jsx';

const PAGE_SIZE = 20;

export default function Users() {
  const [page, setPage] = useState(1);
  const [total, setTotal] = useState(0);
  const [list, setList] = useState([]);
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);
  const [query, setQuery] = useState('');
  const searchInput = useRef(null);
  const [submittedQ, setSubmittedQ] = useState('');

  useEffect(() => {
    let current = true;
    setFailed(false);
    setLoading(true);
    usersApi.list({page, page_size: PAGE_SIZE, q: submittedQ || undefined})
      .then(({data}) => {
        if (!current) return;
        setList(data.users || []);
        setTotal(data.total || 0);
      })
      .catch(() => { if (current) setFailed(true); })
      .finally(() => { if (current) setLoading(false); });
    return () => { current = false; };
  }, [page, submittedQ]);

  const handleSearch = (e) => {
    e.preventDefault();
    setPage(1);
    setSubmittedQ(query.trim());
  };

  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));

  // Page numbers window: first, last, current ±2
  const pages = [];
  const push = (p) => { if (!pages.includes(p)) pages.push(p); };
  push(1);
  for (let p = Math.max(2, page - 2); p <= Math.min(totalPages - 1, page + 2); p++) push(p);
  push(totalPages);
  pages.sort((a, b) => a - b);
  const pageItems = [];
  let prev = 0;
  for (const p of pages) {
    if (p - prev > 1) pageItems.push('...');
    pageItems.push(p);
    prev = p;
  }

  return (
    <div className="w-full max-w-6xl mx-auto px-4 sm:px-6 relative z-10 animate-fade-in">
      {/* 搜索面板 */}
      <div className="panel p-5 sm:p-6 mb-6 animate-pop-in">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-4">
          <div>
            <h1 className="text-2xl font-bold text-ink-900">用户列表</h1>
            <p className="text-sm text-ink-500 mt-1">{submittedQ ? `「${submittedQ}」的搜索结果 · ` : ''}共 {total} 人 · 点击用户查看个人主页</p>
          </div>
          <span className="chip chip-accent shrink-0 self-start sm:self-auto">共 {total} 人</span>
        </div>
        <form onSubmit={handleSearch} className="search-scene flex items-center gap-2">
          <GlassLayer className="glass-search relative flex items-center flex-1">
            <Icon name="search" className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-ink-400 pointer-events-none" strokeWidth={1.5} />
            <input
              ref={searchInput}
              type="search"
              aria-label="搜索用户"
              className="input-field pl-10"
              placeholder="搜索用户昵称..."
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
            {query && (
              <button type="button" className="clear-search" aria-label="清除搜索" onClick={() => {
                setQuery('');
                searchInput.current?.focus();
              }}>
                <Icon name="close" className="w-4 h-4" />
              </button>
            )}
          </GlassLayer>
          <button type="submit" disabled={loading} className="btn-primary px-6 shrink-0">
            搜索
          </button>
        </form>
      </div>

      {loading && list.length === 0 ? (
        <div className="panel page-notice" role="status">加载中…</div>
      ) : failed ? (
        <div className="panel page-notice" role="alert">暂时无法加载用户列表，请稍后重试。</div>
      ) : list.length === 0 ? (
        <div className="panel p-16 text-center animate-pop-in">
          <Icon name="users" className="w-12 h-12 mx-auto mb-3 text-ink-300" strokeWidth={1.5} />
          <p className="text-sm font-medium text-ink-500">{submittedQ ? `未找到「${submittedQ}」相关用户` : '暂无用户'}</p>
        </div>
      ) : (
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-4">
          {list.map(u => (
            <Link
              key={u.id}
              to={`/user/${u.id}`}
              className="card-hover p-5 text-center flex flex-col items-center gap-2 animate-pop-in"
            >
              {u.avatar ? (
                <img src={resolveImageUrl(u.avatar)} alt={u.nickname} className="avatar avatar-ring w-16 h-16" />
              ) : (
                <div className="w-16 h-16 rounded-full bg-accent/10 border border-accent/15 flex items-center justify-center text-accent-deep text-xl font-bold">
                  {u.nickname?.[0]}
                </div>
              )}
              <span className="text-sm font-medium text-ink-900 truncate w-full">{u.nickname}</span>
              {u.role === 'admin' ? (
                <span className="badge-approved">管理员</span>
              ) : (
                <span className="chip">用户</span>
              )}
              <span className="text-xs text-ink-300 font-mono">#{u.id}</span>
            </Link>
          ))}
        </div>
      )}

      {/* Pagination */}
      {total > PAGE_SIZE && (
        <div className="flex items-center justify-center gap-1.5 mt-6">
          <button
            type="button"
            disabled={page <= 1 || loading}
            onClick={() => setPage(page - 1)}
            className="btn-ghost px-4 py-1.5 text-sm disabled:opacity-40 disabled:pointer-events-none"
          >
            上一页
          </button>
          {pageItems.map((p, i) =>
            p === '...' ? (
              <span key={`e${i}`} className="px-1 text-ink-300 text-sm">…</span>
            ) : (
              <button
                key={p}
                type="button"
                onClick={() => setPage(p)}
                className={`w-9 h-9 rounded-full text-sm font-medium transition-colors ${
                  p === page
                    ? 'bg-gradient-to-r from-accent-strong to-accent-soft text-white shadow-[0_6px_16px_-8px_rgba(109,91,245,0.7)]'
                    : 'text-ink-600 hover:bg-ink-100'
                }`}
              >
                {p}
              </button>
            )
          )}
          <button
            type="button"
            disabled={page >= totalPages || loading}
            onClick={() => setPage(page + 1)}
            className="btn-ghost px-4 py-1.5 text-sm disabled:opacity-40 disabled:pointer-events-none"
          >
            下一页
          </button>
        </div>
      )}
    </div>
  );
}