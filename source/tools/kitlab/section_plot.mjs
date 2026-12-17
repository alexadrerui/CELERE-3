// node sec_plot.mjs <out.png> <model> <axis> <value> <u0> <u1> <w0> <w1>  -> both sections (ours orange, kit cyan) in a metric grid
import puppeteer from 'puppeteer-core';
const [out, id, ax, v, u0, u1, w0, w1] = process.argv.slice(2);
const b = await puppeteer.launch({ executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: 'new', args: ['--use-angle=d3d11', '--ignore-gpu-blocklist'] });
const p = await b.newPage(); await p.setViewport({ width: 1200, height: 1000 });
await p.goto('http://localhost:8130/source/tools/kitlab/kitlab.html'); await new Promise((r) => setTimeout(r, 1500));
await p.evaluate(async (id) => { __kitlab.pick(id); await __kitlab.kit(1); }, id); await new Promise((r) => setTimeout(r, 2500));
const S = await p.evaluate((ax, v) => __kitlab.sections(ax, +v), ax, v);
const [U, W] = ax === 'y' ? [0, 2] : ax === 'x' ? [2, 1] : [0, 1];
const html = `<canvas id=c width=1100 height=950></canvas><script>
const S=${JSON.stringify(S)}, B=[${u0},${u1},${w0},${w1}], c=document.getElementById('c'), g=c.getContext('2d');
const sx=1000/(B[1]-B[0]), sy=880/(B[3]-B[2]), s=Math.min(sx,sy), X=(u)=>60+(u-B[0])*s, Y=(w)=>${ax === 'y' ? '30+(w-B[2])*s' : '910-(w-B[2])*s'};
g.fillStyle='#16140f'; g.fillRect(0,0,1100,950); g.font='12px sans-serif';
for(let u=Math.ceil(B[0]);u<=B[1];u+=0.5){g.strokeStyle=u%1?'#2a2620':'#4a4436';g.beginPath();g.moveTo(X(u),0);g.lineTo(X(u),950);g.stroke(); if(!(u%1)){g.fillStyle='#aaa';g.fillText(u,X(u)+2,12);}}
for(let w=Math.ceil(B[2]);w<=B[3];w+=0.5){g.strokeStyle=w%1?'#2a2620':'#4a4436';g.beginPath();g.moveTo(0,Y(w));g.lineTo(1100,Y(w));g.stroke(); if(!(w%1)){g.fillStyle='#aaa';g.fillText(w,2,Y(w)-2);}}
for(const [arr,col] of [[S.kit,'#19d6ff'],[S.ours,'#ff8020']]){g.strokeStyle=col;g.lineWidth=2;g.beginPath();for(let i=0;i<arr.length;i+=6){g.moveTo(X(arr[i+${U}]),Y(arr[i+${W}]));g.lineTo(X(arr[i+3+${U}]),Y(arr[i+3+${W}]));}g.stroke();}
g.fillStyle='#fff';g.fillText('${id} corte ${ax}=${v}  (laranja nosso, ciano kit; grade 0,5 m)  eixos: ${ax === 'y' ? 'x →, z ↓' : ax === 'x' ? 'z →, y ↑' : 'x →, y ↑'}',60,945);
</script>`;
const q = await b.newPage(); await q.setViewport({ width: 1100, height: 950 }); await q.setContent(html); await new Promise((r) => setTimeout(r, 300)); await q.screenshot({ path: out }); await b.close();
