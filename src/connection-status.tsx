"use client";

// The Setup page's "Connection status" card (app-connectors.html §II, right
// column). The SDK's presentational `ConnectionStatusCard` draws the chrome
// (heading, status badge, full-width Check); this wrapper owns the live Check
// transition.
//
// The connector's connection signal is whether the widget credentials (the API
// key + webhook secret the WordPress plugin pastes) have been generated. The
// page seeds the card from that read, and Check re-runs the same read through
// the page's server action: the badge shows "Checking…" while it runs, then
// Connected or Disconnected. A failed read shows "Status not known".

import { useCallback, useState } from "react";
import { RefreshCwIcon } from "lucide-react";
import { Button } from "@cinatra-ai/design-primitives";
import { ConnectionStatusCard } from "@cinatra-ai/sdk-ui/connection-status-card";
import type { ConnectionStatus } from "@cinatra-ai/sdk-ui/connection-status-badge";

export type ConnectionReading = { connected: boolean | null };

function connectionStatus(connected: boolean | null): ConnectionStatus | null {
  if (connected === null) return null;
  return connected ? "connected" : "disconnected";
}

export function WordPressAssistantConnectionStatus({
  initialConnected,
  recheck,
}: {
  initialConnected: boolean | null;
  recheck: () => Promise<ConnectionReading>;
}) {
  const [status, setStatus] = useState<ConnectionStatus | null>(
    connectionStatus(initialConnected),
  );
  const pending = status === "checking";

  const check = useCallback(async () => {
    setStatus("checking");
    try {
      setStatus(connectionStatus((await recheck()).connected));
    } catch {
      setStatus(null);
    }
  }, [recheck]);

  return (
    <ConnectionStatusCard
      data-testid="connector-status-probe-card"
      status={status}
      action={
        <Button
          type="button"
          variant="outline"
          onClick={() => void check()}
          disabled={pending}
          aria-disabled={pending}
        >
          <RefreshCwIcon />
          Check
        </Button>
      }
    />
  );
}
