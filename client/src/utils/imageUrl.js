/**
 * Utility to resolve relative image URLs to absolute URLs.
 * In WebView (Capacitor), relative paths like /uploads/xxx.jpg resolve to
 * file:///uploads/xxx.jpg which fails. We need to prepend the server base URL.
 */

const SERVER_BASE = (() => {
  // Check if running in Capacitor native app
  if (typeof window !== 'undefined' && window.Capacitor && window.Capacitor.isNativePlatform && window.Capacitor.isNativePlatform()) {
    return (import.meta.env.VITE_FIRELIGHT_API_BASE || '').replace(/\/$/, '');
  }
  // Web mode - relative paths work fine with proxy
  return '';
})();

/**
 * Resolve a potentially relative URL to an absolute URL.
 * @param {string} url - The URL to resolve (e.g. /uploads/xxx.jpg)
 * @returns {string} - Absolute URL or empty string
 */
export function resolveImageUrl(url) {
  if (!url) return '';
  // Already absolute (http/https)
  if (url.startsWith('http://') || url.startsWith('https://')) return url;
  // Data URI
  if (url.startsWith('data:')) return url;
  // Relative path - prepend server base
  if (url.startsWith('/')) return `${SERVER_BASE}${url}`;
  // Other cases - prepend with slash
  return `${SERVER_BASE}/${url}`;
}

export default resolveImageUrl;
