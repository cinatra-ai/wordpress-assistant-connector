// The connector route adds a connection status card to the Setup tab.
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
    return { connected: null };
  }
  const { config, readFailed } = readWidgetCredentials();
  return { connected: readFailed ? null : Boolean(config) };
}

export default async function WordPressAssistantConnectorSetupPage(
  _props: ConnectorSetupPageProps,
) {
  return WordPressAssistantSettingsPage({
    statusCard: (connected) => (
      // A fresh key isolates pending checks across page renders.
      <WordPressAssistantConnectionStatus
        key={crypto.randomUUID()}
        initialConnected={connected}
        recheck={recheckConnectionAction}
      />
    ),
  });
}
