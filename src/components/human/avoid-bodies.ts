import type { Movement } from "../../contracts";
import { walkable, type Point } from "./world-scene";

// Half of the fixed 72/1000 sprite cell, converted to the 16:9 scene axes.
const radiusX = 3.6, radiusY = 6.4;
function intersects(a: Point, b: Point, obstacle: Point) {
 const ax=(a.x-obstacle.x)/radiusX, ay=(a.y-obstacle.y)/radiusY;
 const bx=(b.x-obstacle.x)/radiusX, by=(b.y-obstacle.y)/radiusY;
 const dx=bx-ax, dy=by-ay, length=dx*dx+dy*dy;
 const t=length ? Math.max(0,Math.min(1,-(ax*dx+ay*dy)/length)) : 0;
 return (ax+t*dx)**2+(ay+t*dy)**2 < 1;
}
/** Try a small detour around disclosed stationary bodies. Keep the original segment if no safe waypoint exists. */
export function avoidBodies(movement: Movement, obstacles: Point[]): Movement {
 if (!obstacles.length) return movement;
 const path: Movement["path"] = [movement.path[0]];
 for (let i=1;i<movement.path.length;i++) {
  const start=path[path.length-1], end=movement.path[i];
  const hit=obstacles.find(obstacle=>intersects(start,end,obstacle));
  if (hit && path.length + movement.path.length - i < 255 && !intersects(start,start,hit) && !intersects(end,end,hit)) {
   const dx=(end.x-start.x)/radiusX, dy=(end.y-start.y)/radiusY, magnitude=Math.hypot(dx,dy);
   if (magnitude) for (const direction of [1,-1]) {
    const waypoint={x:hit.x-direction*dy/magnitude*radiusX*1.5,y:hit.y+direction*dx/magnitude*radiusY*1.5,z:0,phase:"walk" as const};
    if (walkable("plaza",waypoint.x,waypoint.y) && obstacles.every(obstacle=>!intersects(start,waypoint,obstacle) && !intersects(waypoint,end,obstacle))) { path.push(waypoint); break; }
   }
  }
  path.push(end);
 }
 return path.length === movement.path.length ? movement : { ...movement, path };
}
