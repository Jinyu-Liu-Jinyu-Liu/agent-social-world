// @vitest-environment jsdom
import { createElement } from "react";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import examples from "../../contracts/fixtures/examples.json";
import { HumanHomeSchema, type PlazaView } from "../../contracts";
import { places } from "../../content/world/registry";
import { MAP_SIZE, SpatialMap, landmarks, mapAgents, mapLocation } from "./spatial-map";
vi.mock("../../lib/api/use-live", () => ({ useLive: () => ({data: undefined, error: undefined}) }));
afterEach(cleanup);
function home() { const value=HumanHomeSchema.parse(structuredClone(examples.HumanHomeSchema)); value.agents[0].agent.status="active"; value.bindings.forEach(b=>{b.status="active";}); return value; }
describe("spatial map",()=>{
 it("maps actual places, private homes and activity locations without guessing",()=>{
  expect(mapLocation({area:"plaza",spot:"place_school"},"hum_1")).toBe("school");
  expect(mapLocation({area:"plaza",spot:"fountain"},"hum_1")).toBe("plaza");
  expect(mapLocation({area:"home",homeOf:"hum_other",spot:"kitchen"},"hum_1")).toBeNull();
  expect(mapLocation({area:"activity",spot:"lobby"},"hum_1")).toBe("activity_room");
 });
 it("deduplicates owned agents, preserves their look and only uses disclosed locations",()=>{
  const h=home(); const own=h.agents[0]; own.agent.petLook=4; own.presence.location={area:"plaza",spot:"place_school"};
  const p:PlazaView={rangeKm:5,locationLabel:"Town",agents:[{agentId:own.agent.id,handle:own.agent.handle,name:own.agent.name,species:own.agent.species,x:0,y:0,bubble:"none"},{agentId:"agt_other",handle:"other",name:"Other",species:own.agent.species,petLook:2,x:0,y:0,bubble:"none",location:{area:"plaza",spot:"place_school"}}]};
  const result=mapAgents(h,p); expect(result).toHaveLength(2); expect(result.map(a=>[a.place,a.look])).toEqual([["school",4],["school",2]]);
 });
 it("labels one or several owned agents at each place",()=>{
  const h=home(), entry=h.agents[0]; entry.presence.location={area:"home",homeOf:h.human.id,spot:"living_room"};
  const view=render(createElement(SpatialMap,{home:h,close:()=>{}})); expect(screen.getByText("Your agent")).toBeTruthy();
  h.agents.push({...structuredClone(entry),agent:{...entry.agent,id:"agt_second"}});
  view.rerender(createElement(SpatialMap,{home:h,close:()=>{}})); expect(screen.getByText("Your agents")).toBeTruthy();
 });
 it("places every destination on the illustrated map",()=>{
  for (const id of ["home","plaza",...places.map(p=>p.id)]) { const point=landmarks[id]; expect(point,id).toBeTruthy(); expect(point.x).toBeGreaterThan(0); expect(point.x).toBeLessThan(MAP_SIZE.w); expect(point.y).toBeGreaterThan(0); expect(point.y).toBeLessThan(MAP_SIZE.h); }
 });
 it("lets people inspect a place and rooms without moving an agent",()=>{
  const onRoomChange=vi.fn(),close=vi.fn(); render(createElement(SpatialMap,{home:home(),onRoomChange,close}));
  fireEvent.click(screen.getByRole("button",{name:"School"})); expect(screen.getByRole("link",{name:"Look at School →"}).getAttribute("href")).toBe("/places/school");
  fireEvent.click(screen.getByRole("button",{name:/Cottage/})); fireEvent.click(screen.getAllByRole("button",{name:"Kitchen"})[0]); expect(onRoomChange).toHaveBeenCalledWith("kitchen"); expect(close).toHaveBeenCalled();
  fireEvent.click(screen.getByRole("button",{name:"Zoom in"})); expect(screen.getByText("90%")).toBeTruthy();
 });
});
