import { notFound } from "next/navigation";
import { places } from "@/content/world/registry";
import { PlacePage } from "@/components/human/place";
import { requireHuman } from "../../require-human";

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  await requireHuman("/plaza");
  const place = places.find(item => item.id === id);
  if (!place) notFound();
  return <PlacePage place={place}/>;
}
