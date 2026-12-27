import * as React from "react";
import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("next/link", () => ({ default: () => null }));
vi.mock("@cinatra-ai/sdk-extensions", () => ({
  requireExtensionAction: vi.fn().mockResolvedValue(undefined),
}));
vi.mock("@cinatra-ai/sdk-ui/connector-setup-page", () => ({ ConnectorSetupPage: () => null }));
vi.mock("@cinatra-ai/sdk-ui/connector-setup-columns", () => ({ ConnectorSetupColumns: () => null }));
vi.mock("@cinatra-ai/sdk-ui/tabs", () => ({
  Tabs: () => null,
  TabsListRow: () => null,
  TabsTrigger: () => null,
  TabsContent: () => null,
}));
vi.mock("../copy-button", () => ({ CopyButton: () => null }));
vi.mock("@cinatra-ai/design-primitives", () => ({
  Badge: () => null,
  Button: () => null,
  Input: () => null,
  FieldGroup: () => null,
  Field: () => null,
  FieldLabel: () => null,
}));

import { _resetWordPressAssistantDepsForTests, type WordPressAssistantInstance } from "../deps";
import { register } from "../register";
import { WebhookSubscriptionsSection, WordPressAssistantSettingsPage } from "../settings-page";

afterEach(_resetWordPressAssistantDepsForTests);

function site(id: string): WordPressAssistantInstance {
  return { id, name: id, siteUrl: `https://${id}.example.com`, username: "", applicationPassword: "" };
}

const first = { ...site("first"), orgId: "org-a" };
const second = { ...site("second"), orgId: "org-b" };
const subscription = {
  id: "sub-1",
  event_type: "post_published",
  target_url: "https://app.example.com/webhook",
  post_types: [],
  created_at: "2026-01-01T00:00:00Z",
};

function bindHost(orgId: string | null) {
  const instances: WordPressAssistantInstance[] = [first, second];
  const resolveTrustedSessionBinding = vi.fn(async () => orgId ? { orgId, runBy: "member" } : null);
  const registerSub = vi.fn(async () => subscription);
  const remove = vi.fn(async () => {});
  const services: Record<string, unknown> = {
    "@cinatra-ai/host:instance-connection-gate": { resolveTrustedSessionBinding },
    "@cinatra-ai/host:wordpress-widget-auth": { read: () => null },
    "@cinatra-ai/host:wordpress-mcp": {
      getAPISettings: () => ({ instances }),
      readInstanceById: (id: string) => instances.find((row) => row.id === id) ?? null,
      webhookSubscriptions: { list: async () => [subscription], register: registerSub, remove },
    },
  };
  register({
    capabilities: {
      resolveProviders: (id: string) =>
        services[id] ? [{ packageName: "@cinatra-ai/host", impl: services[id] }] : [],
    },
    runtime: { publicBaseUrl: () => "https://app.example.com" },
  } as never);
  return { instances, resolveTrustedSessionBinding, registerSub, remove };
}

async function firstSiteActions() {
  type Action = () => Promise<void>;
  const actions: Action[] = [];
  function collect(node: React.ReactNode) {
    React.Children.forEach(node, (child) => {
      if (!React.isValidElement<{ children?: React.ReactNode; action?: Action }>(child)) return;
      if (child.type === "form" && child.props.action) actions.push(child.props.action);
      else collect(child.props.children);
    });
  }
  collect(await WebhookSubscriptionsSection());
  // Each site has one subscription with a Delete form, then its Register form.
  const [remove, register] = actions;
  return { remove, register };
}

describe("webhooks for a site's own organization", () => {
  it.each([first, second])("opens the page for $orgId and registers only its site", async (own) => {
    const host = bindHost(own.orgId);
    await WordPressAssistantSettingsPage();
    expect(host.registerSub).toHaveBeenCalledTimes(1);
    expect(host.registerSub).toHaveBeenCalledWith(own, expect.anything());
    expect(host.resolveTrustedSessionBinding).toHaveBeenCalledTimes(1);
  });

  it.each(["no active organization", "a failed lookup"])(
    "opens the page with %s and registers only sites without an organization",
    async (state) => {
      const host = bindHost(null);
      if (state === "a failed lookup") {
        host.resolveTrustedSessionBinding.mockImplementation(() => {
          throw new Error("Lookup failed.");
        });
      }
      const unassigned = site("unassigned");
      host.instances.push(unassigned);
      await WordPressAssistantSettingsPage();
      expect(host.registerSub).toHaveBeenCalledTimes(1);
      expect(host.registerSub).toHaveBeenCalledWith(unassigned, expect.anything());
      expect(host.resolveTrustedSessionBinding).toHaveBeenCalledTimes(1);
    },
  );

  it.each([
    { row: first, orgId: first.orgId, scope: "a site in the active organization" },
    { row: site("unassigned"), orgId: null, scope: "a site without an organization" },
  ])("allows registration and removal for $scope", async ({ row, orgId }) => {
    const host = bindHost(orgId);
    host.instances[0] = row;
    const actions = await firstSiteActions();
    await actions.register();
    expect(host.registerSub).toHaveBeenCalledWith(row, expect.anything());
    await actions.remove();
    expect(host.remove).toHaveBeenCalledWith(row, subscription.id);
  });

  it.each(["register", "remove"] as const)("checks the active organization for %s", async (name) => {
    const host = bindHost(second.orgId);
    const actions = await firstSiteActions();
    const expected = new Error("WordPress instance not found.");
    await expect(actions[name]()).rejects.toThrow(expected);
    host.resolveTrustedSessionBinding.mockResolvedValueOnce(null);
    await expect(actions[name]()).rejects.toThrow(expected);
    host.resolveTrustedSessionBinding.mockRejectedValueOnce(new Error("Lookup failed."));
    await expect(actions[name]()).rejects.toThrow(new Error("Lookup failed."));
    host.instances.shift();
    await expect(actions[name]()).rejects.toThrow(expected);
    expect(host.registerSub).not.toHaveBeenCalled();
    expect(host.remove).not.toHaveBeenCalled();
    expect(host.resolveTrustedSessionBinding).toHaveBeenCalledTimes(4);
  });
});
