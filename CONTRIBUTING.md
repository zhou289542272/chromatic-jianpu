# 贡献指南

感谢关注并参与改进 `chromatic-jianpu`！

## 本地开发

```powershell
pnpm install
pnpm dev      # 默认 http://127.0.0.1:5179/
```

## 提交前检查

提交 Pull Request 前请确保以下命令全部通过：

```powershell
pnpm typecheck
pnpm test
pnpm build
```

若改动涉及界面排版、连梁/弧线渲染或导图导出，请在浏览器中实际验证桌面端与窄屏视图，并确认导出 PNG 与页面显示一致。

## 仓库原则

- **保持极简与零冗余**：核心应用仅依赖 React 19，不随意引入重型外部依赖或后端服务。
- **内置曲谱仅限公版**：请勿向仓库或示范列表中添加受版权保护的旋律数据（如流行歌曲、游戏/动漫配乐等）。
- **代码与提交规范**：保持 TypeScript 严格模式，中文提交标题建议采用 Conventional Commits 格式（如 `fix(export): 修复跨行弧线高度计算`）。

## 许可协议

向本项目提交的贡献视为同意按仓库根目录 [LICENSE](LICENSE)（`MITNC-1.0`）条款发布。
