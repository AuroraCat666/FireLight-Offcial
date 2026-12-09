import {useEffect, useState} from'react';
import {useNavigate} from'react-router-dom';
import {useModalBehavior} from'../utils/useModal.js';

const REMIND_KEY = 'firelight_avatar_remind_until';

export default function AvatarReminder() {
  const navigate = useNavigate();
  const [show, setShow] = useState(false);
  const [dontRemind, setDontRemind] = useState(false);
  useModalBehavior(show, () => setShow(false));

  useEffect(() => {
    const apply = () => {
      let user = null;
      try {
        const raw = localStorage.getItem('firelight_user');
        if (raw && raw !== 'null') user = JSON.parse(raw);
      } catch {}
      // Has an avatar (or not logged in) → never show, and hide if already showing
      if (!user || user.avatar) { setShow(false); return; }
      try {
        const until = Number(localStorage.getItem(REMIND_KEY) || 0);
        if (Date.now() < until) return;
      } catch {}
      setShow(true);
    };
    apply();
    window.addEventListener('storage', apply);
    window.addEventListener('firelight_user_updated', apply);
    return () => {
      window.removeEventListener('storage', apply);
      window.removeEventListener('firelight_user_updated', apply);
    };
  }, []);

  const close = (goProfile) => {
    if (dontRemind) {
      localStorage.setItem(REMIND_KEY, String(Date.now() + 7 * 24 * 60 * 60 * 1000));
    }
    setShow(false);
    if (goProfile) navigate('/profile');
  };

  if (!show) return null;

  return (
    <div className="fixed inset-0 z-[120] bg-ink-900/45 backdrop-blur-md flex items-center justify-center p-4 animate-fade-in">
      <div className="glass rounded-2xl p-6 w-full max-w-sm animate-modal-pop">
        <div className="text-center mb-5">
          <div className="w-14 h-14 rounded-2xl bg-accent/10 border border-accent/15 flex items-center justify-center mx-auto mb-3 ">
            <svg className="w-7 h-7 text-accent-deep" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.8} d="M16 7a4 4 0 11-8 0 4 4 0 018 0zM12 14a7 7 0 00-7 7h14a7 7 0 00-7-7z"/>
            </svg>
          </div>
          <h3 className="font-bold text-ink-900 text-lg mb-1">完善个人主页</h3>
          <p className="text-sm text-ink-500">你还没有设置头像，上传一张头像可以让朋友们更容易认出你</p>
        </div>

        <label className="flex items-center gap-2 px-1 py-2 mb-4 cursor-pointer select-none">
          <input
            type="checkbox"
            checked={dontRemind}
            onChange={(e) => setDontRemind(e.target.checked)}
            className="w-4 h-4 rounded border-ink-300 text-neon-blue focus:ring-neon-blue/30 accent-neon-blue"
          />
          <span className="text-sm text-ink-600">7天内不再提示</span>
        </label>

        <div className="flex gap-2">
          <button
            onClick={() => close(false)}
            className="btn-ghost flex-1 text-sm"
          >
            暂不
          </button>
          <button
            onClick={() => close(true)}
            className="btn-primary flex-1 text-sm"
          >
            去设置头像
          </button>
        </div>
      </div>
    </div>
  );
}