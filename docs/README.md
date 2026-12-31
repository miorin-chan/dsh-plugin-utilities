# 项目文档

- [产品设计](../DESIGN.md)记录目标体验与成功标准。
- [项目约定](../AGENTS.md)记录本插件专属规则。

## 运行方式

DSH 只为包根加载客户端。三个子路径的宿主行通过 `pluginUtilities` 登记启用状态。
包根提供只读的 `GET /api/dsh-plugin-utilities.rows`，仅返回本包当前激活的功能名。
客户端在启动、`plugin-manager/changed` 和 `connection/reset` 时通过宿主传输层读取最新状态。
后发请求会取消旧请求。数据无效时保留上一次状态，停用后取消未完成的读取。

每个启用项在独立的 Cordis 子作用域内注册资源。
入口和排序共用一个 `plugins.bundle.config` 插槽，按固定顺序展示已开启功能的设置。
面板快捷键只注册原生命令 `plugins.panel.toggle`。
入口使用 `dsh-plugin-entry` 子行的 Cordis 字段 `defaultTab`，空字符串表示按当前可用标签页自动选择。
[`@miorin/dsh-client-preferences/profile`](https://github.com/miorin-chan/dsh-client-preferences)
从旧浏览器键 `@miorin/dsh-plugin-entry/default-tab` 迁移有效选择。
排序继续使用本机的 `@miorin/dsh-plugin-tab-order/layout`。

入口监听原生侧栏按钮与 `layout.panelInfo`，通过插件管理页的 `data-plugin-panel`、
`data-plugin-header-part="tabs"`、标签页角色和按钮 ID 查找目标。
每次最多等待两帧，结构不匹配时放弃跳转。
若入口配置稍后才就绪，仅在原临时标签页仍选中且用户没有另行操作时重新定位一次。
排序通过 `@miorin/dsh-plugin-manager-ui/tab-order` 在原生标签栏上调整显示顺序和键盘操作。

## 检查

`pnpm test` 构建并运行入口、快捷键、排序和多行集成测试。
`pnpm run check` 分别校验客户端和宿主类型，再核对构建产物和目标安装版本。
验证实机时检查侧栏进入、快捷键往返、详情页设置和标签栏排序入口，分别关闭再开启三个组件，
确认其他功能保持可用，原有偏好不变。
