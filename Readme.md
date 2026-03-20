# Foundation App Subgraph

本项目用于索引 Foundation Market（Ethereum Mainnet）相关链上事件，提供 GraphQL 查询能力，服务前端页面（成交、上架、拍卖等）。

---

## 1. 项目目标

当前版本（`v0.1.0`）已支持：

- 一口价：
  - `BuyPriceSet`
  - `BuyPriceCanceled`
  - `BuyPriceAccepted`
- 拍卖：
  - `ReserveAuctionCreated`
  - `ReserveAuctionBidPlaced`
  - `ReserveAuctionFinalized`
  - `ReserveAuctionCanceled`

并落库实体：

- `User`
- `Token`
- `Listing`
- `Sale`
- `Auction`
- `Bid`

---

## 2. 关键配置

### 网络

- `mainnet`

### 监听合约（代理地址）

- `0xcda72070e455bb31c7690a170224ce43623d0b6f`

> 注意：
> - `subgraph.yaml -> source.address` 使用**代理地址**（事件实际发出地址）
> - `abis/FoundationMarket.json` 使用**实现合约 ABI**（包含业务事件定义）

---

## 3. 目录结构

```txt
foundationappSubGraph/
  ├─ abis/
  │   └─ FoundationMarket.json
  ├─ src/
  │   └─ mapping-market.ts
  ├─ generated/
  ├─ build/
  ├─ schema.graphql
  ├─ subgraph.yaml
  ├─ package.json
  └─ Readme.md
```

---

## 4. 本地开发命令

在项目根目录执行：

```bash
npx graph codegen
npx graph build
```

含义：

- `codegen`：根据 ABI + schema 生成类型
- `build`：编译映射代码并生成部署产物

---

## 5. 部署到 The Graph Studio

### 5.1 登录并创建 subgraph

在 Studio 创建 subgraph（示例名：`foundation-market-mainnet`）。

### 5.2 配置 deploy key

```bash
graph auth <DEPLOY_KEY>
```

### 5.3 部署

```bash
graph deploy foundation-market-mainnet
```

部署完成后会得到查询端点。

### 当前项目固定可用端点（v0.1.0）

```txt
https://api.studio.thegraph.com/query/1744771/foundation-market-mainnet/v0.1.0
```

### 关于 URL 里的 ID 是否会变化

- `1744771` 是这个 Studio 查询项目的 ID，**在同一个 Studio 项目下通常是稳定的**。
- 版本号（如 `v0.1.0` / `v0.2.0`）会随着你每次部署新版本而变化。
- 如果你换了 Studio 账号、重建了子图项目、或迁移到新项目，ID 可能变化。

建议前端把 endpoint 放到环境变量中管理：

```bash
NEXT_PUBLIC_SUBGRAPH_URL=https://api.studio.thegraph.com/query/1744771/foundation-market-mainnet/v0.1.0
```

---

## 6. 常用查询示例

### 最新成交

```graphql
{
  sales(first: 10, orderBy: timestamp, orderDirection: desc) {
    id
    price
    timestamp
    buyer { id }
    seller { id }
    token { id }
  }
}
```

### 活跃拍卖

```graphql
{
  auctions(first: 10, where: { status: ACTIVE }, orderBy: updatedAt, orderDirection: desc) {
    id
    auctionId
    reservePrice
    currentBid
    seller { id }
    bidder { id }
    token { id }
  }
}
```

### 活跃一口价

```graphql
{
  listings(first: 10, where: { status: ACTIVE }, orderBy: updatedAt, orderDirection: desc) {
    id
    price
    seller { id }
    token { id }
    updatedAt
  }
}
```

---

## 7. 数据说明

- `price` 等金额字段均为 `wei`（`BigInt`）
- 前端展示请转 ETH（例如 `formatEther`）
- `Token.id` 格式：`<nftContract>-<tokenId>`

---

## 8. 升级维护指南

## 8.1 升级 ABI（合约升级时）

1. 在 Etherscan 确认代理地址是否变更
2. 如果是 Proxy，进入 Implementation 页面复制最新 ABI
3. 覆盖 `abis/FoundationMarket.json`
4. 执行：

```bash
npx graph codegen
npx graph build
```

## 8.2 增加新事件

1. 在 `subgraph.yaml` 增加 `eventHandlers`
2. 在 `src/mapping-market.ts` 新增 handler
3. 如果需要新增数据结构，修改 `schema.graphql`
4. 重新 `codegen + build + deploy`

## 8.3 推荐版本策略

- `v0.1.x`：修复类更新
- `v0.2.0`：新增 Offer / Stats 等能力
- 每次部署使用清晰 version label（如 `v0.1.1` / `v0.2.0`）

---

## 9. 常见问题

### Q1: `Module '../generated/schema' has no exported member ...`

通常是 schema 改了但未重新生成类型：

```bash
npx graph codegen
```

### Q2: 查询报 `has not started syncing yet`

刚部署时正常，等待同步几分钟后再查。

### Q3: 查询返回空数组

可能原因：

- 同步尚未到对应区块
- `startBlock` 设置不合理
- 事件签名与 ABI 不一致

---

## 10. 下一步建议（v0.2.0）

- 增加 `ProtocolStats` / `UserStats`
- 接入 `OfferMade / OfferAccepted / OfferInvalidated`
- 将 `startBlock` 调整为合约创建区块以提升同步速度

---

如需继续迭代，请先确保每次改动后都执行：

```bash
npx graph codegen && npx graph build
```
