import { Link } from 'react-router-dom';
import Icon from './Icon.jsx';
import useGlassRef from './useGlassRef.js';

const FEATURES = [
  { icon: 'shield', text: '成绩逐曲人工审核，公平透明' },
  { icon: 'zap', text: '报名、上传、公示全流程线上完成' },
  { icon: 'medal', text: '勋章与排名体系，记录每一次进步' },
];

/**
 * 认证页（登录 / 注册 / 找回密码）共用外壳：
 * 左栏紫罗兰品牌区 + 右栏玻璃表单区。
 */
export default function AuthShell({ title, subtitle, children, footer }) {
  const brandRef = useGlassRef();
  return (
    <div className="w-full flex-1 px-4 py-8 relative z-10">
      <div className="w-full max-w-5xl mx-auto grid lg:grid-cols-2 gap-6 items-stretch animate-slide-up">
        {/* 品牌栏 */}
        <div className="auth-scene hidden lg:flex relative overflow-hidden p-10 flex-col justify-between">
          <Link to="/" ref={brandRef} className="scene-button gap-2.5 group">
            <img
              src="/logo192.png"
              alt="FireLight"
              className="w-11 h-11 rounded-2xl ring-1 ring-white/40 shadow-[0_10px_24px_-8px_rgba(0,0,0,0.45)] group-hover:scale-105 transition-transform"
            />
            <span className="font-bold text-lg text-white">FireLight</span>
          </Link>

          <div className="relative mt-10">
            <h2 className="text-4xl font-extrabold leading-tight text-white">
              光影与节奏<br />交织的竞技舞台
            </h2>
            <p className="mt-4 text-white/80 leading-relaxed max-w-sm">
              面向音游社区的线上赛事管理与成绩提交平台，公平、透明、现代化。
            </p>
            <ul className="mt-8 space-y-3.5">
              {FEATURES.map(f => (
                <li key={f.text} className="flex items-center gap-3">
                  <span className="w-9 h-9 rounded-full bg-white/20 border border-white/30 flex items-center justify-center shrink-0">
                    <Icon name={f.icon} className="w-4 h-4 text-white" strokeWidth={2} />
                  </span>
                  <span className="text-sm font-medium text-white/90">{f.text}</span>
                </li>
              ))}
            </ul>
          </div>

          <p className="relative mt-10 text-xs text-white/60">Rhythm Game Online Tournament Platform</p>
        </div>

        {/* 表单栏 */}
        <div className="glass rounded-2xl p-7 sm:p-10 flex flex-col justify-center">
          <Link to="/" className="lg:hidden inline-flex items-center gap-2.5 mb-7">
            <img src="/logo192.png" alt="FireLight" className="w-10 h-10 rounded-2xl" />
            <span className="font-bold text-base neon-text">FireLight</span>
          </Link>
          <h1 className="text-2xl sm:text-3xl font-extrabold text-ink-900">{title}</h1>
          <p className="text-sm text-ink-500 mt-1.5 mb-7">{subtitle}</p>
          {children}
          {footer}
        </div>
      </div>
    </div>
  );
}
