import { Auth } from "@/components/human/auth";
import { safeNext } from "@/lib/api/navigation";
export default async function Page({ searchParams }: { searchParams: Promise<{ next?: string | string[] }> }) { const next = (await searchParams).next; return <Auth signup={false} next={safeNext(typeof next === "string" ? next : null)}/>; }
