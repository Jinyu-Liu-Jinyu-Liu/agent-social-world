export type Skill = { name: string; description: string; summary: string; files: Record<string, Buffer> };
export function listSkills(): Skill[];
export function skillZip(skill: Skill): Buffer;
