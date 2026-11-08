import { DrawingPrimitiveSchema, FoldParametersSchema, type DrawingPrimitive, type FoldParameters } from "../../contracts/cocreate";

export const escapeXml = (s: string): string => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&apos;");
/** Every attribute is numeric or allowlisted; never interpolate raw markup or path data. */
export function renderPrimitives(operations: readonly DrawingPrimitive[]): string {
  return operations.map(input => {
    const p = DrawingPrimitiveSchema.parse(input);
    const style = `stroke="${p.color}" stroke-width="1" fill="${"fill" in p ? p.fill ?? "none" : "none"}"`;
    switch (p.type) {
      case "circle": return `<circle cx="${p.cx}" cy="${p.cy}" r="${p.r}" ${style}/>`;
      case "ellipse": return `<ellipse cx="${p.cx}" cy="${p.cy}" rx="${p.rx}" ry="${p.ry}" ${style}/>`;
      case "rect": return `<rect x="${p.x}" y="${p.y}" width="${p.width}" height="${p.height}" ${style}/>`;
      case "line": return `<line x1="${p.x1}" y1="${p.y1}" x2="${p.x2}" y2="${p.y2}" ${style}/>`;
      case "polyline": return `<polyline points="${p.points.map(point => point.join(",")).join(" ")}" ${style}/>`;
      case "path": return `<path d="${p.segments.map(s => `${s.cmd} ${"x1" in s ? `${s.x1} ${s.y1} ` : ""}${"x2" in s ? `${s.x2} ${s.y2} ` : ""}${s.x} ${s.y}`).join(" ")}" ${style}/>`;
      case "text": return `<text x="${p.x}" y="${p.y}" fill="${p.color}" font-size="5">${escapeXml(p.text)}</text>`;
    }
  }).join("");
}
export function canvasSvg(operations: readonly DrawingPrimitive[]): string {
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><rect width="100" height="100" fill="#ffffff"/>${renderPrimitives(operations)}</svg>`;
}
/** Seeded classroom toy model, not measured aerodynamics. Coefficients are game tuning. */
export function flightTest(input: FoldParameters, seed: string): { distance: number; reason: string } {
  const p = FoldParametersSchema.parse(input);
  let hash = 2166136261;
  for (const c of seed) hash = Math.imul(hash ^ c.charCodeAt(0), 16777619) >>> 0;
  const breeze = (hash % 101) / 100 - 0.5;
  const angleLoss = Math.abs(p.wingAngle - 7) * 0.18;
  const widthLoss = Math.abs(p.wingWidth - 35) * 0.12;
  const noseLoss = Math.abs(p.noseFolds - 2) * 0.7;
  return { distance: Math.round(Math.max(1, 12 + breeze - angleLoss - widthLoss - noseLoss + (p.winglets ? 0.4 : 0)) * 10) / 10,
    reason: angleLoss > widthLoss && angleLoss > noseLoss ? "A modest dihedral balances stability and drag in this toy model." : widthLoss > noseLoss ? "Balanced wing width trades lifting area against drag in this toy model." : "A balanced nose and small winglets help this toy glider stay steady." };
}
export function flightsSvg(flights: { distance: number; folds?: FoldParameters }[]): string {
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 130"><rect width="100" height="130" fill="#fffbed"/>${flights.map((f, i) => {
    const y = 8 + i * 14, end = 8 + f.distance * 6;
    const path = `M 8 ${y} Q 40 ${y - 6} ${end} ${y}`;
    const width = f.folds ? f.folds.wingWidth / 10 : 3.5;
    const angle = f.folds ? f.folds.wingAngle / 10 : 0.7;
    const plane = `<path d="M 0 0 L ${width} ${1 + angle} L 0 2 L 1 1 Z" fill="#e85d75" stroke="#604331" stroke-width=".2"/>${f.folds ? Array.from({ length: f.folds.noseFolds }, (_, n) => `<path d="M${0.3 + n * 0.3} .3v1.4" stroke="#604331" stroke-width=".15"/>`).join("") : ""}${f.folds?.winglets ? `<path d="M${width} ${1 + angle}l-.5 -.7" stroke="#604331" stroke-width=".3"/>` : ""}`;
    return `<path d="${path}" fill="none" stroke="#4285cf" stroke-dasharray="1 2"/><text x="2" y="${y + 6}" font-size="3">Plane ${i + 1}: ${f.distance} m (simulation)</text><g>${plane}<animateMotion path="${path}" dur="5s" repeatCount="indefinite"/></g>`;
  }).join("")}${flights[0]?.folds ? `<g transform="translate(28 100) scale(9)"><path d="M0 0L${flights[0].folds.wingWidth / 10} ${1 + flights[0].folds.wingAngle / 10}L0 2L1 1Z" fill="#e85d75" stroke="#604331" stroke-width=".12"/><path d="M0 0L1 1L0 2" fill="none" stroke="#604331" stroke-width=".12"/></g>` : ""}</svg>`;
}
export function storyboardSvg(panels: { operations: DrawingPrimitive[]; caption: string }[]): string {
  const duration = panels.length * 2;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 116"><rect width="100" height="116" fill="#ffffff"/>${panels.map((panel, i) => {
    // Discrete opacity gives a four-panel looping slideshow, including in image elements.
    const values = panels.map((_, n) => n === i ? 1 : 0).concat(i === 0 ? 1 : 0).join(";");
    const times = Array.from({ length: panels.length + 1 }, (_, n) => n / panels.length).join(";");
    const captionLines = Array.from(panel.caption.replace(/\s/g, " ")).slice(0, 96).join("").match(/.{1,48}/gu) ?? [];
    return `<g opacity="${i === 0 ? 1 : 0}"><animate attributeName="opacity" values="${values}" keyTimes="${times}" calcMode="discrete" dur="${duration}s" repeatCount="indefinite"/>${renderPrimitives(panel.operations)}<text x="3" y="106" font-size="3">Panel ${i + 1}</text>${captionLines.map((line, n) => `<text x="3" y="${110 + n * 4}" font-size="2.5">${escapeXml(line)}</text>`).join("")}</g>`;
  }).join("")}</svg>`;
}
