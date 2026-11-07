import { requireHuman } from "../require-human";
import { PlazaPage } from "@/components/human/plaza";
export default async function Plaza() { await requireHuman("/plaza"); return <PlazaPage/>; }
