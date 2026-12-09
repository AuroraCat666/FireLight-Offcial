import {useEffect, useState, useCallback, useRef} from 'react';
import {useNavigate, Link} from 'react-router-dom';
import {tickets as ticketApi} from '../api';
import {useUI} from '../components/UIProvider.jsx';
import {fmtDateTime} from '../utils/date.js';
import CorptchaModal from '../components/CorptchaModal.jsx';

const statusMap = {
  pending: {label: '待处理', cls: 'bg-amber-100 text-amber-700'},
  resolved: {label: '已解决', cls: 'bg-emerald-100 text-emerald-700'},
  closed: {label: '已关闭', cls: 'bg-ink-100 text-ink-500'},
};

const PAGE_SIZE = 20;

export default function AdminTickets() {
  const {toast} = useUI();
  const navigate = useNavigate();
  const [tickets, setTickets] = useState([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [status, setStatus] = useState('');
  const [search, setSearch] = useState('');
  const [searchInput, setSearchInput] = useState('');
  const [loading, setLoading] = useState(true);
  const [isRoot, setIsRoot] = useState(false);
  const pollRef = useRef(null);

  // Reset dialog state
  const [resetStep, setResetStep] = useState(0); // 0=closed, 1=confirm, 2=verify
  const [resetCountdown, setResetCountdown] = useState(0);
  const [resetSending, setResetSending] = useState(false);
  const [resetCode, setResetCode] = useState('');
  const [resetError, setResetError] = useState('');
  const [resetLoading, setResetLoading] = useState(false);
  const [captchaOpen, setCaptchaOpen] = useState(false);
  const countdownTimer = useRef(null);

  const load = useCallback((p, st, q) => {
    setLoading(true);
    const params = {page: p, pageSize: PAGE_SIZE};
    if (st) params.status = st;
    if (q) params.q = q;
    ticketApi.adminList(params)
      .then(({data}) => {
        setTickets(data.tickets || []);
        setTotal(data.total);
        setPage(data.page);
      })
      .catch((err) => {
        toast.error(err.response?.data?.error || '加载失败');
        setTickets([]);
      })
      .finally(() => setLoading(false));
  }, [toast]);

  // Read user role on mount
  useEffect(() => {
    try {
      const raw = localStorage.getItem('firelight_user');
      if (raw) {
        const u = JSON.parse(raw);
        setIsRoot(u?.is_root === 1);
      }
    } catch {
      setIsRoot(false);
    }
  }, []);

  useEffect(() => { load(1, status, search); }, [load, status, search]);

  // Poll for ticket updates
  useEffect(() => {
    pollRef.current = setInterval(() => {
      loadSilent(page, status, search);
    }, 5000);
    return () => {
      if (pollRef.current) clearInterval(pollRef.current);
    };
  }, [page, status, search]);

  const loadSilent = useCallback((p, st, q) => {
    const params = {page: p, pageSize: PAGE_SIZE};
    if (st) params.status = st;
    if (q) params.q = q;
    ticketApi.adminList(params)
      .then(({data}) => {
        setTickets(data.tickets || []);
        setTotal(data.total);
        setPage(data.page);
      })
      .catch(() => {});
  }, []);

  const totalPages = Math.ceil(total / PAGE_SIZE) || 1;

  const handleSearch = () => {
    setSearch(searchInput);
    load(1, status, searchInput);
  };

  // === Reset ticket flow ===
  const openResetConfirm = () => {
    setResetStep(1);
    setResetCountdown(5);
    setResetError('');
    setResetCode('');
    countdownTimer.current = setInterval(() => {
      setResetCountdown(c => {
        if (c <= 1) {
          clearInterval(countdownTimer.current);
          return 0;
        }
        return c - 1;
      });
    }, 1000);
  };

  const cancelReset = () => {
    if (countdownTimer.current) clearInterval(countdownTimer.current);
    setResetStep(0);
    setResetCountdown(0);
    setResetCode('');
    setResetError('');
    setCaptchaOpen(false);
  };

  // After 5-second countdown, admin confirms -> go to verification step
  const confirmReset = () => {
    if (countdownTimer.current) clearInterval(countdownTimer.current);
    setResetStep(2);
    setResetError('');
    setResetCode('');
  };

  // Step 2: click "send code" -> first do slider captcha, then send
  const handleSendCode = () => {
    setCaptchaOpen(true);
  };

  const handleCaptchaVerify = async (captchaToken) => {
    setCaptchaOpen(false);
    setResetSending(true);
    setResetError('');
    try {
      await ticketApi.sendResetCode(captchaToken);
      setResetCountdown(180);
      countdownTimer.current = setInterval(() => {
        setResetCountdown(c => {
          if (c <= 1) {
            clearInterval(countdownTimer.current);
            return 0;
          }
          return c - 1;
        });
      }, 1000);
      toast.success('验证码已发送至管理员邮箱');
    } catch (err) {
      setResetError(err.response?.data?.error || '验证码发送失败');
    } finally {
      setResetSending(false);
    }
  };

  const executeReset = async () => {
    if (!resetCode.trim()) {
      setResetError('请输入验证码');
      return;
    }
    setResetLoading(true);
    setResetError('');
    try {
      const {data} = await ticketApi.reset(resetCode.trim());
      toast.success(data.message || '工单数据已重置');
      cancelReset();
      load(1, status, search);
    } catch (err) {
      setResetError(err.response?.data?.error || '重置失败');
    } finally {
      setResetLoading(false);
    }
  };

  useEffect(() => {
    return () => {
      if (countdownTimer.current) clearInterval(countdownTimer.current);
    };
  }, []);

  return (
    <div>
      <div className="flex items-center justify-between mb-6">
        <h1 className="text-2xl font-bold text-ink-900">工单管理</h1>
        {isRoot && (
          <button
            onClick={openResetConfirm}
            className="px-4 py-2 rounded-xl border border-red-300 text-red-600 text-sm font-medium hover:bg-red-50 transition-colors flex items-center gap-2"
          >
          <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16"/>
          </svg>
          重置工单
        </button>
        )}
      </div>

      {/* Filters */}
      <div className="flex flex-wrap items-center gap-3 mb-4">
        <div className="flex bg-white border border-ink-200 rounded-xl p-1">
          {['', 'pending', 'resolved', 'closed'].map(s => (
            <button
              key={s || 'all'}
              onClick={() => { setStatus(s); setPage(1); }}
              className={`px-3 py-1.5 rounded-lg text-sm font-medium transition-colors ${
                status === s
                  ? 'bg-neon-blue text-white'
                  : 'text-ink-600 hover:bg-ink-100'
              }`}
            >
              {s === '' ? '全部' : s === 'pending' ? '待处理' : s === 'resolved' ? '已解决' : '已关闭'}
            </button>
          ))}
        </div>
        <div className="flex gap-2 ml-auto">
          <input
            className="input-field w-48"
            placeholder="搜索标题/内容/用户..."
            value={searchInput}
            onChange={e => setSearchInput(e.target.value)}
            onKeyDown={e => e.key === 'Enter' && handleSearch()}
          />
          <button onClick={handleSearch} className="btn-ghost">搜索</button>
        </div>
      </div>

      {/* Ticket list */}
      <div className="card overflow-hidden">
        {loading ? (
          <div className="p-12 text-center">
            <div className="w-8 h-8 border-2 border-neon-blue border-t-transparent rounded-full animate-spin mx-auto mb-3"/>
            <p className="text-ink-500">加载中...</p>
          </div>
        ) : tickets.length === 0 ? (
          <div className="p-12 text-center text-ink-500">
            <p>暂无工单记录</p>
          </div>
        ) : (
          <div className="divide-y divide-ink-200">
            {tickets.map(t => {
              const st = statusMap[t.status] || statusMap.pending;
              const hasUserReply = t.user_replied_after_admin === 1;
              return (
                <div
                  key={t.id}
                  onClick={() => navigate(`/admin/tickets/${t.id}`)}
                  className={`p-4 hover:bg-ink-50/50 transition-colors cursor-pointer ${hasUserReply ? 'bg-blue-50/60' : ''}`}
                >
                  <div className="flex items-start gap-4">
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2 mb-1">
                        <span className={`px-2 py-0.5 rounded-full text-xs font-medium ${st.cls}`}>{st.label}</span>
                        {hasUserReply && (
                          <span className="px-2 py-0.5 rounded-full text-xs font-medium bg-red-500 text-white animate-pulse">
                            用户有新回复
                          </span>
                        )}
                        <span className="text-xs text-ink-400">#{t.id}</span>
                        <span className="text-xs text-ink-400"><Link to={`/user/${t.user_id}`} className="hover:text-neon-blue transition-colors">{t.user_nickname}</Link> ({t.user_email})</span>
                      </div>
                      <h3 className={`font-semibold text-ink-900 ${hasUserReply ? 'text-neon-blue' : ''}`}>{t.title}</h3>
                      <p className="text-sm text-ink-600 mt-1 line-clamp-1">{t.last_message_preview || t.content}</p>
                      <p className="text-xs text-ink-400 mt-1">
                        提交于 {fmtDateTime(t.created_at)}
                        {t.last_message_at && t.last_message_at !== t.created_at && (
                          <span className="ml-2">最后活跃 {fmtDateTime(t.last_message_at)}</span>
                        )}
                      </p>
                    </div>
                    <svg className="w-5 h-5 text-ink-400 shrink-0 self-center" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5l7 7-7 7"/>
                    </svg>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Pagination */}
      {!loading && tickets.length > 0 && (
        <div className="flex items-center justify-between mt-4">
          <p className="text-sm text-ink-500">
            共 {total} 条，第 {page} / {totalPages} 页
          </p>
          <div className="flex gap-2">
            <button
              onClick={() => load(page - 1, status, search)}
              disabled={page <= 1}
              className="btn-ghost disabled:opacity-50 text-sm px-3 py-1.5"
            >
              上一页
            </button>
            <button
              onClick={() => load(page + 1, status, search)}
              disabled={page >= totalPages}
              className="btn-ghost disabled:opacity-50 text-sm px-3 py-1.5"
            >
              下一页
            </button>
          </div>
        </div>
      )}

      {/* === Reset Confirmation Dialog (Step 1) === */}
      {resetStep === 1 && (
        <div className="fixed inset-0 z-[110] bg-black/40 backdrop-blur-sm flex items-center justify-center p-4 animate-fade-in" onClick={cancelReset}>
          <div className="card p-8 w-full max-w-md animate-modal-pop" onClick={e => e.stopPropagation()}>
            <div className="text-center mb-6">
              <div className="w-14 h-14 rounded-2xl bg-red-100 flex items-center justify-center mx-auto mb-4">
                <svg className="w-7 h-7 text-red-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z"/>
                </svg>
              </div>
              <h3 className="text-xl font-bold text-ink-900 mb-2">确认重置工单数据</h3>
              <p className="text-sm text-ink-600 leading-relaxed">
                此操作将<strong className="text-red-600">永久删除所有工单历史记录</strong>（包括工单内容和回复消息），并将工单编号重置为 1。
                <br/><span className="text-ink-400">此操作不可逆，请谨慎确认。</span>
              </p>
            </div>
            {resetCountdown > 0 ? (
              <button
                disabled
                className="w-full px-4 py-3 rounded-xl bg-ink-200 text-ink-400 text-sm font-medium cursor-not-allowed"
              >
                请等待 {resetCountdown} 秒...
              </button>
            ) : (
              <div className="flex gap-3">
                <button
                  onClick={cancelReset}
                  className="flex-1 px-4 py-3 rounded-xl border border-ink-200 text-ink-700 text-sm font-medium hover:bg-ink-50 transition-all"
                >
                  取消
                </button>
                <button
                  onClick={confirmReset}
                  className="flex-1 px-4 py-3 rounded-xl bg-red-600 text-white text-sm font-medium hover:bg-red-700 transition-all"
                >
                  确认重置
                </button>
              </div>
            )}
          </div>
        </div>
      )}

      {/* === Reset Verification Dialog (Step 2) === */}
      {resetStep === 2 && (
        <div className="fixed inset-0 z-[110] bg-black/40 backdrop-blur-sm flex items-center justify-center p-4 animate-fade-in" onClick={cancelReset}>
          <div className="card p-8 w-full max-w-md animate-modal-pop" onClick={e => e.stopPropagation()}>
            <div className="text-center mb-6">
              <div className="w-14 h-14 rounded-2xl bg-accent/10 border border-accent/15 flex items-center justify-center mx-auto mb-4 shadow-lg shadow-neon-blue/30">
                <svg className="w-7 h-7 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12l2 2 4-4m5.618-4.016A11.955 11.955 0 0112 2.944a11.955 11.955 0 01-8.618 3.04A12.02 12.02 0 003 9c0 5.591 3.824 10.29 9 11.622 5.176-1.332 9-6.03 9-11.622 0-1.042-.133-2.052-.382-3.016z"/>
                </svg>
              </div>
              <h3 className="text-xl font-bold text-ink-900 mb-2">身份验证</h3>
              <p className="text-sm text-ink-600">
                为确认是管理员本人操作，请完成滑动验证后获取邮箱验证码。
              </p>
            </div>

            {/* Step indicator */}
            <div className="flex items-center justify-center gap-2 mb-6">
              <div className="flex items-center gap-1.5">
                <div className="w-7 h-7 rounded-full bg-emerald-500 text-white flex items-center justify-center text-xs font-bold">
                  <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={3} d="M5 13l4 4L19 7"/>
                  </svg>
                </div>
                <span className="text-xs text-emerald-600 font-medium">滑动验证</span>
              </div>
              <div className="w-8 h-px bg-ink-200"/>
              <div className="flex items-center gap-1.5">
                <div className={`w-7 h-7 rounded-full ${captchaOpen ? 'bg-emerald-500' : 'bg-neon-blue'} text-white flex items-center justify-center text-xs font-bold`}>
                  2
                </div>
                <span className={`text-xs font-medium ${captchaOpen ? 'text-emerald-600' : 'text-neon-blue'}`}>邮箱验证</span>
              </div>
            </div>

            {/* Send code button */}
            <div className="mb-4">
              <button
                onClick={handleSendCode}
                disabled={resetSending || resetCountdown > 0}
                className="w-full px-4 py-3 rounded-xl bg-neon-blue/10 text-neon-blue text-sm font-medium hover:bg-neon-blue/20 disabled:opacity-50 disabled:cursor-not-allowed transition-all flex items-center justify-center gap-2"
              >
                {resetCountdown > 0 ? (
                  <>
                    <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z"/>
                    </svg>
                    验证码已发送（{resetCountdown}s 后可重发）
                  </>
                ) : resetSending ? (
                  <>
                    <div className="w-4 h-4 border-2 border-neon-blue border-t-transparent rounded-full animate-spin"/>
                    发送中...
                  </>
                ) : (
                  <>
                    <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3 8l7.89 5.26a2 2 0 002.22 0L21 8M5 19h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v10a2 2 0 002 2z"/>
                    </svg>
                    发送验证码至管理员邮箱
                  </>
                )}
              </button>
            </div>

            {/* Verification code input */}
            {resetCountdown > 0 || resetCode ? (
              <div className="mb-4">
                <label className="block text-sm font-medium text-ink-700 mb-1.5">邮箱验证码</label>
                <input
                  type="text"
                  className="input-field text-center text-lg tracking-widest"
                  placeholder="请输入6位验证码"
                  value={resetCode}
                  maxLength={6}
                  onChange={e => setResetCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                  onKeyDown={e => e.key === 'Enter' && executeReset()}
                />
              </div>
            ) : null}

            {resetError && (
              <div className="px-4 py-2.5 rounded-xl bg-red-50 text-red-600 text-sm mb-4">{resetError}</div>
            )}

            <div className="flex gap-3">
              <button
                onClick={cancelReset}
                className="flex-1 px-4 py-3 rounded-xl border border-ink-200 text-ink-700 text-sm font-medium hover:bg-ink-50 transition-all"
              >
                取消
              </button>
              <button
                onClick={executeReset}
                disabled={resetLoading || !resetCode.trim()}
                className="flex-1 px-4 py-3 rounded-xl bg-red-600 text-white text-sm font-medium hover:bg-red-700 disabled:opacity-50 disabled:cursor-not-allowed transition-all"
              >
                {resetLoading ? (
                  <span className="flex items-center justify-center gap-2">
                    <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin"/>
                    重置中...
                  </span>
                ) : '执行重置'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Corptcha 人机验证（替代原滑块验证） */}
      <CorptchaModal
        open={captchaOpen}
        purpose="admin"
        title="人机验证"
        hint="获取管理员重置验证码前，请先完成人机验证。"
        onVerify={handleCaptchaVerify}
        onClose={() => setCaptchaOpen(false)}
      />
    </div>
  );
}
