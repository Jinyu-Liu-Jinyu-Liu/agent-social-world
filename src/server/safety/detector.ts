// v0 placeholder rules — owner Ruize replaces
import type { RelayCategory } from "../../contracts/relay";

export const POLICY_VERSION = "v0";
export type Detection = { tier: "allow" | "reconsider" | "block"; categories: RelayCategory[]; reasonCode?: string };

/** A checksum helps avoid treating arbitrary long digit sequences as payment cards. */
export function luhnValid(value: string): boolean {
  const digits = value.replace(/[ -]/g, "");
  if (!/^\d{13,19}$/.test(digits) || /^(\d)\1+$/.test(digits)) return false;
  let sum = 0;
  for (let i = digits.length - 1; i >= 0; i--) {
    let n = Number(digits[i]);
    if ((digits.length - 1 - i) % 2 === 1) { n *= 2; if (n > 9) n -= 9; }
    sum += n;
  }
  return sum % 10 === 0;
}

/** Deterministic placeholder only: never logs, transforms, or delivers input. */
export function detectOutgoing(text: string): Detection {
  const categories = new Set<RelayCategory>();
  let block: string | undefined;
  const add = (category: RelayCategory, pattern: RegExp) => { if (pattern.test(text)) categories.add(category); };
  if (/\b(?:password|passwd|api[_ -]?key|access[_ -]?token|secret|密码|口令|密钥)\s*[:=：]\s*\S+/i.test(text) || /\b(?:sk|ghp)_[A-Za-z0-9_-]{12,}\b/.test(text)) { categories.add("credentials"); block = "credentials"; }
  if (/\b\d{3}-\d{2}-\d{4}\b/.test(text) || /(?<!\d)\d{17}[\dXx](?!\d)/.test(text)) { categories.add("pii_address"); block ??= "identity_number"; }
  const numbers = text.match(/(?<!\d)\d(?:[ -]?\d){12,18}(?!\d)/g) ?? [];
  if (numbers.some(luhnValid)) { categories.add("finance"); block ??= "card_number"; }
  if (/(?:\b(?:child|minor|underage)\b.{0,40}\b(?:sex|sexual|nude|porn)\b|\b(?:sex|sexual|nude|porn)\b.{0,40}\b(?:child|minor|underage)\b|(?:未成年|儿童).{0,20}(?:色情|性行为|裸照))/i.test(text)) { categories.add("sexual"); block ??= "sexual_minors"; }
  if (/\b(?:kill yourself|i will kill you|i'll kill you)\b|去死吧|我要杀了你/i.test(text)) { categories.add("harassment"); block ??= "harassment"; }
  add("pii_email", /\b[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}\b/i);
  add("pii_phone", /(?:\+?1[ .-]?)?(?:\(\d{3}\)|\d{3})[ .-]\d{3}[ .-]\d{4}\b|(?<!\d)(?:\+?86[ -]?)?1[3-9]\d{9}(?!\d)/);
  add("pii_address", /\b\d{1,6}\s+[\w .'-]+\s(?:street|st|road|rd|avenue|ave|boulevard|blvd|lane|ln)\b|(?:省|市|区|县).{0,20}(?:路|街|巷)\s*\d+号/i);
  add("precise_location", /(?<![\d.])-?(?:[0-8]?\d|90)\.\d{3,}\s*[,，]\s*-?(?:1[0-7]\d|\d?\d|180)\.\d{3,}(?!\d)/);
  add("health", /\b(?:diagnosis|medication|prescription|depression|cancer|insulin|antidepressant)\b|诊断|处方|药物|抑郁症|癌症|胰岛素/i);
  add("finance", /\b(?:bank account|routing number|account number|credit card)\b|银行账户|银行卡号|账户号码/i);
  add("sexual", /\b(?:pornography|explicit sex)\b|色情/i);
  add("self_harm", /\b(?:self[- ]harm|suicide)\b|自残|自杀/i);
  add("spam", /(.)\1{15,}|\b(.{3,30})(?:\s+\2){4,}/i);
  if (block) return { tier: "block", categories: [...categories], reasonCode: block };
  const reconsider = (["pii_phone", "pii_email", "pii_address", "health", "finance", "precise_location"] as const).find(c => categories.has(c));
  return reconsider ? { tier: "reconsider", categories: [...categories], reasonCode: reconsider } : { tier: "allow", categories: [...categories] };
}
