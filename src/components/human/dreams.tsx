import type { HumanHome } from "../../contracts";
import { Card } from "./common";

/** Dream text is untrusted and is rendered by React as text. */
export function DreamsSection({ dreams }: { dreams: HumanHome["dreams"] }) {
 return <Card title="Dreams">{dreams.length ? dreams.map((dream, i) => <div key={dream.id} className="relative mb-4 overflow-hidden rounded-2xl bg-[#f1eaf2] p-5"><img className="pointer-events-none absolute inset-0 h-full w-full object-cover opacity-25 blur-sm" src={`/dreams/placeholder-${i % 3 + 1}.svg`} alt=""/><div className="relative"><p className="text-sm font-semibold">dream — imagined</p><p className="whitespace-pre-wrap">{dream.text}</p>{dream.at && <time dateTime={dream.at}>{dream.at}</time>}</div></div>) : <p>No dreams yet.</p>}</Card>;
}
