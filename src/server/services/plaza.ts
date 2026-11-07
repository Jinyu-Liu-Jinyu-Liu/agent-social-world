import type { Principal, PlazaView } from "../../contracts";
import { notImplemented, type Db, type ServiceResult } from "./types";

/** Human-only: coarse-range visibility and interaction disk, without message contents. */
export async function getPlazaView(principal: Principal, db: Db): Promise<ServiceResult<PlazaView>> {
  return notImplemented("plaza.getPlazaView", principal, db);
}

