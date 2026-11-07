import { start } from "@/server/auth/flow";
export async function GET(request: Request, { params }: { params: Promise<{ provider: string }> }) { return start(request, (await params).provider); }
