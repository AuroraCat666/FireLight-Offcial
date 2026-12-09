import {Routes, Route, Navigate, useLocation} from'react-router-dom';
import {useEffect, useLayoutEffect, useState} from'react';
import Navbar from'./components/Navbar.jsx';
import InkLoader from'./components/InkLoader.jsx';
import {UIProvider, useUI} from'./components/UIProvider.jsx';
import AvatarReminder from'./components/AvatarReminder.jsx';
import {auth as authApi} from'./api';
import Login from'./pages/Login.jsx';
import Register from'./pages/Register.jsx';
 import ForgotPassword from'./pages/ForgotPassword.jsx';
 import Terms from'./pages/Terms.jsx';
 import Privacy from'./pages/Privacy.jsx';
import Home from'./pages/Home.jsx';
import TournamentDetail from'./pages/TournamentDetail.jsx';
import UploadScore from'./pages/UploadScore.jsx';
import Profile from'./pages/Profile.jsx';
import Messages from'./pages/Messages.jsx';
import Tickets from'./pages/Tickets.jsx';
import CreateTicket from'./pages/CreateTicket.jsx';
import TicketChat from'./pages/TicketChat.jsx';
 import ScoreLookup from'./pages/ScoreLookup.jsx';
 import Medals from'./pages/Medals.jsx';
 import PublicStats from'./pages/PublicStats.jsx';
import PublicProfile from'./pages/PublicProfile.jsx';
import Users from'./pages/Users.jsx';

import AdminLayout from'./admin/AdminLayout.jsx';
import AdminDashboard from'./admin/AdminDashboard.jsx';
import AdminUsers from'./admin/AdminUsers.jsx';
import AdminTournaments from'./admin/AdminTournaments.jsx';
import AdminTournamentDetail from'./admin/AdminTournamentDetail.jsx';
import AdminReview from'./admin/AdminReview.jsx';

import AdminStats from'./admin/AdminStats.jsx';
 import AdminMessages from'./admin/AdminMessages.jsx';
 import AdminMedals from'./admin/AdminMedals.jsx';
import AdminLinks from'./admin/AdminLinks.jsx';
import AdminSMTP from'./admin/AdminSMTP.jsx';
import AdminTicketAutoReply from'./admin/AdminTicketAutoReply.jsx';
import AdminTickets from'./admin/AdminTickets.jsx';
import AdminTicketChat from'./admin/AdminTicketChat.jsx';
import Footer from'./components/Footer.jsx';
import {initNotifications, onLoginStartNotifications, onLogoutStopNotifications, startMessagePolling} from'./utils/notifications.js';
import {initJPush, onLoginInitPush, onLogoutStopPush} from'./utils/jpush.js';

function ProtectedRoute({children, requireAdmin}) {
  const token = localStorage.getItem('firelight_token');
  let user = null;
  try {
    const userRaw = localStorage.getItem('firelight_user');
    if (userRaw && userRaw !== 'null') user = JSON.parse(userRaw);
  } catch (e) {
    console.error('[App] Failed to parse user:', e);
    localStorage.removeItem('firelight_user');
  }
  if (!token) return <Navigate to="/login"/>;
  if (requireAdmin && user?.role !== 'admin') return <Navigate to="/"/>;
  return children;
}

// Root-only route guard
function RootRoute({children}) {
  let user = null;
  try {
    const userRaw = localStorage.getItem('firelight_user');
    if (userRaw && userRaw !== 'null') user = JSON.parse(userRaw);
  } catch (e) {
    // ignore
  }
  if (user?.role !== 'admin') return <Navigate to="/admin"/>;
  if (user?.is_root !== 1) return <Navigate to="/admin"/>;
  return children;
}

const PAGE_TITLES = {
  '/': 'FireLight 音游赛事官网',
  '/login': '登录 - FireLight',
  '/register': '注册 - FireLight',
  '/forgot-password': '找回密码 - FireLight',
  '/score-lookup': '成绩查询 - FireLight',
  '/rankings': '成绩公示 - FireLight',
  '/profile': '个人中心 - FireLight',
  '/messages': '站内信 - FireLight',
  '/tickets': '工单中心 - FireLight',
  '/users': '用户列表 - FireLight',
  '/user/:id': '个人主页 - FireLight',
};

export default function App() {
 return (
 <UIProvider>
 <AppInner />
 </UIProvider>
);
}

function AppInner() {
 const location = useLocation();
 const {toast} = useUI();
 const [loading, setLoading] = useState(true);
 const isAdminRoute = location.pathname.startsWith('/admin');

 useLayoutEffect(() => {
  document.documentElement.toggleAttribute('data-firelight-public', !isAdminRoute);
  return () => document.documentElement.removeAttribute('data-firelight-public');
 }, [isAdminRoute]);

 useEffect(() => {
  setLoading(true);
  const t = setTimeout(() => setLoading(false), 300);
  return () => clearTimeout(t);
 }, [location.pathname]);

 useEffect(() => {
  const title = isAdminRoute ? '后台管理 - FireLight'
   : PAGE_TITLES[location.pathname] || 'FireLight 音游赛事官网';
  document.title = title;
 }, [location.pathname, isAdminRoute]);

 // Initialize notifications on app startup (native app only)
 useEffect(() => {
 const setupNotifications = async () => {
 try {
 await initNotifications();
 // Initialize JPush for native app
 await initJPush();
} catch (e) {
 console.error('[App] Notification init failed:', e);
}
};
 setupNotifications();
}, []);

// Start/stop notification polling based on login state
  // (depend on login identity, not route changes; login/logout always reloads the page)
  const userKey = (() => {
    const token = localStorage.getItem('firelight_token');
    let uid = '';
    try {
      const userRaw = localStorage.getItem('firelight_user');
      if (userRaw && userRaw !== 'null') uid = JSON.parse(userRaw)?.id || '';
    } catch (e) {
      // ignore
    }
    return `${token ? 1 : 0}:${uid}`;
  })();

  useEffect(() => {
    const token = localStorage.getItem('firelight_token');
    let userObj = null;
    try {
      const userRaw = localStorage.getItem('firelight_user');
      if (userRaw && userRaw !=='null') userObj = JSON.parse(userRaw);
    } catch (e) {
      // ignore
    }
    if (token && userObj) {
      // Logged in - ensure notifications are active
      onLoginStartNotifications();
      // Initialize JPush with user info
      onLoginInitPush(userObj.id, userObj.email);
    } else {
      // Logged out - stop polling
      onLogoutStopNotifications();
      // Stop JPush for logged out user
      if (userObj) onLogoutStopPush(userObj.id);
    }
  }, [userKey]);

  // Real-time session check: poll /me while logged in.
  // If the account is deleted/banned by an admin, force logout immediately.
  useEffect(() => {
    const token = localStorage.getItem('firelight_token');
    if (!token) return;
    let alive = true;
    const poll = async () => {
      try {
        const {data} = await authApi.me();
        if (!alive) return;
        const u = data?.user;
        if (u) {
          localStorage.setItem('firelight_user', JSON.stringify(u));
          window.dispatchEvent(new Event('firelight_user_updated'));
        }
      } catch (err) {
        if (!alive) return;
        if (err.response?.status === 401) {
          localStorage.removeItem('firelight_token');
          localStorage.removeItem('firelight_user');
          toast.error('账号已被删除或登录已失效，请重新登录');
          window.location.href = '/login';
        }
      }
    };
    poll();
    const timer = setInterval(poll, 30000);
    return () => { alive = false; clearInterval(timer); };
  }, [userKey]);

 return (
 <>
 <AvatarReminder />
 <div className="ink-bg min-h-screen relative flex flex-col">
 {loading && <InkLoader />}
 {!isAdminRoute && <Navbar />}
 <div className={`flex-1 flex flex-col w-full min-w-0 ${isAdminRoute ? '' : 'public-content'}`}>
 <Routes>
 <Route path="/"element={<Home />} />
 <Route path="/login"element={<Login />} />
 <Route path="/register"element={<Register />} />
  <Route path="/forgot-password"element={<ForgotPassword />} />
  <Route path="/terms"element={<Terms />} />
  <Route path="/privacy"element={<Privacy />} />
 <Route path="/tournament/:id"element={<TournamentDetail />} />
 <Route path="/upload/:roundId"element={<ProtectedRoute><UploadScore /></ProtectedRoute>} />
 <Route path="/profile"element={<ProtectedRoute><Profile /></ProtectedRoute>} />
 <Route path="/messages"element={<ProtectedRoute><Messages /></ProtectedRoute>} />
 <Route path="/tickets"element={<ProtectedRoute><Tickets /></ProtectedRoute>} />
 <Route path="/tickets/new"element={<ProtectedRoute><CreateTicket /></ProtectedRoute>} />
 <Route path="/tickets/:id"element={<ProtectedRoute><TicketChat /></ProtectedRoute>} />
<Route path="/score-lookup"element={<ScoreLookup />} />
            <Route path="/rankings"element={<PublicStats />} />
            <Route path="/medals"element={<ProtectedRoute><Medals /></ProtectedRoute>} />
            <Route path="/user/:id"element={<PublicProfile />} />
            <Route path="/users"element={<Users />} />

  <Route path="/admin" element={<ProtectedRoute requireAdmin><AdminLayout /></ProtectedRoute>}>
    <Route index element={<AdminDashboard />} />
    <Route path="users" element={<RootRoute><AdminUsers /></RootRoute>} />
    <Route path="tournaments" element={<RootRoute><AdminTournaments /></RootRoute>} />
    <Route path="tournaments/:id" element={<RootRoute><AdminTournamentDetail /></RootRoute>} />
    <Route path="review" element={<AdminReview />} />
    <Route path="tickets" element={<AdminTickets />} />
    <Route path="tickets/:id" element={<AdminTicketChat />} />
    <Route path="stats" element={<AdminStats />} />
    <Route path="messages" element={<RootRoute><AdminMessages /></RootRoute>} />
    <Route path="medals" element={<RootRoute><AdminMedals /></RootRoute>} />
    <Route path="links" element={<RootRoute><AdminLinks /></RootRoute>} />
    <Route path="smtp" element={<RootRoute><AdminSMTP /></RootRoute>} />
    <Route path="ticket-auto-reply" element={<RootRoute><AdminTicketAutoReply /></RootRoute>} />
  </Route>
 </Routes>
 </div>
 {!isAdminRoute && <Footer />}
 </div>
 </>
);
}
