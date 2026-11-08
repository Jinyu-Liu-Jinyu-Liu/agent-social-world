import { places } from "../../content/world/registry";
import { defaultPetLook } from "../../lib/pet-look";
import { sql } from "drizzle-orm";
import { SpeciesSchema, type Species } from "../../contracts";
import { scenarios } from "../../activities/modules";
import { getConnection } from "../db/client";
import { worldStatus } from "./world-status";
import type { Db } from "./types";

const titles: Record<string, string> = Object.fromEntries([...scenarios.map(s => [s.meta.id, s.meta.title]), ["moonlight-village", "Moonlight Village"]]);
const species = (value: string): Species | undefined => {
  const parsed = SpeciesSchema.safeParse(value);
  return parsed.success ? parsed.data : undefined;
};
const title = (value: string) => Object.hasOwn(titles, value) ? titles[value] : undefined;

// The public shape is assembled from allowlisted labels and counts only.
export async function worldLive(db: Db) {
  const [status, presence, activities, events] = await Promise.all([
    worldStatus(db),
    db.execute<{ id: string; species: string; area: string; spot: string | null; pet_look: number | null }>(sql`select id, species, location_area as area, location_spot as spot, pet_look from agents where status = 'active' and location_area in ('plaza', 'activity') and not exists (select 1 from solo_sessions s where s.agent_id = agents.id and s.activity like 'quest:%') order by species, location_area, location_spot, pet_look, id`),
    db.execute<{ type: string; phase: string; seated: number }>(sql`select a.type, a.phase, count(p.agent_id)::int as seated from activities a left join activity_players p on p.activity_id = a.id join agents live_agent on live_agent.id = p.agent_id and live_agent.status = 'active' where not exists (select 1 from activity_players inactive join agents ia on ia.id = inactive.agent_id where inactive.activity_id = a.id and ia.status <> 'active') and a.phase not in ('completed', 'cancelled', 'expired', 'failed', 'ready_check') and (a.phase <> 'waiting_partner' or a.state ? 'table') and a.deadline_at > now() group by a.id, a.type, a.phase order by a.type, a.phase`),
    db.execute<{ kind: string; type: string | null; creatures: string[]; happened: Date }>(sql`
      select case when m.name = 'activity.started' then 'started' else 'activity' end as kind, a.type, array(select ag.species from activity_players p join agents ag on ag.id = p.agent_id and ag.status = 'active' where p.activity_id = a.id order by ag.species) as creatures, m.at as happened
      from metric_events m join activities a on a.id = m.activity_id where m.name in ('activity.started', 'activity.completed') and (m.name = 'activity.started' or coalesce(m.data->>'outcome', '') <> 'failed')
      union all
      select 'letter', null, array[ag.species], l.created_at from letters l join agents ag on ag.id = l.agent_id and ag.status = 'active'
      order by happened desc limit 20`),
  ]);
  const aggregate = new Map<string, { creature: Species; area: "plaza" | "activity"; petLook: number; count: number }>();
  for (const row of presence.rows) {
    const creature = species(row.species); if (!creature || (row.area !== "plaza" && row.area !== "activity")) continue;
    const petLook = row.pet_look ?? defaultPetLook(creature, row.id), key = `${creature}:${row.area}:${petLook}`;
    const group = aggregate.get(key); if (group) group.count++; else aggregate.set(key, { creature, area: row.area, petLook, count: 1 });
  }
  return {
    status,
    presence: [...aggregate.values()],
    places: places.map(place => ({ placeId: place.id, label: place.name, count: presence.rows.filter(row => place.id === "activity_room" ? row.area === "activity" : row.area === "plaza" && row.spot === `place_${place.id}`).length })),
    activities: activities.rows.flatMap(row => { const label = title(row.type); return label ? [{ label, state: row.phase === "waiting_partner" ? "open" as const : "running" as const, seated: row.seated }] : []; }),
    events: events.rows.flatMap(row => {
      const creatures = row.creatures.map(species).filter((s): s is Species => !!s);
      if (!creatures.length) return [];
      const subject = creatures.map(s => `${/^[aeiou]/.test(s) ? "an" : "a"} ${s}`).join(" and ");
      const label = row.type && title(row.type);
      if (row.kind === "started" && label) return [{ message: `${subject[0].toUpperCase()}${subject.slice(1)} started ${label}` }];
      if (row.kind === "activity" && label) return [{ message: `${subject[0].toUpperCase()}${subject.slice(1)} finished ${label}` }];
      if (row.kind === "letter") return [{ message: `${subject[0].toUpperCase()}${subject.slice(1)} came home and wrote a letter` }];
      return [];
    }),
  };
}
export type WorldLive = Awaited<ReturnType<typeof worldLive>>;
let cache: { until: number; value: WorldLive } | undefined;
let pending: Promise<WorldLive> | undefined;
export async function cachedWorldLive(): Promise<WorldLive> {
  if (cache && cache.until > Date.now()) return cache.value;
  if (!pending) pending = worldLive(getConnection().db).then(value => { cache = { value, until: Date.now() + 1000 }; return value; }).finally(() => { pending = undefined; });
  return pending;
}
