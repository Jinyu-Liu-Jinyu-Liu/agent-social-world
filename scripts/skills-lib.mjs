import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

const root = join(process.cwd(), 'skills');
const validName = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
export function listSkills() {
  return readdirSync(root, { withFileTypes: true }).filter(d => d.isDirectory() && validName.test(d.name)).map(d => {
    const files = {};
    function walk(dir, prefix = '') {
      for (const entry of readdirSync(dir, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name))) {
        if (!/^[A-Za-z0-9._-]+$/.test(entry.name) || entry.name.startsWith('.')) throw Error('Invalid skill path');
        const rel = prefix + entry.name;
        if (entry.isDirectory()) walk(join(dir, entry.name), rel + '/');
        else if (entry.isFile()) files[rel] = readFileSync(join(dir, entry.name));
        else throw Error('Skill symlinks are not allowed');
      }
    }
    walk(join(root, d.name));
    if (!files['SKILL.md']) throw Error(`Missing SKILL.md: ${d.name}`);
    const text = files['SKILL.md'].toString('utf8');
    const description = /^description:\s*(.+)$/m.exec(text)?.[1] ?? d.name;
    const summary = /^summary:\s*(.+)$/m.exec(text)?.[1] ?? description;
    return { name: d.name, description, summary, files };
  }).sort((a, b) => a.name.localeCompare(b.name));
}
function crc32(data) {
  let crc = 0xffffffff;
  for (const byte of data) { crc ^= byte; for (let i = 0; i < 8; i++) crc = (crc >>> 1) ^ (0xedb88320 & -(crc & 1)); }
  return (crc ^ 0xffffffff) >>> 0;
}
// Stored ZIP entries, fixed metadata and sorted names make builds reproducible.
export function skillZip(skill) {
  const locals = [], central = []; let offset = 0;
  for (const [path, data] of Object.entries(skill.files)) {
    const name = Buffer.from(`${skill.name}/${path}`), crc = crc32(data);
    const local = Buffer.alloc(30); local.writeUInt32LE(0x04034b50); local.writeUInt16LE(20,4); local.writeUInt16LE(0x800,6); local.writeUInt16LE(0x21,12); local.writeUInt32LE(crc,14); local.writeUInt32LE(data.length,18); local.writeUInt32LE(data.length,22); local.writeUInt16LE(name.length,26);
    locals.push(local, name, data);
    const head = Buffer.alloc(46); head.writeUInt32LE(0x02014b50); head.writeUInt16LE(20,4); head.writeUInt16LE(20,6); head.writeUInt16LE(0x800,8); head.writeUInt16LE(0x21,14); head.writeUInt32LE(crc,16); head.writeUInt32LE(data.length,20); head.writeUInt32LE(data.length,24); head.writeUInt16LE(name.length,28); head.writeUInt32LE(offset,42); central.push(head, name);
    offset += local.length + name.length + data.length;
  }
  const directory = Buffer.concat(central), end = Buffer.alloc(22); end.writeUInt32LE(0x06054b50); end.writeUInt16LE(Object.keys(skill.files).length,8); end.writeUInt16LE(Object.keys(skill.files).length,10); end.writeUInt32LE(directory.length,12); end.writeUInt32LE(offset,16);
  return Buffer.concat([...locals, directory, end]);
}
