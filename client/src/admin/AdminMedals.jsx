import {useState, useEffect} from'react';
import {medals as medalApi, upload, admin as adminApi} from'../api';
import {useUI} from'../components/UIProvider.jsx';
import {useModalBehavior} from'../utils/useModal.js';
import resolveImageUrl from'../utils/imageUrl.js';
import {fmtDateTime} from'../utils/date.js';

const ICON_OPTIONS = ['🏆', '🥇', '🥈', '🥉', '🏅', '🎯', '🎮', '⭐', '💎', '🔥', '📸', '🌟', '💯', '🚀', '⚡', '🎵', '🎹', '🏁', '👑', '🦄'];

export default function AdminMedals() {
  const {toast, confirm} = useUI();
  const [medals, setMedals] = useState([]);
  const [loading, setLoading] = useState(true);
  const [showForm, setShowForm] = useState(false);
  const [editing, setEditing] = useState(null);
  const [form, setForm] = useState({name:'', image:'', icon:'', description:'', how_to_get:'', claimable: 0, sort_order: 0});
  const [uploading, setUploading] = useState(false);
  const [usersModal, setUsersModal] = useState(null); // medal object whose owners are shown
  const [usersList, setUsersList] = useState([]);
  const [grantModal, setGrantModal] = useState(null); // medal to grant
  const [userQuery, setUserQuery] = useState('');
  const [userResults, setUserResults] = useState([]);
  const [searching, setSearching] = useState(false);
  const [revokeTarget, setRevokeTarget] = useState(null); // {medal, user} to revoke
  const [revokeCountdown, setRevokeCountdown] = useState(5);

  useModalBehavior(showForm, () => setShowForm(false));
  useModalBehavior(!!usersModal, () => setUsersModal(null));
  useModalBehavior(!!grantModal, () => setGrantModal(null));
  useModalBehavior(!!revokeTarget, () => setRevokeTarget(null));

  useEffect(() => {
    if (!revokeTarget || revokeCountdown <= 0) return;
    const t = setTimeout(() => setRevokeCountdown((c) => c - 1), 1000);
    return () => clearTimeout(t);
  }, [revokeTarget, revokeCountdown]);

  const load = async () => {
    try {
      const {data} = await medalApi.adminList();
      setMedals(data.medals || []);
    } catch {
      toast.error('加载失败');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { load(); }, []);

  const openCreate = () => {
    setEditing(null);
    setForm({name:'', image:'', icon:'🏆', description:'', how_to_get:'', claimable: 0, sort_order: 0});
    setShowForm(true);
  };

  const openEdit = (m) => {
    setEditing(m);
    setForm({name: m.name, image: m.image ||'', icon: m.icon ||'', description: m.description ||'', how_to_get: m.how_to_get ||'', claimable: m.claimable || 0, sort_order: m.sort_order || 0});
    setShowForm(true);
  };

  const handleImageUpload = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!['image/jpeg', 'image/png', 'image/webp', 'image/gif'].includes(file.type)) {
      toast.error('勋章图片仅支持 jpg/png/webp/gif');
      return;
    }
    setUploading(true);
    try {
      const fd = new FormData();
      fd.append('medal', file);
      const {data} = await upload.medal(fd);
      setForm((prev) => ({...prev, image: data.url, icon:''}));
      toast.success('图片上传成功');
    } catch (err) {
      toast.error(err.response?.data?.error ||'上传失败');
    } finally {
      setUploading(false);
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!form.name.trim()) return toast.error('勋章名称不能为空');
    if (!form.image && !form.icon) return toast.error('请上传图片或选择图标');
    try {
      if (editing) {
        await medalApi.update(editing.id, form);
        toast.success('更新成功');
      } else {
        await medalApi.create(form);
        toast.success('创建成功');
      }
      setShowForm(false);
      load();
    } catch (err) {
      toast.error(err.response?.data?.error ||'操作失败');
    }
  };

  const handleDelete = async (m) => {
    const ok = await confirm({
      title:'删除勋章',
      message:`确认删除勋章"${m.name}"？\n用户已获得的该勋章将一并移除。`,
      confirmText:'删除',
      danger: true,
    });
    if (!ok) return;
    try {
      await medalApi.remove(m.id);
      toast.success('已删除');
      load();
    } catch (err) {
      toast.error(err.response?.data?.error ||'删除失败');
    }
  };

  const openOwners = async (m) => {
    setUsersModal(m);
    setUsersList([]);
    try {
      const {data} = await medalApi.owners(m.id);
      setUsersList(data.users || []);
    } catch (err) {
      toast.error(err.response?.data?.error ||'加载失败');
    }
  };

  const openRevokeConfirm = (medal, user) => {
    setRevokeTarget({medal, user});
    setRevokeCountdown(5);
  };

  const doRevoke = async () => {
    const {medal, user} = revokeTarget;
    try {
      await medalApi.revoke(medal.id, user.user_id);
      toast.success('已收回');
      setRevokeTarget(null);
      openOwners(medal);
    } catch (err) {
      toast.error(err.response?.data?.error ||'操作失败');
    }
  };

  const searchUsers = async (q) => {
    if (!q.trim()) { setUserResults([]); return; }
    setSearching(true);
    try {
      const {data} = await adminApi.users({q: q.trim(), page: 1, pageSize: 8});
      setUserResults(data.users || []);
    } catch {
      setUserResults([]);
    } finally {
      setSearching(false);
    }
  };

  const grant = async (userId) => {
    try {
      await medalApi.grant(grantModal.id, userId);
      toast.success('授予成功');
      setGrantModal(null);
      setUserQuery('');
      setUserResults([]);
      load();
    } catch (err) {
      toast.error(err.response?.data?.error ||'授予失败');
    }
  };

  return (
    <div>
      <div className="flex items-center justify-between mb-6">
        <div>
          <h1 className="text-2xl font-bold text-ink-900">勋章管理</h1>
          <p className="text-sm text-ink-500 mt-1">管理勋章图鉴，可上传 1:1 图片或使用内置图标</p>
        </div>
        <button onClick={openCreate} className="btn-primary flex items-center gap-1.5">
          <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 4v16m8-8H4" /></svg>
          新建勋章
        </button>
      </div>

      {loading ? (
        <div className="text-center py-12 text-ink-500">加载中...</div>
      ) : medals.length === 0 ? (
        <div className="card p-12 text-center text-ink-500">
          <p>暂无勋章</p>
        </div>
      ) : (
        <div className="card overflow-hidden">
          <table className="w-full">
            <thead>
              <tr className="border-b border-ink-200 text-xs text-ink-500 uppercase">
                <th className="text-left py-3 px-4">勋章</th>
                <th className="text-left py-3 px-4">名称</th>
                <th className="text-left py-3 px-4">介绍</th>
                <th className="text-left py-3 px-4">类型</th>
                <th className="text-left py-3 px-4">拥有者</th>
                <th className="text-right py-3 px-4">操作</th>
              </tr>
            </thead>
            <tbody>
              {medals.map((m) => (
                <tr key={m.id} className="border-b border-ink-100 last:border-0 hover:bg-ink-50/50">
                  <td className="py-3 px-4">
                    <div className="w-11 h-11 rounded-full bg-ink-50 flex items-center justify-center">
                      {m.image ? (
                        <img src={resolveImageUrl(m.image)} alt={m.name} className="w-10 h-10 rounded-full object-cover" />
                      ) : (
                        <span className="text-xl">{m.icon}</span>
                      )}
                    </div>
                  </td>
                  <td className="py-3 px-4 text-sm font-medium text-ink-900">{m.name}</td>
                  <td className="py-3 px-4 text-sm text-ink-500 max-w-[240px] truncate">{m.description || '—'}</td>
                  <td className="py-3 px-4">
                    <span className={`px-2 py-0.5 rounded-full text-xs font-medium ${m.is_builtin ? 'bg-neon-blue/10 text-neon-blue' : 'bg-ink-100 text-ink-500'}`}>
                      {m.is_builtin ? '内置' : '自定义'}
                    </span>
                  </td>
                  <td className="py-3 px-4">
                    <button onClick={() => openOwners(m)} className="text-sm text-accent hover:underline decoration-dotted">
                      共 {m.owner_count} 人 · 管理
                    </button>
                  </td>
                  <td className="py-3 px-4 text-right">
                    <div className="flex items-center justify-end gap-2">
                      <button onClick={() => setGrantModal(m)} className="px-2.5 py-1 rounded-lg bg-emerald-100 text-emerald-700 text-xs hover:bg-emerald-200">授予</button>
                      <button onClick={() => openOwners(m)} className="px-2.5 py-1 rounded-lg bg-amber-100 text-amber-700 text-xs hover:bg-amber-200">收回</button>
                      <button onClick={() => openEdit(m)} className="px-2.5 py-1 rounded-lg bg-neon-blue/10 text-neon-blue text-xs hover:bg-neon-blue/20">编辑</button>
                      <button onClick={() => handleDelete(m)} className="px-2.5 py-1 rounded-lg bg-red-100 text-red-700 text-xs hover:bg-red-200">删除</button>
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
            <h2 className="text-lg font-bold text-ink-900 mb-4">{editing ? '编辑勋章' : '新建勋章'}</h2>
            <form onSubmit={handleSubmit} className="space-y-4">
              <div>
                <label className="block text-sm font-medium text-ink-700 mb-1.5">勋章名称 *</label>
                <input
                  type="text"
                  value={form.name}
                  onChange={(e) => setForm({...form, name: e.target.value})}
                  placeholder="如：首战报名"
                  className="input-field"
                  autoFocus
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-ink-700 mb-1.5">勋章图片（1:1 推荐）</label>
                <div className="flex items-center gap-3">
                  <div className="w-16 h-16 rounded-full bg-ink-50 flex items-center justify-center shrink-0 overflow-hidden">
                    {form.image ? (
                      <img src={resolveImageUrl(form.image)} alt="勋章预览" className="w-14 h-14 rounded-full object-cover" />
                    ) : (
                      <span className="text-3xl">{form.icon || '🏆'}</span>
                    )}
                  </div>
                  <div className="flex-1 space-y-2">
                    <label className="inline-block px-3 py-1.5 rounded-lg bg-neon-blue/10 text-neon-blue text-sm font-medium hover:bg-neon-blue/20 cursor-pointer">
                      {uploading ? '上传中...' : '上传图片'}
                      <input type="file" accept="image/*" className="hidden" onChange={handleImageUpload} />
                    </label>
                    {form.image && (
                      <button type="button" onClick={() => setForm({...form, image:''})} className="block text-xs text-ink-500 hover:text-red-500">
                        移除图片
                      </button>
                    )}
                  </div>
                </div>
              </div>

              <div>
                <label className="block text-sm font-medium text-ink-700 mb-1.5">或选择内置图标</label>
                <div className="flex flex-wrap gap-1.5">
                  {ICON_OPTIONS.map((ic) => (
                    <button
                      type="button"
                      key={ic}
                      onClick={() => setForm({...form, icon: ic, image:''})}
                      className={`w-9 h-9 rounded-lg flex items-center justify-center text-xl border transition-colors ${form.icon === ic && !form.image ? 'border-neon-blue bg-neon-blue/10' : 'border-ink-200 hover:border-ink-300'}`}
                    >
                      {ic}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label className="block text-sm font-medium text-ink-700 mb-1.5">勋章介绍</label>
                <textarea
                  value={form.description}
                  onChange={(e) => setForm({...form, description: e.target.value})}
                  placeholder="勋章的含义或背景介绍"
                  rows={2}
                  className="input-field resize-none"
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-ink-700 mb-1.5">获取方式</label>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setForm({...form, claimable: 0})}
                    className={`px-3 py-2.5 rounded-xl border text-sm text-left transition-colors ${
                      form.claimable === 0 ? 'border-neon-blue bg-neon-blue/5' : 'border-ink-200 hover:border-ink-300'
                    }`}
                  >
                    <span className="block font-medium text-ink-900 mb-0.5">后台授予</span>
                    <span className="block text-xs text-ink-500">仅管理员可在后台给予</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setForm({...form, claimable: 1})}
                    className={`px-3 py-2.5 rounded-xl border text-sm text-left transition-colors ${
                      form.claimable === 1 ? 'border-neon-blue bg-neon-blue/5' : 'border-ink-200 hover:border-ink-300'
                    }`}
                  >
                    <span className="block font-medium text-ink-900 mb-0.5">直接领取</span>
                    <span className="block text-xs text-ink-500">用户在勋章详情页可自行领取</span>
                  </button>
                </div>
              </div>

              <div>
                <label className="block text-sm font-medium text-ink-700 mb-1.5">获取说明</label>
                <textarea
                  value={form.how_to_get}
                  onChange={(e) => setForm({...form, how_to_get: e.target.value})}
                  placeholder="如何获得该勋章（展示给用户）"
                  rows={2}
                  className="input-field resize-none"
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-ink-700 mb-1.5">排序（数字越小越靠前）</label>
                <input
                  type="number"
                  value={form.sort_order}
                  onChange={(e) => setForm({...form, sort_order: parseInt(e.target.value) || 0})}
                  className="input-field"
                />
              </div>

              <div className="flex gap-2 pt-2">
                <button type="submit" className="flex-1 btn-primary">{editing ? '保存' : '创建'}</button>
                <button type="button" onClick={() => setShowForm(false)} className="flex-1 btn-ghost">取消</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Owners / Revoke Modal */}
      {usersModal && (
        <div className="fixed inset-0 z-[110] bg-black/30 backdrop-blur-sm flex items-center justify-center p-4 animate-fade-in">
          <div className="card p-6 w-full max-w-lg animate-modal-pop">
            <div className="flex items-start justify-between mb-1">
              <div className="flex items-center gap-2.5 min-w-0">
                {usersModal.image ? (
                  <img src={resolveImageUrl(usersModal.image)} alt={usersModal.name} className="w-9 h-9 rounded-full object-cover border border-white/15" />
                ) : (
                  <span className="text-2xl leading-none">{usersModal.icon || '🏅'}</span>
                )}
                <div className="min-w-0">
                  <h2 className="text-lg font-bold text-ink-900 truncate">「{usersModal.name}」拥有者</h2>
                  <p className="text-xs text-ink-500 mt-0.5">共 {usersList.length} 人 · 点击「收回」可撤销该用户的勋章</p>
                </div>
              </div>
              <button onClick={() => setUsersModal(null)} className="p-2 rounded-lg text-ink-400 hover:text-ink-700 hover:bg-white/5 transition-colors shrink-0">✕</button>
            </div>

            <div className="divider my-4" />

            {usersList.length === 0 ? (
              <div className="py-10 text-center">
                <p className="text-sm text-ink-500">暂无用户拥有该勋章</p>
                <button onClick={() => { setUsersModal(null); setGrantModal(usersModal); }} className="btn-soft mt-3">去授予</button>
              </div>
            ) : (
              <div className="space-y-2 max-h-[55vh] overflow-y-auto pr-1">
                {usersList.map((u) => (
                  <div key={u.user_id} className="flex items-center gap-3 px-3 py-2.5 rounded-xl bg-white/5 border border-white/10">
                    <div className="w-9 h-9 rounded-full bg-accent/12 border border-accent/25 flex items-center justify-center text-accent text-sm font-bold shrink-0">
                      {(u.nickname || '?')[0]}
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-semibold text-ink-900 truncate">{u.nickname}</p>
                      <p className="text-xs text-ink-500 truncate">{u.email}</p>
                    </div>
                    <p className="text-[11px] text-ink-400 shrink-0 hidden sm:block">{u.awarded_at ? fmtDateTime(u.awarded_at) : ''}</p>
                    <button
                      onClick={() => openRevokeConfirm(usersModal, u)}
                      className="px-3 py-1.5 rounded-lg bg-rose-500/15 border border-rose-400/40 text-rose-300 text-xs font-semibold hover:bg-rose-500/25 transition-colors shrink-0"
                    >
                      收回
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Revoke Confirm Modal (5s cooldown) */}
      {revokeTarget && (
        <div className="fixed inset-0 z-[120] bg-black/30 backdrop-blur-sm flex items-center justify-center p-4 animate-fade-in">
          <div className="card p-6 w-full max-w-sm animate-modal-pop text-center">
            <div className="w-12 h-12 rounded-full bg-red-100 flex items-center justify-center mx-auto mb-3">
              <svg className="w-6 h-6 text-red-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.8} d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" />
              </svg>
            </div>
            <h3 className="text-lg font-bold text-ink-900 mb-1">收回勋章</h3>
            <p className="text-sm text-ink-500 mb-1">
              确认收回 <span className="font-semibold text-ink-900">{revokeTarget.user.nickname}</span> 的「{revokeTarget.medal.name}」勋章？
            </p>
            <p className="text-xs text-red-500 mb-5">收回后该用户将立即失去此勋章</p>
            <div className="flex gap-2">
              <button onClick={() => setRevokeTarget(null)} className="flex-1 px-4 py-2.5 rounded-xl text-sm font-medium border border-ink-200 text-ink-700 hover:bg-ink-50 transition-all">取消</button>
              <button
                onClick={doRevoke}
                disabled={revokeCountdown > 0}
                className="flex-1 px-4 py-2.5 rounded-xl text-sm font-medium bg-red-600 text-white disabled:opacity-50 disabled:cursor-not-allowed transition-all"
              >
                {revokeCountdown > 0 ? `确认收回（${revokeCountdown}s）` : '确认收回'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Grant Modal */}
      {grantModal && (
        <div className="fixed inset-0 z-[110] bg-black/30 backdrop-blur-sm flex items-center justify-center p-4 animate-fade-in">
          <div className="card p-6 w-full max-w-md animate-modal-pop">
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-lg font-bold text-ink-900">授予「{grantModal.name}」</h2>
              <button onClick={() => { setGrantModal(null); setUserQuery(''); setUserResults([]); }} className="p-2 rounded-lg text-ink-400 hover:text-ink-700 hover:bg-ink-100 transition-colors">✕</button>
            </div>
            <div className="relative">
              <input
                type="text"
                value={userQuery}
                onChange={(e) => { setUserQuery(e.target.value); searchUsers(e.target.value); }}
                placeholder="搜索用户（昵称/邮箱）"
                className="input-field"
                autoFocus
              />
            </div>
            {searching ? (
              <p className="text-center text-sm text-ink-500 py-4">搜索中...</p>
            ) : userQuery && userResults.length === 0 ? (
              <p className="text-center text-sm text-ink-500 py-4">未找到用户</p>
            ) : userResults.length > 0 ? (
              <div className="mt-3 space-y-2 max-h-[40vh] overflow-y-auto">
                {userResults.map((u) => (
                  <button key={u.id} onClick={() => grant(u.id)} className="w-full flex items-center gap-3 px-3 py-2 rounded-xl bg-ink-50/70 border border-ink-200/50 hover:border-neon-blue/40 text-left transition-colors">
                    <div className="w-9 h-9 rounded-full bg-accent/10 border border-accent/15 flex items-center justify-center text-white text-xs font-bold shrink-0">
                      {(u.nickname || '?')[0]}
                    </div>
                    <div className="min-w-0">
                      <p className="text-sm font-medium text-ink-900 truncate">{u.nickname}</p>
                      <p className="text-xs text-ink-500 truncate">{u.email}</p>
                    </div>
                  </button>
                ))}
              </div>
            ) : null}
          </div>
        </div>
      )}
    </div>
  );
}
