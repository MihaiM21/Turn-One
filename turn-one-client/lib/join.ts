import { AUTH_INTENT_PATHS, currentAuthIntent, postAuthPath } from "@/lib/auth-utils";
import { getCurrentUser } from "@/lib/auth";
import { focusOf } from "@/lib/focus";
import { chosenLevel } from "@/lib/level";
import {
  BETA_INPUTS,
  BETA_PLATFORMS,
  BETA_SIMS,
  getMyBetaApplication,
  saveMyBetaApplication,
  type BetaApplicationInput,
} from "@/lib/simracing/api";

/**
 * What happens around an account: a driver says what they drive before they have one, confirms their email,
 * maybe days later, and signs in. The answers wait in this browser until then.
 */
const ANSWERS_KEY = "t1.betaAnswers";

export function keepBetaAnswers(answers: BetaApplicationInput): void {
  try {
    localStorage.setItem(ANSWERS_KEY, JSON.stringify(answers));
  } catch {
    // Storage is blocked: the beta page asks again after sign-in.
  }
}

/** The answers given before sign-up, or null when there are none we can use. */
export function keptBetaAnswers(): BetaApplicationInput | null {
  try {
    const saved = JSON.parse(localStorage.getItem(ANSWERS_KEY) ?? "null") as Partial<BetaApplicationInput> | null;
    const sims = BETA_SIMS.map((s) => s.value).filter((s) => saved?.sims?.includes(s));
    const platform = BETA_PLATFORMS.find((p) => p.value === saved?.platform)?.value;
    const input = BETA_INPUTS.find((i) => i.value === saved?.input)?.value;
    return sims.length && platform && input ? { sims, platform, input } : null;
  } catch {
    return null;
  }
}

export function forgetBetaAnswers(): void {
  try {
    localStorage.removeItem(ANSWERS_KEY);
  } catch {
    /* nothing to forget */
  }
}

/** Sends the kept answers. An application that is already there stays as it is. */
async function applyWithKeptAnswers(): Promise<boolean> {
  const answers = keptBetaAnswers();
  if (!answers) return false;
  try {
    if (!(await getMyBetaApplication())) await saveMyBetaApplication(answers);
    forgetBetaAnswers();
    return true;
  } catch {
    // Kept for the next time; the beta page is where they land, with the form.
    return true;
  }
}

/** Pages that can't wait for a question, such as approving a code that Turn One Link is showing. */
const URGENT = ["/link"];

/**
 * Where a driver goes after signing in. Sends their beta application on the way, and asks once how much they
 * want to see: a question about laps, so not to who comes for the races.
 */
export async function afterSignIn(search: string): Promise<string> {
  const params = new URLSearchParams(search);
  const applied = await applyWithKeptAnswers();
  const path = postAuthPath(params.get("next"), currentAuthIntent(params) ?? (applied ? "beta" : null));
  const isUrgent = URGENT.some((p) => path === p || path.startsWith(`${p}?`));
  if (chosenLevel() || isUrgent) return path;
  const isFan = await getCurrentUser().then((user) => focusOf(user) === "f1", () => false);
  return isFan ? path : `/auth/level?next=${encodeURIComponent(path)}`;
}

export const BETA_PATH = AUTH_INTENT_PATHS.beta;

/** Says what went wrong with an account in our words. The server's own messages pass through when they help. */
export function accountProblem(error: unknown, fallback: string): string {
  const message = error instanceof Error ? error.message : "";
  if (error instanceof TypeError || /unable to reach|failed to fetch|networkerror/i.test(message)) {
    return "We couldn’t reach our server. Try again in a few minutes.";
  }
  if (/user not found|invalid credentials/i.test(message)) return "That email and password don’t match an account.";
  if (/too many requests/i.test(message)) return "Too many tries. Wait a minute, then try again.";
  if (!message || /^(login|registration) failed$|^failed to/i.test(message)) return fallback;
  return message;
}
