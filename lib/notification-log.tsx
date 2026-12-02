import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from "react";
import { AppState } from "react-native";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { dismissAlarm } from "@/lib/alarms";
import { useAuth } from "@/lib/auth-context";
import { dismissNotification } from "@/lib/notifications";
import type { PlannedReminder } from "@/lib/reminder-plan";

// The list behind the bell on Home: every notification and alarm that already came.
//
// They go off while the app is closed, so the app can't write one down at that moment. Instead each
// sync (lib/use-reminder-notifications) writes down what it scheduled, and an entry whose time has
// passed has come. Kept on this phone, since each phone schedules its own

export type LoggedNotification = {
    // The reminder's id in lib/reminder-plan. The same one can come again at a new date, after its
    // deadline is edited, so an entry is told apart by id and date together (see keyOf)
    id: string;
    applicationId: string;
    // An ISO string in UTC, so comparing two as text compares the times
    date: ISODateString;
    title: string;
    body: string;
};

type Log = {
    // Whose list it is; another account signing in starts with an empty one
    uid: string | null;
    // Everything up to here has been seen in the list
    seenAt: ISODateString;
    // Both the ones that came and the ones still to come
    items: LoggedNotification[];
};

const STORAGE_KEY = "notification-log";
const KEEP_DAYS = 30;
// The longest time setTimeout can wait, about 24 days
const MAX_TIMEOUT = 2 ** 31 - 1;

export const keyOf = (item: LoggedNotification) => `${item.id}@${item.date}`;

// The list after a sync: the ones that came in the last KEEP_DAYS stay as they are, and the ones
// still to come are replaced by the new plan. So a reminder that was cancelled (applied, deleted,
// turned off in Profile) never shows up, and one the user deleted never comes back
export const mergeLog = (items: LoggedNotification[], planned: PlannedReminder[], now: Date): LoggedNotification[] => {
    const oldest = new Date(now.getTime() - KEEP_DAYS * 24 * 60 * 60_000).toISOString();
    const next = planned.map(({ id, applicationId, date, title, body }) => ({ id, applicationId, date: date.toISOString(), title, body }));
    const plannedKeys = new Set(next.map(keyOf));
    // One that came while the sync was still running is in both lists
    const came = items.filter((item) => item.date <= now.toISOString() && item.date > oldest && !plannedKeys.has(keyOf(item)));
    return [...came, ...next];
};

type NotificationLogState = {
    // The ones that came, newest first
    items: LoggedNotification[];
    // Some came since the list was last open
    hasUnseen: boolean;
    // True until the saved list is read
    loading: boolean;
    // Writes down what a sync scheduled; without a uid (signed out) there's nothing left to come
    record: (uid: string | undefined, planned: PlannedReminder[]) => void;
    // Deletes one from the list, and from the phone's own notifications if it's still there
    remove: (item: LoggedNotification) => void;
    markSeen: () => void;
};

const NotificationLogContext = createContext<NotificationLogState | null>(null);

export const NotificationLogProvider = ({ children }: { children: ReactNode }) => {
    const { user } = useAuth();
    const [log, setLog] = useState<Log | null>(null);
    const [now, setNow] = useState(() => new Date().toISOString());

    useEffect(() => {
        const empty: Log = { uid: null, seenAt: new Date().toISOString(), items: [] };
        AsyncStorage.getItem(STORAGE_KEY)
            .then((saved) => setLog(saved ? JSON.parse(saved) : empty))
            .catch(() => setLog(empty));
    }, []);

    useEffect(() => {
        if (!log) return;
        AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(log)).catch((error) => console.warn("Could not save the notification list", error));
    }, [log]);

    // Moves `now` on when the next one comes, so it appears while the app is open
    useEffect(() => {
        const next = log?.items.map((item) => item.date).filter((date) => date > now).sort()[0];
        if (!next) return;
        const wait = Math.max(0, new Date(next).getTime() - Date.now());
        const timer = setTimeout(() => setNow(new Date().toISOString()), Math.min(wait + 100, MAX_TIMEOUT));
        return () => clearTimeout(timer);
    }, [log, now]);

    // Timers stop while the app is in the background
    useEffect(() => {
        const appState = AppState.addEventListener("change", (state) => state === "active" && setNow(new Date().toISOString()));
        return () => appState.remove();
    }, []);

    // Stable, as the sync effect depends on it
    const record = useCallback((uid: string | undefined, planned: PlannedReminder[]) => {
        const time = new Date();
        setNow(time.toISOString());
        setLog((current) => {
            if (!current) return current;
            if (uid && uid !== current.uid) return { uid, seenAt: time.toISOString(), items: mergeLog([], planned, time) };
            return { ...current, items: mergeLog(current.items, planned, time) };
        });
    }, []);

    const remove = (item: LoggedNotification) => {
        setLog((current) => current && { ...current, items: current.items.filter((other) => keyOf(other) !== keyOf(item)) });
        // It may be gone from the phone already, which is fine
        dismissNotification(item.id).catch(() => {});
        dismissAlarm(item.id).catch(() => {});
    };

    const items =
        user && log?.uid === user.uid
            ? log.items.filter((item) => item.date <= now).sort((a, b) => b.date.localeCompare(a.date))
            : [];

    return (
        <NotificationLogContext.Provider
            value={{
                items,
                hasUnseen: !!log && items.some((item) => item.date > log.seenAt),
                loading: !log,
                record,
                remove,
                // Up to `now`, not the real time: one that came this second may not be on screen yet
                markSeen: () => setLog((current) => current && { ...current, seenAt: now }),
            }}
        >
            {children}
        </NotificationLogContext.Provider>
    );
};

export const useNotificationLog = () => {
    const context = useContext(NotificationLogContext);
    if (!context) throw new Error("useNotificationLog must be used inside NotificationLogProvider");
    return context;
};
