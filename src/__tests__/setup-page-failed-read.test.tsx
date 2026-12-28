// Exercise both columns through the registered host providers.

import * as React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("next/link", () => ({
  default: ({ href, children }: { href: string; children?: React.ReactNode }) =>
    React.createElement("a", { href }, children),
}));
vi.mock("lucide-react", () => ({
  RefreshCwIcon: () => null,
  Check: () => null,
  Copy: () => null,
  OctagonXIcon: () => React.createElement("svg", { "data-icon": "octagon-x" }),
}));
const requireExtensionAction = vi.hoisted(() => vi.fn().mockResolvedValue(undefined));
vi.mock("@cinatra-ai/sdk-extensions", () => ({ requireExtensionAction }));
vi.mock("@cinatra-ai/sdk-ui/connector-setup-columns", () => ({
  ConnectorSetupColumns: ({ fields, aside }: { fields: React.ReactNode; aside: React.ReactNode }) =>
    React.createElement(React.Fragment, null, fields, aside),
}));
vi.mock("@cinatra-ai/sdk-ui/connection-status-card", () => ({
  ConnectionStatusCard: ({ status }: { status: string | null }) =>
    React.createElement("section", { "data-badge": status ?? "unknown" }, status ?? "Status not known"),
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
        if (capability === "@cinatra-ai/host:instance-connection-gate") {
          return [{ impl: { resolveTrustedSessionBinding: async () => null } }];
        }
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

/** The failed read as the page draws it: the shared error alert, at the top of the Setup tab. */
const FAILED_READ_ALERT =
  '<section class="flex flex-col gap-4"><div data-slot="alert" data-variant="destructive" role="alert">' +
  '<svg data-icon="octagon-x"></svg>' +
  '<div data-slot="alert-title">The credentials could not be read.</div>' +
  '<div data-slot="alert-description">Reload the page to try again.</div></div>';

describe("setup page credentials", () => {
  const credentials = { apiKey: "test-key", webhookSecret: "test-secret", generatedAt: "2026-01-01" };
  function failRead(): never {
    throw new Error("read failed");
  }

  it("uses the first failure for both columns even if a retry would succeed", async () => {
    const read = vi.fn(() => credentials).mockImplementationOnce(failRead);
    bindHost({ read });
    const html = await renderPage();
    expect(read).toHaveBeenCalledTimes(1);
    expect(html).toContain(FAILED_READ_ALERT);
    expect(html).not.toContain("Generate credentials");
    expect(html).not.toContain("<input");
    expect(html).not.toContain("<form");
    expect(html).toContain('data-badge="unknown">Status not known');
  });

  it("uses the first success for both columns even if a retry would fail", async () => {
    const read = vi.fn<() => typeof credentials>(failRead).mockReturnValueOnce(credentials);
    bindHost({ read });
    requireExtensionAction.mockClear();
    const html = await renderPage();
    expect(requireExtensionAction).toHaveBeenCalledTimes(1);
    expect(requireExtensionAction).toHaveBeenCalledWith(PROPS.packageId, "manage");
    expect(read).toHaveBeenCalledTimes(1);
    expect(html).toContain("Last generated");
    expect(html).toContain('value="test-key"');
    expect(html).toContain('value="test-secret"');
    expect(html).toContain("Regenerate credentials");
    expect(html).not.toContain('data-slot="alert"');
    expect(html).toContain('data-badge="connected"');
  });

  it("rejects before reading credentials when manage access is refused", async () => {
    const read = vi.fn(() => credentials);
    bindHost({ read });
    requireExtensionAction.mockClear().mockRejectedValueOnce(new Error("refused"));
    await expect(renderPage()).rejects.toThrow("refused");
    expect(requireExtensionAction).toHaveBeenCalledTimes(1);
    expect(requireExtensionAction).toHaveBeenCalledWith(PROPS.packageId, "manage");
    expect(read).not.toHaveBeenCalled();
  });

  it.each([
    ["the read throws", { read: failRead }],
    ["the widget-auth service is not registered", null],
  ])("loads and shows Status not known when %s", async (_case, widgetAuth) => {
    bindHost(widgetAuth);
    const html = await renderPage();
    expect(html).toContain('data-badge="unknown">Status not known');
    expect(html).toContain(FAILED_READ_ALERT);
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
    expect(html).not.toContain('data-slot="alert"');
    expect(html).toContain("<form");
  });
});
