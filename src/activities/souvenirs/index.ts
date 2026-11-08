import { createHash } from "node:crypto";

/** Only recorded card identity is interpreted; participant prose is never rendered. */
export type SoloSouvenir = {
  activity: "stargazing" | "fishing" | "seed-garden" | "library-corner" | "short-story" | "kitchen" | "music" | "bath" | "cinema" | "story-corner" | "mountain-trail" | "night-sky-walk" | "museum";
  seed: string;
  card?: { id: string; name: string; rarity: string; story?: string };
  events?: readonly { id: string; text: string }[];
};

// Decorative glints only: card rarity is selected by the activity engine, never here.
// In 256 equally likely hash values: common 0/256, rare 64/256,
// epic 128/256, legendary 192/256. They do not represent real events.
const glintThreshold: Record<string, number> = { common: 0, rare: 64, epic: 128, legendary: 192 };
const colors: Record<string, string> = { '.': 'none', k: '#604331', w: '#fffbed', y: '#e6c588', g: '#526b61', b: '#80aaa4', p: '#bd8168', v: '#a491bd' };
function pixels(rows: readonly string[], x: number, y: number, size: number, substitutions: Record<string, string> = {}): string {
  return rows.flatMap((row, yy) => [...row].map((c, xx) => c === '.' ? '' : `<rect x="${x + xx * size}" y="${y + yy * size}" width="${size}" height="${size}" fill="${substitutions[c] ?? colors[c]}"/>`)).join('');
}
const fish = ['....kkkkkk....','..kkyyyyyykk..','.kyyyyyyyyyykk','kyyyyyyyywkykk','kyyyyyyyyyyykk','.kyyyyyyyyykk.','..kkyyyyyykk..','....kkkkkk....'];
const moon = ['..kkk..','.kyyyk.','kyyyyyk','kyyyyyk','kyyyyyk','.kyyyk.','..kkk..'];
const sprout = ['....g....','..gg.gg..','.ggggggg.','...ggg...','....g....','....g....'];
const book = ['.kkkkkkkkkk.','kwwwwkkwwwwk','kwwwwkkwwwwk','kwgwwkkwwgwk','kwwwwkkwwwwk','kwgwwkkwwgwk','kwwwwkkwwwwk','.kkkkkkkkkk.'];

export function renderSoloSouvenir(input: SoloSouvenir): string {
  const hash = createHash('sha256').update(input.seed).digest();
  const id = input.card?.id ?? '';
  let background = '#e9e3c9', art = '';
  if (input.activity === 'stargazing' || input.activity === 'night-sky-walk') {
    background = '#273a42';
    // Stars are background texture, not a generated observation or named constellation.
    art = Array.from({ length: 18 }, (_, i) => `<rect x="${4 + hash[i] % 90}" y="${4 + hash[i + 8] % 49}" width="1" height="1" fill="#e6c588"/>`).join('');
    if (id === 'twin-moons') art += pixels(moon, 60, 10, 2) + pixels(moon, 78, 23, 1);
    if (id === 'quiet-comet' || id === 'falling-ember') art += '<path d="M55 30h5v-2h5v-2h4v4h-4v2h-5v2h-5z" fill="#e6c588"/>';
    if (id === 'swan-constellation') art += '<path d="M34 17v20M23 25h22M29 31h10" fill="none" stroke="#fffbed" stroke-width="1"/>';
    art += '<path d="M0 68h10v-4h10v-4h10v4h10v4h10v-5h10v-4h10v4h10v5h10v-3h10v35H0z" fill="#526b61"/>';
  } else if (input.activity === 'fishing') {
    background = '#cee0d5';
    art = '<path d="M0 70h100v30H0z" fill="#80aaa4"/>' + pixels(fish, 18, 23, 5, { y: ['#d8d4c4', '#bd8168', '#80aaa4', '#e6c588'][createHash('sha256').update(id).digest()[0] % 4] });
  } else if (input.activity === 'seed-garden') {
    art = '<path d="M0 80h100v20H0z" fill="#a3b992"/><path d="M27 68h46v8h-4v20H31V76h-4z" fill="#bd8168"/><path d="M27 68h46v5H27z" fill="#604331"/>';
    // A seed remains a seed; a named sprout or plant is drawn above the soil.
    if (!id.includes('sprout')) art += '<rect x="48" y="67" width="5" height="3" fill="#e6c588"/>';
    else art += pixels(sprout, 32, 36, 4);
  } else if (input.activity === 'library-corner' || input.activity === 'short-story' || input.activity === 'story-corner') {
    background = '#e2d1b8'; art = pixels(book, 14, 20, 6);
  } else if (input.activity === 'mountain-trail') {
    background = '#cee0d5'; art = '<path d="M0 82h9V70h9V58h9V46h9V34h9v12h9v12h9v12h9v12h28v18H0z" fill="#526b61"/><path d="M28 58h9V46h9v12h9v10H28z" fill="#fffbed"/>';
  } else if (input.activity === 'cinema') {
    background = '#e2d1b8'; art = '<path d="M16 22h68v48H16z" fill="#604331"/><path d="M22 28h56v36H22z" fill="#fffbed"/><path d="M30 78h40v5H30z" fill="#604331"/>';
  } else if (input.activity === 'museum') {
    background = '#e9e3c9'; art = '<path d="M15 28h70v6H15zM20 34h8v42h-8zM46 34h8v42h-8zM72 34h8v42h-8zM15 76h70v7H15z" fill="#604331"/>';
  } else if (input.activity === 'kitchen') {
    background = '#e8d9c4'; art = '<path d="M16 68h68v8H16z" fill="#604331"/><path d="M20 60h60v12H20z" fill="#fffbed"/><path d="M29 48h42v15H29z" fill="#d7a663"/><path d="M34 44h32v4H34z" fill="#604331"/>';
  } else if (input.activity === 'music') {
    background = '#e6d6be'; art = '<path d="M42 22h6v37h-6zM48 22h23v6H48zM65 22h6v28h-6zM31 55h17v9H31zM54 46h17v9H54z" fill="#604331"/>';
  } else {
    background = '#dce6dc'; art = '<path d="M18 51h64v8h-4v21h-5v5H27v-5h-5V59h-4z" fill="#604331"/><path d="M24 56h52v20h-4v4H28v-4h-4z" fill="#fffbed"/>';
  }
  if (hash[31] < (glintThreshold[input.card?.rarity ?? ''] ?? 0)) art += '<path d="M9 10h2v3h3v2h-3v3H9v-3H6v-2h3z" fill="#fffbed"/>';
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100" role="img" aria-label="Activity souvenir" shape-rendering="crispEdges"><rect width="100" height="100" fill="${background}"/>${art}<rect x="1" y="1" width="98" height="98" fill="none" stroke="#604331" stroke-width="2"/></svg>`;
}
