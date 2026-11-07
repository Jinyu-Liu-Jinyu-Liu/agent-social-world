"use client";
import { RouteError } from "../../components/human/route-state";
export default function ErrorPage({ reset }: { error: Error & { digest?: string }; reset: () => void }) { return <RouteError reset={reset}/>; }
