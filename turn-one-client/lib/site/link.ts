import type { Question } from "./shared";

/** Words on the Turn One Link page. What it records and leaves alone is checked against its own code by hand. */
export const LINK = {
  meta: {
    title: "Turn One Link: Records Every Lap in ACC, F1 25 and iRacing",
    description:
      "A small Windows app that sits next to your sim and writes down every lap: steering, pedals, speed, g, tyres, fuel. Free, in closed beta from January 2027.",
  },
  title: "It remembers every lap",
  text: "Turn One Link is a small Windows app that sits next to your sim and writes everything down. You drive, it does the rest.",
};

export const LINK_SETUP = {
  title: "Three steps to set up",
  rows: [
    { name: "Install", text: "Everything it needs comes with it, and it updates itself." },
    { name: "Pair", text: "Approve the code it shows on the website. Link never sees your password." },
    { name: "Drive", text: "Open your sim. Link finds it and starts recording. Every lap you finish is uploaded." },
  ],
};

export const LINK_SIMS_NOTE = "In F1 25, switch UDP telemetry on: port 20777, format 2025, or 2026 with the Season Pack.";

export const LINK_CHAPTERS = [
  {
    title: "What it writes down",
    rows: [
      { name: "Your hands and feet", text: "Steering, throttle, brake, clutch and gear" },
      { name: "The car", text: "Speed, rpm, fuel and g in three directions" },
      { name: "Where you were", text: "Position and heading on the track, and metres from the start line" },
      {
        name: "Tyres and brakes",
        text: "Tyre temperature and pressure. Brake temperature on ACC and F1 25, tyre compound and age on F1 25",
      },
      { name: "The charge", text: "Energy left and deploy mode on F1 25" },
      { name: "The session", text: "Car, track, lap and sector times, and your driver name in the game" },
      { name: "Its own crashes", text: "If Link breaks, it sends us the error. You can turn that off in its settings" },
    ],
  },
  {
    title: "What it leaves alone",
    rows: [
      { name: "The game", text: "It never writes to the game, its memory, its files or your setups" },
      { name: "The rest of your PC", text: "No screen, no microphone, no keys, no other apps" },
      { name: "Your privacy", text: "Sessions are yours alone until you make one public" },
      { name: "Your evening", text: "Quit it and it stops. Until then it waits in the tray" },
    ],
  },
  {
    title: "What you need",
    rows: [
      { name: "Windows 10 or 11", text: "Windows 10 from version 2004. For F1 25 on PS5 or Xbox, a Windows PC on the same network" },
      { name: "A Turn One account", text: "Free" },
      { name: "A connection", text: "About 40 KB a second while you’re on track. If it drops, laps wait on your PC" },
    ],
  },
];

export const LINK_QUESTIONS: Question[] = [
  {
    question: "It says “Waiting for data”, but I’m on track",
    answer:
      "Leave the menus: ACC, Assetto Corsa and iRacing only send data in a session. In F1 25, check that UDP telemetry is on and the port is 20777. If nothing arrives, restart Link.",
  },
  {
    question: "Windows warns me about the installer",
    answer: "SmartScreen warns about apps it hasn’t seen often. Choose More info, then Run anyway.",
  },
  {
    question: "Where are my laps?",
    answer: "A lap appears once you cross the line. Check that Link says Connected; if your network dropped, it sends them when it’s back.",
  },
  {
    question: "Does it cost frames?",
    answer: "It reads data the sim already publishes and puts nothing inside the game, so there is nothing for the game to wait for.",
  },
  {
    question: "Can I use it on Mac or Linux?",
    answer: "Not Link, because the sims’ telemetry only exists on Windows. The website works in any browser once your laps are there.",
  },
];
