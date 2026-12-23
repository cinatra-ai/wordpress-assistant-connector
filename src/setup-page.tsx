// Dispatch-route entry — mounted by the dynamic /connectors catch-all via
// src/lib/connector-setup-pages.ts.
//
// The page draws its own two columns: the settings page (header, tabs and
// their content) on the left, and the "Connection status" card on the right
// (app-connectors.html §II). The card reads the widget credentials through the
// deps slot that `register(ctx)` binds to the host's widget-auth capability.
import { ConnectorSetupColumns } from "@cinatra-ai/sdk-ui/connector-setup-columns";
import { requireExtensionAction } from "@cinatra-ai/sdk-extensions";
import { WordPressAssistantSettingsPage } from "./settings-page";
import { getWordPressAssistantDeps } from "./deps";
import {
  WordPressAssistantConnectionStatus,
  type ConnectionReading,
} from "./connection-status";

type ConnectorSetupPageProps = {
  packageId: string;
  slug: string;
  searchParams: Record<string, string | string[] | undefined>;
};

/** Connected once the widget credentials are generated; a failed read is not connected. */
export function readConnection(): ConnectionReading {
  try {
    return { connected: Boolean(getWordPressAssistantDeps().readWidgetAuthConfig()) };
  } catch {
    return { connected: false };
  }
}

/** The card's Check: re-runs the same read for a caller with read access. */
export async function recheckConnectionAction(): Promise<ConnectionReading> {
  "use server";
  try {
    await requireExtensionAction("@cinatra-ai/wordpress-assistant-connector", "read");
  } catch {
    return { connected: false };
  }
  return readConnection();
}

export default async function WordPressAssistantConnectorSetupPage(
  _props: ConnectorSetupPageProps,
) {
  const fields = await WordPressAssistantSettingsPage();
  const { connected } = readConnection();
  return (
    <ConnectorSetupColumns
      conformanceId="connector-setup"
      fields={fields}
      aside={
        // The card seeds its state once; a new reading (Generate credentials
        // revalidates this route) starts it again.
        <WordPressAssistantConnectionStatus
          key={String(connected)}
          initialConnected={connected}
          recheck={recheckConnectionAction}
        />
      }
    />
  );
}
