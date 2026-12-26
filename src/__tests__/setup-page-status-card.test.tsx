// The setup page draws its own "Connection status" card in the right column,
// seeded from the widget credentials read through the deps slot, and its Check
// re-runs that read (checking, then connected or disconnected).

import * as React from "react";
import { act } from "react";
import { createRoot } from "react-dom/client";
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, onTestFinished, vi } from "vitest";

// A DOM for the re-render case, set before react-dom loads. The file stays in the node
// environment: a DOM environment does not load the stubbed host packages standalone.
await vi.hoisted(async () => {
  const { JSDOM } = await import("jsdom");
  const { window } = new JSDOM("<!doctype html><body></body>");
  Object.assign(globalThis, { window, document: window.document, IS_REACT_ACT_ENVIRONMENT: true });
});

vi.mock("server-only", () => ({}));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("lucide-react", () => ({ RefreshCwIcon: () => null }));
const requireExtensionAction = vi.fn();
vi.mock("@cinatra-ai/sdk-extensions", () => ({
  requireExtensionAction: (...args: unknown[]) => requireExtensionAction(...args),
}));
vi.mock("next/link", () => ({ default: () => null }));
vi.mock("@cinatra-ai/sdk-ui/tabs", () => ({
  Tabs: () => null, TabsListRow: () => null, TabsTrigger: () => null, TabsContent: () => null,
}));
vi.mock("@cinatra-ai/sdk-ui/connector-setup-page", () => ({
  ConnectorSetupPage: () =>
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

const widgetAuth = vi.fn();
vi.mock("../deps", () => ({
  getWordPressAssistantDeps: () => ({ readWidgetAuthConfig: widgetAuth, listInstances: () => [] }),
}));

import WordPressAssistantConnectorSetupPage from "../setup-page";

const PROPS = { packageId: "@cinatra-ai/wordpress-assistant-connector", slug: "wordpress-assistant-connector", searchParams: {} };
const CREDENTIALS = { apiKey: "k", webhookSecret: "s", generatedAt: "2026-01-01T00:00:00.000Z" };

async function renderPage(): Promise<string> {
  return renderToStaticMarkup(await WordPressAssistantConnectorSetupPage(PROPS));
}

function mountPage() {
  const container = document.createElement("div");
  const root = createRoot(container);
  onTestFinished(async () => {
    await act(async () => root.unmount());
  });
  const button = () => container.querySelector<HTMLButtonElement>('[data-column="aside"] button')!;
  return {
    render: async () => {
      const page = await WordPressAssistantConnectorSetupPage(PROPS);
      await act(async () => root.render(page));
    },
    click: async () => {
      const calls = requireExtensionAction.mock.calls.length;
      expect(button().textContent).toBe("Check");
      expect(button().disabled).toBe(false);
      await act(async () => {
        button().dispatchEvent(new window.MouseEvent("click", { bubbles: true }));
      });
      expect(requireExtensionAction).toHaveBeenCalledTimes(calls + 1);
      expect(requireExtensionAction).toHaveBeenLastCalledWith(PROPS.packageId, "read");
    },
    expectStatus(status: string) {
      expect(container.querySelector("[data-badge]")?.getAttribute("data-badge")).toBe(status);
      expect(button().disabled).toBe(status === "checking");
    },
  };
}

function holdReadGate() {
  let release!: () => void;
  const gate = new Promise<void>((resolve) => {
    release = resolve;
  });
  requireExtensionAction.mockReturnValueOnce(gate);
  return async () => {
    await act(async () => release());
  };
}

function failRead(): never {
  throw new Error("read failed");
}

describe("setup page connection status card", () => {
  beforeEach(() => {
    requireExtensionAction.mockReset();
    requireExtensionAction.mockResolvedValue(undefined);
    widgetAuth.mockReset().mockReturnValue(null);
  });

  it("draws the settings page in the fields column and the card in the status column", async () => {
    widgetAuth.mockReturnValue(CREDENTIALS);
    const html = await renderPage();
    expect(html).toContain('data-conformance-id="connector-setup"');
    expect(html).toMatch(/data-column="fields"><div data-slot="settings-page">settings<\/div><\/div>/);
    expect(html).toMatch(/data-column="aside"><section data-status="connected">Connection status/);
    expect(html).toContain(">Check</button>");
  });

  it("shows Connected when the widget credentials are generated", async () => {
    widgetAuth.mockReturnValue(CREDENTIALS);
    expect(await renderPage()).toContain('data-badge="connected"');
  });

  it("shows Disconnected when no credentials are generated", async () => {
    expect(await renderPage()).toContain('data-badge="disconnected"');
  });

  it("turns Connected when the page renders again with generated credentials", async () => {
    const page = mountPage();
    await page.render();
    page.expectStatus("disconnected");

    widgetAuth.mockReturnValue(CREDENTIALS);
    await page.render();
    page.expectStatus("connected");
  });

  it("resets a failed Check even when both page readings are Connected", async () => {
    const page = mountPage();
    widgetAuth.mockReturnValue(CREDENTIALS);
    await page.render();
    page.expectStatus("connected");

    widgetAuth.mockImplementationOnce(failRead);
    const release = holdReadGate();
    await page.click();
    page.expectStatus("checking");
    await release();
    page.expectStatus("disconnected");

    await page.render();
    page.expectStatus("connected");
    expect(widgetAuth).toHaveBeenCalledTimes(3);
  });

  it("ignores a pending Check that finishes after the next page render", async () => {
    const page = mountPage();
    widgetAuth.mockReturnValue(CREDENTIALS);
    await page.render();
    page.expectStatus("connected");
    const release = holdReadGate();
    await page.click();
    page.expectStatus("checking");

    await page.render();
    page.expectStatus("connected");
    widgetAuth.mockReturnValue(null);
    await release();
    expect(widgetAuth).toHaveBeenCalledTimes(3);
    page.expectStatus("connected");
  });

  it("disables Check while checking and reports fresh credentials or their absence", async () => {
    const page = mountPage();
    await page.render();
    page.expectStatus("disconnected");

    widgetAuth.mockReturnValue(CREDENTIALS);
    const release = holdReadGate();
    await page.click();
    page.expectStatus("checking");
    expect(widgetAuth).toHaveBeenCalledTimes(1);
    await release();
    page.expectStatus("connected");

    widgetAuth.mockReturnValue(null);
    const releaseAgain = holdReadGate();
    await page.click();
    page.expectStatus("checking");
    await releaseAgain();
    page.expectStatus("disconnected");
    expect(widgetAuth).toHaveBeenCalledTimes(3);
  });

  it("shows Disconnected and re-enables Check without reading when read access is refused", async () => {
    const page = mountPage();
    widgetAuth.mockReturnValue(CREDENTIALS);
    await page.render();
    page.expectStatus("connected");

    requireExtensionAction.mockRejectedValueOnce(new Error("refused"));
    await page.click();
    page.expectStatus("disconnected");
    expect(widgetAuth).toHaveBeenCalledTimes(1);
  });
});
