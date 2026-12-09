# FireLight 音游赛事官网

FireLight 是面向音游社区的线上赛事管理平台。参赛者可以查看赛程、报名、提交成绩凭证和查询审核进度。主办方可以设置赛次、逐曲复核成绩、按规则结算晋级，并对外公示结果。

**[打开 FireLight 官网](https://firelight.asia/)** · [线上成绩公示](https://firelight.asia/#/rankings) · [线上成绩查询](https://firelight.asia/#/score-lookup)

## 功能预览

以下截图来自 FireLight 线上前台。首页展示截图时官网公开的赛事，成绩查询页展示输入前的状态。

### 首页与赛事详情

![FireLight 桌面首页，展示悬浮导航、焦点赛事和赛事列表](docs/screenshots/home-desktop.webp)

首页把焦点赛事、累计赛事数、报名人次和赛次数放在首屏。赛事列表支持按「全部」「进行中」「未开始」「已结束」筛选。打开赛事卡片后可以查看报名时间、比赛规则、赛次安排和已公开的曲目，登录后可在允许报名的时段参赛。

### 成绩公示与排名

![FireLight 成绩公示入口，展示可查看成绩的赛事](docs/screenshots/rankings.webp)

从公示页选中赛事后进入赛次视图，可查看对应赛次的公示结果。结算后的赛次可展示排名和晋级结果。主办方可以按名次、比例或分数设置晋级规则，进入下一赛次时系统按前一赛次的晋级结果校验资格。

### 按选手编号查询成绩

![FireLight 成绩查询页，包含选手编号输入框和查询按钮](docs/screenshots/score-lookup.webp)

输入报名产生的选手编号即可查询相应赛事的成绩记录。结果按赛次组织，显示自报成绩、审核成绩、审核状态和驳回原因等已存在的信息。编号不存在、请求失败和查询进行中均有对应提示。

### 手机端

<img src="docs/screenshots/home-mobile.webp" alt="FireLight 移动端首页" width="360">

窄屏使用单列内容和折叠菜单。前台采用液态玻璃风格，导航和搜索等控件可在支持的 Chromium 浏览器中呈现 SVG 边缘折射，其他浏览器使用磨砂效果。正文、表格和数据卡片使用实色底，界面支持清晰的键盘焦点，并响应系统减少动态和减少透明度设置。

## 赛事流程

| 阶段 | 参赛者 | 主办方 |
| --- | --- | --- |
| 创建及报名 | 浏览赛事与规则，验证邮箱并报名，取得选手编号 | 创建赛事，设置可见性、报名时段和赛次 |
| 赛次与曲目 | 查看当前赛次、已公布曲目及提交截止时间 | 管理曲目和公布时机，设置凭证要求与晋级规则 |
| 成绩提交及审核 | 填写曲目分数，上传成绩截图，按规则补充录屏链接 | 查看成绩凭证，逐曲确认分数，通过或驳回并填写原因 |
| 结算及公示 | 按赛事查看公示结果，或用自己的编号追踪各轮记录 | 结算赛次排名和晋级结果，在公示页展示已发布结果 |

账号功能还包括个人主页、勋章、站内信和工单。工单以会话形式展示提交和回复记录。管理端提供成绩审核、工单处理和统计视图，超级管理员还可管理用户、赛事、勋章、友情链接和邮件设置。

## 技术栈

| 目录 | 内容 |
| --- | --- |
| [client/](client/) | React、Vite、Tailwind CSS 和 React Router。包含前台、管理端界面及 API 客户端 |
| [server/](server/) | Node.js 与 Express API。使用 SQLite 持久化数据、JWT 处理登录会话，并通过 SMTP 发信 |
| [docs/screenshots/](docs/screenshots/) | 本 README 使用的实机截图 |

## 本地运行

使用支持项目依赖的 Node.js LTS 版本及 npm。前端开发地址为 `http://localhost:5210`，Vite 将 `/api` 和 `/uploads` 代理到本机 3210 端口。

~~~bash
git clone https://github.com/AuroraCat666/FireLight-Offcial.git
cd FireLight-Offcial
~~~

### 1. 启动后端

~~~bash
cd server
npm ci
cp .env.example .env
node -p "require('node:crypto').randomBytes(32).toString('hex')"
~~~

将生成的随机值填入 `server/.env` 的 `FIRELIGHT_JWT_SECRET`，然后运行以下命令。Windows PowerShell 可用 `Copy-Item .env.example .env` 复制配置。

~~~bash
node --env-file=.env index.js
~~~

首次启动会初始化本地 SQLite 数据库。可访问 `http://127.0.0.1:3210/api/health` 检查服务是否启动。

### 2. 启动前端

在另一个终端进入仓库，并执行：

~~~bash
cd client
npm ci
npm run dev
~~~

公开页面可先在配置最少的本地环境中预览。要测试邮件验证码、密码重置和需要人机验证的流程，请按 [后端配置示例](server/.env.example) 配置自己的 SMTP 及 Corptcha 服务，在 [前端配置示例](client/.env.example) 填写相同的公开站点 ID，再放置服务商提供的 SDK 或配置其受信任的 URL。Corptcha 密钥只填写在后端。

如需创建首个管理账号，可先在本站注册自己的账号，再从 `server/` 目录用下面的命令在本地数据库中授予该账号超级管理员角色。把末尾邮箱替换为自己的已注册账号，重新登录后打开 `/#/admin`。

~~~bash
node --input-type=module -e "import db from './db/init.js'; const result = db.prepare('UPDATE users SET role = ?, is_root = 1 WHERE email = ?').run('admin', process.argv[1]); if (result.changes !== 1) process.exitCode = 1;" -- admin@example.com
~~~

### 3. 构建前端

~~~bash
cd client
npm run build
~~~

产物位于 `client/dist/`。部署全站时，由 HTTP 服务提供静态文件，并将 `/api` 和 `/uploads` 反向代理到后端。新部署的站点需自行创建赛事，线上截图中的赛事和账号数据不会随源码导入。

## 许可证与使用声明

本仓库的项目代码采用 **GNU General Public License v3.0（GPL-3.0）**。请阅读完整的 [LICENSE](LICENSE)。随仓库提供的 Chakra Petch 字体遵循其 [SIL Open Font License 1.1](client/public/fonts/OFL-Chakra-Petch.txt)。

**禁止商用（作者意愿声明）**：作者希望本项目用于学习、交流和非商业音游社区活动，请勿将其用于商业用途。GPL 3.0 允许按其条款进行商业使用，本声明表达作者意愿，不限制许可证授予的权利。详情见 [GNU GPL 常见问题](https://www.gnu.org/licenses/gpl-faq.html#DoesTheGPLAllowMoney)。
