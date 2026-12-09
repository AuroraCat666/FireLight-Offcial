import { Link, NavLink, useNavigate } from 'react-router-dom';
import { useState, useEffect, useRef, useCallback } from 'react';
import { messages as msgApi, auth } from '../api';
import { onLogoutStopNotifications } from '../utils/notifications.js';
import { onLogoutStopPush } from '../utils/jpush.js';
import resolveImageUrl from '../utils/imageUrl.js';
import Icon from './Icon.jsx';
import GlassLayer from './GlassLayer.jsx';
import useGlassRef from './useGlassRef.js';
import useGlassDrag from './useGlassDrag.js';

export default function Navbar() {
  const navigate = useNavigate();
  const [user, setUser] = useState(null);
  const menuRef = useRef(null);
  const avatarRef = useRef(null);
  const mobileTrigger = useRef(null);
  const mobileClose = useRef(null);
  const mobileDrawer = useRef(null);
  const navGlass = useGlassRef();
  const { preview, dragHandlers } = useGlassDrag();

  const readUser = useCallback(() => {
    const raw = localStorage.getItem('firelight_user');
    if (raw && raw !== 'null' && raw !== 'undefined') {
      try { setUser(JSON.parse(raw)); } catch (e) { setUser(null); }
    } else {
      setUser(null);
    }
  }, []);

  useEffect(() => {
    readUser();
    const handleStorage = (e) => {
      if (e.key === 'firelight_user') readUser();
    };
    window.addEventListener('storage', handleStorage);
    const handleCustom = () => readUser();
    window.addEventListener('firelight_user_updated', handleCustom);
    return () => {
      window.removeEventListener('storage', handleStorage);
      window.removeEventListener('firelight_user_updated', handleCustom);
    };
  }, [readUser]);

  useEffect(() => {
    const token = localStorage.getItem('firelight_token');
    if (!token) return;
    auth.me()
      .then(({ data }) => {
        const u = data.user;
        if (u) {
          localStorage.setItem('firelight_user', JSON.stringify(u));
          setUser(u);
        }
      })
      .catch(() => {});
  }, []);

  const [menuOpen, setMenuOpen] = useState(false);
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [unreadCount, setUnreadCount] = useState(0);

  useEffect(() => {
    if (!user) { setUnreadCount(0); return; }
    const fetchUnread = () => {
      msgApi.unreadCount().then(({ data }) => setUnreadCount(data.count)).catch(() => {});
    };
    fetchUnread();
    const onUnreadRefresh = () => fetchUnread();
    window.addEventListener('firelight_unread_refresh', onUnreadRefresh);
    const timer = setInterval(fetchUnread, 10000);
    return () => {
      window.removeEventListener('firelight_unread_refresh', onUnreadRefresh);
      clearInterval(timer);
    };
  }, [user]);

  useEffect(() => {
    function handleClick(e) {
      if (menuRef.current && !menuRef.current.contains(e.target)) {
        setMenuOpen(false);
      }
    }
    if (menuOpen) document.addEventListener('mousedown', handleClick);
    return () => document.removeEventListener('mousedown', handleClick);
  }, [menuOpen]);

  useEffect(() => {
    if (!menuOpen && !mobileNavOpen) return;
    if (mobileNavOpen) mobileClose.current?.focus();
    const onKeyDown = (event) => {
      if (event.key === 'Escape') {
        setMenuOpen(false);
        setMobileNavOpen(false);
        (mobileNavOpen ? mobileTrigger : avatarRef).current?.focus();
      }
      if (event.key !== 'Tab' || !mobileNavOpen) return;
      const focusable = Array.from(mobileDrawer.current?.querySelectorAll('a[href], button:not(:disabled)') ?? []);
      const first = focusable.at(0);
      const last = focusable.at(-1);
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last?.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first?.focus();
      }
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [menuOpen, mobileNavOpen]);

  const closeMobileMenu = () => {
    setMobileNavOpen(false);
    mobileTrigger.current?.focus();
  };

  const logout = () => {
    onLogoutStopNotifications();
    if (user) onLogoutStopPush(user.id);
    localStorage.removeItem('firelight_token');
    localStorage.removeItem('firelight_user');
    setMobileNavOpen(false);
    navigate('/');
    window.location.reload();
  };

  const navLinks = [
    { to: '/', label: '首页', icon: 'home' },
    { to: '/score-lookup', label: '成绩查询', icon: 'search' },
    { to: '/rankings', label: '成绩公示', icon: 'chart' },
    { to: '/medals', label: '勋章', icon: 'medal' },
  ];
  const mobileOnlyLinks = [];
  if (user) {
    navLinks.push({ to: '/tickets', label: '工单中心', icon: 'ticket' });
    mobileOnlyLinks.push({ to: '/messages', label: '站内信', icon: 'mail' });
  }

  return (
    <>
      {/* 漂浮胶囊导航 */}
      <nav className="public-nav" aria-label="主导航">
        <div
          ref={navGlass}
          className="public-nav-bar"
          onPointerMove={event => {
            if (event.pointerType === 'touch') return;
            const { left, width } = event.currentTarget.getBoundingClientRect();
            event.currentTarget.style.setProperty('--glint-point', `${(event.clientX - left) / width * 100}%`);
          }}
        >
          {/* Logo */}
          <Link to="/" className="public-nav-brand flex items-center gap-2 px-1 group shrink-0">
            <img
              src={resolveImageUrl('/logo192.png')}
              alt="FireLight"
              className="w-8 h-8 rounded-full"
            />
            <span className="font-semibold text-base hidden md:block">FireLight</span>
          </Link>

          <span className="hidden md:block w-px h-6 bg-ink-200 mx-1" />

          {/* Desktop nav links */}
          <div className="public-nav-links hidden md:flex items-center gap-1 flex-1" {...dragHandlers}>
            {navLinks.map(link => (
              <NavLink key={link.to} to={link.to} end={link.to === '/'} data-glass-item={link.to} data-preview={preview === link.to || undefined} className="public-nav-pill">
                <Icon name={link.icon} className="w-4 h-4" strokeWidth={2} />
                {link.label}
              </NavLink>
            ))}
            <NavLink to="/users" data-glass-item="/users" data-preview={preview === '/users' || undefined} className="public-nav-pill">
              <Icon name="users" className="w-4 h-4" strokeWidth={2} />
              用户
            </NavLink>
          </div>

          <div className="flex-1 md:hidden" />

          {/* Right cluster */}
          <div className="flex items-center gap-1.5 shrink-0">
            {user && (
              <Link
                to="/messages"
                className="relative w-11 h-11 rounded-full flex items-center justify-center text-ink-600 hover:bg-white/60 hover:text-ink-900 transition-colors"
                title="站内信"
              >
                <Icon name="bell" className="w-5 h-5" />
                {unreadCount > 0 && (
                  <span className="absolute top-0 right-0 min-w-[17px] h-[17px] px-1 rounded-full bg-rose-500 text-white text-[10px] font-bold flex items-center justify-center ring-2 ring-white/80">
                    {unreadCount > 99 ? '99+' : unreadCount}
                  </span>
                )}
              </Link>
            )}

            {user ? (
              <div className="relative" ref={menuRef}>
                <button
                  ref={avatarRef}
                  aria-label="账户选项"
                  aria-expanded={menuOpen}
                  aria-controls={menuOpen ? 'firelight-account-menu' : undefined}
                  onClick={() => setMenuOpen(!menuOpen)}
                  className="flex items-center gap-2 min-h-11 pl-1 pr-3 rounded-full hover:bg-white/60 transition-colors"
                >
                  {user.avatar ? (
                    <img src={resolveImageUrl(user.avatar)} alt="avatar" className="w-8 h-8 rounded-full object-cover avatar-ring" />
                  ) : (
                    <img src={resolveImageUrl('/logo192.png')} alt="avatar" className="w-8 h-8 rounded-full object-cover avatar-ring" />
                  )}
                  <span className="text-sm font-medium text-ink-700 hidden lg:block max-w-[92px] truncate">{user.nickname}</span>
                  <Icon name="chevron-down" className="w-4 h-4 text-ink-400 hidden lg:block" />
                </button>
                {menuOpen && (
                  <GlassLayer id="firelight-account-menu" className="public-menu absolute right-0 top-full mt-2 w-48 p-2 animate-pop-in">
                    <div className="px-3 py-2 mb-1">
                      <p className="text-sm font-bold text-ink-900 truncate">{user.nickname}</p>
                      <p className="text-xs text-ink-500 truncate">{user.email}</p>
                    </div>
                    <div className="divider mb-1" />
                    <Link to="/profile" onClick={() => setMenuOpen(false)} className="flex items-center gap-2.5 px-3 py-2 rounded-xl hover:bg-white/70 text-sm font-medium text-ink-700 transition-colors">
                      <Icon name="user" className="w-4 h-4 text-ink-400" />个人中心
                    </Link>
                    <Link to="/messages" onClick={() => setMenuOpen(false)} className="flex items-center gap-2.5 px-3 py-2 rounded-xl hover:bg-white/70 text-sm font-medium text-ink-700 transition-colors">
                      <Icon name="mail" className="w-4 h-4 text-ink-400" />站内信
                    </Link>
                    {user.role === 'admin' && (
                      <Link to="/admin" onClick={() => setMenuOpen(false)} className="flex items-center gap-2.5 px-3 py-2 rounded-xl hover:bg-white/70 text-sm font-medium text-ink-700 transition-colors">
                        <Icon name="settings" className="w-4 h-4 text-ink-400" />后台管理
                      </Link>
                    )}
                    <div className="divider my-1" />
                    <button onClick={logout} className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl hover:bg-rose-50 text-sm font-medium text-rose-600 transition-colors">
                      <Icon name="logout" className="w-4 h-4" />退出登录
                    </button>
                  </GlassLayer>
                )}
              </div>
            ) : (
              <div className="flex items-center gap-2">
                <Link to="/login" className="btn-ghost text-sm hidden sm:inline-flex">登录</Link>
                <Link to="/register" className="btn-primary text-sm">注册</Link>
              </div>
            )}

            <button
              ref={mobileTrigger}
              aria-expanded={mobileNavOpen}
              aria-controls={mobileNavOpen ? 'firelight-mobile-menu' : undefined}
              onClick={() => setMobileNavOpen(true)}
              className="md:hidden w-11 h-11 rounded-full flex items-center justify-center text-ink-600 hover:bg-white/60 transition-colors"
              aria-label="菜单"
            >
              <Icon name="menu" className="w-5 h-5" />
            </button>
          </div>
        </div>
      </nav>

      {/* Mobile drawer */}
      {mobileNavOpen && (
        <div className="fixed inset-0 z-50" onClick={closeMobileMenu}>
          <div className="absolute inset-0 bg-ink-900/30" />
          <GlassLayer
            id="firelight-mobile-menu"
            role="dialog"
            aria-modal="true"
            aria-label="主导航"
            className="public-menu public-drawer absolute right-2 top-2 bottom-2 w-[19rem] max-w-[85vw] p-5 flex flex-col animate-slide-in-left"
            onClick={e => e.stopPropagation()}
          >
            <div ref={mobileDrawer} className="contents">
            <div className="flex items-center justify-between mb-6">
              <div className="flex items-center gap-2">
                <img src={resolveImageUrl('/logo192.png')} alt="FireLight" className="w-9 h-9 rounded-full" />
                <span className="font-bold text-lg neon-text">FireLight</span>
              </div>
              <button
                ref={mobileClose}
                onClick={closeMobileMenu}
                className="w-11 h-11 rounded-full flex items-center justify-center text-ink-500 hover:bg-white/70 transition-colors"
                aria-label="关闭"
              >
                <Icon name="close" className="w-5 h-5" />
              </button>
            </div>

            {user && (
              <div className="flex items-center gap-3 mb-5 p-3 rounded-2xl bg-white/60 border border-white/70">
                {user.avatar ? (
                  <img src={resolveImageUrl(user.avatar)} alt="avatar" className="w-11 h-11 rounded-full object-cover" />
                ) : (
                  <img src={resolveImageUrl('/logo192.png')} alt="avatar" className="w-11 h-11 rounded-full object-cover" />
                )}
                <div className="min-w-0">
                  <p className="font-bold text-ink-900 truncate">{user.nickname}</p>
                  <p className="text-xs text-ink-500 truncate">{user.email}</p>
                </div>
              </div>
            )}

            <div className="flex-1 min-h-0 space-y-1 overflow-y-auto">
              {navLinks.map(link => (
                <Link
                  key={link.to}
                  to={link.to}
                  onClick={closeMobileMenu}
                  className="flex items-center gap-3 px-3 py-3 rounded-2xl text-ink-700 hover:bg-white/70 transition-colors font-medium"
                >
                  <span className="w-9 h-9 rounded-full bg-white/70 border border-white/80 flex items-center justify-center text-accent-deep">
                    <Icon name={link.icon} className="w-4 h-4" strokeWidth={2} />
                  </span>
                  {link.label}
                </Link>
              ))}
              {mobileOnlyLinks.map(link => (
                <Link
                  key={link.to}
                  to={link.to}
                  onClick={closeMobileMenu}
                  className="flex items-center gap-3 px-3 py-3 rounded-2xl text-ink-700 hover:bg-white/70 transition-colors font-medium"
                >
                  <span className="w-9 h-9 rounded-full bg-white/70 border border-white/80 flex items-center justify-center text-accent-deep">
                    <Icon name={link.icon} className="w-4 h-4" strokeWidth={2} />
                  </span>
                  {link.label}
                </Link>
              ))}
              <Link
                to="/users"
                onClick={closeMobileMenu}
                className="flex items-center gap-3 px-3 py-3 rounded-2xl text-ink-700 hover:bg-white/70 transition-colors font-medium"
              >
                <span className="w-9 h-9 rounded-full bg-white/70 border border-white/80 flex items-center justify-center text-accent-deep">
                  <Icon name="users" className="w-4 h-4" strokeWidth={2} />
                </span>
                用户列表
              </Link>

              {user && (
                <>
                  <div className="divider my-2" />
                  <Link to="/profile" onClick={closeMobileMenu} className="flex items-center gap-3 px-3 py-3 rounded-2xl text-ink-700 hover:bg-white/70 transition-colors font-medium">
                    <span className="w-9 h-9 rounded-full bg-white/70 border border-white/80 flex items-center justify-center text-accent-deep">
                      <Icon name="user" className="w-4 h-4" strokeWidth={2} />
                    </span>
                    个人中心
                  </Link>
                  {user.role === 'admin' && (
                    <Link to="/admin" onClick={closeMobileMenu} className="flex items-center gap-3 px-3 py-3 rounded-2xl text-ink-700 hover:bg-white/70 transition-colors font-medium">
                      <span className="w-9 h-9 rounded-full bg-white/70 border border-white/80 flex items-center justify-center text-accent-deep">
                        <Icon name="settings" className="w-4 h-4" strokeWidth={2} />
                      </span>
                      后台管理
                    </Link>
                  )}
                </>
              )}
            </div>

            <div className="pt-4 mt-4 border-t border-white/60 space-y-2">
              {user ? (
                <button
                  onClick={logout}
                  className="flex items-center gap-3 px-3 py-3 rounded-2xl w-full text-rose-600 hover:bg-rose-50 transition-colors font-medium"
                >
                  <Icon name="logout" className="w-5 h-5" />
                  退出登录
                </button>
              ) : (
                <div className="flex gap-2">
                  <Link to="/login" onClick={closeMobileMenu} className="btn-ghost flex-1 text-center">登录</Link>
                  <Link to="/register" onClick={closeMobileMenu} className="btn-primary flex-1 text-center">注册</Link>
                </div>
              )}
            </div>
            </div>
          </GlassLayer>
        </div>
      )}
    </>
  );
}
