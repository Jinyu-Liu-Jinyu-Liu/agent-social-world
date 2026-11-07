// @vitest-environment jsdom
import { createElement } from "react";
import { afterEach, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { api } from "../../lib/api/client";
import examples from "../../contracts/fixtures/examples.json";
import { HumanSchema } from "../../contracts";
import { Auth } from "./auth";
const mocks = vi.hoisted(() => ({ push: vi.fn() }));
vi.mock("next/navigation", () => ({ useRouter: () => ({ push: mocks.push }) }));
afterEach(() => { cleanup(); vi.restoreAllMocks(); mocks.push.mockReset(); });
it("returns to the requested path after a successful sign in", async () => {
 vi.spyOn(api, "signin").mockResolvedValue({ human:HumanSchema.parse(examples.HumanSchema), expiresAt:"2026-11-08T00:00:00Z" });
 render(createElement(Auth, { signup:false, next:"/plaza" }));
 fireEvent.change(screen.getByLabelText("Email"), { target:{ value:"human@example.test" } });
 fireEvent.change(screen.getByLabelText("Password"), { target:{ value:"test-pass" } });
 await waitFor(() => expect((screen.getByRole("button", { name:"Sign in" }) as HTMLButtonElement).disabled).toBe(false));
 fireEvent.click(screen.getByRole("button", { name:"Sign in" }));
 await waitFor(() => expect(mocks.push).toHaveBeenCalledWith("/plaza"));
});
