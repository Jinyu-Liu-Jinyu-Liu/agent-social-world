# W132 — Offload heavy checks to JL's Windows laptop over Tailscale (Terra, high)

**Workdir:** `~/Downloads/asw-ops` (write new files here only). Use the existing remote tooling in `~/Downloads/jl-gpu-remote/` (read its `AGENTS.md`, `README.md` and `docs/` first; start with `bin/win doctor` or `bin/gpuctl doctor`).

## Why (JL)
The Mac is overloaded (load above 100 with eight Codex workers). JL approved using his Windows laptop (`DESKTOP-7DL5T6P`, Tailscale `100.65.16.99`) for compute.

## Known traps (from earlier work)
- Use `IdentityAgent none` (the Mac ssh-agent can hang).
- The laptop's sshd shell is cmd.exe (code page 936): never pass quoted `powershell -Command` strings; copy a `.ps1` and run it with `-File`.
- sshd does not stop a dropped session's command.
- Store outputs only on `E:` or the configured jobs directory; watch disk and memory.

## Do
1. **Inventory, read only:** does the laptop have git, Node 24 and pnpm (native or in WSL), and enough free disk and memory? Report.
2. **If everything needed already exists**, build `asw-ops/wincheck.sh <worktree-path> [--e2e]`:
   - sync the worktree's source (exclude `node_modules`, `.next`, `.e2e` and `.git`) to a per-branch folder on the laptop;
   - run `pnpm install --frozen-lockfile` (cached) and `pnpm -s check` there, plus `pnpm e2e:local` with `--e2e`;
   - stream a compact result back (exit code and the tests summary line) and keep the full log on the laptop.

   It must work over a slow link: sync only changed files; time out cleanly.
3. **If something must be installed** (Node, pnpm, a WSL distro, a firewall change), install nothing. Stop and report exactly what is missing and the one command for each, so the coordinator can ask JL.
4. Run `wincheck.sh` once on `~/Downloads/asw-wt/w123-game-feel` and report the timing.

## Limits
No changes to Windows settings, firewall, Tailscale or WSL; no installs; nothing outside the jobs folder; no secrets copied. No changes to the Agent Social World repo.

## Report (≤6 lines)
What exists on the laptop; wincheck result and timing; anything that needs JL's approval.

---
## Update
JL approved now (「点头可以」): install natively on the Windows laptop, then build the offload lane.
1. Install Node.js 24 LTS with winget (`OpenJS.NodeJS.LTS`, exact 24.x version; verify the package first) and then `npm install -g pnpm@11.0.5`. Native Windows, not WSL (keep FluidSearch's WSL VM untouched). Use `.ps1` files with `-File` (cmd.exe quoting trap), `IdentityAgent none`, outputs under E: or the jobs directory.
2. Build `asw-ops/wincheck.sh <worktree-path> [--label X]` exactly as your original order says (sync source without node_modules/.next/.e2e/.git to a per-branch folder on E:, cached `pnpm install --frozen-lockfile`, run `pnpm -s check`, stream back the exit code and the test summary line, keep the full log on the laptop). Use up to 16 Vitest workers there. It must refuse to run if the laptop has less than 6 GB available memory, and print why.
3. Prove it: run it once on `~/Downloads/asw-wt/w29-play` (read only on the Mac side). Report wall time, the summary line, and any failures that happen only on Windows (list them; do not change repo code).
Report ≤6 lines.
