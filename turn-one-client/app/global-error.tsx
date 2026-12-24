"use client";

import { useEffect } from "react";

/** When even the frame around every page fails. It stands alone: no fonts, styles or parts of ours to fail with it. */
export default function GlobalError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => console.error(error), [error]);
  const button = { border: 0, borderRadius: 6, padding: "14px 22px", font: "600 17px system-ui, sans-serif", color: "#fff", cursor: "pointer", textDecoration: "none" };
  return (
    <html lang="en" style={{ colorScheme: "dark", background: "#000" }}>
      <body style={{ margin: 0, minHeight: "100vh", display: "flex", flexDirection: "column", justifyContent: "center", padding: "0 7vw", background: "#000", color: "#d2d2d2", font: "18px/1.5 system-ui, sans-serif" }}>
        <title>Turn One didn’t load</title>
        <h1 style={{ margin: 0, color: "#ede8de", fontSize: "clamp(2.4rem, 7vw, 4.5rem)", lineHeight: 1 }}>Turn One didn’t load</h1>
        <p style={{ maxWidth: "50ch" }}>Something went wrong on our side. Your laps are safe: nothing here changes them.</p>
        <p style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
          <button type="button" onClick={reset} style={{ ...button, background: "#d40924" }}>
            Try again
          </button>
          {/* A full load: the app that would follow a link is what failed. */}
          <a href="/" style={{ ...button, background: "#262626" }}>
            Go to the start
          </a>
        </p>
      </body>
    </html>
  );
}
