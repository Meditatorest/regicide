# 弑君者 · Regicide — 项目架构与协作开发指南

> 工作区根目录：`D:\DSH\DSH 工作区\弑君者\`  
> 架构方案：**方案 A（零构建纯静态多文件）** —— 无需 npm/打包工具，直接双击 `index.html` 即可离线游玩，也可一键合并导出单文件 `弑君者.html` 发给群友或同步手机版。

---

## 一、目录与模块职责

```text
弑君者/
├── index.html                  # 主入口（双击即玩，顺序加载 CSS 与 8 个 JS 模块）
├── css/
│   └── style.css               # 全部样式表与响应式窄屏适配（引用 ../assets/）
├── js/
│   ├── data.js                 # 常量、四花色、君主资料/立绘路径、N/R/SR/SSR 技能表、骰子工具
│   ├── skills.js               # 16 个主动技能注册表（ACTIVE_SKILLS）、实现与技能栏渲染
│   ├── sound.js                # WebAudio 合成音频引擎（5 档西幻/邪异 BGM 与全套音效）
│   ├── fx.js                   # 纯视觉演出特效层（飞牌、打击震动、花色光环、击杀闪白）
│   ├── engine.js               # 核心状态机 G、发牌/洗牌、君主与邪异之源、伤害反击、升级与结局
│   ├── ai.js                   # 鱼宝 AI 队友策略、评分、小丑/主动技决策与台词
│   ├── ui.js                   # 画面渲染、交互与快捷键、双语开幕漫画、规则与结局覆盖层
│   └── main.js                 # 初始化 init()、对外调试/测试接口 window.__regicide 与启动钩子
├── assets/                     # 正式美术素材（bg / boss-* / story-* / end-* / fx/*）
├── scripts/
│   ├── load-game.mjs           # 测试脚本共用的多文件加载器（兼容 REGICIDE_HTML 测单文件）
│   └── build-singlefile.mjs    # 一键打包为单文件 弑君者.html（加 --web 同步手机版）
├── 弑君者-test.mjs             # 核心逻辑自动化测试（223+ 断言）
├── 弑君者-audio-test.mjs       # 合成音频调度测试（18 断言）
├── 弑君者-soak.mjs             # AI 自动对局难度压测
├── 弑君者.html                 # 便携单文件分发产物（由 scripts/build-singlefile.mjs 生成）
├── 弑君者-交接.md              # 详细历史机制与房规变更记录
└── DESIGN.md                   # 本文档（架构地图、协作规范与常用命令）
```

*(注：`doubao-images/`、`弑君者-截图/`、`弑君者-web/`、`弑君者-便携版.zip` 已写入 `.gitignore`，留在本地硬盘但不占 Git 仓库体积。)*

---

## 二、常见开发入口速查

| 想做什么 | 直接改哪个文件 |
| --- | --- |
| 新增 / 修改 N·R·SR·SSR 技能数值或文案 | `js/data.js`（`UPGRADES`） |
| 新增 / 修改主动技能逻辑与按钮提示 | `js/skills.js`（`ACTIVE_SKILLS` 及对应 `skillXxx()`） |
| 新增 BOSS、调整血量/反击/伤害倍率/结局 | `js/engine.js`（`spawnMonarch` / `calcDamage` / `ENDING_INFO`） |
| 优化鱼宝 AI 出牌策略或增添台词 | `js/ai.js`（`AI_LINES` / `aiEvalPlay` / `aiTrySkill`） |
| 调整页面布局、动效、弹窗、规则文字、美工样式 | `css/style.css` + `js/ui.js`（及 `index.html`） |
| 调整 BGM / 音效 | `js/sound.js`（改完务必跑音频测试） |
| 替换或新增立绘 / 背景 / CG / 特效图 | 放入 `assets/`（CSS 内写 `../assets/...`，JS 内写 `assets/...`） |

> ⚠️ **编码提醒**：Windows PowerShell 5.1 的 `Get-Content` / `Set-Content` 默认按 GBK 处理会导致中文乱码；请始终使用 UTF-8 无 BOM 编辑器或 Node/工具修改文件。

---

## 三、测试与打包命令

在工作区根目录 `D:\DSH\DSH 工作区\弑君者` 下运行：

```powershell
# 1. 跑全部 223 条核心逻辑自测（直接测多文件源码，秒出结果）
node 弑君者-test.mjs

# 2. 跑全部 18 条音频调度自测
node 弑君者-audio-test.mjs

# 3. 跑 AI 难度压测（默认每档 120 局，可传入局数）
node 弑君者-soak.mjs 200

# 4. 一键打包生成最新单文件 弑君者.html（加 --web 顺手同步 弑君者-web/index.html）
node scripts/build-singlefile.mjs --web

# 5. 验证打包后的单文件同样全通过测试
$env:REGICIDE_HTML = "D:\DSH\DSH 工作区\弑君者\弑君者.html"; node 弑君者-test.mjs; Remove-Item Env:REGICIDE_HTML
```

---

## 四、Git 存档常用命令（随时存盘 / 回档）

本仓库已初始化本地 Git（`main` 分支），每次大改前或改完验证通过后建议存个档：

```powershell
# 查看改动了哪些文件
git status

# 存一个新档
git add -A
git commit -m "feat: 写清楚这次改了什么"

# 查看历史存档列表
git log --oneline -n 10

# 万一改崩了，把某个文件还原到上一个存档
git checkout -- js/engine.js
```

---

## 五、后续优化待办池（供随时挑选）

- [ ] 新增更多特色 BOSS 与阶段机制（配合长冷却 SSR 的多战线体验）
- [ ] 美工与 UI 升级（界面质感、君主登场演出、邪异之源动态背景/氛围特效、卡牌视觉精修）
- [ ] 单人 / 多人数值曲线微调与鱼宝 AI 强化选卡偏好优化
- [ ] 开幕漫画配音方案重做（如需捡回可参考 `弑君者-配音.py`）
