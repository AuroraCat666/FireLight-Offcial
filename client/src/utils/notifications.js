/**
 * Notification Service for FireLight Android App
 * Polls unread messages and triggers local notifications.
 *
 * Flow:
 *   1. App starts -> initNotifications() checks if native + has token
 *   2. If native + logged in -> auto-request permission -> start polling
 *   3. Polling checks unread count every 30s, fires local notification on increase
 *   4. Also creates notification channel on Android for reliability
 */
import { LocalNotifications } from '@capacitor/local-notifications';
import { messages as msgApi } from '../api';

let pollingInterval = null;
let lastUnreadCount = -1;   // -1 = not yet initialized
let notificationEnabled = false;
let initAttempted = false;

/**
 * Check if running inside Capacitor (native app)
 */
function isNative() {
  return typeof window !== 'undefined'
    && window.Capacitor !== undefined
    && window.Capacitor.isNativePlatform
    && window.Capacitor.isNativePlatform();
}

/**
 * Create Android notification channel (required for Android 8+)
 */
async function createChannel() {
  if (!isNative()) return;
  try {
    await LocalNotifications.createChannel({
      id: 'firelight-messages',
      name: '站内信通知',
      description: 'FireLight 站内信推送通知',
      importance: 5,       // HIGH
      visibility: 1,       // PUBLIC
      sound: 'default',
      vibration: true,
      lights: true,
      lightColor: '#4f8cff',
    });
    console.log('[Notifications] Channel created');
  } catch (err) {
    // Channel may already exist, that's fine
    console.warn('[Notifications] Channel create:', err?.message || err);
  }
}

/**
 * Request notification permission (Android 13+ requires POST_NOTIFICATIONS)
 */
export async function requestNotificationPermission() {
  if (!isNative()) return false;

  try {
    const result = await LocalNotifications.requestPermissions();
    notificationEnabled = result.display === 'granted';

    if (notificationEnabled) {
      console.log('[Notifications] Permission granted');
      localStorage.setItem('firelight_notifications_enabled', 'true');
      await createChannel();
    } else {
      console.log('[Notifications] Permission denied');
    }
    return notificationEnabled;
  } catch (err) {
    console.error('[Notifications] Permission error:', err);
    return false;
  }
}

/**
 * Check current permission status
 */
export async function checkNotificationPermission() {
  if (!isNative()) return false;

  try {
    const result = await LocalNotifications.checkPermissions();
    notificationEnabled = result.display === 'granted';
    return notificationEnabled;
  } catch (err) {
    console.error('[Notifications] Check permission error:', err);
    return false;
  }
}

/**
 * Schedule a local notification
 */
async function scheduleNotification(title, body, id = Date.now()) {
  if (!isNative()) return;

  try {
    await LocalNotifications.schedule({
      notifications: [{
        id,
        title,
        body,
        channelId: 'firelight-messages',
        largeBody: body,
        summaryText: 'FireLight 站内信',
        iconColor: '#4f8cff',
        sound: 'default',
        smallIcon: 'ic_launcher_foreground',
        extra: {
          route: '/messages'
        }
      }]
    });
    console.log('[Notifications] Scheduled:', title);
  } catch (err) {
    console.error('[Notifications] Schedule error:', err);
  }
}

/**
 * Poll for new unread messages
 */
async function pollUnreadMessages() {
  // Check if user is logged in
  const token = localStorage.getItem('firelight_token');
  if (!token) return;

  try {
    const { data } = await msgApi.unreadCount();
    const currentCount = data?.count || 0;

    // First poll - just record the count, don't notify
    if (lastUnreadCount === -1) {
      lastUnreadCount = currentCount;
      return;
    }

    // Only notify if count increased (new messages arrived)
    if (currentCount > lastUnreadCount && lastUnreadCount >= 0) {
      const newMessages = currentCount - lastUnreadCount;
      const title = newMessages === 1 ? '新站内信' : `${newMessages} 条新站内信`;
      const body = '您收到了新的站内信，点击查看详情';

      await scheduleNotification(title, body);
    }

    lastUnreadCount = currentCount;
  } catch (err) {
    // Silently fail if API call fails (e.g., token expired)
    console.error('[Notifications] Poll error:', err?.message || err);
  }
}

/**
 * Start polling for new messages
 */
export function startMessagePolling() {
  if (pollingInterval) return; // Already polling

  // Initial check
  pollUnreadMessages();

  // Poll every 30 seconds
  pollingInterval = setInterval(pollUnreadMessages, 30000);
  console.log('[Notifications] Polling started (30s interval)');
}

/**
 * Stop polling
 */
export function stopMessagePolling() {
  if (pollingInterval) {
    clearInterval(pollingInterval);
    pollingInterval = null;
    lastUnreadCount = -1; // Reset so next start re-baselines
    console.log('[Notifications] Polling stopped');
  }
}

/**
 * Initialize notification system.
 * Called on app startup and after login.
 *
 * - Native: auto-request permission, create channel, start polling if logged in
 * - Web: no-op
 */
export async function initNotifications() {
  if (!isNative()) {
    console.log('[Notifications] Not native, skipping');
    return;
  }

  // Avoid double-init
  if (initAttempted) {
    // Already initialized - just ensure polling if we have a token
    const token = localStorage.getItem('firelight_token');
    if (token && notificationEnabled) {
      startMessagePolling();
    }
    return;
  }
  initAttempted = true;

  try {
    // Create channel first (safe even if already exists)
    await createChannel();

    // Check if we already have permission
    let granted = await checkNotificationPermission();

    // If not yet granted, check if user previously enabled (to respect those who said no)
    const previouslyEnabled = localStorage.getItem('firelight_notifications_enabled') === 'true';
    const hasPrompted = localStorage.getItem('firelight_notifications_prompted') === 'true';

    if (!granted && !hasPrompted) {
      // First time - auto-request permission
      console.log('[Notifications] First time, requesting permission...');
      granted = await requestNotificationPermission();
      localStorage.setItem('firelight_notifications_prompted', 'true');
    } else if (!granted && previouslyEnabled) {
      // User previously enabled but permission was revoked - re-request
      console.log('[Notifications] Re-requesting permission...');
      granted = await requestNotificationPermission();
    }

    if (granted) {
      // Start polling if user is logged in
      const token = localStorage.getItem('firelight_token');
      if (token) {
        startMessagePolling();
      }
    } else {
      console.log('[Notifications] Permission not granted, polling disabled');
    }
  } catch (e) {
    console.error('[Notifications] Init failed:', e);
  }
}

/**
 * Called after user logs in.
 * Ensures permission is requested and polling starts.
 */
export async function onLoginStartNotifications() {
  if (!isNative()) return;

  // Make sure init has run
  await initNotifications();

  // If permission is granted, start polling
  if (notificationEnabled) {
    startMessagePolling();
  } else {
    // Try requesting one more time after login
    const granted = await requestNotificationPermission();
    if (granted) {
      startMessagePolling();
    }
  }
}

/**
 * Called when user logs out.
 * Stops polling and resets state.
 */
export function onLogoutStopNotifications() {
  stopMessagePolling();
}

/**
 * Show first-time notification prompt
 * Returns true if user enabled notifications
 * (Kept for backward compatibility)
 */
export async function showNotificationPrompt() {
  if (!isNative()) return false;

  const hasPrompted = localStorage.getItem('firelight_notifications_prompted') === 'true';
  if (hasPrompted) {
    return await checkNotificationPermission();
  }

  localStorage.setItem('firelight_notifications_prompted', 'true');
  const granted = await requestNotificationPermission();
  if (granted) {
    startMessagePolling();
  }

  return granted;
}
