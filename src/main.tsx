import React,{useEffect,useRef,useState} from 'react';
import {createRoot} from 'react-dom/client';
import {createEngine,fromURL,fromZIP,exportStudio,defaultDesign, type Bundle,type Engine,type Prediction,type StudioDesign,type Kind} from './model';
import './style.css';
import {GalleryEditor,GalleryCards} from './Gallery';
import {blankGallery,workFrom,checkGallery,exportGallery,loadPublicGallery,loadPublicWork,type Gallery,type WorkInfo,type Work,type PublicGallery} from './galleryData';
const names:Record<Kind,string>={image:'이미지 인식',audio:'소리 인식',pose:'자세 인식'};
function Icon({name,size=20}:{name:string;size?:number}){
 const p:Record<string,React.ReactNode>={logo:<><path d="M12 2v6M12 16v6M2 12h6m8 0h6M5 5l4 4m6 6 4 4M19 5l-4 4m-6 6-4 4"/><circle cx="12" cy="12" r="4"/></>,link:<><path d="M10 13a4 4 0 0 0 6 0l3-3a4 4 0 0 0-6-6l-2 2"/><path d="M14 11a4 4 0 0 0-6 0l-3 3a4 4 0 0 0 6 6l2-2"/></>,zip:<><path d="M13 2H5v20h14V8zM13 2v6h6M9 3v2m2 1v2m-2 1v2m2 1v2"/><rect x="8" y="16" width="5" height="3" rx="1"/></>,camera:<><rect x="3" y="5" width="18" height="15" rx="3"/><circle cx="12" cy="12.5" r="4"/><path d="M7 5l1-2h8l1 2"/></>,mic:<><rect x="9" y="2" width="6" height="13" rx="3"/><path d="M5 10v2a7 7 0 0 0 14 0v-2M12 19v3m-4 0h8"/></>,pose:<><circle cx="12" cy="4" r="2"/><path d="m5 8 7 3 7-3m-7 3v5m-5 6 5-6 5 6"/></>,play:<path d="m8 5 12 7-12 7z"/>,stop:<rect x="6" y="6" width="12" height="12" rx="2"/>,download:<><path d="M12 3v12m-5-5 5 5 5-5M4 17v4h16v-4"/></>,expand:<path d="M8 3H3v5m13-5h5v5M3 16v5h5m13-5v5h-5"/>,shield:<><path d="M12 2 3 6v6c0 5 4 9 9 10 5-1 9-5 9-10V6z"/><path d="m8 12 3 3 5-6"/></>,check:<path d="m5 12 4 4L19 6"/>,help:<><circle cx="12" cy="12" r="9"/><path d="M9 9a3 3 0 1 1 5 2c-2 1-2 2-2 3m0 3h.01"/></>,edit:<><path d="M4 20h4L20 8l-4-4L4 16z"/></>,reset:<><path d="M3 12a9 9 0 1 1 3 7M3 5v7h7"/></>,close:<path d="m6 6 12 12M18 6 6 18"/>,upload:<path d="M12 16V4m-5 5 5-5 5 5M4 17v4h16v-4"/>};
 return <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{p[name]}</svg>;
}
type Loader=(signal:AbortSignal)=>Promise<{bundle:Bundle;design?:StudioDesign}>;
function App({onGallery,onAdd,visitor,onBack}:{onGallery?:()=>void;onAdd?:(w:Work)=>void;visitor?:Loader;onBack?:()=>void}={}){
 const [tab,setTab]=useState<'url'|'zip'>('url'),[url,setURL]=useState(''),[bundle,setBundle]=useState<Bundle|null>(null),[design,setDesign]=useState<StudioDesign>(defaultDesign),[state,setState]=useState<'idle'|'loading'|'ready'|'starting'|'running'|'stopping'>('idle'),[error,setError]=useState(''),[pred,setPred]=useState<Prediction[]>([]),[present,setPresent]=useState(false),[help,setHelp]=useState(false),[saving,setSaving]=useState(false),[shareNotice,setShareNotice]=useState(''),[drag,setDrag]=useState(false);
 const [cameraChoice,setCameraChoice]=useState('auto'),[cameras,setCameras]=useState<MediaDeviceInfo[]>([]),[cameraLabel,setCameraLabel]=useState(''),[mirror,setMirror]=useState(true),[cameraNotice,setCameraNotice]=useState('');
 const mirrorRef=useRef(true);
 const engine=useRef<Engine|null>(null),video=useRef<HTMLVideoElement>(null),canvas=useRef<HTMLCanvasElement>(null),stream=useRef<MediaStream|null>(null),cancel=useRef<AbortController|null>(null),generation=useRef(0),frame=useRef(0),pending=useRef<Promise<unknown>|null>(null),fileInput=useRef<HTMLInputElement>(null);
 const busy=state==='loading'||state==='starting'||state==='stopping', running=state==='running', ready=!!bundle;
 const update=(patch:Partial<StudioDesign>)=>setDesign(d=>({...d,...patch}));
 const ranked=[...pred].sort((a,b)=>b.probability-a.probability);const top=ranked[0];const confident=!!top&&top.probability*100>=design.threshold;
 const errText=(e:unknown)=>{if(e instanceof DOMException){if(e.name==='NotAllowedError'||e.name==='SecurityError')return '카메라 또는 마이크 권한이 차단되었습니다. Chrome 주소창 왼쪽의 사이트 정보 → 사이트 설정에서 권한을 허용한 뒤 다시 시작하세요. 학교 관리자 정책으로 차단된 경우 담당 교사에게 문의하세요.';if(e.name==='NotFoundError'||e.name==='OverconstrainedError')return '선택한 카메라 또는 마이크를 찾을 수 없습니다. 기본 카메라 또는 다른 연결된 기기를 선택하세요.';if(e.name==='NotReadableError'||e.name==='TrackStartError')return '기기가 다른 앱에서 사용 중이거나 연결이 불안정합니다. 다른 앱을 종료하고 다시 시도하세요.';}return e instanceof Error?e.message:'오류가 발생했습니다.'};
 const refreshCameras=async(showNotice=false)=>{
  try{
   if(!navigator.mediaDevices?.enumerateDevices){if(showNotice)setCameraNotice('HTTPS 웹사이트 또는 localhost에서 카메라를 사용할 수 있습니다.');return;}
   const found=(await navigator.mediaDevices.enumerateDevices()).filter(d=>d.kind==='videoinput'&&!!d.deviceId);
   setCameras(found);if(showNotice)setCameraNotice(found.length?'카메라 목록을 갱신했습니다.':'카메라를 연결하거나 체험 시작 후 카메라 권한을 허용해 주세요.');
  }catch{if(showNotice)setCameraNotice('카메라 목록을 확인할 수 없습니다. 브라우저 권한 설정을 확인하세요.');}
 };
 const getCameraConstraints=(choice:string):MediaTrackConstraints=>{
  const base={width:{ideal:480},height:{ideal:480}};
  if(choice.startsWith('device:'))return {...base,deviceId:{exact:choice.slice(7)}};
  if(choice==='front')return {...base,facingMode:{exact:'user'}};
  if(choice==='rear')return {...base,facingMode:{exact:'environment'}};
  return {...base,facingMode:{ideal:'user'}};
 };
 const changeMirror=(enabled:boolean)=>{mirrorRef.current=enabled;setMirror(enabled);};

 const stop=async(setReady=true)=>{
  generation.current++;cancelAnimationFrame(frame.current);stream.current?.getTracks().forEach(t=>t.stop());stream.current=null;setCameraLabel('');if(video.current)video.current.srcObject=null;if(canvas.current)canvas.current.getContext('2d')?.clearRect(0,0,canvas.current.width,canvas.current.height);
  const a=engine.current?.audio;if(a?.isListening())await a.stopListening().catch(()=>{});
  if(pending.current)await pending.current.catch(()=>{});pending.current=null;setPred([]);if(setReady)setState(engine.current?'ready':'idle');
 };
 const stopUI=async()=>{setState('stopping');await stop();};
 const clear=async()=>{cancel.current?.abort();await stop();engine.current?.dispose();engine.current=null;setBundle(null);setPred([]);setState('idle');setError('');setURL('');setDesign({...defaultDesign,messages:{}});};
 useEffect(()=>{const handler=()=>{generation.current++;cancelAnimationFrame(frame.current);stream.current?.getTracks().forEach(t=>t.stop());const a=engine.current?.audio;if(a?.isListening())void a.stopListening().catch(()=>{});cancel.current?.abort();};window.addEventListener('pagehide',handler);return()=>{window.removeEventListener('pagehide',handler);handler();const e=engine.current;engine.current=null;if(e){const p=pending.current;void Promise.resolve(p).catch(()=>{}).then(()=>e.dispose()).catch(()=>{});}};},[]);
 useEffect(()=>{void refreshCameras();const devices=navigator.mediaDevices;const onChange=()=>void refreshCameras();devices?.addEventListener?.('devicechange',onChange);return()=>devices?.removeEventListener?.('devicechange',onChange);},[]);
 useEffect(()=>{const handle=(e:KeyboardEvent)=>{if(e.key==='Escape')setPresent(false);};window.addEventListener('keydown',handle);return()=>window.removeEventListener('keydown',handle);},[]);
 const load=async(get:(signal:AbortSignal)=>Promise<{bundle:Bundle;design?:StudioDesign}>)=>{
  setError('');setState('loading');const ctrl=new AbortController();cancel.current=ctrl;
  try{const next=await get(ctrl.signal);const e=await createEngine(next.bundle);if(ctrl.signal.aborted){e.dispose();return;} await stop();if(ctrl.signal.aborted){e.dispose();return;}engine.current?.dispose();engine.current=e;setBundle(next.bundle);setDesign(next.design??{...defaultDesign,title:next.bundle.name==='티처블 머신 모델'?'나만의 AI':next.bundle.name,messages:{}});setPred([]);setState('ready');}
  catch(e){if(!ctrl.signal.aborted){setError('불러오기 실패: '+errText(e));setState(engine.current?'ready':'idle');}}
  finally{if(cancel.current===ctrl)cancel.current=null;}
 };
 useEffect(()=>{if(visitor)void load(visitor);return()=>{cancel.current?.abort();};},[]);
 const loadURL=()=>void load(async signal=>({bundle:await fromURL(url,signal)}));
 const loadFile=(f?:File)=>{if(!f)return;void load(()=>fromZIP(f));};
 const start=async(choice=cameraChoice,restarting=false)=>{
  const e=engine.current;if(!e||(!restarting&&(busy||running)))return;
  setError('');setCameraNotice('');setState('starting');const token=++generation.current;
  try{
   if(!navigator.mediaDevices?.getUserMedia)throw Error('카메라·마이크는 HTTPS 웹사이트 또는 localhost에서 실행해야 합니다.');
   if(e.kind==='audio'){
    await e.audio!.listen(async r=>{if(generation.current!==token)return;const scores=r.scores as Float32Array;setPred(e.labels.map((className,i)=>({className,probability:Number(scores[i])||0})));},{probabilityThreshold:0,invokeCallbackOnNoiseAndUnknown:true,overlapFactor:.5,suppressionTimeMillis:0});
    if(generation.current!==token){await e.audio!.stopListening();return;}setState('running');return;
   }
   const s=await navigator.mediaDevices.getUserMedia({video:getCameraConstraints(choice),audio:false});
   if(generation.current!==token){s.getTracks().forEach(t=>t.stop());return;}
   stream.current=s;const track=s.getVideoTracks()[0];setCameraLabel(track?.label||'카메라 연결됨');
   track?.addEventListener('ended',()=>{if(generation.current===token){setError('카메라 연결이 끊어졌습니다. 카메라를 다시 연결하거나 다른 카메라를 선택해 주세요.');void stop();}},{once:true});
   const v=video.current!;v.srcObject=s;await v.play();if(generation.current!==token)return;
   void refreshCameras();
   setState('running');let last=0;
   const loop=async(t:number)=>{if(generation.current!==token)return;if(t-last<100){frame.current=requestAnimationFrame(loop);return;}last=t;
    try{const c=canvas.current!,ctx=c.getContext('2d')!;const side=Math.min(v.videoWidth,v.videoHeight);if(side){ctx.save();if(mirrorRef.current){ctx.translate(c.width,0);ctx.scale(-1,1);}ctx.drawImage(v,(v.videoWidth-side)/2,(v.videoHeight-side)/2,side,side,0,0,c.width,c.height);ctx.restore();
     const p=e.vision!(c,e.kind==='pose'?ctx:undefined);pending.current=p;const results=await p;pending.current=null;if(generation.current===token)setPred(results);}
    }catch(err){if(generation.current===token){setError('인식 중 오류: '+errText(err));void stop();}return;}
    if(generation.current===token)frame.current=requestAnimationFrame(loop);
   };frame.current=requestAnimationFrame(loop);
  }catch(e){if(generation.current===token){await stop();setError(errText(e));}}
 };
 const changeCamera=async(choice:string)=>{
  if(busy||choice===cameraChoice)return;
  setCameraChoice(choice);setCameraNotice('');setError('');
  if(choice==='rear')changeMirror(false);
  else if(choice==='front')changeMirror(true);
  if(running&&engine.current?.kind!=='audio'){
   setState('starting');await stop(false);await start(choice,true);
  }
 };

 const save=async()=>{if(!bundle)return;setSaving(true);setError('');try{await exportStudio(bundle,design);}catch(e){setError('작품 저장 실패: '+errText(e));}finally{setSaving(false);}};
 const shareWork=async()=>{if(!bundle)return;if(!window.confirm('웹 배포 ZIP에 작품 정보와 모델 파일이 포함됩니다. 공개 배포 시 모델도 접근 가능합니다. 개인정보가 없는지 확인 후 진행하세요.'))return;setSaving(true);setError('');setShareNotice('');try{await exportGallery({...blankGallery(),title:design.title,description:design.intro,theme:design.theme,works:[workFrom(bundle,design)]},true,true);setShareNotice('배포용 ZIP을 다운로드했습니다. Vercel Drop에 업로드하면 공유 링크를 만들 수 있습니다.');}catch(e){setError('웹 배포 파일 생성 실패: '+errText(e));}finally{setSaving(false);}};
 const goGallery=async(add=false)=>{try{await stop();if(add&&bundle)onAdd?.(workFrom(bundle,design));else onGallery?.();}catch(e){setError(errText(e));}};
 const back=async()=>{cancel.current?.abort();await stop();engine.current?.dispose();engine.current=null;onBack?.();};
 const sensor=bundle?.kind==='audio'?'mic':bundle?.kind==='pose'?'pose':'camera';
 return <div className={'app theme-'+design.theme+(present?' presenting':'')+(visitor?' public-work':'')}>
  <header className="header"><div className="brand"><span className="brandicon"><Icon name="logo" size={26}/></span><div><div className="brandname">My AI Studio</div><span className="brandtag">{visitor?'AI 작품 체험':'나만의 AI 체험실'}</span></div></div><div className="head-actions">{onBack&&<button className="ghost" onClick={()=>void back()}>← 전시관</button>}{onGallery&&!present&&<button className="secondary gallery-nav" disabled={busy||saving} onClick={()=>void goGallery()}>AI 작품 전시관</button>}<span className="privacy"><Icon name="shield" size={16}/> 기기 안에서 실행</span>{!visitor&&<button className="ghost" onClick={()=>setHelp(true)}><Icon name="help" size={18}/> 사용 방법</button>}{present&&<button className="ghost" onClick={()=>setPresent(false)}><Icon name="close"/> 발표 종료</button>}</div></header>
  <main>
   {!present&&!visitor&&<section className="intro"><div><h1>내가 만든 AI를<br className="mobile"/> 직접 만나보세요.</h1><p>티처블 머신에서 학습한 모델을 불러와 나만의 AI 작품으로 만들어 보세요.</p></div><button className="ghost reset" onClick={()=>void clear()} disabled={busy||!ready}><Icon name="reset" size={17}/> 새 작품</button></section>}
   <div className="workspace">
    {!present&&!visitor&&<aside className="sidebar">
     <section className="panel import-panel"><div className="section-title"><span className="step">1</span><h2>AI 모델 불러오기</h2></div><div className="tabs"><button onClick={()=>setTab('url')} className={tab==='url'?'active':''} disabled={busy||running}><Icon name="link" size={17}/> 모델 링크</button><button onClick={()=>setTab('zip')} className={tab==='zip'?'active':''} disabled={busy||running}><Icon name="zip" size={17}/> 파일 열기</button></div>
      {tab==='url'?<form onSubmit={e=>{e.preventDefault();loadURL();}}><label htmlFor="model-url">티처블 머신 모델 URL</label><input id="model-url" value={url} onChange={e=>setURL(e.target.value)} placeholder="https://teachablemachine.withgoogle.com/models/..." disabled={busy||running}/><button className="primary wide" disabled={!url.trim()||busy||running}>{state==='loading'?'불러오는 중…':'모델 불러오기'}</button><p className="hint">모델 내보내기 → 모델 업로드에서 생성된 링크를 붙여넣으세요.</p></form>:<><input ref={fileInput} type="file" accept=".zip,.aistudio" hidden onChange={e=>{loadFile(e.target.files?.[0]);e.target.value='';}}/><button className={'drop '+(drag?'drag':'')} disabled={busy||running} onClick={()=>fileInput.current?.click()} onDragOver={e=>{e.preventDefault();setDrag(true);}} onDragLeave={()=>setDrag(false)} onDrop={e=>{e.preventDefault();setDrag(false);if(!busy&&!running)loadFile(e.dataTransfer.files[0]);}}><Icon name="upload" size={26}/><strong>ZIP 또는 작품 파일 선택</strong><span>파일을 여기로 끌어 놓아도 됩니다.</span></button><p className="hint">티처블 머신 모델 ZIP 또는 저장한 .aistudio.zip 파일</p></>}
      {bundle&&<div className="loaded"><Icon name="check" size={17}/><div><strong>{names[bundle.kind]}</strong><span>{bundle.labels.length}개 클래스 · 불러오기 완료</span></div></div>}
     </section>
     <section className="panel customize"><div className="section-title"><span className="step">2</span><h2>나만의 작품 설정</h2></div><label htmlFor="title">작품 제목</label><input id="title" value={design.title} maxLength={80} onChange={e=>update({title:e.target.value})}/><label htmlFor="intro">작품 소개</label><textarea id="intro" rows={3} value={design.intro} maxLength={300} onChange={e=>update({intro:e.target.value})}/><label>테마 색상</label><div className="swatches">{[['ocean','블루','#3564da'],['forest','그린','#25876c'],['sunset','오렌지','#c55d25'],['violet','퍼플','#8956ca']].map(([key,label,color])=><button key={key} aria-label={label} title={label} aria-pressed={design.theme===key} className={'swatch '+(design.theme===key?'chosen':'')} style={{background:color}} onClick={()=>update({theme:key})}>{design.theme===key&&<Icon name="check" size={19}/>}</button>)}</div>
      <label htmlFor="threshold">결과 표시 기준 <b>{design.threshold}%</b></label><input id="threshold" type="range" min="0" max="100" step="5" value={design.threshold} onChange={e=>update({threshold:+e.target.value})}/>
      {bundle&&<div className="messages"><label>클래스별 결과 메시지</label>{bundle.labels.map((label,i)=><div key={i}><span>{label}</span><input aria-label={label+' 결과 메시지'} value={Object.hasOwn(design.messages,label)?design.messages[label]:''} maxLength={180} placeholder="예: 잘했어요!" onChange={e=>update({messages:{...design.messages,[label]:e.target.value}})}/></div>)}</div>}
     </section>
    </aside>}
    <section className="studio"><div className="studio-top"><div><span className="eyebrow"><span className={'dot '+(running?'on':'')}/> {running?'실시간 인식 중':ready?'모델 준비 완료':'AI 체험 화면'}</span><h2>{design.title||'나만의 AI'}</h2><p>{design.intro}</p></div>{bundle&&<span className="type-chip"><Icon name={sensor} size={18}/>{names[bundle.kind]}</span>}</div>
      <div className="experience-grid"><div className="viewer"><div className="viewer-toolbar"><span><Icon name={sensor} size={17}/> {bundle?.kind==='audio'?'마이크':'카메라'}</span><span className={running?'live':'off'}>{running?'● LIVE':'대기 중'}</span></div><div className="preview">
      <video ref={video} muted playsInline className="hidden-video"/>
      <canvas ref={canvas} width={320} height={320} className={'camera-view '+(running&&bundle?.kind!=='audio'?'visible':'')}/>
      {(!running||bundle?.kind==='audio')&&<div className="placeholder"><div className={'sensor-circle '+(running?'pulse':'')}><Icon name={sensor} size={42}/></div><h3>{running?'소리를 듣고 있어요':state==='starting'?'기기를 연결하고 있어요':state==='loading'?'AI 모델을 불러오는 중…':ready?'체험할 준비가 되었어요':'AI 모델을 불러와 주세요'}</h3><p>{running?'마이크 가까이에서 소리를 내 보세요.':ready?'아래 시작 버튼을 눌러 인식해 보세요.':'모델을 불러오면 카메라나 마이크로 체험할 수 있어요.'}</p></div>}
      </div><div className="viewer-bottom"><button className={'primary wide '+(running?'stop-btn':'')} disabled={!ready||busy} onClick={()=>running?void stopUI():void start()}><Icon name={running?'stop':'play'} size={19}/>{running?'체험 중지':state==='starting'?'연결 중…':'AI 체험 시작'}</button><p className="hint">카메라·마이크는 체험 중에만 켜집니다.</p>{bundle?.kind!=='audio'&&<div className="camera-controls">
        <div className="camera-select-row"><label htmlFor={visitor?"visitor-camera-select":"camera-select"}>카메라 선택</label><button type="button" className="ghost camera-refresh" disabled={busy} onClick={()=>void refreshCameras(true)} aria-label="카메라 목록 새로고침"><Icon name="reset" size={14}/> 목록 새로고침</button></div>
        <select id={visitor?"visitor-camera-select":"camera-select"} value={cameraChoice} disabled={busy} onChange={e=>void changeCamera(e.target.value)}>
          <option value="auto">기본 카메라 (자동)</option><option value="front">전면 카메라</option><option value="rear">후면 카메라</option>
          {cameras.map((d,i)=><option key={d.deviceId} value={'device:'+d.deviceId}>{d.label||'연결된 카메라 '+(i+1)}</option>)}
          {cameraChoice.startsWith('device:')&&!cameras.some(d=>'device:'+d.deviceId===cameraChoice)&&<option value={cameraChoice}>이전에 선택한 카메라 (연결 확인)</option>}
        </select>
        <label className="mirror-setting"><input type="checkbox" checked={mirror} onChange={e=>changeMirror(e.target.checked)}/><span>좌우 반전</span></label>
        {cameraLabel&&<p className="camera-current">현재 사용 중: {cameraLabel}</p>}
        {cameraNotice&&<p className="camera-current" role="status">{cameraNotice}</p>}
        <p className="hint">카메라 선택은 체험 중에도 변경할 수 있습니다. 좌우 반전은 AI 입력에도 적용됩니다.</p>
      </div>}</div></div>
      <div className="results"><div className="result-head"><h3>AI 인식 결과</h3><span>예측 확률</span></div><div className={'top-result '+(confident?'detected':'')}><span>{confident?'가장 높은 예측':running?'인식 대기 중':'체험 결과'}</span><strong>{confident?top!.className:running?'확인 중…':'아직 결과가 없어요'}</strong><div className="percentage">{confident?Math.round(top!.probability*100)+'%':'—'}</div>{confident&&Object.hasOwn(design.messages,top!.className)&&<p>{design.messages[top!.className]}</p>}</div><div className="probabilities">{(bundle?.labels||[]).length?bundle!.labels.map((label,i)=>{const p=pred[i]?.probability??0;return <div className="prob" key={i}><div><span>{label}</span><b>{Math.round(p*100)}%</b></div><div className="track"><div style={{width:Math.max(0,Math.min(100,p*100))+'%'}}/></div></div>}):<div className="result-empty"><p>모델을 불러오면 클래스별 예측 확률이 표시됩니다.</p></div>}</div><p className="hint">예측 확률은 AI가 판단한 정도이며, 항상 정답을 뜻하지는 않습니다.</p></div></div>
      {error&&<div role="alert" className="error">{error}</div>}{!visitor&&shareNotice&&<div role="status" className="gallery-status">{shareNotice} <a href="https://vercel.com/drop" target="_blank" rel="noreferrer">Vercel Drop 열기</a></div>}
      {!present&&!visitor&&<div className="studio-actions"><button className="secondary" disabled={!ready||busy||saving} onClick={()=>void save()}><Icon name="download"/>{saving?'저장 중…':'작품 파일 저장'}</button><button className="secondary" disabled={!ready||busy||saving} onClick={()=>void shareWork()}><Icon name="link"/>작품 웹 배포 ZIP</button>{onAdd&&<button className="secondary" disabled={!ready||busy||saving} onClick={()=>void goGallery(true)}>전시관에 추가</button>}<button className="primary" disabled={!ready||busy} onClick={()=>setPresent(true)}><Icon name="expand"/> 발표 모드</button></div>}
    </section>
   </div>
   {!present&&!visitor&&<footer><Icon name="shield" size={17}/><span>로그인·자동 저장 없이 실행됩니다. 작품을 보관하려면 파일을 직접 저장하세요.</span><span className="version">MY AI STUDIO 2.0</span></footer>}
  </main>
  {help&&<div className="modal-back" onClick={()=>setHelp(false)}><section className="modal" role="dialog" aria-modal="true" aria-label="사용 방법" onClick={e=>e.stopPropagation()}><button className="close ghost" onClick={()=>setHelp(false)} aria-label="닫기"><Icon name="close"/></button><h2>My AI Studio 사용 방법</h2><ol><li>티처블 머신에서 이미지·소리·자세 모델을 학습합니다.</li><li>모델 내보내기에서 TensorFlow.js의 모델 업로드 링크 또는 다운로드 ZIP을 준비합니다.</li><li>모델을 불러오고 작품 제목과 소개, 클래스별 메시지를 입력합니다.</li><li>AI 체험 시작을 눌러 카메라 또는 마이크 사용 권한을 허용합니다.</li><li>카메라 선택에서 기본·전면·후면 또는 연결된 웹캠을 선택하세요. 체험 중에도 전환할 수 있고, 좌우 반전을 조절할 수 있습니다.</li><li>작품 파일을 저장하고 친구와 공유하거나 발표 모드를 이용합니다.</li></ol><div className="notice">카메라와 마이크 입력은 브라우저 안에서만 분석합니다. 링크로 모델을 불러올 때 Google에서 모델 파일을 내려받습니다. ZIP 파일은 서버에 업로드하지 않습니다. 기기를 바꾸거나 새로고침하면 작업 내용은 사라집니다.</div><button className="primary wide" onClick={()=>setHelp(false)}>확인</button></section></div>}
 </div>;
}
function Maker(){
 const [mode,setMode]=useState<'studio'|'editor'|'preview'|'work'>('studio');
 const [gallery,setGallery]=useState<Gallery>(blankGallery),[selected,setSelected]=useState<Work|null>(null),[returnTo,setReturnTo]=useState<'editor'|'preview'>('editor');
 const open=(w:WorkInfo,from:'editor'|'preview')=>{const next=gallery.works.find(x=>x.id===w.id);if(next){setSelected(next);setReturnTo(from);setMode('work');}};
 const add=(w:Work)=>{checkGallery([...gallery.works,w]);setGallery(g=>({...g,works:[...g.works,w]}));setMode('editor');};
 return <><div hidden={mode!=='studio'}><App onGallery={()=>setMode('editor')} onAdd={add}/></div>
 {mode==='editor'&&<GalleryEditor gallery={gallery} setGallery={setGallery} onBack={()=>setMode('studio')} onPreview={()=>setMode('preview')} onWork={w=>open(w,'editor')}/>}
 {mode==='preview'&&<><div className="preview-bar"><button className="ghost" onClick={()=>setMode('editor')}>← 전시관 편집으로 돌아가기</button><span>전시관 미리보기</span></div><GalleryCards gallery={gallery} onOpen={w=>open(w,'preview')}/></>}
 {mode==='work'&&selected&&<App key={selected.id} visitor={async()=>({bundle:selected.bundle,design:selected.design})} onBack={()=>{setMode(returnTo);setSelected(null)}}/>}
 </>;
}
function Published(){
 const [gallery,setGallery]=useState<PublicGallery|null>(null),[selected,setSelected]=useState<WorkInfo|null>(null),[error,setError]=useState('');
 useEffect(()=>{const ctrl=new AbortController();loadPublicGallery(ctrl.signal).then(g=>{setGallery(g);document.title=g.title+' | My AI Studio';const id=new URLSearchParams(location.hash.slice(1)).get('work');setSelected(g.works.find(w=>w.id===id)??(g.single?g.works[0]??null:null));}).catch(e=>{if(!ctrl.signal.aborted)setError(e.message)});return()=>ctrl.abort()},[]);
 useEffect(()=>{if(!gallery)return;const handler=()=>setSelected(gallery.works.find(w=>w.id===new URLSearchParams(location.hash.slice(1)).get('work'))??null);window.addEventListener('hashchange',handler);return()=>window.removeEventListener('hashchange',handler)},[gallery]);
 const open=(w:WorkInfo)=>{location.hash='work='+w.id;setSelected(w);};
 if(error)return <main><div role="alert" className="error">{error}</div></main>;
 if(!gallery)return <main><p role="status">전시관을 불러오는 중…</p></main>;
 return selected?<App key={selected.id} visitor={signal=>loadPublicWork(selected,signal)} onBack={()=>{history.replaceState(null,'',location.pathname+location.search);setSelected(null)}}/>:<GalleryCards gallery={gallery} onOpen={open} published/>;
}
const root=document.getElementById('root')!;
createRoot(root).render(root.dataset.exhibition==='true'?<Published/>:<Maker/>);
