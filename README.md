# Google 账号自检 V1.2（Chrome / Edge 本地扩展）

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
- 年龄认证（V1.1）：访问 https://myaccount.google.com/age-verification ，根据页面明确的中文或英文确认提示判定已通过、要求认证、审核中、失败或未知。不会把登记年龄或没有认证提示当成认证通过。若跳转到重新登录或身份验证页，工具停止读取该页，需人工处理。年龄资格因产品而异。
- Gemini 网页访问（V1.1）：打开 https://gemini.google.com/app ，仅检查可见页面标题、异常提示、登录按钮及聊天输入控件。不自动发送消息，不读取聊天历史，不保证已加载输入框就能生成回复。网页布局变化时可能显示未知。
- Gemini 内部状态（V1.2 自动）：打开带本次诊断标记的 Gemini 专用标签页，在 document_start 通过 MAIN world 观察网页自身发出的同源 batchexecute 请求，仅匹配 rpcids 中包含 otAQ7b 的请求。支持 fetch / XMLHttpRequest；读取对应响应正文并在内存提取 wrb.fr / otAQ7b 内层数组下标 14，仅向检测面板返回状态值，不存储原始响应。未找到、格式异常、冲突、超时或账号序号不符时显示未知，不猜测。不会修改响应、发送额外 RPC 或读取请求标头、Cookie、令牌。每次重新检测新开诊断标签页，避免旧状态；旧标签页保留。观察在完成时恢复原函数，最迟 30 秒停止。脚本不在普通无诊断标记的 Gemini 页面运行。若 Google 重定向时丢弃诊断标记，使用其他请求通道或修改协议，可能无法捕获。MAIN world 与网页共享环境，页面可能干扰检测；状态仅供排障。请核对账号头像。
- 状态码的解释参考第三方开源项目 Gemini-API，不是 Google 官方协议。1033 对应 ACCOUNT_UNTRUSTED，null 或 1000 对应 AVAILABLE（参考）；该值不能证明永久封禁、具体原因或整个 Gemini 产品一定无法使用。
- 注册日期：本地 Takeout 文件解析；没有普通网页精确自动读取的保证。
- 仅在用户明确启动后读取四个 Google 域名下的相关页面，不读取 Cookie、密码、验证码、卡号、邮件或身份令牌。不会自动提交表单、修改资料、绕过身份验证或伪装真人操作。只根据网页加载状态等待，不加入随机误点。
- 检测数据仅在当前扩展页面内存中显示，刷新或关闭页面即清空；不使用第三方服务器或分析 SDK。Chrome 的站点权限是注入只读脚本所需。
- Google 网页会更新，因此检测是尽力而为。找不到字段、有歧义或要求重新认证时显示未知，不猜测。工具未在真实登录账户上进行端到端测试。

## 源码与测试

`manifest.json`、`background.js`、`dashboard.html`、`dashboard.js`、`inspect.js`、`takeout.js`、`rpc.js`、`gemini-observer.js` 和 `style.css` 为扩展源码。可审查后再安装。`node test.cjs` 运行原有 55 项模拟页面/文件单元测试（需要 Node.js，仅测试时需要；安装扩展不需要）。

## 从 V1.0 / V1.1 升级

解压新版至新目录，在 Chrome 扩展管理页移除旧版并加载新版目录；也可以在关闭旧检测面板后覆盖旧目录中的源码，再点击扩展的重新加载按钮。V1.2 使用原有 gemini.google.com 站点权限，不需要 debugger、cookies、webRequest 等新增权限。需要 Chrome / Edge 111 或更新版本。自动读取范围仅限专门检测页的目标 RPC 响应。

重新构建观察脚本：在源码目录运行 `node build-observer.cjs`；`node observer-test.cjs` 运行 10 项模拟 fetch / XHR 和状态隔离测试。当前测试环境未能启动扩展后台服务；真实 Chrome 扩展加载及 Google 登录环境仍需本机验证。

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
