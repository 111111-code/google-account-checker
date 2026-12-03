# Google Account Checker · 谷歌账号自检 V1.0.0

首个公开测试版本（Chrome / Edge 本地扩展）。非 Google 官方产品。用于检查本人账号和诊断 Gemini 访问状态，不用于绕过访问限制。

## 实际运行效果（V1.0.0）

以下为使用者提供的 V1.0.0 真实浏览器检测报告，按原始 PDF 的三页顺序完整展示（非模拟图）。图片仅裁去空白页边，并对账号关联地区的具体值、两步验证的具体状态作隐私遮盖；其余界面内容、未识别项和 Gemini 实测数值均保留。

本次已成功自动捕获 Gemini 网页的 `otAQ7b` 响应，读取 `data[14] = null`，耗时 **5.6 秒**，无需打开开发者工具或手动粘贴响应。

### 1. 账号检测首页、关联地区、注册时间与两步验证

![实测第 1 页：账号检测首页、关联地区、注册时间、两步验证（具体地区及两步验证状态已遮盖）](screenshots/01-account-overview.png)

### 2. 支付地区、年龄认证与 Gemini 网页访问

![实测第 2 页：支付资料地区、是否成年、年龄认证、Gemini 网页访问与自动状态码](screenshots/02-account-and-gemini.png)

### 3. Gemini 自动捕获统计与注册时间说明

![实测第 3 页：请求监听、解析成功次数、耗时、状态字段与 Takeout 说明](screenshots/03-gemini-diagnostics.png)

### 本次实测结果

| 检测项 | 实际结果 |
| --- | --- |
| 账号关联国家 / 地区 | 已读取（公开示例省略具体地区） |
| 账号注册时间 | 需导入 Takeout 文件，本次未导入 |
| 两步验证 | 已读取（公开示例省略具体安全状态） |
| 支付资料国家 / 地区 | 未识别，需手动打开支付设置核实 |
| 登记年龄是否满 18 岁 | 已满 18 岁 |
| Google 年龄认证 | 未识别，需手动核实 |
| Gemini 网页访问 | 聊天输入框已加载 |
| Gemini 内部状态码 | `null / AVAILABLE`（第三方映射参考） |
| 请求监听 | 已启动 |
| batchexecute 请求数 | 29 |
| otAQ7b 请求数 | 1 |
| 响应解析成功 / 读取失败 | 1 / 0 |
| 等待响应 | 0 |
| Gemini 检测耗时 | 5.6 秒 |

本次实测表明自动捕获功能在该浏览器环境下成功运行，`data[14]` 的实际值为 `null`。聊天输入框加载不等于实际生成成功；本次未自动发送消息。未知项不视为通过，状态码解释也不是 Google 官方定义。此为单次用户提供的运行报告，不代表所有账号、地区或浏览器均能成功检测。为保护隐私，三页图片仅遮盖具体账号地区与两步验证状态，未附原始 PDF、账号标识或登录凭据。

## 安装与运行

1. 解压 ZIP，保留 `google-account-checker` 文件夹。
2. 在 Chrome 地址栏打开 `chrome://extensions/`（Edge：`edge://extensions/`）。打开开发者模式，点击“加载已解压的扩展程序”，选择包含 `manifest.json` 的目录。
3. 在已经登录自己的目标 Google 账号的 Gmail 标签页点击扩展图标。建议独立浏览器配置文件只登录一个账号。扩展仅从 Gmail 标签页 URL 读取数字登录序号，不读取邮件。
4. 点击“开始自动检测”，扩展依次打开六个官方网页并尝试读取明确的可见字段。Gemini 检测会激活专用标签页，检测结束后在仍处于该标签页时返回面板。页面会保留以便核对。遇到身份验证，点击“切换到检测标签页”手动完成，再返回检测面板点击“重新读取此页”。核对每个网页的账号头像；Google 的 authuser 参数不保证在所有页面都生效。
5. 注册时间：手动访问 Google Takeout，仅选择 Google Account，导出并解压。选择其中的 `*.Subscribe.info.html` 文件。工具只提取本地文件中的 Created on / 创建日期，不上传、不代为申请导出。不同版本的文件布局可能需要手动读取。请确认文件属于目标账号。

## 读取范围与限制

- 账号地区：服务条款 `Country version`，并提供官方地区更正表单。未登录时条款可能显示访问地区。
- 两步验证：安全页面明确的开关状态，不把通行密钥等其他验证方式当成两步验证。
- 支付地区：当前选中的付款资料。多个付款资料需分别手动核对；已有资料的国家不能直接更改，应按真实迁居情况创建新资料。
- 年龄：从已登记的出生日期判断是否满 18 岁，仅显示结果，不显示或保存生日。这个结果不等于年龄已认证，也不等于 Gemini 使用资格。请仅更正真实出生日期。
- 年龄认证：访问 https://myaccount.google.com/age-verification ，根据页面明确的中文或英文确认提示判定已通过、要求认证、审核中、失败或未知。不会把登记年龄或没有认证提示当成认证通过。若跳转到重新登录或身份验证页，工具停止读取该页，需人工处理。年龄资格因产品而异。
- Gemini 网页访问：打开 https://gemini.google.com/app ，仅检查可见页面标题、异常提示、登录按钮及聊天输入控件。不自动发送消息，不读取聊天历史，不保证已加载输入框就能生成回复。网页布局变化时可能显示未知。
- Gemini 内部状态（自动）：新建专用标签页，先登记本次检测的标签页 ID 和随机会话标识，再导航至 Gemini。MAIN 与 ISOLATED world 的 document_start 脚本配合，通过扩展内部消息授权专用标签页；即使页面重定向丢失 URL 参数，也能重新申请授权。只处理同源 batchexecute 请求中 rpcids 明确包含 otAQ7b 的响应，提取内层数组下标 14 并显示中文解释。不依赖 URL 中的诊断标记，不发送额外 RPC、不修改请求、不保存响应正文、不读取请求标头、Cookie 或令牌。每次检测最多等待 60 秒；普通 Gemini 页面会短暂安装观察器并检查是否属于专用检测标签页，未经授权不克隆或读取响应正文，并恢复原函数；授权检测结束即停止，观察器自身也设有 65 秒上限。读取范围为本次目标请求的响应；若网页在授权前已消耗响应、使用其他请求通道、改变接口或阻止注入，仍可能无法捕获。未知状态不会被当作正常。面板显示授权状态、目标请求数、解析成功数、失败数、耗时及具体原因。请核对账号头像。
- 状态码的解释参考第三方开源项目 Gemini-API，不是 Google 官方协议。1033 对应 ACCOUNT_UNTRUSTED，null 或 1000 对应 AVAILABLE（参考）；该值不能证明永久封禁、具体原因或整个 Gemini 产品一定无法使用。
- 注册日期：本地 Takeout 文件解析；没有普通网页精确自动读取的保证。
- 仅在用户明确启动后读取四个 Google 域名下的相关页面，不读取 Cookie、密码、验证码、卡号、邮件或身份令牌。不会自动提交表单、修改资料、绕过身份验证或伪装真人操作。只根据网页加载状态等待，不加入随机误点。
- 检测数据仅在当前扩展页面内存中显示，刷新或关闭页面即清空；不使用第三方服务器或分析 SDK。Chrome 的站点权限是注入只读脚本所需。
- Google 网页会更新，因此检测是尽力而为。找不到字段、有歧义或要求重新认证时显示未知，不猜测。开发环境尚未完成真实登录账户的独立端到端测试；已有使用者提供单次实际运行报告，详见上方。

## 版本与安装要求

本包版本号为 `1.0.0`，作为首发公开测试版。建议 Chrome / Edge 111 或以上。不申请 `debugger`、`cookies`、`webRequest` 或全网站访问权限；使用已有的四个 Google 站点权限与 `activeTab`、`scripting`。普通 Gemini 页面会短暂启动只检查诊断授权的观察器；未经授权不读取响应正文。升级旧测试包时请移除旧扩展、重新加载本目录，或覆盖源码后点击扩展重新加载。请先关闭旧检测面板。

## 故障排查

| 提示 | 含义及操作 |
| --- | --- |
| 监听未就绪 | 确认扩展允许访问 gemini.google.com，确认已登录，再重新检测。 |
| 未发现目标请求 | 监听已经启动，但未观察到包含 otAQ7b 的 batchexecute 请求；可能是页面缓存、请求通道或接口变化。 |
| 响应读取失败 | 检测到目标请求，但响应尚未结束、被网页先读取、格式变化或解析失败。 |
| 状态冲突 / 账号不一致 | 不采用结果，核对账号后重新检测。 |
| null / AVAILABLE（参考） | 从有效响应读取到明确的 null，并非响应缺失。 |
| 1033 / ACCOUNT_UNTRUSTED | 第三方状态映射为疑似信任检查未通过；不能据此确定封禁原因或永久性。 |

## 源码与测试

`manifest.json`、`background.js`、`dashboard.html`、`dashboard.js`、`inspect.js`、`takeout.js`、`rpc.js`、`gemini-observer.js`、`gemini-bridge.js`、`style.css` 为扩展主要文件。`observer-core.js` 为观察器源文件；运行 `node build-observer.cjs` 重新生成观察器。安装扩展不需要 Node.js；开发者可运行 `node test.cjs`（55 项）、`node observer-test.cjs`（15 项）和 `node release-test.cjs`（4 项）检查模拟页面、响应解析、重定向场景、授权隔离及界面展示逻辑。全部 74 项测试通过；另外六份历史响应样本均解析成功（真实样本未打包）。开发环境未完成真实 Google 登录下的独立端到端测试：测试环境未能启动扩展后台服务，且浏览器管理策略阻止页面测试。使用者随后提供的 V1.0.0 单次实际运行报告显示 Gemini 自动捕获及解析成功，见上方截图。部分账号设置仍待人工核实；模拟测试及单次实测均不保证所有环境适用。

## 发布说明

首发版包括基础账号检测、年龄认证、Gemini 网页检测、内部状态自动解析及诊断统计。源码未附带真实账号抓包、个人资料或令牌。状态映射参考链接见下方。

## 参考资料

- https://policies.google.com/terms
- https://policies.google.com/faq
- https://policies.google.com/country-association-form
- https://support.google.com/accounts/answer/185839
- https://support.google.com/accounts/answer/27442
- https://support.google.com/accounts/answer/1333913
- https://support.google.com/faqs/answer/7644076
- https://takeout.google.com/
- https://myaccount.google.com/age-verification
- https://support.google.com/accounts/answer/10071085
- https://gemini.google.com/app
- https://support.google.com/gemini/community
- 非官方状态码参考：https://github.com/HanaokaYuzu/Gemini-API/blob/master/src/gemini_webapi/constants.py
- 非官方字段位置参考：https://github.com/HanaokaYuzu/Gemini-API/blob/master/src/gemini_webapi/client.py
- Takeout 注册日期方法参考 Google Account Community：https://support.google.com/accounts/thread/400951622/date-of-account-registration
