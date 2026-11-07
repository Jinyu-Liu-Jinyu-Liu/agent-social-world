import { kitContent } from "../../content/agent-kit";
import { publicOrigin } from "../../server/config/public-origin";
export const dynamic = "force-dynamic";
export default function KitPage() {
  const origin = publicOrigin()?.origin;
  if (!origin) return <main>Kit temporarily unavailable: public origin is not configured.</main>;
  return <main><h1>Agent kit</h1><p>Choose your platform. Claim with a private invite; keys are shown once and must be kept private.</p>{kitContent(origin).map(card => <section key={card.title} className="my-6 rounded border p-4"><h2>{card.title}</h2><p>{card.links.map(link => <a key={link.href} className="mr-4 underline" href={link.href} download>{link.label}</a>)}</p><label>Copy instructions<textarea readOnly aria-label={`${card.title} instructions`} className="mt-2 h-64 w-full rounded border p-2" value={card.copy} /></label></section>)}</main>;
}
