export const colors = {
    background: "#f4f5f2",
    foreground: "#081126",
    card: "#fff8e7",
    muted: "#f6eecf",
    mutedForeground: "rgba(0, 0, 0, 0.6)",
    primary: "#081126",
    accent: "#ea7a53",
    border: "rgba(0, 0, 0, 0.1)",
    success: "#16a34a",
    destructive: "#dc2626",
    subscription: "#8fd1bd",
    job: "#b8d4e3",
    university: "#e8def8",
    professor: "#b8e8d0",
    urgent: "#a8431c",
    // Behind white text on dark green, like "Due today" on the ringing alarm
    urgentStrong: "#b4532a",
    // Stronger versions of the type colors, for small dots and bars on the calendar
    jobStrong: "#3b78a8",
    universityStrong: "#7a55b8",
    professorStrong: "#2f8a5f",
    // From the "Pine" redesign: near-black text, its grays for
    // secondary text (inkMuted) and inactive items (inkSubtle), the light
    // hairline around white surfaces, and the off-white drawn on top of ink
    ink: "#16201b",
    inkMuted: "#5f6b64",
    inkSubtle: "#a2aba5",
    hairline: "#dfe3de",
    onInk: "#f4f5f2",
    // The dark green card on Home, and the text on it
    pine: "#1f3a2f",
    onPine: "#eef2ec",
    // Progress on the dark green card
    mint: "#9fd3b5",
    // The brighter green of switches and the AI icon, and the light green card behind that icon
    pineStrong: "#1f5c45",
    pineSoft: "#e7eddd",
} as const;

export const spacing = {
    0: 0,
    1: 4,
    2: 8,
    3: 12,
    4: 16,
    5: 20,
    6: 24,
    7: 28,
    8: 32,
    9: 36,
    10: 40,
    11: 44,
    12: 48,
    14: 56,
    16: 64,
    18: 72,
    20: 80,
    24: 96,
    30: 120,
} as const;

export const components = {
    tabBar: {
        height: 68,
        horizontalInset: 14,
        paddingHorizontal: 6,
        radius: spacing[7],
        iconFrame: spacing[7],
        iconSize: 22,
        itemPaddingVertical: spacing[2],
        addSize: 50,
    },
} as const;

export const theme = {
    colors,
    spacing,
    components,
} as const;