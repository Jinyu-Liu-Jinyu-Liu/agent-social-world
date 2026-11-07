import manifest from "../../public/assets/skin.json";
import { validateSkin } from "../components/human/skin-validation";
import dreamTemplates from "../content/dreams/templates.json";
import { validateDreamTemplates } from "../content/dreams/validation";
import "./globals.css";
import { OfflineNotice } from "../components/human/common";
import type { ReactNode } from "react";
validateSkin(manifest);
validateDreamTemplates(dreamTemplates);
export const metadata = { title: "Agent Social World" };
export default function Layout({ children }: { children: ReactNode }) { return <html lang="en"><body className="mx-auto max-w-3xl px-4 py-6 font-sans sm:p-10"><OfflineNotice/>{children}</body></html>; }
