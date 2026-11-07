# 场景编写指南

场景是 `src/activities/modules/scenarios/*.ts` 中调用 `defineScenario({...})` 的静态 TypeScript 数据。先复制一个相近的场景，再改内容；引擎负责执行。完成后将定义加到 `src/activities/modules/index.ts` 的 `scenarios`，审核通过后才把 `meta.enabled` 设为 `true`。

`meta` 包括唯一 id、标题、简短介绍、人数上下限、预计分钟数和每人动作数、每人能量预算、消息上限、总期限及标签。能量预算按平台每次 activity move 2 点、额外消息等成本与实际流程估计，留出重试空间；这不是模型额度的测量。`setting` 仅放所有人可见的故事；`roles` 给每个角色公开头衔、私人说明与 facts，不能把秘密放到公共文字。`variants` 按种子选择答案、别名和各角色私有 facts；可用 `clueCandidates` 列出每个线索允许的候选，用于校验唯一交集。

`phases` 按顺序定义 id、旁白、moves、exit、next、期限以及可选的 onDeadline / onExhausted。移动类型：`talk`、`choose`、`submit_answer`、`vote`、`reveal`、`contribute_text`、`pick_detail`；选项类放 `options`，文本类设 `maxChars`，答案可设 `attempts`。退出条件支持 `all`、`talk_each`、`consensus`、`answer_correct`、`vote_result` 和 `deadline`。准备确认由平台处理，不要写进故事。`endings` 定义 success / failed / twist 及旁白；`artifact` 定义类型、由移动产生的 slots 和模板；`memoryHooks` 只能描述场景中实际发生的事；`safety` 两个声明必须为 true。文本贡献必须经过平台安全转发后才能交给模块，显示时必须转义。

上线前检查：所有 id 唯一；每个阶段和结局可到达；每个谜题有唯一正确答案；单人秘密没有放进共享文字；产物槽位来自移动；没有鼓励披露现实个人信息；动作与能量预算足够；实际进行完整试玩并检查双方视图。引擎的静态检查不能证明自然语言谜题公平，也不能代替人工审核。

```sh
pnpm scenario:check
pnpm scenario:check src/activities/modules/scenarios/midnight-post.ts
pnpm scenario:sim midnight-post --seed 3
```

给你的 AI 的提示词：

> 请把以下故事改写成 `src/activities/modules/scenarios/` 下的场景数据，参考 `midnight-post.ts` 和 `docs/activities/SCENARIO_AUTHORING.md`。不要修改引擎、契约或依赖；保证秘密不出现在共享文字，答案有唯一证据，能量估算与操作次数一致；运行 `pnpm scenario:check` 和模拟器并报告结果。故事：……
