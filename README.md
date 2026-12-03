# NextStep

## Summary

NextStep is a mobile app for people who apply to many places at once. It keeps **job**,
**university** and **professor** (research position) applications in one tracker, and reminds you
about deadlines and follow-ups with notifications or ringing alarms.

Each type has its own stages and fields. A job moves from *Saved* to *Offer*, a university program
has a documents checklist, and a professor who hasn't replied gets a follow-up date 7 days after
your email.

It has two AI features:

- **Circular paste**: paste a job circular, program page or professor profile, and the AI fills in
  the form. You check it before saving.
- **Ask NextStep**: a chat with an AI agent that reads your saved applications, searches the web,
  and can add applications, notes, notifications and alarms when you ask.

The app is built with React Native and Expo, and stores its data in Firebase. It has no backend
server of its own: the agent runs on the phone and calls OpenAI or Claude with your own API key.
Circular paste also works without a key, through a free Gemini model (50 fills a day).

---

## Install the app (Android)

1. On your Android phone, download
   **[app-release.apk](https://github.com/mizanurasif/Subscription/releases/latest/download/app-release.apk)**
   (about 113 MB, needs Android 7.0 or newer).
2. Open the downloaded file. If Android asks, allow your browser or file manager to
   **install unknown apps**, then go back and tap **Install**.
3. Open **NextStep**, create an account, and allow notifications so reminders can reach you.

To turn on Ask NextStep, add your own OpenAI or Claude key in **Profile → AI**.

---

## Features

### Track three kinds of applications


| Type           | Stages                                                        | Extra fields                                   |
| -------------- | ------------------------------------------------------------- | ---------------------------------------------- |
| **Job**        | Saved → Applied → Interview → Offer / Rejected             | location, circular link                        |
| **University** | Preparing → Submitted → Under review → Admitted / Rejected | country, intake, documents checklist           |
| **Professor**  | Draft → Waiting → Follow up due → Replied / Declined       | email, email subject, research area, date sent |

- One add/edit form adapts its fields and labels to the type.
- A detail screen for each type shows a timeline, the deadline countdown, and type-specific
  sections.
- Change the stage with one tap from the detail screen.

### Stay on top of deadlines

- **Home**:
  - **Needs attention**: what became late in the last 10 days, such as a missed deadline, an
    interview that's over but not updated, or a professor to follow up with.
  - **This week**: the seven days from Monday, with a coloured dot for each application type that has
    something on that day. Tap a date to see its applications, and tap it again to go back to the
    whole week.
  - **Coming up**: the deadlines, interviews and follow-ups still ahead this week. Tap one to open it.
- **Applications**: search by role, company or professor, and filter by type.
- **Calendar**: deadlines by day, with one coloured dot per application type.

### Reminders and alarms

- Preset reminders that adapt to how far away the deadline is (1 week, 3 days, on the day, or
  1 hour), plus **custom reminder times**, with or without a deadline.
- Each reminder can be a **notification** or a **notification plus a loud alarm**. On Android,
  alarms ring full-screen with **Stop** and **Snooze**.
- Automatic notifications when a deadline passes, and a **follow-up nudge 7 days** after emailing a
  professor who hasn't replied.
- Reminders for applications that are no longer active (applied, rejected…) are silenced automatically.

### ✨ AI features


| Feature                                                                                                                                                                                                                                                                                               | Without a key                                             | With your own OpenAI or Claude key (Profile → AI) |
| ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------- | -------------------------------------------------- |
| **Fill from a circular**: paste a job circular, program page or professor profile; the AI fills in the type, title, organization, deadline (in your time zone), link, email, location and a short summary. Every value is checked against the original text, and you review everything before saving. | Free with Gemini,**50 fills per day**                     | Unlimited, on your key                             |
| **Ask NextStep**: a research agent that reads your saved applications ("Which of my jobs need React Native?") and searches the web for interview questions, professors' research, and admission deadlines, fees and test requirements. The answer streams in with its sources.                        | Off: the button is dimmed and explains where to add a key | On                                                 |

How these work is explained in **[AI_ARCHITECTURE.md](AI_ARCHITECTURE.md)**.

### Works offline

Adding, editing, deleting and changing stages work without a connection. Changes appear
instantly and sync when the phone is back online. Pending changes are kept in memory, so they're
lost if the app is fully closed before reconnecting. AI features need a connection.

---

## Tech stack


| Area            | Technology                                                                                                       |
| --------------- | ---------------------------------------------------------------------------------------------------------------- |
| App             | React Native 0.86, Expo SDK 57, Expo Router (file-based routing), TypeScript                                     |
| Styling         | NativeWind 5 (Tailwind CSS 4)                                                                                    |
| Auth            | Firebase Authentication (email + password)                                                                       |
| Main database   | Firebase Realtime Database (live sync, offline writes, per-user security rules)                                  |
| Notifications   | expo-notifications; react-native-notify-kit for Android alarms                                                   |
| AI (user's key) | OpenAI`gpt-6.1-terra` or Claude Opus 5.5, called from the phone with the official SDKs; key in expo-secure-store |
| AI (free)       | Gemini`gemini-3.8-flash` through Firebase AI Logic (Gemini Developer API, Spark plan), circular reading only     |

---

## Architecture

NextStep is one app with no backend server of its own. Everything in the "Phone" box below is code
in this repo; Firebase and the AI companies are called directly from the phone.

```mermaid
flowchart TB
    subgraph Phone["Phone (Expo app)"]
        Screens["Screens<br/>app/ and components/"]
        Store["Applications store<br/>lib/applications-store.tsx"]
        Rules["Stages, dates and status<br/>lib/status/, lib/stage-transition.ts"]
        Reminders["Reminders<br/>lib/reminder-plan.ts, lib/reminder-sync.ts"]
        Access["AI access<br/>lib/ai/access.tsx"]
        Circular["Circular paste<br/>lib/ai/circular.ts"]
        Agent["Agentic harness<br/>lib/ai/research/"]
        OS["Phone's notifications and alarms"]
    end

    subgraph Firebase["Firebase"]
        Auth["Authentication"]
        DB[("Realtime Database")]
        Logic["AI Logic"]
    end

    UserAI["OpenAI or Claude<br/>(user's own key)"]
    Gemini["Gemini (free)"]

    Screens -->|"sign in"| Auth
    Screens <-->|"read and change"| Store
    Screens --> Rules
    Store <-->|"live sync"| DB
    Store -->|"every change"| Reminders
    Rules --> Reminders
    Reminders --> OS

    Screens --> Access
    Access --> Circular
    Access --> Agent
    Agent <-->|"8 tools"| Store
    Agent --> UserAI
    Circular -->|"with a key"| UserAI
    Circular -->|"without a key"| Logic
    Logic --> Gemini
```

### How data flows

1. After sign-in, the applications store listens to the user's applications in Realtime Database
   and keeps the live list in memory. Every screen reads that one list.
2. A change (add, edit, new stage, delete) is written to the database. Firebase updates the local
   list at once, even offline, and sends the change when there is a connection.
3. The screens never work out on their own where an application stands. `lib/status` decides which
   date matters, so Home, Applications, Calendar, the detail screens and the reminders all agree.

### How reminders flow

The app doesn't have to be open when a reminder is due. It hands the phone a list of times in
advance, and the phone shows each one.

```mermaid
flowchart LR
    Change["Applications or<br/>Profile switches change"] --> Plan["Plan<br/>what, when and how"]
    Plan --> Sync["Sync<br/>replace the old schedule"]
    Sync --> Notif["Notification<br/>expo-notifications"]
    Sync --> Alarm["Full-screen alarm, Android<br/>react-native-notify-kit"]
    Sync --> Log["List behind the bell<br/>on Home"]
```

Each sync cancels the old schedule and sets a new one, so applying to a job, deleting it or signing
out also removes its reminders.

### How AI requests flow

`lib/ai/access.tsx` is the only place that knows the user's key and what it unlocks.


|                    | With an OpenAI or Claude key                              | Without a key                                        |
| ------------------ | --------------------------------------------------------- | ---------------------------------------------------- |
| **Circular paste** | phone → OpenAI or Claude                                 | phone → Firebase AI Logic → Gemini, 50 fills a day |
| **Ask NextStep**   | phone → OpenAI or Claude, in a loop with the app's tools | off                                                  |

The agent's tools use the same applications store as the screens. An application, note or alarm
added by the agent is therefore saved, shown and scheduled exactly like one added by hand.

### Where data is kept


| Data                                                    | Where                                                                                         |
| ------------------------------------------------------- | --------------------------------------------------------------------------------------------- |
| Profile, applications, count of free fills used today   | Realtime Database, under`users/{uid}`; the security rules let only that user read or write it |
| OpenAI or Claude key                                    | this phone only, encrypted with`expo-secure-store`, one per account                           |
| Sign-in session, Profile settings, list behind the bell | this phone only, in AsyncStorage                                                              |
| Ask NextStep chat                                       | memory only; it's gone when the chat screen closes                                            |

---

## How the research agent works

Ask NextStep is an **agent**: a model, a set of tools, and a loop (the *harness*) that runs on the
phone until the model has an answer.

```
question ──► the AI ──► "call list_applications({type: 'job'})"
                           │  the app answers with one line per application
             the AI ──► "call read_applications({ids: [...]})"
                           │  the app sends those circulars
             the AI ──► searches the web (run on the AI company's side)
             the AI ──► final answer with sources, streamed to the screen
```


| Part                | What it does                                                                                                 | Where (`lib/ai/research/`)           |
| ------------------- | ------------------------------------------------------------------------------------------------------------ | ------------------------------------ |
| **The rules**       | one system prompt: prefer official sources, search before stating facts, never guess, plain text for a phone | `instructions.ts`                    |
| **The tools**       | web search, run by the AI company, and the 8 tools below, run by the app | `application-tools.ts`, `application-writes.ts` |
| **The loop**        | call the AI → if it asks for a tool, run it and send the result back → repeat (at most 10 rounds)          | `research.ts`, `openai-adapter.ts`, `claude-adapter.ts` |
| **Around the loop** | picks the user's AI, the first message, status lines, sources, friendly errors                               | `research.ts`                        |
| **The chat**        | the screen keeps the chat and passes it back with the next question, so follow-ups work                      | `app/ask.tsx`                        |

### The 8 tools

| Tool | Kind | What it does |
|---|---|---|
| `list_applications` | read | lists all applications, or one type, one line each |
| `search_applications` | read | finds applications that mention some words, in their details, notes or circular |
| `read_applications` | read | reads everything saved for up to 5 applications, including the full circular |
| `get_agenda` | read | what's coming up in the next 1 to 90 days, e.g. "what's due this week": deadlines, interviews, follow-ups, notifications and alarms |
| `create_application` | add | saves a new job, university or professor; refuses a duplicate or a deadline that has passed |
| `add_note` | add | adds text after an application's existing notes |
| `add_notification` | add | sets a notification for an application at an exact time |
| `add_alarm` | add | sets an alarm for an application at an exact time; a loud notification on phones that can't ring one |

The agent can't edit an application's details, change its stage, or delete anything. A wrong input
isn't saved: the tool returns an error, and the AI can correct it and try again.

## Security and privacy

- The user's API key is stored only on their phone, in encrypted storage (Android Keystore / iOS
  Keychain), one per account. It is never written to the database.
- The agent's tools only see the signed-in user's own applications. They can read and add, but never
  overwrite or delete. The agent is told to add something only when the user asks; it's then saved
  right away, without a confirmation step.
- Firebase rules: each user can only read and write their own data.
- Prompt-injection defenses: circulars, notes and web pages are treated as untrusted data,
  values read from a circular are checked against its text, and the user reviews the form before saving.

## Getting started

### Prerequisites

- Node.js 20+ and npm
- Android Studio with an emulator **or** an Android phone with USB/wireless debugging
  (macOS + Xcode for iOS)
- A Firebase project (Authentication with Email/Password enabled, and Realtime Database)

### 1. Install

```bash
npm install
```

### 2. Configure Firebase

Put your Firebase web config in `lib/firebase.ts` (it identifies the project and is not a secret;
the security rules protect the data). Deploy the rules in `database.rules.json`:

```bash
npx firebase deploy --only database
```

### 3. Turn on the free AI (optional)

Firebase console → **AI Logic** → **Get started** → choose the **Gemini Developer API**. This keeps
the project on the free Spark plan. Without it, "Fill from a circular" only works for users who
added their own key.

### 4. Run

Reminders, alarms and the key store use native modules that **Expo Go doesn't include**, so run a
development build:

```bash
npx expo prebuild --platform android   # after adding native libraries or changing app.json
npm run android                        # builds and installs the development build
npx expo start                         # later: start the dev server
```

Each user adds their own OpenAI or Claude key in **Profile → AI** to turn on Ask NextStep.

## Scripts


| Command                           | What it does                      |
| --------------------------------- | --------------------------------- |
| `npm run android` / `npm run ios` | build and run a development build |
| `npm start`                       | start the Expo dev server         |
| `npx tsc --noEmit`                | type-check the app                |
| `npm run lint`                    | lint                              |

---

## Project structure

```
app/                          Screens (Expo Router: every file is a route)
  (auth)/                     sign-in, sign-up
  (tabs)/                     Home, Applications, Calendar, Profile
  application/                new, [id] (detail), edit/[id]
  ask.tsx                     Ask NextStep (research agent chat)
  alarm.tsx                   full-screen ringing alarm (Android)
  onboarding.tsx
components/                   Form, cards, detail sections, AI key settings
lib/
  firebase.ts                 Firebase setup
  database.ts                 Realtime Database reads and writes
  applications-store.tsx      live applications list for the whole app
  applications.ts             stages, reminder presets, date helpers
  notifications.ts, alarms.ts reminders, deadline and follow-up notifications, alarms
  ai/
    access.tsx                the user's AI key (SecureStore) and what it unlocks
    providers.ts              OpenAI / Claude clients and error messages
    circular.ts               Fill from a circular: prompt, schema, grounding checks
    gemini.ts                 the free Gemini reader and its daily limit
    research/                 Ask NextStep: the agent loop, its tools and rules
database.rules.json           Firebase Realtime Database security rules
AI_ARCHITECTURE.md            how the AI features work
```

## Known limitations

- Ringing alarms are Android-only; iOS gets notifications.
- AI features need a connection.
- The free fill limit (50 a day) is counted in Realtime Database by the app. The rules cap the
  number, but a user who edits the database directly could reset their own count; Firebase App
  Check is the next step to protect the free quota.
- Only pasted text is supported for circulars, not images or PDFs yet.
- Each research question uses the user's own API credit (a few cents on `gpt-6.1-terra`; more on Claude Opus 5.5, or when it searches a lot).
