// Bake code-built Three.js models to GLB for Cesium (Nig-Sails is a Cesium game; Three.js is a dev-only build tool here).
// Every src/models/procedural/<name>.ts that exports build<Name>(): THREE.Group becomes public/models/procedural/<name>.glb.
// Usage: npm run bake:models [name ...]
import { readdirSync, mkdirSync, writeFileSync } from 'fs';
import { pathToFileURL } from 'url';
import path from 'path';
// GLTFExporter (binary) needs FileReader; Node has Blob but not FileReader.
globalThis.FileReader ??= class { readAsArrayBuffer(b) { b.arrayBuffer().then(r => { this.result = r; this.onloadend?.(); }); } readAsDataURL(b) { b.arrayBuffer().then(r => { this.result = 'data:' + (b.type || 'application/octet-stream') + ';base64,' + Buffer.from(r).toString('base64'); this.onloadend?.(); }); } };
const { GLTFExporter } = await import('three/examples/jsm/exporters/GLTFExporter.js');
const dir = 'src/models/procedural', out = 'public/models/procedural';
mkdirSync(out, { recursive: true });
const want = process.argv.slice(2);
const files = readdirSync(dir).filter(f => f.endsWith('.ts') && !f.endsWith('.d.ts') && (!want.length || want.includes(f.slice(0, -3))));
let n = 0;
for (const f of files) {
  const mod = await import(pathToFileURL(path.resolve(dir, f)).href);
  const fn = Object.entries(mod).find(([k, v]) => /^build[A-Z]/.test(k) && typeof v === 'function');
  if (!fn) { console.log('skip (no build*)', f); continue; }
  const group = fn[1]();
  group.updateMatrixWorld(true);
  const glb = await new GLTFExporter().parseAsync(group, { binary: true });
  const dst = path.join(out, f.replace(/\.ts$/, '.glb'));
  writeFileSync(dst, Buffer.from(glb));
  console.log('baked', dst, Math.round(glb.byteLength / 1024) + ' KB'); n++;
}
console.log('BAKE DONE', n);
