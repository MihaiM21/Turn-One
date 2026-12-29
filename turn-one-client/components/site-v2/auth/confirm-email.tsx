"use client";

import { useEffect, useState } from "react";

import { useAuthIntent } from "@/hooks/use-auth-intent";
import { intentQuery } from "@/lib/auth-utils";
import { confirmEmail } from "@/lib/emailService";
import { CONFIRM } from "@/lib/site/auth";

import { GoLink } from "../ui";
import { AuthScene } from "./auth-scene";

type State = "checking" | "done" | "failed" | "unreachable";

/** A link works once, so it is used once: also when React runs an effect twice, as it does in development. */
const checks = new Map<string, Promise<State>>();
function check(token: string): Promise<State> {
  let result = checks.get(token);
  if (!result) {
    result = confirmEmail(token)
      .then((r): State => (r.success ? "done" : "failed"))
      .catch((error): State => {
        if (!(error instanceof TypeError)) return "failed";
        // The server never saw it: opening the link again is worth it.
        checks.delete(token);
        return "unreachable";
      });
    checks.set(token, result);
  }
  return result;
}

export function ConfirmEmail({ token }: { token: string }) {
  const [state, setState] = useState<State>(token ? "checking" : "failed");
  const intent = useAuthIntent();
  useEffect(() => {
    if (!token) return;
    let isGone = false;
    void check(token).then((result) => !isGone && setState(result));
    return () => {
      isGone = true;
    };
  }, [token]);

  const { title, text } = CONFIRM[state];
  return (
    <AuthScene show={state === "done" ? "drive" : "profile"} title={title} text={text}>
      {state === "done" || state === "failed" ? <GoLink href={`/auth/login${intentQuery(intent)}`}>Sign in</GoLink> : null}
    </AuthScene>
  );
}
