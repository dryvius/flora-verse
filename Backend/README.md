# FloraVerse Server

FloraVerse 微信小程序的 NestJS API。架构文档在 [`docs/`](docs/README.md)。

已支持密码账号、私有照片、手动收录与个人手札。微信登录和自动识别尚未接入。

## P4 好友与合作

在开发库应用 `20261217000300_social` 并重新生成 Prisma Client。以下接口使用登录凭证，路径相对于 `/api/v1/social`。

- `GET /` 返回当前账号、有效邀请码、关系与纪念品（`owner, code, contacts, rewards`）。禁止缓存。对方伙伴只返回授权的物种和形态。
- `POST /code` 生成 24 小时有效的一次性邀请码。`POST /preview` 和 `POST /apply` 都提交 `{ code }`，分别用于核对名片和申请。申请仍需邀请人确认。
- `POST /change` 提交 `{ linkId, revision, action, ids?, sessionId?, choice? }`。成功后重新 GET。关系操作包括 accept、reject、remove、block、report、mute。举报仅登记到数据库。
- display 和 defense 分别设置展示和防守。ids 为本人伙伴 ID，传空数组撤销。关闭授权和屏蔽允许使用旧版本，仍校验关系和身份。其他操作遇到 409 先刷新，由用户重新选择。
- flowers 和 marsh 发起 72 小时合作。join、decline、exit、fill、move 携带 sessionId。合作进度与双方奖励同事务写入，每人每场最多一份。duel 使用三位成熟伙伴挑战对方已授权的防守阵容，按本局快照结算。

## P3 初芽原野

按下方步骤在独立开发库执行迁移与种子。`20261217000200_adventure` 新增冒险表，按账号首次行动初始化。手札读取结果增加 `world`，包含版本、背包、章节进度、永久解锁的邮戳与卡背、最近一场战斗。

`POST /api/v1/journal/adventure` 使用相同登录凭证。请求携带 `revision` 和 `action`，成功返回更新后的 `world`。服务端按账号串行处理，最近一次相同请求重试返回现有进度。其他版本冲突返回 409，应重新同步手札。

| action | 参数与限制 |
| --- | --- |
| collect | `light` 为本机亮度整数 0–255，达到 110 可入包。按北京时间每天最多 3 份 |
| nourish | `ids` 仅传一位未成熟伙伴，扣 1 份日光并增加 60 秒成长 |
| observe、turn | 正式收录后观察，转动两次复绿 |
| start | `ids` 按顺序传 1–3 位不同的本人成熟伙伴，不足三位时向导补一位 |
| cleanse、guard、skill、auto | 净化、守护、技能、自动完成。每次行动保存战况，污染归零获胜，12 轮或全员休息后失败 |

数值为试玩参数。采集照不上传，服务端只能校验亮度取值和次数，不能验证照片真实性。模拟天气不改变战斗数值。

## P5.4 翡翠森林

先在开发库应用 `20261218000200_forest` 并重新生成 Prisma Client。老账号从 `forestStep = 0` 开始。第一章已获邮戳的玩家可直接进入。

`GET /api/v1/journal` 的 `world.forestStep` 表示已修复的叶影数。通过 `POST /api/v1/journal/adventure` 依次提交 `forestBroad`、`forestNeedle`、`forestSplit`。只传 `revision` 和 `action`。客户端遇到版本冲突时重新读取手札。完成第三步后 `world.forestStamp` 为真。邮戳由永久进度决定，不另发背包道具。模拟天气只影响本地画面和提示。

## P5.3 晨曦向日葵

先在独立开发库应用 `20261218000100_dawn` 并重新生成 Prisma Client。迁移保留日光余额、采集记录和旧伙伴，穿戴默认关闭。旧档没有完整采集流水，累计次数按余额与最近记录日采集次数的较大值起算。更早已消耗的日光可能无法还原。

- `GET /api/v1/journal` 的 `world.sunlightTotal` 为账号累计采光次数。仅成功采光时增加，滋养与跨日不扣减。试玩期间，累计 3 次或已取得初芽原野邮戳即可永久解锁，结果见 `world.dawnUnlocked`。
- `POST /api/v1/journal/adventure` 传当前 `revision`、`action` 和 `ids`。穿戴用 `equipDawn`，恢复原貌用 `equipBase`。每次仅选择一位本人的成熟向日葵，成功后刷新手札读取 `instances[].dawnEquipped`。
- 穿戴只影响该伙伴的外观。回看幼苗不提交动作，成长、背包和战斗属性保持不变。

## P5.2 第二批物种预演

仅在独立开发库或测试库使用。以进程环境变量显式设置 `NODE_ENV=development` 或 `NODE_ENV=test`，同时设置 `FLORA_CATALOG_PREVIEW=1`，再启动后端。关闭开关后重启即可退出预演。生产环境忽略开关。测试收录会写入当前库，关闭开关不会删除伙伴。

`GET /api/v1/journal` 返回 `catalogPreview` 标识。每条 `species` 增加 `scientificName`、`commonNames`、`features`，分别来自种子中的学名、别名与可观察特征。搜索只匹配手札中可见的候选。

| 预演候选 | 别名 | 用于测试的搜索词 |
| --- | --- | --- |
| 绿萝 | 黄金葛 | 气生根 |
| 吊兰 | 折鹤兰 | 走茎 |
| 虎皮兰 | 虎尾兰 | 横纹 |
| 龟背竹 | 蓬莱蕉 | 叶窗孔 |

四种均沿用已有种子 ID、通用立绘和基础技能。选它们是为了覆盖已有旧档、别名检索和近似观叶植物的区分。它们尚未按用户需求频次排序。正式发布前按 Docs/04-roadmap.md 复核待鉴定与未覆盖频次、名称、分类、特征、原型映射和真机成本。待鉴定照片没有物种标签，不能直接用草稿总量推断单个物种的需求。正式追加批次时同步移除已转正的预演配置，并更新预演用例。

## P5.1 基础图鉴

`GET /api/v1/journal` 保留原字段。客户端以 `species` 为当前分母，按稳定物种 ID 计算已收录种数。新增字段如下。

| 字段 | 含义 |
| --- | --- |
| `catalogVersion` | 最近发布的批次版本号 |
| `batches` | 每批的 `version` 和当前可见的 `speciesIds`，重复物种只列在首次发布批次 |
| `earnedCatalogVersions` | 本账号历史收录已集齐的版本号，按截至该版的完整清单计算。暂时下架不降低要求 |

发布时在 `src/modules/captures/catalog.ts` 的 `CATALOG_BATCHES` 末尾追加更高版本和新物种 ID。先核对库中物种、属、科的启用状态。补图或改名沿用原 ID，保留历史批次。回退应用版本不需要重跑种子或改写收藏。纪念章从相遇与所属伙伴记录推算，未单独存储。

## P2 手札接口

开发时将 `DATABASE_URL` 指向独立 MySQL 开发库，依次运行 `pnpm prisma:deploy`、`pnpm db:seed`、`pnpm build` 和 `pnpm start:prod`。种子会更新目录和演示用户，请勿对正式档案运行。可用 `BIND_HOST=127.0.0.1` 限制本机访问。H5 联调将 `CORS_ORIGIN` 设为前端实际来源（含端口）。

以下路径使用 `/api/v1` 前缀和 Bearer 登录凭证，成功结果读取响应的 `data` 字段。

| 请求 | 用途 |
| --- | --- |
| POST /journal/photos | multipart 字段 `file`，JPEG 或 PNG 最大 5 MiB。返回资产 `id`。显式暂存时加 `?draft=1` |
| GET /journal/photos/:id | 返回本人原照 `src` 数据 URL，禁止缓存 |
| POST /captures | 传 `sourceAssetId`、`speciesId`、`idempotencyKey`。成功后草稿转为相遇，同键不同内容返回 409 |
| GET /journal | 返回本人 `owner`、开放目录 `species`、伙伴与相遇 `instances`、待鉴定 `drafts` |
| PUT /journal/team | `ids` 为按同行顺序排列的本人伙伴 ID，最多三个，空数组取消全部 |
| PUT /journal/instances/:id | `nickname` 最多 12 字符 |

照片存放在服务端工作目录的 `private-photos/`，需与数据库一起持久化和备份。当前按文件头检查类型，未接入 COS、完整图片解码校验、配额和孤立文件清理。仅用于开发联调。成长按服务端收录时间和同行加成计算，暂用五分钟成熟、每次有效收录增加三十秒，不发放成熟奖励。

## 技术栈

- Node.js 22+
- pnpm 10
- NestJS 12（ESM）
- TypeScript 严格模式 + ESLint
- Prisma ORM 7 + MySQL 8
- Vitest

包名是 `floraverse-server`。应用根目录就是本 `Backend` 目录，和 `docs/` 放在一起。

## 本地启动

1. 安装 Node.js 22、pnpm 和 Docker Desktop。
2. 准备环境变量：

```powershell
cd Backend
Copy-Item .env.example .env
```

`.env` 已在 `.gitignore` 中。示例里的数据库账号和 JWT 占位值只用于本机。

3. 安装依赖并启动 MySQL：

```powershell
pnpm install
pnpm db:up
```

4. 执行迁移并启动 API：

```powershell
pnpm prisma:migrate
pnpm db:seed
pnpm start:dev
```

- 健康检查：`http://localhost:3000/api/v1/health`
- Swagger：`http://localhost:3000/api/docs`

成功时健康检查返回：

```json
{
  "code": "OK",
  "message": "success",
  "data": {
    "status": "ok",
    "checks": { "database": "up" },
    "timestamp": "2026-11-26T02:00:00.000Z"
  },
  "requestId": "req_..."
}
```

数据库不可用时返回 HTTP 503，`code` 为 `DATABASE_UNAVAILABLE`。响应不包含连接串、堆栈或驱动内部错误。

Worker 入口已接通同一个 Prisma Client，但本阶段不领取任务：

```powershell
pnpm start:worker
```

## 常用命令

| 命令 | 作用 |
|---|---|
| `pnpm lint` | ESLint |
| `pnpm test` | 单元测试，不连接数据库 |
| `pnpm test:e2e` | 端到端测试，需要本地 MySQL 已迁移 |
| `pnpm build` | 生成 Prisma Client 并编译 |
| `pnpm prisma:generate` | 只生成 Prisma Client |
| `pnpm prisma:deploy` | 部署已有迁移 |
| `pnpm db:seed` | 写入首发物种库、演示用户和示例个体 |
| `pnpm db:down` | 停止本地 MySQL，保留数据卷 |

## 目录

```text
src/
├── main.ts                 API 入口
├── worker.ts               Worker 入口
├── modules/health/         健康检查
├── infrastructure/database Prisma
└── common/                 配置、响应、异常、日志、requestId
prisma/schema.prisma        用户、分类、物种、资产、收录、个体
prisma/seed.ts              首发物种库与演示收藏
compose.yaml                本地 MySQL 8
```

`modules/` 里其余目录是后续业务模块的边界，本阶段没有接口实现。

## 约定

- HTTP 前缀是 `/api/v1`。成功和失败都使用文档中的统一响应，并带回 `requestId`。
- 生产环境默认关闭 Swagger。占位 JWT 不能用于 `NODE_ENV=production`。
- 修改 `prisma/schema.prisma` 后执行 `pnpm prisma:migrate`。
- 不要把 `.env`、AppSecret、AI Key 或 COS 密钥提交到 Git。
