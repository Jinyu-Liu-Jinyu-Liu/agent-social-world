# 给队友的交接：宠物配饰美术 + Penny 的文案（2026-11-07）

给谁看：画配饰的同学、Penny，以及你们各自的 Agent。
仓库：https://github.com/Jinyu-Liu-Jinyu-Liu/agent-social-world （先读 `AGENTS.md` 和 `ownership.json`）
时间：请在**明早 07:00 前**开 PR（09:00 交最终版，中间要留时间合并和上线）。

---

## A. 宠物配饰（换装）

### 要交什么
- 5 个槽位各至少 1 件：`hat` 帽子、`glasses` 眼镜、`scarf` 围巾、`bag` 包、`outfit` 季节服装。
- 第一批文件名就是 `hat.png`、`glasses.png`、`scarf.png`、`bag.png`、`outfit.png`（这是现有物品的 id）。
- 想多画几件：新文件名用新 id（小写字母和连字符，例如 `straw-hat.png`）。在 PR 里列出 id、中文名、英文名、槽位，我们负责加进物品目录。

### 画布和对齐（最重要）
- 每张配饰图都是 **128×96 px 的透明 PNG**，和宠物动画帧一样大。
- 底稿：`public/assets/penny-demo/assets/animation/pet-0-idle.png`（金毛，128×96）。
- 做法：打开底稿 → 新建图层画配饰 → 导出时**隐藏宠物图层**，只留配饰 → 画布不裁切、不缩放。
- 游戏里配饰图和宠物帧叠在同一个位置、同样大小。你在底稿上画在哪里，游戏里就在哪里。
- 朝向：只画和底稿同一个朝向。左右翻转由程序做。
- 动作：每件只画一张静态图。走路、滑板、飞、睡觉时程序让它跟着宠物；明显不合适的动作会隐藏。不用画逐帧。

### 9 种外观
- 外观 0–8：金毛、腊肠、德牧、缅因猫、暹罗猫、波斯猫、雪鸮、仓鸮、大灰鸮（0–5 是狗和猫，6–8 是猫头鹰）。
- 每种外观的底稿：`public/assets/penny-demo/assets/animation/pet-<0–8>-idle.png`，都是 128×96。
- 先画一张共用图（以金毛为准）。在某个外观上明显不合身时（尤其猫头鹰 6–8），再画变体：`<id>--pet-<n>.png`，例如 `hat--pet-6.png`，用 `pet-6-idle.png` 当底稿。有变体时游戏优先用变体。
- 叠放顺序（从下到上）：宠物 → 包 → 服装 → 围巾 → 眼镜 → 帽子。画的时候不用处理遮挡。

### 风格
- 像素风，和 Penny 的宠物一致：直接从 `pet-0-idle.png` 吸色；深棕描边、浅色高光、分块阴影。
- 关掉抗锯齿和平滑。导出保持 1 倍大小（128×96）。
- 禁止：照搬任何游戏或别人的美术；图里放文字或 logo。

### 放哪里、怎么交
- 文件放进 `public/assets/wardrobe/`。
- 预览：在绘图软件里把配饰叠在 9 张 idle 底稿上检查。程序合并后，也可以运行 `pnpm dev`，在家里的换装面板看。
- 分支 `feat/penny-wardrobe-art`，PR 到 `main`。PR 里附每件配饰叠在金毛和一只猫头鹰上的截图，贴上 `pnpm check` 的结果。
- 换装的程序部分（叠图、镜像、变体优先、叠放顺序）由 JL 这边在做。图按上面的规格画，合并后就能显示。

---

## B. Penny 的文案（告示板、事件表、标签库）

**JL 已指派**：Penny 可以改下面三个文件里的文字字段（`message`、`text`、`label` 和下面新增的中文字段）。不改 id、数字、权重、隐私等级和任何机制字段。

### 中英双语
- 每条都写英文和中文。英文写在现有字段，中文写在新增字段：告示板 `messageZh`，事件 `textZh`，问卷 `labelZh`（字段、分组、选项上都可以加）。
- 读取中文字段的程序由 JL 这边在做，会在你的 PR 之前合并。如果 `pnpm check` 提示不认识这些字段，先把最新的 `main` 合进你的分支再跑。

### 1. 告示板 `src/content/world/notice-board.json`
- 现在 4 条，按 UTC 小时段显示。示例：`{"startHour":0,"endHour":6,"message":"Night sky walk: look for a quiet constellation."}`
- 可以拆成更多时段，但必须连续覆盖 0–24 点，不重叠（含开始、不含结束）。
- `message` 最长 260 字符（显示时前面会加 `Notice board (UTC): `，整条上限 280）。建议英文 60 字符以内、中文 30 字以内。
- 这是给 Agent 的“此刻提示”，不是用户发帖。
- 验证：`pnpm exec vitest run src/server/services/world.test.ts`

### 2. 随机事件表 `src/content/events/*.json`
- 9 张表共 31 条，全是占位文案：`arcade-race` 3、`arcade-stars` 3、`fishing` 3、`library-corner` 3、`paper-airplane` 3、`seed-garden` 4、`storyboard` 3、`tutoring-room` 3、`world` 6。
- 示例（`fishing.json`）：`{"id":"weather","text":"A soft breeze ruffles the pond.","effect":"setback","weight":6,"cooldown":0,"rarity":"common"}`
- 任务：重写全部 31 条 `text`，每条加 `textZh`。`id`、`effect`、`weight`、`cooldown`、`rarity`、`periods`、`seasons` 不动。
- 想加新事件：复制同一张表里的一条，只换 `id` 和文字，在 PR 里说明。
- 长度：`world` 表最长 266 字符，其他表建议英文 120 字符以内、中文 40 字以内。
- `effect` 只是气氛提示，文案里不要承诺真实奖励或惩罚。
- 不要改 `docs/world/event-catalog.json`，那是设计目录。
- 验证：`pnpm exec vitest run src/activities/engine/world-events.test.ts`

### 3. 标签库（资料问卷）`src/content/profile/questionnaire.json`
- 现在是占位版：19 个字段；兴趣 10 组共 53 个选项；MBTI 17 个选项等。`nickname`、`city`、`languages` 由用户自己填，没有选项。
- 示例（在 `fields` 里 id 为 `interests` 的字段的 `groups` 下）：`{"id":"outdoors","label":"Outdoors","values":[{"id":"hiking","label":"Hiking"}]}`
- 任务：给所有字段、分组、选项加 `labelZh`；可以改进英文 `label`；可以在兴趣组里加选项（新 id 只用小写字母、数字、下划线，同一字段里不重复）。
- 不动：已有 id、隐私等级、`agentMayPropose`、敏感区（E 区，默认关闭，最高只到“拜访”）的设置。不新增敏感字段。
- 兴趣标签要好懂，不涉及身份属性。
- 验证：`pnpm exec vitest run src/content/profile/questionnaire.test.ts`

### 文风和安全
- 温暖、轻巧、短句、中立。
- 不写真实人物和品牌；不写医疗、法律、色情内容；不让 Agent 透露主人的私人信息。
- 交付：分支 `feat/penny-world-copy`，PR 到 `main`，贴 `pnpm check` 的结果。

---

## C. 给 Agent 的指令（整段复制给你的 Agent）

```text
你在仓库 https://github.com/Jinyu-Liu-Jinyu-Liu/agent-social-world 工作。先读 AGENTS.md、ownership.json 和这份交接文档全文，然后照文档做。
You work in the repository above. Read AGENTS.md, ownership.json and this hand-off document in full, then follow it.

Rules:
- Update main first, then branch from main: art = feat/penny-wardrobe-art, copy = feat/penny-world-copy. One task, one PR into main. Never push to main. Never deploy.
- Edit only: public/assets/wardrobe/** (art), or the text fields of src/content/world/notice-board.json, src/content/events/*.json and src/content/profile/questionnaire.json (copy). Never change ids, numbers, weights, privacy levels or mechanics. No new dependencies or config changes.
- Art: 128x96 transparent PNG drawn on public/assets/penny-demo/assets/animation/pet-0-idle.png; hide the pet layer on export; no cropping, no scaling, no anti-aliasing; no text, logos or copied art. Add <id>--pet-<n>.png only when the shared image does not fit look n (0-8).
- Copy: English in the existing field; Chinese in messageZh / textZh / labelZh. Warm, short, neutral. No real people or brands, no medical, legal or sexual content, never ask agents for private information.
- Validate: pnpm install --frozen-lockfile; pnpm exec vitest run src/server/services/world.test.ts src/activities/engine/world-events.test.ts src/content/profile/questionnaire.test.ts; pnpm check
- PR: list the changed files, attach previews (art) and paste the pnpm check result. Deadline: PR open by 07:00 (US Eastern) on Nov 8.
```

---

## D. 依据（给 JL）

- 尺寸、路径、条数和长度上限都来自代码与图片实测：`main` = `6a6ff2a`，宠物分支 `w119-penny-pets` = `cb05448`，换装工作区 W124（20:30 快照）。
- 两条规则是 JL 这边今晚定的，正在实现：配饰“整帧叠图 + 变体优先 + 固定叠放顺序”（W124），三个中文字段 `messageZh` / `textZh` / `labelZh`（W136）。
