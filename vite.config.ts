import { readdirSync, writeFileSync, copyFileSync } from 'node:fs';
import { join } from 'node:path';
import { defineConfig } from 'vite';
const headers = {
  'Content-Security-Policy': "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; media-src 'self' blob:; connect-src 'self' https://storage.googleapis.com/tm-model/; font-src 'self'; object-src 'none'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'; worker-src 'self' blob:",
  'Referrer-Policy': 'no-referrer',
  'Permissions-Policy': 'camera=(self), microphone=(self), geolocation=(), payment=(), usb=()',
  'X-Content-Type-Options': 'nosniff'
};
export default defineConfig({plugins:[{name:'gallery-runtime',writeBundle(options){const dir=options.dir||'dist';const walk=(sub=''):string[]=>readdirSync(join(dir,sub),{withFileTypes:true}).flatMap(e=>{const p=sub+e.name;return e.isDirectory()?walk(p+'/'):[p]});copyFileSync('THIRD_PARTY_LICENSES.txt',join(dir,'THIRD_PARTY_LICENSES.txt'));const files=walk().filter(p=>p==='index.html'||p==='THIRD_PARTY_LICENSES.txt'||p.startsWith('assets/')||p.startsWith('models/posenet/'));writeFileSync(join(dir,'export-runtime.json'),JSON.stringify({files}));}},{name:'seedrandom-csp-safe-global',enforce:'pre',transform(code,id){if(id.replaceAll('\\','/').endsWith('/seedrandom/seedrandom.js')) return code.replace("(0, eval)('this')", 'globalThis');}}],build:{target:'es2022'}, preview:{headers}, server:{host:'127.0.0.1'}});
