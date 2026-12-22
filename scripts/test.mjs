import {createRequire} from 'node:module';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import * as tf from '@tensorflow/tfjs';
import JSZip from 'jszip';
const require=createRequire(import.meta.url);
const {chromium}=require('playwright');
const base='http://127.0.0.1:4173';
async function fixture(kind){
 const model=tf.sequential();
 if(kind==='image') model.add(tf.layers.globalAveragePooling2d({inputShape:[224,224,3]}));
 else if(kind==='audio') model.add(tf.layers.globalAveragePooling2d({inputShape:[43,232,1]}));
 else model.add(tf.layers.dense({inputShape:[17*17*51],units:2,kernelInitializer:'zeros',biasInitializer:'zeros'}));
 model.add(tf.layers.dense({units:2,activation:'softmax',kernelInitializer:'zeros',biasInitializer:'zeros'}));
 const labels=['테스트 A','테스트 B']; const files={};
 await model.save(tf.io.withSaveHandler(async a=>{files['model.json']=Buffer.from(JSON.stringify({modelTopology:a.modelTopology,weightsManifest:[{paths:['weights.bin'],weights:a.weightSpecs}]}));files['weights.bin']=Buffer.from(a.weightData);return {modelArtifactsInfo:tf.io.getModelArtifactsInfoForJSON(a)};}));
 files['metadata.json']=Buffer.from(JSON.stringify(kind==='audio'?{wordLabels:labels,tfjsSpeechCommandsVersion:'0.5.4'}:{labels,packageName:'@teachablemachine/'+kind,tfjsVersion:'1.3.1',packageVersion:'0.8.5',imageSize:224,modelSettings:kind==='pose'?{posenet:{inputResolution:257}}:undefined}));
 const z=new JSZip();for(const [n,b] of Object.entries(files))z.file(n,b);return {files,zip:await z.generateAsync({type:'nodebuffer'})};
}
const browser=await chromium.launch({executablePath:process.env.CHROME_BIN||'/usr/bin/chromium',headless:true,args:['--no-sandbox','--use-fake-device-for-media-stream','--use-fake-ui-for-media-stream','--enable-unsafe-swiftshader']});
const context=await browser.newContext({permissions:['camera','microphone'],viewport:{width:1366,height:900},acceptDownloads:true});
const page=await context.newPage();
const errors=[];const network=[];
page.on('pageerror',e=>{errors.push(e.message);console.log(e.stack)});page.on('request',r=>network.push({url:r.url(),method:r.method()}));
page.on('console',msg=>{if(msg.type()==='error')console.log('console error:',msg.text().slice(0,200));});
try{
 await page.goto(base);await page.getByText('내가 만든 AI를').waitFor();
 await page.screenshot({path:'/tmp/my-ai-studio.png',fullPage:true});
 const fixtures={};for(const kind of ['image','audio','pose'])fixtures[kind]=await fixture(kind);
 await page.route('https://teachablemachine.withgoogle.com/models/TEST/**',async route=>{const f=fixtures.image.files[new URL(route.request().url()).pathname.split('/').pop()];await route.fulfill(f?{status:200,body:f,headers:{'Access-Control-Allow-Origin':'*','Content-Type':'application/octet-stream'}}:{status:404});});
 await page.locator('#model-url').fill('https://evil.example/models/TEST/');await page.getByRole('button',{name:'모델 불러오기'}).click();await page.getByRole('alert').waitFor();assert(!network.some(r=>r.url.includes('evil.example')));
 await page.locator('#model-url').fill('https://teachablemachine.withgoogle.com/models/TEST/');await page.getByRole('button',{name:'모델 불러오기'}).click();
 await page.getByText('불러오기 완료').waitFor({timeout:30000});console.log('PASS URL with intercepted fixture');
 await page.getByRole('button',{name:'AI 체험 시작'}).click();await page.getByRole('button',{name:'체험 중지'}).waitFor({timeout:30000});
 await page.getByText('50%',{exact:true}).first().waitFor({timeout:30000});console.log('PASS image prediction');
 await page.locator('#title').fill('테스트 작품');await page.locator('#threshold').fill('45');await page.getByLabel('테스트 A 결과 메시지').fill('성공!');
 await page.getByRole('button',{name:'발표 모드'}).click();await page.getByRole('button',{name:'발표 종료'}).click();await page.getByRole('button',{name:'체험 중지'}).click();
 await page.getByRole('button',{name:'AI 체험 시작'}).waitFor();console.log('PASS presentation and stop');
 const downloadPromise=page.waitForEvent('download');await page.getByRole('button',{name:'작품 파일 저장'}).click();const download=await downloadPromise;const saved=await fs.readFile(await download.path());const zip=await JSZip.loadAsync(saved);assert(JSON.parse(await zip.file('studio.json').async('string')).design.title==='테스트 작품');
 await page.getByRole('button',{name:'새 작품'}).click();await page.getByText('불러오기 완료').waitFor({state:'detached'});await page.getByRole('button',{name:'파일 열기'}).click();await page.locator('input[type=file]').setInputFiles({name:'test.aistudio.zip',mimeType:'application/zip',buffer:saved});await page.getByText('불러오기 완료').waitFor();await page.waitForFunction(()=>document.querySelector('#title').value==='테스트 작품');console.log('PASS save and restore');
 for(const kind of ['audio','pose']){
  await page.getByRole('button',{name:'새 작품'}).click();await page.getByText('불러오기 완료').waitFor({state:'detached'});
  await page.locator('input[type=file]').setInputFiles({name:kind+'.zip',mimeType:'application/zip',buffer:fixtures[kind].zip});
  await page.getByText('불러오기 완료').waitFor({timeout:60000});await page.locator('.type-chip').getByText(kind==='audio'?'소리 인식':'자세 인식').waitFor();
  await page.getByRole('button',{name:'AI 체험 시작'}).click();await page.getByRole('button',{name:'체험 중지'}).waitFor({timeout:30000});
  await page.getByText('50%',{exact:true}).first().waitFor({timeout:60000});
  console.log('PASS '+kind+' prediction');await page.getByRole('button',{name:'체험 중지'}).click();await page.getByRole('button',{name:'AI 체험 시작'}).waitFor();
 }
 assert(!network.some(r=>r.method!=='GET'||(!r.url.startsWith(base)&&!r.url.startsWith('https://teachablemachine.withgoogle.com/models/TEST/'))));assert.deepEqual(errors,[]);console.log('PASS GET-only network, no unexpected destinations or page errors');
 console.log('Storage:',await page.evaluate(()=>({local:localStorage.length,session:sessionStorage.length})));
}catch(e){console.log('FAIL',e.message);console.log('UI:',(await page.locator('body').innerText()).slice(-3000));console.log('errors',errors);await page.screenshot({path:'/tmp/my-ai-studio-error.png'});process.exitCode=1;}finally{await browser.close();}
