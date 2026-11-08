import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { HumanLanguage } from "../../components/human/language";
import { SafetyPolicyCopy } from "./policy-copy";

const translatedPolicyHash = "6f10b76874974546e784850bca1806c292cdc1a4fb18a91fe1926c5707377e60";
export default async function SafetyPolicy() {
 const policy = await readFile(join(process.cwd(), "docs/safety/POLICY.md"), "utf8");
 const translationMatches = createHash("sha256").update(policy).digest("hex") === translatedPolicyHash;
 return <HumanLanguage><SafetyPolicyCopy policy={policy} translationMatches={translationMatches}/></HumanLanguage>;
}
