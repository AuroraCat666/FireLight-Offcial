import {useEffect, useState, useCallback, useRef} from'react';
import {messages as msgApi} from'../api';
import {useUI} from'../components/UIProvider.jsx';
import {fmtDateTime} from'../utils/date.js';
import resolveImageUrl from'../utils/imageUrl.js';
import Icon from'../components/Icon.jsx';

const CATEGORY_ICONS = {
 tournament: {icon:'M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z', color:'text-neon-blue'},
 review: {icon:'M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z', color:'text-emerald-500'},
 ticket: {icon:'M18.364 5.636l-3.536 3.536m0 5.656l3.536 3.536M9.172 9.172L5.636 5.636m3.536 9.192l-3.536 3.536M21 12a9 9 0 11-18 0 9 9 0 0118 0zm-5 0a4 4 0 11-8 0 4 4 0 018 0z', color:'text-neon-purple'},
 ban: {icon:'M18.364 18.364A9 9 0 005.636 5.636m12.728 12.728A9 9 0 015.636 5.636m12.728 12.728L5.636 5.636', color:'text-red-500'},
 promotion: {icon:'M13 7h8m0 0v8m0-8l-8 8-4-4-6 6', color:'text-emerald-500'},
 admin: {icon:'M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z', color:'text-neon-indigo'},
};

export default function Messages() {
 const {toast, confirm} = useUI();
 const [messages, setMessages] = useState([]);
 const [loading, setLoading] = useState(true);
 const [page, setPage] = useState(1);
 const [total, setTotal] = useState(0);
 const [selectedMsg, setSelectedMsg] = useState(null);
 const [loadError, setLoadError] = useState('');
 const detailRef = useRef(null);
 const PAGE_SIZE = 20;

 const load = useCallback((p) => {
 setLoading(true);
 msgApi.list({page: p, pageSize: PAGE_SIZE})
 .then(({data}) => {
 setMessages(data?.messages || []);
 setTotal(data.total);
 setPage(data.page);
})
 .catch((err) => {
   setLoadError(err.response?.data?.error || '消息加载失败，请稍后重试');
 })
 .finally(() => setLoading(false));
}, []);

 useEffect(() => {load(1);}, [load]);

  // Auto-refresh current page while open (matches Navbar's 30s unread poll)
  useEffect(() => {
  const timer = setInterval(() => { load(page); }, 30000);
  return () => clearInterval(timer);
}, [load, page]);

 const totalPages = Math.ceil(total / PAGE_SIZE) || 1;

 const handleClick = async (msg) => {
 if (!msg.is_read) {
 try {
 await msgApi.markRead(msg.id);
 setMessages(prev => prev.map(m => m.id === msg.id ? {...m, is_read: 1} : m));
} catch {}
}
 setSelectedMsg(msg);
 // 小屏（两栏堆叠）时自动滚动到右侧详情
 if (window.innerWidth < 1024) {
   setTimeout(() => detailRef.current?.scrollIntoView({behavior:'smooth', block:'start'}), 60);
 }
};

 const handleClaim = async (msgId) => {
 try {
   const {data} = await msgApi.claimAttachment(msgId);
   const patch = m => m.id === msgId
     ? {...m, attachment_claimed: 1, medal_owned: data.already_claimed ? m.medal_owned : 1}
     : m;
   setMessages(prev => prev.map(patch));
   setSelectedMsg(prev => (prev && prev.id === msgId
     ? {...prev, attachment_claimed: 1, medal_owned: data.already_claimed ? prev.medal_owned : 1}
     : prev));
   if (data.already_claimed) {
     toast.info('该附件已领取过，不能重复领取');
   } else {
     toast.success(data.already_owned ? '附件已领取（该勋章你早已拥有）' : `已领取勋章「${data.medal?.name}」`);
   }
 } catch (err) {
   toast.error(err.response?.data?.error || '领取失败');
 }
};

 const handleMarkAllRead = async () => {
 try {
 await msgApi.markAllRead();
 setMessages(prev => prev.map(m => ({...m, is_read: 1})));
 toast.success('已全部标记为已读');
} catch {
 toast.error('操作失败');
}
};

 const handleDelete = async (msgId, e) => {
 e.stopPropagation();
 const target = messages.find(m => m.id === msgId);
 if (target?.medal_id && !target.attachment_claimed) {
   toast.error('请先领取附件勋章后再删除');
   return;
 }
 const confirmed = await confirm({
 title:'确认删除',
 message:'确定要删除这条消息吗？此操作不可恢复。',
 confirmText:'删除',
 cancelText:'取消',
 danger: true,
});
 if (!confirmed) return;
 try {
 await msgApi.delete(msgId);
 setMessages(prev => prev.filter(m => m.id !== msgId));
 setTotal(prev => prev - 1);
 toast.success('已删除');
} catch (err) {
 toast.error(err.response?.data?.error ||'删除失败');
}
};

 const handleDeleteAllRead = async () => {
 const readCount = messages.filter(m => m.is_read).length;
 if (readCount === 0) {
 toast.info('没有可删除的已读消息');
 return;
}
 const confirmed = await confirm({
 title:'确认删除全部已读',
 message:`确定要删除全部 ${readCount} 条已读消息吗？此操作不可恢复。`,
 confirmText:'删除',
 cancelText:'取消',
 danger: true,
});
 if (!confirmed) return;
 try {
 const {data} = await msgApi.deleteAllRead();
 const removed = (data.deleted || 0) + (data.dismissed || 0);
 if (data.skipped > 0) {
   toast.info(`已删除 ${removed} 条，${data.skipped} 条含未领附件已跳过`);
 } else {
   toast.success(`已删除 ${removed} 条已读消息`);
 }
 load(page);
} catch (err) {
 toast.error(err.response?.data?.error ||'删除失败');
}
};

 const getCatIcon = (cat) => CATEGORY_ICONS[cat] || CATEGORY_ICONS.admin;

 return (
 <div className="w-full max-w-6xl mx-auto px-4 sm:px-6 relative z-10">
 {/* 页头 */}
 <div className="flex items-center justify-between mb-6">
 <h1 className="text-2xl font-bold text-ink-900">站内信</h1>
 <div className="flex items-center gap-2">
 {messages.some(m => !m.is_read) && (
 <button onClick={handleMarkAllRead} className="btn-soft">
 <Icon name="check" className="w-4 h-4" strokeWidth={1.5} />
 全部已读
 </button>
)}
 {messages.some(m => m.is_read) && (
 <button onClick={handleDeleteAllRead} className="btn-ghost text-sm text-red-600">
 <Icon name="trash" className="w-4 h-4" strokeWidth={1.5} />
 删除已读
 </button>
)}
 </div>
 </div>

 {/* 两栏：左消息列表 + 右消息详情（小屏堆叠） */}
 <div className="grid grid-cols-1 lg:grid-cols-3 gap-4 lg:gap-5 items-start">
 {/* 左栏：消息列表 */}
 <div className="panel flex flex-col lg:col-span-1 lg:max-h-[calc(100dvh_-_13rem)]">
 <div className="panel-head shrink-0">
 <Icon name="mail" className="w-5 h-5 text-accent-deep" strokeWidth={1.5} />
 <h2 className="panel-title">消息列表</h2>
 </div>
 <div className="flex-1 min-h-0 overflow-y-auto divide-y divide-ink-100">
 {loading ? (
 <div className="p-12 text-center text-ink-500">加载中...</div>
) : loadError ? (
 <div className="p-8 text-center">
   <p className="text-sm text-rose-400 font-medium">{loadError}</p>
   <button onClick={() => load(1)} className="btn-soft mt-3">重试</button>
 </div>
) : messages.length === 0 ? (
 <div className="p-12 flex flex-col items-center justify-center min-h-[240px] text-center text-ink-500">
<Icon name="inbox" className="w-16 h-16 mb-4 text-ink-300" strokeWidth={1.5} />
  <p className="text-base font-medium">暂无消息</p>
 <p className="text-sm text-ink-400 mt-1">当有新通知时会显示在这里</p>
 </div>
) : (
 messages.map((msg, i) => {
 const ci = getCatIcon(msg.category);
 return (
 <div
 key={msg.id}
 onClick={() => handleClick(msg)}
 className={`flex items-start gap-3 px-4 py-3.5 cursor-pointer transition-colors hover:bg-ink-50/70 animate-slide-up ${
 !msg.is_read ?'bg-accent-strong/[0.05]':''
}`}
 style={{animationDelay:`${i * 40}ms`}}
 >
 <div className={`w-10 h-10 rounded-xl bg-ink-100 flex items-center justify-center shrink-0 ${ci.color}`}>
 <svg className="w-5 h-5"fill="none"stroke="currentColor"viewBox="0 0 24 24"><path strokeLinecap="round"strokeLinejoin="round"strokeWidth={1.5} d={ci.icon} /></svg>
 </div>
 <div className="flex-1 min-w-0">
 <div className="flex items-center gap-2">
 {!msg.is_read && <span className="w-2 h-2 rounded-full bg-accent-strong shrink-0"/>}
 <h3 className={`text-sm truncate ${!msg.is_read ?'font-bold text-ink-900':'font-medium text-ink-700'}`}>{msg.title}</h3>
 {msg.is_all === 1 && <span className="px-1.5 py-0.5 rounded text-[10px] bg-neon-purple/10 text-neon-purple font-medium shrink-0">广播</span>}
 {msg.medal_id && (
   <span
     className={`shrink-0 inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] font-semibold ${
       msg.attachment_claimed ? 'bg-emerald-400/15 text-emerald-700' : 'bg-amber-400/15 text-amber-700'
     }`}
     title={msg.attachment_claimed ? '附件已领取' : '有附件待领取'}
   >
     <Icon name="medal" className="w-3 h-3" strokeWidth={2.2} />
     {msg.attachment_claimed ? (msg.medal_owned ? '已领取' : '已收回') : '待领取'}
   </span>
 )}
 </div>
 <p className="text-xs text-ink-500 mt-0.5 line-clamp-1">{msg.content}</p>
 <p className="text-[11px] text-ink-400 mt-1">{fmtDateTime(msg.created_at)}</p>
 </div>
<button
  onClick={(e) => handleDelete(msg.id, e)}
  className={`shrink-0 w-8 h-8 rounded-lg flex items-center justify-center transition-colors ${
    msg.medal_id && !msg.attachment_claimed
      ? 'text-ink-300 cursor-not-allowed'
      : 'text-ink-400 hover:text-red-500 hover:bg-red-50'
  }`}
  title={msg.medal_id && !msg.attachment_claimed ? '请先领取附件' : '删除'}
  >
  <Icon name="trash" className="w-4 h-4" strokeWidth={1.5} />
  </button>
 </div>
);
})
)}
 </div>
 </div>

 {/* 右栏：消息详情 */}
 <div ref={detailRef} className="panel flex flex-col lg:col-span-2 min-h-[320px] scroll-mt-24">
 {selectedMsg ? (
 <>
 <div className="panel-head shrink-0">
 <div className={`w-10 h-10 rounded-xl bg-ink-100 flex items-center justify-center shrink-0 ${getCatIcon(selectedMsg.category).color}`}>
 <svg className="w-5 h-5"fill="none"stroke="currentColor"viewBox="0 0 24 24"><path strokeLinecap="round"strokeLinejoin="round"strokeWidth={1.5} d={getCatIcon(selectedMsg.category).icon} /></svg>
 </div>
 <div className="min-w-0">
 <h2 className="panel-title truncate">{selectedMsg.title}</h2>
 <p className="text-xs text-ink-500 mt-0.5">{fmtDateTime(selectedMsg.created_at)}</p>
 </div>
 </div>
 <div className="panel-body flex-1">
 <p className="text-sm text-ink-700 whitespace-pre-wrap leading-relaxed">{selectedMsg.content}</p>

 {selectedMsg.medal_id && (
   <div className="mt-5 rounded-2xl border border-white/70 bg-white/60 p-4">
     <div className="flex items-center gap-2 mb-3">
       <Icon name="medal" className="w-4 h-4 text-accent-deep" strokeWidth={2} />
       <span className="text-xs font-bold tracking-[0.12em] uppercase text-accent-deep">附件勋章</span>
       {selectedMsg.attachment_claimed
         ? <span className="chip chip-success ml-auto"><Icon name="check" className="w-3 h-3" strokeWidth={2.6} />已领取</span>
         : <span className="chip chip-warn ml-auto">待领取</span>}
     </div>
     <div className="flex items-center gap-4">
       {selectedMsg.medal_image ? (
         <img src={resolveImageUrl(selectedMsg.medal_image)} alt={selectedMsg.medal_name}
           className="w-16 h-16 rounded-2xl object-cover border border-white/80 shadow-[0_6px_16px_-8px_rgba(23,20,48,0.35)]" />
       ) : (
         <div className="w-16 h-16 rounded-2xl bg-accent/10 border border-accent/15 flex items-center justify-center text-accent-deep shadow-[0_6px_16px_-8px_rgba(109,91,245,0.7)]">
           <Icon name="medal" className="w-8 h-8" />
         </div>
       )}
       <div className="min-w-0 flex-1">
         <p className="font-bold text-ink-900 truncate">{selectedMsg.medal_name}</p>
         {selectedMsg.medal_description && (
           <p className="text-xs text-ink-500 mt-1 line-clamp-2">{selectedMsg.medal_description}</p>
         )}
       </div>
     </div>
     {!selectedMsg.attachment_claimed && (
       <button onClick={() => handleClaim(selectedMsg.id)} className="btn-primary w-full mt-4 text-sm">
         <Icon name="sparkles" className="w-4 h-4" strokeWidth={2} />
         领取附件
       </button>
     )}
     {selectedMsg.attachment_claimed ? (
       selectedMsg.medal_owned ? (
         <p className="mt-3 text-xs text-center text-ink-400">附件已收入你的勋章墙</p>
       ) : (
         <p className="mt-3 text-xs text-center text-amber-400/90">
           该勋章已被管理员收回（附件为一次性领取，不可重复领取）
         </p>
       )
     ) : null}
   </div>
 )}

 {selectedMsg.sender_name && (
 <p className="text-xs text-ink-400 mt-6 pt-3 border-t border-ink-200">发送人：{selectedMsg.sender_name}</p>
)}
 </div>
 </>
 ) : (
 <div className="flex-1 flex flex-col items-center justify-center p-12 text-center text-ink-500">
 <Icon name="mail" className="w-14 h-14 mb-4 text-ink-300" strokeWidth={1.5} />
 <p className="text-base font-medium">选择一条消息</p>
 <p className="text-sm text-ink-400 mt-1">点击左侧列表中的消息，在这里查看完整内容</p>
 </div>
 )}
 </div>
 </div>

 {/* Pagination */}
 {total > PAGE_SIZE && (
 <div className="flex items-center justify-between mt-4">
 <p className="text-sm text-ink-500">共 {total} 条，第 {page}/{totalPages} 页</p>
 <div className="flex items-center gap-1">
 <button onClick={() => load(page - 1)} disabled={page === 1} className="btn-ghost text-sm disabled:opacity-40 disabled:pointer-events-none">上一页</button>
 <button onClick={() => load(page + 1)} disabled={page === totalPages} className="btn-ghost text-sm disabled:opacity-40 disabled:pointer-events-none">下一页</button>
 </div>
 </div>
)}
 </div>
);
}
