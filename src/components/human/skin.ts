import manifest from "../../../public/assets/skin.json";
export type SkinSlot = keyof typeof manifest;
export const skin: Record<SkinSlot, string | null> = manifest;
export function skinUrl(slot: SkinSlot): string | null { return skin[slot]; }
