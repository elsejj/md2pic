export const DEFAULT_MARKDOWN = `# md2pic 分页图文排版指南

**md2pic** 是一款纯前端 Markdown 分页转图片工具。它可以根据设定的逻辑宽高、四边边距与页眉页脚，将任意长文自动切分为多张**绝不溢出、高清锐利**的独立图片。

> [!TIP]
> 你可以直接在左侧编辑器中粘贴或拖拽本地图片，也可以通过顶部工具条随时切换 **7 套主题**、**分页/长图模式** 以及 **96–300 DPI** 导出清晰度。

## 1. 数学公式与排版能力

支持行内公式如质能方程 $E = mc^2$ 与欧拉恒等式 $e^{i\\pi} + 1 = 0$，也支持多行块级公式居中排版：

$$
\\mathcal{L}(\\theta) = -\\frac{1}{N} \\sum_{i=1}^{N} \\left[ y_i \\log \\hat{y}_i + (1 - y_i) \\log (1 - \\hat{y}_i) \\right] + \\frac{\\lambda}{2} \\|\\theta\\|_2^2
$$

以及矩阵与积分表达式：

$$
\\int_{-\\infty}^{+\\infty} e^{-x^2}\\,dx = \\sqrt{\\pi}, \\qquad
A = \\begin{pmatrix}
\\cos\\theta & -\\sin\\theta \\\\
\\sin\\theta & \\cos\\theta
\\end{pmatrix}
$$

## 2. Mermaid 流程图自动适配

遇到高度较大的流程图时，分页引擎会自动检测容器可用高度；若单图过高，将按比例等比缩放以保证完整呈现于一页之中：

\`\`\`mermaid
flowchart LR
    A[Markdown 源码] --> B[AST 解析与扩展]
    B --> C[KaTeX 公式 & 代码高亮]
    B --> D[Mermaid SVG 渲染]
    C --> E{分页高度测算}
    D --> E
    E -->|匹配高度| F[智能拆分页卡片]
    F --> G[SnapDOM 高清导出 PNG/ZIP]
\`\`\`

> [!WARNING]
> 若你在文档中引用了外部图床图片，部分站点可能未开启 CORS 跨域许可，导致导出时图片无法内嵌。推荐直接复制截图后在此粘贴。

<!-- pagebreak -->

## 3. 代码高亮与智能跨页拆分

当遇到超出单页高度的长代码块或长表格时，引擎会自动按行或按表格行拆分，并为跨页表格重复表头：

\`\`\`typescript
interface PageBox {
  index: number;
  width: number;
  height: number;
  contentHeight: number;
}

export function computeExportScale(dpi: number): number {
  const safeDpi = Math.max(72, Math.min(600, dpi));
  return safeDpi / 96;
}

export async function exportPagesAsZip(pages: PageBox[]): Promise<void> {
  for (const page of pages) {
    console.info(\`Rendering page #\${page.index + 1} (\${page.width}x\${page.height})\`);
  }
}
\`\`\`

### 常用预设尺寸对照表

| 场景预设 | 逻辑尺寸 (px) | 默认 DPI | 导出像素分辨率 | 适用平台 |
| :--- | :--- | :--- | :--- | :--- |
| 小红书 3:4 | 540 × 720 | 192 (2×) | 1080 × 1440 | 小红书图文 |
| 手机竖屏 9:16 | 450 × 800 | 192 (2×) | 900 × 1600 | 微信/朋友圈长卡 |
| 方形卡片 1:1 | 600 × 600 | 192 (2×) | 1200 × 1200 | Instagram / 封面 |
| A4 文档 | 794 × 1123 | 300 (印刷) | 2481 × 3509 | 文档归档 / 打印 |
| PPT 16:9 | 960 × 540 | 192 (2×) | 1920 × 1080 | 幻灯片 / 横版分享 |
| 单张长图 | 自定义宽 × 自适应 | 192 (2×) | 宽度 ×2 | 长文一图到底 |

### 导出前检查清单

- [x] 已确认主题配色、字体大小与四边留白比例
- [x] 页眉页脚变量 \`{page}\` / \`{total}\` / \`{title}\` 显示正常
- [ ] 选择目标格式（PNG / JPEG / WebP）并点击右上角 **导出全部**
`;
