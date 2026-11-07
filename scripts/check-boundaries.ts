import { execFileSync } from "node:child_process";
import config from "../ownership.json";
import { violations, type Ownership } from "./boundaries";
const ownership: Ownership = config;
const args = process.argv.slice(2);
function arg(name: string) { const i = args.indexOf(name); if (i < 0) return undefined; if (!args[i + 1] || args[i + 1].startsWith("--")) throw new Error(`Missing value for ${name}`); return args[i + 1]; }
try {
 let base = arg("--base") ?? "origin/main";
 if (!arg("--base")) { try { execFileSync("git", ["rev-parse", "--verify", base], { stdio: "ignore" }); } catch { base = "main"; } }
 const owner = arg("--owner") ?? Object.entries(ownership.owners).find(([, v]) => v.usernames.includes(process.env.GITHUB_ACTOR ?? ""))?.[0] ?? "";
 if (!owner || !config.owners[owner as keyof typeof config.owners]) throw new Error("Unknown owner; provide --owner or configure GITHUB_ACTOR");
 const output = execFileSync("git", ["diff", "--no-renames", "--name-only", "-z", `${base}...HEAD`], { encoding: "utf8" });
 const files = output.split("\0").filter(Boolean); const denied = violations(files, owner, config, process.env.ALLOW_CROSS_OWNER === "1");
 console.log(`Boundary check: ${owner}, ${files.length} changed file(s), base ${base}`);
 if (denied.length) { console.error(`Not allowed:\n${denied.join("\n")}`); process.exitCode = 1; } else console.log("Boundary check passed");
} catch (error) { console.error(`Boundary check failed: ${error instanceof Error ? error.message : "unknown error"}`); process.exitCode = 1; }
