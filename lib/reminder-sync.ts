import { alarmDelivery, alarmsSupported, updateSnoozedAlarms } from "@/lib/alarms";
import { notificationDelivery } from "@/lib/notifications";
import { planReminders, type PlannedReminder, type ReminderSwitches } from "@/lib/reminder-plan";

// Makes the phone's scheduled reminders match the applications exactly.
//
//   applications ──► planReminders (lib/reminder-plan)   decides what, when and how
//                       │
//                       ├─ plan.alarms        ──► alarmDelivery        (lib/alarms)
//                       └─ plan.notifications ──► notificationDelivery (lib/notifications)
//
// Called on every Firebase change, and when a switch in Profile changes (lib/use-reminder-notifications). Nothing is ever edited in
// place: each adapter cancels its old schedule and sets the new one, so deleting an application,
// applying, or signing out (an empty list) all just work by rebuilding.

// Runs one sync at a time, so quick back-to-back data changes can't schedule duplicates
let queue: Promise<unknown> = Promise.resolve();

// Returns everything it scheduled, for the list behind the bell (lib/notification-log)
export const syncReminders = (applications: Application[], switches: ReminderSwitches): Promise<PlannedReminder[]> => {
    const sync = queue.then(async () => {
        const plan = planReminders(applications, { now: new Date(), alarmsSupported, switches });

        // Each adapter on its own, so one failing (e.g. a missing alarm sound) can't stop the other
        await alarmDelivery.replaceAll(plan.alarms).catch((error) => console.warn("Could not schedule alarms", error));
        await notificationDelivery
            .replaceAll(plan.notifications)
            .catch((error) => console.warn("Could not schedule reminders", error));
        await updateSnoozedAlarms(switches).catch((error) => console.warn("Could not update snoozed alarms", error));
        return [...plan.alarms, ...plan.notifications];
    });
    queue = sync;
    return sync;
};
