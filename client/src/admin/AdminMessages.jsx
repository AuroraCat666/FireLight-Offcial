import {useEffect, useState, useCallback} from'react';
import {admin as adminApi, medals as medalsApi} from'../api';
import {useUI} from'../components/UIProvider.jsx';
import {fmtDateTime} from'../utils/date.js';

export default function AdminMessages() {
 const {toast} = useUI();
 const [tab, setTab] = useState('send');

 // Send form state
 const [targetMode, setTargetMode] = useState('all'); //'all'|'select'
 const [recipients, setRecipients] = useState([]); // selected user objects
 const [recipientSearch, setRecipientSearch] = useState('');
 const [searchResults, setSearchResults] = useState([]);
 const [searching, setSearching] = useState(false);
 const [title, setTitle] = useState('');
 const [content, setContent] = useState('');
 const [sending, setSending] = useState(false);
 // 附件勋章
 const [medals, setMedals] = useState([]);
 const [attachmentMedalId, setAttachmentMedalId] = useState('');

 // Message list state
 const [messages, setMessages] = useState([]);
 const [total, setTotal] = useState(0);
 const [page, setPage] = useState(1);
 const [loading, setLoading] = useState(true);
 const PAGE_SIZE = 20;

 const loadMessages = useCallback((p) => {
 setLoading(true);
 adminApi.messages({page: p, pageSize: PAGE_SIZE})
 .then(({data}) => {
 setMessages(data?.messages || []);
 setTotal(data.total);
 setPage(data.page);
})
 .catch(() => {})
 .finally(() => setLoading(false));
}, []);

 useEffect(() => {
 if (tab ==='list') loadMessages(1);
}, [tab, loadMessages]);

 // 加载可选附件勋章
 useEffect(() => {
 medalsApi.adminList()
 .then(({data}) => setMedals(data?.medals || []))
 .catch(() => {});
}, []);

 const totalPages = Math.ceil(total / PAGE_SIZE) || 1;

 const handleRecipientSearch = (q) => {
 setRecipientSearch(q);
 if (!q.trim()) {setSearchResults([]); return;}
 setSearching(true);
 adminApi.messageRecipients(q)
 .then(({data}) => setSearchResults(data?.users || []))
 .catch(() => {})
 .finally(() => setSearching(false));
};

 const addRecipient = (u) => {
 if (!recipients.find(r => r.id === u.id)) {
 setRecipients([...recipients, u]);
}
 setRecipientSearch('');
 setSearchResults([]);
};

 const removeRecipient = (id) => {
 setRecipients(recipients.filter(r => r.id !== id));
};

 const handleSend = async () => {
 if (!title.trim() || !content.trim()) {
 toast.error('请填写标题和内容');
 return;
}
 if (targetMode ==='select'&& recipients.length === 0) {
 toast.error('请至少选择一个用户');
 return;
}
 setSending(true);
 try {
 await adminApi.sendMessage({
 title: title.trim(),
 content: content.trim(),
 recipient_ids: targetMode ==='all'? [] : recipients.map(r => r.id),
 attachment_medal_id: attachmentMedalId ? Number(attachmentMedalId) : undefined,
});
 toast.success(targetMode ==='all'?'广播消息已发送':`消息已发送给 ${recipients.length} 位用户`);
 setTitle('');
 setContent('');
 setRecipients([]);
 setTargetMode('all');
 setAttachmentMedalId('');
} catch (err) {
 toast.error(err.response?.data?.error ||'发送失败');
} finally {
 setSending(false);
}
};

 return (
 <div className="animate-fade-in">
 <h1 className="text-2xl font-bold text-ink-900 mb-6">站内信管理</h1>

 {/* Tabs */}
 <div className="flex gap-2 mb-4 border-b border-ink-200">
 {[
 {key:'send', label:'发送消息'},
 {key:'list', label:'消息记录'},
 ].map(t => (
 <button
 key={t.key}
 onClick={() => setTab(t.key)}
 className={`px-4 py-2 text-sm font-medium border-b-2 transition-colors ${
 tab === t.key ?'border-neon-blue text-neon-blue':'border-transparent text-ink-500 hover:text-ink-700'
}`}
 >
 {t.label}
 </button>
))}
 </div>

 {/* Send Tab */}
 {tab ==='send'&& (
 <div className="card p-4 sm:p-6 max-w-full sm:max-w-2xl space-y-5">
 {/* Target mode */}
 <div>
 <label className="block text-sm font-medium text-ink-700 mb-2">收件人</label>
 <div className="flex gap-2">
 <button
 onClick={() => setTargetMode('all')}
 className={`px-4 py-2 rounded-xl text-sm font-medium transition-all ${
 targetMode ==='all'?'bg-neon-blue text-white':'bg-ink-100 text-ink-600'
}`}
 >
 所有用户（广播）
 </button>
 <button
 onClick={() => setTargetMode('select')}
 className={`px-4 py-2 rounded-xl text-sm font-medium transition-all ${
 targetMode ==='select'?'bg-neon-blue text-white':'bg-ink-100 text-ink-600'
}`}
 >
 多选用户
 </button>
 </div>
 </div>

 {/* Recipient selector */}
 {targetMode ==='select'&& (
 <div>
 <label className="block text-sm font-medium text-ink-700 mb-2">选择用户</label>
 {/* Selected tags */}
 {recipients.length > 0 && (
 <div className="flex flex-wrap gap-2 mb-2">
 {recipients.map(r => (
 <span key={r.id} className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-neon-blue/10 text-neon-blue text-xs font-medium">
 {r.nickname} ({r.email})
 <button onClick={() => removeRecipient(r.id)} className="hover:text-red-500">
 <svg className="w-3 h-3"fill="none"stroke="currentColor"viewBox="0 0 24 24"><path strokeLinecap="round"strokeLinejoin="round"strokeWidth={2} d="M6 18L18 6M6 6l12 12"/></svg>
 </button>
 </span>
))}
 </div>
)}
 {/* Search */}
 <div className="relative">
 <input
 type="text"
 className="input-field"
 placeholder="搜索邮箱或昵称..."
 value={recipientSearch}
 onChange={(e) => handleRecipientSearch(e.target.value)}
 />
 {searching && <p className="text-xs text-ink-400 mt-1">搜索中...</p>}
 {searchResults.length > 0 && (
 <div className="absolute z-10 mt-1 w-full card max-h-48 overflow-y-auto shadow-xl">
 {searchResults.map(u => (
 <button
 key={u.id}
 onClick={() => addRecipient(u)}
 className="w-full flex items-center gap-3 px-4 py-2.5 hover:bg-ink-50 transition-colors text-left border-b border-ink-100 last:border-0"
 >
 <img src="/logo192.png"alt={u.nickname ||'User'} className="w-7 h-7 rounded-full object-cover"/>
 <div>
 <p className="text-sm font-medium text-ink-900">{u.nickname}</p>
 <p className="text-xs text-ink-500">{u.email}</p>
 </div>
 </button>
))}
 </div>
)}
 </div>
 </div>
)}

 {/* Title */}
 <div>
 <label className="block text-sm font-medium text-ink-700 mb-2">标题</label>
 <input
 type="text"
 className="input-field"
 placeholder="消息标题"
 value={title}
 onChange={(e) => setTitle(e.target.value)}
 maxLength={100}
 />
 </div>

 {/* Content */}
 <div>
 <label className="block text-sm font-medium text-ink-700 mb-2">内容</label>
 <textarea
 className="input-field min-h-[120px] resize-y"
 placeholder="消息内容..."
 value={content}
 onChange={(e) => setContent(e.target.value)}
 maxLength={1000}
 />
 <p className="text-xs text-ink-400 mt-1 text-right">{content.length}/1000</p>
 </div>

 {/* 附件勋章 */}
 <div>
 <label className="block text-sm font-medium text-ink-700 mb-2">附件勋章（可选）</label>
 <select
 className="input-field"
 value={attachmentMedalId}
 onChange={(e) => setAttachmentMedalId(e.target.value)}
 >
 <option value="">不带附件</option>
 {medals.map(m => (
 <option key={m.id} value={m.id}>{m.name}</option>
 ))}
 </select>
 {attachmentMedalId ? (
 <p className="mt-2 flex items-center gap-2 text-xs text-amber-700 bg-amber-400/12 border border-amber-300/50 rounded-xl px-3 py-2">
 <svg className="w-4 h-4 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
 <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z"/>
 </svg>
 用户必须领取附件后才能删除该消息（含"一键删除已读"）
 </p>
 ) : (
 <p className="text-xs text-ink-400 mt-1">选择一枚已有勋章作为附件，用户领取后收入勋章墙</p>
 )}
 </div>

 {/* Send button */}
 <button
 onClick={handleSend}
 disabled={sending}
 className="btn-primary disabled:opacity-50"
 >
 {sending ?'发送中...': targetMode ==='all'?'广播给所有用户':`发送给 ${recipients.length} 位用户`}
 </button>
 </div>
)}

 {/* List Tab */}
 {tab ==='list'&& (
 <div>
 <div className="card overflow-x-auto">
 <table className="w-full min-w-[500px]">
 <thead className="bg-ink-50 border-b border-ink-200">
 <tr className="text-left text-xs text-ink-500 uppercase tracking-wider">
 <th className="px-4 py-3">标题</th>
 <th className="px-4 py-3">收件人</th>
 <th className="px-4 py-3">类型</th>
 <th className="px-4 py-3">发送时间</th>
 </tr>
 </thead>
 <tbody className="divide-y divide-ink-100">
 {loading ? (
 <tr><td colSpan="4"className="px-4 py-12 text-center text-ink-500">加载中...</td></tr>
) : messages.length === 0 ? (
 <tr><td colSpan="4"className="px-4 py-12 text-center text-ink-500">暂无消息记录</td></tr>
) : (
 messages.map(m => (
 <tr key={m.id} className="hover:bg-ink-50/50 transition-colors">
 <td className="px-4 py-3 text-sm font-medium text-ink-900 max-w-xs truncate">
 {m.title}
 {m.attachment_medal_id && (
 <span className="ml-2 inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] font-semibold bg-amber-400/15 text-amber-700 align-middle">
 <svg className="w-3 h-3" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M7 4h10l-1.5 6.5a4.5 4.5 0 01-7 0L7 4zM9 4H5l2 4m8-4h4l-2 4"/></svg>
 附件
 </span>
 )}
 </td>
 <td className="px-4 py-3 text-sm text-ink-700">
 {m.is_all ? <span className="px-2 py-0.5 rounded-full text-xs bg-neon-purple/10 text-neon-purple font-medium">所有用户</span> : m.recipient_name ||'-'}
 </td>
 <td className="px-4 py-3">
 <span className={`px-2 py-0.5 rounded-full text-xs font-medium ${m.type ==='auto'?'bg-ink-100 text-ink-500':'bg-neon-blue/10 text-neon-blue'}`}>
 {m.type ==='auto'?'自动':'手动'}
 </span>
 </td>
 <td className="px-4 py-3 text-sm text-ink-500">{fmtDateTime(m.created_at)}</td>
 </tr>
))
)}
 </tbody>
 </table>
 </div>

 {total > PAGE_SIZE && (
 <div className="flex flex-col sm:flex-row sm:items-center justify-between mt-4 gap-2">
 <p className="text-sm text-ink-500">共 {total} 条，第 {page}/{totalPages} 页</p>
 <div className="flex items-center gap-1">
 <button onClick={() => loadMessages(page - 1)} disabled={page === 1} className="px-3 py-1.5 rounded-lg text-sm border border-ink-200 disabled:opacity-40 hover:bg-ink-100">上一页</button>
 <button onClick={() => loadMessages(page + 1)} disabled={page === totalPages} className="px-3 py-1.5 rounded-lg text-sm border border-ink-200 disabled:opacity-40 hover:bg-ink-100">下一页</button>
 </div>
 </div>
)}
 </div>
)}
 </div>
);
}
