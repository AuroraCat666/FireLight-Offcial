/**
 * JPush Push Service for FireLight Android App
 * Wraps the native JPush Capacitor plugin.
 * Compatible with Capacitor 8+ (uses registerPlugin).
 */
import { registerPlugin } from '@capacitor/core';
import { push as pushApi } from '../api';

// Register the native JPush plugin
const JPush = registerPlugin('JPush');

let isNative = false;
try {
  isNative = typeof window !== 'undefined' && window.Capacitor !== undefined && typeof window.Capacitor.isNativePlatform === 'function' && window.Capacitor.isNativePlatform();
} catch (e) {
  isNative = false;
}

let currentRegistrationId = null;
let pushInitialized = false;

/**
 * Initialize JPush SDK
 */
export async function initJPush() {
  if (!isNative) {
    console.log('[JPush] Not native, skipping');
    return;
  }

  if (pushInitialized) {
    console.log('[JPush] Already initialized');
    return;
  }

  try {
    // Initialize JPush SDK
    await JPush.initPush();
    console.log('[JPush] SDK initialized');

    pushInitialized = true;

    // Wait for registration ID to be ready (SDK needs time to connect)
    await new Promise((r) => setTimeout(r, 5000));

    // Get registration ID
    const regResult = await JPush.getRegistrationId();
    const registrationId = regResult?.registrationId || '';

    if (registrationId) {
      currentRegistrationId = registrationId;
      console.log('[JPush] Registration ID:', registrationId.substring(0, 10) + '...');
    } else {
      console.warn('[JPush] Registration ID not ready yet, will retry on login');
    }
  } catch (err) {
    console.error('[JPush] Init error:', err);
  }
}

/**
 * Register device token with backend
 */
async function registerTokenWithBackend(registrationId) {
  try {
    await pushApi.register({ registrationId });
    console.log('[JPush] Token registered with backend');
  } catch (err) {
    console.error('[JPush] Register token failed:', err);
  }
}

/**
 * Called after user logs in - register token and set alias
 */
export async function onLoginInitPush(userId, email) {
  if (!isNative) return;

  try {
    // Resume push if previously stopped
    await JPush.resumePush();

    // Get registration ID (retry if not ready)
    let registrationId = '';
    for (let i = 0; i < 3; i++) {
      const regResult = await JPush.getRegistrationId();
      registrationId = regResult?.registrationId || '';
      if (registrationId) break;
      console.log(`[JPush] Registration ID not ready, retry ${i + 1}/3...`);
      await new Promise((r) => setTimeout(r, 2000));
    }

    if (registrationId) {
      currentRegistrationId = registrationId;
      // Register with backend
      await registerTokenWithBackend(registrationId);

      // Set alias for targeted push
      const alias = `user_${userId}`;
      await JPush.setAlias({ alias });
      console.log('[JPush] Alias set:', alias);
    } else {
      console.warn('[JPush] Registration ID not available after login');
    }
  } catch (err) {
    console.error('[JPush] Login init error:', err);
  }
}

/**
 * Called when user logs out - stop push and remove alias
 */
export async function onLogoutStopPush(userId) {
  if (!isNative) return;

  try {
    // Unregister from backend
    if (currentRegistrationId) {
      try {
        await pushApi.unregister({ registrationId: currentRegistrationId });
      } catch (e) {
        console.warn('[JPush] Unregister failed:', e);
      }
    }

    // Delete alias
    await JPush.deleteAlias();
    console.log('[JPush] Alias deleted');

    // Stop push
    await JPush.stopPush();
    console.log('[JPush] Push stopped');

    currentRegistrationId = null;
  } catch (err) {
    console.error('[JPush] Logout error:', err);
  }
}
