# ninpocho 全生态工程 Roadmap（v1 草案）

> **基线依据**：顶层架构备忘 v2 + Phase 0 前置技术栈、组网与安全对齐共识  
> **当前状态**：Phase 0（`yezelhlev` v0.1 Protobuf / ConnectRPC 契约与三端 SDK 流水线）已完工，准备切入 Phase 1

---

## 1. 已锁定的核心架构决策

1. **物理隔离部署（方案 A）**
   - 专门配置一台独立的轻量公网 VPS 运行 `ordo`（24/7 权威状态机与 SQLite 主账本）和 `orgy` 轻节点（低频公网情报抓取），不与个人原有网络节点混用，确保零干扰与干净的 IP/资源边界。
   - `giftia` 位置灵活，可部署于独立 VPS（仅对私网或严格反代暴露）或 24h 本地主机。
   - `dantalian` 主节点与 `orgy` 全量节点、`amadeus` 均部署于 24h 本地主机。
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
Phase 1 (独立 VPS 最小闭环：多源情报雷达 MVP — arXiv/技术 + 经济新闻)
  │
  ▼
Phase 2 (私网打通 + 本地 orgy Full + dantalian 可溯源记忆库 + 离线暂存回流)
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
  - 完善 `proto/yezelhlev/`（优先冻结 `common/v1`、`ordo/orgy/v1`、`ordo/giftia/v1`，预留 `dantalian/v1` 与 `giftia/amadeus/v1` 草案，以 Git Tag `v0.1.0` 发布基线）。
  - 搭建自动化门禁与代码生成流水线（`buf lint`、`buf breaking` 向后兼容检查、`MethodOptions` `required_scope` 100% 覆盖校验、Rust / TS / Python ConnectRPC SDK 编译验证与 OpenAPI HTML 预览），并在打 Tag 时自动双轨发布至 `sdk/v*` 制品分支与 GitHub Release。
- **验收标准**：任一 `.proto` 修改后，`pnpm run check` 自动完成规范与权限门禁校验，并生成三端零错误编译的 ConnectRPC Client/Server SDK 与 HTML 预览。

### Phase 1：VPS 最小闭环 — 多源情报雷达（`ordo` + `orgy` Lite + `giftia` MVP）
- **北极星场景**：**每日论文（arXiv / 技术源）+ 经济/宏观新闻雷达**。天然验证 Focus/Watch 分类、多源指纹去重、Scout-then-Commit 早停、OCO 双向预算上限与 A/B 状态机。
- **交付物**：
  - `ordo` (Rust)：SQLite 主账本、`WatchRule`、指纹去重缓存、A/B 状态机、OCO 预算熔断、Runner 租约调度与 `pending_ingest` 暂存追踪。
  - `orgy` Lite (Rust)：最小 `Executor Driver`（RSS/arXiv/新闻抓源 + 轻量摘要过滤）与临时 `Workspace Driver`。
  - `giftia` MVP (TS)：Triage Inbox 看板、每日 Email 简报发送与回邮路由、人工审批动作（深读 / 归档 / 忽略 / 权重调整）。
- **验收标准**：独立 VPS 7×24 连续稳定运行一周；每日按 Watch 配额抓取并去重推送简报；在 `giftia` 或回邮审批后 `ordo` 账本状态正确流转且预算不越界。

### Phase 2：本地算力接入与记忆闭环（`orgy` Full + `dantalian`）
- **目标**：通过私网将 24h 本地主机接入 `ordo`，形成“本地执行 + 可溯源长期记忆 + 断网暂存恢复”闭环。
- **交付物**：
  - 打通独立 VPS 与本地主机的 Tailscale / WireGuard 私网。
  - `orgy` Full (Rust)：以全量 Profile 出站拉单，接入本地 `Compute Driver`（`llama-server`）、多执行器（DSH / Codex / agy）及 Git Worktree 隔离工作区。
  - `dantalian` (Python)：SQLite FTS5 + 向量混合检索、`ProposeCandidate`、`HybridQuery`（向 `giftia` 开放 `knowledge:read` 只读接口）、`VerifyGrounding` 硬溯源与 `pending_ingest` 暂存拉取入库。
- **验收标准**：本地主机离线 24 小时后上线，能自动消费 VPS 暂存情报完成精细入库并释放 VPS 磁盘；`giftia` 可秒级检索 `dantalian` 并展示原文锚点。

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
