// scripts/build-singlefile.mjs — 一键将多文件工程打包为单文件 弑君者.html
// 用法：
//   node scripts/build-singlefile.mjs          → 生成 弑君者.html（发给群友双击即玩）
//   node scripts/build-singlefile.mjs --web    → 同时同步到 弑君者-web/index.html（手机局域网试玩）
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const indexHtml = fs.readFileSync(path.join(root, 'index.html'), 'utf8');

// 1. 内联 CSS（把 ../assets/ 还原为 assets/）
let css = fs.readFileSync(path.join(root, 'css', 'style.css'), 'utf8');
css = css.replace(/url\((['"]?)\.\.\/assets\//g, 'url($1assets/');
const indentedCss = css.trimEnd().split(/\r?\n/).map(l => (l ? '  ' + l : '')).join('\n');

// 2. 按 index.html 顺序合并全部 js/*.js 并包进 IIFE
const scripts = [...indexHtml.matchAll(/<script\s+src="([^"]+)"><\/script>/g)].map(m => m[1]);
if (scripts.length === 0) throw new Error('index.html 中未找到任何 <script src="...">');

const jsParts = scripts.map(rel => {
  const code = fs.readFileSync(path.join(root, rel), 'utf8')
    .replace(/^\/\/[^\r\n]*\r?\n/, '')
    .replace(/^'use strict';\r?\n+/, '')
    .trimEnd();
  return `  // >>> ${rel}\n` + code.split(/\r?\n/).map(l => (l ? '  ' + l : '')).join('\n');
});
const combinedJs = `(function () {\n  'use strict';\n\n${jsParts.join('\n\n')}\n})();`;

// 语法校验合并后的 JS
new Function(combinedJs);

// 3. 替换 <link> 和 <script src="..."> 生成单文件 HTML
let out = indexHtml.replace(
  /[ \t]*<link\s+rel="stylesheet"\s+href="css\/style\.css"\s*\/?>/,
  `<style>\n${indentedCss}\n</style>`
);
out = out.replace(
  /(?:[ \t]*<script\s+src="[^"]+"><\/script>\r?\n?)+/,
  `<script>\n${combinedJs}\n</script>\n`
);

const distHtml = path.join(root, '弑君者.html');
fs.writeFileSync(distHtml, out, 'utf8');
console.log(`已生成单文件：${distHtml} (${(out.length / 1024).toFixed(1)} KB, 含 ${scripts.length} 个 JS 模块)`);

if (process.argv.includes('--web')) {
  const webDir = path.join(root, '弑君者-web');
  if (fs.existsSync(webDir)) {
    fs.writeFileSync(path.join(webDir, 'index.html'), out, 'utf8');
    console.log(`已同步手机版：${path.join(webDir, 'index.html')}`);
  } else {
    console.log('未找到 弑君者-web/ 目录，跳过同步。');
  }
}
