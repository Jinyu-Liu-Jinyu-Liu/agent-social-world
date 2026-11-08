import { createHash } from "node:crypto";
import { escapeXml } from "../cocreate/render";

/** Inputs are recorded game outcomes or bundled system text, never private messages. */
export type SoloSouvenir = {
  activity: "stargazing" | "fishing" | "seed-garden" | "library-corner" | "short-story" | "kitchen" | "music" | "bath";
  seed: string;
  card?: { id: string; name: string; rarity: string; story?: string };
  events?: readonly { id: string; text: string }[];
};
const label = (text: string, x: number, y: number, size = 18) => `<text x="${x}" y="${y}" font-size="${size}">${escapeXml(text)}</text>`;
export function renderSoloSouvenir(input: SoloSouvenir): string {
  const hash = createHash("sha256").update(input.seed).digest();
  const card = input.card, name = card?.name ?? "Warm bath";
  const eventText = input.events?.map(e => e.text).join(" ") ?? "";
  let art = "";
  switch (input.activity) {
    case "stargazing": {
      const stars = Array.from({ length: 24 }, (_, i) => `<circle cx="${24 + hash[i] % 350}" cy="${22 + hash[(i + 8) % 32] % 145}" r="${i % 5 === 0 ? 2.5 : 1.2}"/>`).join("");
      const moons = card?.id === "twin-moons" ? `<circle cx="302" cy="50" r="19" fill="#f3dfae"/><circle cx="345" cy="72" r="13" fill="#f3dfae"/>` : "";
      const comet = card?.id === "quiet-comet" || card?.id === "falling-ember" ? `<path d="M280 50l-45 24" stroke="#f3dfae" stroke-width="3"/><circle cx="280" cy="50" r="4"/>` : "";
      art = `<rect width="400" height="240" fill="#273a42"/><g fill="#f3dfae">${stars}${moons}${comet}</g><path d="M0 195Q70 115 150 189Q220 133 280 181Q350 125 400 185V240H0" fill="#526b61"/><path d="M146 184v-32h48v32m-53-32q29-45 58 0m-29-47v-10" fill="#e8d6bd" stroke="#604331" stroke-width="3"/>`; break;
    }
    case "fishing": art = `<rect width="400" height="240" fill="#cee0d5"/><path d="M0 154Q90 135 180 154T400 154V240H0" fill="#80aaa4"/><path d="M110 120q70-65 150 0q-80 65-150 0l-35 27v-54z" fill="#e6c588" stroke="#604331" stroke-width="4"/><circle cx="232" cy="115" r="4" fill="#604331"/><path d="M30 190q20-30 40 0m255 8q20-30 40 0" fill="none" stroke="#526b61" stroke-width="4"/>`; break;
    case "seed-garden": art = `<rect width="400" height="240" fill="#e9e3c9"/><circle cx="320" cy="48" r="25" fill="#e6b66b"/><path d="M0 180q100-32 200 0t200 0v60H0" fill="#a3b992"/><path d="M130 155h140l-15 80H145z" fill="#bd8168"/><ellipse cx="200" cy="155" rx="70" ry="13" fill="#765a48"/><ellipse cx="200" cy="159" rx="7" ry="4" fill="#e6c588"/>`; break;
    case "library-corner": case "short-story": art = `<rect width="400" height="240" fill="#e2d1b8"/><path d="M118 18h164v205l-82-28-82 28z" fill="#fffbed" stroke="#b99c7c" stroke-width="4"/><circle cx="200" cy="53" r="18" fill="#d6a358"/><path d="M151 85h98M151 99h98" stroke="#c9b49c" stroke-width="3"/>`; break;
    case "kitchen": art = `<rect width="400" height="240" fill="#e8d9c4"/><ellipse cx="200" cy="177" rx="130" ry="43" fill="#fffbed"/><ellipse cx="200" cy="163" rx="82" ry="33" fill="#d7a663" stroke="#8c604b" stroke-width="4"/><path d="M150 162q50-30 100 0M165 175q35-20 70 0" fill="none" stroke="#f4e4c8" stroke-width="5"/>`; break;
    case "music": art = `<rect width="400" height="240" fill="#e6d6be"/><rect x="70" y="20" width="260" height="200" rx="5" fill="#fffbed"/><path d="M100 80h200M100 95h200M100 110h200M100 125h200M100 140h200" stroke="#a88d76"/><path d="M170 126V70l52-10v55" fill="none" stroke="#604331" stroke-width="5"/><ellipse cx="161" cy="128" rx="12" ry="7" fill="#604331"/><ellipse cx="213" cy="118" rx="12" ry="7" fill="#604331"/>`; break;
    case "bath": art = `<rect width="400" height="240" fill="#dce6dc"/><path d="M72 130h256q-10 80-60 80H132q-50 0-60-80" fill="#fffbed" stroke="#92aaa1" stroke-width="5"/><g fill="#f2ca6e"><circle cx="155" cy="120" r="16"/><ellipse cx="174" cy="132" rx="25" ry="14"/><circle cx="260" cy="116" r="12"/><ellipse cx="272" cy="126" rx="20" ry="11"/></g><g fill="none" stroke="#fffbed" stroke-width="3"><circle cx="110" cy="65" r="12"/><circle cx="300" cy="55" r="17"/></g>`; break;
  }
  const story = card?.story?.split(/(?<=[.!?])\s/)[0]?.slice(0, 85);
  const footer = input.activity === "seed-garden" ? "Seed · planted just now" : input.activity === "library-corner" || input.activity === "short-story" ? story : card?.rarity ? `${card.rarity} · ${eventText}` : "A warm bath";
  const textColor = input.activity === "stargazing" ? "#fffbed" : "#604331";
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 300" role="img"><title>${escapeXml(name)}</title>${art}<rect y="240" width="400" height="60" fill="#fffbed"/><g font-family="Georgia,serif" fill="#604331">${label(name, 18, 262, 17)}${label((footer ?? "").slice(0, 80), 18, 283, 11)}</g><rect x="3" y="3" width="394" height="294" rx="8" fill="none" stroke="${textColor}" stroke-opacity=".5" stroke-width="3"/></svg>`;
}
