import {Outlet, NavLink, Link, useNavigate} from 'react-router-dom';
import {useState, useEffect, useMemo} from 'react';
import {admin as adminApi, tickets as ticketApi} from '../api';
import {onLogoutStopNotifications} from '../utils/notifications.js';
import {onLogoutStopPush} from '../utils/jpush.js';

// All nav items in user-specified order; rootOnly items hidden for non-root admins
const allNavItems = [
  {to: '/admin', label: '仪表盘', icon: 'M3 12l2-2m0 0l7-7 7 7M5 10v10a1 1 0 001 1h3m10-11l2 2m-2-2v10a1 1 0 01-1 1h-3m-6 0a1 1 0 001-1v-4a1 1 0 011-1h2a1 1 0 011 1v4a1 1 0 001 1m-6 0h6'},
  {to: '/admin/users', label: '用户管理', icon: 'M17 20h5v-2a3 3 0 00-5.356-1.857M17 20H7m10 0v-2c0-.656-.126-1.283-.356-1.857M7 20H2v-2a3 3 0 015.356-1.857M7 20v-2c0-.656.126-1.283.356-1.857m0 0a5.002 5.002 0 019.288 0M15 7a3 3 0 11-6 0 3 3 0 016 0zm6 3a2 2 0 11-4 0 2 2 0 014 0zM7 10a2 2 0 11-4 0 2 2 0 014 0z', rootOnly: true},
  {to: '/admin/tournaments', label: '比赛管理', icon: 'M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z', rootOnly: true},
  {to: '/admin/review', label: '审核管理', icon: 'M9 12l2 2 4-4M7.835 4.697a3.42 3.42 0 001.946-.806 3.42 3.42 0 014.438 0 3.42 3.42 0 001.946.806 3.42 3.42 0 013.138 3.138 3.42 3.42 0 00.806 1.946 3.42 3.42 0 010 4.438 3.42 3.42 0 00-.806 1.946 3.42 3.42 0 01-3.138 3.138 3.42 3.42 0 00-1.946.806 3.42 3.42 0 01-4.438 0 3.42 3.42 0 00-1.946-.806 3.42 3.42 0 01-3.138-3.138 3.42 3.42 0 00-.806-1.946 3.42 3.42 0 010-4.438 3.42 3.42 0 00.806-1.946 3.42 3.42 0 013.138-3.138z'},
  {to: '/admin/stats', label: '数据统计', icon: 'M9 19v-6a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2a2 2 0 002-2zm0 0V9a2 2 0 012-2h2a2 2 0 012 2v10m-6 0a2 2 0 002 2h2a2 2 0 002-2m0 0V5a2 2 0 012-2h2a2 2 0 012 2v14a2 2 0 01-2 2h-2a2 2 0 01-2-2z'},
  {to: '/admin/tickets', label: '工单管理', icon: 'M18.364 5.636l-3.536 3.536m0 5.656l3.536 3.536M9.172 9.172L5.636 5.636m3.536 9.192l-3.536 3.536M21 12a9 9 0 11-18 0 9 9 0 0118 0zm-5 0a4 4 0 11-8 0 4 4 0 018 0z'},
  {to: '/admin/ticket-auto-reply', label: '工单自动回复', icon: 'M13 10V3L4 14h7v7l9-11h-7z', rootOnly: true},
  {to: '/admin/messages', label: '站内信管理', icon: 'M15 17h5l-1.405-1.405A2.032 2.032 0 0118 14.158V11a6.002 6.002 0 00-4-5.659V5a2 2 0 10-4 0v.341C7.67 6.165 6 8.388 6 11v3.159c0 .538-.214 1.055-.595 1.436L4 17h5m6 0v1a3 3 0 11-6 0v-1m6 0H9', rootOnly: true},
  {to: '/admin/medals', label: '勋章管理', icon: 'M8 21V7m0 0a4 4 0 008 0M8 21h8M12 21v-4', rootOnly: true},
  {to: '/admin/links', label: '友情链接', icon: 'M13.828 10.172a4 4 0 00-5.656 0l-4 4a4 4 0 105.656 5.656l1.102-1.101m-.758-4.899a4 4 0 005.656 0l4-4a4 4 0 00-5.656-5.656l-1.1 1.1', rootOnly: true},
  {to: '/admin/smtp', label: 'SMTP 设置', icon: 'M3 8l7.89 5.26a2 2 0 002.22 0L21 8M5 19h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v10a2 2 0 002 2z', rootOnly: true},
];

export default function AdminLayout() {
  const navigate = useNavigate();
  const [pendingCount, setPendingCount] = useState(0);
  const [ticketCount, setTicketCount] = useState(0);
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [user, setUser] = useState(null);

  // Read current user from localStorage
  useEffect(() => {
    try {
      const raw = localStorage.getItem('firelight_user');
      if (raw) setUser(JSON.parse(raw));
    } catch {
      setUser(null);
    }
  }, []);

  const isRoot = user?.is_root === 1;

  // Filter nav items based on role
  const navItems = useMemo(() => {
    return allNavItems.filter(item => isRoot || !item.rootOnly);
  }, [isRoot]);

  useEffect(() => {
    const fetchCounts = () => {
      adminApi.pendingCount().then(({data}) => setPendingCount(data.count)).catch(() => {});
      ticketApi.adminList({status: 'pending', page: 1, pageSize: 1}).then(({data}) => setTicketCount(data?.total || 0)).catch(() => {});
    };
    fetchCounts();
    const timer = setInterval(fetchCounts, 15000);
    return () => clearInterval(timer);
  }, []);

  const logout = () => {
    onLogoutStopNotifications();
    let userObj = null;
    try {
      const raw = localStorage.getItem('firelight_user');
      if (raw && raw !== 'null') userObj = JSON.parse(raw);
    } catch (e) {/* ignore */}
    if (userObj) onLogoutStopPush(userObj.id);
    localStorage.removeItem('firelight_token');
    localStorage.removeItem('firelight_user');
    navigate('/');
    window.location.reload();
  };

  const toggleSidebar = () => setSidebarOpen(prev => !prev);
  const closeSidebar = () => setSidebarOpen(false);

  return (
    <div className="min-h-screen flex bg-[#0a0c14]">
      {/* Mobile hamburger */}
      <button
        onClick={toggleSidebar}
        className="md:hidden fixed top-4 left-4 z-40 w-10 h-10 rounded-xl bg-white border border-ink-200 flex items-center justify-center text-ink-700 shadow-[0_8px_24px_-8px_rgba(0,0,0,0.7)]"
        aria-label="打开菜单"
      >
        <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 6h16M4 12h16M4 18h16"/>
        </svg>
      </button>

      {/* Mobile overlay */}
      {sidebarOpen && (
        <div
          className="md:hidden fixed inset-0 bg-black/40 z-30"
          onClick={closeSidebar}
        />
      )}

      {/* Sidebar */}
      <aside
        className={`w-60 bg-[#0d1017]/95 backdrop-blur border-r border-white/10 flex flex-col fixed h-screen z-30 shadow-[1px_0_0_rgba(148,163,204,0.08)] transition-transform duration-300 md:translate-x-0 ${
          sidebarOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        <div className="h-16 flex items-center gap-2 px-5 border-b border-ink-200/70">
          <div className="w-8 h-8 rounded-lg bg-accent/12 border border-accent/25 flex items-center justify-center shadow-[0_0_18px_rgba(46,230,246,0.25)]">
            <span className="text-accent font-bold text-sm">F</span>
          </div>
          <span className="font-bold neon-text">FireLight</span>
          {isRoot && (
            <span className="ml-auto px-1.5 py-0.5 rounded bg-accent/12 text-accent text-[10px] font-semibold border border-accent/25">根</span>
          )}
        </div>

        <nav className="flex-1 py-4 px-3 space-y-1">
          {navItems.map(item => (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.to === '/admin'}
              onClick={closeSidebar}
              className={({isActive}) =>
                `flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-medium transition-all ${
                  isActive
                    ? 'bg-accent/12 text-accent ring-1 ring-accent/25 shadow-[inset_2px_0_0_var(--neon-cyan)]'
                    : 'text-ink-700 hover:bg-white/5 hover:text-ink-900'
                }`
              }
            >
              <svg className="w-5 h-5 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d={item.icon} />
              </svg>
              <span>{item.label}</span>
              {item.label === '审核管理' && pendingCount > 0 && (
                <span className="ml-auto px-2 py-0.5 rounded-full bg-red-500 text-white text-xs">
                  {pendingCount}
                </span>
              )}
              {item.label === '工单管理' && ticketCount > 0 && (
                <span className="ml-auto px-2 py-0.5 rounded-full bg-neon-purple text-white text-xs">
                  {ticketCount}
                </span>
              )}
            </NavLink>
          ))}
        </nav>

        <div className="p-3 border-t border-ink-200/70">
          <Link to="/" className="flex items-center gap-2 px-3 py-2 rounded-xl text-sm text-ink-500 hover:bg-ink-100/60 hover:text-ink-700 transition-colors">
            <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M10 19l-7-7m0 0l7-7m-7 7h18"/>
            </svg>
            返回前台
          </Link>
          <button onClick={logout} className="w-full flex items-center gap-2 px-3 py-2 rounded-xl text-sm text-red-600 hover:bg-red-50 transition-colors">
            <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M17 16l4-4m0 0l-4-4m4 4H7m6 4v1a3 3 0 01-3 3H6a3 3 0 01-3-3V7a3 3 0 013-3h4a3 3 0 013 3v1"/>
            </svg>
            退出登录
          </button>
        </div>
      </aside>

      {/* Content */}
      <main className="flex-1 md:ml-60 p-4 pt-16 md:p-6 lg:p-8 flex flex-col">
        <Outlet />
      </main>
    </div>
  );
}
