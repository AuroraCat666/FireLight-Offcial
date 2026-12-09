import {useEffect, useState, useRef} from'react';
import {Link} from'react-router-dom';
import {tournaments as tournamentApi, rounds as roundApi, upload as uploadApi} from'../api';
import {useUI} from'../components/UIProvider.jsx';
import {fmtDateTime} from'../utils/date.js';
import resolveImageUrl from'../utils/imageUrl.js';
import {useModalBehavior} from'../utils/useModal.js';

export default function AdminTournaments() {
 const {toast, confirm} = useUI();
 const [list, setList] = useState([]);
 const [loading, setLoading] = useState(true);

 // tournament form
 const [showForm, setShowForm] = useState(false);
 const [editing, setEditing] = useState(null);
   const [form, setForm] = useState({
   name:'', cover_image:'', game_title:'', start_date:'', end_date:'',
   registration_deadline:'', registration_start:'', prize_info:'', description:'', visibility:'visible',
   prevent_rejoin: true
 });
const [coverUploading, setCoverUploading] = useState(false);
  const coverRef = useRef(null);
  useModalBehavior(showForm || !!editing, () => { setShowForm(false); setEditing(null); });

 const [roundCounts, setRoundCounts] = useState({});

 const load = () => {
 setLoading(true);
 tournamentApi.list().then(({data}) => {
 const tournaments = data?.tournaments || [];
 setList(tournaments);
 // Load round counts for each tournament
 tournaments.forEach(t => {
 roundApi.list(t.id).then(({data: rd}) => {
 setRoundCounts(prev => ({...prev, [t.id]: (rd.rounds || []).length}));
}).catch(() => {});
});
}).finally(() => setLoading(false));
};

 useEffect(() => {load();}, []);

 // ---- cover upload ----
 const onCoverUpload = async (e) => {
 const file = e.target.files?.[0];
 if (!file) return;
 if (!/^image\//.test(file.type)) {toast.error('仅支持图片文件'); return;}
 if (file.size > 10 * 1024 * 1024) {toast.error('图片不能超过10MB'); return;}
 setCoverUploading(true);
 try {
 const fd = new FormData();
 fd.append('cover', file);
 const {data} = await uploadApi.cover(fd);
 setForm(prev => ({...prev, cover_image: data.url}));
 toast.success('封面上传成功');
} catch (err) {
 toast.error(err.response?.data?.error ||'上传失败');
} finally {
 setCoverUploading(false);
}
};

 // ---- tournament CRUD ----
 const openCreate = () => {
 setEditing(null);
   setForm({name:'', cover_image:'', game_title:'', start_date:'', end_date:'',
   registration_deadline:'', registration_start:'', prize_info:'', description:'', visibility:'visible',
   prevent_rejoin: true});
 setShowForm(true);
};

 const openEdit = (t) => {
 setEditing(t);
  setForm({
   name: t.name, cover_image: t.cover_image ||'', game_title: t.game_title,
   start_date: t.start_date?.slice(0,19) ||'', end_date: t.end_date?.slice(0,19) ||'',
   registration_deadline: t.registration_deadline?.slice(0,19) ||'',
   registration_start: t.registration_start?.slice(0,19) ||'',
   prize_info: t.prize_info ||'', description: t.description ||'',
   visibility: t.visibility ||'visible',
   prevent_rejoin: t.prevent_rejoin ? true : false
});
 setShowForm(true);
};

 const submit = async (e) => {
 e.preventDefault();
 try {
 if (editing) {
 await tournamentApi.update(editing.id, form);
 toast.success('比赛已更新');
} else {
 await tournamentApi.create(form);
 toast.success('比赛已创建');
}
 setShowForm(false);
 load();
} catch (err) {
 toast.error(err.response?.data?.error ||'操作失败');
}
};

 const remove = async (t) => {
 const ok = await confirm({
 title:'删除比赛',
 message:`确认删除比赛「${t.name}」？\n这会同时删除其下所有赛次、曲目和提交记录！`,
 confirmText:'确认删除', danger: true,
});
 if (!ok) return;
 await tournamentApi.remove(t.id);
 toast.success('比赛已删除');
 load();
};

 const toggleVisibility = async (t) => {
 const newVis = t.visibility ==='visible'?'hidden':'visible';
 await tournamentApi.toggleVisibility(t.id, newVis);
 toast.success(newVis ==='visible'?'已显示':'已隐藏');
 load();
};

 return (
 <div className="animate-fade-in">
 <div className="flex flex-col sm:flex-row sm:items-center justify-between mb-6 gap-3">
 <h1 className="text-2xl font-bold text-ink-900">比赛管理</h1>
 <button onClick={openCreate} className="btn-primary">+ 创建比赛</button>
 </div>

 {loading ? (
 <div className="text-center py-12 text-ink-500">加载中...</div>
) : (
 <div className="space-y-4">
 {list.map(t => {
 const rc = roundCounts[t.id] ?? 0;
 return (
 <div key={t.id} className="card overflow-hidden">
 <div className="p-5">
 <div className="flex items-start gap-4">
 <div className="w-14 aspect-square rounded-xl bg-gradient-to-br from-neon-blue/20 to-neon-indigo/10 flex items-center justify-center text-xl font-bold text-neon-blue/40 shrink-0 overflow-hidden">
 {t.cover_image ? <img src={resolveImageUrl(t.cover_image)} alt=""className="w-full h-full object-cover"/> : t.name[0]}
 </div>
 <div className="flex-1 min-w-0">
 <div className="flex items-center gap-2 flex-wrap">
 <h3 className="font-bold text-ink-900">{t.name}</h3>
 <span className={`px-2 py-0.5 rounded-full text-xs font-medium ${
 t.visibility ==='visible'?'bg-emerald-100 text-emerald-700'
 :'bg-ink-100 text-ink-500'
}`}>
 {t.visibility ==='visible'?'正常':'隐藏'}
 </span>
 </div>
 <p className="text-sm text-ink-500">{t.game_title}</p>
 <p className="text-xs text-ink-500 mt-1">{fmtDateTime(t.start_date)} ~ {fmtDateTime(t.end_date)}</p>
 <p className="text-xs text-ink-500 mt-0.5">{rc} 个赛次 {t.registration_deadline &&`| 报名截止：${fmtDateTime(t.registration_deadline)}`}</p>
 </div>
 </div>
 <div className="flex gap-2 mt-4 flex-wrap">
 <Link to={`/admin/tournaments/${t.id}`} className="btn-primary text-sm">进入管理</Link>
 <button onClick={() => openEdit(t)} className="btn-ghost text-sm">编辑</button>
 <button onClick={() => toggleVisibility(t)} className={`px-4 py-2.5 rounded-xl text-sm font-medium transition-colors ${
 t.visibility ==='visible'?'bg-amber-50 text-amber-700 hover:bg-amber-100'
 :'bg-emerald-50 text-emerald-700 hover:bg-emerald-100'
}`}>
 {t.visibility ==='visible'?'隐藏':'显示'}
 </button>
 <button onClick={() => remove(t)} className="btn-danger text-sm">删除</button>
 </div>
 </div>
 </div>
);
})}
 </div>
)}

 {/* Tournament Modal */}
 {showForm && (
 <div className="fixed inset-0 z-50 bg-black/30 backdrop-blur-sm flex items-center justify-center p-4">
 <div className="card p-6 w-full max-w-full sm:max-w-lg max-h-[90vh] overflow-y-auto animate-modal-pop mx-4 sm:mx-0">
 <h2 className="text-lg font-bold mb-4 text-ink-900">{editing ?'编辑比赛':'创建比赛'}</h2>
 <form onSubmit={submit} className="space-y-4">
 <div>
 <label className="block text-sm font-medium text-ink-700 mb-1">比赛名称 *</label>
 <input className="input-field"value={form.name} onChange={e => setForm({...form, name: e.target.value})} required />
 </div>
 <div>
 <label className="block text-sm font-medium text-ink-700 mb-1">关联游戏 *</label>
 <input className="input-field"placeholder="如 Phigros, Arcaea, Muse Dash"value={form.game_title} onChange={e => setForm({...form, game_title: e.target.value})} required />
 </div>
 <div>
 <label className="block text-sm font-medium text-ink-700 mb-1">封面图片</label>
 <div className="flex items-center gap-3">
 {form.cover_image && (
 <div className="w-16 h-16 rounded-xl overflow-hidden border border-ink-200 shrink-0">
 <img src={resolveImageUrl(form.cover_image)} alt="cover"className="w-full h-full object-cover"/>
 </div>
)}
 <button type="button"onClick={() => coverRef.current?.click()} disabled={coverUploading} className="btn-ghost text-sm disabled:opacity-50">
 {coverUploading ?'上传中...': form.cover_image ?'更换封面':'上传封面'}
 </button>
 {form.cover_image && (
 <button type="button"onClick={() => setForm({...form, cover_image:''})} className="text-sm text-red-500 hover:underline">移除</button>
)}
 </div>
 <input ref={coverRef} type="file"accept="image/*"onChange={onCoverUpload} className="hidden"/>
 </div>
 <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
 <div>
 <label className="block text-sm font-medium text-ink-700 mb-1">开始时间 *</label>
 <input type="datetime-local"step="1"className="input-field"value={form.start_date} onChange={e => setForm({...form, start_date: e.target.value})} required />
 </div>
 <div>
 <label className="block text-sm font-medium text-ink-700 mb-1">结束时间 *</label>
 <input type="datetime-local"step="1"className="input-field"value={form.end_date} onChange={e => setForm({...form, end_date: e.target.value})} required />
 </div>
 </div>
  <div>
  <label className="block text-sm font-medium text-ink-700 mb-1">报名截止时间 *</label>
  <input type="datetime-local"step="1"className="input-field"value={form.registration_deadline} onChange={e => setForm({...form, registration_deadline: e.target.value})} required />
  <p className="text-xs text-ink-500 mt-1">截止后用户将无法报名此比赛</p>
  </div>
  <div>
  <label className="block text-sm font-medium text-ink-700 mb-1">报名开始时间</label>
  <input type="datetime-local"step="1"className="input-field"value={form.registration_start} onChange={e => setForm({...form, registration_start: e.target.value})} />
  <p className="text-xs text-ink-500 mt-1">设置后，在报名开始前前台显示"报名未开始"</p>
  </div>
 <div>
 <label className="block text-sm font-medium text-ink-700 mb-1">奖品池</label>
 <input className="input-field"placeholder="冠军 ¥3000 | 亚军 ¥1500"value={form.prize_info} onChange={e => setForm({...form, prize_info: e.target.value})} />
 </div>
 <div>
 <label className="block text-sm font-medium text-ink-700 mb-1">赛事描述</label>
 <textarea className="input-field"rows={3} value={form.description} onChange={e => setForm({...form, description: e.target.value})} />
 </div>
  <div>
  <label className="block text-sm font-medium text-ink-700 mb-1">可见性</label>
  <select className="input-field"value={form.visibility} onChange={e => setForm({...form, visibility: e.target.value})}>
  <option value="visible">正常（前台可见）</option>
  <option value="hidden">隐藏（前台不可见）</option>
  </select>
  </div>
  <div className="flex items-center justify-between px-4 py-3 rounded-xl bg-ink-50 border border-ink-200">
  <div>
  <p className="text-sm font-medium text-ink-700">取消报名后不可再次报名</p>
  <p className="text-xs text-ink-500 mt-0.5">开启后，用户取消报名后将无法重新报名此比赛</p>
  </div>
  <button
  type="button"
  onClick={() => setForm({...form, prevent_rejoin: !form.prevent_rejoin})}
  className={`relative inline-flex h-6 w-11 items-center rounded-full transition-colors shrink-0 ${form.prevent_rejoin ? 'bg-neon-blue' : 'bg-ink-300'}`}
  >
  <span className={`inline-block h-4 w-4 transform rounded-full bg-white transition-transform ${form.prevent_rejoin ? 'translate-x-6' : 'translate-x-1'}`}/>
  </button>
  </div>
 <div className="flex gap-2 pt-2">
 <button type="submit"className="btn-primary flex-1">{editing ?'保存':'创建'}</button>
 <button type="button"onClick={() => setShowForm(false)} className="btn-ghost">取消</button>
 </div>
 </form>
 </div>
 </div>
)}
 </div>
);
}
