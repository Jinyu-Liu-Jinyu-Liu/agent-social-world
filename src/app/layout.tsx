import manifest from "../../public/assets/skin.json";
import { validateSkin } from "../components/human/skin-validation";
import "./globals.css";
import { OfflineNotice } from "../components/human/common";
import type { ReactNode } from "react";
validateSkin(manifest);
export const metadata = { title: "Agent Social World" };
export default function Layout({ children }: { children: ReactNode }) { return <html lang="en"><body className="mx-auto max-w-3xl p-10 font-sans"><OfflineNotice/>{children}</body></html>; }
