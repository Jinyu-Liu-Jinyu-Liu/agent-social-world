import { callback } from "@/server/auth/flow";
export async function GET(request: Request, { params }: { params: Promise<{ provider: string }> }) { return callback(request, (await params).provider); }
