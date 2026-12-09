import axios from 'axios';

const isNative = () => typeof window.Capacitor !== 'undefined';

const api = axios.create({
  baseURL: isNative() ? (import.meta.env.VITE_FIRELIGHT_API_BASE || '/') : '/',
});

api.interceptors.request.use((config) => {
  const token = localStorage.getItem('firelight_token');
  if (token) config.headers.Authorization = `Bearer ${token}`;
  return config;
});

api.interceptors.response.use(
  (res) => res,
  (err) => {
    if (err.response?.status === 401) {
      localStorage.removeItem('firelight_token');
      localStorage.removeItem('firelight_user');
      // Use hash-based navigation for WebView compatibility
      const current = window.location.hash;
      if (!current.includes('/login')) {
        window.location.hash = '#/login';
      }
    }
    return Promise.reject(err);
  }
);

export default api;
