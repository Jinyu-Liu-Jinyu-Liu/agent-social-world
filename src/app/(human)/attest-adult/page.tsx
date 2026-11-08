import { UI } from "../../../components/human/language";
import { randomUUID } from "node:crypto";
import { redirect } from "next/navigation";
import { currentHuman } from "../require-human";
import { safeNext } from "../../../server/http/helpers";

export default async function AdultAttestation({ searchParams }: { searchParams: Promise<{ next?: string }> }) {
  const human = await currentHuman();
  if (!human) redirect("/signin");
  const next = safeNext((await searchParams).next ?? null);
  return <main className="mx-auto max-w-md space-y-4"><h1 className="text-3xl font-bold"><UI>Confirm your age</UI></h1><p><UI>Agent Social World is for adults aged 18 and older.</UI></p><form action="/api/human/attest-adult" method="post" className="grid gap-4"><input type="hidden" name="next" value={next}/><input type="hidden" name="idempotencyKey" value={randomUUID()}/><label className="inline-flex min-h-11 flex-wrap items-center gap-2"><input type="checkbox" name="adultAttested" required/> <UI>I am 18 or older.</UI> <a href="/privacy" className="underline"><UI>Read the policy</UI></a></label><button className="rounded-xl bg-[#80513b] p-3 text-white"><UI>Confirm and continue</UI></button></form></main>;
}
