import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from "react";
import { AppState } from "react-native";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { ensureNotificationPermission, hasNotificationPermission } from "@/lib/notifications";
import type { DefaultReminder } from "@/lib/reminders";

// The choices in Profile → Settings. They're kept on this phone, like the phone's own notification
// permission, so another phone with the same account has its own.
//
// What the two switches do is decided in lib/reminder-plan; lib/use-reminder-notifications
// rebuilds the phone's schedule when one changes. Saved reminders are never touched
export type Settings = {
    notifications: boolean;
    alarms: boolean;
    // Picked for the user when a new application gets its deadline
    defaultReminder: DefaultReminder;
};

const DEFAULT_SETTINGS: Settings = { notifications: true, alarms: true, defaultReminder: "day" };

const STORAGE_KEY = "settings";

type SettingsState = {
    settings: Settings;
    // True until the saved settings are read; until then nothing should be scheduled
    loading: boolean;
    changeSettings: (changes: Partial<Settings>) => void;
    // Whether the phone lets this app show notifications; without it neither switch can work
    permitted: boolean;
    // Asks the user for that permission if the phone still allows asking; returns whether it's given
    askPermission: () => Promise<boolean>;
};

const SettingsContext = createContext<SettingsState | null>(null);

export const SettingsProvider = ({ children }: { children: ReactNode }) => {
    const [settings, setSettings] = useState<Settings | null>(null);
    const [permitted, setPermitted] = useState(false);

    useEffect(() => {
        AsyncStorage.getItem(STORAGE_KEY)
            .then((saved) => setSettings({ ...DEFAULT_SETTINGS, ...(saved && JSON.parse(saved)) }))
            .catch(() => setSettings(DEFAULT_SETTINGS));
    }, []);

    // Checked again whenever the app comes to the front, since it can be changed in the phone's settings
    useEffect(() => {
        const check = () => hasNotificationPermission().then(setPermitted);
        check();
        const appState = AppState.addEventListener("change", (state) => state === "active" && check());
        return () => appState.remove();
    }, []);

    const askPermission = useCallback(async () => {
        const granted = await ensureNotificationPermission();
        setPermitted(granted);
        return granted;
    }, []);

    const changeSettings = (changes: Partial<Settings>) => {
        if (!settings) return;
        const next = { ...settings, ...changes };
        setSettings(next);
        AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(next)).catch((error) => console.warn("Could not save the settings", error));
    };

    return (
        <SettingsContext.Provider
            value={{ settings: settings ?? DEFAULT_SETTINGS, loading: !settings, changeSettings, permitted, askPermission }}
        >
            {children}
        </SettingsContext.Provider>
    );
};

export const useSettings = () => {
    const context = useContext(SettingsContext);
    if (!context) throw new Error("useSettings must be used inside SettingsProvider");
    return context;
};
