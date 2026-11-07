import { Avatar } from "../../components/human/avatars";
import { Cottage } from "../../components/human/cottage";
import { skin, type SkinSlot } from "../../components/human/skin";
import type { Species } from "../../contracts";
import { renderArtifactSvg } from "../../activities/scenario-engine";


function Preview({ slot }: { slot: SkinSlot }) {
 const src = skin[slot];
 if (src) return <img src={src} alt={slot} className="max-h-48 max-w-full"/>;
 if (slot.startsWith("avatar.")) return <Avatar species={slot.slice(7) as Species}/>;
 if (slot.startsWith("cottage.")) return <Cottage sleeping={false} away={false}/>;
 if (slot.startsWith("postcard.")) { const destination = slot === "postcard.glass_greenhouse" ? "Glass Greenhouse" : slot === "postcard.rooftop_cinema" ? "Rooftop Cinema" : "Old Station"; const postcard = renderArtifactSvg({ title: "Midnight Post Office", destination, date: "2026-11-07", lines: [] }); return <img src={`data:image/svg+xml,${encodeURIComponent(postcard)}`} alt="Built-in postcard" className="max-h-48 max-w-full"/>; }
 if (slot === "letter.paper") return <div className="rounded-xl border border-[#e3c6a4] bg-[#fffdf7] p-4 shadow-sm">✉ Letter paper</div>;
 return <svg viewBox="0 0 100 100" className="h-32 w-32" aria-label="Built-in plaza"><circle cx="50" cy="50" r="50" fill="#e1ead2"/><circle cx="50" cy="50" r="34" fill="none" stroke="#f5e7c7" strokeWidth="10"/><circle cx="50" cy="50" r="10" fill="#b38b6e"/><circle cx="50" cy="50" r="8" fill="#a9d4d0"/><g fill="#87a778"><circle cx="17" cy="27" r="7"/><circle cx="81" cy="26" r="7"/><circle cx="17" cy="75" r="7"/><circle cx="82" cy="75" r="7"/></g><g stroke="#8b694e" strokeWidth="2" strokeLinecap="round"><path d="M17 32 V37 M81 31 V36 M17 80 V85 M82 80 V85"/><path d="M29 19 h10 M29 22 h10 M62 80 h10 M62 83 h10"/></g><circle cx="50" cy="50" r="4" fill="#e8f7ef"/><path d="M50 45 Q47 41 50 38 Q53 41 50 45" fill="#8fc6c3"/></svg>;
}
export default function SkinPage() { return <main className="text-[#4d3b30]"><h1 className="font-serif text-4xl font-bold text-[#604331]">Skin slots</h1><p>Preview each slot at desktop and phone widths.</p>{(Object.keys(skin) as SkinSlot[]).map(slot => <section key={slot} className="my-5 rounded-3xl border border-[#e5d2b7] bg-[#fffaf1] p-4 shadow-[0_5px_20px_rgba(100,70,44,0.06)] sm:p-6"><h2 className="font-serif text-2xl font-semibold text-[#604331]">{slot}</h2><p className="break-all">{skin[slot] ?? "built-in"}</p><div className="grid gap-4">{["Desktop", "Phone"].map(label => <div key={label}><h3 className="font-semibold">{label}</h3><div className={label === "Phone" ? "w-full max-w-[390px] overflow-hidden" : "w-full max-w-[688px] overflow-hidden"}><Preview slot={slot}/></div></div>)}</div></section>)}</main>; }
