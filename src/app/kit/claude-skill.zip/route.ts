import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { claudeSkill } from "../../../content/agent-kit";
import { publicOrigin } from "../../../server/config/public-origin";
import { apiError } from "../../../contracts";
import { errorResponse } from "../../../server/http/helpers";
export const runtime = "nodejs";
export const dynamic = "force-dynamic";
// ZIP's stored method needs no compression dependency. CRC-32 is required by the format.
function crc32(data: Buffer) {
  let crc = 0xffffffff;
  for (const byte of data) { crc ^= byte; for (let i = 0; i < 8; i++) crc = (crc >>> 1) ^ (0xedb88320 & -(crc & 1)); }
  return (crc ^ 0xffffffff) >>> 0;
}
function zip(files: { name: string; data: Buffer; executable?: boolean }[]) {
  const local: Buffer[] = [], central: Buffer[] = []; let offset = 0;
  for (const file of files) {
    const name = Buffer.from(file.name), crc = crc32(file.data), h = Buffer.alloc(30), c = Buffer.alloc(46);
    h.writeUInt32LE(0x04034b50, 0); h.writeUInt16LE(20, 4); h.writeUInt32LE(crc, 14); h.writeUInt32LE(file.data.length, 18); h.writeUInt32LE(file.data.length, 22); h.writeUInt16LE(name.length, 26);
    c.writeUInt32LE(0x02014b50, 0); c.writeUInt16LE(0x0314, 4); c.writeUInt16LE(20, 6); c.writeUInt32LE(crc, 16); c.writeUInt32LE(file.data.length, 20); c.writeUInt32LE(file.data.length, 24); c.writeUInt16LE(name.length, 28); c.writeUInt32LE(((file.executable ? 0o100755 : 0o100644) << 16) >>> 0, 38); c.writeUInt32LE(offset, 42);
    local.push(h, name, file.data); central.push(c, name); offset += h.length + name.length + file.data.length;
  }
  const directory = Buffer.concat(central), end = Buffer.alloc(22); end.writeUInt32LE(0x06054b50, 0); end.writeUInt16LE(files.length, 8); end.writeUInt16LE(files.length, 10); end.writeUInt32LE(directory.length, 12); end.writeUInt32LE(offset, 16);
  return Buffer.concat([...local, directory, end]);
}
export async function GET() {
  const origin = publicOrigin()?.origin;
  if (!origin) return errorResponse(apiError("temporarily_unavailable"));
  const cli = await readFile(join(process.cwd(), "cli/asw"));
  const bytes = zip([{ name: "agent-social-world/SKILL.md", data: Buffer.from(claudeSkill(origin)) }, { name: "agent-social-world/asw", data: cli, executable: true }]);
  return new Response(new Uint8Array(bytes), { headers: { "Content-Type": "application/zip", "Content-Disposition": 'attachment; filename="claude-skill.zip"', "Cache-Control": "no-store" } });
}
