import http from 'node:http';
import {readFile,stat} from 'node:fs/promises';
import {join,resolve,extname} from 'node:path';
import {fileURLToPath} from 'node:url';
const root=resolve(fileURLToPath(new URL('./dist',import.meta.url)));
const csp="default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; media-src 'self' blob:; connect-src 'self' https://storage.googleapis.com/tm-model/; font-src 'self'; object-src 'none'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'; worker-src 'self' blob:";
const mime={'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.json':'application/json','.bin':'application/octet-stream'};
const server=http.createServer(async(req,res)=>{
 res.setHeader('Content-Security-Policy',csp);res.setHeader('Referrer-Policy','no-referrer');res.setHeader('Permissions-Policy','camera=(self), microphone=(self), geolocation=(), payment=(), usb=()');res.setHeader('X-Content-Type-Options','nosniff');res.setHeader('Cache-Control','no-store');
 try{if(!['GET','HEAD'].includes(req.method)){res.writeHead(405);res.end();return;}const path=decodeURIComponent(new URL(req.url,'http://localhost').pathname);const full=resolve(join(root,path==='/'?'index.html':path));if(!full.startsWith(root+'/')&&!full.startsWith(root+'\\')){res.writeHead(403);res.end();return;}if(!(await stat(full)).isFile())throw Error();res.setHeader('Content-Type',mime[extname(full)]||'application/octet-stream');res.end(req.method==='HEAD'?undefined:await readFile(full));}catch{res.writeHead(404);res.end('Not found');}
});
const port=Number(process.env.PORT||4173);server.listen(port,'127.0.0.1',()=>console.log('My AI Studio: http://localhost:'+port+' (Ctrl+C to stop)'));
