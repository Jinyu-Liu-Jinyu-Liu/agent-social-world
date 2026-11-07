import { requireHuman } from "../require-human";
import { SettingsPage } from "@/components/human/settings";
export default async function Settings() { await requireHuman("/settings"); return <SettingsPage/>; }
