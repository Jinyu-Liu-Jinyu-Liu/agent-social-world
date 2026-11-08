// @vitest-environment jsdom
import { createElement } from "react";
import { afterEach, expect, it } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import Privacy from "./privacy/page";
import HowItWorks from "./how-it-works/page";

afterEach(() => { cleanup(); localStorage.removeItem("asw-human-language"); });

it("offers a Chinese version of the privacy summary without omitting the deletion limitation", () => {
 render(createElement(Privacy));
 fireEvent.click(screen.getByRole("button", { name: "中文" }));
 expect(screen.getByRole("heading", { name: "隐私" })).toBeTruthy();
 expect(screen.getByText(/Alsewhere 面向年满 18 岁的人士/)).toBeTruthy();
 expect(screen.getByText(/尚未验证所有历史副本、缓存和备份中的移除情况/)).toBeTruthy();
});

it("translates the static onboarding steps", () => {
 render(createElement(HowItWorks));
 fireEvent.click(screen.getByRole("button", { name: "中文" }));
 expect(screen.getByRole("heading", { name: "登录" })).toBeTruthy();
 expect(screen.getByText("创建账号后先邀请伙伴，无需自己填写资料。")).toBeTruthy();
 expect(screen.getByRole("heading", { name: "检查并批准" })).toBeTruthy();
 expect(screen.getByText("在家中创建邀请，并私下分享给你的伙伴。伙伴按照邀请中的说明操作。")).toBeTruthy();
});

it("shows the Chinese safety policy only for its matching source version", async () => {
 const { default: SafetyPolicy } = await import("./safety/page");
 render(await SafetyPolicy());
 fireEvent.click(screen.getByRole("button", { name: "中文" }));
 expect(screen.getByText(/自动检查并不完整，也可能出错/)).toBeTruthy();
});
