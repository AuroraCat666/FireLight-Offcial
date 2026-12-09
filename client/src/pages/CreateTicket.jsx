import {useState} from'react';
import {useNavigate} from'react-router-dom';
import {tickets as ticketApi} from'../api';
import {useUI} from'../components/UIProvider.jsx';

export default function CreateTicket() {
 const {toast} = useUI();
 const navigate = useNavigate();
 const [form, setForm] = useState({title:'', content:'', category:'general'});
 const [submitting, setSubmitting] = useState(false);

 const categories = [
 {value:'general', label:'一般咨询'},
 {value:'account', label:'账号问题'},
 {value:'submission', label:'成绩提交'},
 {value:'bug', label:'Bug 反馈'},
 {value:'other', label:'其他'},
 ];

 const handleSubmit = async (e) => {
 e.preventDefault();
 if (!form.title.trim() || !form.content.trim()) {
 toast.error('标题和内容均为必填');
 return;
}
 setSubmitting(true);
 try {
 await ticketApi.create(form);
 toast.success('工单提交成功');
 navigate('/tickets');
} catch (err) {
 toast.error(err.response?.data?.error ||'提交失败');
} finally {
 setSubmitting(false);
}
};

 return (
 <div className="w-full max-w-6xl mx-auto px-4 sm:px-6 relative z-10">
 <button
 onClick={() => navigate('/tickets')}
 className="btn-ghost inline-flex items-center gap-1.5 text-sm mb-5"
 >
 <svg className="w-4 h-4"fill="none"stroke="currentColor"viewBox="0 0 24 24">
 <path strokeLinecap="round"strokeLinejoin="round"strokeWidth={2} d="M15 19l-7-7 7-7"/>
 </svg>
 返回
 </button>

 <div className="panel max-w-2xl mx-auto">
 <div className="panel-head">
 <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-accent-strong to-accent-soft text-white flex items-center justify-center shrink-0">
 <svg className="w-5 h-5"fill="none"stroke="currentColor"viewBox="0 0 24 24">
 <path strokeLinecap="round"strokeLinejoin="round"strokeWidth={2} d="M12 4v16m8-8H4"/>
 </svg>
 </div>
 <div className="min-w-0">
 <h1 className="text-xl font-bold text-ink-900">提交工单</h1>
 <p className="text-xs text-ink-500 mt-0.5">描述你遇到的问题，我们会尽快回复</p>
 </div>
 </div>
 <form onSubmit={handleSubmit} className="panel-body space-y-5">
 <div>
 <label className="field-label">标题</label>
 <input
 className="input-field"
 placeholder="请简要描述您的问题"
 value={form.title}
 onChange={e => setForm({...form, title: e.target.value})}
 maxLength={100}
 required
 />
 </div>
 <div>
 <label className="field-label">分类</label>
 <select
 className="input-field"
 value={form.category}
 onChange={e => setForm({...form, category: e.target.value})}
 >
 {categories.map(c => (
 <option key={c.value} value={c.value}>{c.label}</option>
))}
 </select>
 </div>
 <div>
 <label className="field-label">详细描述</label>
 <textarea
 className="input-field min-h-[160px] resize-y"
 placeholder="请详细描述您遇到的问题..."
 value={form.content}
 onChange={e => setForm({...form, content: e.target.value})}
 required
 />
 </div>
 <div className="flex gap-3 pt-2">
 <button type="submit"disabled={submitting} className="btn-primary flex-1 disabled:opacity-50">
 {submitting ?'提交中...':'提交工单'}
 </button>
 <button type="button"onClick={() => navigate('/tickets')} className="btn-ghost">
 取消
 </button>
 </div>
 </form>
 </div>
 </div>
);
}
