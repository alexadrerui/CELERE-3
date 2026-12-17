// node tools/kitlab/compare_quad.mjs <out> <model> name:ex,ey,ez,tx,ty,tz ...  (Kit Lab server up) -> per camera: ours, kit 3D, Fantasma, Arame, tiled 2x2
import puppeteer from 'puppeteer-core';
const [out, id, ...cams] = process.argv.slice(2);
const b = await puppeteer.launch({ executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: 'new', args: ['--use-angle=d3d11', '--ignore-gpu-blocklist'] });
const p = await b.newPage(); await p.setViewport({ width: 1600, height: 900 }); p.on('pageerror', (e) => console.log('PAGEERR', e.message));
await p.goto('http://localhost:8130/source/tools/kitlab/kitlab.html'); await new Promise((r) => setTimeout(r, 1500));
await p.evaluate(async (id) => { __kitlab.pick(id); await __kitlab.kit(1); document.getElementById('kitAlpha').value = 45; }, id);
for (let i = 0; i < 60 && /carregando/.test(await p.evaluate(() => document.getElementById('kitInfo').textContent)); i++) await new Promise((r) => setTimeout(r, 250));
for (const c of cams) { const [n, v] = c.split(':'); const k = v.split(',').map(Number); const shots = [];
  for (const m of [0, 3, 1, 2]) { await p.evaluate(async (m, k) => { await __kitlab.kit(m); __kitlab.look(k.slice(0, 3), k.slice(3)); }, m, k); await new Promise((r) => setTimeout(r, 450));
    shots.push(await (await p.$('#c')).screenshot({ encoding: 'base64' })); }
  const html = `<body style="margin:0;background:#111;display:grid;grid-template-columns:1fr 1fr;gap:4px;font:14px sans-serif;color:#ddd">${['nosso', 'kit 3D', 'fantasma (kit por cima)', 'arame (kit)'].map((t, i) => `<div style="position:relative"><img style="width:100%" src="data:image/png;base64,${shots[i]}"><span style="position:absolute;left:6px;top:4px;background:#000a;padding:1px 6px">${t}</span></div>`).join('')}</body>`;
  const q = await b.newPage(); await q.setViewport({ width: 1320, height: 1000 }); await q.setContent(html); await new Promise((r) => setTimeout(r, 300)); await q.screenshot({ path: `${out}/${n}.png`, fullPage: true }); await q.close(); console.log(n); }
await b.close();
