// scripts/load-game.mjs — 供测试与压测脚本共用的源码加载器
// 默认按 index.html 中的 <script src="js/..."> 顺序拼装全部模块源码；
// 若传入环境变量 REGICIDE_HTML，则兼容从单文件 HTML 的内联 <script> 中读取。
import fs from 'node:fs';
import path from 'node:path';

export function loadGameSource(rootDir) {
  const singleFile = process.env.REGICIDE_HTML;
  if (singleFile) {
    const html = fs.readFileSync(singleFile, 'utf8');
    const match = html.match(/<script>([\s\S]*?)<\/script>/);
    if (!match) throw new Error('未在单文件 HTML 中找到内联 <script>：' + singleFile);
    return match[1];
  }

  const indexPath = path.join(rootDir, 'index.html');
  if (fs.existsSync(indexPath)) {
    const html = fs.readFileSync(indexPath, 'utf8');
    const scripts = [...html.matchAll(/<script\s+src="([^"]+)"><\/script>/g)].map(m => m[1]);
    if (scripts.length > 0) {
      const parts = scripts.map(rel => {
        const abs = path.join(rootDir, rel);
        return `/* --- ${rel} --- */\n` + fs.readFileSync(abs, 'utf8').replace(/^'use strict';\r?\n?/m, '');
      });
      return `(function () {\n'use strict';\n${parts.join('\n')}\n})();`;
    }
  }

  // 回退：旧单文件 弑君者.html
  const fallback = path.join(rootDir, '弑君者.html');
  const html = fs.readFileSync(fallback, 'utf8');
  const match = html.match(/<script>([\s\S]*?)<\/script>/);
  if (!match) throw new Error('未找到可加载的游戏脚本');
  return match[1];
}
