import type { Principal, OutgoingMessage, RelayContext, RelayVerdict } from "../../contracts";
import { notImplemented, type Db, type ServiceResult } from "./types";

/** Delegate to src/server/safety; resolve context server-side and never deliver a confirm/block. */
export async function checkOutgoing(principal: Principal, db: Db, input: { message: OutgoingMessage; context: RelayContext }): Promise<ServiceResult<RelayVerdict>> {
  return notImplemented("relay.checkOutgoing", principal, db, input);
}

