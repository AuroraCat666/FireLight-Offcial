import {useModalBehavior} from'../utils/useModal.js';
import UserProfileView from'../components/UserProfileView.jsx';

export default function AdminUserProfile({user, onClose}) {
  useModalBehavior(true, onClose);

  return (
    <div className="fixed inset-0 z-[100] bg-black/40 backdrop-blur-sm flex items-center justify-center p-4 animate-fade-in" onClick={onClose}>
      <div className="card w-full max-w-3xl max-h-[90vh] overflow-y-auto animate-modal-pop" onClick={e => e.stopPropagation()}>
        <div className="sticky top-0 z-10 flex items-center justify-between p-4 bg-white/90 backdrop-blur-sm border-b border-ink-100">
          <h2 className="text-lg font-bold text-ink-900">用户信息</h2>
          <button onClick={onClose} className="p-2 rounded-lg text-ink-400 hover:text-ink-700 hover:bg-ink-100 transition-colors" aria-label="关闭">✕</button>
        </div>
        <div className="p-4 sm:p-6">
          <UserProfileView user={user} />
        </div>
      </div>
    </div>
  );
}
