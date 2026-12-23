// The setup page draws its own "Connection status" card in the right column,
// seeded from the widget credentials read through the deps slot, and its Check
// re-runs that read (checking, then connected or disconnected).

import * as React from "react";
import { act } from "react";
import { createRoot } from "react-dom/client";
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

// A DOM for the re-render case, set before react-dom loads. The file stays in the node
// environment: a DOM environment does not load the stubbed host packages standalone.
await vi.hoisted(async () => {
  const { JSDOM } = await import("jsdom");
  const { window } = new JSDOM("<!doctype html><body></body>");
  Object.assign(globalThis, { window, document: window.document });
});

vi.mock("server-only", () => ({}));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("lucide-react", () => ({ RefreshCwIcon: () => null }));
const requireExtensionAction = vi.fn();
vi.mock("@cinatra-ai/sdk-extensions", () => ({
  requireExtensionAction: (...args: unknown[]) => requireExtensionAction(...args),
}));
vi.mock("../settings-page", () => ({
  WordPressAssistantSettingsPage: async () =>
    React.createElement("div", { "data-slot": "settings-page" }, "settings"),
}));
vi.mock("@cinatra-ai/sdk-ui/connector-setup-columns", () => ({
  ConnectorSetupColumns: ({
    fields,
    aside,
    conformanceId,
  }: {
    fields: React.ReactNode;
    aside: React.ReactNode;
    conformanceId?: string;
  }) =>
    React.createElement(
      "div",
      { "data-conformance-id": conformanceId },
      React.createElement("div", { "data-column": "fields" }, fields),
      React.createElement("div", { "data-column": "aside" }, aside),
    ),
}));
vi.mock("@cinatra-ai/sdk-ui/connection-status-card", () => ({
  ConnectionStatusCard: ({
    status,
    label,
    action,
    heading = "Connection status",
  }: {
    status: string;
    label?: string;
    action?: React.ReactNode;
    heading?: string;
  }) =>
    React.createElement(
      "section",
      { "data-status": status },
      heading,
      React.createElement("span", { "data-badge": status }, label ?? status),
      action,
    ),
}));

let widgetAuth: () => unknown = () => null;
vi.mock("../deps", () => ({
  getWordPressAssistantDeps: () => ({ readWidgetAuthConfig: () => widgetAuth() }),
}));

import WordPressAssistantConnectorSetupPage, {
  recheckConnectionAction,
} from "../setup-page";
import { runConnectionCheck } from "../connection-status";

const PROPS = { packageId: "@cinatra-ai/wordpress-assistant-connector", slug: "wordpress-assistant-connector", searchParams: {} };
const CREDENTIALS = { apiKey: "k", webhookSecret: "s", generatedAt: "2026-01-01T00:00:00.000Z" };

async function renderPage(): Promise<string> {
  return renderToStaticMarkup(await WordPressAssistantConnectorSetupPage(PROPS));
}

describe("setup page connection status card", () => {
  beforeEach(() => {
    requireExtensionAction.mockReset();
    requireExtensionAction.mockResolvedValue(undefined);
    widgetAuth = () => null;
  });

  it("draws the settings page in the fields column and the card in the status column", async () => {
    widgetAuth = () => CREDENTIALS;
    const html = await renderPage();
    expect(html).toContain('data-conformance-id="connector-setup"');
    expect(html).toMatch(/data-column="fields"><div data-slot="settings-page">settings<\/div><\/div>/);
    expect(html).toMatch(/data-column="aside"><section data-status="connected">Connection status/);
    expect(html).toContain(">Check</button>");
  });

  it("shows Connected when the widget credentials are generated", async () => {
    widgetAuth = () => CREDENTIALS;
    expect(await renderPage()).toContain('data-badge="connected"');
  });

  it("shows Disconnected when no credentials are generated", async () => {
    widgetAuth = () => null;
    expect(await renderPage()).toContain('data-badge="disconnected"');
  });

  it("turns Connected when the page renders again with generated credentials", async () => {
    (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
    const container = document.createElement("div");
    const root = createRoot(container);
    const badge = () => container.querySelector("[data-badge]")?.getAttribute("data-badge");

    widgetAuth = () => null;
    const before = await WordPressAssistantConnectorSetupPage(PROPS);
    await act(async () => root.render(before));
    expect(badge()).toBe("disconnected");

    // Generate credentials revalidates this route: the page renders again into the same tree.
    widgetAuth = () => CREDENTIALS;
    const after = await WordPressAssistantConnectorSetupPage(PROPS);
    await act(async () => root.render(after));
    expect(badge()).toBe("connected");

    act(() => root.unmount());
  });

  it("Check reports checking, then the read's answer", async () => {
    const seen: string[] = [];
    widgetAuth = () => CREDENTIALS;
    await expect(runConnectionCheck(recheckConnectionAction, (s) => seen.push(s))).resolves.toBe("connected");
    widgetAuth = () => null;
    await expect(runConnectionCheck(recheckConnectionAction, (s) => seen.push(s))).resolves.toBe("disconnected");
    expect(seen).toEqual(["checking", "connected", "checking", "disconnected"]);
    expect(requireExtensionAction).toHaveBeenCalledWith("@cinatra-ai/wordpress-assistant-connector", "read");
  });

  it("Check reports disconnected when access is refused or the read throws", async () => {
    widgetAuth = () => CREDENTIALS;
    requireExtensionAction.mockRejectedValueOnce(new Error("refused"));
    await expect(recheckConnectionAction()).resolves.toEqual({ connected: false });
    await expect(
      runConnectionCheck(() => Promise.reject(new Error("offline")), () => {}),
    ).resolves.toBe("disconnected");
  });
});
