import Constants from 'expo-constants';
import * as Device from 'expo-device';
import * as Notifications from 'expo-notifications';
import { AndroidImportance } from 'expo-notifications';
import { router } from 'expo-router';
import { Platform } from 'react-native';

import { apiRequest, USE_MOCK_API } from '@/lib/api/client';
import { authStore, beforeSignOut } from '@/lib/auth-store';
import { hrefFor, notificationsStore } from '@/lib/notifications-store';

/**
 * Push to this phone (real API only). After sign-in the app asks for permission,
 * gets an Expo push token and sends it to POST /notifications/devices; on sign-out
 * it is taken back (POST /notifications/devices/unregister) while the session still works.
 *
 * Expo push tokens need the EAS project id (app.json → extra.eas.projectId, set by
 * `eas init`) and a real phone; without either, the in-app inbox still works and
 * this quietly does nothing.
 */


let token: string | null = null;

function projectId(): string | undefined {
  const extra = Constants.expoConfig?.extra as { eas?: { projectId?: string } } | undefined;
  return extra?.eas?.projectId ?? Constants.easConfig?.projectId;
}

async function register() {
  const id = projectId();
  if (!Device.isDevice || !id) return;
  if (Platform.OS === 'android') {
    await Notifications.setNotificationChannelAsync('default', {
      name: 'Reminders and updates',
      importance: AndroidImportance.HIGH,
    });
  }
  let { status } = await Notifications.getPermissionsAsync();
  if (status !== 'granted') status = (await Notifications.requestPermissionsAsync()).status;
  if (status !== 'granted') return;
  const { data } = await Notifications.getExpoPushTokenAsync({ projectId: id });
  await apiRequest('POST', '/notifications/devices', { token: data, platform: Platform.OS === 'ios' ? 'IOS' : 'ANDROID' });
  token = data;
}

/** open the screen a tapped push points to */
function openFrom(response: Notifications.NotificationResponse) {
  const data = response.notification.request.content.data as Record<string, unknown> | undefined;
  const id = typeof data?.notificationId === 'string' ? data.notificationId : null;
  if (id) notificationsStore.markRead(id);
  const href = hrefFor(typeof data?.type === 'string' ? data.type : '', data);
  router.push(href ?? '/notifications');
}

if (!USE_MOCK_API && Platform.OS !== 'web') {
  Notifications.setNotificationHandler({
    handleNotification: async () => ({
      shouldShowBanner: true,
      shouldShowList: true,
      shouldPlaySound: true,
      shouldSetBadge: false,
    }),
  });

  let signedInAs: string | null = null;
  let launchHandled = false;
  const check = () => {
    const { server, mustChangePassword, mustAcceptTerms } = authStore.get();
    const who = server && !mustChangePassword && !mustAcceptTerms ? server.me.id : null;
    if (who === signedInAs) return;
    signedInAs = who;
    if (!who) return;
    void register().catch(() => undefined);
    // the app was opened by tapping a push: go there once the screens are up
    if (!launchHandled) {
      launchHandled = true;
      void Notifications.getLastNotificationResponseAsync().then((r) => {
        if (r) setTimeout(() => openFrom(r), 300);
      });
    }
  };
  authStore.subscribe(check);
  check();

  beforeSignOut(async () => {
    if (!token) return;
    const t = token;
    token = null;
    await apiRequest('POST', '/notifications/devices/unregister', { token: t });
  });

  // a push while the app is open: show it in the inbox too
  Notifications.addNotificationReceivedListener(() => void notificationsStore.reload());
  Notifications.addNotificationResponseReceivedListener((r) => {
    if (authStore.get().loggedIn) openFrom(r);
  });
}
