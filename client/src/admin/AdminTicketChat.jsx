import {useState, useEffect, useRef} from'react';
import {useParams, useNavigate, Link} from'react-router-dom';
import {tickets as ticketApi} from'../api';
import {useUI} from'../components/UIProvider.jsx';
import {fmtDateTime} from'../utils/date.js';
import {useModalBehavior} from'../utils/useModal.js';

const statusMap = {
 pending: {label:'待处理', cls:'bg-amber-100 text-amber-700'},
 resolved: {label:'已解决', cls:'bg-emerald-100 text-emerald-700'},
 closed: {label:'已关闭', cls:'bg-ink-100 text-ink-500'},
};

export default function AdminTicketChat() {
 const {id} = useParams();
 const navigate = useNavigate();
 const {toast} = useUI();
 const [ticket, setTicket] = useState(null);
 const [messages, setMessages] = useState([]);
 const [loading, setLoading] = useState(true);
 const [sending, setSending] = useState(false);
 const [input, setInput] = useState('');
const [showResolveConfirm, setShowResolveConfirm] = useState(false);
  const [showCloseConfirm, setShowCloseConfirm] = useState(false);
  useModalBehavior(showResolveConfirm, () => setShowResolveConfirm(false));
  useModalBehavior(showCloseConfirm, () => setShowCloseConfirm(false));
const messagesEndRef = useRef(null);
  const pollRef = useRef(null);
  const messagesRef = useRef(null);
  const lastCountRef = useRef(0);
  const nearBottomRef = useRef(true);
  const [unreadCount, setUnreadCount] = useState(0);

  const scrollToBottom = () => {
  const el = messagesRef.current;
  if (el) el.scrollTo({top: el.scrollHeight, behavior:'smooth'});
};

  // Track whether the user is reading near the bottom (don't yank them down)
  useEffect(() => {
  const el = messagesRef.current;
  if (!el) return;
  const onScroll = () => {
  const near = el.scrollHeight - el.scrollTop - el.clientHeight < 100;
  nearBottomRef.current = near;
  if (near) setUnreadCount(0);
  };
  el.addEventListener('scroll', onScroll, {passive: true});
  return () => el.removeEventListener('scroll', onScroll);
}, []);

  // Never auto-scroll: count new messages and show the badge
  useEffect(() => {
  if (!messages.length) return;
  const prev = lastCountRef.current;
  lastCountRef.current = messages.length;
  const grew = messages.length - prev;
  if (grew > 0) {
  setUnreadCount(c => c + grew);
  }
}, [messages]);

 const load = async () => {
 setLoading(true);
 try {
 const {data} = await ticketApi.adminGet(id);
 setTicket(data.ticket);
 setMessages(data.messages || []);
} catch (err) {
 toast.error(err.response?.data?.error ||'加载工单失败');
} finally {
 setLoading(false);
}
};

 const loadMessages = async () => {
 try {
 const {data} = await ticketApi.adminGet(id);
 if (data.messages) {
 setMessages(data.messages);
 setTicket(data.ticket);
}
} catch (err) {
 // 静默失败
}
};

useEffect(() => {
  load();
}, [id]);

 // 轮询刷新消息（实时查看用户新回复）
 useEffect(() => {
 if (!id) return;

 pollRef.current = setInterval(() => {
 loadMessages();
}, 3000);

 return () => {
 if (pollRef.current) {
 clearInterval(pollRef.current);
}
};
}, [id]);

 const handleSend = async () => {
 if (!input.trim() || sending) return;
 setSending(true);
 try {
 const {data} = await ticketApi.adminSendMessage(id, {
 content: input.trim(),
 status:'pending',
});
setTicket(data.ticket);
  setMessages(data.messages);
  setInput('');
  toast.success('回复成功');
} catch (err) {
 toast.error(err.response?.data?.error ||'发送失败');
} finally {
 setSending(false);
}
};

 const handleResolve = async () => {
 try {
 await ticketApi.resolve(id);
 toast.success('工单已标记为已解决');
 setShowResolveConfirm(false);
 load();
} catch (err) {
 toast.error(err.response?.data?.error ||'操作失败');
}
};

 const handleClose = async () => {
 try {
 await ticketApi.adminClose(id);
 toast.success('工单已关闭');
 setShowCloseConfirm(false);
 load();
} catch (err) {
 toast.error(err.response?.data?.error ||'关闭失败');
}
};

 if (loading) {
 return (
 <div className="h-full flex items-center justify-center">
 <div className="text-center">
 <div className="w-8 h-8 border-2 border-neon-blue border-t-transparent rounded-full animate-spin mx-auto mb-3"/>
 <p className="text-ink-500">加载中...</p>
 </div>
 </div>
);
}

 if (!ticket) {
 return (
 <div className="h-full flex items-center justify-center">
 <div className="text-center">
 <p className="text-ink-500">工单不存在</p>
 <button onClick={() => navigate('/admin/tickets')} className="btn-primary mt-4">
 返回工单列表
 </button>
 </div>
 </div>
);
}

 const st = statusMap[ticket.status] || statusMap.pending;
 const isClosed = ticket.status ==='closed';

return (
  <div className="w-full max-w-4xl mx-auto h-[calc(100dvh-6rem)] md:h-[calc(100dvh-7rem)] lg:h-[calc(100dvh-8rem)] flex flex-col relative">
  {/* New messages badge */}
  {unreadCount > 0 && (
  <button
  type="button"
  onClick={() => { setUnreadCount(0); const el = messagesRef.current; if (el) el.scrollTo({top: el.scrollHeight, behavior:'smooth'}); }}
  className="absolute left-1/2 -translate-x-1/2 bottom-[5.5rem] z-10 px-4 py-2 rounded-full bg-ink-900/85 text-white text-sm shadow-lg backdrop-blur flex items-center gap-1.5 animate-fade-in hover:bg-ink-900 transition-colors"
  >
  <svg className="w-4 h-4"fill="none"stroke="currentColor"viewBox="0 0 24 24"><path strokeLinecap="round"strokeLinejoin="round"strokeWidth={2} d="M19 14l-7 7m0 0l-7-7m7 7V3"/></svg>
  {unreadCount} 条新消息
  </button>
  )}
  {/* Header */}
  <div className="flex items-center justify-between gap-3 pt-0 pb-4 shrink-0">
 <div className="flex items-center gap-3">
 <button
 onClick={() => navigate('/admin/tickets')}
 className="p-2 rounded-lg hover:bg-ink-100 transition-colors"
 >
 <svg className="w-5 h-5"fill="none"stroke="currentColor"viewBox="0 0 24 24">
 <path strokeLinecap="round"strokeLinejoin="round"strokeWidth={2} d="M15 19l-7-7 7-7"/>
 </svg>
 </button>
 <div className="min-w-0">
 <div className="flex items-center gap-2">
 <h1 className="text-lg font-bold text-ink-900 truncate">{ticket.title}</h1>
 <span className={`px-2 py-0.5 rounded-full text-xs font-medium ${st.cls}`}>{st.label}</span>
 </div>
<p className="text-xs text-ink-400 mt-0.5">
  #{ticket.id} · <Link to={`/user/${ticket.user_id}`} className="hover:text-neon-blue transition-colors">{ticket.user_nickname}</Link> ({ticket.user_email}) · {fmtDateTime(ticket.created_at)}
  </p>
 </div>
 </div>

 {/* Action buttons */}
 {!isClosed && (
 <div className="flex items-center gap-2">
 <button
 onClick={() => setShowResolveConfirm(true)}
 className="shrink-0 px-3 py-1.5 rounded-lg text-sm bg-emerald-50 text-emerald-600 hover:bg-emerald-100 transition-colors"
 >
 解决工单
 </button>
 <button
 onClick={() => setShowCloseConfirm(true)}
 className="shrink-0 px-3 py-1.5 rounded-lg text-sm bg-red-50 text-red-600 hover:bg-red-100 transition-colors"
 >
 关闭工单
 </button>
 </div>
)}
 </div>

 {/* Resolve confirm dialog */}
 {showResolveConfirm && (
 <div className="fixed inset-0 z-[110] bg-black/30 backdrop-blur-sm flex items-center justify-center p-4 animate-fade-in">
 <div
 className="card p-6 w-full max-w-sm animate-modal-pop"
 onClick={e => e.stopPropagation()}
 >
 <h3 className="text-lg font-bold text-ink-900 mb-2">
 确认解决工单
 </h3>
 <p className="text-sm text-ink-500 mb-6">
 确定将此工单标记为已解决吗？用户仍可继续回复。
 </p>
 <div className="flex justify-end gap-2">
 <button
 onClick={() => setShowResolveConfirm(false)}
 className="px-4 py-2 rounded-lg text-sm bg-ink-100 text-ink-600 hover:bg-ink-200 transition-colors"
 >
 取消
 </button>
 <button
 onClick={handleResolve}
 className="px-4 py-2 rounded-lg text-sm bg-emerald-500 text-white hover:bg-emerald-600 transition-colors"
 >
 确认解决
 </button>
 </div>
 </div>
 </div>
)}

 {/* Close confirm dialog */}
 {showCloseConfirm && (
 <div className="fixed inset-0 z-[110] bg-black/30 backdrop-blur-sm flex items-center justify-center p-4 animate-fade-in">
 <div
 className="card p-6 w-full max-w-sm animate-modal-pop"
 onClick={e => e.stopPropagation()}
 >
 <h3 className="text-lg font-bold text-ink-900 mb-2">
 确认关闭工单
 </h3>
 <p className="text-sm text-ink-500 mb-6">
 确定关闭此工单吗？关闭后用户将无法继续回复。
 </p>
 <div className="flex justify-end gap-2">
 <button
 onClick={() => setShowCloseConfirm(false)}
 className="px-4 py-2 rounded-lg text-sm bg-ink-100 text-ink-600 hover:bg-ink-200 transition-colors"
 >
 取消
 </button>
 <button
 onClick={handleClose}
 className="px-4 py-2 rounded-lg text-sm bg-red-500 text-white hover:bg-red-600 transition-colors"
 >
 确认关闭
 </button>
 </div>
 </div>
 </div>
)}

 {/* Messages */}
 <div ref={messagesRef} className="flex-1 overflow-y-auto space-y-4 pr-1 card p-4 min-h-0">
 {messages.length === 0 && (
 <div className="text-center py-4 text-ink-400 text-sm">
 <p className="mb-1">暂无消息</p>
 <p className="text-xs">管理员开始你的回复吧</p>
 </div>
)}
 {messages.map((msg) => {
 const isUser = msg.sender_role !=='admin';
 const isAuto = msg.is_auto === 1;
 return (
 <div key={msg.id} className={`flex ${isUser ?'justify-end':'justify-start'}`}>
 <div className={`max-w-[80%] ${isUser ?'order-2':'order-1'}`}>
 {/* Sender name */}
 <div className={`flex items-center gap-1.5 mb-1 text-xs ${isUser ?'justify-end':'justify-start'}`}>
 <span className="font-medium text-ink-600">{msg.sender_name || (isUser ?'用户':'管理员')}</span>
 {!isUser && !isAuto && (
 <span className="px-1.5 py-0.5 rounded bg-purple-100 text-purple-700 text-[10px] font-medium">管理员</span>
 )}
 {isAuto && (
 <span className="px-1.5 py-0.5 rounded bg-amber-100 text-amber-700 text-[10px] font-medium">自动回复</span>
 )}
 <span className="text-ink-300">{fmtDateTime(msg.created_at)}</span>
 </div>
 <div
 className={`px-4 py-2.5 rounded-2xl text-sm whitespace-pre-wrap ${
 !isUser
 ?'bg-neon-blue text-white rounded-br-md'
 :'bg-ink-100 text-ink-800 rounded-bl-md'
 }`}
 >
 {msg.content}
 </div>
 </div>
 </div>
 );
 })}
 <div ref={messagesEndRef} />
 </div>

  {/* Input */}
  <div className="shrink-0 py-3 border-t border-ink-200 bg-white/60 backdrop-blur rounded-b-2xl">
  {isClosed ? (
  <div className="text-center py-3 text-ink-400 text-sm">
  该工单已关闭
  </div>
  ) : (
  <div className="flex gap-2">
  <textarea
  className="input-field flex-1 min-h-[48px] max-h-[120px] resize-none"
  placeholder="输入回复内容..."
 value={input}
 onChange={(e) => setInput(e.target.value)}
 onKeyDown={(e) => {
 if (e.key ==='Enter'&& !e.shiftKey) {
 e.preventDefault();
 handleSend();
}
}}
 />
 <button
 onClick={handleSend}
 disabled={sending || !input.trim()}
 className="btn-primary px-4 disabled:opacity-50"
 >
 {sending ?'发送中...':'发送'}
 </button>
 </div>
)}
 </div>
 </div>
 );
}
