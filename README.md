# 测绘数据台

工程测绘队管理控制网与观测数据，沿导线核对待检与复测结果。

界面使用 Vue 3 + Vite + TypeScript。业务数据由
`frontend/src/data/` 下的本地数据层提供：首次打开用示例数据播种，之后的登记、筛选与状态流转
结果都持久化在浏览器 `localStorage` 里，刷新或重开浏览器都还在。dev server 已关掉自动打开页面，
启动后按终端打印的地址手工打开。

## 目录结构

```text
.
├── frontend/                 Vue 3 + Vite + TypeScript 前端（唯一运行单元）
│   ├── src/views/WorkbenchView.vue|tsx  全部模块共享工作台
│   ├── src/views/RoadbookView.vue       现场路线图册收件 / 现场意见 / 复核台账
│   ├── src/domain/           每个模块独立数据计算与状态逻辑
│   ├── src/api/local-service.ts   本地数据服务：列表、筛选、动作流转、导出
│   ├── src/api/roadbook-service.ts   图册收件、现场意见、复核与数据交付台账同步
│   ├── src/data/             模块元数据 / 示例数据 / localStorage 持久化
│   ├── public/               现场路线图册（classic 脚本，原样拷贝进 dist）
│   └── vite.config.ts        构建为可携行 classic 包（base './'），dev server open: false
├── .gitignore
└── docker-compose.yml
```

## 启动

```bash
cd frontend
npm ci
npm run dev
```

前端默认监听 `http://127.0.0.1:5173/`，dev server 不会自动打开浏览器，需要自己访问。

生产构建：

```bash
cd frontend
npm run build
```

## 发布：旧站点 + 可携行副本

`frontend/dist/` 是唯一生产产物，同一份产物支持两种发布方式：

- **旧站点部署**：把 `dist/` 整包放回原站点路径即可。产物内资源用相对地址，`/`、`/cpoint`、
  `/roadbook`、`/desk.html` 等旧入口和书签继续可用（history 路由）。
- **可携行本地副本**：把 `dist/` 拷到 U 盘或外业电脑，直接双击 `index.html` / `desk.html`。
  断网、没有本地服务时也能打开：工作台打成单个 classic 脚本，图册用 `public/` 下的
  classic 脚本，不依赖 ES module 的 CORS 加载；检测到 `file://` 时自动切到 hash 路由。

```bash
make build      # 构建 dist/
make preview    # 按站点方式检查生产包
make package    # 收成 frontend/survey-roadbook-portable.tar.gz
```

现场路线图册（`public/desk.html|desk.js|profile.js`）：

- 点击「查看沿线剖面」之前不请求 `profile.js`，剖面资源请求数为 0。
- 剖面按需加载，三段原高程：北坡 116–238、山脊 238–351、东谷 351–127（v1）。
- `desk.html?version=v2` 查看主站补发的更正版，东谷终点为 131 米。

## 数据交付台账与图册版本

工作台「路线图册」页（`/roadbook`）记录：

- **收件回执**：按副本编号 + 版本登记，并同步到「数据交付」台账的同一行（登记编号 DATA-0004）。
  同一份资料重复收到只更新回执，不再派生接管或重派复核。
- **现场意见**：保留写出时的段名、版本和实测值；交回只改状态，不改实测值。旧 v1 意见即使
  恢复联网后送达，也不能顶替 v2 核对。
- **复核**：原数据交付单派给外业组后，主站 v2 更正版到达会把未办结复核的要求版本提到 v2；
  接班人接管后，按要求的版本找「已送达、同段、同版本」的现场意见办结，台账与复核记录都保留
  实际核对过的版本。
- **待按新版重新核对**：列明段名和版本，已核过的现场意见保留原实测值。
- 兼容已收件的历史记录：旧字段名（如 `副本编号`/`版本`/`收件日期`、`delivered` 布尔值）读入时
  自动归一化。

## 业务模块

| 模块 | 目录 | 业务对象 | 主要字段 |
| --- | --- | --- | --- |
| 控制点 | `cpoint` | 控制点 | 点名、等级、所在区域 |
| 水准路线 | `leveling` | 水准路线 | 起点点名、终点点名、测段长度 |
| 导线测站 | `traverse_st` | 导线测站 | 测站编号、仪器型号、观测日期 |
| GNSS基线 | `gnss` | GNSS基线 | 起点站名、终点站名、基线长度 |
| 全站仪读数 | `tsreading` | 全站仪读数 | 水平角、垂直角、斜距 |
| 水准标石 | `benchmark` | 水准标石 | 标石编号、标石类型、埋设日期 |
| 测量标志 | `monument` | 测量标志 | 标志类型、所在地点、保管人 |
| 平差计算 | `adjustment` | 平差计算 | 计算方案、自由度数、验后中误差 |
| 坐标转换 | `transform` | 坐标转换 | 源坐标系、目标坐标系、转换参数 |
| 误差预算 | `errorbudget` | 误差预算 | 预算项目、容许误差、实测误差 |
| 仪器校准 | `calibration` | 仪器校准 | 仪器编号、校准项目、校准日期 |
| 观测组 | `observset` | 观测组 | 组名、观测员、记录员 |
| 网平差 | `networkadj` | 网平差 | 网名、起算数据、平差方法 |
| 基准定义 | `datum` | 基准定义 | 基准名称、椭球参数、投影方式 |
| 投影参数 | `projection` | 投影参数 | 投影名称、中央子午线、投影面高程 |
| 外业草图 | `sketchbook` | 外业草图 | 草图名称、测区名称、绘制日期 |
| 质量检查 | `qacheck` | 质量检查 | 检查项、检查结论、检查日期 |
| 数据交付 | `datapack` | 数据交付 | 交付内容、接收单位、交付日期 |

## 约定

- 所有模块共享 `frontend/src/views/WorkbenchView.vue|tsx`，读写统一走
  `frontend/src/api/local-service.ts`。
- 字段、状态、动作与流转目标集中在 `frontend/src/data/modules.ts`；示例数据在
  `frontend/src/data/seed.ts`。
- 状态流转由 `local-service.ts` 统一落盘，模块级字段校验和动作规则在
  `frontend/src/domain/<模块>.ts`，共享页面不写业务判断。
- 想回到初始数据：清掉浏览器里 `survey-station:entries` 这一项，或调用 `resetModule(模块)`。
