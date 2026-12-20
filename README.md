# yezelhlev

**Protobuf + ConnectRPC 跨语言服务契约仓库与 SDK 生成流水线**

`yezelhlev` 是一个**零运行逻辑**的纯 Schema / 契约仓库，用 Protobuf（`proto3` + `protovalidate`）与 ConnectRPC 定义不同独立进程之间的输入输出数据模型、RPC 接口和权限 Scope 约束，并自动构建和校验 Rust、TypeScript、Python 三端 SDK 与静态 OpenAPI HTML 文档。

任何遵守对应服务契约的客户端或服务端实现都可以独立演进与替换，无需共享内部实现细节。

---

## 1. 契约模块概览

| 包路径 | 涵盖接口与用途 |
| :--- | :--- |
| `yezelhlev.common.v1` | 通用原语、`ArtifactRef`、`EvidenceAnchor`、预算与额度结构、`AuthScope` 枚举及 `required_scope` 方法扩展 |
| `yezelhlev.ordo.orgy.v1` | 调度器 ↔ 执行节点契约：`RunnerService`（注册与心跳）、`MandateLeaseService`（出站拉单、续租、事件流、结算，含 `CodeTaskSpec` / `CodePublishSpec` 等 `oneof` 任务负载）、`SpoolService`（对称流式产物暂存） |
| `yezelhlev.ordo.giftia.v1` | 调度器 ↔ 控制面板/审批网关契约：`MandateControlService`（任务管控、在线节点列表、实时事件流、产物下载）、`InboxService`（审阅收件箱、简报与回邮审批路由）、`RadarService`（监控规则与预算状态） |
| `yezelhlev.dantalian.v1` | 知识与混合检索服务契约草案：`KnowledgeService`（候选摄取、混合查询、溯源核验、冲突覆盖） |
| `yezelhlev.giftia.amadeus.v1` | 外部私聊渠道接入契约草案：`DmChannelService` |

> **边界约束**：本仓库只定义跨进程边界的公开输入输出协议，不包含任何业务逻辑、特定 CLI 工具参数或底层驱动实现细节。

---

## 2. 目录结构

```text
yezelhlev/
├── buf.yaml                # Buf v2 配置（STANDARD lint、FILE breaking、protovalidate）
├── buf.gen.yaml            # 本地固定版本插件代码生成配置
├── package.json            # pnpm 脚本入口
├── requirements-dev.txt    # Python 生成与校验依赖
├── proto/yezelhlev/        # .proto 契约真源
├── scripts/                # Scope 门禁、三端 SDK 生成与编译校验脚本
└── docs/                   # 设计参考与阶段规划笔记
```

---

## 3. 自动化门禁、三端 SDK 生成与文档预览

本仓库全部代码生成均通过**本地固定版本插件**完成（按 SHA-256 自动拉取至 `.tools/bin/`），并接入 [.github/workflows/ci.yml](.github/workflows/ci.yml)：

| 目标 | 工具链与产物（本地生成，默认 `.gitignore`） |
| :--- | :--- |
| **规范与权限门禁** | `buf lint` (`STANDARD`) + `buf breaking` + `verify-scopes.mjs`（强制 100% RPC 声明 `required_scope`） |
| **Rust SDK** | `protoc-gen-buffa` + `protoc-gen-connect-rust` + `cargo check` → `generated/rust/`（crate `yezelhlev`） |
| **Python SDK** | `protoc-gen-py` (`protobuf-py`) + `protoc-gen-connectrpc` (`connect-py`) → `generated/python/`（包 `yezelhlev`） |
| **TypeScript SDK** | `@bufbuild/protoc-gen-es` v2 + `tsc` → `generated/ts/`（ESM + `.d.ts`，包 `yezelhlev`） |
| **OpenAPI HTML 预览** | `protoc-gen-connect-openapi` + `Redocly build-docs` → `generated/docs/*.html` |

### 本地一键校验与生成

```powershell
# 1. 首次安装 Node (pnpm) 与 Python 依赖
pnpm install
python -m venv .venv
.\.venv\Scripts\pip.exe install -r requirements-dev.txt

# 2. 插件就绪 + Lint + Scope 门禁 + 三端 SDK 生成编译校验 + HTML 预览
pnpm run check
```

---

## 4. 下游消费与发布

推送语义化版本标签（如 `v0.1.0`）时，[.github/workflows/release.yml](.github/workflows/release.yml) 会校验向后兼容性并自动产出预构建三端 SDK（推送至 `sdk/v*` 标签并附带 GitHub Release 产物），下游项目**无需安装 `buf` 或 `protoc`**：

- **Rust (`Cargo.toml`)**：
  ```toml
  yezelhlev = { git = "https://github.com/ninpocho/yezelhlev.git", tag = "sdk/v0.1.0" }
  ```
- **Python (`pyproject.toml`)**：
  ```toml
  dependencies = [
    "yezelhlev @ git+https://github.com/ninpocho/yezelhlev.git@sdk/v0.1.0#subdirectory=python",
  ]
  ```
- **TypeScript (`package.json`)**：
  ```json
  {
    "dependencies": {
      "yezelhlev": "github:ninpocho/yezelhlev#sdk/v0.1.0&path:ts"
    }
  }
  ```

## License

MIT
