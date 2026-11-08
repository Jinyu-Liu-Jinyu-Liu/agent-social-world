import { walkable, type SceneActor } from "./world-scene";

export type SpaceSlot = { id: string; x: number; y: number; body: number; tag: number; cellWidth: number; cellHeight: number };
const hash = (id: string) => Array.from(id).reduce((h, c) => Math.imul(h ^ c.charCodeAt(0), 16777619) >>> 0, 2166136261);

/** Assign complete sprite-and-label cells in concentric square rings around each anchor.
 * The same visible set and coordinate space always produce the same layout. */
export function personalSpace(actors: SceneActor[], width: number, height: number, labelSpace = 20, allowed?: (actor: SceneActor, x: number, y: number) => boolean, maxCellWidth = 120): SpaceSlot[] {
 if (!actors.length || width <= 0 || height <= 0) return [];
 let cellWidth = Math.min(maxCellWidth, width / 5);
 // Reserve one line for the label and a small gap between cells. Shrink only when capacity requires it.
 const dimensions = () => ({ body: Math.max(1, cellWidth * 0.6), cellHeight: Math.max(1, cellWidth * 0.6) + labelSpace });
 while (Math.floor(width / cellWidth) * Math.floor(height / dimensions().cellHeight) < actors.length && cellWidth > 18) cellWidth -= 1;
 const { body, cellHeight } = dimensions();
 const cols = Math.max(1, Math.floor(width / cellWidth)), rows = Math.max(1, Math.floor(height / cellHeight));
 const used = new Set<string>();
 const result: SpaceSlot[] = [];
 const sorted = [...actors].sort((a,b) => hash(a.id) - hash(b.id) || a.id.localeCompare(b.id));
 for (const actor of sorted) {
  const col = Math.max(0, Math.min(cols - 1, Math.floor(actor.pose.x / 100 * width / cellWidth)));
  const row = Math.max(0, Math.min(rows - 1, Math.floor(actor.pose.y / 100 * height / cellHeight)));
  const candidates: { col: number; row: number; distance: number; tie: number }[] = [];
  for (let y=0; y<rows; y++) for (let x=0; x<cols; x++) {
   if (!used.has(`${x},${y}`) && (!allowed || allowed(actor, (x + .5) * cellWidth / width * 100, ((y + 1) * cellHeight - 2) / height * 100))) candidates.push({ col:x, row:y, distance:Math.max(Math.abs(x-col),Math.abs(y-row)), tie:hash(`${actor.id}:${x}:${y}`) });
  }
  candidates.sort((a,b)=>a.distance-b.distance || a.tie-b.tie || a.row-b.row || a.col-b.col);
  const slot = candidates[0];
  if (!slot) return cellWidth > 18 ? personalSpace(actors, width, height, labelSpace, allowed, cellWidth - 1) : result;
  used.add(`${slot.col},${slot.row}`);
  result.push({ id:actor.id, x:(slot.col + .5) * cellWidth / width * 100, y:((slot.row + 1) * cellHeight - 2) / height * 100, body, tag:cellWidth - 4, cellWidth, cellHeight });
 }
 return result;
}

/** Fixed virtual cells keep persisted slots unchanged as the visible crowd changes. */
export function persistedSpace(actor: SceneActor, slot: number): SpaceSlot {
 const width = 1000, height = 562.5, cellWidth = 120, cellHeight = 120;
 const cols = Math.floor(width / cellWidth), rows = Math.floor(height / cellHeight);
 const candidates: { x: number; y: number; distance: number; allowed: boolean; cell: number }[] = [];
 for (let row=0; row<rows; row++) for (let col=0; col<cols; col++) {
  const x=(col+.5)*cellWidth/width*100, y=((row+1)*cellHeight-2)/height*100;
  candidates.push({ x, y, distance:(x-actor.pose.x)**2+(y-actor.pose.y)**2, allowed:actor.scene !== "plaza" || walkable("plaza",x,y), cell:row*cols+col });
 }
 candidates.sort((a,b)=>Number(b.allowed)-Number(a.allowed) || a.distance-b.distance || a.cell-b.cell);
 // Additional rings extend beyond the scene instead of displacing occupied cells.
 const selected = candidates[slot] ?? { x:((slot % cols)+.5)*cellWidth/width*100, y:(rows+1+Math.floor((slot-candidates.length)/cols))*cellHeight/height*100 };
 return { id:actor.id, x:selected.x, y:selected.y, body:72, tag:116, cellWidth, cellHeight };
}

/** A global Plaza cell is shared across spots, so nearby landmarks cannot overlap. */
export function plazaCellSpace(id: string, cell: number): SpaceSlot {
 const width=1000, height=562.5, cellWidth=120, cellHeight=120, cols=8;
 return { id, x:(cell%cols+.5)*cellWidth/width*100, y:(Math.floor(cell/cols)+1)*cellHeight/height*100-2/height*100, body:72, tag:116, cellWidth, cellHeight };
}
export function plazaCellCandidates(point: {x:number; y:number}): number[] {
 return Array.from({length:32},(_,cell)=>({cell, position:plazaCellSpace("",cell)})).sort((a,b)=>{
  const aAllowed=walkable("plaza",a.position.x,a.position.y), bAllowed=walkable("plaza",b.position.x,b.position.y);
  const distance=(p: {x:number;y:number})=>(p.x-point.x)**2+(p.y-point.y)**2;
  return Number(bAllowed)-Number(aAllowed) || distance(a.position)-distance(b.position) || a.cell-b.cell;
 }).map(item=>item.cell);
}
