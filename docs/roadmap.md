# ninpocho 全生态工程 Roadmap（v1 草案）

> **基线依据**：顶层架构备忘 v2 + Phase 0 前置技术栈、组网与安全对齐共识  
> **当前状态**：Phase 0（`yezelhlev` v0.1 Protobuf / ConnectRPC 契约与三端 SDK 流水线）已完工，准备切入 Phase 1

---

## 1. 已锁定的核心架构决策

1. **物理隔离部署（分布式控制面 + 执行面分离）**
   - **控制面节点**（轻量公网 VPS，如 Bandwagon 2G CN2 GIA）：运行 `ordo`（24/7 权威状态机与 SQLite 主账本）与 `giftia`（仅对私网或受保护反代暴露），**严禁执行任何外部爬虫或重型容器任务**，零 IP 污染风险。
   - **执行面节点**（`orgy` 多节点分布）：独立可弃公网执行 VPS（如 Oracle Always Free，用于公网抓取/容器执行）与 24h 本地主机（`orgy` 全量节点、重型容器与依赖本地环境的 Harness、`dantalian` 主节点、`amadeus`）。
   - 所有 `orgy` 执行节点按宣告的 `capabilities`（如 `sandbox.docker`、`harness.agy`、`harness.dsh`、`harness.codex`、`harness.opencode`）承接匹配任务。
2. **私网通信与出站拉单**
   - 独立 VPS 与本地主机通过加密私网（Tailscale / WireGuard）互联，所有内部 RPC 端口不暴露至公网。
   - `ordo <-> orgy` 坚持**`orgy` 主动出站拉单（Lease Pull）+ 心跳续租**模式：本地主机离线、休眠或切网时，`ordo` 无需维护推送连接状态。
3. **VPS 去重缓存与离线暂存（Dedup Cache + Staging Spool）**
   - `ordo` 在 VPS 维护滑动时间窗的指纹去重缓存，避免重复抓源。
   - 本地 `dantalian` 离线时，`orgy` 轻节点抓取的原始载荷暂存为 VPS 受限 `vps_spool_blob` 句柄，由 `ordo` 记录 `pending_ingest` 状态指针；本地上线后拉取入库并核销清理，保持 `ordo` 不沾染知识库数据面。
4. **只读查询直连边界**
   - 允许 `giftia` 持 **`knowledge:read` 只读凭证**直接调用 `dantalian` 的 `HybridQuery` 与 `VerifyGrounding`，避免只读检索绕行 `ordo`；写操作（`ProposeCandidate`、`Supersede`）仍经由 `orgy`/`ordo` 编排。
5. **技术栈选型（安全、性能与长期可维护性优先）**
   - **`yezelhlev`**：**Protobuf (`proto3`) + Buf v2 + `protovalidate` + ConnectRPC**（统一强类型消息与跨语言 RPC Client/Server Stubs，兼顾二进制性能与 JSON 可调试性）
   - **`ordo` / `orgy` 微内核 / `talisman`**：**Rust**（内存安全、状态机代数枚举编译期检查、零重运行时、`talisman` 输出 PyO3/WASM）
   - **`dantalian`**：**Python**（PDF 解析、Embedding、混合检索与重排生态）
   - **`giftia` / `amadeus`**：**TypeScript**（Node 22+，沿用与复用现有 `Amadeus` 的安全守卫与工程规范）
   - **`seniorious`**：Python / TypeScript 独立子进程算子，通过 MCP/stdio 挂载到 `orgy` 的 `Tool Facade`，算子间严禁互引。

---

## 2. 分阶段实施路线图

```text
Phase 0 (yezelhlev v0.1 契约与生成基座)
  │
  ▼
Phase 1 (分布式控制面 + 容器/沙箱多角色代码任务协作闭环：ordo + orgy [dsh/agy] + giftia MVP)
  │
  ▼
Phase 2 (多源情报雷达 + 采集算子 + dantalian 可溯源记忆库 + 离线暂存回流)
  │
  ▼
Phase 3 (orgy Tool Facade 治理 + seniorious 重算子拆分 + talisman Rust 纯原语)
  │
  ▼
Phase 4 (amadeus 私聊融合 + giftia 窄通道 + 远程 Compute Driver 弹性算力)
```

### Phase 0：契约真源与工程基座（`yezelhlev`）
- **目标**：建立跨系统强类型 RPC 契约、权限门禁与多语言 SDK 分发流水线，用垂直切片驱动协议演进，避免闭门造车。
- **交付物**：
  - 完善 `proto/yezelhlev/`（优先冻结 `common/v1`、`ordo/orgy/v1`、`ordo/giftia/v1`，预留 `dantalian/v1` 与 `giftia/amadeus/v1` 草案，待 Phase 1 垂直切片磨合稳定后以 Git Tag `v0.1.0` 发布基线）。
  - 搭建自动化门禁与代码生成流水线（`buf lint`、`buf breaking` 向后兼容检查、`MethodOptions` `required_scope` 100% 覆盖校验、Rust / TS / Python ConnectRPC SDK 编译验证与 OpenAPI HTML 预览），并在打 Tag 时自动双轨发布至 `sdk/v*` 制品分支与 GitHub Release。
- **验收标准**：任一 `.proto` 修改后，`pnpm run check` 自动完成规范与权限门禁校验，并生成三端零错误编译的 ConnectRPC Client/Server SDK 与 HTML 预览。

### Phase 1：分布式多角色 Agent 代码任务闭环（`ordo` + `orgy` + `giftia` MVP）
- **北极星场景**：**容器/沙箱隔离的多角色 Agent 代码任务协作（`CodeTaskSpec` + `CodePublishSpec`）**——支持同一 Harness 多模型分角色（如 `agy` 的 `helium` 做 coder、`neon` 做 reviewer）及跨 Harness 协作（首发 `dsh` API Key + `agy` OAuth），形成「下单 → 沙箱角色接力协作 → Spool 暂存 Diff/报告 → 人工审批 → 任意具备写能力的宿主机 `orgy` 校验指纹后干净推分支/开 PR」闭环。
- **交付物**：
  - `ordo` (Rust)：部署于控制面节点（如搬瓦工 2G CN2 GIA，零爬虫），SQLite 主账本与受限 Spool 存储、`MandateControlService`（含 `ListRunners`、`WatchMandateEvents` 流式推送、`DownloadMandateArtifact`）/ `RunnerService` / `MandateLeaseService` / `SpoolService` / `InboxService`、A/B 状态机、多维度 OCO 预算熔断（任务数 / 墙钟时长 / 订阅额度 / USD）与 Runner 租约回收。
  - `orgy` (Rust)：部署于独立执行节点（本机 / Oracle 免费机），抽象 `SandboxDriver`（Docker 容器 + 本地 Git Worktree）与 `HarnessAdapter`（首发 `dsh` 与 `agy`，后续扩展 `codex` / `opencode`），强制执行 `.git` 污点隔离（防宿主机 RCE）、Docker 私网/元数据出站阻断、纯文件树 Diff 提取与 `CodePublishSpec` 指纹强校验推 PR。
  - `giftia` MVP (TS / Node 22)：Hono（桥接 `WatchMandateEvents` 推前端 SSE）+ React + Vite + Tailwind 单进程，提供任务下发、在线 Runner 状态、实时协作观测台、完整高亮 Diff 审批看板、OCO 预算视图以及 Email 简报与回邮审批路由（Resend + Cloudflare Email Routing Worker）。
- **验收标准**：控制面与执行面通过私网 7×24 稳定联调运行一周；成功跑通同 Harness 双模型与跨 Harness 代码任务协作；即使原执行节点离线仍可在 `giftia` 审阅完整 Diff 并由在线写节点安全开 PR；容器 `.git` 篡改与私网探测红队测试 100% 拦截。

### Phase 2：多源情报雷达与可溯源记忆闭环（情报采集算子 + `orgy` Full + `dantalian`）
- **北极星场景**：**每日论文（arXiv / 技术源）+ 经济/宏观新闻雷达**接入长期记忆库，验证 Focus/Watch 分类、多源指纹去重、Scout-then-Commit 早停与断网暂存回流。
- **交付物**：
  - 在 `orgy` 与独立公网执行节点上补齐情报抓取算子、`WatchRule` 定时调度、滑动时间窗指纹去重缓存与 `SpoolService` 离线暂存；接入本地 `Compute Driver`（`llama-server`）及更多 Harness（`codex` / `opencode`）。
  - `dantalian` (Python)：SQLite FTS5 + 向量混合检索、`ProposeCandidate`、`HybridQuery`（向 `giftia` 开放 `knowledge:read` 只读接口）、`VerifyGrounding` 硬溯源与 `pending_ingest` 暂存拉取入库。
- **验收标准**：本地主机离线 24 小时后上线，能自动消费控制面暂存情报完成精细入库并释放磁盘；每日按 Watch 配额抓取并去重推送简报；`giftia` 可秒级检索 `dantalian` 并展示原文锚点。

### Phase 3：算子解耦与纯原语下沉（`Tool Facade` + `seniorious` + `talisman`）
- **目标**：治理工具膨胀与副作用风险，将纯计算下沉为高可靠性 Rust 原语库。
- **交付物**：
  - `orgy` 内完善 `Tool Facade`：入参/出参 Schema 强校验、目录/网络沙箱、RSI 成功率与耗时埋点。
  - `seniorious` (Py/TS)：将浏览器自动化、PDF 深度解析、重 IO 等有副作用能力独立为无互引子进程算子。
  - `talisman` (Rust)：抽离分块、SimHash 指纹、图匹配等“四无”纯函数，编译 PyO3 / WASM / Rust Crate 供上层复用，配齐属性测试（`proptest`）。
  - `giftia` 上线“算子晋升审批”与 `dantalian` `Supersede`（冲突/修正覆盖）策展界面。
- **验收标准**：任意 `seniorious` 算子异常崩溃不影响 `orgy` 进程存活；`seniorious` 内部零相互 `import`；`talisman` 具备高覆盖率纯单测与基准测试。

### Phase 4：社交通道融合与弹性外部算力（`amadeus` + Remote Compute）
- **目标**：在不破坏群聊自治与核心隔离的前提下，打通 QQ 私聊移动入口与外部按需 GPU 算力。
- **交付物**：
  - 冻结 `giftia <-> amadeus` 窄契约；在现有 `Amadeus`（Windows / Node 22）主人私聊侧新增 `giftia` 适配器（支持轻量查询 `dantalian`、查看待审批、下达 `Mandate`），群聊继续 100% 自治。
  - `orgy` 实现 `Workspace Driver` 脱敏打包同步 + 外部 `Compute Driver`（Colab / 按需云 GPU 代理桥接）。
  - 完善 `ordo` 复杂 Scout-then-Commit 策略与多维度 OCO 预算动态反馈。
- **验收标准**：可在 QQ 私聊中安全触发知识检索与轻量任务下发；重算力任务可透明调度至外部 GPU 并在结束后销毁沙箱环境。
