import { configuredProviders } from "@/server/auth/providers";
import { Auth } from "@/components/human/auth";
import { safeNext } from "@/lib/api/navigation";
export default async function Page({ searchParams }: { searchParams: Promise<{ next?: string | string[]; auth_error?: string | string[] }> }) { const params = await searchParams; const next = params.next; return <Auth providers={configuredProviders()} authError={typeof params.auth_error === "string" ? params.auth_error : ""} signup={false} next={safeNext(typeof next === "string" ? next : null)}/>; }
