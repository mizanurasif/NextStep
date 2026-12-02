import { useEffect } from "react";
import { AppState } from "react-native";
import { router } from "expo-router";
import { alarmsSupported, getRingingAlarm, subscribeToAlarms } from "@/lib/alarms";
import { useAuth } from "@/lib/auth-context";
import { useApplications } from "@/lib/applications-store";
import { useNotificationLog } from "@/lib/notification-log";
import { notificationsSupported, subscribeToReminderTaps } from "@/lib/notifications";
import { syncReminders } from "@/lib/reminder-sync";
import { useSettings } from "@/lib/settings";

// Keeps the phone's scheduled reminders in sync with the live applications list
// and opens the right screen when a reminder is tapped
export const useReminderNotifications = () => {
    const { user, initializing } = useAuth();
    const uid = user?.uid;
    const { applications, loading } = useApplications();
    const { settings, loading: settingsLoading, permitted, askPermission } = useSettings();
    const { loading: logLoading, record } = useNotificationLog();
    const { notifications, alarms } = settings;
    const wantsReminders = !settingsLoading && (notifications || alarms);

    // Ask once someone is signed in, since that's when there are reminders to deliver.
    // Someone who turned both off in Profile isn't asked
    useEffect(() => {
        if (!user || !notificationsSupported || !wantsReminders) return;
        askPermission();
    }, [user, wantsReminders, askPermission]);

    // Re-runs on every Firebase change, and when Notifications or Alarms is switched in Profile
    useEffect(() => {
        // `initializing`: until the session is restored it only looks signed out, and cancelling then
        // would leave a phone without internet with no reminders
        if (!notificationsSupported || initializing || loading || settingsLoading || logLoading) return;
        // An empty list cancels everything, so a signed-out phone keeps no one's reminders
        if (uid && !permitted) return;
        syncReminders(uid ? applications : [], { notifications, alarms }).then((planned) => record(uid, planned));
    }, [uid, initializing, applications, loading, settingsLoading, logLoading, permitted, notifications, alarms, record]);

    // Opens the application a reminder is about
    useEffect(
        () => subscribeToReminderTaps((id) => router.push({ pathname: "/application/[id]", params: { id } })),
        [],
    );

    // Shows the ringing screen when an alarm goes off while the app is open, and whenever the app
    // comes to the front with one still ringing (e.g. opened by the alarm's full-screen launch)
    useEffect(() => {
        if (!alarmsSupported || !user) return;
        let shownId: string | null = null;
        const show = (id: string) => {
            if (shownId === id) return;
            shownId = id;
            router.push({ pathname: "/alarm", params: { id } });
        };
        const checkRinging = () =>
            getRingingAlarm().then((alarm) => {
                if (alarm?.id) show(alarm.id);
                else shownId = null;
            });

        checkRinging();
        const unsubscribe = subscribeToAlarms(show);
        const appState = AppState.addEventListener("change", (state) => state === "active" && checkRinging());
        return () => {
            unsubscribe();
            appState.remove();
        };
    }, [user]);
};
