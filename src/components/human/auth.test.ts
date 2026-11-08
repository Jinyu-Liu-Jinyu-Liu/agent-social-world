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
 fireEvent.change(screen.getByLabelText(/Password/), { target:{ value:"test-pass" } });
 await waitFor(() => expect((screen.getByRole("button", { name:"Sign in" }) as HTMLButtonElement).disabled).toBe(false));
 fireEvent.click(screen.getByRole("button", { name:"Sign in" }));
 await waitFor(() => expect(mocks.push).toHaveBeenCalledWith("/plaza"));
});
it("shows the server password message for a short password", async () => {
 vi.stubGlobal("fetch", vi.fn().mockResolvedValueOnce(new Response(JSON.stringify({ cities: [{ label: "Durham, United States", country: "United States", timezone: "America/New_York", lat: 36, lng: -78.9 }] }))).mockResolvedValueOnce(new Response(JSON.stringify({ error: { code:"invalid_action", retryable:false, message:"Password must be at least 8 characters." } }), { status:400 })));
 render(createElement(Auth, { signup:true }));
 fireEvent.change(screen.getByLabelText("Email"), { target:{ value:"human@example.test" } });
 fireEvent.change(screen.getByLabelText(/Password/), { target:{ value:"secret" } });
 fireEvent.change(screen.getByLabelText(/Public name/), { target:{ value:"Person" } });
 fireEvent.change(screen.getByLabelText("City"), { target:{ value:"Durham" } });
 fireEvent.click(screen.getByRole("button", { name:"Find city" }));
 fireEvent.change(await screen.findByLabelText("Select a city"), { target:{ value:"0" } });
 fireEvent.click(screen.getByRole("checkbox", { name: /I am 18 or older/ }));
 await waitFor(() => expect((screen.getByRole("button", { name:"Sign up" }) as HTMLButtonElement).disabled).toBe(false));
 fireEvent.submit(screen.getByRole("button", { name:"Sign up" }).closest("form")!);
 expect((await screen.findByRole("alert")).textContent).toContain("Password must be at least 8 characters.");
 expect(screen.queryByText("Choose a legal action from the current scene.")).toBeNull();
 vi.unstubAllGlobals();
});
it("only renders the configured provider buttons", () => {
 const view = render(createElement(Auth, { signup:false }));
 expect(screen.queryByText(/Continue with/)).toBeNull();
 view.rerender(createElement(Auth, { signup:true, providers:["google", "github"] }));
 expect(screen.getByText("Continue with Google")).toBeTruthy();
 expect(screen.getByText("Continue with GitHub")).toBeTruthy();
 expect(screen.queryByText("Continue with Microsoft")).toBeNull();
});
it.each([["google", "Google"], ["github", "GitHub"], ["microsoft", "Microsoft"]])("explains the password account collision for %s", (provider, name) => {
 render(createElement(Auth, { signup:false, authError:`existing_password_${provider}` }));
 expect(screen.getByRole("alert").textContent).toBe(`An account with this email already exists. Sign in with your password, then connect ${name} in Settings.`);
});
it("switches sign-in and sign-up controls between English and Chinese", async () => {
 const { HumanLanguage } = await import("./language");
 const view = render(createElement(HumanLanguage, null, createElement(Auth, { signup:false })));
 fireEvent.click(screen.getByRole("button", { name:"中文" }));
 expect(screen.getByRole("heading", { name:"欢迎回家" })).toBeTruthy();
 expect(screen.getByLabelText("邮箱")).toBeTruthy();
 expect(screen.getByRole("button", { name:"登录" })).toBeTruthy();
 view.rerender(createElement(HumanLanguage, null, createElement(Auth, { signup:true })));
 expect(screen.getByRole("heading", { name:"创建你的小屋" })).toBeTruthy();
 expect(screen.getByLabelText("城市")).toBeTruthy();
 expect(screen.getByRole("button", { name:"查找城市" })).toBeTruthy();
 fireEvent.click(screen.getByRole("button", { name:"EN" }));
 expect(screen.getByRole("heading", { name:"Make your cottage" })).toBeTruthy();
 expect(screen.getByLabelText("City")).toBeTruthy();
 localStorage.removeItem("asw-human-language");
});
