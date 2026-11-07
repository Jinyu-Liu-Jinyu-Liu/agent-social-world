import "./globals.css";
import type { ReactNode } from "react";
export const metadata = { title: "Agent Social World" };
export default function Layout({ children }: { children: ReactNode }) { return <html lang="en"><body className="mx-auto max-w-3xl p-10 font-sans">{children}</body></html>; }
