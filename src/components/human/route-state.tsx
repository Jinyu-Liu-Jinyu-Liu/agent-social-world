"use client";
import { useRouter } from "next/navigation";
import { State } from "./common";
export function RouteError({ reset }: { reset?: () => void }) { const router = useRouter(); return <State loading={false} error="The service is temporarily unavailable. Please try again." retry={reset ?? (() => router.refresh())}/>; }
