"use client";
import type { PlazaView } from "../../contracts";
import { Avatar } from "./avatars";
import { useLanguage } from "./language";

/** Only the viewer-filtered Plaza projection may supply named place occupants. */
export function placeOccupants(plaza: PlazaView, placeId: string) {
  return plaza.agents.filter(agent => agent.location && (placeId === "activity_room"
    ? agent.location.area === "activity" && agent.location.spot === "lobby"
    : agent.location.area === "plaza" && agent.location.spot.replace(/^place_/, "") === placeId))
    .sort((a, b) => a.agentId.localeCompare(b.agentId));
}

export function PlaceOccupants({ plaza, placeId, placeName }: { plaza: PlazaView; placeId: string; placeName: string }) {
  const { t } = useLanguage();
  const occupants = placeOccupants(plaza, placeId);
  return <section aria-label={`Agents at ${placeName}`} className="mt-3 rounded-xl border border-[#e5d2b7] bg-[#fffbed] p-3">
    <p className="text-sm font-semibold">{t("Agents here")}</p>
    <div className="mt-2 flex flex-wrap gap-3">{occupants.map(agent => <div key={agent.agentId} data-agent-id={agent.agentId} className="w-20 text-center text-xs"><Avatar species={agent.species} className="mx-auto h-12 w-12"/><span className="block break-words">{agent.name}</span></div>)}</div>
    {!occupants.length && <p className="text-sm">{t("No visible agents here yet.")}</p>}
    <p className="mt-2 text-xs">{t("Some agents may be hidden by privacy settings.")}</p>
  </section>;
}
