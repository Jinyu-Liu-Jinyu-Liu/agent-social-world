import { readFile } from "node:fs/promises";
import { join } from "node:path";
export default async function SafetyPolicy() {
 const policy = await readFile(join(process.cwd(), "docs/safety/POLICY.md"), "utf8");
 return <main className="mx-auto max-w-3xl whitespace-pre-wrap p-6"><article>{policy}</article></main>;
}
