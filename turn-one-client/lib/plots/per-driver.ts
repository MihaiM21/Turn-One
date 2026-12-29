/** How many drivers are asked for at once: the API lets us make 60 requests a minute, for everybody together. */
const AT_ONCE = 4;
const RETRY_AFTER_MS = 1500;

/**
 * One answer for each driver, in their order. A driver the API fails on is asked for once more, and left out only
 * when it fails again or has no data. With nobody left the error of the last one is thrown.
 */
export async function perDriver<T>(drivers: readonly string[], ask: (driver: string) => Promise<T>, retryAfter = RETRY_AFTER_MS): Promise<T[]> {
  const answers: (T | undefined)[] = new Array(drivers.length);
  let problem: unknown;
  let next = 0;
  async function worker() {
    while (next < drivers.length) {
      const i = next++;
      try {
        answers[i] = await ask(drivers[i]).catch(async () => {
          await new Promise((resolve) => setTimeout(resolve, retryAfter));
          return ask(drivers[i]);
        });
      } catch (error) {
        problem = error;
      }
    }
  }
  await Promise.all(Array.from({ length: Math.min(AT_ONCE, drivers.length) }, worker));
  const got = answers.filter((a): a is T => a !== undefined);
  if (!got.length && problem) throw problem;
  return got;
}
