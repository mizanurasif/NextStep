import dayjs, { type Dayjs } from "dayjs";
import type { ImageSourcePropType } from "react-native";
import { icons } from "@/constants/icons";
import { colors } from "@/constants/theme";
import { getStatus, type Phase, type StatusEvent } from "@/lib/status";

// `color` is the strong version, for the small dots and bars on Home and the calendar
export const TYPE_META: Record<ApplicationType, { label: string; chipClass: string; color: string; icon: ImageSourcePropType }> = {
    job: { label: "Job", chipClass: "bg-job", color: colors.jobStrong, icon: icons.briefcase },
    university: { label: "University", chipClass: "bg-university", color: colors.universityStrong, icon: icons.university },
    professor: { label: "Professor", chipClass: "bg-professor", color: colors.professorStrong, icon: icons.mail },
};

export const STAGE_META: Record<ApplicationStage, { label: string }> = {
    saved: { label: "Saved" },
    applied: { label: "Applied" },
    interview: { label: "Interview" },
    offer: { label: "Offer" },
    rejected: { label: "Rejected" },
    preparing: { label: "Preparing" },
    submitted: { label: "Submitted" },
    under_review: { label: "Under review" },
    admitted: { label: "Admitted" },
    draft: { label: "Draft" },
    sent: { label: "Waiting" },
    follow_up_due: { label: "Follow up due" },
    replied: { label: "Replied" },
    declined: { label: "Declined" },
};

// Stage order and the follow-up delay belong to stage changes; re-exported so existing imports keep working
export { FOLLOW_UP_DAYS, STAGES_BY_TYPE } from "@/lib/stage-transition";

// Reminder presets, fire times and labels live in lib/reminders

export type ApplicationFilter = "all" | ApplicationType;

export const APPLICATION_FILTERS: { key: ApplicationFilter; label: string }[] = [
    { key: "all", label: "All" },
    { key: "job", label: "Jobs" },
    { key: "university", label: "Universities" },
    { key: "professor", label: "Professors" },
];

// What each stage means (to do, waiting, closed…), which date matters, the stepper and the
// calendar dates all come from getStatus in lib/status, one module per type

// Morning from 6:00 AM, noon from 12:00 PM, afternoon from 4:00 PM,
// evening from 6:30 PM, night from 7:30 PM until 6:00 AM
export const getGreeting = (now: Dayjs) => {
    const minutes = now.hour() * 60 + now.minute();
    if (minutes < 6 * 60) return "Good night,";
    if (minutes < 12 * 60) return "Good morning,";
    if (minutes < 16 * 60) return "Good noon,";
    if (minutes < 18 * 60 + 30) return "Good afternoon,";
    if (minutes < 19 * 60 + 30) return "Good evening,";
    return "Good night,";
};

export const getInitials = (name: string) =>
    name
        .split(" ")
        .filter(Boolean)
        .slice(0, 2)
        .map((part) => part[0].toUpperCase())
        .join("");

// How far a date is from now, in either direction (`inPast` is true once it has passed):
//   a day or more -> whole days ("2" "days"), under a day -> "5h 20m", under an hour -> "45" "min"
export const getTimeDistance = (date: string, now: Dayjs) => {
    const target = dayjs(date);
    const minutes = Math.abs(target.diff(now, "minute"));
    const inPast = target.isBefore(now);

    if (minutes >= 1440) {
        const days = Math.floor(minutes / 1440);
        return { value: String(days), unit: days === 1 ? "day" : "days", inPast };
    }
    if (minutes >= 60) {
        const hours = Math.floor(minutes / 60);
        const rest = minutes % 60;
        return { value: rest ? `${hours}h ${rest}m` : `${hours}h`, unit: "", inPast };
    }
    // Never "0 min": the last minute still reads "1 min"
    return { value: String(Math.max(1, minutes)), unit: "min", inPast };
};

// "2 days", "5h 20m", "45 min"
export const formatTimeDistance = (date: string, now: Dayjs) => {
    const { value, unit } = getTimeDistance(date, now);
    return unit ? `${value} ${unit}` : value;
};

export const formatDaysAgo = (date: string, now: Dayjs) => {
    const days = now.startOf("day").diff(dayjs(date).startOf("day"), "day");
    if (days <= 0) return "today";
    if (days === 1) return "yesterday";
    return `${days} days ago`;
};

// "2 days left", "Today", "2 days ago". Counts calendar days, so tomorrow morning is "1 day left" even late tonight
export const formatDaysAway = (date: string, now: Dayjs) => {
    const days = dayjs(date).startOf("day").diff(now.startOf("day"), "day");
    if (days === 0) return "Today";
    const count = Math.abs(days);
    return `${count} ${count === 1 ? "day" : "days"} ${days > 0 ? "left" : "ago"}`;
};

// The date on a list card, shown right under the stage: "Nov 15" under Applied, "Follow up Nov 27"
// under Waiting, "Missed Nov 20" under Saved… A word the stage already says is left out.
// `missed` paints it red: the date passed before you did it. Which date it is comes from the status; this only words it
export const getCardDate = (application: Application, now: Dayjs): { label: string; missed: boolean } | null => {
    const key = getStatus(application, now).keyDate;
    if (!key) return null;

    const stageLabel = STAGE_META[application.stage].label;
    const day = (date: string) => dayjs(date).format("MMM D");
    const withWord = (word: string, date: string) => (word === stageLabel ? day(date) : `${word} ${day(date)}`);
    const isPast = (date: string) => !dayjs(date).isAfter(now);

    switch (key.kind) {
        case "interview":
            return { label: withWord("Interview", key.date), missed: false };
        case "applied":
            return { label: withWord("Applied", key.date), missed: false };
        case "submitted":
            return { label: withWord("Submitted", key.date), missed: false };
        case "replied":
            return key.date ? { label: withWord("Replied", key.date), missed: false } : null;
        case "follow_up":
            // The "Follow up due" stage already says it, so only its date is left to show
            if (application.stage === "follow_up_due") return key.date ? { label: day(key.date), missed: isPast(key.date) } : null;
            if (key.due) return { label: "Follow up", missed: true };
            return key.date ? { label: `Follow up ${day(key.date)}`, missed: false } : null;
        case "outcome":
            // The stage already says it
            return null;
        case "deadline":
            // A deadline that no longer matters (already applied…) isn't worth a line
            if (!key.live) return null;
            if (isPast(key.date)) return { label: `Missed ${day(key.date)}`, missed: true };
            return { label: day(key.date), missed: false };
    }
};

// 0 = something to act on ahead, 1 = nothing to act on, 2 = the date to act by has passed
const getSortGroup = (actionDate: string | null, now: Dayjs) => {
    if (!actionDate) return 1;
    return dayjs(actionDate).isAfter(now) ? 0 : 2;
};

// Sorted by the next date you have to act by (status.actionDate: a live deadline, an interview,
// a follow-up): upcoming ones first (soonest first), then items with nothing to act on
// (latest change first), then passed ones (the one that passed most recently first)
export const sortApplications = (applications: Application[], now: Dayjs) => {
    const actionDate = new Map(applications.map((a) => [a.id, getStatus(a, now).actionDate]));
    return [...applications].sort((a, b) => {
        const dateA = actionDate.get(a.id) ?? null;
        const dateB = actionDate.get(b.id) ?? null;
        const groupA = getSortGroup(dateA, now);
        const groupB = getSortGroup(dateB, now);
        if (groupA !== groupB) return groupA - groupB;
        if (groupA === 1) return dayjs(b.updatedAt).valueOf() - dayjs(a.updatedAt).valueOf();
        // Smallest distance from now first, whether the date is ahead or behind
        return Math.abs(dayjs(dateA).diff(now)) - Math.abs(dayjs(dateB).diff(now));
    });
};

// The groups on the Applications screen, by whose turn it is. `satisfies` makes a new phase without a group a type error
const GROUP_OF_PHASE = {
    to_do: "In progress", // not sent yet
    decide: "In progress", // got an offer, answer it
    waiting: "Waiting to hear",
    closed: "Finished",
} satisfies Record<Phase, string>;

const GROUP_TITLES = ["In progress", "Waiting to hear", "Finished"];

// Splits the list into its groups, keeping the order it's in. Groups with nothing in them are left out
export const groupApplications = (applications: Application[], now: Dayjs) =>
    GROUP_TITLES.map((title) => ({
        title,
        data: applications.filter((a) => GROUP_OF_PHASE[getStatus(a, now).phase] === title),
    })).filter((group) => group.data.length > 0);

// Matches the query against the name, organization, place, research area and stage
export const matchesSearch = (application: Application, query: string) => {
    const q = query.trim().toLowerCase();
    if (!q) return true;

    const fields = [application.title, application.organization, STAGE_META[application.stage].label];
    if (application.type === "job") fields.push(application.location ?? "");
    if (application.type === "university") fields.push(application.country ?? "");
    if (application.type === "professor") fields.push(application.researchArea ?? "", application.contactEmail);

    return fields.some((field) => field.toLowerCase().includes(q));
};

export const findApplication = (applications: Application[], id: string) => applications.find((a) => a.id === id);

// Professors whose email is about this university application
export const getLinkedProfessors = (applications: Application[], universityId: string) =>
    applications.filter((a): a is ProfessorApplication => a.type === "professor" && a.linkedApplicationId === universityId);

// "Machine Learning Lab · University of Alberta" → "Machine Learning Lab"
const shortOrg = (application: Application) => application.organization.split("·")[0].trim();

export type AttentionItem = {
    applicationId: string;
    type: ApplicationType;
    title: string;
    meta: string;
    // When it became late, or null when it's simply due now
    lateSince: ISODateString | null;
};

// How many days a late application stays in "Needs attention"
const ATTENTION_DAYS = 10;

// Applications that became late in the last ATTENTION_DAYS days: a deadline that passed before you applied (or answered an offer),
// an interview that's over but still at the interview stage, or a professor to follow up with.
// Which date matters comes from the status; "due now" comes first, then the most recently late
export const getNeedsAttention = (applications: Application[], now: Dayjs): AttentionItem[] => {
    const oldest = now.subtract(ATTENTION_DAYS, "day").startOf("day");
    const reason = (a: Application) => {
        const key = getStatus(a, now).keyDate;
        const isPast = !!key && "date" in key && !!key.date && !dayjs(key.date).isAfter(now);
        if (key?.kind === "follow_up" && key.due) return { words: "Follow up", lateSince: isPast ? key.date : null };
        if (key?.kind === "deadline" && key.live && isPast) {
            return { words: key.forOffer ? "Answer the offer" : "Deadline passed", lateSince: key.date };
        }
        if (key?.kind === "interview" && isPast) return { words: "Update after interview", lateSince: key.date };
        return null;
    };

    return applications
        .flatMap((a) => {
            const late = reason(a);
            if (!late || (late.lateSince && dayjs(late.lateSince).isBefore(oldest))) return [];
            return [{ applicationId: a.id, type: a.type, title: a.title, meta: `${late.words} · ${shortOrg(a)}`, lateSince: late.lateSince }];
        })
        .sort((a, b) => dayjs(b.lateSince ?? now).valueOf() - dayjs(a.lateSince ?? now).valueOf());
};

export type CalendarEvent = {
    id: string;
    applicationId: string;
    type: ApplicationType;
    kind: StatusEvent["kind"];
    date: ISODateString;
    title: string;
    meta: string;
};

// Every dated thing worth seeing on the calendar: live deadlines, interviews,
// emails sent to professors and their follow-ups. Which dates come from the status
// (status.events); this only words them
export const getCalendarEvents = (applications: Application[]): CalendarEvent[] => {
    const words = (a: Application, kind: StatusEvent["kind"]) => {
        switch (kind) {
            case "deadline":
                return { title: a.title, meta: `Deadline · ${a.organization}` };
            case "interview":
                return { title: "Interview", meta: `${a.title} · ${(a.type === "job" ? a.interviewMode : undefined) ?? a.organization}` };
            case "sent":
                return { title: `Emailed ${a.title}`, meta: `Professor · ${shortOrg(a)}` };
            case "follow_up":
                return { title: `Follow up: ${a.title}`, meta: `Professor · ${shortOrg(a)}` };
        }
    };

    const events = applications.flatMap((a) =>
        getStatus(a).events.map((event) => ({
            // "follow-up" (not follow_up) keeps the ids the calendar already used
            id: `${a.id}-${event.kind === "follow_up" ? "follow-up" : event.kind}`,
            applicationId: a.id,
            type: a.type,
            kind: event.kind,
            date: event.date,
            ...words(a, event.kind),
        })),
    );

    return events.sort((a, b) => dayjs(a.date).valueOf() - dayjs(b.date).valueOf());
};

// Groups events by day, keyed "YYYY-MM-DD"
export const groupEventsByDay = (events: CalendarEvent[]) =>
    events.reduce<Record<string, CalendarEvent[]>>((groups, event) => {
        const key = dayjs(event.date).format("YYYY-MM-DD");
        (groups[key] ??= []).push(event);
        return groups;
    }, {});

// The 7 days of the week `now` is in, Monday first
export const getWeekDays = (now: Dayjs) => {
    // day() is 0 on Sunday, so this is how many days ago Monday was (0 on Monday, 6 on Sunday)
    const monday = now.startOf("day").subtract((now.day() + 6) % 7, "day");
    return Array.from({ length: 7 }, (_, i) => monday.add(i, "day"));
};

// The days to draw for a month, Sunday first, with nulls padding the first week
export const getMonthGrid = (month: Dayjs) => {
    const start = month.startOf("month");
    const blanks: (Dayjs | null)[] = Array.from({ length: start.day() }, () => null);
    const days = Array.from({ length: start.daysInMonth() }, (_, i) => start.add(i, "day"));
    return [...blanks, ...days];
};

// Numbers for the profile tiles
export const getProfileStats = (applications: Application[]) => {
    const jobs = applications.filter((a): a is JobApplication => a.type === "job");
    // Past "to do" = the application or email went out
    const isSent = (a: Application) => getStatus(a).phase !== "to_do";
    const emailed = applications.filter((a): a is ProfessorApplication => a.type === "professor" && isSent(a));

    return {
        jobsApplied: jobs.filter(isSent).length,
        interviews: jobs.filter((a) => !!a.interviewAt).length,
        professorsReplied: emailed.filter((a) => a.stage === "replied").length,
        professorsEmailed: emailed.length,
    };
};
