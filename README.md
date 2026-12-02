# LearningHarness — 读论文时答错的盲点，60 秒排进复习

60 秒内不用左手摘抄、右手贴进 Anki：在本机保存一段资料后，答错的点按记忆间隔排进下一次复习，核对只记录你的选择和对错。

## 90 秒快速体验

间隔规则本身不需要安装依赖，也不需要模型钥匙。下面的测试只加载 `src/sm2.js`。

```bash
git clone https://github.com/magele758/learningharness
cd learningharness
node --test test/sm2.test.js
```

要保存资料、写命题和排计划，再执行 `npm install`，然后用 `node src/cli.js`。`package.json` 里的 `@ppeng/agent-loop` 指向同级路径 `../penglei/ppeng-agent-core/packages/agent-loop`，没有这个目录时安装会失败。提问和拟卡还要设置 `LEARNINGHARNESS_API_KEY`。命题、计划和核对不调用模型。

## 诚实对比（/vs）

| 维度 | 本项目 | 常见替代方案 / 旧工作流 |
| --- | --- | --- |
| 读的时候怎么留盲点 | 就地做选择题，答错记在命题和计划里 | 手工截图贴进 Anki，卡片和原文分开，越积越死 |
| 下一次何时复习 | 卡片按 SM-2 记下简易度、间隔和到期 | 靠自己记得，或在另一个软件里再排一遍 |
| 手机同步和上千张旧卡 | 没有手机端，也不导入已有牌组 | Anki 仍然更合适 |
| 把资料做成播客或画布 | 这一版没有播客、知识图画布和口授 | 云端笔记仍然更合适 |

## 不适用边界（When Not to Use）

- 不适合只想在手机上复习、或已经有上千张 Anki 牌组要同步的人。
- 不适合要播客、知识图画布、口授，或让模型自动抽出命题的人。命题要自己写，计划不调用模型。
- 不适合没有同级 `@ppeng/agent-loop` 还想跑提问和拟卡的人。安装依赖的是 `package.json` 里的本地路径。
- 不适合要把资料上传到云端笔记本的人。库文件在 `data/library.json` 或 `LEARNINGHARNESS_HOME`。
- Limitations: 核对只记录选择、对错和 `met` / `partial` / `not-met` / `unclear`，不改卡片简易度、间隔或到期，也不改命题。
- When not to use: 主任务若是运营一个成熟的卡片生态，请继续用 Anki。

## 实机演示与验证

仓库里没有产品截图或 GIF。60 秒体验就是上面的 `node --test test/sm2.test.js`：评分 4 会把卡片排到下一天，评分不及格会把重复次数清零。本机实测 19 项相关测试通过，其中这两条间隔断言约 1 毫秒。完整命令台见下方「用法」。

桥接尖刀：`learningharness`

## 这个学习台实际做什么

本地学习台。保存资料、按资料回答问题、用 SM-2 复习卡片。另外记下命题和先修，从目标排出还要学的步骤，并用选择题核对理解。核对只记录你选了什么、对不对、以及 `met` / `partial` / `not-met` / `unclear`，不改卡片的简易度、间隔或到期时间，也不改命题。提问和拟卡走本机的 `@ppeng/agent-loop`。命题、计划和核对不调用模型。

## 参考了什么

只记录这次查到的事实，不给推荐等级。

- `amosblomqvist/learnharness`：本地项目、资料、导师对话、知识图、闪卡、测验、学习计划和间隔重复。这份代码在 `/home/shinemo/learnharness`，本项目不复制它。
- `khoj-ai/khoj`：GitHub 34822 stars。个人 AI，能检索自己的文档，可自托管。这里取“答案要能回到本地资料”。
- `lfnovo/open-notebook`：GitHub 25355 stars。开源的 NotebookLM 替代，资料、对话、笔记、播客。这里取“回答要受资料约束，并标出来源”。
- Anki 的 SM-2：评分 0 到 5，记住间隔、简易度和到期时间。这次没有去拉 Anki 的 star 数。
- `wangdepin/MasteryHarness`：LearnHarness 的分叉。复习调度放在命题外面，课内小测的节点也不写回命题。
- `kaushiksaravanan/learning-harness`：概念先修和 SM-2 分开。一次结果可以记成 `met`、`partial`、`not-met`、`unclear`。
- `fenago/Jali`：路径只保留目标的先修，已经掌握的技能不再排进去。
- `vesperchinn/learn-anything-skill`：进度写在文件里，讲完不等于学会，要等学习者交卷。

播客、知识图画布、口授、插件和模型抽命题这一版没有做。命题要自己写。计划不调用模型。

## 用法

```bash
npm install
export LEARNINGHARNESS_API_KEY=...
node src/cli.js add-source --title "SM-2" --text "SM-2 uses ease, interval and repetitions."
node src/cli.js retrieve ease
node src/cli.js add-card --source SOURCE_ID --front "What does SM-2 store?" --back "ease, interval, repetitions"
node src/cli.js due
node src/cli.js grade CARD_ID 4
node src/cli.js ask "What does SM-2 store?"
node src/cli.js draft-cards --source SOURCE_ID
node src/cli.js add-proposition --label "ease" --statement "SM-2 stores ease."
node src/cli.js add-proposition --label "schedule" --statement "The next due day follows the interval." --requires PROPOSITION_ID
node src/cli.js propositions
node src/cli.js plan --goal PROPOSITION_ID --held OTHER_ID
node src/cli.js plans
node src/cli.js add-check --proposition PROPOSITION_ID --plan PLAN_ID --prompt "What does SM-2 store?" --choices "ease|nothing" --answer 0
node src/cli.js answer-check CHECK_ID --choice 0 --understanding partial --note "named only ease"
node src/cli.js checks
```

`add-proposition` 写一条命题。`--requires` 是逗号分隔的命题 id，只记直接先修。重复的先修 id、未知 id，或从这些先修能走到库里已有的环，都会失败，并且不改资料库。

`plan` 从目标沿着先修收集祖先，去掉 `--held` 里的命题，再按先修在前的顺序输出。同一层按标签排序。目标自己已经在 `--held` 里时，计划仍会保存，步骤为空。无关命题不会进步骤。

`add-check` 的选项用 `|` 分开，下标从 0 开始，顺序不打乱。`--plan` 可省略；写了的话，命题必须是该计划的目标或步骤之一。`checks` 不打印正确答案。`answer-check` 可以选对但仍写成 `partial`。同一题不能答第二次。

`draft-cards` 走同一条 `@ppeng/agent-loop`，只根据这一份资料提议闪卡。回复必须是 `{front, back}` 的 JSON 数组；解析失败就以非零状态退出，并且不改资料库。

`ask` 需要 `LEARNINGHARNESS_API_KEY`。默认模型地址是 `http://100.77.149.48:3425`，路径由程序自己加 `/v1/chat/completions`，不要把 `/v1` 写进 base URL。模型默认 `grok/grok-4.7`。密钥不要写进仓库。

资料库在 `data/library.json`，或 `LEARNINGHARNESS_HOME` 指向的目录。
