// node tools/kitlab/scene_measure.mjs [label]  (Kit Lab server on :8130; puppeteer-core and Chrome, as section_check.mjs)
// What the main scene costs now: page size, load time, and GPU time and triangles at each of the six preset views, at
// 1920 x 1080. Run it before and after adding an element, with nothing else using the GPU; compare the two.
import puppeteer from 'puppeteer-core';
const b = await puppeteer.launch({ executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: 'new', args: ['--use-angle=d3d11', '--ignore-gpu-blocklist', '--enable-unsafe-webgpu'] });
try {
  const p = await b.newPage(), url = 'http://localhost:8130/dev.html'; await p.setViewport({ width: 1600, height: 950 });
  const size = (await (await fetch(url)).arrayBuffer()).byteLength, t0 = Date.now();
  await p.goto(url + '?auto=1&w=1920&h=1080'); await p.waitForFunction(() => window.__ready || window.__err, { timeout: 60000 });
  const err = await p.evaluate(() => window.__err); if (err) throw new Error(err);
  console.log(`${process.argv[2] || 'scene'}: dev.html ${(size / 1e6).toFixed(2)} MB (readable), loaded in ${((Date.now() - t0) / 1000).toFixed(1)} s`);
  for (let i = 0; i < 6; i++) {
    await p.evaluate((i) => __shot({ pose: i, frames: 40 }).then(() => 1), i); await new Promise((r) => setTimeout(r, 200));
    const ms = (await p.evaluate(() => __stats())).split('total ')[1], n = await p.evaluate(() => __count());
    console.log(`view ${i + 1}: GPU ${ms} · ` + n.split('\n').map((l) => l.match(/^(main|mirror|shadow): [\d.]+ M/)).filter(Boolean).map((m) => m[0]).join(' · ') + ' triangles');
  }
} finally { await b.close(); }
