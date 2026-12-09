import {useState, useEffect} from'react';
import {links as linkApi} from'../api';
import {useUI} from'../components/UIProvider.jsx';
import {useModalBehavior} from'../utils/useModal.js';

export default function AdminLinks() {
  const {toast, confirm} = useUI();
  const [links, setLinks] = useState([]);
  const [loading, setLoading] = useState(true);
  const [showForm, setShowForm] = useState(false);
  const [editing, setEditing] = useState(null);
  const [form, setForm] = useState({name:'', url:'', sort_order: 0, visible: 1});
  useModalBehavior(showForm || !!editing, () => { setShowForm(false); setEditing(null); });

 const load = async () => {
 try {
 const {data} = await linkApi.adminList();
 setLinks(data.links || []);
} catch {
 toast.error('加载失败');
} finally {
 setLoading(false);
}
};

 useEffect(() => {load();}, []);

 const openCreate = () => {
 setEditing(null);
 setForm({name:'', url:'', sort_order: 0, visible: 1});
 setShowForm(true);
};

 const openEdit = (link) => {
 setEditing(link);
 setForm({name: link.name, url: link.url, sort_order: link.sort_order || 0, visible: link.visible});
 setShowForm(true);
};

 const handleSubmit = async (e) => {
 e.preventDefault();
 if (!form.name.trim() || !form.url.trim()) {
 toast.error('名称和URL不能为空');
 return;
}
 let url = form.url.trim();
 if (!/^https?:\/\//.test(url)) url ='https://'+ url;
 try {
 if (editing) {
 await linkApi.update(editing.id, {...form, url});
 toast.success('更新成功');
} else {
 await linkApi.create({...form, url});
 toast.success('添加成功');
}
 setShowForm(false);
 load();
} catch (err) {
 toast.error(err.response?.data?.error ||'操作失败');
}
};

 const handleDelete = async (link) => {
 const ok = await confirm({
 title:'删除友情链接',
 message:`确认删除"${link.name}"？`,
 confirmText:'删除',
 danger: true,
});
 if (!ok) return;
 try {
 await linkApi.remove(link.id);
 toast.success('已删除');
 load();
} catch {
 toast.error('删除失败');
}
};

 const toggleVisible = async (link) => {
 try {
 await linkApi.update(link.id, {visible: link.visible ? 0 : 1});
 load();
} catch {
 toast.error('操作失败');
}
};

 return (
 <div>
 <div className="flex items-center justify-between mb-6">
 <div>
 <h1 className="text-2xl font-bold text-ink-900">友情链接管理</h1>
 <p className="text-sm text-ink-500 mt-1">管理前台页脚展示的友情链接</p>
 </div>
 <button onClick={openCreate} className="btn-primary flex items-center gap-1.5">
 <svg className="w-4 h-4"fill="none"stroke="currentColor"viewBox="0 0 24 24"><path strokeLinecap="round"strokeLinejoin="round"strokeWidth={2} d="M12 4v16m8-8H4"/></svg>
 添加链接
 </button>
 </div>

 {loading ? (
 <div className="text-center py-12 text-ink-500">加载中...</div>
) : links.length === 0 ? (
 <div className="card p-12 text-center text-ink-500">
 <svg className="w-12 h-12 mx-auto mb-3 text-ink-300"fill="none"stroke="currentColor"viewBox="0 0 24 24"><path strokeLinecap="round"strokeLinejoin="round"strokeWidth={1.5} d="M13.828 10.172a4 4 0 00-5.656 0l-4 4a4 4 0 105.656 5.656l1.102-1.101m-.758-4.899a4 4 0 005.656 0l4-4a4 4 0 00-5.656-5.656l-1.1 1.1"/></svg>
 <p>暂无友情链接</p>
 </div>
) : (
 <div className="card overflow-hidden">
 <table className="w-full">
 <thead>
 <tr className="border-b border-ink-200 text-xs text-ink-500 uppercase">
 <th className="text-left py-3 px-4">排序</th>
 <th className="text-left py-3 px-4">名称</th>
 <th className="text-left py-3 px-4">URL</th>
 <th className="text-left py-3 px-4">状态</th>
 <th className="text-right py-3 px-4">操作</th>
 </tr>
 </thead>
 <tbody>
 {links.map((link, i) => (
 <tr key={link.id} className="border-b border-ink-100 last:border-0 hover:bg-ink-50/50">
 <td className="py-3 px-4 text-sm text-ink-500 font-mono">{link.sort_order || 0}</td>
 <td className="py-3 px-4 text-sm font-medium text-ink-900">{link.name}</td>
 <td className="py-3 px-4 text-sm text-ink-500 max-w-xs truncate">
 <a href={link.url} target="_blank"rel="noopener noreferrer"className="hover:text-neon-blue">{link.url}</a>
 </td>
 <td className="py-3 px-4">
 <button
 onClick={() => toggleVisible(link)}
 className={`px-2 py-0.5 rounded-full text-xs font-medium ${link.visible ?'bg-emerald-100 text-emerald-700':'bg-ink-100 text-ink-500'}`}
 >
 {link.visible ?'显示':'隐藏'}
 </button>
 </td>
 <td className="py-3 px-4 text-right">
 <div className="flex items-center justify-end gap-2">
 <button onClick={() => openEdit(link)} className="px-2.5 py-1 rounded-lg bg-neon-blue/10 text-neon-blue text-xs hover:bg-neon-blue/20">编辑</button>
 <button onClick={() => handleDelete(link)} className="px-2.5 py-1 rounded-lg bg-red-100 text-red-700 text-xs hover:bg-red-200">删除</button>
 </div>
 </td>
 </tr>
))}
 </tbody>
 </table>
 </div>
)}

 {/* Form Modal */}
 {showForm && (
 <div className="fixed inset-0 z-[110] bg-black/30 backdrop-blur-sm flex items-center justify-center p-4 animate-fade-in">
 <div className="card p-6 w-full max-w-md animate-modal-pop">
 <h2 className="text-lg font-bold text-ink-900 mb-4">{editing ?'编辑链接':'添加链接'}</h2>
 <form onSubmit={handleSubmit} className="space-y-4">
 <div>
 <label className="block text-sm font-medium text-ink-700 mb-1.5">链接名称 *</label>
 <input
 type="text"
 value={form.name}
 onChange={e => setForm({...form, name: e.target.value})}
 placeholder="如：Phigros 官网"
 className="input-field"
 autoFocus
 />
 </div>
 <div>
 <label className="block text-sm font-medium text-ink-700 mb-1.5">链接URL *</label>
 <input
 type="text"
 value={form.url}
 onChange={e => setForm({...form, url: e.target.value})}
 placeholder="https://example.com"
 className="input-field"
 />
 </div>
 <div>
 <label className="block text-sm font-medium text-ink-700 mb-1.5">排序（数字越小越靠前）</label>
 <input
 type="number"
 value={form.sort_order}
 onChange={e => setForm({...form, sort_order: parseInt(e.target.value) || 0})}
 className="input-field"
 />
 </div>
 <div className="flex items-center gap-2">
 <label className="text-sm font-medium text-ink-700">显示状态</label>
 <button
 type="button"
 onClick={() => setForm({...form, visible: form.visible ? 0 : 1})}
 className={`relative w-11 h-6 rounded-full transition-colors ${form.visible ?'bg-neon-blue':'bg-ink-300'}`}
 >
 <span className={`absolute top-0.5 left-0.5 w-5 h-5 rounded-full bg-white transition-transform ${form.visible ?'translate-x-5':''}`} />
 </button>
 <span className="text-sm text-ink-500">{form.visible ?'显示':'隐藏'}</span>
 </div>
 <div className="flex gap-2 pt-2">
 <button type="submit"className="flex-1 btn-primary">{editing ?'保存':'添加'}</button>
 <button type="button"onClick={() => setShowForm(false)} className="flex-1 btn-ghost">取消</button>
 </div>
 </form>
 </div>
 </div>
)}
 </div>
);
}
