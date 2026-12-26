// Dispatch-route entry — mounted by the dynamic /connectors catch-all via
// src/lib/connector-setup-pages.ts.
//
// The page draws its own two columns: the settings page (header, tabs and
// their content) on the left, and the "Connection status" card on the right
// (app-connectors.html §II). Both columns share one credentials read.
import { ConnectorSetupColumns } from "@cinatra-ai/sdk-ui/connector-setup-columns";
import { requireExtensionAction } from "@cinatra-ai/sdk-extensions";
import { readWidgetCredentials, WordPressAssistantSettingsPage } from "./settings-page";
import {
  WordPressAssistantConnectionStatus,
  type ConnectionReading,
} from "./connection-status";

type ConnectorSetupPageProps = {
  packageId: string;
  slug: string;
  searchParams: Record<string, string | string[] | undefined>;
};

/** The card's Check: re-runs the same read for a caller with read access. */
export async function recheckConnectionAction(): Promise<ConnectionReading> {
  "use server";
  try {
    await requireExtensionAction("@cinatra-ai/wordpress-assistant-connector", "read");
  } catch {
    return { connected: false };
  }
  return { connected: Boolean(readWidgetCredentials().config) };
}

export default async function WordPressAssistantConnectorSetupPage(
  _props: ConnectorSetupPageProps,
) {
  let reading: ReturnType<typeof readWidgetCredentials> | undefined;
  const readOnce = () => (reading ??= readWidgetCredentials());
  const fields = await WordPressAssistantSettingsPage({ readCredentials: readOnce });
  const connected = Boolean(readOnce().config);
  return (
    <ConnectorSetupColumns
      conformanceId="connector-setup"
      fields={fields}
      aside={
        // Each page render resets the card and isolates pending checks.
        <WordPressAssistantConnectionStatus
          key={crypto.randomUUID()}
          initialConnected={connected}
          recheck={recheckConnectionAction}
        />
      }
    />
  );
}
