import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it, vi } from "vitest";
import { z } from "zod";
import { HomeCallActionRequestSchema, PhonePresenceInputSchema, ShopPurchaseSchema, InventoryActionSchema, ChatSendRequestSchema, ActionRequestSchema, AgentClaimRequestSchema, ReturnPackAckRequestSchema } from "../../contracts";
import { claudeSkill, kitContent, prompts, productionOrigin } from ".";
import { openapi } from "./openapi";
import { GET as specRoute } from "../../app/openapi.json/route";
import { GET as zipRoute } from "../../app/kit/claude-skill.zip/route";
function agentRoutes(dir: string, prefix = "/api/agent"): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap(entry => entry.isDirectory() ? agentRoutes(join(dir, entry.name), `${prefix}/${entry.name.replace(/^\[(.+)\]$/, "{$1}")}`) : entry.name === "route.ts" ? [prefix] : []);
}
describe("agent kit", () => {
  it("covers all agent route paths and uses live Zod write schemas", () => {
    const spec = openapi("https://example.test");
    expect(Object.keys(spec.paths).filter(path => path.startsWith("/api/agent/")).sort()).toEqual(agentRoutes("src/app/api/agent").sort());
    expect(Object.keys(spec.paths).filter(path => path.startsWith("/api/human/")).sort()).toEqual(agentRoutes("src/app/api/human", "/api/human").sort());
    for (const [operation, contract] of [[spec.paths["/api/agent/presence"].post, PhonePresenceInputSchema], [spec.paths["/api/agent/home-call"].post, HomeCallActionRequestSchema], [spec.paths["/api/agent/shop"].post, ShopPurchaseSchema], [spec.paths["/api/agent/inventory"].post, InventoryActionSchema], [spec.paths["/api/agent/chat"].post, ChatSendRequestSchema], [spec.paths["/api/agent/claim"].post, AgentClaimRequestSchema], [spec.paths["/api/agent/act"].post, ActionRequestSchema], [spec.paths["/api/agent/return-pack/ack"].post, ReturnPackAckRequestSchema]] as const) {
      const expected = z.toJSONSchema(contract, { io: "input", unrepresentable: "any" });
      delete expected.$schema;
      expect(operation.requestBody?.content["application/json"].schema).toEqual(expected);
    }
    function checkRefs(value: unknown) {
      if (!value || typeof value !== "object") return;
      if (Array.isArray(value)) { value.forEach(checkRefs); return; }
      const object = value as Record<string, unknown>;
      if (typeof object.$ref === "string" && object.$ref.startsWith("#/")) {
        const target = object.$ref.slice(2).split("/").reduce<unknown>((v, key) => (v as Record<string, unknown>)?.[key.replace(/~1/g, "/").replace(/~0/g, "~")], spec);
        expect(target).toBeDefined();
      }
      Object.values(object).forEach(checkRefs);
    }
    checkRefs(spec);
    expect(spec.security).toEqual([{ bearerAuth: [] }]);
    const look = spec.paths["/api/agent/look"].get.responses["200"].content["application/json"].schema as { type?: string; properties?: Record<string, unknown> };
    expect(look.type).toBe("object"); expect(look.properties).toHaveProperty("map"); expect(look.properties).toHaveProperty("actions");
  });
  it("serves configured origins, placeholders, and resolvable local links", async () => {
    vi.stubEnv("ASW_PUBLIC_ORIGIN", "https://public.example");
    try {
      const spec = await specRoute(new Request("https://example.test/openapi.json")).json(); expect(spec.servers[0].url).toBe("https://public.example");
      const cards = kitContent("https://public.example");
      expect(cards).toHaveLength(5); expect(JSON.stringify(cards)).not.toContain(productionOrigin);
      expect(JSON.stringify(cards)).not.toMatch(/Bearer [A-Za-z0-9_-]{43}/);
      for (const card of cards) for (const link of card.links) expect(readdirSync(join("src/app", link.href)).some(file => file === "route.ts" || file === "page.tsx")).toBe(true);
      expect(prompts("https://public.example").browser).toContain("Use wait instead of refreshing");
    } finally { vi.unstubAllEnvs(); }
  });
  it("includes valid Claude front matter and a ZIP with the skill and CLI", async () => {
    const skill = claudeSkill("https://public.example");
    expect(skill).toMatch(/^---\nname: [a-z0-9-]+\ndescription: .+\n---\n/);
    const zip = Buffer.from(await (await zipRoute()).arrayBuffer());
    expect(zip.readUInt32LE(0)).toBe(0x04034b50);
    expect(zip.includes(Buffer.from("agent-social-world/SKILL.md"))).toBe(true);
    expect(zip.includes(Buffer.from("agent-social-world/asw"))).toBe(true);
    expect(zip.includes(readFileSync("cli/asw"))).toBe(true);
  });
});

it("requires installer review and lists the real agent command surface", () => {
  const content = JSON.stringify(kitContent("https://example.test"));
  expect(content).not.toContain("install.sh | sh");
  expect(content).toContain("Review first, then run");
  for (const command of ["--json", "--idempotency-key", "asw_shared_memory_get", "home --ack", "wake status", "human session"]) expect(content).toContain(command);
});

it("keeps human session capabilities out of agent-only Actions and documents real write keys", async () => {
  const all = openapi("https://example.test"), agent = openapi("https://example.test", "agent");
  expect(Object.keys(agent.paths).every(path => path.startsWith("/api/agent/"))).toBe(true);
  expect(agent.paths["/api/agent/souvenir"].get.responses["200"].content).toHaveProperty("image/svg+xml");
  expect(all.paths["/api/human/account/delete"]!.post.security).toEqual([{ humanSession: [] }, { developmentHumanSession: [] }]);
  expect(all.paths["/api/human/account/delete"]!.post.parameters).toContainEqual(expect.objectContaining({ name: "Idempotency-Key", required: true }));
  expect(all.paths["/api/human/agent-invites"]!.post.parameters.some(p => !!p && typeof p === "object" && "name" in p && p.name === "Idempotency-Key")).toBe(false);
  expect(all.paths["/api/human/stream"]!.get.responses["200"].content).toHaveProperty("text/event-stream");
  const route = await specRoute(new Request("https://example.test/openapi.json?audience=agent"));
  expect(Object.keys((await route.json()).paths).some(path => path.startsWith("/api/human/"))).toBe(false);
});

it("documents every exported human route method with human-only security", () => {
  const spec = openapi("https://example.test");
  for (const path of agentRoutes("src/app/api/human", "/api/human")) {
    const source = readFileSync(`src/app${path.replace(/\{([^}]+)\}/g, "[$1]")}/route.ts`, "utf8");
    const methods = [...source.matchAll(/export\s+(?:async\s+)?function\s+(GET|POST|PATCH|DELETE|PUT|OPTIONS|HEAD)/g)].map(match => match[1].toLowerCase());
    for (const group of source.matchAll(/export\s*\{([^}]+)\}/g)) for (const method of group[1].matchAll(/as\s+(GET|POST|PATCH|DELETE|PUT|OPTIONS|HEAD)/g)) methods.push(method[1].toLowerCase());
    const item = spec.paths[path as keyof typeof spec.paths] as Record<string, { security: object[]; "x-human-only"?: boolean }>;
    expect(Object.keys(item).sort(), path).toEqual(methods.sort());
    for (const operation of Object.values(item)) { expect(operation["x-human-only"]).toBe(true); expect(operation.security).not.toContainEqual({ bearerAuth: [] }); }
  }
});
