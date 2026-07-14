"use client";

import { useState } from "react";

export default function DemoRetryButton() {
  const [starting, setStarting] = useState(false);

  return (
    <form method="post" action="/demo/start?restart=1" onSubmit={() => setStarting(true)}>
      <button type="submit" disabled={starting}>
        {starting ? "Starting Demoâ€¦" : "Start Demo"}
      </button>
    </form>
  );
}
