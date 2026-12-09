import {useEffect, useState} from'react';
import {tournaments as tournamentApi, rounds as roundApi} from'../api';
import {useUI} from'../components/UIProvider.jsx';
import {fmtDateTime} from'../utils/date.js';
import {useModalBehavior} from'../utils/useModal.js';

export default function AdminRounds() {
  const {toast, confirm} = useUI();
  const [tournaments, setTournaments] = useState([]);
  const [selectedT, setSelectedT] = useState('');
  const [rounds, setRounds] = useState([]);
  const [loading, setLoading] = useState(true);
  const [showForm, setShowForm] = useState(false);
  const [editing, setEditing] = useState(null);
  const [form, setForm] = useState({name:'', deadline:'', submit_requirement:'', sort_order: 0});
  useModalBehavior(showForm || !!editing, () => { setShowForm(false); setEditing(null); });

 const loadTournaments = async () => {
 const {data} = await tournamentApi.list();
 setTournaments(data?.tournaments || []);
 if (data.tournaments.length && !selectedT) {
 setSelectedT(data.tournaments[0].id);
}
};

 const loadRounds = async (tid) => {
 if (!tid) return;
 setLoading(true);
 const {data} = await roundApi.list(tid);
 setRounds(data?.rounds || []);
 setLoading(false);
};

 useEffect(() => {loadTournaments();}, []);
 useEffect(() => {if (selectedT) loadRounds(selectedT);}, [selectedT]);

 const openCreate = () => {
 setEditing(null);
 setForm({name:'', deadline:'', submit_requirement:'', sort_order: rounds.length + 1});
 setShowForm(true);
};

 const openEdit = (r) => {
 setEditing(r);
 setForm({name: r.name, deadline: r.deadline.slice(0, 16), submit_requirement: r.submit_requirement ||'', sort_order: r.sort_order});
 setShowForm(true);
};

 const submit = async (e) => {
 e.preventDefault();
 try {
 if (editing) {
 await roundApi.update(editing.id, form);
 toast.success('赛次已更新');
} else {
 await roundApi.create({...form, tournament_id: Number(selectedT)});
 toast.success('赛次已创建');
}
 setShowForm(false);
 loadRounds(selectedT);
} catch (err) {
 toast.error(err.response?.data?.error ||'操作失败');
}
};

 const remove = async (r) => {
 const ok = await confirm({
 title:'删除赛次',
 message:`确认删除赛次「${r.name}」？`,
 confirmText:'确认删除',
 danger: true,
});
 if (!ok) return;
 await roundApi.remove(r.id);
 toast.success('赛次已删除');
 loadRounds(selectedT);
};

 return (
 <div className="animate-fade-in">
 <div className="flex items-center justify-between mb-6">
 <h1 className="text-2xl font-bold text-ink-900">赛次管理</h1>
 <div className="flex items-center gap-3">
 <select
 className="input-field max-w-xs"
 value={selectedT}
 onChange={e => setSelectedT(e.target.value)}
 >
 {tournaments.map(t => <option key={t.id} value={t.id}>{t.name}</option>)}
 </select>
 <button onClick={openCreate} className="btn-primary"disabled={!selectedT}>+ 添加赛次</button>
 </div>
 </div>

 {loading ? (
 <div className="text-center py-12 text-ink-500">加载中...</div>
) : rounds.length === 0 ? (
 <div className="card p-12 text-center text-ink-500">该比赛暂无赛次，点击「添加赛次」创建</div>
) : (
 <div className="space-y-3">
 {rounds.map((r, idx) => (
 <div key={r.id} className="card p-5 flex items-center gap-4">
 <span className="w-8 h-8 rounded-lg bg-gradient-to-br from-neon-blue to-neon-indigo text-white text-sm font-bold flex items-center justify-center shrink-0">
 {idx + 1}
 </span>
 <div className="flex-1">
 <h3 className="font-bold text-ink-900">{r.name}</h3>
 <p className="text-sm text-ink-500">截止：{fmtDateTime(r.deadline)}</p>
 {r.submit_requirement && <p className="text-xs text-ink-500 mt-1">{r.submit_requirement}</p>}
 </div>
 <div className="flex gap-2">
 <button onClick={() => openEdit(r)} className="btn-ghost text-sm">编辑</button>
 <button onClick={() => remove(r)} className="btn-danger text-sm">删除</button>
 </div>
 </div>
))}
 </div>
)}

 {showForm && (
 <div className="fixed inset-0 z-50 bg-black/30 backdrop-blur-sm flex items-center justify-center p-4">
 <div className="card p-6 w-full max-w-md animate-modal-pop">
 <h2 className="text-lg font-bold mb-4 text-ink-900">{editing ?'编辑赛次':'添加赛次'}</h2>
 <form onSubmit={submit} className="space-y-4">
 <div>
 <label className="block text-sm font-medium text-ink-700 mb-1">赛次名称 *</label>
 <input className="input-field"placeholder="如 预选赛、淘汰赛、总决赛"value={form.name} onChange={e => setForm({...form, name: e.target.value})} required />
 </div>
 <div>
 <label className="block text-sm font-medium text-ink-700 mb-1">截止时间 *</label>
 <input type="datetime-local"className="input-field"value={form.deadline} onChange={e => setForm({...form, deadline: e.target.value})} required />
 </div>
 <div>
 <label className="block text-sm font-medium text-ink-700 mb-1">提交要求</label>
 <textarea className="input-field"rows={2} placeholder="上传成绩截图及游玩视频链接"value={form.submit_requirement} onChange={e => setForm({...form, submit_requirement: e.target.value})} />
 </div>
 <div>
 <label className="block text-sm font-medium text-ink-700 mb-1">排序</label>
 <input type="number"className="input-field"value={form.sort_order} onChange={e => setForm({...form, sort_order: Number(e.target.value)})} />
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
