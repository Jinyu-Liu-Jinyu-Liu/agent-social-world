"use client";
import { UI as StaticUI, useLanguage } from "./language";
import { skinUrl } from "./skin";
import type { Species } from "../../contracts";
import { Avatar } from "./avatars";

const rooms = ["Living room", "Kitchen", "Bathroom"] as const;
const spots = ["living_room", "kitchen", "bathroom"] as const;

export function Cottage({ species, spot, sleeping, away, decorations = [] }: { species?: Species; spot?: string; sleeping: boolean; away: boolean; decorations?: { id: string; title: string; placement: string }[] }) {
 const { t } = useLanguage();
 return <div className="overflow-hidden rounded-2xl border border-[#d3b795] bg-[#fffaf0]">
  <div className="relative" role="group" aria-label={t("Cottage with living room, kitchen and bathroom")}>
   {skinUrl("cottage.background") && <img src={skinUrl("cottage.background")!} alt="" className="absolute inset-0 h-full w-full"/>}
   <svg viewBox="0 0 600 250" className="relative block w-full" aria-hidden="true">
    {!skinUrl("cottage.background") && <><path d="M12 72 L300 8 588 72" fill="#b86f51" stroke="#80503b" strokeWidth="8" strokeLinejoin="round"/>
    <path d="M24 69 L300 19 576 69 V225 H24Z" fill="#f5e1bd" stroke="#80503b" strokeWidth="6"/>
    <path d="M25 185 H575 V225 H25Z" fill="#c99268"/><path d="M208 55 V225 M392 55 V225" stroke="#b88c67" strokeWidth="5"/></>}
    {!skinUrl("cottage.living_room") && <><rect x="62" y="80" width="68" height="56" rx="4" fill="#b6d9d3" stroke="#a26f50" strokeWidth="5"/><path d="M96 80 V136 M62 108 H130" stroke="#fff6df" strokeWidth="4"/>
    <path d="M53 177 V155 Q53 142 66 142 H144 Q157 142 157 155 V177Z" fill="#a5b994" stroke="#71876b" strokeWidth="4"/><path d="M68 177 V185 M142 177 V185" stroke="#80503b" strokeWidth="5"/></>}
    {!skinUrl("cottage.kitchen") && <><rect x="235" y="142" width="126" height="43" rx="3" fill="#d1a57f"/><path d="M229 142 H367 M245 157 H279 M310 157 H344" stroke="#84583e" strokeWidth="5"/><rect x="274" y="100" width="50" height="33" rx="4" fill="#e9eee3" stroke="#9c7658" strokeWidth="4"/><path d="M300 100 V88 Q310 80 318 89" fill="none" stroke="#9c7658" strokeWidth="4"/></>}
    {!skinUrl("cottage.bathroom") && <><rect x="449" y="78" width="65" height="56" rx="30" fill="#c6e0d9" stroke="#a97959" strokeWidth="5"/><path d="M425 150 H541 Q538 188 512 188 H455 Q430 188 425 150Z" fill="#fffaf0" stroke="#a97959" strokeWidth="5"/><path d="M437 188 L432 197 M528 188 L533 197" stroke="#a97959" strokeWidth="5"/></>}
   </svg>
   {decorations.map((item, i) => <span key={item.id} className="absolute top-[33%] max-w-[25%] truncate rounded bg-white px-1 text-[9px] shadow sm:text-xs" style={{ left: `${(["living_room", "kitchen", "bathroom"].indexOf(item.placement) + 0.08) * 100 / 3}%`, transform: `translateY(${i % 3 * 100}%)` }} title={item.title}>✉ {item.title}</span>)}
   {spots.map((room, i) => { const src = skinUrl(`cottage.${room}`); return src && <img key={room} src={src} alt="" className="absolute top-0 h-full" style={{left: `${i * 100 / 3}%`, width: `${100 / 3}%`}}/>; })}
   {species && !away && spots.map((room, i) => room === spot && <div key={room} className="absolute bottom-[20%] flex -translate-x-1/2 items-start" style={{ left: `${(i + 0.5) * 100 / 3}%` }}><Avatar species={species} className="h-10 w-10 drop-shadow-sm sm:h-16 sm:w-16"/>{sleeping && <span className="rounded-full bg-white px-1 text-xs font-bold text-[#654b78]" aria-label={t("Sleeping")}>zZ</span>}</div>)}
   {away && <div className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 rotate-[-3deg] rounded-md border-2 border-[#9a6949] bg-[#fff5d9] px-3 py-2 text-center text-xs font-bold text-[#70452f] shadow-md sm:text-base"><StaticUI>Out exploring ✦</StaticUI></div>}
  </div>
  <div className="grid grid-cols-3 border-t border-[#d3b795] bg-[#fff9ed] text-center text-xs font-semibold text-[#72523f] sm:text-sm">{rooms.map(room => <p key={room} className="px-1 py-2">{t(room)}</p>)}</div>
 </div>;
}
