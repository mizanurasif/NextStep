import { Alert, Linking, Platform, TurboModuleRegistry } from "react-native";
import type NotifeeModule from "react-native-notify-kit";
import type { Event, Notification } from "react-native-notify-kit";
import type { ReminderDelivery, ReminderSwitches } from "@/lib/reminder-plan";

// Real ringing alarms (looping sound, Stop / Snooze buttons, full-screen when allowed) are Android only:
// iOS has no API for that, so there an alarm reminder stays a loud expo-notifications notification.
// Which reminders ring is decided in lib/reminder-plan; alarmDelivery below only hands them to the phone

// Loaded only when its native code is in the build: Expo Go and builds made before the library
// was added don't have it, and there the JS loads fine but every call throws.
// Without it, alarm reminders fall back to ordinary notifications
const loadNotifyKit = () => {
    if (Platform.OS !== "android") return null;
    if (!TurboModuleRegistry.get("NotifeeApiModule")) {
        console.warn("Alarms are off: this build doesn't include react-native-notify-kit. Make a new development build.");
        return null;
    }
    try {
        // eslint-disable-next-line @typescript-eslint/no-require-imports
        return require("react-native-notify-kit") as typeof import("react-native-notify-kit");
    } catch (error) {
        console.warn("Alarms are off: react-native-notify-kit is unavailable in this build", error);
        return null;
    }
};

const kit = loadNotifyKit();
const notifee: typeof NotifeeModule | null = kit?.default ?? null;

export const alarmsSupported = notifee !== null;

// A channel's sound can't change after it's created, so this one is only for alarms.
// "alarm" is res/raw/alarm.wav, bundled by the expo-notifications `sounds` option in app.json
const CHANNEL_ID = "deadline-alarm";
const SOUND = "alarm";
// For alarms while Alarms is off in Profile: the same full screen, without sound or vibration
const SILENT_CHANNEL_ID = "silent-alarm";

// Scheduled alarms start with "alarm:", snoozed ones with "snooze:"; sync only replaces the first kind
const ALARM_PREFIX = "alarm:";
const SNOOZE_PREFIX = "snooze:";
export const SNOOZE_MINUTES = 10;
// Stop ringing on its own after 10 minutes, like a clock alarm
const RING_FOR_MS = 10 * 60_000;

const isAlarmId = (id?: string) => !!id && (id.startsWith(ALARM_PREFIX) || id.startsWith(SNOOZE_PREFIX));

const createChannels = async () => {
    if (!kit || !notifee) return;
    await notifee.createChannel({
        id: CHANNEL_ID,
        name: "Deadline alarms",
        importance: kit.AndroidImportance.HIGH,
        sound: SOUND,
        vibration: true,
        vibrationPattern: [800, 400, 800, 400],
        bypassDnd: true,
        visibility: kit.AndroidVisibility.PUBLIC,
    });
    await notifee.createChannel({
        id: SILENT_CHANNEL_ID,
        name: "Silent alarms",
        // Anything lower can't open full screen
        importance: kit.AndroidImportance.HIGH,
        vibration: false,
        visibility: kit.AndroidVisibility.PUBLIC,
    });
};

// The notification that rings: loops its sound, can't be swiped away, wakes the screen,
// and asks Android to open the app full-screen.
// `data.title` keeps the plain title, so the alarm screen and snooze never have to strip the ⏰,
// and `data.silent` ("yes" or "no") keeps a silent alarm silent when it's snoozed
const buildNotification = (id: string, title: string, body: string, applicationId: string, silent: boolean): Notification => ({
    id,
    title: `⏰ ${title}`,
    body,
    data: { applicationId, title, silent: silent ? "yes" : "no" },
    android: {
        channelId: silent ? SILENT_CHANNEL_ID : CHANNEL_ID,
        category: kit!.AndroidCategory.ALARM,
        importance: kit!.AndroidImportance.HIGH,
        loopSound: !silent,
        ongoing: true,
        autoCancel: false,
        lightUpScreen: true,
        timeoutAfter: RING_FOR_MS,
        pressAction: { id: "default" },
        fullScreenAction: { id: "default" },
        actions: [
            { title: "Stop", pressAction: { id: "stop" } },
            { title: `Snooze ${SNOOZE_MINUTES} min`, pressAction: { id: "snooze" } },
        ],
    },
});

// setAlarmClock is what the Clock app uses: exact, wakes the phone from Doze, survives battery savers
const scheduleAt = async (notification: Notification, date: Date) => {
    await notifee!.createTriggerNotification(notification, {
        type: kit!.TriggerType.TIMESTAMP,
        timestamp: date.getTime(),
        alarmManager: { type: kit!.AlarmType.SET_ALARM_CLOCK },
    });
};

// The alarm adapter (see ReminderDelivery in lib/reminder-plan): cancels the alarms it scheduled
// before, then schedules exactly `reminders` as ringing alarms.
// Snoozed alarms are left alone here (see updateSnoozedAlarms). Does nothing where alarms aren't supported
export const alarmDelivery: ReminderDelivery = {
    replaceAll: async (reminders) => {
        if (!notifee) return;
        await createChannels();
        const scheduled = await notifee.getTriggerNotificationIds();
        const stale = scheduled.filter((id) => id.startsWith(ALARM_PREFIX));
        if (stale.length) await notifee.cancelTriggerNotifications(stale);

        for (const reminder of reminders) {
            // One bad alarm shouldn't stop the rest from being scheduled
            try {
                await scheduleAt(
                    buildNotification(`${ALARM_PREFIX}${reminder.id}`, reminder.title, reminder.body, reminder.applicationId, reminder.silent),
                    reminder.date,
                );
            } catch (error) {
                console.warn("Could not schedule alarm", reminder.id, error);
            }
        }
    },
};

const isSilent = (notification: Notification) => notification.data?.silent === "yes";

// Makes snoozed alarms follow the switches in Profile too: cancelled when both are off, otherwise
// set again at the same time when they should now ring, or now be silent
export const updateSnoozedAlarms = async ({ notifications, alarms }: ReminderSwitches) => {
    if (!kit || !notifee) return;
    for (const { notification, trigger } of await notifee.getTriggerNotifications()) {
        const id = notification.id;
        if (!id?.startsWith(SNOOZE_PREFIX)) continue;
        if (!notifications && !alarms) {
            await notifee.cancelTriggerNotification(id);
        } else if (isSilent(notification) === alarms && trigger.type === kit.TriggerType.TIMESTAMP) {
            const applicationId = String(notification.data?.applicationId ?? "");
            await scheduleAt(
                buildNotification(id, getAlarmTitle(notification), notification.body ?? "", applicationId, !alarms),
                new Date(trigger.timestamp),
            );
        }
    }
};

// The alarm's title without the ⏰. Alarms scheduled by an older build have no data.title,
// so for those the emoji is stripped from the shown title
export const getAlarmTitle = (notification: Notification) => {
    const plain = notification.data?.title;
    if (typeof plain === "string") return plain;
    return (notification.title ?? "").replace(/^⏰ /, "");
};

export const stopAlarm = async (id: string) => {
    if (!notifee) return;
    await notifee.cancelNotification(id);
};

// Takes an alarm that already went off away from the phone, by its reminder's id (see PlannedReminder).
// Unlike stopAlarm it leaves one that's still to come alone, as both have the same id
export const dismissAlarm = async (reminderId: string) => {
    await notifee?.cancelDisplayedNotification(`${ALARM_PREFIX}${reminderId}`);
};

// Silences this alarm and rings it again in a few minutes
export const snoozeAlarm = async (notification: Notification) => {
    if (!notifee || !notification.id) return;
    await notifee.cancelNotification(notification.id);
    const original = notification.id.replace(SNOOZE_PREFIX, "").replace(ALARM_PREFIX, "");
    const title = getAlarmTitle(notification);
    const applicationId = String(notification.data?.applicationId ?? "");
    await scheduleAt(
        buildNotification(`${SNOOZE_PREFIX}${original}`, title, notification.body ?? "", applicationId, isSilent(notification)),
        new Date(Date.now() + SNOOZE_MINUTES * 60_000),
    );
};

// Stop / Snooze pressed on the notification, from any app state; returns true when it was an alarm action
export const handleAlarmEvent = async ({ type, detail }: Event) => {
    if (!kit || !detail.notification || !isAlarmId(detail.notification.id)) return false;
    if (type !== kit.EventType.ACTION_PRESS) return false;
    if (detail.pressAction?.id === "stop") await stopAlarm(detail.notification.id!);
    if (detail.pressAction?.id === "snooze") await snoozeAlarm(detail.notification);
    return true;
};

// Must run before the app renders, so Stop / Snooze work while the app is closed
export const registerAlarmBackgroundHandler = () => {
    notifee?.onBackgroundEvent(async (event) => {
        await handleAlarmEvent(event);
    });
};

// The alarm ringing right now, if any
export const getRingingAlarm = async () => {
    if (!notifee) return null;
    const displayed = await notifee.getDisplayedNotifications();
    return displayed.find((item) => isAlarmId(item.notification.id))?.notification ?? null;
};

export const getAlarm = async (id: string) => {
    if (!notifee) return null;
    const displayed = await notifee.getDisplayedNotifications();
    return displayed.find((item) => item.notification.id === id)?.notification ?? null;
};

// Calls onRing when an alarm starts while the app is open, and handles Stop / Snooze in the foreground
export const subscribeToAlarms = (onRing: (id: string) => void) => {
    if (!kit || !notifee) return () => {};
    return notifee.onForegroundEvent((event) => {
        const id = event.detail.notification?.id;
        if (!isAlarmId(id)) return;
        if (event.type === kit.EventType.DELIVERED || event.type === kit.EventType.PRESS) onRing(id!);
        else handleAlarmEvent(event);
    });
};

// Android 12+ needs "Alarms & reminders" access for exact alarms, and Android 14+ needs
// full-screen access for the ringing screen; asks the user to turn on whichever is off
export const ensureAlarmPermissions = async () => {
    if (!kit || !notifee) return;
    const { android } = await notifee.getNotificationSettings();

    if (android.alarm === kit.AndroidNotificationSetting.DISABLED) {
        Alert.alert(
            "Allow alarms",
            "To ring exactly on time, turn on “Alarms & reminders” for this app.",
            [{ text: "Not now", style: "cancel" }, { text: "Open settings", onPress: () => notifee.openAlarmPermissionSettings() }],
        );
        return;
    }
    if (android.fullScreenIntent === kit.AndroidNotificationSetting.DISABLED) {
        Alert.alert(
            "Allow full-screen alarms",
            "To show the ringing screen, allow full-screen notifications for this app in its settings.",
            [{ text: "Not now", style: "cancel" }, { text: "Open settings", onPress: () => Linking.openSettings() }],
        );
    }
};
