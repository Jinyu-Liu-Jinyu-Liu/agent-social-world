// NOAA Global Monitoring Division, General Solar Position Calculations:
// https://gml.noaa.gov/grad/solcalc/solareqns.PDF (geometric elevation; no refraction).
const rad = Math.PI / 180;
export type LightPhase = "night" | "dawn" | "day" | "golden hour" | "dusk";
export function solarPosition(date: Date, lat: number, lng: number) {
 const year = date.getUTCFullYear();
 const day = (Date.UTC(year, date.getUTCMonth(), date.getUTCDate()) - Date.UTC(year, 0, 0)) / 86400000;
 const hour = date.getUTCHours() + date.getUTCMinutes() / 60 + date.getUTCSeconds() / 3600;
 const days = new Date(Date.UTC(year, 1, 29)).getUTCMonth() === 1 ? 366 : 365;
 const g = 2 * Math.PI / days * (day - 1 + (hour - 12) / 24);
 const eq = 229.18 * (0.000075 + 0.001868 * Math.cos(g) - 0.032077 * Math.sin(g) - 0.014615 * Math.cos(2*g) - 0.040849 * Math.sin(2*g));
 const dec = 0.006918 - 0.399912 * Math.cos(g) + 0.070257 * Math.sin(g) - 0.006758 * Math.cos(2*g) + 0.000907 * Math.sin(2*g) - 0.002697 * Math.cos(3*g) + 0.00148 * Math.sin(3*g);
 const ha = ((((hour * 60 + eq + 4 * lng) % 1440) + 1440) % 1440 / 4 - 180) * rad;
 const latitude = lat * rad;
 const elevation = Math.asin(Math.max(-1, Math.min(1, Math.sin(latitude)*Math.sin(dec) + Math.cos(latitude)*Math.cos(dec)*Math.cos(ha)))) / rad;
 const azimuth = (Math.atan2(Math.sin(ha), Math.cos(ha)*Math.sin(latitude) - Math.tan(dec)*Math.cos(latitude)) / rad + 180 + 360) % 360;
 return { elevation, azimuth, rising: ha < 0 };
}
export function lightPhase(elevation: number, rising: boolean): LightPhase {
 if (elevation < -6) return "night";
 if (elevation < 0) return rising ? "dawn" : "dusk";
 if (elevation < 6) return "golden hour";
 return "day";
}
// Interpolate continuously across the horizon rather than jumping at phase boundaries.
export function lightColors(elevation: number) {
 const stops = [ {e:-12, wall:[54,64,91], sky:[27,39,76], shadow:0.43}, {e:-6, wall:[103,97,119], sky:[78,83,126], shadow:0.30}, {e:0, wall:[225,161,127], sky:[238,158,133], shadow:0.16}, {e:6, wall:[247,219,174], sky:[168,207,218], shadow:0.08}, {e:25, wall:[255,237,203], sky:[164,215,230], shadow:0.04} ];
 const i = Math.max(0, stops.findIndex(s => elevation <= s.e));
 const hi = elevation > stops[stops.length-1].e ? stops.length-1 : i;
 const a = stops[Math.max(0, hi-1)], b = stops[hi];
 const t = a === b ? 0 : Math.max(0, Math.min(1, (elevation-a.e)/(b.e-a.e)));
 const color = (x: number[], y: number[]) => `rgb(${x.map((v,j) => Math.round(v + (y[j]-v)*t)).join(",")})`;
 return { wall: color(a.wall,b.wall), sky: color(a.sky,b.sky), shadow: a.shadow+(b.shadow-a.shadow)*t };
}
