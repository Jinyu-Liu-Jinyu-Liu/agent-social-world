// @vitest-environment jsdom
import { createRequire } from "node:module";
import { createElement } from "react";
import { cleanup, fireEvent, render, screen, act } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import examples from "../../contracts/fixtures/examples.json";
import { HumanHomeSchema, type PlazaView, type Species } from "../../contracts";
import { choreographyAnchor, homeActors, locationPoint, motionFrames, plazaActors, placeActors, spriteSkin, supportedPose, thoughtfulFinds } from "./world-scene";
import { SceneCharacter } from "./scene-character";
import { PetPicker, Avatar } from "./avatars";
import { HumanLanguage, UI, translateUI } from "./language";

const penny = createRequire(import.meta.url)("../../../public/assets/penny-demo/world.js") as { allowed: (scene: string,x: number,y: number)=>boolean };
const home = () => { const h = HumanHomeSchema.parse(structuredClone(examples.HumanHomeSchema)); h.agents[0].agent.status = "active"; h.bindings.forEach(b => { b.status = "active"; }); return h; };
afterEach(() => { cleanup(); vi.unstubAllGlobals(); localStorage.clear(); });
describe("live projection to Penny scene", () => {
 it("uses exact owner locations, excludes other homes, and reserves different seats", () => {
  const h=home(), entry=h.agents[0];
  entry.presence.location={area:"home",homeOf:h.human.id,spot:"kitchen"};
  h.agents.push({...structuredClone(entry),agent:{...entry.agent,id:"agt_second"}});
  const actors=homeActors(h); expect(actors.map(a=>a.pose.support)).toEqual(["left","right"]);
  entry.presence.location={area:"home",homeOf:"hum_other",spot:"kitchen"};
  expect(homeActors(h).map(a=>a.id)).toEqual(["agt_second"]);
 });
 it("keeps agents beyond the available chairs on separate walkable floor positions", () => {
  const h=home(), entry=h.agents[0];entry.presence.location={area:"home",homeOf:h.human.id,spot:"kitchen"};
  for(let i=0;i<3;i++)h.agents.push({...structuredClone(entry),agent:{...entry.agent,id:`agt_extra${i}`}});
  const floor=homeActors(h).filter(actor=>!actor.pose.support);
  expect(floor).toHaveLength(2);expect(new Set(floor.map(actor=>actor.pose.x)).size).toBe(2);
  expect(floor.every(actor=>penny.allowed("kitchen",actor.pose.x,actor.pose.y))).toBe(true);
 });
 it.each(["living_room", "kitchen", "bathroom"] as const)("gives six housemates distinct positions in %s", room => {
  const h=home(), entry=h.agents[0]; entry.presence.location={area:"home",homeOf:h.human.id,spot:room};
  for(let i=0;i<5;i++) h.agents.push({...structuredClone(entry),agent:{...entry.agent,id:`agt_family${i}`}});
  const actors=homeActors(h);
  expect(actors).toHaveLength(6);
  expect(new Set(actors.map(actor=>`${actor.pose.x},${actor.pose.y}`)).size).toBe(6);
  expect(actors.every(actor=>actor.scale && actor.scale < 1)).toBe(true);
  expect(actors.filter(actor=>!actor.pose.support).every(actor=>penny.allowed(room === "living_room" ? "sofa" : room,actor.pose.x,actor.pose.y))).toBe(true);
 });
 it("only shows agents resolved to the Plaza, retaining undisclosed neighbors", () => {
  const h=home(), owner=h.agents[0];
  const p: PlazaView={rangeKm:5,locationLabel:"Durham",agents:[{agentId:owner.agent.id,handle:owner.agent.handle,name:owner.agent.name,species:owner.agent.species,x:0,y:0,bubble:"none"},{agentId:"agt_neighbor",handle:"neighbor",name:"Neighbor",species:"owl",x:0,y:0,bubble:"none"}]};
  owner.presence.location={area:"home",homeOf:h.human.id,spot:"living_room"};
  expect(plazaActors(p,h).map(a=>a.id)).toEqual(["agt_neighbor"]);
  owner.presence.location={area:"activity",spot:"session",activityId:"act_test",roomId:"room_test"};
  expect(plazaActors(p,h).map(a=>a.id)).toEqual(["agt_neighbor"]);
  owner.presence.location={area:"plaza",spot:"place_library_corner"};
  expect(plazaActors(p,h).map(a=>a.id)).toEqual(["agt_neighbor"]);
  owner.presence.location={area:"plaza",spot:"garden"};
  expect(plazaActors(p,h).map(a=>a.id)).toEqual([owner.agent.id,"agt_neighbor"]);
  p.agents[0].location={area:"plaza",spot:"place_school"};
  expect(plazaActors(p,h).map(a=>a.id)).toEqual(["agt_neighbor"]);
 });
 it("keeps only disclosed nearby coordinates for people without owner presence", () => {
  const h=home(); const p:PlazaView={rangeKm:5,locationLabel:"Durham",agents:[{agentId:"agt_other",handle:"neighbor",name:"Neighbor",species:"owl",x:.5,y:.2,bubble:"chatting"}]};
  const actor=plazaActors(p,h)[0]; expect(actor).toMatchObject({ name: "Neighbor", handle: "neighbor" }); expect(actor.pose).toEqual({x:69,y:79,z:0}); expect(actor.chatting).toBe(true);
  expect(JSON.stringify(actor)).not.toContain("message");
  p.agents[0].location={area:"plaza",spot:"garden"};
  expect(plazaActors(p,h)[0].pose).toEqual(locationPoint(p.agents[0].location).pose);
 });
 it("place scenes include only agents with disclosed matching locations", () => {
  const p: PlazaView = { rangeKm: 5, locationLabel: "Durham", agents: [
   { agentId: "agt_here", petLook: 5, sleeping: true, handle: "here", name: "Here", species: "fox", x: 0, y: 0, bubble: "none", location: { area: "plaza", spot: "place_workshop" } },
   { agentId: "agt_elsewhere", handle: "elsewhere", name: "Elsewhere", species: "owl", x: 0, y: 0, bubble: "none", location: { area: "plaza", spot: "place_arcade" } },
   { agentId: "agt_private", handle: "private", name: "Private", species: "cat", x: 0, y: 0, bubble: "none" },
  ] };
  expect(placeActors("workshop", p)).toEqual([expect.objectContaining({ id: "agt_here", name: "Here", handle: "here", look: 5, sleeping: true })]);
  p.agents[0].name = "  "; expect(placeActors("workshop", p)[0].name).toBe("@here");
  expect(placeActors("arcade", p).map(actor => actor.id)).toEqual(["agt_elsewhere"]);
 });
 it("keeps a crowded place on its foreground without overlapping sprite footprints", () => {
  const agents = Array.from({ length: 21 }, (_, i) => ({ agentId: `agt_${i}`, handle: `pet${i}`, name: `Pet ${i}`, species: "cat" as const, x: 0, y: 0, bubble: "none" as const, location: { area: "plaza" as const, spot: "place_workshop" } }));
  const actors = placeActors("workshop", { agents, rangeKm: 5, locationLabel: "Durham" });
  expect(actors).toHaveLength(21);
  expect(new Set(actors.map(a => `${a.pose.x},${a.pose.y}`)).size).toBe(21);
  expect(actors.every(a => a.pose.y >= 86 && a.pose.y <= 96 && a.startAtPose)).toBe(true);
  expect(actors[0].scale).toBeLessThan(1);
 });
 it("renders the authoritative Plaza set even when Home binding state lags", () => {
  const h=home(), owner=h.agents[0]; h.bindings.forEach(binding => { binding.status="revoked"; });
  owner.presence.location={area:"plaza",spot:"garden"};
  const p:PlazaView={rangeKm:5,locationLabel:"Durham",agents:[{agentId:owner.agent.id,handle:owner.agent.handle,name:owner.agent.name,species:owner.agent.species,x:0,y:0,bubble:"none"}]};
  expect(plazaActors(p,h).map(actor=>actor.id)).toEqual([owner.agent.id]);
 });
 it("maps every species to a Penny pet", () => {
  for (const species of ["frog", "fox", "cat", "dog", "dinosaur", "rabbit", "penguin", "turtle", "bear", "owl"] as Species[]) expect(spriteSkin(species,"id")).toBeGreaterThanOrEqual(0);
 });
 it("hides inactive owned agents", () => { const h=home(); h.agents[0].agent.status="revoked"; expect(homeActors(h)).toEqual([]); });
 it("finds only owner-held collectibles, own cards and memories with original provenance", () => {
  const h=home(); const expected=thoughtfulFinds(h); expect(expected.every(f=>Boolean(f.source))).toBe(true);
  h.collectibles.forEach(c=>c.holders=["agt_other"]); h.memories.forEach(m=>m.agentId="agt_other"); h.soloCards=[];
  expect(thoughtfulFinds(h)).toEqual([]); expect(JSON.stringify(expected)).not.toContain("demo-care-camera");
 });
});
describe("support-aware presentation motion", () => {
 it.each(["cat","dog","owl"] as Species[])("lands and crosses the front aisle before boarding the opposite chair: %s", species => {
  const target=supportedPose("right"), frames=motionFrames(supportedPose("left"),target,"kitchen",species,false);
  expect(frames[11]).toMatchObject({x:12,y:96,z:0});
  expect(frames.filter(f=>f.phase==="walk").every(f=>penny.allowed("kitchen",f.x,f.y) && f.z===0)).toBe(true);
  expect(frames.some(f=>f.phase==="walk" && f.y===100)).toBe(true);
  expect(frames.at(-1)).toEqual({...target,phase:"idle"});
  expect(frames.some(f=>f.phase==="board" && f.z>target.z)).toBe(true);
 });
 it("finishes interrupted airborne movement on the floor before taking the new route", () => {
  const frames=motionFrames({x:30,y:58,z:12},{x:70,y:85,z:0},"living_room","cat",false);
  expect(frames[11]).toMatchObject({x:30,y:80,z:0}); expect(frames.at(-1)).toMatchObject({x:70,y:85,z:0,phase:"idle"});
 });
 it.each([["kitchen", "kitchen", "left"], ["living_room", "music", "sofa"], ["living_room", "short-story", "sofa"], ["bathroom", "bath", null]] as const)("uses furniture geometry and safe approach paths for %s %s", (scene, action, seat) => {
  const target = choreographyAnchor(scene, action); expect(target).toBeDefined();
  const artScene = scene === "living_room" ? "sofa" : scene;
  expect(penny.allowed(artScene, target!.x, target!.y)).toBe(true);
  const from = seat ? supportedPose(seat) : { x: 10, y: 90, z: 0 };
  const frames = motionFrames(from, target!, scene, "cat", false);
  expect(frames.filter(item => item.phase === "walk").every(item => penny.allowed(artScene, item.x, item.y))).toBe(true);
  expect(frames.at(-1)).toEqual({ ...target, phase: "idle" });
 });
 it("routes Plaza movement around Penny's fountain collision area", () => {
  const frames=motionFrames({x:20,y:80,z:0},{x:80,y:50,z:0},"plaza","dog",false);
  expect(frames.filter(f=>f.phase==="walk").every(f=>penny.allowed("plaza",f.x,f.y))).toBe(true);
  expect(frames.at(-1)).toMatchObject({x:80,y:50,z:0,phase:"idle"});
 });
 it("starts a reconnected character at the server-timed position instead of inventing a trip", () => {
  vi.stubGlobal("requestAnimationFrame", () => 1);
  vi.stubGlobal("cancelAnimationFrame", () => {});
  vi.spyOn(Date, "now").mockReturnValue(Date.parse("2026-01-01T00:00:01.000Z"));
  const movement = { startedAt: "2026-01-01T00:00:00.000Z", endsAt: "2026-01-01T00:00:02.000Z", path: [{ x: 20, y: 80, z: 0, phase: "walk" as const }, { x: 80, y: 80, z: 0, phase: "walk" as const }] };
  render(createElement(SceneCharacter, { actor: { id: "agt_move", name: "Moving cat", species: "cat", scene: "plaza", pose: { x: 20, y: 80, z: 0 }, idle: false, movement } }));
  expect(screen.getByRole("img", { name: "Moving cat" }).style.left).toBe("50%");
  vi.restoreAllMocks();
 });
 it("animates a location update on the existing character when motion is enabled", () => {
  let now=0, callback: FrameRequestCallback | undefined;
  vi.stubGlobal("requestAnimationFrame",(cb:FrameRequestCallback)=>{callback=cb;return 1;});
  vi.stubGlobal("cancelAnimationFrame",()=>{callback=undefined;});
  vi.stubGlobal("matchMedia",()=>({matches:false,addEventListener:vi.fn(),removeEventListener:vi.fn()}));
  const flush=(delta:number)=>act(()=>{now+=delta;const next=callback;callback=undefined;next?.(now);});
  const actor={id:"agt_move",name:"Moving cat",species:"cat" as const,scene:"plaza",pose:{x:20,y:80,z:0},idle:false};
  const view=render(createElement(SceneCharacter,{actor}));flush(1);flush(50000);
  const node=screen.getByRole("img",{name:"Moving cat"}); expect(node.style.left).toBe("20%");
  view.rerender(createElement(SceneCharacter,{actor:{...actor,pose:{x:80,y:80,z:0}}}));flush(1);flush(100);
  expect(node.dataset.motion).toBe("walk");expect(node.style.left).not.toBe("80%");
  flush(50000);expect(node.style.left).toBe("80%");expect(node.dataset.motion).toBe("idle");
 });
 it("reduced motion has exactly one settled frame without a jump", () => {
  const target=supportedPose("sofa"); expect(motionFrames({x:5,y:90,z:0},target,"living_room","dog",true)).toEqual([{...target,phase:"idle"}]);
 });
 it("updates the same DOM character after a live position change and respects the OS preference", () => {
  let now=0; const queue=new Map<number,FrameRequestCallback>(); let serial=0;
  vi.stubGlobal("requestAnimationFrame",(cb:FrameRequestCallback)=>{queue.set(++serial,cb);return serial;});
  vi.stubGlobal("cancelAnimationFrame",(id:number)=>queue.delete(id));
  vi.stubGlobal("matchMedia",()=>({matches:true,addEventListener:vi.fn(),removeEventListener:vi.fn()}));
  const flush=()=>act(()=>{now+=100; const callbacks=[...queue.values()]; queue.clear(); callbacks.forEach(cb=>cb(now));});
  const actor={id:"agt_cat",name:"Cat",species:"cat" as const,scene:"plaza",pose:{x:20,y:80,z:0},idle:false};
  const view=render(createElement(SceneCharacter,{actor})); flush();
  const node=screen.getByRole("img",{name:"Cat"}); expect(node.getAttribute("data-reduced-motion")).toBe("true");
  view.rerender(createElement(SceneCharacter,{actor:{...actor,pose:{x:75,y:88,z:0}}})); flush();
  expect(screen.getByRole("img",{name:"Cat"})).toBe(node); expect(node.style.left).toBe("75%"); expect(node.style.top).toBe("88%"); expect(node.dataset.motion).toBe("idle");
 });
});
describe("human languages", () => {
 it("toggles and persists EN/ZH while unknown copy falls back to English", () => {
  render(createElement(HumanLanguage,null,createElement(UI,null,"Your cottage")));
  expect(screen.getByText("Your cottage")).toBeTruthy(); fireEvent.click(screen.getByRole("button",{name:"中文"}));
  expect(screen.getByText("你的小屋")).toBeTruthy(); expect(document.documentElement.lang).toBe("zh-CN"); expect(localStorage.getItem("asw-human-language")).toBe("zh");
  expect(translateUI("Unknown authored text", "zh")).toBe("Unknown authored text");
  fireEvent.click(screen.getByRole("button",{name:"EN"})); expect(screen.getByText("Your cottage")).toBeTruthy();
 });
});

it("saves a chosen look through owner settings", async () => {
 const { api } = await import("../../lib/api/client");
 const save = vi.spyOn(api, "settings").mockResolvedValue(home().human);
 const { waitFor } = await import("@testing-library/react");
 render(createElement(PetPicker,{id:"agt_look",species:"frog",name:"Fern",refresh:vi.fn()}));
 fireEvent.change(screen.getByLabelText("Fern look"),{target:{value:"4"}});
 await waitFor(() => expect(save).toHaveBeenCalledWith({agentLook:{agentId:"agt_look",petLook:4}},expect.any(String))); save.mockRestore();
});
it("animates activity frames, respects reduced motion and falls back to Penny's idle sprite", () => {
 vi.useFakeTimers();
 vi.stubGlobal("matchMedia", () => ({ matches: false, addEventListener: vi.fn(), removeEventListener: vi.fn() }));
 const view = render(createElement(Avatar, { species: "cat", frame: "activity" }));
 const img = screen.getByRole("img", { name: "cat avatar" });
 expect(img.getAttribute("src")).toContain("board-0.png");
 act(() => vi.advanceTimersByTime(250)); expect(img.getAttribute("src")).toContain("board-1.png");
 fireEvent.error(img); expect(img.getAttribute("src")).toContain("pet-0-idle.png");
 view.unmount(); vi.useRealTimers();
 vi.stubGlobal("matchMedia", () => ({ matches: true, addEventListener: vi.fn(), removeEventListener: vi.fn() }));
 vi.useFakeTimers(); render(createElement(Avatar, { species: "cat", frame: "activity" }));
 act(() => vi.advanceTimersByTime(1000)); expect(screen.getByRole("img", { name: "cat avatar" }).getAttribute("src")).toContain("board-0.png");
 vi.useRealTimers();
});
