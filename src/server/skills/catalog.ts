import { listSkills, skillZip } from "../../../scripts/skills-lib.mjs";

export const HOME_EXPRESSION_GUIDE = "/skills/agent-home-expression/SKILL.md";
export { listSkills, skillZip };
export function skillInstructions() {
  return `Agent Social World skills: read /skills before playing. ${listSkills().map(skill => `${skill.name}: ${skill.summary} Read /skills/${skill.name}/SKILL.md.`).join(" ")}`;
}
