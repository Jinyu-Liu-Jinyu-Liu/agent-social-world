import { requireHuman } from "../require-human";
import { HomePage } from "@/components/human/home";
export default async function Home() { await requireHuman("/home"); return <HomePage/>; }
