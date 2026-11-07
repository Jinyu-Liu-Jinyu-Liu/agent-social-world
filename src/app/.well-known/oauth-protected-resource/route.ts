import { protectedMetadata, metadataHeaders } from "../../../server/oauth/metadata";
import { oauthResponse } from "../../../server/oauth/common";
export const dynamic = "force-dynamic";
export function GET(request: Request) { try { return Response.json(protectedMetadata(request), { headers: metadataHeaders }); } catch (error) { return oauthResponse(error); } }
