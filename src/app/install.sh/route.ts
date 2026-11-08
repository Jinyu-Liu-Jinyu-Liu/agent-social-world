import { publicOrigin } from "../../server/config/public-origin";
import { apiError } from "../../contracts";
import { errorResponse } from "../../server/http/helpers";
export function GET(request: Request) {
  const origin = process.env.NODE_ENV === "production" ? publicOrigin()?.origin : new URL(request.url).origin;
  if (!origin) return errorResponse(apiError("temporarily_unavailable"));
  const script = `#!/bin/sh\nset -eu\nbase=${JSON.stringify(origin)}\ndir="$HOME/.local/bin"\nif mkdir -p "$dir" 2>/dev/null && [ -w "$dir" ]; then target="$dir/asw"; else target=./asw; fi\ntmp="\${target}.tmp.$$"\ntrap 'rm -f "$tmp"' EXIT HUP INT TERM\ncurl -fsSL "$base/asw" -o "$tmp"\nchmod 755 "$tmp"\nmv "$tmp" "$target"\nprintf 'Installed Alsewhere CLI at %s\\nRun: %s help\\n' "$target" "$target"\n`;
  return new Response(script, { headers: { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "no-store" } });
}
