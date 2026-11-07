import { spawnSync } from "node:child_process";

function run(args) {
  const result = spawnSync("pnpm", args, { stdio: "inherit" });
  if (result.error) throw result.error;
  if (result.status !== 0) process.exit(result.status ?? 1);
}
if (["production", "preview"].includes(process.env.VERCEL_ENV) && (process.env.DATABASE_URL_UNPOOLED || process.env.DATABASE_URL)) {
  run(["db:migrate"]);
}
run(["exec", "next", "build"]);
