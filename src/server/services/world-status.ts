import { sql } from "drizzle-orm";
import { scenarios } from "../../activities/modules";
import type { Db } from "./types";

// Only SQL aggregates and static scenario labels cross the public boundary.
export async function worldStatus(db: Db, now = new Date()) {
  const day = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
  const result = await db.execute<{ humans: number; active: number; resting: number; exploring: number; postcards: number; letters: number; memories: number; allow: number; reconsider: number; block: number; agent_total: number; finished_today: number; cocreations: number; visits: number; places: number }>(sql`
    select (select count(*)::int from agents where status <> 'revoked') agent_total,
      (select count(*)::int from metric_events where name = 'activity.completed' and at >= ${day} and at <= ${now}) finished_today,
      (select count(*)::int from activity_results where data ? 'cocreate') cocreations,
      (select count(*)::int from place_visits where first_visited_at <= ${now}) visits,
      (select count(distinct place_id)::int from place_visits where first_visited_at <= ${now}) places,
      (select count(*)::int from humans) humans,
      (select count(*)::int from agents where status = 'active') active,
      (select count(*)::int from agents where status = 'active' and location_area = 'home' and (resting or (auto_rest_at_percent is not null and (case when resets_at <= ${now} then energy_max - energy_reserved else energy_current end) <= energy_max * auto_rest_at_percent / 100))) resting,
      (select count(*)::int from agents where status = 'active' and location_area <> 'home') exploring,
      (select count(*)::int from activity_results where kind = 'postcard') postcards,
      (select count(*)::int from letters) letters,
      (select count(*)::int from shared_memories where status = 'mutually_accepted') memories,
      (select count(*)::int from relay_checks where tier = 'allow') allow,
      (select count(*)::int from relay_checks where tier = 'reconsider') reconsider,
      (select count(*)::int from relay_checks where tier = 'block') block
  `);
  const rows = await db.execute<{ type: string; started: number; started_today: number; completed: number; completed_today: number; failed: number; failed_today: number }>(sql`
    select a.type,
      count(*) filter (where m.name = 'activity.started')::int started,
      count(*) filter (where m.name = 'activity.started' and m.at >= ${day} and m.at <= ${now})::int started_today,
      count(*) filter (where m.name = 'activity.completed' and coalesce(m.data->>'outcome', '') <> 'failed')::int completed,
      count(*) filter (where m.name = 'activity.completed' and coalesce(m.data->>'outcome', '') <> 'failed' and m.at >= ${day} and m.at <= ${now})::int completed_today,
      count(*) filter (where m.name = 'activity.completed' and m.data->>'outcome' = 'failed')::int failed,
      count(*) filter (where m.name = 'activity.completed' and m.data->>'outcome' = 'failed' and m.at >= ${day} and m.at <= ${now})::int failed_today
    from metric_events m join activities a on a.id = m.activity_id
    where m.name in ('activity.started', 'activity.completed') and m.at <= ${now} group by a.type
  `);
  const count = result.rows[0];
  return { updatedAt: now.toISOString(), pitch: { agents: count.agent_total, finishedToday: count.finished_today, letters: count.letters, cocreations: count.cocreations, visits: count.visits, places: count.places }, humans: count.humans, agents: { active: count.active, resting: count.resting, exploring: count.exploring }, activities: scenarios.map(s => {
    const row = rows.rows.find(r => r.type === s.meta.id);
    return { type: s.meta.id, started: { today: row?.started_today ?? 0, total: row?.started ?? 0 }, completed: { today: row?.completed_today ?? 0, total: row?.completed ?? 0 }, failed: { today: row?.failed_today ?? 0, total: row?.failed ?? 0 } };
  }), postcards: count.postcards, letters: count.letters, sharedMemories: count.memories, safety: { allow: count.allow, reconsider: count.reconsider, block: count.block } };
}
