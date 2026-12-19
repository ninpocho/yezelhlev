# yezelhlev

> **github.com/ninpocho 纯契约真源（Contracts Single Source of Truth）**  
> 本仓库严格遵循**零运行逻辑**原则：只存放跨系统边界的 **Protobuf 数据模型（含 `protovalidate` 约束）与 ConnectRPC 服务契约**，**不包含任何业务代码、执行器驱动或 `orgy` 内部算子细节**。

---

## 1. 生态边界与本仓库职责

`yezelhlev` 定义了 `ninpocho` 个人数字参谋生态中各物理独立进程之间的唯一通信语言：

- **`ordo <-> orgy` (`yezelhlev.ordo.orgy.v1`)**：宏观调度中枢（控制面节点）与统一微内核执行底座（独立执行 VPS / 本地主机）之间的能力宣告、心跳（`RunnerService`）、出站拉单（含 `CodeTaskSpec` 多角色协作与 `CodePublishSpec` 指纹校验推 PR）、TTL 续租、中断/审批信号、结果结算（`MandateLeaseService`）以及产物/离线暂存对称流式传输（`SpoolService`: `UploadSpoolBlob` / `DownloadSpoolBlob` / `AcknowledgeSpoolIngest`）。
- **`ordo <-> giftia` (`yezelhlev.ordo.giftia.v1`)**：调度中枢与统一交互平台之间的任务下发/实时事件流/在线节点查询/审批产物下载（`MandateControlService`）、Triage Inbox、每日简报（Email Digest）、回邮路由映射、审批动作（`InboxService`）以及 Watch 规则与 OCO 多维度预算视图（`RadarService`）。
- **`dantalian` (`yezelhlev.dantalian.v1`)**：知识与混合 RAG 引擎的摄取（`ProposeCandidate`）、混合检索（`HybridQuery`，允许 `giftia` 持 `AUTH_SCOPE_KNOWLEDGE_READ` 只读凭证直连）、硬溯源核验（`VerifyGrounding`）与冲突覆盖（`SupersedeKnowledge`）契约（`KnowledgeService`）。
- **`giftia <-> amadeus` (`yezelhlev.giftia.amadeus.v1`)**：`giftia` 向 `amadeus` 主人私聊开放的极窄 Channel 接入契约（`DmChannelService`，群聊 100% 自治隔离）。

> **严禁越界的内容**：`orgy` 内部的 `Executor Driver`、`Workspace Driver`、`Compute Driver`、`Tool Facade` 内部协议，以及 `seniorious`（MCP/stdio）与 `talisman` 的算子清单与 FFI 细节**严禁**进入本仓库。

---

## 2. 目录结构

```text
yezelhlev/
├── buf.yaml                       # Buf v2 模块配置（STANDARD lint, FILE breaking, protovalidate）
├── buf.gen.yaml                   # 本地插件代码生成配置（零私有 Schema 外传）
├── package.json                   # pnpm 脚本入口
├── requirements-dev.txt           # Python 生成与校验依赖
├── docs/
│   └── roadmap.md                 # 生态顶层架构决策与分阶段 Roadmap
├── proto/
│   └── yezelhlev/
│       ├── common/v1/             # 共享原语、ArtifactRef、EvidenceAnchor、AuthScope 与 MethodOptions
│       ├── ordo/orgy/v1/          # RunnerService、MandateLeaseService（含真 oneof Mandate）、SpoolService
│       ├── ordo/giftia/v1/        # MandateControlService、InboxService、RadarService
│       ├── dantalian/v1/          # KnowledgeService（Phase 2 草案）
│       └── giftia/amadeus/v1/     # DmChannelService（Phase 4 草案）
└── scripts/                       # 权限门禁校验、三端 SDK 封装验证与制品树打包脚本
```

---

## 3. 自动化门禁、多语言 ConnectRPC SDK 与 HTML 预览

本仓库使用 **100% 本地执行的固定版本插件**（通过 SHA-256 校验自动拉取至 `.tools/bin/`），同时在 [.github/workflows/ci.yml](.github/workflows/ci.yml) 中自动运行：

| 目标栈 | 消费仓库 | 工具链与生成产物（本地生成，默认 `.gitignore`） |
| :--- | :--- | :--- |
| **契约与安全门禁** | 全生态 | `buf lint` (`STANDARD`) + `buf breaking` + `verify-scopes.mjs`（强制 100% RPC 声明 `required_scope`） |
| **Rust** | `ordo`, `orgy` | `protoc-gen-buffa` + `protoc-gen-connect-rust` + `cargo check` → `generated/rust/`（包名 `yezelhlev`） |
| **Python** | `dantalian` | `protoc-gen-py` (`protobuf-py`) + `protoc-gen-connectrpc` (`connect-py`) → `generated/python/`（包名 `yezelhlev`） |
| **TypeScript** | `giftia`, `amadeus` | `@bufbuild/protoc-gen-es` v2 + `tsc` → `generated/ts/`（ESM + `.d.ts`，包名 `yezelhlev`） |
| **HTML 预览** | 人工对比审阅 | `protoc-gen-connect-openapi` + `Redocly build-docs` → `generated/docs/*.html` |

### 本地一键运行

```powershell
# 1. 安装 Node (pnpm) 与 Python 虚拟环境依赖（首次）
pnpm install
python -m venv .venv
.\.venv\Scripts\pip.exe install -r requirements-dev.txt

# 2. 一键完成：插件就绪 + Lint + Scope 门禁 + 三端 SDK 生成与编译校验 + HTML 预览
pnpm run check
```

---

## 4. 版本演进与下游免 `protoc`/`buf` 消费指南

1. **双轨自动发布（[.github/workflows/release.yml](.github/workflows/release.yml)）**：
   - `master` 分支只保留干净的 `.proto` 真源。当在 `master` 推送语义化版本标签（如 `v0.1.0`）时，CI 自动校验向后兼容性并生成预编译三端 SDK：
     - **轨道 1（`sdk` 孤儿制品分支 + `sdk/v0.1.0` Tag）**：私有/公开阶段通用，直接复用本机 Git/SSH 凭据，下游**无需安装 `buf` 或 `protoc`**；
     - **轨道 2（GitHub Release `v0.1.0`）**：附带预打包的 Python `.whl`、TS `.tgz` 与离线 HTML 接口预览包 `yezelhlev-docs-*.zip`。
2. **下游依赖配置示例**：
   - **Rust (`Cargo.toml`)**：
     ```toml
     yezelhlev = { git = "https://github.com/ninpocho/yezelhlev.git", tag = "sdk/v0.1.0" }
     ```
   - **Python (`pyproject.toml` / `uv`)**：
     ```toml
     dependencies = [
       "yezelhlev @ git+https://github.com/ninpocho/yezelhlev.git@sdk/v0.1.0#subdirectory=python",
     ]
     ```
   - **TypeScript (`package.json` via `pnpm`)**：
     ```json
     {
       "dependencies": {
         "yezelhlev": "github:ninpocho/yezelhlev#sdk/v0.1.0&path:ts"
       }
     }
     ```
3. **显式安全边界与无入站假设**：
   - 所有 RPC 方法必须声明 `option (yezelhlev.common.v1.required_scope) = ...;`，漏配即在 CI 门禁失败。
   - `ordo <-> orgy` 严格维持 **`orgy` 主动出站请求** 模式，不要求 `orgy` 暴露任何公网或私网监听端口。
