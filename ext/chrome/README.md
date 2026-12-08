# md2pic Chrome 浏览器扩展

将 `md2pic` 的构建产物（`dist/`）打包为支持读取本地 Markdown 文件与本地图片的 Manifest V3 扩展。

## 1. 构建扩展包

在仓库根目录执行：

```bash
bun run build:chrome
```

该命令会先执行 `bun run build.ts` 生成 `dist/`，再将静态资源同步到 `ext/chrome/app/`，自动移除不兼容扩展 CSP 的第三方统计脚本，并校验 `manifest.json` 引用的所有文件。

## 2. 在 Chrome 中加载扩展

1. 打开 Chrome 地址栏并访问 `chrome://extensions/`。
2. 打开右上角 **开发者模式（Developer mode）**。
3. 点击 **加载已解压的扩展程序（Load unpacked）**，选择本项目的 `ext/chrome` 目录。

## 3. 开启「允许访问文件网址」权限（读取本地路径/相对图片必需）

1. 在 `chrome://extensions/` 中找到 **md2pic — Markdown 分页转图片**，点击 **详情（Details）**。
2. 向下滚动并开启 **允许访问文件网址（Allow access to file URLs）**。
   > 若未开启此开关，扩展界面顶部会提示「前往开启权限」，且无法通过绝对路径、`file://` 或直接打开本地 `.md` 标签页读取文件与本地图片；但仍可通过「打开文件 / 打开目录」按钮使用系统选择器读取。

## 4. 读取本地文件与图片的方式

- **双击 / 浏览器直接打开本地 `.md` 文件（自动跳转）**：
  - 将系统 `.md` / `.markdown` 默认打开方式设为 Chrome（例如 Linux 下 `xdg-mime default google-chrome.desktop text/markdown`；macOS 在 Finder 中「显示简介 → 打开方式 → 全部更改」；Windows 右键「打开方式」设为 Chrome），或直接将 `.md` 文件拖入 Chrome 标签页。
  - 默认开启「**自动接管 .md**」开关：当 Chrome 打开 `file:///*.md` 或 `file:///*.markdown` 时，无需点击浮窗，扩展会自动将该标签页跳转到 md2pic 并载入文件内容与本地相对路径图片。
  - 如需临时查看原始文件而不跳转，可在工具栏关闭「自动接管 .md」（关闭后会回退为右上角「用 md2pic 排版转图」浮窗按钮），或在 URL 后附加 `?md2pic_raw=1`。
- **输入本地绝对路径或 `file://` 地址**：在扩展主界面顶部的「本地文件」栏输入例如 `/home/user/docs/note.md` 或 `C:\docs\note.md`，点击「读取」。
- **系统文件 / 目录选择器**：
  - 点击 **打开文件**：通过 File System Access API 选择单个 `.md` / `.markdown` / `.txt` 文件，支持一键 **重新读取** 磁盘最新内容。
  - 点击 **打开目录**：挂载整个本地文件夹，可在下拉菜单中切换目录内的多个 Markdown 文件，并自动读取并内嵌目录内的相对路径图片（如 `./images/fig.png`、`../assets/logo.svg`）以支持正常导出图片/ZIP。
- **拖拽与右键菜单**：可直接将本地 `.md` 文件拖入左侧编辑器，或在任意网页选中 Markdown 文本后右键 **「将选中文本导入 md2pic」**。
