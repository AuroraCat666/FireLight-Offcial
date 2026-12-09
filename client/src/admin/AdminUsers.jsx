import {useEffect, useState, useCallback} from'react';
import {admin as adminApi, upload} from'../api';
import {useUI} from'../components/UIProvider.jsx';
import {fmtDateTime} from'../utils/date.js';
import {useModalBehavior} from'../utils/useModal.js';
import AdminUserProfile from'./AdminUserProfile.jsx';

const BAN_DURATIONS = [
 {value: 0, label:'永久封禁'},
 {value: 1, label:'1 小时'},
 {value: 24, label:'1 天'},
 {value: 168, label:'7 天'},
 {value: 720, label:'30 天'},
];

const PAGE_SIZE = 20;

export default function AdminUsers() {
 const {toast, confirm} = useUI();
 const [users, setUsers] = useState([]);
 const [total, setTotal] = useState(0);
 const [page, setPage] = useState(1);
 const [search, setSearch] = useState('');
 const [searchInput, setSearchInput] = useState('');
 const [loading, setLoading] = useState(true);

  // current user info
  let currentUser = null;
  try { currentUser = JSON.parse(localStorage.getItem('firelight_user') ||'null'); } catch {}
  const isRootAdmin = currentUser?.is_root === 1;

 // batch selection
 const [selectedIds, setSelectedIds] = useState(new Set());

 // create user form
 const [showCreateForm, setShowCreateForm] = useState(false);
 const [createForm, setCreateForm] = useState({email:'', password:'', nickname:'', role:'user'});
 const [creating, setCreating] = useState(false);

 // ban modal
 const [banTarget, setBanTarget] = useState(null);

// edit modal
  const [editTarget, setEditTarget] = useState(null);
  const [editForm, setEditForm] = useState({nickname:'', email:'', role:'user', password:'', avatar:''});
  const [editing, setEditing] = useState(false);
  const [editAvatarUploading, setEditAvatarUploading] = useState(false);
  const [viewUser, setViewUser] = useState(null);
  useModalBehavior(showCreateForm, () => setShowCreateForm(false));
  useModalBehavior(!!banTarget, () => setBanTarget(null));
  useModalBehavior(!!editTarget, () => setEditTarget(null));
  useModalBehavior(!!viewUser, () => setViewUser(null));

 const load = useCallback((p, q) => {
 setLoading(true);
 adminApi.users({page: p, pageSize: PAGE_SIZE, q: q ||''})
 .then(({data}) => {
 setUsers(data?.users || []);
 setTotal(data.total);
 setPage(data.page);
})
 .finally(() => setLoading(false));
}, []);

 useEffect(() => {load(1,'');}, [load]);

 const totalPages = Math.ceil(total / PAGE_SIZE) || 1;

 // Root admin can select non-root admins and users, but not themselves
 // Non-root admin cannot select any admin
 const canSelectUser = (u) => {
 if (u.is_root === 1) return false;
 if (u.id === currentUser?.id) return false;
 if (u.role ==='admin') return isRootAdmin;
 return true;
};
 const selectableUsers = users.filter(canSelectUser);
 const isAllSelected = selectableUsers.length > 0 && selectableUsers.every(u => selectedIds.has(u.id));

 const handleSearch = () => {
 setSearch(searchInput);
 load(1, searchInput);
};

 const handlePageChange = (newPage) => {
 load(newPage, search);
};

 const toggleSelect = (id) => {
 setSelectedIds(prev => {
 const next = new Set(prev);
 if (next.has(id)) next.delete(id);
 else next.add(id);
 return next;
});
};

 const toggleSelectAll = () => {
 const selectableIds = selectableUsers.map(u => u.id);
 if (isAllSelected) {
 setSelectedIds(prev => {
 const next = new Set(prev);
 selectableIds.forEach(id => next.delete(id));
 return next;
});
} else {
 setSelectedIds(prev => {
 const next = new Set(prev);
 selectableIds.forEach(id => next.add(id));
 return next;
});
}
};

 const clearSelection = () => setSelectedIds(new Set());

 const handleBatchBan = () => {
 if (selectedIds.size === 0) return;
 setBanTarget({ids: Array.from(selectedIds), duration: 0});
};

 const handleBatchUnban = async () => {
 if (selectedIds.size === 0) return;
 const ids = Array.from(selectedIds);
 const ok = await confirm({
 title:'批量解封用户',
 message:`确认批量解封 ${ids.length} 位用户？`,
 confirmText:'确认解封',
 danger: false,
});
 if (!ok) return;
 try {
 await adminApi.batchUnban({ids});
 toast.success(`已批量解封 ${ids.length} 位用户`);
 clearSelection();
 load(page, search);
} catch (err) {
 toast.error(err.response?.data?.error ||'操作失败');
}
};

 const handleBatchDelete = async () => {
 if (selectedIds.size === 0) return;
 const ids = Array.from(selectedIds);
 const ok = await confirm({
 title:'批量删除用户',
 message:`确认批量删除 ${ids.length} 位用户？\n此操作不可恢复！这些用户的所有提交记录、报名记录和申诉记录也将被删除。`,
 confirmText:'确认删除',
 danger: true,
});
 if (!ok) return;
 try {
 await adminApi.batchDelete({ids});
 toast.success(`已批量删除 ${ids.length} 位用户`);
 clearSelection();
 load(page, search);
} catch (err) {
 toast.error(err.response?.data?.error ||'删除失败');
}
};

 const toggleBan = async (u) => {
 if (u.banned) {
 await adminApi.unbanUser(u.id);
 toast.success(`已解封 ${u.nickname}`);
 load(page, search);
} else {
 setBanTarget({ids: [u.id], user: u, duration: 0});
}
};

 const confirmBan = async () => {
 if (!banTarget) return;
 const {ids, user, duration} = banTarget;
 const isBatch = !user;

 const ok = await confirm({
 title: isBatch ?'批量封禁用户':'封禁用户',
 message: isBatch
 ?`确认批量封禁 ${ids.length} 位用户？\n${duration === 0 ?'永久封禁':`封禁时长：${BAN_DURATIONS.find(d => d.value === duration)?.label}`}`
 :`确认封禁用户 ${user.nickname}（${user.email}）？\n${duration === 0 ?'永久封禁':`封禁时长：${BAN_DURATIONS.find(d => d.value === duration)?.label}`}`,
 confirmText: isBatch ?'确认批量封禁':'确认封禁',
 danger: true,
});
 if (!ok) {setBanTarget(null); return;}
 try {
 if (isBatch) {
 await adminApi.batchBan({ids, duration});
 toast.success(`已批量封禁 ${ids.length} 位用户`);
 clearSelection();
} else {
 await adminApi.banUser(user.id, duration);
 toast.success(`已封禁 ${user.nickname}`);
}
 setBanTarget(null);
 load(page, search);
} catch (err) {
 toast.error(err.response?.data?.error ||'操作失败');
}
};

 const removeUser = async (u) => {
 const ok = await confirm({
 title:'删除用户',
 message:`确认删除用户 ${u.nickname}（${u.email}）？\n此操作不可恢复！该用户的所有提交记录、报名记录和申诉记录也将被删除。`,
 confirmText:'确认删除',
 danger: true,
});
 if (!ok) return;
 try {
 await adminApi.deleteUser(u.id);
 toast.success(`已删除 ${u.nickname}`);
 load(page, search);
} catch (err) {
 toast.error(err.response?.data?.error ||'删除失败');
}
};

 const submitCreate = async (e) => {
 e.preventDefault();
 setCreating(true);
 try {
 await adminApi.createUser(createForm);
 toast.success('用户创建成功');
 setShowCreateForm(false);
 setCreateForm({email:'', password:'', nickname:'', role:'user'});
 load(1, search);
} catch (err) {
 toast.error(err.response?.data?.error ||'创建失败');
} finally {
 setCreating(false);
}
};

 const handleEditAvatarUpload = async (e) => {
 const file = e.target.files?.[0];
 if (!file) return;
 if (!file.type.startsWith('image/')) {
 toast.error('仅支持图片文件');
 return;
}
 setEditAvatarUploading(true);
 try {
 const formData = new FormData();
 formData.append('avatar', file);
 const res = await upload.avatar(formData);
 setEditForm(prev => ({...prev, avatar: res.data.url}));
 toast.success('头像已选择，保存后生效');
} catch (err) {
 toast.error(err.response?.data?.error ||'头像上传失败');
} finally {
 setEditAvatarUploading(false);
}
};

 const openEdit = (u) => {
 setEditTarget(u);
 setEditForm({nickname: u.nickname, email: u.email, role: u.role, password:'', avatar: u.avatar ||''});
};

 const submitEdit = async (e) => {
 e.preventDefault();
 setEditing(true);
 try {
 const data = {nickname: editForm.nickname, email: editForm.email, role: editForm.role, avatar: editForm.avatar};
 if (editForm.password) data.password = editForm.password;
 await adminApi.editUser(editTarget.id, data);
 toast.success('用户信息已更新');
 setEditTarget(null);
 load(page, search);
} catch (err) {
 toast.error(err.response?.data?.error ||'更新失败');
} finally {
 setEditing(false);
}
};

 return (
 <div className="animate-fade-in">
 <div className="flex flex-col sm:flex-row sm:items-center justify-between mb-6 gap-3">
 <h1 className="text-2xl font-bold text-ink-900">用户管理</h1>
 <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
 <input
 type="text"
 className="input-field max-w-xs"
 placeholder="搜索邮箱或昵称..."
 value={searchInput}
 onChange={(e) => setSearchInput(e.target.value)}
 onKeyDown={(e) => e.key ==='Enter'&& handleSearch()}
 />
 <button onClick={handleSearch} className="btn-ghost whitespace-nowrap">搜索</button>
 <button onClick={() => setShowCreateForm(true)} className="btn-primary whitespace-nowrap">+ 新建用户</button>
 </div>
 </div>

 {/* Batch action bar */}
 {selectedIds.size > 0 && (
 <div className="flex flex-col sm:flex-row sm:items-center gap-2 sm:gap-3 px-4 py-3 bg-neon-blue/5 border border-neon-blue/20 rounded-xl mb-3 animate-fade-in">
 <span className="text-sm font-medium text-neon-blue shrink-0">已选择 {selectedIds.size} 人</span>
 <div className="flex-1 hidden sm:block"/>
 <div className="flex flex-wrap gap-2">
 <button
 onClick={handleBatchBan}
 className="px-3 py-1.5 rounded-lg text-xs font-medium transition-colors bg-red-100 text-red-700 hover:bg-red-200"
 >
 批量封禁
 </button>
 <button
 onClick={handleBatchUnban}
 className="px-3 py-1.5 rounded-lg text-xs font-medium transition-colors bg-emerald-100 text-emerald-700 hover:bg-emerald-200"
 >
 批量解封
 </button>
 <button
 onClick={handleBatchDelete}
 className="px-3 py-1.5 rounded-lg text-xs font-medium transition-colors bg-ink-100 text-ink-600 hover:bg-red-100 hover:text-red-700"
 >
 批量删除
 </button>
 <button
 onClick={clearSelection}
 className="px-3 py-1.5 rounded-lg text-xs font-medium transition-colors bg-ink-100 text-ink-600 hover:bg-ink-200"
 >
 取消选择
 </button>
 </div>
 </div>
)}

 <div className="card overflow-x-auto">
 <table className="w-full min-w-[700px]">
 <thead className="bg-ink-50 border-b border-ink-200">
 <tr className="text-left text-xs text-ink-500 uppercase tracking-wider">
 <th className="px-4 py-3 w-10">
 <input
 type="checkbox"
 className="w-4 h-4 rounded accent-neon-blue"
 checked={isAllSelected}
 onChange={toggleSelectAll}
 />
 </th>
 <th className="px-4 py-3">ID</th>
 <th className="px-4 py-3">昵称</th>
 <th className="px-4 py-3">邮箱</th>
 <th className="px-4 py-3">角色</th>
 <th className="px-4 py-3">状态</th>
 <th className="px-4 py-3">注册时间</th>
 <th className="px-4 py-3 text-right">操作</th>
 </tr>
 </thead>
 <tbody className="divide-y divide-ink-100">
 {loading ? (
 <tr><td colSpan="8"className="px-4 py-12 text-center text-ink-500">加载中...</td></tr>
) : users.length === 0 ? (
 <tr><td colSpan="8"className="px-4 py-12 text-center text-ink-500">暂无用户</td></tr>
) : (
 users.map(u => {
 const canEdit = isRootAdmin || (u.role !=='admin'&& u.is_root !== 1);
 const canBan = isRootAdmin ? (u.id !== currentUser?.id && u.is_root !== 1) : u.role ==='user';
 const canDelete = isRootAdmin ? (u.id !== currentUser?.id && u.is_root !== 1) : u.role ==='user';
 return (
 <tr key={u.id} className="hover:bg-ink-50/50 transition-colors">
 <td className="px-4 py-3">
 {canSelectUser(u) && (
 <input
 type="checkbox"
 className="w-4 h-4 rounded accent-neon-blue"
 checked={selectedIds.has(u.id)}
 onChange={() => toggleSelect(u.id)}
 />
)}
 </td>
 <td className="px-4 py-3 text-sm text-ink-500 font-mono">{u.id}</td>
 <td className="px-4 py-3 text-sm font-medium text-ink-900">{u.nickname}</td>
 <td className="px-4 py-3 text-sm text-ink-700">{u.email}</td>
 <td className="px-4 py-3">
 {u.is_root === 1
 ? <span className="px-2 py-0.5 rounded-full text-xs bg-gradient-to-r from-neon-blue to-neon-indigo text-white font-medium">根管理员</span>
 : u.role ==='admin'
 ? <span className="px-2 py-0.5 rounded-full text-xs bg-neon-purple/10 text-neon-purple font-medium">管理员</span>
 : <span className="px-2 py-0.5 rounded-full text-xs bg-ink-100 text-ink-500">用户</span>
}
 </td>
 <td className="px-4 py-3">
 {u.banned
  ? <div><span className="badge-rejected">已封禁</span>{u.ban_until && <p className="text-xs text-ink-400 mt-0.5">至 {fmtDateTime(u.ban_until)}</p>}</div>
 : <span className="badge-approved">正常</span>
}
 </td>
 <td className="px-4 py-3 text-sm text-ink-500">{fmtDateTime(u.created_at)}</td>
  <td className="px-4 py-3 text-right">
  <div className="flex items-center justify-end gap-1.5">
  <button
  onClick={() => setViewUser(u)}
  className="px-3 py-1.5 rounded-lg text-xs font-medium transition-colors bg-ink-100 text-ink-600 hover:bg-neon-blue/10 hover:text-neon-blue"
  title="查看用户信息"
  >
  <svg className="w-3.5 h-3.5"fill="none"stroke="currentColor"viewBox="0 0 24 24"><path strokeLinecap="round"strokeLinejoin="round"strokeWidth={2} d="M15 12a3 3 0 11-6 0 3 3 0 016 0z"/><path strokeLinecap="round"strokeLinejoin="round"strokeWidth={2} d="M2.458 12C3.732 7.943 7.523 5 12 5c4.478 0 8.268 2.943 9.542 7-1.274 4.057-5.064 7-9.542 7-4.477 0-8.268-2.943-9.542-7z"/></svg>
  </button>
  {canEdit && (
 <button
 onClick={() => openEdit(u)}
 className="px-3 py-1.5 rounded-lg text-xs font-medium transition-colors bg-neon-blue/10 text-neon-blue hover:bg-neon-blue/20"
 title="编辑用户"
 >
 <svg className="w-3.5 h-3.5"fill="none"stroke="currentColor"viewBox="0 0 24 24"><path strokeLinecap="round"strokeLinejoin="round"strokeWidth={2} d="M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z"/></svg>
 </button>
)}
 {canBan && (
 <button
 onClick={() => toggleBan(u)}
 className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors ${
 u.banned
 ?'bg-emerald-100 text-emerald-700 hover:bg-emerald-200'
 :'bg-red-100 text-red-700 hover:bg-red-200'
}`}
 >
 {u.banned ?'解封':'封禁'}
 </button>
)}
 {canDelete && (
 <button
 onClick={() => removeUser(u)}
 className="px-3 py-1.5 rounded-lg text-xs font-medium transition-colors bg-ink-100 text-ink-600 hover:bg-red-100 hover:text-red-700"
 title="删除用户"
 >
 <svg className="w-3.5 h-3.5"fill="none"stroke="currentColor"viewBox="0 0 24 24"><path strokeLinecap="round"strokeLinejoin="round"strokeWidth={2} d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16"/></svg>
 </button>
)}
 </div>
 </td>
 </tr>
);
})
)}
 </tbody>
 </table>
 </div>

 {/* Pagination */}
 {total > 0 && (
 <div className="flex flex-col sm:flex-row sm:items-center justify-between mt-4 gap-2">
 <p className="text-sm text-ink-500">
 共 {total} 条，第 {page}/{totalPages} 页
 </p>
 <div className="flex items-center gap-1">
 <button
 onClick={() => handlePageChange(1)}
 disabled={page === 1}
 className="hidden sm:inline-flex px-3 py-1.5 rounded-lg text-sm border border-ink-200 disabled:opacity-40 hover:bg-ink-100 transition-colors"
 >
 首页
 </button>
 <button
 onClick={() => handlePageChange(page - 1)}
 disabled={page === 1}
 className="px-3 py-1.5 rounded-lg text-sm border border-ink-200 disabled:opacity-40 hover:bg-ink-100 transition-colors"
 >
 上一页
 </button>
 <span className="px-3 py-1.5 text-sm text-ink-600">{page} / {totalPages}</span>
 <button
 onClick={() => handlePageChange(page + 1)}
 disabled={page === totalPages}
 className="px-3 py-1.5 rounded-lg text-sm border border-ink-200 disabled:opacity-40 hover:bg-ink-100 transition-colors"
 >
 下一页
 </button>
 <button
 onClick={() => handlePageChange(totalPages)}
 disabled={page === totalPages}
 className="hidden sm:inline-flex px-3 py-1.5 rounded-lg text-sm border border-ink-200 disabled:opacity-40 hover:bg-ink-100 transition-colors"
 >
 末页
 </button>
 </div>
 </div>
)}

 {/* Create User Modal */}
 {showCreateForm && (
 <div className="fixed inset-0 z-50 bg-black/30 backdrop-blur-sm flex items-center justify-center p-4">
 <div className="card p-6 w-full max-w-full sm:max-w-md mx-4 sm:mx-0 animate-modal-pop">
 <h2 className="text-lg font-bold mb-4 text-ink-900">新建用户</h2>
 <form onSubmit={submitCreate} className="space-y-4">
 <div>
 <label className="block text-sm font-medium text-ink-700 mb-1">邮箱 *</label>
 <input type="email"className="input-field"placeholder="user@example.com"value={createForm.email} onChange={e => setCreateForm({...createForm, email: e.target.value})} required />
 </div>
 <div>
 <label className="block text-sm font-medium text-ink-700 mb-1">昵称 *</label>
 <input className="input-field"placeholder="昵称"value={createForm.nickname} onChange={e => setCreateForm({...createForm, nickname: e.target.value})} required />
 </div>
 <div>
 <label className="block text-sm font-medium text-ink-700 mb-1">密码 *（至少6位）</label>
 <input type="password"className="input-field"placeholder="******"value={createForm.password} onChange={e => setCreateForm({...createForm, password: e.target.value})} required />
 </div>
 <div>
 <label className="block text-sm font-medium text-ink-700 mb-1">角色</label>
 <select className="input-field"value={createForm.role} onChange={e => setCreateForm({...createForm, role: e.target.value})}>
 <option value="user">普通用户</option>
 <option value="admin">管理员</option>
 </select>
 </div>
 <div className="flex gap-2 pt-2">
 <button type="submit"disabled={creating} className="btn-primary flex-1 disabled:opacity-50">
 {creating ?'创建中...':'创建'}
 </button>
 <button type="button"onClick={() => setShowCreateForm(false)} className="btn-ghost">取消</button>
 </div>
 </form>
 </div>
 </div>
)}

 {/* Ban Duration Modal */}
 {banTarget && (
 <div className="fixed inset-0 z-[55] bg-black/30 backdrop-blur-sm flex items-center justify-center p-4 animate-fade-in"onClick={() => setBanTarget(null)}>
 <div className="card p-6 w-full max-w-full sm:max-w-sm mx-4 sm:mx-0 animate-modal-pop"onClick={e => e.stopPropagation()}>
 <h3 className="text-lg font-bold text-ink-900 mb-2">选择封禁时长</h3>
 <p className="text-sm text-ink-500 mb-4">
 {banTarget.user ?`用户：${banTarget.user.nickname}（${banTarget.user.email}）`:`已选择 ${banTarget.ids.length} 位用户`}
 </p>
 <div className="space-y-2 mb-4">
 {BAN_DURATIONS.map(d => (
 <label key={d.value} className={`flex items-center gap-3 px-4 py-3 rounded-xl border cursor-pointer transition-all ${
 banTarget.duration === d.value ?'border-neon-blue bg-neon-blue/5':'border-ink-200 hover:border-ink-300'
}`}>
 <input type="radio"name="banDuration"value={d.value} checked={banTarget.duration === d.value} onChange={e => setBanTarget({...banTarget, duration: Number(e.target.value)})} className="accent-neon-blue"/>
 <span className="text-sm font-medium text-ink-900">{d.label}</span>
 </label>
))}
 </div>
 <div className="flex gap-2">
 <button onClick={confirmBan} className="btn-danger flex-1">确认封禁</button>
 <button onClick={() => setBanTarget(null)} className="btn-ghost">取消</button>
 </div>
 </div>
 </div>
)}

 {/* Edit User Modal */}
 {editTarget && (
 <div className="fixed inset-0 z-[55] bg-black/30 backdrop-blur-sm flex items-center justify-center p-4 animate-fade-in"onClick={() => setEditTarget(null)}>
 <div className="card p-6 w-full max-w-full sm:max-w-md mx-4 sm:mx-0 animate-modal-pop"onClick={e => e.stopPropagation()}>
 <h2 className="text-lg font-bold mb-1 text-ink-900">编辑用户</h2>
 <p className="text-sm text-ink-500 mb-4">用户 ID：{editTarget.id}</p>
 <form onSubmit={submitEdit} className="space-y-4">
 <div>
 <label className="block text-sm font-medium text-ink-700 mb-1">头像</label>
 <div className="flex items-center gap-3">
 {editForm.avatar ? (
 <img src={editForm.avatar} alt="avatar"className="w-12 h-12 rounded-full object-cover"/>
) : (
 <img src="/logo192.png"alt={editForm.nickname ||'User'} className="w-12 h-12 rounded-full object-cover"/>
)}
 <label className="cursor-pointer px-3 py-1.5 rounded-lg text-sm border border-ink-200 hover:bg-ink-100 transition-colors">
 <input type="file"accept="image/*"className="hidden"onChange={handleEditAvatarUpload} disabled={editAvatarUploading} />
 {editAvatarUploading ?'上传中...':'上传头像'}
 </label>
 </div>
 </div>
 <div>
 <label className="block text-sm font-medium text-ink-700 mb-1">邮箱</label>
 <input type="email"className="input-field"value={editForm.email} onChange={e => setEditForm({...editForm, email: e.target.value})} required />
 </div>
 <div>
 <label className="block text-sm font-medium text-ink-700 mb-1">昵称</label>
 <input className="input-field"value={editForm.nickname} onChange={e => setEditForm({...editForm, nickname: e.target.value})} required />
 </div>
 <div>
 <label className="block text-sm font-medium text-ink-700 mb-1">角色</label>
 <select className="input-field"value={editForm.role} onChange={e => setEditForm({...editForm, role: e.target.value})} disabled={!isRootAdmin && editTarget?.role ==='admin'}>
 <option value="user">普通用户</option>
 <option value="admin">管理员</option>
 </select>
 {!isRootAdmin && editTarget?.role ==='admin'&& (
 <p className="text-xs text-ink-400 mt-1">只有根管理员可以修改管理员角色</p>
)}
 </div>
 <div>
 <label className="block text-sm font-medium text-ink-700 mb-1">新密码 <span className="text-ink-400 font-normal">（留空则不修改）</span></label>
 <input type="password"className="input-field"placeholder="******"value={editForm.password} onChange={e => setEditForm({...editForm, password: e.target.value})} />
 </div>
 <div className="flex gap-2 pt-2">
 <button type="submit"disabled={editing} className="btn-primary flex-1 disabled:opacity-50">
 {editing ?'保存中...':'保存'}
 </button>
 <button type="button"onClick={() => setEditTarget(null)} className="btn-ghost">取消</button>
 </div>
 </form>
 </div>
 </div>
)}
  {/* View User Profile Modal */}
  {viewUser && (
    <AdminUserProfile user={viewUser} onClose={() => setViewUser(null)} />
  )}
  </div>
  );
}
