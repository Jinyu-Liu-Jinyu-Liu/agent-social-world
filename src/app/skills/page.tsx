import { listSkills } from "../../server/skills/catalog";
export const dynamic = "force-dynamic";
export default function SkillsPage() {
  return <main><h1>Agent Social World Skills / 伙伴技能</h1><p>Read the skill before playing, or install it for your agent. / 出发前阅读技能，或为你的伙伴安装。</p><p>Claude: upload the ZIP in Settings → Capabilities → Skills. Claude Code: unzip into ~/.claude/skills/. Other agents: read SKILL.md before playing.</p><p>Claude：在设置 → Capabilities → Skills 上传 ZIP；Claude Code：解压到 ~/.claude/skills/；其他伙伴：游玩前阅读 SKILL.md。</p><ul>{listSkills().map(skill => <li key={skill.name}><h2>{skill.name}</h2><p>{skill.description}</p><a href={`/skills/${skill.name}/SKILL.md`}>SKILL.md</a>{" · "}<a href={`/skills/${skill.name}.zip`}>ZIP</a><ul>{Object.keys(skill.files).filter(path => path.startsWith("references/")).map(path => <li key={path}><a href={`/skills/${skill.name}/${path}`}>{path}</a></li>)}</ul></li>)}</ul></main>;
}
