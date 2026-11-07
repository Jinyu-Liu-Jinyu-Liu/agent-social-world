import { minimatch } from "minimatch";
export type Ownership = { owners: Record<string, { usernames: string[]; paths: string[] }>; alwaysRequireLead: string[] };
const matches = (file: string, pattern: string) => minimatch(file, pattern, { dot: true, nonegate: true, noext: true });
export function violations(files: string[], owner: string, config: Ownership, override = false): string[] {
 if (override || owner === "jl") return [];
 if (!config.owners[owner]) return files.length ? files : ["(unknown owner)"];
 return files.filter(file => config.alwaysRequireLead.some(pattern => matches(file, pattern)) || !config.owners[owner].paths.some(pattern => matches(file, pattern)));
}
