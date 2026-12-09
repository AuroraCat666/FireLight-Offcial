import {useEffect, useState, useRef} from'react';
import {useParams, useNavigate, Link} from'react-router-dom';
import {tournaments as tournamentApi, rounds as roundApi, upload as uploadApi, stats as statsApi, registrations as regApi} from'../api';
import {useUI} from'../components/UIProvider.jsx';
import {fmtDateTime} from'../utils/date.js';
import resolveImageUrl from'../utils/imageUrl.js';
import {useModalBehavior} from'../utils/useModal.js';

const ADVANCE_MODES = [
 {value:'none', label:'不启用晋级'},
 {value:'percentage', label:'百分比晋级', unit:'%', placeholder:'如 50（前50%晋级）'},
 {value:'rank', label:'名次晋级', unit:'名', placeholder:'如 4（前4名晋级）'},
 {value:'score', label:'分数晋级', unit:'分', placeholder:'如 2800000（达到此分数即晋级）'},
];

const DIFFICULTIES = [
 {value:'EZ', label:'EZ', cls:'badge-ez'},
 {value:'HD', label:'HD', cls:'badge-hd'},
 {value:'IN', label:'IN', cls:'badge-in'},
 {value:'AT', label:'AT', cls:'badge-at'},
];

function diffCls(diff) {
 const d = DIFFICULTIES.find(x => x.value === diff);
 return d ? d.cls :'';
}

export default function AdminTournamentDetail() {
 const {id} = useParams();
 const navigate = useNavigate();
 const {toast, confirm} = useUI();

 const [tournament, setTournament] = useState(null);
 const [rounds, setRounds] = useState([]);
 const [loading, setLoading] = useState(true);

 // tournament edit form
 const [showEditForm, setShowEditForm] = useState(false);
  const [editForm, setEditForm] = useState({
  name:'', cover_image:'', game_title:'', start_date:'', end_date:'',
  registration_deadline:'', prize_info:'', description:'', visibility:'visible',
  prevent_rejoin: true
});
 const [coverUploading, setCoverUploading] = useState(false);
 const coverRef = useRef(null);

 // round form
 const [showRoundForm, setShowRoundForm] = useState(false);
 const [editingRound, setEditingRound] = useState(null);
 const [roundForm, setRoundForm] = useState({
 name:'', start_date:'', deadline:'', submit_requirement:'',
 image_count: 1, sort_order: 0, advance_mode:'none', advance_value:''
});

 // songs management
 const [showSongs, setShowSongs] = useState(null);
 const [songsList, setSongsList] = useState([]);
 const [songsLoading, setSongsLoading] = useState(false);
 const [songForm, setSongForm] = useState({title:'', artist:'', difficulty:'EZ', chart_level:'1', note:''});
 const [editingSongId, setEditingSongId] = useState(null);
 const [songPubStatus, setSongPubStatus] = useState('hidden');
 const [songPubAt, setSongPubAt] = useState('');
 const [showPublishModal, setShowPublishModal] = useState(false);
 const [publishDraft, setPublishDraft] = useState({status:'hidden', at:''});

 // registrations management
 const [regModal, setRegModal] = useState(false);
 const [registrations, setRegistrations] = useState([]);
 const [regLoading, setRegLoading] = useState(false);
 const [regPage, setRegPage] = useState(1);
 const [regTotal, setRegTotal] = useState(0);
 const [regSearch, setRegSearch] = useState('');
const [showAddReg, setShowAddReg] = useState(false);
  const [addRegUserId, setAddRegUserId] = useState('');
  useModalBehavior(showEditForm, () => setShowEditForm(false));
  useModalBehavior(showRoundForm || !!editingRound, () => { setShowRoundForm(false); setEditingRound(null); });
  useModalBehavior(!!showSongs, () => setShowSongs(null));
  useModalBehavior(showPublishModal, () => setShowPublishModal(false));
  useModalBehavior(regModal || showAddReg, () => { setRegModal(false); setShowAddReg(false); });

 const load = async () => {
 setLoading(true);
 try {
 const [{data: tData}, {data: rData}] = await Promise.all([
 tournamentApi.get(id),
 roundApi.list(id),
 ]);
 setTournament(tData.tournament);
 setRounds(rData.rounds || []);
} catch (err) {
 toast.error(err.response?.data?.error ||'加载失败');
} finally {
 setLoading(false);
}
};

 useEffect(() => {load();}, [id]);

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
 setEditForm(prev => ({...prev, cover_image: data.url}));
 toast.success('封面上传成功');
} catch (err) {
 toast.error(err.response?.data?.error ||'上传失败');
} finally {
 setCoverUploading(false);
}
};

 // ---- tournament edit ----
 const openEdit = () => {
 if (!tournament) return;
  setEditForm({
    name: tournament.name, cover_image: tournament.cover_image ||'',
    game_title: tournament.game_title,
    start_date: tournament.start_date?.slice(0, 19) ||'',
    end_date: tournament.end_date?.slice(0, 19) ||'',
    registration_deadline: tournament.registration_deadline?.slice(0, 19) ||'',
    registration_start: tournament.registration_start?.slice(0, 19) ||'',
    prize_info: tournament.prize_info ||'',
    description: tournament.description ||'',
    visibility: tournament.visibility ||'visible',
    prevent_rejoin: tournament.prevent_rejoin ? true : false
  });
 setShowEditForm(true);
};

 const submitEdit = async (e) => {
 e.preventDefault();
 try {
 await tournamentApi.update(tournament.id, editForm);
 toast.success('比赛已更新');
 setShowEditForm(false);
 load();
} catch (err) {
 toast.error(err.response?.data?.error ||'操作失败');
}
};

 const remove = async () => {
 const ok = await confirm({
 title:'删除比赛',
 message:`确认删除比赛「${tournament.name}」？\n这会同时删除其下所有赛次、曲目和提交记录！`,
 confirmText:'确认删除', danger: true,
});
 if (!ok) return;
 await tournamentApi.remove(tournament.id);
 toast.success('比赛已删除');
 navigate('/admin/tournaments');
};

 const toggleVisibility = async () => {
 const newVis = tournament.visibility ==='visible'?'hidden':'visible';
 await tournamentApi.toggleVisibility(tournament.id, newVis);
 toast.success(newVis ==='visible'?'已显示':'已隐藏');
 load();
};

 // ---- round CRUD ----
 const openCreateRound = () => {
 setEditingRound(null);
 setRoundForm({
 name:'', start_date:'', deadline:'', submit_requirement:'',
 image_count: 1, sort_order: rounds.length + 1, advance_mode:'none', advance_value:''
});
 setShowRoundForm(true);
};

 const openEditRound = (r) => {
 setEditingRound(r);
 setRoundForm({
 name: r.name, start_date: r.start_date?.slice(0, 19) ||'',
 deadline: r.deadline?.slice(0, 19) ||'',
 submit_requirement: r.submit_requirement ||'',
 image_count: r.image_count || 1, sort_order: r.sort_order,
 advance_mode: r.advance_mode ||'none', advance_value: r.advance_value ||''
});
 setShowRoundForm(true);
};

 const submitRound = async (e) => {
 e.preventDefault();
 try {
 if (editingRound) {
 await roundApi.update(editingRound.id, roundForm);
 toast.success('赛次已更新');
} else {
 await roundApi.create({...roundForm, tournament_id: Number(id)});
 toast.success('赛次已创建');
}
 setShowRoundForm(false);
 const {data: rd} = await roundApi.list(id);
 setRounds(rd.rounds || []);
} catch (err) {
 toast.error(err.response?.data?.error ||'操作失败');
}
};

 const removeRound = async (r) => {
 const ok = await confirm({
 title:'删除赛次', message:`确认删除赛次「${r.name}」？`,
 confirmText:'确认删除', danger: true,
});
 if (!ok) return;
 await roundApi.remove(r.id);
 toast.success('赛次已删除');
 const {data: rd} = await roundApi.list(id);
 setRounds(rd.rounds || []);
};

 const setManualStatus = async (r, status) => {
 try {
 await roundApi.setManualStatus(r.id, status);
 const labels = {auto:'自动模式', open:'已手动开放', closed:'已手动截止'};
 toast.success(labels[status]);
 const {data: rd} = await roundApi.list(id);
 setRounds(rd.rounds || []);
} catch (err) {
 toast.error(err.response?.data?.error ||'操作失败');
}
};

 const settleRound = async (r) => {
 const modeLabel = ADVANCE_MODES.find(m => m.value === r.advance_mode)?.label || r.advance_mode;
 const ok = await confirm({
 title:'结算赛次',
 message:`确认结算「${r.name}」？\n\n晋级模式：${modeLabel}\n晋级参数：${r.advance_value}\n\n结算后将公布晋级名单，不可撤销。`,
 danger: true, confirmText:'确认结算',
});
 if (!ok) return;
 try {
 await statsApi.settle(r.id);
 toast.success('赛次已结算，晋级名单已生成');
 const {data: rd} = await roundApi.list(id);
 setRounds(rd.rounds || []);
} catch (err) {
 toast.error(err.response?.data?.error ||'结算失败');
}
};

 const getAdvanceLabel = (r) => {
 if (!r.advance_mode || r.advance_mode ==='none') return null;
 const m = ADVANCE_MODES.find(x => x.value === r.advance_mode);
 if (!m) return null;
 return`${m.label.replace('晋级','')} ${r.advance_value}${m.unit}`;
};

 // ---- registrations ----
 const openRegistrations = () => {
 setRegModal(true);
 setRegPage(1);
 setRegSearch('');
 setShowAddReg(false);
 setAddRegUserId('');
 loadRegistrations(1,'');
};

 const loadRegistrations = async (page, q) => {
 setRegLoading(true);
 try {
 const {data} = await regApi.adminList({tournament_id: id, page, pageSize: 20, q});
 setRegistrations(data.registrations || []);
 setRegTotal(data.total || 0);
} catch (err) {
 toast.error(err.response?.data?.error ||'加载报名列表失败');
} finally {
 setRegLoading(false);
}
};

 const handleRegSearch = () => {
 setRegPage(1);
 loadRegistrations(1, regSearch);
};

 const handleAddReg = async (e) => {
 e.preventDefault();
 if (!addRegUserId.trim()) return;
 try {
 await regApi.adminAdd({tournament_id: id, user_id: addRegUserId.trim()});
 toast.success('报名添加成功');
 setAddRegUserId('');
 setShowAddReg(false);
 loadRegistrations(regPage, regSearch);
} catch (err) {
 toast.error(err.response?.data?.error ||'添加失败');
}
};

 const handleRemoveReg = async (regId) => {
 const ok = await confirm({
 title:'删除报名', message:'确认删除此报名记录？',
 confirmText:'确认删除', danger: true,
});
 if (!ok) return;
 try {
 await regApi.adminRemove(regId);
 toast.success('报名已删除');
 loadRegistrations(regPage, regSearch);
} catch (err) {
 toast.error(err.response?.data?.error ||'删除失败');
}
};

 // ---- songs ----
 const openSongs = async (roundId, roundName) => {
 setShowSongs({roundId, roundName});
 setSongForm({title:'', artist:'', difficulty:'EZ', chart_level:'1', note:''});
 setEditingSongId(null);
 setSongsLoading(true);
 try {
 const {data} = await roundApi.songsAdmin(roundId);
 setSongsList(data.songs || []);
 setSongPubStatus(data.publish_status ||'hidden');
 setSongPubAt(data.publish_at?.slice(0, 16) ||'');
} catch {
 setSongsList([]);
} finally {
 setSongsLoading(false);
}
};

 const refreshSongs = async () => {
 if (!showSongs) return;
 const {data} = await roundApi.songsAdmin(showSongs.roundId);
 setSongsList(data.songs || []);
 setSongPubStatus(data.publish_status ||'hidden');
 setSongPubAt(data.publish_at?.slice(0, 16) ||'');
};

 const submitSong = async (e) => {
 e.preventDefault();
 if (!showSongs) return;
 try {
 if (editingSongId) {
 await roundApi.updateSong(showSongs.roundId, editingSongId, songForm);
 toast.success('曲目已更新');
} else {
 await roundApi.addSong(showSongs.roundId, songForm);
 toast.success('曲目已添加');
}
 setSongForm({title:'', artist:'', difficulty:'EZ', chart_level:'1', note:''});
 setEditingSongId(null);
 await refreshSongs();
} catch (err) {
 toast.error(err.response?.data?.error ||'操作失败');
}
};

 const editSong = (s) => {
 setEditingSongId(s.id);
 setSongForm({
 title: s.title, artist: s.artist ||'',
 difficulty: s.difficulty ||'EZ',
 chart_level: String(s.chart_level ||'1'),
 note: s.note ||''
});
};

 const removeSong = async (songId) => {
 const ok = await confirm({
 title:'删除曲目', message:'确认删除此曲目？',
 confirmText:'确认删除', danger: true,
});
 if (!ok) return;
 await roundApi.removeSong(showSongs.roundId, songId);
 toast.success('曲目已删除');
 await refreshSongs();
};

 const openPublishModal = () => {
 setPublishDraft({status: songPubStatus, at: songPubAt});
 setShowPublishModal(true);
};

 const submitPublish = async () => {
 try {
 await roundApi.setSongPublish(
 showSongs.roundId, publishDraft.status,
 publishDraft.status ==='scheduled'? publishDraft.at : null
);
 const labels = {hidden:'暂不发布', scheduled:'定时发布', published:'立即发布'};
 toast.success(`已设置：${labels[publishDraft.status]}`);
 await refreshSongs();
 setShowPublishModal(false);
} catch (err) {
 toast.error(err.response?.data?.error ||'操作失败');
}
};

 const manualStatusLabels = {auto:'自动', open:'手动开放', closed:'手动截止'};
 const pubStatusLabels = {hidden:'暂不发布', scheduled:'定时发布', published:'已发布'};

 if (loading) {
 return (
 <div className="animate-fade-in">
 <div className="flex items-center gap-3 mb-6">
 <button onClick={() => navigate('/admin/tournaments')} className="p-2 rounded-lg hover:bg-ink-100 text-ink-500 transition-colors">
 <svg className="w-5 h-5"fill="none"stroke="currentColor"viewBox="0 0 24 24">
 <path strokeLinecap="round"strokeLinejoin="round"strokeWidth={2} d="M15 19l-7-7 7-7"/>
 </svg>
 </button>
 <div className="h-6 w-48 bg-ink-100 rounded animate-pulse"/>
 </div>
 <div className="text-center py-12 text-ink-500">加载中...</div>
 </div>
);
}

 if (!tournament) {
 return (
 <div className="animate-fade-in">
 <div className="flex items-center gap-3 mb-6">
 <button onClick={() => navigate('/admin/tournaments')} className="p-2 rounded-lg hover:bg-ink-100 text-ink-500 transition-colors">
 <svg className="w-5 h-5"fill="none"stroke="currentColor"viewBox="0 0 24 24">
 <path strokeLinecap="round"strokeLinejoin="round"strokeWidth={2} d="M15 19l-7-7 7-7"/>
 </svg>
 </button>
 <h1 className="text-2xl font-bold text-ink-900">比赛不存在</h1>
 </div>
 </div>
);
}

 return (
 <div className="animate-fade-in">
 {/* Header */}
 <div className="flex items-start gap-4 mb-6">
 <button onClick={() => navigate('/admin/tournaments')} className="p-2 rounded-lg hover:bg-ink-100 text-ink-500 transition-colors mt-1">
 <svg className="w-5 h-5"fill="none"stroke="currentColor"viewBox="0 0 24 24">
 <path strokeLinecap="round"strokeLinejoin="round"strokeWidth={2} d="M15 19l-7-7 7-7"/>
 </svg>
 </button>
 <div className="flex-1 min-w-0">
 <div className="flex items-center gap-2 flex-wrap">
 <h1 className="text-2xl font-bold text-ink-900">{tournament.name}</h1>
 <span className={`px-2 py-0.5 rounded-full text-xs font-medium ${
 tournament.visibility ==='visible'
 ?'bg-emerald-100 text-emerald-700'
 :'bg-ink-100 text-ink-500'
}`}>
 {tournament.visibility ==='visible'?'正常':'隐藏'}
 </span>
 </div>
 <p className="text-sm text-ink-500">{tournament.game_title}</p>
 <p className="text-xs text-ink-500 mt-0.5">
 {fmtDateTime(tournament.start_date)} ~ {fmtDateTime(tournament.end_date)}
 {tournament.registration_deadline &&`| 报名截止：${fmtDateTime(tournament.registration_deadline)}`}
 </p>
 </div>
 </div>

 {/* Action bar */}
 <div className="flex gap-2 mb-6 flex-wrap">
 <button onClick={openRegistrations} className="btn-ghost text-sm">报名用户</button>
 <button onClick={() => {openEdit();}} className="btn-ghost text-sm">编辑比赛</button>
 <button onClick={toggleVisibility} className={`px-4 py-2.5 rounded-xl text-sm font-medium transition-colors ${
 tournament.visibility ==='visible'
 ?'bg-amber-50 text-amber-700 hover:bg-amber-100'
 :'bg-emerald-50 text-emerald-700 hover:bg-emerald-100'
}`}>
 {tournament.visibility ==='visible'?'隐藏':'显示'}
 </button>
 <button onClick={remove} className="btn-danger text-sm">删除比赛</button>
 </div>

 {/* Rounds section */}
 <div className="flex items-center justify-between mb-4">
 <h2 className="text-lg font-bold text-ink-900">赛次管理</h2>
 <button onClick={openCreateRound} className="btn-primary text-sm">+ 添加赛次</button>
 </div>

 {rounds.length === 0 ? (
 <div className="card p-12 text-center text-ink-500">
 <p>暂无赛次</p>
 <p className="text-sm mt-1">点击「添加赛次」创建第一个赛次</p>
 </div>
) : (
 <div className="space-y-3">
 {rounds.map((r, idx) => {
 const eff = r.effective_status ||'upcoming';
 const ms = r.manual_status ||'auto';
 const advLabel = getAdvanceLabel(r);
 const isClosed = eff ==='closed';
 const isSettled = !!r.settled_at;
 return (
 <div key={r.id} className="card p-5">
 <div className="flex items-start gap-3">
 <span className="w-8 h-8 rounded-lg bg-gradient-to-br from-neon-blue to-neon-indigo text-white text-sm font-bold flex items-center justify-center shrink-0">
 {idx + 1}
 </span>
 <div className="flex-1 min-w-0">
 <div className="flex items-center gap-2 flex-wrap mb-1">
 <span className="font-medium text-ink-900">{r.name}</span>
 <span className="px-1.5 py-0.5 rounded text-xs bg-neon-purple/10 text-neon-purple">{r.image_count} 图</span>
 <span className={`px-1.5 py-0.5 rounded text-xs font-medium ${
 eff ==='open'?'bg-emerald-100 text-emerald-700':
 eff ==='closed'?'bg-ink-100 text-ink-500':
'bg-blue-100 text-blue-700'
}`}>
 {eff ==='open'?'开放中': eff ==='closed'?'已截止':'即将开放'}
 </span>
 {ms !=='auto'&& (
 <span className="px-1.5 py-0.5 rounded text-xs bg-amber-100 text-amber-700">{manualStatusLabels[ms]}</span>
)}
 {advLabel && (
 <span className={`px-1.5 py-0.5 rounded text-xs font-medium ${isSettled ?'bg-neon-purple/20 text-neon-purple':'bg-blue-50 text-blue-600'}`}>
 {isSettled ?'✓':''}{advLabel}
 </span>
)}
 {isSettled && (
 <span className="px-1.5 py-0.5 rounded text-xs bg-emerald-100 text-emerald-700">已结算</span>
)}
 </div>
 <p className="text-xs text-ink-500">截止：{fmtDateTime(r.deadline)}</p>
 {r.start_date && <p className="text-xs text-ink-500">开始：{fmtDateTime(r.start_date)}</p>}
 {r.submit_requirement && <p className="text-xs text-ink-500">{r.submit_requirement}</p>}
 </div>
 </div>
 <div className="flex gap-1.5 mt-3 ml-11 flex-wrap">
 <button onClick={() => openEditRound(r)} className="px-2.5 py-1 rounded-lg bg-ink-100 text-ink-700 text-xs hover:bg-ink-200">编辑</button>
 <button onClick={() => openSongs(r.id, r.name)} className="px-2.5 py-1 rounded-lg bg-neon-purple/10 text-neon-purple text-xs hover:bg-neon-purple/20">曲目</button>
 <button onClick={() => removeRound(r)} className="px-2.5 py-1 rounded-lg bg-red-100 text-red-700 text-xs hover:bg-red-200">删除</button>
 <div className="w-px bg-ink-200 mx-0.5"/>
 {ms !=='open'&& (
 <button onClick={() => setManualStatus(r,'open')} className="px-2.5 py-1 rounded-lg bg-emerald-50 text-emerald-700 text-xs hover:bg-emerald-100">提前开放</button>
)}
 {ms !=='closed'&& (
 <button onClick={() => setManualStatus(r,'closed')} className="px-2.5 py-1 rounded-lg bg-amber-50 text-amber-700 text-xs hover:bg-amber-100">手动截止</button>
)}
 {ms !=='auto'&& (
 <button onClick={() => setManualStatus(r,'auto')} className="px-2.5 py-1 rounded-lg bg-blue-50 text-blue-700 text-xs hover:bg-blue-100">恢复自动</button>
)}
 {!isSettled && isClosed && r.advance_mode && r.advance_mode !=='none'&& (
 <>
 <div className="w-px bg-ink-200 mx-0.5"/>
 <button onClick={() => settleRound(r)} className="px-3 py-1 rounded-lg bg-gradient-to-r from-neon-blue to-neon-indigo text-white text-xs font-medium hover:opacity-90">
 结算
 </button>
 </>
)}
 </div>
 </div>
);
})}
 </div>
)}

 {/* ---- Edit Tournament Modal ---- */}
 {showEditForm && (
 <div className="fixed inset-0 z-50 bg-black/30 backdrop-blur-sm flex items-center justify-center p-4">
 <div className="card p-6 w-full max-w-full sm:max-w-lg max-h-[90vh] overflow-y-auto animate-modal-pop mx-4 sm:mx-0">
 <h2 className="text-lg font-bold mb-4 text-ink-900">编辑比赛</h2>
 <form onSubmit={submitEdit} className="space-y-4">
 <div>
 <label className="block text-sm font-medium text-ink-700 mb-1">比赛名称 *</label>
 <input className="input-field"value={editForm.name} onChange={e => setEditForm({...editForm, name: e.target.value})} required />
 </div>
 <div>
 <label className="block text-sm font-medium text-ink-700 mb-1">关联游戏 *</label>
 <input className="input-field"placeholder="如 Phigros, Arcaea, Muse Dash"value={editForm.game_title} onChange={e => setEditForm({...editForm, game_title: e.target.value})} required />
 </div>
 <div>
 <label className="block text-sm font-medium text-ink-700 mb-1">封面图片</label>
 <div className="flex items-center gap-3">
 {editForm.cover_image && (
 <div className="w-16 h-16 rounded-xl overflow-hidden border border-ink-200 shrink-0">
 <img src={resolveImageUrl(editForm.cover_image)} alt="cover"className="w-full h-full object-cover"/>
 </div>
)}
 <button type="button"onClick={() => coverRef.current?.click()} disabled={coverUploading} className="btn-ghost text-sm disabled:opacity-50">
 {coverUploading ?'上传中...': editForm.cover_image ?'更换封面':'上传封面'}
 </button>
 {editForm.cover_image && (
 <button type="button"onClick={() => setEditForm({...editForm, cover_image:''})} className="text-sm text-red-500 hover:underline">移除</button>
)}
 </div>
 <input ref={coverRef} type="file"accept="image/*"onChange={onCoverUpload} className="hidden"/>
 </div>
 <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
 <div>
 <label className="block text-sm font-medium text-ink-700 mb-1">开始时间 *</label>
 <input type="datetime-local"step="1"className="input-field"value={editForm.start_date} onChange={e => setEditForm({...editForm, start_date: e.target.value})} required />
 </div>
 <div>
 <label className="block text-sm font-medium text-ink-700 mb-1">结束时间 *</label>
 <input type="datetime-local"step="1"className="input-field"value={editForm.end_date} onChange={e => setEditForm({...editForm, end_date: e.target.value})} required />
 </div>
 </div>
  <div>
  <label className="block text-sm font-medium text-ink-700 mb-1">报名截止时间 *</label>
  <input type="datetime-local"step="1"className="input-field"value={editForm.registration_deadline} onChange={e => setEditForm({...editForm, registration_deadline: e.target.value})} required />
  <p className="text-xs text-ink-500 mt-1">截止后用户将无法报名此比赛</p>
  </div>
  <div>
  <label className="block text-sm font-medium text-ink-700 mb-1">报名开始时间</label>
  <input type="datetime-local"step="1"className="input-field"value={editForm.registration_start} onChange={e => setEditForm({...editForm, registration_start: e.target.value})} />
  <p className="text-xs text-ink-500 mt-1">设置后，在报名开始前前台显示"报名未开始"</p>
  </div>
 <div>
 <label className="block text-sm font-medium text-ink-700 mb-1">奖品池</label>
 <input className="input-field"placeholder="冠军 ¥3000 | 亚军 ¥1500"value={editForm.prize_info} onChange={e => setEditForm({...editForm, prize_info: e.target.value})} />
 </div>
 <div>
 <label className="block text-sm font-medium text-ink-700 mb-1">赛事描述</label>
 <textarea className="input-field"rows={3} value={editForm.description} onChange={e => setEditForm({...editForm, description: e.target.value})} />
 </div>
  <div>
  <label className="block text-sm font-medium text-ink-700 mb-1">可见性</label>
  <select className="input-field"value={editForm.visibility} onChange={e => setEditForm({...editForm, visibility: e.target.value})}>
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
  onClick={() => setEditForm({...editForm, prevent_rejoin: !editForm.prevent_rejoin})}
  className={`relative inline-flex h-6 w-11 items-center rounded-full transition-colors shrink-0 ${editForm.prevent_rejoin ? 'bg-neon-blue' : 'bg-ink-300'}`}
  >
  <span className={`inline-block h-4 w-4 transform rounded-full bg-white transition-transform ${editForm.prevent_rejoin ? 'translate-x-6' : 'translate-x-1'}`}/>
  </button>
  </div>
 <div className="flex gap-2 pt-2">
 <button type="submit"className="btn-primary flex-1">保存</button>
 <button type="button"onClick={() => setShowEditForm(false)} className="btn-ghost">取消</button>
 </div>
 </form>
 </div>
 </div>
)}

 {/* ---- Round Modal ---- */}
 {showRoundForm && (
 <div className="fixed inset-0 z-50 bg-black/30 backdrop-blur-sm flex items-center justify-center p-4">
 <div className="card p-6 w-full max-w-full sm:max-w-md mx-4 sm:mx-0 animate-modal-pop">
 <h2 className="text-lg font-bold mb-4 text-ink-900">{editingRound ?'编辑赛次':'添加赛次'}</h2>
 <form onSubmit={submitRound} className="space-y-4">
 <div>
 <label className="block text-sm font-medium text-ink-700 mb-1">赛次名称 *</label>
 <input className="input-field"placeholder="如 预选赛、淘汰赛、总决赛"value={roundForm.name} onChange={e => setRoundForm({...roundForm, name: e.target.value})} required />
 </div>
 <div>
 <label className="block text-sm font-medium text-ink-700 mb-1">开始时间</label>
 <input type="datetime-local"step="1"className="input-field"value={roundForm.start_date} onChange={e => setRoundForm({...roundForm, start_date: e.target.value})} />
 <p className="text-xs text-ink-500 mt-1">设置后，赛次开始前前台将显示「即将开放」</p>
 </div>
 <div>
 <label className="block text-sm font-medium text-ink-700 mb-1">截止时间 *</label>
 <input type="datetime-local"step="1"className="input-field"value={roundForm.deadline} onChange={e => setRoundForm({...roundForm, deadline: e.target.value})} required />
 </div>
 <div>
 <label className="block text-sm font-medium text-ink-700 mb-1">提交要求</label>
 <textarea className="input-field"rows={2} placeholder="上传成绩截图及游玩视频链接"value={roundForm.submit_requirement} onChange={e => setRoundForm({...roundForm, submit_requirement: e.target.value})} />
 </div>
 <div>
 <label className="block text-sm font-medium text-ink-700 mb-1">要求图片张数（1-6）*</label>
 <input type="number"min="1"max="6"className="input-field"value={roundForm.image_count} onChange={e => setRoundForm({...roundForm, image_count: Math.max(1, Math.min(6, Number(e.target.value)))})} required />
 </div>
 <div>
 <label className="block text-sm font-medium text-ink-700 mb-1">排序</label>
 <input type="number"className="input-field"value={roundForm.sort_order} onChange={e => setRoundForm({...roundForm, sort_order: Number(e.target.value)})} />
 </div>
 <div className="border-t border-ink-100 pt-3">
 <label className="block text-sm font-bold text-ink-700 mb-2">赛次晋级设置</label>
 <p className="text-xs text-ink-500 mb-3">设置后，赛次截止且所有审核完成后可进行结算，自动计算晋级名单</p>
 <div className="space-y-3">
 <div>
 <label className="block text-xs font-medium text-ink-600 mb-1">晋级模式</label>
 <select className="input-field text-sm"value={roundForm.advance_mode} onChange={e => setRoundForm({...roundForm, advance_mode: e.target.value, advance_value:''})}>
 {ADVANCE_MODES.map(m => <option key={m.value} value={m.value}>{m.label}</option>)}
 </select>
 </div>
 {roundForm.advance_mode !=='none'&& (
 <div>
 <label className="block text-xs font-medium text-ink-600 mb-1">
 晋级参数 {ADVANCE_MODES.find(m => m.value === roundForm.advance_mode)?.unit &&`（单位：${ADVANCE_MODES.find(m => m.value === roundForm.advance_mode).unit}）`}
 </label>
 <input type="number"step="any"className="input-field text-sm"placeholder={ADVANCE_MODES.find(m => m.value === roundForm.advance_mode)?.placeholder} value={roundForm.advance_value} onChange={e => setRoundForm({...roundForm, advance_value: e.target.value})} />
 </div>
)}
 </div>
 </div>
 <div className="flex gap-2 pt-2">
 <button type="submit"className="btn-primary flex-1">{editingRound ?'保存':'创建'}</button>
 <button type="button"onClick={() => setShowRoundForm(false)} className="btn-ghost">取消</button>
 </div>
 </form>
 </div>
 </div>
)}

 {/* ---- Songs Management Modal ---- */}
 {showSongs && (
 <div className="fixed inset-0 z-50 bg-black/30 backdrop-blur-sm flex items-center justify-center p-4 animate-fade-in">
 <div className="card p-6 w-full max-w-full sm:max-w-2xl max-h-[85vh] overflow-y-auto animate-modal-pop mx-4 sm:mx-0">
 <div className="flex items-center justify-between mb-4">
 <div className="flex items-center gap-2">
 <svg className="w-5 h-5 text-neon-purple"fill="none"stroke="currentColor"viewBox="0 0 24 24">
 <path strokeLinecap="round"strokeLinejoin="round"strokeWidth={2} d="M9 19V6l12-3v13M9 19c0 1.105-1.343 2-3 2s-3-.895-3-2 1.343-2 3-2 3 .895 3 2zm12-3c0 1.105-1.343 2-3 2s-3-.895-3-2 1.343-2 3-2 3 .895 3 2zM9 10l12-3"/>
 </svg>
 <h2 className="text-lg font-bold text-ink-900">曲目管理</h2>
 <span className="text-sm text-ink-500">— {showSongs.roundName}</span>
 </div>
 <button onClick={() => setShowSongs(null)} className="w-8 h-8 rounded-lg hover:bg-ink-100 flex items-center justify-center text-ink-500">
 <svg className="w-5 h-5"fill="none"stroke="currentColor"viewBox="0 0 24 24"><path strokeLinecap="round"strokeLinejoin="round"strokeWidth={2} d="M6 18L18 6M6 6l12 12"/></svg>
 </button>
 </div>

 {songsLoading ? (
 <div className="py-8 text-center text-ink-500">加载中...</div>
) : songsList.length === 0 ? (
 <div className="py-6 text-center text-ink-500 text-sm mb-4">暂无曲目，在下方添加</div>
) : (
 <div className="space-y-2 mb-4">
 {songsList.map((s, i) => (
 <div key={s.id} className="flex items-start gap-3 px-4 py-3 rounded-xl bg-ink-50/70 border border-ink-200/50">
 <span className="w-7 h-7 rounded-lg bg-gradient-to-br from-neon-purple/20 to-neon-blue/10 text-neon-purple text-xs font-bold flex items-center justify-center shrink-0 mt-0.5">{i + 1}</span>
 <div className="flex-1 min-w-0">
 <div className="flex items-center gap-2 flex-wrap">
 <span className="font-medium text-ink-900 text-sm">{s.title}</span>
 {s.difficulty && <span className={`px-1.5 py-0.5 rounded text-xs font-medium ${diffCls(s.difficulty)}`}>{s.difficulty} Lv.{s.chart_level}</span>}
 </div>
 {s.artist && <p className="text-xs text-ink-500 mt-0.5">{s.artist}</p>}
 {s.note && <p className="text-xs text-ink-500 mt-1">{s.note}</p>}
 </div>
 <div className="flex gap-1 shrink-0">
 <button onClick={() => editSong(s)} className="px-2 py-1 rounded-lg bg-ink-100 text-ink-700 text-xs hover:bg-ink-200">编辑</button>
 <button onClick={() => removeSong(s.id)} className="px-2 py-1 rounded-lg bg-red-100 text-red-700 text-xs hover:bg-red-200">删除</button>
 </div>
 </div>
))}
 </div>
)}

 <div className="flex items-center justify-between px-4 py-3 rounded-xl bg-gradient-to-r from-neon-blue/5 to-neon-indigo/5 border border-neon-blue/10 mb-4">
 <div className="flex items-center gap-2">
 <span className="text-sm text-ink-700">曲目发布状态：</span>
 <span className={`px-2 py-0.5 rounded-full text-xs font-medium ${
 songPubStatus ==='published'?'bg-emerald-100 text-emerald-700':
 songPubStatus ==='scheduled'?'bg-amber-100 text-amber-700':
'bg-ink-100 text-ink-500'
}`}>{pubStatusLabels[songPubStatus]}</span>
 {songPubStatus ==='scheduled'&& songPubAt && <span className="text-xs text-ink-500">发布时间：{songPubAt}</span>}
 </div>
 <button onClick={openPublishModal} className="px-3 py-1.5 rounded-lg bg-neon-blue/10 text-neon-blue text-xs font-medium hover:bg-neon-blue/20 transition-colors">设置发布</button>
 </div>

 <div className="border-t border-ink-100 pt-4">
 <h3 className="text-sm font-bold text-ink-700 mb-3">{editingSongId ?'编辑曲目':'添加曲目'}</h3>
 <form onSubmit={submitSong} className="space-y-3">
 <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
 <div>
 <label className="block text-xs font-medium text-ink-600 mb-1">曲目名称 *</label>
 <input className="input-field text-sm"placeholder="如 Spasmodic"value={songForm.title} onChange={e => setSongForm({...songForm, title: e.target.value})} required />
 </div>
 <div>
 <label className="block text-xs font-medium text-ink-600 mb-1">曲师</label>
 <input className="input-field text-sm"placeholder="如 Lin-g"value={songForm.artist} onChange={e => setSongForm({...songForm, artist: e.target.value})} />
 </div>
 </div>
 <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
 <div>
 <label className="block text-xs font-medium text-ink-600 mb-1">难度 *</label>
 <select className="input-field text-sm"value={songForm.difficulty} onChange={e => setSongForm({...songForm, difficulty: e.target.value})} required>
 {DIFFICULTIES.map(d => <option key={d.value} value={d.value}>{d.label}</option>)}
 </select>
 </div>
 <div>
 <label className="block text-xs font-medium text-ink-600 mb-1">等级 (1-17) *</label>
 <input type="number"min="1"max="17"className="input-field text-sm"placeholder="如 15"value={songForm.chart_level} onChange={e => setSongForm({...songForm, chart_level: e.target.value})} required />
 </div>
 </div>
 <div>
 <label className="block text-xs font-medium text-ink-600 mb-1">备注</label>
 <textarea className="input-field text-sm"rows={2} placeholder="如：指定曲目一"value={songForm.note} onChange={e => setSongForm({...songForm, note: e.target.value})} />
 </div>
 <div className="flex gap-2">
 <button type="submit"className="btn-primary text-sm flex-1">{editingSongId ?'保存':'添加'}</button>
 {editingSongId && (
 <button type="button"onClick={() => {setEditingSongId(null); setSongForm({title:'', artist:'', difficulty:'EZ', chart_level:'1', note:''});}} className="btn-ghost text-sm">取消编辑</button>
)}
 </div>
 </form>
 </div>
 </div>
 </div>
)}

 {/* ---- Song Publish Modal ---- */}
 {showPublishModal && (
 <div className="fixed inset-0 z-[60] bg-black/30 backdrop-blur-sm flex items-center justify-center p-4 animate-fade-in">
 <div className="card p-6 w-full max-w-full sm:max-w-md mx-4 sm:mx-0 animate-modal-pop">
 <h3 className="text-lg font-bold text-ink-900 mb-1">曲目发布设置</h3>
 <p className="text-sm text-ink-500 mb-4">选择曲目的发布方式</p>
 <div className="space-y-2 mb-5">
 <label className={`flex items-start gap-3 px-4 py-3 rounded-xl border cursor-pointer transition-all ${publishDraft.status ==='hidden'?'border-neon-blue bg-neon-blue/5':'border-ink-200 hover:border-ink-300'}`}>
 <input type="radio"name="pubStatus"value="hidden"checked={publishDraft.status ==='hidden'} onChange={e => setPublishDraft({...publishDraft, status: e.target.value})} className="mt-1 accent-neon-blue"/>
 <div>
 <p className="text-sm font-medium text-ink-900">暂不发布</p>
 <p className="text-xs text-ink-500 mt-0.5">前台显示「曲目即将公布」，用户无法查看曲目</p>
 </div>
 </label>
 <label className={`flex items-start gap-3 px-4 py-3 rounded-xl border cursor-pointer transition-all ${publishDraft.status ==='scheduled'?'border-neon-blue bg-neon-blue/5':'border-ink-200 hover:border-ink-300'}`}>
 <input type="radio"name="pubStatus"value="scheduled"checked={publishDraft.status ==='scheduled'} onChange={e => setPublishDraft({...publishDraft, status: e.target.value})} className="mt-1 accent-neon-blue"/>
 <div className="flex-1">
 <p className="text-sm font-medium text-ink-900">定时发布</p>
 <p className="text-xs text-ink-500 mt-0.5">前台显示「曲目即将公布」，到达指定时间后自动公开</p>
 {publishDraft.status ==='scheduled'&& (
 <input type="datetime-local"step="1"className="input-field text-sm mt-2"value={publishDraft.at} onChange={e => setPublishDraft({...publishDraft, at: e.target.value})} placeholder="选择发布时间"/>
)}
 </div>
 </label>
 <label className={`flex items-start gap-3 px-4 py-3 rounded-xl border cursor-pointer transition-all ${publishDraft.status ==='published'?'border-neon-blue bg-neon-blue/5':'border-ink-200 hover:border-ink-300'}`}>
 <input type="radio"name="pubStatus"value="published"checked={publishDraft.status ==='published'} onChange={e => setPublishDraft({...publishDraft, status: e.target.value})} className="mt-1 accent-neon-blue"/>
 <div>
 <p className="text-sm font-medium text-ink-900">立即发布</p>
 <p className="text-xs text-ink-500 mt-0.5">前台显示「查看曲目」按钮，用户可立即查看</p>
 </div>
 </label>
 </div>
 <div className="flex gap-2">
 <button onClick={submitPublish} className="btn-primary flex-1">确认</button>
 <button onClick={() => setShowPublishModal(false)} className="btn-ghost">取消</button>
 </div>
 </div>
 </div>
)}

 {/* ---- Registrations Modal ---- */}
 {regModal && (
 <div className="fixed inset-0 z-50 bg-black/30 backdrop-blur-sm flex items-center justify-center p-4 animate-fade-in">
 <div className="card p-6 w-full max-w-full sm:max-w-2xl max-h-[85vh] overflow-y-auto animate-modal-pop mx-4 sm:mx-0">
 <div className="flex items-center justify-between mb-4">
 <h2 className="text-lg font-bold text-ink-900">报名用户管理 — {tournament.name}</h2>
 <button onClick={() => setRegModal(false)} className="w-8 h-8 rounded-lg hover:bg-ink-100 flex items-center justify-center text-ink-500">
 <svg className="w-5 h-5"fill="none"stroke="currentColor"viewBox="0 0 24 24"><path strokeLinecap="round"strokeLinejoin="round"strokeWidth={2} d="M6 18L18 6M6 6l12 12"/></svg>
 </button>
 </div>

 <div className="flex gap-2 mb-4">
 <input className="input-field flex-1 text-sm"placeholder="搜索邮箱或昵称"value={regSearch} onChange={e => setRegSearch(e.target.value)} onKeyDown={e => {if (e.key ==='Enter') handleRegSearch();}} />
 <button onClick={handleRegSearch} className="btn-primary text-sm">搜索</button>
 </div>

 {regLoading ? (
 <div className="text-center py-8 text-ink-500">加载中...</div>
) : registrations.length === 0 ? (
 <div className="text-center py-8 text-ink-500 text-sm">暂无报名用户</div>
) : (
 <div className="space-y-2 mb-4">
 {registrations.map(reg => (
 <div key={reg.id} className="flex items-center gap-3 px-4 py-3 rounded-xl bg-ink-50/70 border border-ink-200/50">
 <div className="shrink-0">
 {reg.player_number && (
 <span className="px-2 py-1 rounded-lg text-xs font-mono bg-neon-blue/10 text-neon-blue font-bold tracking-wider">{reg.player_number}</span>
)}
 </div>
 <div className="flex-1 min-w-0">
 <div className="flex items-center gap-2 flex-wrap">
 <span className="text-sm font-medium text-ink-900">{reg.user?.email || reg.email ||'—'}</span>
 {reg.user?.nickname && <Link to={`/user/${reg.user_id}`} className="text-xs text-ink-500 hover:text-neon-blue transition-colors">({reg.user.nickname})</Link>}
 </div>
 <p className="text-xs text-ink-500 mt-0.5">报名时间：{fmtDateTime(reg.created_at)}</p>
 </div>
 <button onClick={() => handleRemoveReg(reg.id)} className="px-2.5 py-1 rounded-lg bg-red-100 text-red-700 text-xs hover:bg-red-200 shrink-0">删除</button>
 </div>
))}
 </div>
)}

 {regTotal > 20 && (
 <div className="flex items-center justify-center gap-2 mb-4">
 <button onClick={() => {if (regPage > 1) {const p = regPage - 1; setRegPage(p); loadRegistrations(p, regSearch);}}} disabled={regPage <= 1} className="px-3 py-1.5 rounded-lg bg-ink-100 text-ink-700 text-xs hover:bg-ink-200 disabled:opacity-40">上一页</button>
 <span className="text-sm text-ink-500">第 {regPage} 页 / 共 {Math.ceil(regTotal / 20)} 页（{regTotal} 条）</span>
 <button onClick={() => {const max = Math.ceil(regTotal / 20); if (regPage < max) {const p = regPage + 1; setRegPage(p); loadRegistrations(p, regSearch);}}} disabled={regPage >= Math.ceil(regTotal / 20)} className="px-3 py-1.5 rounded-lg bg-ink-100 text-ink-700 text-xs hover:bg-ink-200 disabled:opacity-40">下一页</button>
 </div>
)}

 <div className="border-t border-ink-100 pt-4">
 {!showAddReg ? (
 <button onClick={() => setShowAddReg(true)} className="btn-primary text-sm">添加报名</button>
) : (
 <form onSubmit={handleAddReg} className="flex items-end gap-2">
 <div className="flex-1">
 <label className="block text-xs font-medium text-ink-600 mb-1">用户 ID</label>
 <input className="input-field text-sm"placeholder="输入 user_id"value={addRegUserId} onChange={e => setAddRegUserId(e.target.value)} required />
 </div>
 <button type="submit"className="btn-primary text-sm">确认添加</button>
 <button type="button"onClick={() => {setShowAddReg(false); setAddRegUserId('');}} className="btn-ghost text-sm">取消</button>
 </form>
)}
 </div>
 </div>
 </div>
)}
 </div>
);
}
