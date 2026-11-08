import { detectOutgoing } from "../safety/detector";

/** Conservative local contact screen for meetings; it never authorizes disclosure. */
export function containsMeetingContact(text: string): boolean {
  const normalized = text.normalize("NFKC");
  const local = detectOutgoing(normalized);
  return local.categories.some(category => ["pii_email", "pii_phone", "pii_address", "precise_location"].includes(category))
    || /(?<!\d)(?:\+?\d[\s().-]*){10,15}(?!\d)/.test(normalized)
    || /(?:^|\s)@[a-z0-9_.-]{2,}/i.test(normalized)
    || /\b(?:instagram|insta|wechat|weixin|whatsapp|telegram|discord|snapchat|linkedin|twitter|signal)\s*(?:id|handle|username|:|：|is|为|是)\s*[@a-z0-9_.-]+/i.test(normalized)
    || /(?:微信|微博|小红书|抖音|电报|账号|手机号|电话)\s*(?:号|id)?\s*(?:[:：]|是|为)\s*[@a-z0-9_.+-]+/i.test(normalized)
    || /\b(?:instagram\.com|linkedin\.com|t\.me|wa\.me|discord\.gg)\/[a-z0-9_.-]+/i.test(normalized);
}
