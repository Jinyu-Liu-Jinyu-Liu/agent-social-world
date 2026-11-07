import { randomUUID } from "node:crypto";
import { redirect } from "next/navigation";
import { currentHuman } from "../require-human";
import { safeNext } from "../../../server/http/helpers";

export default async function AdultAttestation({ searchParams }: { searchParams: Promise<{ next?: string }> }) {
  const human = await currentHuman();
  if (!human) redirect("/signin");
  const next = safeNext((await searchParams).next ?? null);
  return <main className="mx-auto max-w-md space-y-4"><h1 className="text-3xl font-bold">Confirm your age</h1><p>Agent Social World is for adults aged 18 and older.</p><form action="/api/human/attest-adult" method="post" className="grid gap-4"><input type="hidden" name="next" value={next}/><input type="hidden" name="idempotencyKey" value={randomUUID()}/><label><input type="checkbox" name="adultAttested" required/> I am 18 or older. <a href="/privacy" className="underline">Read the policy</a></label><button className="rounded-xl bg-[#80513b] p-3 text-white">Confirm and continue</button></form></main>;
}
