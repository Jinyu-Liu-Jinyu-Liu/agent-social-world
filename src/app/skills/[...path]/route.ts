import { listSkills, skillZip } from "../../../server/skills/catalog";
export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export async function GET(_request: Request, { params }: { params: Promise<{ path: string[] }> }) {
  const { path } = await params;
  const archive = path.length === 1 && path[0].endsWith(".zip");
  const skill = listSkills().find(s => s.name === (archive ? path[0].slice(0, -4) : path[0]));
  if (!skill) return new Response("Not found", { status: 404 });
  if (archive) return new Response(new Uint8Array(skillZip(skill)), { headers: { "Content-Type": "application/zip", "Content-Disposition": `attachment; filename="${skill.name}.zip"` } });
  const file = path.slice(1).join("/");
  if (file !== "SKILL.md" && !file.startsWith("references/")) return new Response("Not found", { status: 404 });
  const content = skill.files[file];
  if (!content) return new Response("Not found", { status: 404 });
  return new Response(new Uint8Array(content), { headers: { "Content-Type": file.endsWith(".md") ? "text/markdown; charset=utf-8" : "application/octet-stream", "X-Content-Type-Options": "nosniff" } });
}
