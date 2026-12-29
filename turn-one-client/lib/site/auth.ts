/** Words on the sign-in and join pages. */

export const SIGN_IN = {
  meta: { title: "Sign in", description: "Sign in to Turn One to see your laps." },
  title: "Back on track",
  problem: "That didn’t work. Try again.",
};

export const JOIN_PAGE = {
  meta: { title: "Join the beta", description: "Make your Turn One account: record and read your own laps, or follow the races with F1 telemetry and plots." },
  title: "Take a seat",
  focus: "What brings you here? It sets what you see first. You can change it whenever you like.",
  drive: "Tell us what you drive. This is your application for the closed beta.",
  account: "Now your account. Your laps stay private until you share them.",
  accountOnly: "Your laps stay private until you share them.",
  accountF1: "Every race since 2025, with the telemetry. A plot costs one token, and you get 30 a month.",
  pickOne: "Pick at least one, or skip this.",
  problem: "The account wasn’t made. Try again.",
};

export const CHECK_EMAIL = {
  meta: { title: "Check your email", description: "One link away from your Turn One account." },
  title: "Check your email",
  text: "We sent you a link. Open it and your account is on. It works for 24 hours.",
  help: "Nothing there? Look in your spam. If the link got too old, sign in and we’ll send a new one.",
};

export const CONFIRM = {
  meta: { title: "Confirm your email", description: "Switching your Turn One account on." },
  checking: { title: "One moment", text: "We’re switching your account on." },
  done: { title: "You’re in", text: "Your email is confirmed. Sign in and it’s all yours." },
  failed: {
    title: "That link didn’t work",
    text: "It may have been used already, or it’s older than a day. Sign in: if your email still needs confirming, we’ll send a new link.",
  },
  unreachable: { title: "No answer", text: "We couldn’t reach our server. Open the link again in a few minutes." },
};

export const FORGOT = {
  meta: { title: "Lost your password", description: "Get a link to set a new Turn One password." },
  title: "Lost your password?",
  text: "Tell us your email and we’ll send a link to set a new one.",
  sent: "If that address has an account, a link is on its way. It works for an hour.",
  problem: "The link wasn’t sent. Try again.",
};

export const RESET = {
  meta: { title: "New password", description: "Set a new Turn One password." },
  title: "New password",
  done: "Done. You can sign in with it now.",
  missing: "This page needs the link from the email. Ask for a new one.",
  problem: "The password wasn’t changed. The link may be older than an hour. Ask for a new one.",
};

export const LEVEL = {
  meta: { title: "How much do you want to see?", description: "Choose how much of a lap Turn One shows you." },
  title: "How much do you want to see?",
  text: "Pick a start. You can change it on any page, or open and close panels one by one. Every level is free for your own laps.",
  later: "Decide later",
};
