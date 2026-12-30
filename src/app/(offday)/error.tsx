"use client";

import { useEffect } from "react";
import { pilotLog } from "@/lib/offday/pilot-track";

export default function OffdayError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => {
    pilotLog("client_error", {
      step: "error_boundary",
      payload: { message: String(error.message || "render").slice(0, 240) },
    });
  }, [error]);
  return (
    <div className="od-phone" style={{ padding: 24 }}>
      <p>Something went wrong. Please reopen the link.</p>
      <button type="button" onClick={reset}>
        Try again
      </button>
    </div>
  );
}
