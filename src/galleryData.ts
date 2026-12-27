import JSZip from 'jszip';
import {fromZIP,studioBlob,sanitizeDesign,defaultDesign,type Bundle,type StudioDesign,type Kind} from './model';

export const GALLERY_LIMIT=85*1024*1024, WORK_LIMIT=60;
export type WorkInfo={id:string;design:StudioDesign;author:string;cover:string;kind:Kind;labels:string[]};
export type Work=WorkInfo&{bundle:Bundle};
export type Gallery={title:string;description:string;theme:string;works:Work[]};
export type PublicGallery={title:string;description:string;theme:string;works:WorkInfo[];single:boolean};
export const blankGallery=():Gallery=>({title:'우리 반 AI 작품 전시관',description:'친구들이 직접 학습시킨 인공지능을 체험해 보세요.',theme:'ocean',works:[]});
const str=(v:unknown,max:number,fallback='')=>typeof v==='string'?v.slice(0,max):fallback;
const coverOK=(v:unknown):v is string=>typeof v==='string'&&v.length<1_600_000&&/^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(v);
const idOK=(v:unknown):v is string=>typeof v==='string'&&/^[a-zA-Z0-9_-]{1,64}$/.test(v);
export const workId=()=>crypto.randomUUID?.()??('w-'+Date.now()+'-'+Math.random().toString(36).slice(2));
export function workFrom(bundle:Bundle,design?:StudioDesign,filename=''):Work{
 return {id:workId(),bundle,design:design??{...defaultDesign,title:bundle.name==='티처블 머신 모델'?(filename.replace(/(?:\.aistudio)?\.zip$/i,'')||'나만의 AI'):bundle.name,messages:{}},author:'',cover:'',kind:bundle.kind,labels:bundle.labels};
}
export function totalBytes(works:Work[]){return works.reduce((n,w)=>n+[...w.bundle.files.values()].reduce((a,b)=>a+b.byteLength,0)+w.cover.length,0)}
export function checkGallery(works:Work[]){if(works.length>WORK_LIMIT)throw Error('한 전시관에는 최대 '+WORK_LIMIT+'개 작품을 등록할 수 있습니다.');if(totalBytes(works)>GALLERY_LIMIT)throw Error('모델과 이미지의 총 용량이 85MB를 초과합니다. 전시관을 나누어 주세요.');}
function info(w:WorkInfo):WorkInfo{return {id:w.id,design:sanitizeDesign(w.design),author:str(w.author,60),cover:coverOK(w.cover)?w.cover:'',kind:w.kind,labels:w.labels.map(x=>str(x,120)).slice(0,200)}}
function parseGallery(v:any):PublicGallery{
 if(v?.format!=='my-ai-gallery-v1'||!Array.isArray(v.works)||v.works.length>WORK_LIMIT)throw Error('지원하지 않는 전시관 파일입니다.');
 const seen=new Set<string>();const works=v.works.map((w:any)=>{
  if(!idOK(w.id)||seen.has(w.id)||!['image','audio','pose'].includes(w.kind)||!Array.isArray(w.labels))throw Error('전시관 작품 정보가 잘못되었습니다.');
  seen.add(w.id);return info(w);
 });
 return {title:str(v.title,100,'AI 작품 전시관'),description:str(v.description,350),theme:['ocean','forest','sunset','violet'].includes(v.theme)?v.theme:'ocean',works,single:v.single===true};
}
export function download(blob:Blob,name:string){const url=URL.createObjectURL(blob);const a=document.createElement('a');a.href=url;a.download=name.replace(/[\\/:*?"<>|]/g,'_');a.click();setTimeout(()=>URL.revokeObjectURL(url),1000)}
const pathFor=(id:string)=>'works/'+id+'.zip';
export async function restoreGallery(file:File):Promise<Gallery>{
 if(file.size>100*1024*1024)throw Error('전시관 ZIP은 100MB 이하만 지원합니다.');
 const zip=await JSZip.loadAsync(file);let bytes=0;const entries=Object.values(zip.files).filter(x=>!x.dir);if(entries.length>300)throw Error('파일이 너무 많습니다.');
 for(const e of entries){const n=(e as any)._data?.uncompressedSize;if(!Number.isSafeInteger(n)||n<0||(bytes+=n)>100*1024*1024)throw Error('압축 해제 용량 제한을 초과했습니다.');}
 const manifest=zip.file('gallery.json');if(!manifest)throw Error('전시관 ZIP 파일을 선택하세요.');
 const g=parseGallery(JSON.parse(await manifest.async('string')));const works:Work[]=[];
 for(const w of g.works){const f=zip.file(pathFor(w.id));if(!f)throw Error('작품 파일이 없습니다: '+w.design.title);const {bundle}=await fromZIP(new File([await f.async('blob')],w.id+'.zip'));if(bundle.kind!==w.kind)throw Error('작품 모델 종류가 일치하지 않습니다.');works.push({...w,bundle,labels:bundle.labels});checkGallery(works);}
 return {...g,works};
}
async function fetchLocal(path:string,signal?:AbortSignal):Promise<Response>{
 if(!/^[A-Za-z0-9._/-]+$/.test(path)||path.startsWith('/')||path.split('/').some(x=>x==='..'||x==='.')||path.includes('//'))throw Error('잘못된 파일 경로입니다.');
 const url=new URL(path,document.baseURI);if(url.origin!==location.origin)throw Error('외부 파일은 지원하지 않습니다.');
 const res=await fetch(url,{credentials:'omit',redirect:'error',referrerPolicy:'no-referrer',signal});if(!res.ok)throw Error('파일을 불러올 수 없습니다: '+path);return res;
}
export async function loadPublicGallery(signal?:AbortSignal){return parseGallery(await (await fetchLocal('gallery.json',signal)).json())}
export async function loadPublicWork(w:WorkInfo,signal:AbortSignal):Promise<{bundle:Bundle;design:StudioDesign}>{
 const res=await fetchLocal(pathFor(w.id),signal);
 const b=await res.blob();if(b.size>GALLERY_LIMIT)throw Error('작품 용량 제한을 초과했습니다.');
 const {bundle}=await fromZIP(new File([b],w.id+'.zip'));if(bundle.kind!==w.kind)throw Error('작품 모델 종류가 일치하지 않습니다.');return {bundle,design:w.design};
}
const CSP="default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; media-src 'self' blob:; connect-src 'self'; font-src 'self'; object-src 'none'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'; worker-src 'self' blob:";
const config={framework:null,headers:[{source:'/(.*)',headers:[{key:'Content-Security-Policy',value:CSP},{key:'Referrer-Policy',value:'no-referrer'},{key:'Permissions-Policy',value:'camera=(self), microphone=(self), geolocation=(), payment=(), usb=()'},{key:'X-Content-Type-Options',value:'nosniff'}]}]};
export async function exportGallery(g:Gallery,web:boolean,single=false,progress:(m:string)=>void=()=>{}){
 if(!g.works.length)throw Error('작품을 한 개 이상 등록하세요.');checkGallery(g.works);
 const zip=new JSZip();const manifest={format:'my-ai-gallery-v1',title:g.title||'AI 작품 전시관',description:g.description,theme:g.theme,single,works:g.works.map(info)};
 zip.file('gallery.json',JSON.stringify(manifest));
 for(const [i,w] of g.works.entries()){progress('작품 패키징 '+(i+1)+' / '+g.works.length);zip.file(pathFor(w.id),await studioBlob(w.bundle,w.design),{compression:'STORE'});}
 if(web){
  progress('웹 실행 파일 준비 중…');
  const runtime=await (await fetchLocal('export-runtime.json')).json();
  if(!Array.isArray(runtime.files)||runtime.files.length>100)throw Error('배포용 빌드 정보가 없습니다. Vercel에 새 버전을 배포한 뒤 다시 시도하세요.');
  for(const path of runtime.files){
   if(typeof path!=='string')throw Error('잘못된 실행 파일입니다.');
   if(path.startsWith('models/posenet/')&&!g.works.some(w=>w.kind==='pose'))continue;
   if(path==='index.html'){
    const html=await (await fetchLocal(path)).text();if(!html.includes('<div id="root"></div>'))throw Error('배포 페이지를 만들 수 없습니다.');
    zip.file(path,html.replace('<div id="root"></div>','<div id="root" data-exhibition="true"></div>').replace('</head>','<meta name="robots" content="noindex,nofollow"/></head>'));
   }else zip.file(path,await (await fetchLocal(path)).arrayBuffer());
  }
  zip.file('vercel.json',JSON.stringify(config,null,2));
 }
 progress('ZIP 생성 중…');
 const blob=await zip.generateAsync({type:'blob',compression:'DEFLATE',compressionOptions:{level:3}});
 if(blob.size>100*1024*1024)throw Error('ZIP 파일이 100MB를 초과합니다. 전시관을 나누어 주세요.');
 download(blob,(g.title.trim()||'AI전시관')+(web?'-웹배포.zip':'-편집백업.zip'));
}
export async function coverFrom(file:File):Promise<string>{
 if(file.size>5*1024*1024||!['image/jpeg','image/png','image/webp'].includes(file.type))throw Error('JPG, PNG, WEBP 5MB 이하 이미지를 선택하세요.');
 const bitmap=await createImageBitmap(file);try{const c=document.createElement('canvas');const scale=Math.min(1,720/Math.max(bitmap.width,bitmap.height));c.width=Math.max(1,Math.round(bitmap.width*scale));c.height=Math.max(1,Math.round(bitmap.height*scale));c.getContext('2d')!.drawImage(bitmap,0,0,c.width,c.height);return c.toDataURL('image/jpeg',.8);}finally{bitmap.close()}
}
