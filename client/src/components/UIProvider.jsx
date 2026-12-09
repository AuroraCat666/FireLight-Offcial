import {createContext, useContext, useState, useCallback, useEffect} from'react';
import {useModalBehavior} from'../utils/useModal.js';

const UIContext = createContext(null);

export function useUI() {
 const ctx = useContext(UIContext);
 if (!ctx) throw new Error('useUI must be used within UIProvider');
 return ctx;
}

// ============ Toast ============
let toastId = 0;

const toastIcons = {
 success: (
 <svg className="w-5 h-5 shrink-0"fill="none"stroke="currentColor"viewBox="0 0 24 24">
 <path strokeLinecap="round"strokeLinejoin="round"strokeWidth={2} d="M5 13l4 4L19 7"/>
 </svg>
),
 error: (
 <svg className="w-5 h-5 shrink-0"fill="none"stroke="currentColor"viewBox="0 0 24 24">
 <path strokeLinecap="round"strokeLinejoin="round"strokeWidth={2} d="M6 18L18 6M6 6l12 12"/>
 </svg>
),
 info: (
 <svg className="w-5 h-5 shrink-0"fill="none"stroke="currentColor"viewBox="0 0 24 24">
 <path strokeLinecap="round"strokeLinejoin="round"strokeWidth={2} d="M13 16h-1v-4h-1m1-4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z"/>
 </svg>
),
};

const toastStyles = {
  success: 'bg-emerald-400/15 border-emerald-300/60 text-emerald-800',
  error: 'bg-rose-400/15 border-rose-300/60 text-rose-700',
  info: 'bg-accent/15 border-accent/40 text-accent-deep',
};

function ToastContainer({ toasts, onDismiss }) {
  return (
    <div className="fixed top-24 right-4 z-[100] space-y-2.5 pointer-events-none">
      {toasts.map(t => (
        <div
          key={t.id}
          className={`flex items-center gap-3 px-4 py-3 rounded-2xl border shadow-[0_8px_28px_-10px_rgba(23,20,48,0.35)] [backdrop-filter:saturate(180%)_blur(20px)] ${toastStyles[t.type]} animate-toast-in pointer-events-auto cursor-pointer max-w-sm`}
          onClick={() => onDismiss(t.id)}
        >
          <span className="w-7 h-7 rounded-full bg-white/75 border border-white/80 flex items-center justify-center shrink-0">
            {toastIcons[t.type]}
          </span>
          <span className="text-sm font-semibold">{t.message}</span>
        </div>
      ))}
    </div>
  );
}

// ============ Confirm Modal ============
function ConfirmModal({state, onResolve}) {
  useModalBehavior(!!state, () => { onResolve(); state?.resolve?.(false); });
  if (!state) return null;

  const {
  title ='确认操作',
  message ='',
  confirmText ='确认',
  cancelText ='取消',
  danger = false,
  resolve,
} = state;

  const handle = (val) => {
 onResolve();
 resolve(val);
};

 return (
 <div
 className="fixed inset-0 z-[110] bg-ink-900/45 backdrop-blur-md flex items-center justify-center p-4 animate-fade-in"
 onClick={() => handle(false)}
 >
 <div
 className="glass rounded-2xl p-7 w-full max-w-sm animate-modal-pop"
 onClick={e => e.stopPropagation()}
 >
 <div className="flex items-start gap-4 mb-6">
 <div className={`w-11 h-11 rounded-2xl flex items-center justify-center shrink-0 border ${danger ?'bg-rose-400/15 border-rose-300/50 text-rose-600':'bg-accent/15 border-accent/40 text-accent-deep'}`}>
 {danger ? (
 <svg className="w-5 h-5"fill="none"stroke="currentColor"viewBox="0 0 24 24">
 <path strokeLinecap="round"strokeLinejoin="round"strokeWidth={2} d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z"/>
 </svg>
) : (
 <svg className="w-5 h-5"fill="none"stroke="currentColor"viewBox="0 0 24 24">
 <path strokeLinecap="round"strokeLinejoin="round"strokeWidth={2} d="M8.228 9c.549-1.165 2.03-2 3.772-2 2.21 0 4 1.343 4 3 0 1.4-1.278 2.575-3.006 2.907-.542.104-.994.54-.994 1.093M12 17h.01"/>
 </svg>
)}
 </div>
 <div className="flex-1 min-w-0">
 <h3 className="font-bold text-ink-900 text-base">{title}</h3>
 <p className="text-sm text-ink-600 mt-1 whitespace-pre-line leading-relaxed">{message}</p>
 </div>
 </div>
 <div className="flex gap-2.5">
 <button
 onClick={() => handle(true)}
 className={`flex-1 px-4 py-2.5 rounded-xl text-sm font-semibold text-white transition-all ${danger ?'bg-gradient-to-br from-rose-500 to-rose-600 shadow-[0_8px_20px_-8px_rgba(244,63,94,0.7)]':'btn-primary'}`}
 >
 {confirmText}
 </button>
 <button
 onClick={() => handle(false)}
 className="flex-1 px-4 py-2.5 rounded-xl text-sm font-semibold border border-white/70 bg-white/60 text-ink-700 hover:bg-white transition-all"
 >
 {cancelText}
 </button>
 </div>
 </div>
 </div>
);
}

// ============ Celebration Overlay (Rhythm Game Style + Confirm Button) ============
function CelebrationOverlay({state, onDone}) {
  useModalBehavior(!!state, () => { onDone(); state?.resolve?.(); });
  if (!state) return null;
  const {title ='报名成功！', subtitle ='欢迎加入赛事', resolve} = state;

  const handleClose = () => {
    onDone();
    resolve?.();
  };

  return (
  <div className="fixed inset-0 z-[120] flex items-center justify-center bg-ink-900/45 backdrop-blur-md animate-fade-in">
  <div className="glass rounded-2xl w-full max-w-sm mx-4 overflow-hidden animate-modal-pop">
  {/* Rhythm game style animated header */}
  <div className="relative bg-gradient-to-br from-neon-blue/10 via-neon-indigo/5 to-ink-50 p-8 pb-6 text-center">
  {/* Ripple rings */}
  <div className="relative w-24 h-24 mx-auto mb-4">
  <span className="absolute inset-0 rounded-full border-4 border-neon-blue/30 animate-beat-ring"/>
  <span className="absolute inset-0 rounded-full border-4 border-neon-purple/20 animate-beat-ring-delayed"/>
  <span className="absolute inset-2 rounded-full border-2 border-neon-blue/15 animate-beat-ring-slow"/>
  {/* Main glowing circle */}
  <div className="absolute inset-4 rounded-full bg-gradient-to-br from-neon-blue via-neon-indigo to-neon-purple flex items-center justify-center  animate-beat-scale">
  <svg className="w-8 h-8 text-white animate-beat-icon" fill="none" stroke="currentColor" viewBox="0 0 24 24">
  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.5} d="M9 19V6l12 6-12 6v1z"/>
  </svg>
  </div>
  </div>
  {/* Rhythm bars */}
  <div className="flex items-end justify-center gap-1 mb-3 h-6">
  {[...Array(5)].map((_, i) => (
  <div
  key={i}
  className="w-1 rounded-full bg-gradient-to-t from-neon-blue to-neon-purple animate-rhythm-bar"
  style={{
  '--bar-height': `${30 + Math.random() * 50}%`,
  '--bar-delay': `${i * 0.1}s`,
  height: 'var(--bar-height)',
  }}
  />
  ))}
  </div>
  <h2 className="text-xl font-bold neon-text animate-beat-text">{title}</h2>
  <p className="text-sm text-ink-500 mt-1 animate-beat-subtitle">{subtitle}</p>
  </div>
  {/* Confirm button area */}
  <div className="p-4 bg-white/70 border-t border-white/60">
  <button onClick={handleClose} className="btn-primary w-full py-2.5">
  确认
  </button>
  </div>
  </div>
  </div>
  );
 }

// ============ Provider ============
export function UIProvider({children}) {
 const [toasts, setToasts] = useState([]);
 const [confirmState, setConfirmState] = useState(null);
 const [celebrationState, setCelebrationState] = useState(null);

 const dismissToast = useCallback((id) => {
 setToasts(prev => prev.filter(t => t.id !== id));
}, []);

 const toast = useCallback((message, type ='info') => {
 const id = ++toastId;
 setToasts(prev => [...prev, {id, message, type}]);
 setTimeout(() => {
 setToasts(prev => prev.filter(t => t.id !== id));
}, 3500);
}, []);

 const toastApi = {
 success: (msg) => toast(msg,'success'),
 error: (msg) => toast(msg,'error'),
 info: (msg) => toast(msg,'info'),
};

 const confirm = useCallback((options) => {
 if (typeof options ==='string') options = {message: options};
 return new Promise((resolve) => {
 setConfirmState({...options, resolve});
});
}, []);

 const celebrate = useCallback((options = {}) => {
 return new Promise((resolve) => {
 setCelebrationState({...options, resolve});
});
}, []);

 return (
 <UIContext.Provider value={{toast: toastApi, confirm, celebrate}}>
 {children}
 <ToastContainer toasts={toasts} onDismiss={dismissToast} />
 <ConfirmModal state={confirmState} onResolve={() => setConfirmState(null)} />
 <CelebrationOverlay state={celebrationState} onDone={() => setCelebrationState(null)} />
 </UIContext.Provider>
);
}
