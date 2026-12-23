# 半音阶口琴转谱（chromatic-jianpu）

[![CI](https://github.com/zhou289542272/chromatic-jianpu/actions/workflows/ci.yml/badge.svg)](https://github.com/zhou289542272/chromatic-jianpu/actions/workflows/ci.yml)
[![License: MITNC-1.0](https://img.shields.io/badge/License-MITNC--1.0-red.svg)](LICENSE)
![React 19](https://img.shields.io/badge/React-19-111111.svg)
![TypeScript](https://img.shields.io/badge/TypeScript-5.7-111111.svg)
![Vite 6](https://img.shields.io/badge/Vite-6-111111.svg)

面向 **12 孔 C 调半音阶口琴**的纯前端浏览器端工具：**输入任意大调首调简谱，实时转写并排版成纯白底黑字、`1 = C`、纯 `#` 记号的固定调简谱**，同时支持 Web Audio 合成试听、高清 PNG 导图、A4 打印以及本地 JSON 备份导入。

![主界面与纯白底 # 固定调谱示例](docs/screenshot.png)

## 定位与非目标

严谨来说，它是一个**纯浏览器端的简谱转写、排版、试听与导出小工具**，不包含后端服务、账号体系或云同步。

| 支持 | 不包含（非目标） |
| --- | --- |
| 点按大按钮录入单声部简谱（`1–7`、`0` 休止、升降号、八度点、一拍/半拍/1/4拍、附点、延长线、圆滑/延音弧线、5 种小节线、换行） | 不支持导入 `.mid` / `.musicxml` / 图片 OCR 自动扒谱 |
| 17 种原调记法（覆盖全部 12 个半音及等音记法）实时转成 `1 = C` 纯 `#` 谱 | 不生成吹吸孔号、口琴孔位图或彩色推键标记 |
| 可选「顺手推键」拼写优化，以及 `1 = C` 模式显式 `#3` / `#7` 保留 | 不支持多声部、三连音/复杂连音符、歌词排版 |
| Web Audio 合成试听、点击任意音符起播、同音延音无缝合并 | 不提供真实采样音色或音频文件导出 |
| Canvas 2D 二倍清晰度白底 PNG 导出、A4 打印/存 PDF、JSON 导出/导入 | 不提供云端存储或在线曲库 |
| 仅内置 2 首公版曲目示范，默认只读防误触 | 不收录受版权保护的流行/影视/游戏曲谱 |

## 核心功能

- **纯白底出版级谱纸**：居中标题/副标题/署名三栏头、`1 = C` 拍号与速度标记、连续不断开的水平减时线（连梁）、`1/4拍` 与 `1/2拍` 混合连梁短减时线、低音点严格位于减时线下方、SVG 圆滑弧线自动避让高音点并支持跨行半弧。
- **零术语点按键盘**：无需记忆记谱文本语法；点击谱上音符可试听并选中修改（编辑模式下），或设为试听起点（锁定模式下也可点任意音符「从这听」）；点击小节线可切换 `|`、`||`、`|:`、`:|`、`|]` 五种样式。
- **转调与顺手推键**：
  - 所有黑键统一输出为 `#1 #2 #4 #5 #6`（不混用 `b`）。
  - 非 `1 = C` 原调且开启「顺手推键」时，紧挨 `#` 音的 `F (4)` 与 `C (1)`（在 `midi > 60` 范围）会自动改写为 `#3` / `#7`，并重算八度点，方便吹奏时按住推键顺吹。
  - 通过 `slurToId` 相连的同音高延音链会自动统一首尾拼写，避免出现 `#3 ⌒ 4` 断裂。
  - 当原调为 `1 = C` 时，用户手动写下的 `#3` / `#7` 会原样保留，不被强制还原。
- **防误触与撤销重做**：内置示范谱始终从源码加载且默认锁定，需「复制一份来改」；用户曲谱支持手动锁定/解锁、50 步撤销重做，以及删除音符时自动清理残留弧线引用。
- **JSON 备份与校验**：在「我的谱子」中可将任意曲谱导出为 JSON（`format: "chromatic-jianpu", version: 1`），导入时通过 `normalizeScoreDoc` 执行字段校验、数值夹紧、防 ID 冲突与 `slurToId` 引用重映射；`localStorage` 读取共用同一套校验逻辑。
- **试听引擎**：零外部音频文件，基于 Web Audio API 合成柔和口琴感音色；`buildPlayEvents` 自动合并相邻同音高延音链，异音圆滑采用 `0.98` 连奏时值占比。

## 快捷键

| 快捷键 | 作用 |
| --- | --- |
| `Ctrl / Cmd + Z` | 撤销上一步（非输入框内） |
| `Ctrl / Cmd + Y` 或 `Ctrl / Cmd + Shift + Z` | 重做下一步（非输入框内） |
| `Delete` / `Backspace` | 删除当前选中的音符或小节线（编辑模式下） |
| `Space` | 播放 / 停止试听（焦点不在输入框或按钮上时） |
| `Escape` | 关闭「我的谱子」弹窗 |

## 内置示范（公版曲目）

- **送别**（原调 `1 = G` 转 `1 = C`，`4/4`，`BPM = 76`，原调 `7` 自动转为 `#4`）
- **生日快乐**（原调 `1 = F` 转 `1 = C`，`3/4`，`BPM = 108`，弱起 1 拍，原调 `4` 自动转为 `#6`）

## 目录结构

```text
chromatic-jianpu/
├─ .github/
│  ├─ ISSUE_TEMPLATE/         # Bug 反馈与功能建议模板
│  └─ workflows/ci.yml        # GitHub Actions 类型检查 / 单测 / 构建
├─ docs/
│  └─ screenshot.png          # 界面截图
├─ src/
│  ├─ components/
│  │  ├─ KeypadEditor.tsx     # 左侧曲目信息与大按钮录谱键盘
│  │  ├─ LibraryModal.tsx     # 我的谱子、JSON 导入导出弹窗
│  │  └─ ScorePaper.tsx       # 纯白底简谱渲染与 SVG 弧线层
│  ├─ music/
│  │  ├─ audio.ts             # Web Audio 合成试听与延音链合并
│  │  ├─ exportImage.ts       # Canvas 2D 二倍清晰度白底 PNG 导出
│  │  ├─ io.ts                # 文档校验规范化与 JSON 导入导出
│  │  ├─ samples.ts           # 公版示范谱、复制与空谱工厂
│  │  ├─ transpose.ts         # 转调、顺手推键、连梁分组核心算法
│  │  └─ types.ts             # 核心数据结构类型定义
│  ├─ App.tsx                 # 状态管理、撤销栈、快捷键与持久化
│  ├─ main.tsx                # 入口
│  └─ styles.css              # 全局样式、响应式与打印样式
├─ tests/
│  └─ music.test.ts           # 核心转谱、延音合并、JSON 校验单测
├─ CHANGELOG.md
├─ CONTRIBUTING.md
├─ LICENSE
└─ package.json
```

数据流：`ScoreDoc` → `convertScore()` → `RenderedScore` → 分发给 `ScorePaper`（谱面渲染）、`SimpleAudioPlayer`（试听）、`exportScoreToPng()`（导图）。

## 本地开发与验证

环境要求：Node.js 20+（CI 使用 22）、pnpm 10。

```powershell
pnpm install       # 安装依赖
pnpm dev           # 启动开发服务器，默认 http://127.0.0.1:5179/
pnpm typecheck     # TypeScript 严格类型检查
pnpm test          # 运行 Vitest 单元测试
pnpm build         # 类型检查 + 生产构建到 dist/
pnpm preview       # 本地预览生产构建产物
```

## 已知边界

- 试听使用浏览器 Web Audio 合成波形（三角波 + 少量锯齿波 + 低通滤波），仅用于核对音高和节奏，不模拟真实半音阶口琴的共鸣与气息变化。
- 导出 PNG 时，若单个谱行音符极多，会对该行整体等比缩小以防裁边；超长曲目建议合理使用「换行 ↵」控制每行小节数。
- 谱面数据默认仅保存在当前浏览器的 `localStorage` 中，清理浏览器数据前请使用「我的谱子 → 导出」保存 JSON 备份。

## 参与贡献

详见 [CONTRIBUTING.md](CONTRIBUTING.md)。欢迎通过 Issue 或 Pull Request 反馈问题与改进建议。

## 许可协议

本项目采用 **[MIT + NO CLAUDE License (`MITNC-1.0`)](LICENSE)**（SPDX 标识：`LicenseRef-MITNC-1.0`）。

> 说明：`MITNC-1.0` 属于**源码可用协议（Source-Available）**，并非 OSI 认证的传统开源协议：它对除排除主体（Anthropic / Claude 及其关联方与相关自动化系统）外的任何人按 MIT 宽松条款授权。
>
> 仓库内置的两首示范曲目（《送别》《生日快乐》）均为公版旋律。
