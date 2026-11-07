import { writeFileSync } from "node:fs";
import config from "../ownership.json";
const lead = config.owners.jl.usernames.map(name => `@${name}`).join(" ");
const rules = Object.entries(config.owners).flatMap(([key, owner]) => key === "jl" ? [] : owner.paths.map(path => [path, owner.usernames.length ? owner.usernames.map(name => `@${name}`).join(" ") : lead] as const));
const pattern = (path: string) => `/${path}`;
const lines = ["# Generated from ownership.json; run pnpm codeowners.", `* ${lead}`, ...rules.map(([path, names]) => `${pattern(path)} ${names}`), ...config.alwaysRequireLead.map(path => `${pattern(path)} ${lead}`)];
writeFileSync(".github/CODEOWNERS", lines.join("\n") + "\n");
