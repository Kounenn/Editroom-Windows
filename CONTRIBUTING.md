# 仓库规范与贡献指南 (Repository Guidelines & Contributing)

欢迎参与 **Editroom-Windows** 的开发与维护！为保证仓库结构清晰、跨平台源码互不干扰且每次发布均可稳定复现，请遵守以下规范。

---

## 1. 目录职责规范

- **`macos/`**：仅用于保留上游 [robbietilton/Editroom](https://github.com/robbietilton/Editroom) 的 macOS Swift 参考源码与设计稿。**请勿在此目录直接修改或混入 Windows 逻辑**；如需同步上游更新，请独立提交 `chore(macos): sync upstream reference`。
- **`windows/`**：Windows 端全部代码所在目录：
  - `windows/src/shared/`：平台无关的纯 TypeScript 逻辑（数据结构、色彩 LUT 算法、变速积分、时间轴确定性操作、国际化词典）。所有核心编辑行为应尽量在此层保持纯函数，以便单元测试覆盖。
  - `windows/electron/`：Windows / Node / FFmpeg / MCP 主进程与后端逻辑。
  - `windows/src/components/` & `windows/src/engine/`：React 界面与 WebGL2 合成引擎。
  - `windows/tests/`：Vitest 单元测试及真实 FFmpeg / MCP 集成测试。

---

## 2. 提交规范 (Conventional Commits)

请使用语义化提交前缀：

- `feat:` 新增功能（如新增滤镜、MCP 工具或快捷操作）
- `fix:` Bug 修复（如 FFmpeg 路径转义、剪辑边界或 UI 修复）
- `docs:` 文档与规范更新（`README.md`、`CONTRIBUTING.md` 等）
- `refactor:` 重构代码（不改变外部行为）
- `test:` 新增或完善测试用例
- `build:` 构建脚本、依赖或 CI 工作流调整

示例：
```text
feat(windows): add custom LUT intensity preview slider
fix(mcp): handle missing clip_id error message in set_grade
```

---

## 3. 提交 PR 前必检清单

在 `windows/` 目录下执行以下检查，全部通过后再提交代码：

```powershell
cd windows
npm run typecheck   # TypeScript 前后端类型检查零错误
npm run build       # Vite 渲染层 + Electron 主进程编译通过
npm test            # Vitest 单元测试、FFmpeg 导出与 MCP 集成测试全通过
```

新增界面文本时，请务必同时在 `windows/src/shared/i18n.ts` 的 `zhCN` 与 `en` 词典中添加对应键值（`tests/i18n.test.ts` 会自动校验双语键名 100% 对齐）。

---

## 4. 开源协议、版权与引用规范

1. **MIT 协议合规**：本项目主体代码以 [MIT License](./LICENSE) 发布。二次分发或修改源码时，必须完整保留原作者（Wonder Assembly LLC / Robbie Tilton）及本项目贡献者的版权声明与许可文本。
2. **FFmpeg 说明**：Windows 版运行时调用外部或随附的 [FFmpeg](https://ffmpeg.org/) 二进制程序，FFmpeg 受 GNU LGPL 2.1+（或对应发行版许可证）约束。
3. **禁止提交二进制与构建产物**：切勿向 Git 提交 `node_modules/`、`dist/`、`dist-electron/`、`dist-renderer/` 或任何本地个人密钥/日志文件。打包产物请通过打 Git tag（如 `v1.0.0`）触发 GitHub Actions 或本地打包上传至 **GitHub Releases**。
4. **引用建议**：引用本仓库或在其基础上派生发行时，请在项目文档中同时给出本仓库链接 `https://github.com/liyujinyu/Editroom-Windows` 与上游项目链接 `https://github.com/robbietilton/Editroom`。
