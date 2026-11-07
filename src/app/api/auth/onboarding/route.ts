import { onboard } from "@/server/auth/flow";
export async function POST(request: Request) { return onboard(request); }
