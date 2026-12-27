import * as tf from '@tensorflow/tfjs';
import {CustomMobileNet} from '@teachablemachine/image';
import {CustomPoseNet, drawKeypoints, drawSkeleton} from '@teachablemachine/pose';
import * as posenet from '@tensorflow-models/posenet';
import * as speech from '@tensorflow-models/speech-commands';
import JSZip from 'jszip';
export type Kind='image'|'audio'|'pose';
export type Prediction={className:string;probability:number};
export type Files=Map<string,Uint8Array>;
export type Bundle={kind:Kind;labels:string[];name:string;files:Files; source:string};
export type StudioDesign={title:string;intro:string;theme:string;threshold:number;messages:Record<string,string>};
export const defaultDesign:StudioDesign={title:'나만의 AI',intro:'AI가 어떤 결과를 알려 주는지 체험해 보세요.',theme:'ocean',threshold:70,messages:{}};
export const MAX=128*1024*1024;
const decoder=new TextDecoder();
const parse=(v:Uint8Array|undefined)=>{if(!v)throw Error('모델 파일이 없습니다.');return JSON.parse(decoder.decode(v));};
const safePath=(p:unknown):p is string=>typeof p==='string'&&/^[A-Za-z0-9._-]+(?:\/[A-Za-z0-9._-]+)*$/.test(p)&&p.split('/').every(x=>x!=='.'&&x!=='..');
export function normalizeURL(s:string){
 const u=new URL(s.trim()); if(u.protocol!=='https:'||u.host!=='teachablemachine.withgoogle.com'||u.username||u.password)throw Error('티처블 머신의 공식 HTTPS 모델 링크만 사용할 수 있습니다.');
 const match=u.pathname.match(/^\/models\/([A-Za-z0-9_-]+)\/?(?:model\.json)?$/);if(!match)throw Error('모델 내보내기에서 생성된 /models/…/ 링크를 입력하세요.');
 return 'https://teachablemachine.withgoogle.com/models/'+match[1]+'/';
}
function manifestPaths(j:any):string[]{
 if(!j?.modelTopology||!Array.isArray(j.weightsManifest)||j.weightsManifest.length===0)throw Error('TensorFlow.js 모델 형식이 아닙니다.');
 const paths=j.weightsManifest.flatMap((g:any)=>{if(!Array.isArray(g.paths)||!Array.isArray(g.weights))throw Error('모델 가중치 정보가 잘못되었습니다.');return g.paths;}).map((p:unknown)=>typeof p==='string'&&p.startsWith('./')?p.slice(2):p);
 if(!paths.length||paths.length>128||paths.some((p:any)=>!safePath(p)||!p.endsWith(".bin")))throw Error('지원하지 않는 가중치 파일 경로입니다.');
 return paths;
}
async function getBytes(url:string,limit:number, signal:AbortSignal):Promise<Uint8Array>{
 let res:Response;
 try{res=await fetch(url,{credentials:'omit',referrerPolicy:'no-referrer',redirect:'error',signal,cache:'no-store'});}
 catch(e){if(signal.aborted)throw e;throw Error('Google 모델 파일에 연결할 수 없습니다 ('+new URL(url).pathname.split('/').pop()+'). 네트워크나 학교 필터에서 storage.googleapis.com 접근이 허용되어 있는지 확인하세요.');}
 if(!res.ok)throw Error('모델을 가져오지 못했습니다 (HTTP '+res.status+'). 링크가 공개되어 있는지 확인하세요.');
 if(Number(res.headers.get('Content-Length')||0)>limit)throw Error('모델 파일이 너무 큽니다.');
 const reader=res.body?.getReader();if(!reader)throw Error('파일을 읽을 수 없습니다.');
 let total=0; const chunks:Uint8Array[]=[];try{while(true){const {done,value}=await reader.read();if(done)break;total+=value.length;if(total>limit)throw Error('모델 용량 제한(128MB)을 초과했습니다.');chunks.push(value);}}finally{await reader.cancel().catch(()=>{});}
 const out=new Uint8Array(total);let offset=0;for(const c of chunks){out.set(c,offset);offset+=c.length;}return out;
}
export async function fromURL(input:string, signal:AbortSignal):Promise<Bundle>{
 // The official TM sharing endpoint returns HTTP 302 to Google Cloud Storage.
 // Derive only its exact public model bucket path from the validated official URL.
 // Keep redirects disabled: do not allow any model-supplied destination.
 const base=normalizeURL(input), files:Files=new Map();
 const downloadBase=base.replace('https://teachablemachine.withgoogle.com/models/','https://storage.googleapis.com/tm-model/');
 for(const n of ['model.json','metadata.json'])files.set(n,await getBytes(downloadBase+n,8*1024*1024,signal));
 let total=[...files.values()].reduce((s,x)=>s+x.length,0);
 for(const name of new Set(manifestPaths(parse(files.get('model.json'))))){const data=await getBytes(downloadBase+name,MAX-total,signal);total+=data.length;files.set(name,data);}
 return inspect(files,base);
}
export function inspect(files:Files,source:string):Bundle{
 const j=parse(files.get('model.json')),m=parse(files.get('metadata.json'));const paths=manifestPaths(j);
 if(paths.some(p=>!files.has(p)))throw Error('ZIP 안에 모델의 가중치(.bin)가 빠져 있습니다.');
 const packageName=String(m.packageName||'').toLowerCase();
 const kind:Kind=Array.isArray(m.wordLabels)||packageName.includes('speech')||packageName.includes('audio')?'audio':packageName.includes('pose')||m.modelSettings?.posenet?'pose':packageName.includes('image')||Array.isArray(m.labels)?'image':(()=>{throw Error('티처블 머신 모델 종류를 확인할 수 없습니다.')})();
 const labels=kind==='audio'?m.wordLabels:m.labels;
 if(!Array.isArray(labels)||labels.length<1||labels.length>200||labels.some(x=>typeof x!=='string'||!x.trim()||x.length>120))throw Error('모델 클래스 정보가 잘못되었습니다.');
 return {kind,labels,name:String(m.modelName||'티처블 머신 모델').slice(0,100),files,source};
}
export function sanitizeDesign(v:any):StudioDesign{
 const safe=(x:any,max:number,fallback:string)=>typeof x==='string'?x.slice(0,max):fallback;
 const messages:Record<string,string>=Object.create(null);
 if(v?.messages&&typeof v.messages==='object')for(const [k,s] of Object.entries(v.messages).slice(0,200))if(typeof s==='string')messages[k.slice(0,120)]=s.slice(0,180);
 return {title:safe(v?.title,80,defaultDesign.title),intro:safe(v?.intro,300,defaultDesign.intro),theme:['ocean','forest','sunset','violet'].includes(v?.theme)?v.theme:'ocean',threshold:typeof v?.threshold==='number'&&Number.isFinite(v.threshold)?Math.max(0,Math.min(100,v.threshold)):70,messages};
}
export async function fromZIP(file:File):Promise<{bundle:Bundle;design?:StudioDesign}>{
 if(file.size>MAX)throw Error('ZIP 용량은 128MB 이하만 지원합니다.');
 const zip=await JSZip.loadAsync(file);
 const entries=Object.values(zip.files).filter(x=>!x.dir);if(entries.length>300)throw Error('ZIP 안에 파일이 너무 많습니다.');
 let size=0;for(const e of entries){const count=(e as any)._data?.uncompressedSize;if(!Number.isSafeInteger(count)||count<0||size+count>MAX)throw Error('압축 해제 용량 제한을 초과했습니다.');size+=count;}
 const read=async(n:string)=>{const e=zip.file(n);if(!e)throw Error('ZIP에 '+n+' 파일이 없습니다.');return e.async('uint8array');};
 const candidate=entries.filter(e=>e.name.split('/').pop()==='model.json'&&!e.name.startsWith('__MACOSX/')).map(e=>e.name);
 const paired=candidate.filter(n=>zip.file(n.replace(/model\.json$/,'metadata.json')));
 if(paired.length!==1)throw Error('model.json과 metadata.json이 있는 하나의 티처블 머신 모델 ZIP을 선택하세요.');
 const prefix=paired[0].slice(0,-10);const files:Files=new Map();
 files.set('model.json',await read(prefix+'model.json'));files.set('metadata.json',await read(prefix+'metadata.json'));
 for(const p of new Set(manifestPaths(parse(files.get('model.json')))))files.set(p,await read(prefix+p));
 let design:StudioDesign|undefined;
 if(zip.file('studio.json')){const s=parse(await read('studio.json'));if(s.format!=='my-ai-studio-v1')throw Error('지원하지 않는 작품 파일입니다.');design=sanitizeDesign(s.design);}
 return {bundle:inspect(files,file.name),design};
}
export async function studioBlob(bundle:Bundle, design:StudioDesign){
 const zip=new JSZip();zip.file('studio.json',JSON.stringify({format:'my-ai-studio-v1',design},null,2));
 for(const [n,b] of bundle.files)zip.file('model/'+n,b);
 return zip.generateAsync({type:'blob',compression:'DEFLATE',compressionOptions:{level:3}});
}
export async function exportStudio(bundle:Bundle, design:StudioDesign){
 const blob=await studioBlob(bundle,design);
 const url=URL.createObjectURL(blob);const a=document.createElement('a');a.href=url;a.download=(design.title.trim()||'my-ai-studio').replace(/[\\/:*?"<>|]/g,'_')+'.aistudio.zip';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
}
export type Engine={kind:Kind;labels:string[];vision?:(input:HTMLCanvasElement, ctx?:CanvasRenderingContext2D)=>Promise<Prediction[]>;audio?:speech.SpeechCommandRecognizer;dispose:()=>void};
export async function createEngine(bundle:Bundle):Promise<Engine>{
 await tf.ready();
 const j=parse(bundle.files.get('model.json')),m=parse(bundle.files.get('metadata.json'));
 const paths=manifestPaths(j);const bytes=paths.map(p=>bundle.files.get(p)!);const data=new Uint8Array(bytes.reduce((a,b)=>a+b.length,0));let off=0;for(const b of bytes){data.set(b,off);off+=b.length;}
 const artifacts:tf.io.ModelArtifacts={modelTopology:j.modelTopology,weightSpecs:j.weightsManifest.flatMap((g:any)=>g.weights),weightData:data.buffer,format:j.format,generatedBy:j.generatedBy,convertedBy:j.convertedBy};
 if(bundle.kind==='audio'){
  const audio=speech.create('BROWSER_FFT',undefined,artifacts,{...m,wordLabels:bundle.labels});try{await audio.ensureModelLoaded();}catch(e){(audio as any).model?.dispose();throw e;}
  return {kind:'audio',labels:bundle.labels,audio,dispose:()=>{(audio as any).model?.dispose();}};
 }
 const layers=await tf.loadLayersModel(tf.io.fromMemory(artifacts));
 try{
 if(bundle.kind==='image'){
  const model=new CustomMobileNet(layers,{...m,labels:bundle.labels});
  return {kind:'image',labels:bundle.labels,vision:(image)=>model.predict(image),dispose:()=>layers.dispose()};
 }
 const settings=m.modelSettings?.posenet||{};
 const architecture=settings.architecture||'MobileNetV1', outputStride=settings.outputStride||16,multiplier=settings.multiplier||0.75,inputResolution=settings.inputResolution||257;
 if(architecture!=='MobileNetV1'||outputStride!==16||multiplier!==0.75)throw Error('현재 자세 모델은 티처블 머신 기본 PoseNet 설정(MobileNetV1, stride 16, multiplier 0.75)만 지원합니다.');
 const base=await posenet.load({architecture,outputStride,multiplier,inputResolution,quantBytes:4,modelUrl:new URL('models/posenet/model-stride16.json',document.baseURI).href});
 const model=new CustomPoseNet(layers,base,{...m,labels:bundle.labels});
 return {kind:'pose',labels:bundle.labels,vision:async(input,ctx)=>{
  const {pose,posenetOutput}=await model.estimatePose(input,false);
  if(ctx&&pose){drawKeypoints(pose.keypoints,0.5,ctx);drawSkeleton(pose.keypoints,0.5,ctx);}
  return model.predict(posenetOutput);
 },dispose:()=>{model.dispose();layers.dispose();}};
 }catch(e){layers.dispose();throw e;}
}
