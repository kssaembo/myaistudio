import { defineConfig } from 'vite';
const headers = {
  'Content-Security-Policy': "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; media-src 'self' blob:; connect-src 'self' https://storage.googleapis.com/tm-model/; font-src 'self'; object-src 'none'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'; worker-src 'self' blob:",
  'Referrer-Policy': 'no-referrer',
  'Permissions-Policy': 'camera=(self), microphone=(self), geolocation=(), payment=(), usb=()',
  'X-Content-Type-Options': 'nosniff'
};
export default defineConfig({plugins:[{name:'seedrandom-csp-safe-global',enforce:'pre',transform(code,id){if(id.replaceAll('\\','/').endsWith('/seedrandom/seedrandom.js')) return code.replace("(0, eval)('this')", 'globalThis');}}],build:{target:'es2022'}, preview:{headers}, server:{host:'127.0.0.1'}});
