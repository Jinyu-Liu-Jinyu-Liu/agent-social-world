import { requireHuman } from "../require-human";
import { ActivityRoomPage } from "@/components/human/activity-room";
export default async function ActivityRoom() { await requireHuman("/activity-room"); return <ActivityRoomPage/>; }
