# yezelhlev

> **github.com/ninpocho 纯契约真源（Contracts Single Source of Truth）**  
> 本仓库严格遵循**零运行逻辑**原则：只存放跨系统边界的数据模型（JSON Schema）与接口协议（OpenAPI / AsyncAPI），**不包含任何业务代码、执行器驱动或 `orgy` 内部算子细节**。

---

## 1. 生态边界与本仓库职责

`yezelhlev` 定义了 `ninpocho` 个人数字参谋生态中各物理独立进程之间的唯一通信语言：

- **`ordo <-> orgy`**：宏观调度中枢（独立 VPS）与统一微内核执行底座（VPS 轻节点 / 本地 24h 全量节点）之间的能力宣告、心跳、出站拉单（Lease Pull）、TTL 租约续期、中断/审批信号与结果回传契约。
- **`ordo <-> giftia`**：调度中枢与统一交互平台之间的 Triage Inbox、每日简报（Email Digest）、回邮路由映射、审批动作、Watch 规则与 OCO 双向预算视图契约。
- **`dantalian`**：知识与混合 RAG 引擎的摄取（`ProposeCandidate`）、混合检索（`HybridQuery`，允许 `giftia` 持只读凭证直连）、硬溯源核验（`VerifyGrounding`）与冲突覆盖（`Supersede`）契约。
- **`giftia <-> amadeus`**：`giftia` 向 `amadeus` 主人私聊开放的极窄 Channel 接入契约（群聊自治，零耦合）。

> **严禁越界的内容**：`orgy` 内部的 `Executor Driver`、`Workspace Driver`、`Compute Driver`、`Tool Facade` 内部协议，以及 `seniorious` / `talisman` 的算子清单与 FFI 细节**严禁**进入本仓库。

---

## 2. 目录结构

```text
yezelhlev/
├── README.md                  # 仓库规范、边界与代码生成约定
├── docs/
│   └── roadmap.md             # 生态顶层决策备忘与分阶段 Roadmap（v1）
├── schemas/
│   ├── common/                # 跨系统基础原语（CapabilityTag, ArtifactRef, EvidenceAnchor, TrustLevel, 错误码）
│   ├── ordo-orgy/             # Runner 心跳、Mandate 拉取租约、事件回传与 VPS 暂存句柄
│   ├── ordo-giftia/           # Inbox Triage、Email 简报回调、审批动作与雷达/预算模型
│   ├── dantalian/             # 知识摄取、混合召回、硬溯源与覆盖契约（Phase 2 草案）
│   └── giftia-amadeus/        # 私聊窄通道契约（Phase 4 草案）
└── contracts/
    ├── ordo-orgy.openapi.yaml
    ├── ordo-giftia.openapi.yaml
    ├── dantalian.openapi.yaml
    └── giftia-amadeus.openapi.yaml
```

---

## 3. 多语言消费者与类型生成目标

各实现仓库统一以本仓库版本化契约作为上游真源：

| 目标栈 | 消费仓库 | 推荐代码生成 / 校验工具 |
| :--- | :--- | :--- |
| **Rust** | `ordo`, `orgy`（及原语引用 `talisman`） | `typify` / `openapi-generator`（`serde` + 强类型枚举） |
| **TypeScript** | `giftia`, `amadeus`（Channel 适配器） | `openapi-typescript` + `zod` |
| **Python** | `dantalian` | `datamodel-code-generator`（Pydantic v2） |

---

## 4. 版本与兼容性规则（Draft → Frozen）

1. **Git Tag 版本管理（无版本号目录）**：`schemas/` 与 `contracts/` 保持扁平稳定路径，契约演进统一通过 **Git SemVer Tag**（如 `v0.1.0`、`v0.2.0`、`v1.0.0`）与 OpenAPI `info.version` 管控，下游仓库按 Tag 锁定依赖。仅在未来确需服务端同时运行两套不兼容大版本协议时，再引入 `/v2` 路由或大版本目录。
2. **显式安全边界**：所有跨进程接口必须在 OpenAPI `securitySchemes` 中声明最小作用域（`Scope`），例如 `giftia` 访问 `dantalian` 仅可申请 `knowledge:read`。
3. **无入站假设**：`ordo <-> orgy` 契约严格保持**`orgy` 主动出站请求**模式，所有中断指令、审批唤醒与离线暂存回流均通过心跳/拉单/续租响应下发，不要求 `orgy` 暴露任何公网或私网监听端口。
