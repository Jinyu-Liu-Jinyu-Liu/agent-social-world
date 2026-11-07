import { disconnect } from "@/server/auth/flow";
export async function POST(request: Request) { return disconnect(request); }
