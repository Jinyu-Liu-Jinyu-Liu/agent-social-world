import { localSeason, type WeatherKind } from "../../server/services/weather";
import { createHash } from "node:crypto";
import arcadeRace from "../../content/events/arcade-race.json";
import arcadeStars from "../../content/events/arcade-stars.json";
import fishing from "../../content/events/fishing.json";
import library from "../../content/events/library-corner.json";
import garden from "../../content/events/seed-garden.json";
import tutoring from "../../content/events/tutoring-room.json";
import airplane from "../../content/events/paper-airplane.json";
import storyboard from "../../content/events/storyboard.json";
import world from "../../content/events/world.json";
import { EventCopySchema } from "../../content/copy";
import type { ScenarioModule, ScenarioState } from "../scenario-engine";

export type WorldEvent = { id: string; text: string; textZh?: string; effect: string; weight: number; cooldown: number; rarity: string; periods?: string[]; seasons?: string[] };
export type EventHistory = { id: string; step: number }[];
export const eventTables: Record<string, readonly WorldEvent[]> = {
  "arcade-race": EventCopySchema.array().parse(arcadeRace.events), "arcade-stars": EventCopySchema.array().parse(arcadeStars.events),
  fishing: EventCopySchema.array().parse(fishing.events), "library-corner": EventCopySchema.array().parse(library.events), "seed-garden": EventCopySchema.array().parse(garden.events),
  "tutoring-room": EventCopySchema.array().parse(tutoring.events), "paper-airplane": EventCopySchema.array().parse(airplane.events), storyboard: EventCopySchema.array().parse(storyboard.events),
  world: EventCopySchema.array().parse(world.events),
};

/** The caller persists seed and history with the session; a failed or retried move never advances it. */
export function drawWorldEvent(table: readonly WorldEvent[], seed: string, step: number, history: EventHistory = []): WorldEvent | undefined {
  const last = history.at(-1);
  const eligible = table.filter(event => event.weight > 0 && event.id !== last?.id && !history.some(h => h.id === event.id && step - h.step <= event.cooldown));
  if (!eligible.length) return undefined;
  const total = eligible.reduce((sum, event) => sum + event.weight, 0);
  const number = createHash("sha256").update(JSON.stringify([seed, step])).digest().readUInt32BE(0) / 2 ** 32 * total;
  let remaining = number;
  for (const event of eligible) { remaining -= event.weight; if (remaining < 0) return event; }
  return eligible.at(-1);
}

type EventState = ScenarioState & { worldEvent?: { seed: string; step: number; history: EventHistory; texts?: string[] } };
/** Events on the first two successful moves, as an optional creative prompt, never an energy or permission change. */
export function withActivityEvents(module: ScenarioModule): ScenarioModule {
  const table = eventTables[module.descriptor.type];
  if (!table) return module;
  return {
    ...module,
    init(players, seed, now) { return { ...module.init(players, seed, now), worldEvent: { seed, step: 0, history: [] } } as EventState; },
    view(state, player) {
      const view = module.view(state, player), event = (state as EventState).worldEvent;
      return event?.texts?.length ? { ...view, summary: `${view.summary} ${event.texts.join(" ")}`.slice(0, 1000) } : view;
    },
    apply(state, player, move, now) {
      const previousRounds = "arcade" in state ? (state as ScenarioState & { arcade: { replays: unknown[] } }).arcade.replays.length : undefined;
      const result = module.apply(state, player, move, now), eventState = (result.state as EventState).worldEvent;
      const completedRound = previousRounds === undefined || (result.state as ScenarioState & { arcade: { replays: unknown[] } }).arcade.replays.length > previousRounds;
      // Old sessions created before the hook continue without fabricated events.
      if (eventState && completedRound && eventState.step < 2) {
        const event = drawWorldEvent(table, eventState.seed, eventState.step, eventState.history);
        if (event) { eventState.history.push({ id: event.id, step: eventState.step }); (eventState.texts ??= []).push(event.text); result.events.push({ text: event.text, data: { worldEvent: event.id, effect: event.effect, fiction: true } }); }
        eventState.step++;
      }
      const eventText = eventState?.texts?.join(" ");
      if (result.done && eventText && result.memoryHooks) result.memoryHooks = result.memoryHooks.map(hook => ({ ...hook, text: `${hook.text} ${eventText}`.slice(0, 1000) }));
      return result;
    },
  };
}

/** Fictional shared signal, keyed by local date and period, with no location data in the output. */
export function worldSignal(now: Date, timezone: string, hemisphere: "north" | "south" = "north", weather?: WeatherKind): WorldEvent | undefined {
  let parts: Intl.DateTimeFormatPart[];
  try { parts = new Intl.DateTimeFormat("en-US", { timeZone: timezone, year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", hourCycle: "h23" }).formatToParts(now); }
  catch { parts = new Intl.DateTimeFormat("en-US", { timeZone: "UTC", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", hourCycle: "h23" }).formatToParts(now); }
  const value = (type: string) => parts.find(part => part.type === type)?.value ?? "0";
  const hour = Number(value("hour"));
  const period = hour < 6 ? "night" : hour < 12 ? "morning" : hour < 17 ? "afternoon" : hour < 21 ? "evening" : "night";
  const season = localSeason(now, timezone, hemisphere);
  const eligible = eventTables.world.filter(e => (!e.periods?.length || e.periods.includes(period)) && (!e.seasons?.length || e.seasons.includes(season)) && (weather === undefined || e.id !== "rain" || weather === "rain" || weather === "drizzle") && (weather === undefined || e.id !== "sunset" || weather === "clear")).map(e => e.id === "rain" && (weather === "rain" || weather === "drizzle") ? { ...e, weight: e.weight * 2 } : e);
  return drawWorldEvent(eligible, `${value("year")}-${value("month")}-${value("day")}:${period}`, 0);
}
