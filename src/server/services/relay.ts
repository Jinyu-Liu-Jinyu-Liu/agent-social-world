import type { Principal, OutgoingMessage, RelayContext, RelayVerdict, ConfirmMessagePayload } from "../../contracts";
import { notImplemented, type Db, type ServiceResult, type WriteOptions } from "./types";

/** Delegate to src/server/safety; persist reconsider text/hash/recipients/policy/expiry without delivery. */
export async function checkOutgoing(principal: Principal, db: Db, input: { message: OutgoingMessage; context: RelayContext }): Promise<ServiceResult<RelayVerdict>> {
  return notImplemented("relay.checkOutgoing", principal, db, input);
}

/** Send only the exact stored pending message after sender, expiry, policy and room checks; no block bypass. */
export async function confirmMessage(principal: Principal, db: Db, input: ConfirmMessagePayload & WriteOptions): Promise<ServiceResult<{ createdEventIds: string[] }>> {
  return notImplemented("relay.confirmMessage", principal, db, input);
}

