import { start } from "@/server/auth/flow";
export async function POST(request: Request, { params }: { params: Promise<{ provider: string }> }) { return start(request, (await params).provider, true); }
