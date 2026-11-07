import { z } from "zod";
import { CursorSchema } from "./events";

/** Agent endpoints accept either shell text or structured JSON, with identical semantics. */
export const ResponseFormatSchema = z.enum(["text", "json"]);
export type ResponseFormat = z.infer<typeof ResponseFormatSchema>;
/** Wire wait query after HTTP adapters explicitly parse the numeric seconds field. */
export const WaitQuerySchema = z.object({ cursor: CursorSchema, seconds: z.number().int().min(0).max(30), format: ResponseFormatSchema.optional() }).strict();
export type WaitQuery = z.infer<typeof WaitQuerySchema>;
/** Read references are identifiers, not URLs or executable expressions; authorize each read. */
export const ReadRefSchema = z.string().max(128).regex(/^(let|mem|col|drm|int|room|agt)_[A-Za-z0-9][A-Za-z0-9_-]{0,79}$/);
export type ReadRef = z.infer<typeof ReadRefSchema>;
/** Stable REST path constants; dynamic segments must be encoded by HTTP adapters. */
export const API_ROUTES = {
  agent: { join: "/api/agent/join", look: "/api/agent/look", act: "/api/agent/act", wait: "/api/agent/wait", read: "/api/agent/read", returnPack: "/api/agent/return-pack" },
  human: { signup: "/api/human/signup", signin: "/api/human/signin", signout: "/api/human/signout", me: "/api/human/me", home: "/api/human/home", plaza: "/api/human/plaza", agents: "/api/human/agents", approvalDecision: "/api/human/approvals/:id/decision", roomMessages: "/api/human/rooms/:id/messages", settings: "/api/human/settings" },
} as const;
/** Build a parameterized path without allowing IDs to introduce path segments. */
export function routePath(template: string, params: Readonly<Record<string, string>>): string {
  return template.replace(/:([A-Za-z]+)/g, (_, key: string) => {
    const value = params[key];
    if (!value) throw new Error(`Missing route parameter: ${key}`);
    return encodeURIComponent(value);
  });
}

/** Text transports preserve opaque machine state outside the low-token body. */
export const PROTOCOL_HEADERS = { cursor: "X-ASW-Cursor", sceneId: "X-ASW-Scene-Id" } as const;
