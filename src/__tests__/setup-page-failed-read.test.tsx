// A failed widget-credentials read on page load: the setup page still renders and
// its status card shows Disconnected. The setup page, the settings page, the deps
// slot and `register(ctx)` are all real; only the host and UI packages are stubs.

import * as React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("next/link", () => ({
  default: ({ href, children }: { href: string; children?: React.ReactNode }) =>
    React.createElement("a", { href }, children),
}));
vi.mock("lucide-react", () => ({ RefreshCwIcon: () => null }));
vi.mock("@cinatra-ai/sdk-extensions", () => ({
  requireExtensionAction: vi.fn().mockResolvedValue(undefined),
}));
vi.mock("@cinatra-ai/sdk-ui/connector-setup-columns", () => ({
  ConnectorSetupColumns: ({ fields, aside }: { fields: React.ReactNode; aside: React.ReactNode }) =>
    React.createElement(React.Fragment, null, fields, aside),
}));
vi.mock("@cinatra-ai/sdk-ui/connection-status-card", () => ({
  ConnectionStatusCard: ({ status }: { status: string }) =>
    React.createElement("section", { "data-badge": status }),
}));
vi.mock("@cinatra-ai/sdk-ui/connector-setup-page", () => ({
  ConnectorSetupPage: ({ children }: { children?: React.ReactNode }) =>
    React.createElement("div", null, children),
}));
// Only the Setup panel is rendered: the other tabs hold async sections.
vi.mock("@cinatra-ai/sdk-ui/tabs", () => ({
  Tabs: ({ children }: { children?: React.ReactNode }) =>
    React.createElement(React.Fragment, null, children),
  TabsListRow: () => null,
  TabsTrigger: () => null,
  TabsContent: ({ value, children }: { value: string; children?: React.ReactNode }) =>
    value === "setup" ? React.createElement("div", null, children) : null,
}));

import { register } from "../register";
import WordPressAssistantConnectorSetupPage from "../setup-page";

const PROPS = { packageId: "@cinatra-ai/wordpress-assistant-connector", slug: "wordpress-assistant-connector", searchParams: {} };

/** A host whose MCP service answers and whose widget-auth service is `widgetAuth`. */
function bindHost(widgetAuth: { read: () => unknown } | null): void {
  register({
    capabilities: {
      resolveProviders: (capability: string) => {
        if (capability === "@cinatra-ai/host:wordpress-mcp") {
          return [{ impl: { getAPISettings: () => ({ instances: [] }) } }];
        }
        return widgetAuth ? [{ impl: widgetAuth }] : [];
      },
    },
    runtime: { publicBaseUrl: () => null },
  } as unknown as Parameters<typeof register>[0]);
}

async function renderPage(): Promise<string> {
  return renderToStaticMarkup(await WordPressAssistantConnectorSetupPage(PROPS));
}

describe("setup page with a failed credentials read", () => {
  it.each([
    [
      "the read throws",
      {
        read: () => {
          throw new Error("read failed");
        },
      },
    ],
    ["the widget-auth service is not registered", null],
  ])("loads and shows Disconnected when %s", async (_case, widgetAuth) => {
    bindHost(widgetAuth);
    const html = await renderPage();
    expect(html).toContain('data-badge="disconnected"');
    expect(html).toContain("The credentials could not be read.");
  });

  it("does not offer to generate over credentials it could not read", async () => {
    bindHost(null);
    const html = await renderPage();
    expect(html).not.toContain("No credentials generated yet");
    expect(html).not.toContain("Generate credentials");
  });

  it("still offers to generate when none exist", async () => {
    bindHost({ read: () => null });
    const html = await renderPage();
    expect(html).toContain('data-badge="disconnected"');
    expect(html).toContain("No credentials generated yet");
    expect(html).toContain("<form");
  });
});
