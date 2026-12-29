import { Download, LogIn, Gauge, Flag, type LucideIcon } from "lucide-react";

export interface SetupStep {
    icon: LucideIcon;
    title: string;
    description: string;
}

/** Shared by the public download page and the compact in-dashboard version. */
export const SETUP_STEPS: SetupStep[] = [
    {
        icon: Download,
        title: "Install Turn One Link",
        description:
            "Download the installer and run it. Windows SmartScreen may warn on first launch — choose More info → Run anyway.",
    },
    {
        icon: LogIn,
        title: "Sign in",
        description:
            "Click Sign in in Link. Your browser opens the Turn One website with a code: approve it there and Link is paired. There is no password in Link, and it stays signed in between sessions.",
    },
    {
        icon: Gauge,
        title: "Launch your sim",
        description:
            "Link detects ACC, Assetto Corsa, iRacing or EA SPORTS F1 25 automatically. For F1: switch UDP telemetry on, port 20777, format 2025 (or 2026 with the 2026 Season Pack).",
    },
    {
        icon: Flag,
        title: "Get on track",
        description:
            "Your live cockpit fills in immediately and every completed lap is saved to your session history for analysis.",
    },
];

export const REQUIREMENTS = [
    { label: "Operating system", value: "Windows 10 (build 19041) or Windows 11" },
    { label: "Game", value: "ACC, iRacing, or EA SPORTS F1 25, including the 2026 Season Pack (UDP telemetry on, port 20777, format 2025 or 2026). F1 25 and iRacing have early support; Assetto Corsa is experimental" },
    { label: "Connection", value: "Broadband — Link streams roughly 40 KB/s while you're on track" },
    { label: "Account", value: "A free Turn One account" },
];

export const PRIVACY_POINTS = {
    sends: [
        "Car physics: speed, RPM, gear, throttle, brake, clutch, steering, G-forces",
        "Session state: lap and sector times, track position, flags, fuel, tyre and brake data",
        "Session metadata: car model, track, your in-game driver name",
        "The Link version number, so we can tell you when an update is available",
    ],
    doesNot: [
        "Read or modify any game files, saves or setups",
        "Capture your screen, microphone, keystrokes or any other application",
        "Share your sessions with anyone — sessions are private until you mark them public",
        "Run in the background when you close it; quitting Link stops the stream immediately",
    ],
};

export const TROUBLESHOOTING = [
    {
        question: "Link says \"Waiting for data\" but I'm on track",
        answer:
            "Make sure your sim is running and sending telemetry. For ACC/AC/iRacing, the session must be active (not in menus). For F1 25, check that UDP telemetry is enabled in settings. If it still doesn't appear, restart Link.",
    },
    {
        question: "Windows SmartScreen blocked the installer",
        answer:
            "New installers take a while to build reputation with Microsoft. Click More info, then Run anyway. You can verify the download first by checking its SHA-256 against the checksum shown on this page.",
    },
    {
        question: "My laps aren't showing up in session history",
        answer:
            "Only completed laps are recorded — the lap you're on mid-session won't appear until you cross the line. Also check that Link still shows Connected; if your network dropped, it reconnects automatically but the in-progress lap may be lost.",
    },
    {
        question: "Can I use it with iRacing, Assetto Corsa or F1 25?",
        answer:
            "Yes. Turn One Link supports ACC, Assetto Corsa, iRacing, and EA SPORTS F1 25 (including the 2026 Season Pack) over UDP. F1 25 and iRacing have early support: still to be proven on real laps, so tell us if one looks wrong. Le Mans Ultimate and rFactor 2 are not yet supported — tell us if you want them next on Discord.",
    },
    {
        question: "Does it affect my frame rate?",
        answer:
            "No measurable impact. Link reads a block of shared memory that ACC already writes and sends it over a WebSocket; it does not hook into or inject anything into the game.",
    },
    {
        question: "I'm on Mac or Linux",
        answer:
            "Turn One Link is Windows-only because it depends on Windows shared memory. Everything else on Turn One — session analysis, the AI coach, leaderboards, overlays — works in any browser once your laps are uploaded.",
    },
];
