import { existsSync } from 'node:fs';
import { resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';
import { build } from 'vite';

const root = fileURLToPath(new URL('../client/', import.meta.url));
const entry = resolve(root, 'test-fixture.jsx').replaceAll('\\', '/');

// Intercept at context level so calculator popups also stay offline.
export async function launchFixture(source) {
  const bundle = await build({root, logLevel:'error', build:{write:false, rollupOptions:{input:entry}},
    plugins:[{name:'gw-fixture',resolveId(id){if(id===entry)return entry;},load(id){if(id===entry)return source;}}]});
  const files = new Map(bundle.output.map(f=>['/'+f.fileName,f]));
  const html = `<meta charset="utf-8"><meta name="viewport" content="width=device-width">
  <div id="root"></div><link rel="stylesheet" href="/${bundle.output.find(f=>f.fileName.endsWith('.css')).fileName}">
  <script type="module" src="/${bundle.output.find(f=>f.isEntry).fileName}"></script>`;
  const art = resolve(root,'public/art');
  const browser=await chromium.launch({args:process.env.GW_SOFTWARE_GPU==='1'?['--use-angle=swiftshader','--disable-gpu-compositing']:[],channel:existsSync(chromium.executablePath())?undefined:'chrome'});
  async function open(width,height){
    const context=await browser.newContext({viewport:{width,height},serviceWorkers:'block'});
    context.setDefaultTimeout(10000);
    const errors=[];
    context.on('page',p=>p.on('pageerror',e=>{errors.push(e.message);console.error(e.message);}));
    await context.route('**/*',route=>{
      const url = new URL(route.request().url());
      if(!['http://localhost','http://rur.localhost'].includes(url.origin))return route.abort();
      const path = decodeURIComponent(url.pathname);
      if(path==='/' || path==='/fleets' || path==='/ferramentas')return route.fulfill({contentType:'text/html',body:html});
      const file=files.get(path);
      if(file)return route.fulfill({contentType:file.type==='chunk'?'text/javascript':'text/css',body:file.code??file.source});
      if(path.startsWith('/api/'))errors.push(path);
      const asset = resolve(root,'public',path.slice(1));
      if(asset.startsWith(art+sep) && existsSync(asset))return route.fulfill({path:asset});
      return route.abort();
    });
    return {context,errors,page:await context.newPage()};
  }
  return {open,close:()=>browser.close()};
}
