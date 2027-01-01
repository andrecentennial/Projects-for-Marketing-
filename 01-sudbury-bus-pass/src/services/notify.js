// Pass reminders: notifications scheduled on this phone (no server, no push token, nothing
// sent anywhere). Off until the rider turns them on in Account; the phone then asks permission.
import { Platform } from 'react-native';
import * as Notifications from 'expo-notifications';
import { remindersFor } from '../lib/reminders';
import { getRemindersOn } from './session';
import { t } from '../lib/i18n';

const CHANNEL = 'pass-reminders';

export async function askToRemind() {
  if (Platform.OS === 'android') {
    await Notifications.setNotificationChannelAsync(CHANNEL, { name: t('Pass reminders'), importance: Notifications.AndroidImportance.DEFAULT });
  }
  const current = await Notifications.getPermissionsAsync();
  if (current.granted) return true;
  if (current.canAskAgain === false) return false;
  return (await Notifications.requestPermissionsAsync()).granted;
}

// Replace this app's scheduled reminders with ones for the passes the rider holds now.
export async function syncReminders(passes) {
  try {
    await Notifications.cancelAllScheduledNotificationsAsync();
    if (!(await getRemindersOn())) return 0;
    if (!(await Notifications.getPermissionsAsync()).granted) return 0;
    const list = remindersFor(passes, Date.now());
    for (const r of list) {
      await Notifications.scheduleNotificationAsync({
        content: { title: t('Your pass ends soon'), body: t('{name} ends {when}.', { name: t(r.name), when: new Date(r.endsAt).toLocaleString(undefined, { weekday: 'short', hour: 'numeric', minute: '2-digit' }) }) },
        trigger: { type: Notifications.SchedulableTriggerInputTypes.DATE, date: new Date(r.at), ...(Platform.OS === 'android' ? { channelId: CHANNEL } : {}) },
      });
    }
    return list.length;
  } catch { return 0; } // reminders are a nicety: never break the wallet over them
}
