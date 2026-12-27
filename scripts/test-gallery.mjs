import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import {stripTypeScriptTypes} from 'node:module';
import JSZip from 'jszip';
import * as tf from '@tensorflow/tfjs';
const testDir=await fs.mkdtemp(path.join(process.cwd(),'scripts/.gallery-test-'));
for(const file of ['model','galleryData']){
 const src=await fs.readFile('src/'+file+'.ts','utf8');
 const js=stripTypeScriptTypes(src,{mode:'transform'}).replace(/from ['"]\.\/model['"]/g,"from './model.mjs'");
 await fs.writeFile(path.join(testDir,file+'.mjs'),js);
}
// Browser APIs used by the ZIP implementation, emulated for Node packaging tests.
globalThis.FileReader=class {readAsArrayBuffer(b){b.arrayBuffer().then(result=>{this.result=result;this.onload?.({target:this})}).catch(error=>{this.error=error;this.onerror?.({target:this})})}};
const dl=[];const original=URL.createObjectURL;const blobs=new Map();
URL.createObjectURL=b=>{const u=original(b);blobs.set(u,b);return u};
globalThis.document={baseURI:'https://local.test/',createElement:()=>({click(){dl.push({name:this.download,blob:blobs.get(this.href)})}})};
globalThis.location=new URL('https://local.test/');
const requests=[];let filesAtHost=null;
globalThis.fetch=async(u,options)=>{const url=new URL(u);assert.equal(url.origin,'https://local.test');assert.equal(options.credentials,'omit');assert.equal(options.redirect,'error');requests.push(url.pathname);
 const key=url.pathname.slice(1);try{const bytes=filesAtHost?await filesAtHost.file(key).async('uint8array'):await fs.readFile('dist/'+key);return new Response(bytes)}catch{return new Response('',{status:404})}};
try{
 const m=await import(path.join(testDir,'model.mjs'));const g=await import(path.join(testDir,'galleryData.mjs'));
 async function fixture(kind){
  const model=tf.sequential();
  if(kind==='image')model.add(tf.layers.globalAveragePooling2d({inputShape:[224,224,3]}));
  else if(kind==='audio')model.add(tf.layers.globalAveragePooling2d({inputShape:[43,232,1]}));
  else model.add(tf.layers.dense({inputShape:[17*17*51],units:2,kernelInitializer:'zeros'}));
  model.add(tf.layers.dense({units:2,activation:'softmax',kernelInitializer:'zeros',biasInitializer:'zeros'}));
  const z=new JSZip();await model.save(tf.io.withSaveHandler(async a=>{z.file('model.json',JSON.stringify({modelTopology:a.modelTopology,weightsManifest:[{paths:['./weights.bin'],weights:a.weightSpecs}]}));z.file('weights.bin',a.weightData);return {modelArtifactsInfo:tf.io.getModelArtifactsInfoForJSON(a)}}));model.dispose();
  z.file('metadata.json',JSON.stringify(kind==='audio'?{wordLabels:['A','B'],tfjsSpeechCommandsVersion:'0.5.4'}:{labels:['A','B'],packageName:'@teachablemachine/'+kind,tfjsVersion:'1.3.1',packageVersion:'0.8.5',imageSize:224,modelSettings:kind==='pose'?{posenet:{inputResolution:257}}:undefined}));
  return new File([await z.generateAsync({type:'uint8array'})],kind+'.zip');
 }
 const works=[];
 for(const kind of ['image','audio','pose']){
  const {bundle}=await m.fromZIP(await fixture(kind));assert.equal(bundle.kind,kind);
  const w=g.workFrom(bundle,{...m.defaultDesign,title:'테스트 '+kind,threshold:35,messages:{A:'성공!'}});
  w.author='모둠 1';works.push(w);
  const restored=await m.fromZIP(new File([await m.studioBlob(bundle,w.design)],'work.aistudio.zip'));
  assert.equal(restored.design.title,w.design.title);assert.equal(restored.design.messages.A,'성공!');assert.equal(restored.bundle.kind,kind);
 }
 console.log('PASS image/audio/pose ZIP import and customized individual round-trip');
 const imageEngine=await m.createEngine(works[0].bundle);assert.equal(imageEngine.kind,'image');imageEngine.dispose();
 console.log('PASS image TensorFlow engine initialization');
 const gallery={...g.blankGallery(),title:'테스트 전시관',theme:'forest',works};
 await g.exportGallery(gallery,false);assert.equal(requests.length,0);const backup=dl.at(-1).blob;
 const restored=await g.restoreGallery(new File([backup],'backup.zip'));assert.deepEqual(restored.works.map(w=>w.bundle.kind),['image','audio','pose']);assert.equal(restored.works[0].author,'모둠 1');assert.equal(restored.works[0].design.threshold,35);assert.equal(restored.theme,'forest');
 console.log('PASS gallery backup/restore without network');
 await g.exportGallery(gallery,true);const zipped=await JSZip.loadAsync(await dl.at(-1).blob.arrayBuffer());
 assert(zipped.file('index.html'));assert((await zipped.file('index.html').async('string')).includes('data-exhibition="true"'));assert(zipped.file('models/posenet/model-stride16.json'));assert(zipped.file('THIRD_PARTY_LICENSES.txt'));
 const config=JSON.parse(await zipped.file('vercel.json').async('string'));assert.equal(config.framework,null);assert(!JSON.stringify(config).includes('storage.googleapis.com'));assert(!zipped.file('package.json'));
 for(const w of works)assert(zipped.file('works/'+w.id+'.zip'));
 filesAtHost=zipped;const pub=await g.loadPublicGallery();assert.equal(pub.works.length,3);
 for(const w of pub.works){const p=await g.loadPublicWork(w,new AbortController().signal);assert.equal(p.bundle.kind,w.kind);assert.equal(p.design.title,w.design.title);assert.equal(p.design.messages.A,'성공!')}
 console.log('PASS independent gallery static site ZIP, same-origin model loading, pose assets, CSP');
 filesAtHost=null;await g.exportGallery({...gallery,works:[works[0]]},true,true);const single=await JSZip.loadAsync(await dl.at(-1).blob.arrayBuffer());const sm=JSON.parse(await single.file('gallery.json').async('string'));assert.equal(sm.single,true);assert.equal(sm.works.length,1);assert(!single.file('models/posenet/model-stride16.json'));
 console.log('PASS individual share ZIP, no unused pose files');
 assert.throws(()=>g.checkGallery(Array(61).fill(works[0])),/최대/);
 await assert.rejects(g.restoreGallery(await fixture('image')),/전시관 ZIP/);
 console.log('PASS invalid backup and gallery count protection');
}finally{await fs.rm(testDir,{recursive:true,force:true});URL.createObjectURL=original;}
