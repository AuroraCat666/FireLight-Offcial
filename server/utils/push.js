/**
 * JPush push notification service — DEPRECATED
 * Push functionality has been removed. These functions are kept as no-ops
 * to prevent import errors in existing code.
 */

/**
 * @deprecated Push notifications are disabled.
 */
export async function pushToUser(userId, title, body, extras = {}) {
  console.warn('[Push] pushToUser is disabled');
}

/**
 * @deprecated Push notifications are disabled.
 */
export async function pushToAll(title, body, extras = {}) {
  console.warn('[Push] pushToAll is disabled');
}

// Keep DB helpers as no-ops for compatibility
export function savePushToken(userId, registrationId) {
  console.warn('[Push] savePushToken is disabled');
  return true;
}

export function removePushToken(userId, registrationId) {
  console.warn('[Push] removePushToken is disabled');
  return true;
}

export function getPushToken(userId) {
  return null;
}

export function getAllPushTokens() {
  return [];
}
