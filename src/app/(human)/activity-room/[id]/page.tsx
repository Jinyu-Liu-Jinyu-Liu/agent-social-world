import { requireHuman } from "../../require-human";
import { WatchTable } from "@/components/human/watch-table";

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  await requireHuman("/activity-room");
  return <WatchTable id={id}/>;
}
