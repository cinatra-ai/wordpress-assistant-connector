// The Setup tab shows the widget credentials and their connection status.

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
vi.mock("lucide-react", () => ({ RefreshCwIcon: () => null, Check: () => null, Copy: () => null, OctagonXIcon: () => null }));
const requireExtensionAction = vi.fn();
vi.mock("@cinatra-ai/sdk-extensions", () => ({
  requireExtensionAction: (...args: unknown[]) => requireExtensionAction(...args),
}));
vi.mock("next/link", () => ({ default: () => null }));
vi.mock("@cinatra-ai/sdk-ui/tabs", () => ({
  Tabs: ({ children }: React.PropsWithChildren) => <div>{children}</div>,
  TabsListRow: ({ children }: React.PropsWithChildren) => <nav>{children}</nav>,
  TabsTrigger: ({ children }: React.PropsWithChildren) => <span>{children}</span>,
  TabsContent: ({ value, className, children }: React.PropsWithChildren<{
    value: string;
    className: string;
  }>) => (
    <div data-tab={value} className={className}>
      {/* Skip the async server sections in the DOM test. */}
      {React.Children.map(children, (child) =>
        React.isValidElement(child) &&
        (child.type === WordPressMcpAdapterSection || child.type === WebhookSubscriptionsSection)
          ? null
          : child,
      )}
    </div>
  ),
}));
vi.mock("@cinatra-ai/sdk-ui/connector-setup-page", () => ({
  ConnectorSetupPage: ({ title, description, children }: React.PropsWithChildren<{
    title: string;
    description: string;
  }>) => (
    <main>
      <h1>{title}</h1>
      <p>{description}</p>
      {children}
    </main>
  ),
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
    status: string | null;
    label?: string;
    action?: React.ReactNode;
    heading?: string;
  }) =>
    React.createElement(
      "section",
      { "data-status": status },
      heading,
      React.createElement("span", { "data-badge": status ?? "unknown" },
        status === null ? "Status not known" : label ?? status,
      ),
      action,
    ),
}));

const widgetAuth = vi.fn();
vi.mock("../deps", () => ({
  getWordPressAssistantDeps: () => ({
    readWidgetAuthConfig: widgetAuth,
    resolveTrustedSessionBinding: async () => null,
    listInstances: () => [],
  }),
}));

import WordPressAssistantConnectorSetupPage from "../setup-page";
import { WordPressAssistantConnectionStatus } from "../connection-status";
import {
  metadata,
  WebhookSubscriptionsSection,
  WordPressAssistantSettingsPage,
  WordPressMcpAdapterSection,
} from "../settings-page";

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

  it("exports the WordPress Assistant page title", () => {
    expect(metadata.title).toBe("WordPress Assistant | Cinatra");
  });

  it.each([
    { config: CREDENTIALS, readFailed: false, connected: true, message: "Last generated" },
    { config: null, readFailed: true, connected: null, message: "The credentials could not be read" },
  ])("shares one injected read between fields and status when readFailed=$readFailed", async ({
    config, readFailed, connected, message,
  }) => {
    const readCredentials = vi.fn(() => ({ config, readFailed }));
    const statusCard = vi.fn((_connected: boolean | null) => null);
    const page = document.createElement("div");
    page.innerHTML = renderToStaticMarkup(await WordPressAssistantSettingsPage({ readCredentials, statusCard }));
    expect(readCredentials).toHaveBeenCalledTimes(1);
    expect(widgetAuth).not.toHaveBeenCalled();
    expect(statusCard).toHaveBeenCalledWith(connected);
    const fields = page.querySelector('[data-column="fields"]')!;
    expect(fields.textContent).toContain(message);
    if (readFailed) expect(fields.querySelector("button")).toBeNull();
  });

  it("places the fields and status below the header and tabs in Setup only", async () => {
    widgetAuth.mockReturnValue(CREDENTIALS);
    const page = document.createElement("div");
    page.innerHTML = await renderPage();
    const setup = page.querySelector('[data-tab="setup"]')!;
    expect(setup.className).toBe("mt-6 w-full");
    const columns = setup.querySelector(':scope > [data-conformance-id="connector-setup"]')!;
    const heading = page.querySelector("h1")!;
    const nav = page.querySelector("nav")!;
    expect(heading.textContent).toBe("WordPress Assistant");
    expect(page.querySelector("h1 + p")?.textContent).toBe("Connector setup");
    expect(nav.textContent).toContain("Setup");
    expect(heading.compareDocumentPosition(nav)).toBe(window.Node.DOCUMENT_POSITION_FOLLOWING);
    expect(nav.compareDocumentPosition(columns)).toBe(window.Node.DOCUMENT_POSITION_FOLLOWING);
    expect(columns.querySelector("h1, nav")).toBeNull();
    expect(columns.querySelector('[data-column="fields"] > section')?.textContent).toContain("Last generated");
    const aside = columns.querySelector('[data-column="aside"]')!;
    expect(aside.querySelector('[data-status="connected"]')?.textContent).toContain("Connection status");
    expect(aside.querySelector("button")?.textContent).toBe("Check");
    for (const tab of ["mcp", "webhooks", "help"]) {
      const panel = page.querySelector(`[data-tab="${tab}"]`)!;
      expect(panel.querySelector("[data-status], [data-column]")).toBeNull();
    }
  });

  it("keeps Setup narrow without a status card or columns by default", async () => {
    const page = document.createElement("div");
    page.innerHTML = renderToStaticMarkup(await WordPressAssistantSettingsPage());
    const setup = page.querySelector('[data-tab="setup"]')!;
    expect(setup.className).toBe("mt-6 w-full max-w-xl");
    expect(setup.querySelector(":scope > section")?.textContent).toContain("Generate credentials");
    expect(page.querySelector("[data-status], [data-column]")).toBeNull();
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

  it("recovers from Status not known on the next successful Check", async () => {
    const page = mountPage();
    widgetAuth.mockReturnValue(CREDENTIALS);
    await page.render();
    page.expectStatus("connected");

    widgetAuth.mockImplementationOnce(failRead);
    await page.click();
    page.expectStatus("unknown");
    await page.click();
    page.expectStatus("connected");
  });

  it("shows Status not known and re-enables Check when the action throws", async () => {
    const container = document.createElement("div");
    const root = createRoot(container);
    onTestFinished(async () => {
      await act(async () => root.unmount());
    });
    await act(async () => root.render(
      <WordPressAssistantConnectionStatus initialConnected recheck={failRead} />,
    ));
    const button = container.querySelector("button")!;
    await act(async () => button.click());
    expect(container.querySelector('[data-badge="unknown"]')?.textContent).toBe("Status not known");
    expect(button.disabled).toBe(false);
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
    page.expectStatus("unknown");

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

  it("shows Status not known and re-enables Check without reading when read access is refused", async () => {
    const page = mountPage();
    widgetAuth.mockReturnValue(CREDENTIALS);
    await page.render();
    page.expectStatus("connected");

    requireExtensionAction.mockRejectedValueOnce(new Error("refused"));
    await page.click();
    page.expectStatus("unknown");
    expect(widgetAuth).toHaveBeenCalledTimes(1);
  });
});
