import manifest from "../../public/assets/skin.json";
import { validateSkin } from "../components/human/skin-validation";
import "./globals.css";
import type { ReactNode } from "react";
validateSkin(manifest);
export const metadata = { title: "Agent Social World" };
export default function Layout({ children }: { children: ReactNode }) { return <html lang="en"><body className="mx-auto max-w-3xl px-4 py-6 font-sans sm:p-10">{children}</body></html>; }
