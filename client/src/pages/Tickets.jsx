import {useState, useEffect, useRef} from'react';
import {Link, useNavigate} from'react-router-dom';
import {tickets as ticketApi} from'../api';
import {useUI} from'../components/UIProvider.jsx';
import {fmtDateTime} from'../utils/date.js';

export default function Tickets() {
 const {toast} = useUI();
 const navigate = useNavigate();
  const [tickets, setTickets] = useState([]);
  const [loading, setLoading] = useState(true);
  const pollRef = useRef(null);

  const statusMap = {
 pending: {label:'处理中', cls:'bg-amber-100 text-amber-700'},
 resolved: {label:'已解决', cls:'bg-emerald-100 text-emerald-700'},
 closed: {label:'已关闭', cls:'bg-ink-100 text-ink-500'},
};

  // 初始加载
  useEffect(() => {
    loadTickets();
  }, []);

  // 轮询刷新（实时更新工单列表状态）
  useEffect(() => {
    pollRef.current = setInterval(() => {
      loadTicketsSilent();
    }, 5000);

    return () => {
      if (pollRef.current) {
        clearInterval(pollRef.current);
      }
    };
  }, []);

  const loadTickets = async () => {
    setLoading(true);
    try {
      const {data} = await ticketApi.my();
      setTickets(data.tickets || []);
    } catch (err) {
      toast.error(err.response?.data?.error || '加载工单失败');
    } finally {
      setLoading(false);
    }
  };

  const loadTicketsSilent = async () => {
    try {
      const {data} = await ticketApi.my();
      setTickets(data.tickets || []);
    } catch (err) {
      // 静默失败，不打扰用户
    }
  };

 return (
 <div className="w-full max-w-6xl mx-auto px-4 sm:px-6 relative z-10">
 <div className="flex items-center justify-between mb-6">
 <div>
 <h1 className="text-2xl font-bold text-ink-900">工单中心</h1>
 <p className="text-sm text-ink-500 mt-1">提交并追踪你的工单处理进度</p>
 </div>
 <Link
 to="/tickets/new"
 className="btn-primary inline-flex items-center gap-2"
 >
 <svg className="w-4 h-4"fill="none"stroke="currentColor"viewBox="0 0 24 24">
 <path strokeLinecap="round"strokeLinejoin="round"strokeWidth={2} d="M12 4v16m8-8H4"/>
 </svg>
 提交新工单
 </Link>
 </div>

 {loading ? (
 <div className="panel p-12 text-center">
 <div className="w-8 h-8 border-2 border-neon-blue border-t-transparent rounded-full animate-spin mx-auto mb-3"/>
 <p className="text-ink-500">加载中...</p>
 </div>
) : tickets.length === 0 ? (
 <div className="panel p-12 flex flex-col items-center justify-center min-h-[240px] text-center text-ink-500">
 <svg className="w-14 h-14 mb-4 text-ink-300"fill="none"stroke="currentColor"viewBox="0 0 24 24">
 <path strokeLinecap="round"strokeLinejoin="round"strokeWidth={1.5} d="M3 9V7a2 2 0 012-2h14a2 2 0 012 2v2a3 3 0 000 6v2a2 2 0 01-2 2H5a2 2 0 01-2-2v-2a3 3 0 000-6zM9 5v14"/>
 </svg>
 <p>暂无工单记录</p>
 <p className="text-sm mt-1">遇到问题？点击右上角按钮提交工单</p>
 </div>
) : (
 <div className="space-y-3">
 {tickets.map(t => {
 const st = statusMap[t.status] || statusMap.pending;
 return (
 <div
 key={t.id}
 onClick={() => navigate(`/tickets/${t.id}`)}
 className="panel p-5 flex items-center gap-4 cursor-pointer transition-all hover:shadow-lg hover:-translate-y-0.5"
 >
 <div className="w-11 h-11 rounded-2xl bg-gradient-to-br from-accent-strong to-accent-soft text-white flex items-center justify-center shrink-0">
 <svg className="w-5 h-5"fill="none"stroke="currentColor"viewBox="0 0 24 24">
 <path strokeLinecap="round"strokeLinejoin="round"strokeWidth={1.5} d="M3 9V7a2 2 0 012-2h14a2 2 0 012 2v2a3 3 0 000 6v2a2 2 0 01-2 2H5a2 2 0 01-2-2v-2a3 3 0 000-6zM9 5v14"/>
 </svg>
 </div>
 <div className="flex-1 min-w-0">
 <div className="flex items-center gap-2 mb-1">
 <h3 className="font-semibold text-ink-900 truncate">{t.title}</h3>
 <span className={`px-2 py-0.5 rounded-full text-xs font-medium shrink-0 ${st.cls}`}>
 {st.label}
 </span>
 </div>
 <p className="text-sm text-ink-500 line-clamp-2">{t.last_message_preview || t.content}</p>
 <p className="text-xs text-ink-400 mt-2 flex items-center gap-1">
 <svg className="w-3.5 h-3.5 shrink-0"fill="none"stroke="currentColor"viewBox="0 0 24 24">
 <path strokeLinecap="round"strokeLinejoin="round"strokeWidth={2} d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z"/>
 </svg>
 提交于 {fmtDateTime(t.created_at)}
 {t.last_message_at && t.last_message_at !== t.created_at && (
 <span className="ml-2">最后活跃 {fmtDateTime(t.last_message_at)}</span>
 )}
 </p>
 </div>
 <div className="w-9 h-9 rounded-full bg-ink-100 flex items-center justify-center shrink-0">
 <svg className="w-5 h-5 text-ink-400"fill="none"stroke="currentColor"viewBox="0 0 24 24">
 <path strokeLinecap="round"strokeLinejoin="round"strokeWidth={2} d="M9 5l7 7-7 7"/>
 </svg>
 </div>
 </div>
);
})}
 </div>
)}
 </div>
);
}
