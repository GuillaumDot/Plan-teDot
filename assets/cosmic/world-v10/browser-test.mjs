import {chromium} from 'playwright';
import assert from 'node:assert/strict';
const browser=await chromium.launch({headless:true,args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
try{
 const page=await browser.newPage({viewport:{width:390,height:844}});
 const errors=[];page.on('pageerror',e=>errors.push(e.message));
 await page.goto('http://127.0.0.1:8080/assets/cosmic/world-v10/preview-3d.html');
 for(const type of ['earth','aquatic','rock','volcanic','ice','gas','spectralMetallic']){
 await page.selectOption('#family',type);
 await page.waitForFunction(()=>document.querySelector('#status').textContent==='Planète chargée');
 await page.waitForFunction(()=>['ready','none','fallback'].includes(document.querySelector('canvas').dataset.detail));
 assert.equal(await page.locator('canvas').getAttribute('data-detail'),type==='gas'?'none':'ready',type+' detail texture');
 assert.equal(await page.locator('canvas').getAttribute('data-detail-mode'),type==='earth'?'atlas':type==='gas'?'none':'single');
 await page.waitForTimeout(200);
 const result=await page.evaluate(()=>{const c=document.querySelector('canvas'),gl=c.getContext('webgl');return new Promise(resolve=>requestAnimationFrame(()=>{const pixel=new Uint8Array(4);gl.readPixels(c.width>>1,c.height>>1,1,1,gl.RGBA,gl.UNSIGNED_BYTE,pixel);resolve({error:gl.getError(),pixel:[...pixel]});}));});
 assert.equal(result.error,0,type);assert.ok(result.pixel.slice(0,3).some((v,i)=>Math.abs(v-[6,9,18][i])>4),type+' appears blank');
 await page.screenshot({path:'v10-'+type+'.png'});
 }
 const textureCheck=await page.evaluate(async()=>{
 const {loadTerrainAlbedo,loadEarthDetailAtlas,loadTerrainHeight}=await import('./terrain-texture.mjs');
 const {assertTextureGL}=await import('./texture-guard.mjs');
 const gl=document.querySelector('canvas').getContext('webgl');
 const asset=await loadTerrainAlbedo(gl,'earth','alpine',{maxSize:64});
 const valid=gl.isTexture(asset.texture)&&asset.width<=64&&asset.height<=64;
 const texture=asset.texture;asset.dispose();asset.dispose();
 const released=!gl.isTexture(texture);
 const gas=await loadTerrainAlbedo(gl,'gas','alpine');
 const atlas=await loadEarthDetailAtlas(gl,{maxSize:64});const atlasValid=atlas.atlas&&atlas.width===64&&atlas.bytes===16384&&gl.isTexture(atlas.texture);const atlasTexture=atlas.texture;atlas.dispose();const atlasReleased=!gl.isTexture(atlasTexture);
 const height=await loadTerrainHeight(gl,'earth','alpine',{atlas:true,maxSize:64});const heightValid=height.atlas&&height.width===64&&gl.isTexture(height.texture);const heightTexture=height.texture;height.dispose();const heightReleased=!gl.isTexture(heightTexture);
 gl.enable(0);
 let rejected=false;try{assertTextureGL(gl,'Injected failure')}catch(e){rejected=e.message.includes('WebGL error');}
 return {valid,released,atlasValid,atlasReleased,heightValid,heightReleased,gas:gas===null,rejected,error:gl.getError()};
 });
 assert.deepEqual(textureCheck,{valid:true,released:true,atlasValid:true,atlasReleased:true,heightValid:true,heightReleased:true,gas:true,rejected:true,error:0});
 const safariDecode=await page.evaluate(async()=>{
  const {loadTerrainAlbedo}=await import('./terrain-texture.mjs');
  const c=document.createElement('canvas'),gl=c.getContext('webgl2');
  if(!gl)throw Error('WebGL2 unavailable');
  const original=window.createImageBitmap;window.createImageBitmap=async()=>{throw Error('Forced WebKit decoder rejection');};
  gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL,true);gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL,true);gl.pixelStorei(gl.UNPACK_ALIGNMENT,8);
  try{const a=await loadTerrainAlbedo(gl,'rock','desert',{maxSize:64});const result={texture:gl.isTexture(a.texture),flip:gl.getParameter(gl.UNPACK_FLIP_Y_WEBGL),premultiply:gl.getParameter(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL),alignment:gl.getParameter(gl.UNPACK_ALIGNMENT),error:gl.getError()};a.dispose();return result;}
  finally{window.createImageBitmap=original;}
 });
 assert.deepEqual(safariDecode,{texture:true,flip:true,premultiply:true,alignment:8,error:0});
 // Draw the same synthetic terrain at both tiers and inspect GL errors.
// This checks both branches; visual shadow fidelity requires device review.
 const qualityCheck=await page.evaluate(async()=>{
  const {createPlanetRenderer}=await import('./renderer.mjs');
  const canvas=document.createElement('canvas');canvas.width=canvas.height=96;
  const gl=canvas.getContext('webgl',{preserveDrawingBuffer:true});
  const renderer=await createPlanetRenderer(gl);
  const size=16;
  const terrain=Array.from({length:6},()=>{const a=new Uint8Array(size*size*4);for(let i=0;i<size*size;i++)a[i*4]=i%size<8?48:208;return a;});
  const climate=Array.from({length:6},()=>new Uint8Array(size*size*4));
  const planet=renderer.upload({type:'rock',size,terrain,climate,bytes:48*size*size});
  const mvp=new Float32Array([.8,0,0,0,0,.8,0,0,0,0,.5,0,0,0,0,1]);
  gl.viewport(0,0,96,96);gl.enable(gl.DEPTH_TEST);
  const results=[];
  try{for(const tier of [0,2]){gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);renderer.draw(planet,{mvp,tier,eye:[0,0,-3],light:[.95,0,-.25]});const pixel=new Uint8Array(4);gl.readPixels(48,48,1,1,gl.RGBA,gl.UNSIGNED_BYTE,pixel);results.push({error:gl.getError(),visible:pixel[0]+pixel[1]+pixel[2]>0});}}finally{planet.dispose();renderer.dispose();}
  return results;
 });
 assert.deepEqual(qualityCheck,[{error:0,visible:true},{error:0,visible:true}]);
 const waterCheck=await page.evaluate(async()=>{
 const {createPlanetRenderer}=await import('./renderer.mjs');
 const canvas=document.createElement('canvas');canvas.width=canvas.height=64;
 const gl=canvas.getContext('webgl',{preserveDrawingBuffer:true});
 const renderer=await createPlanetRenderer(gl),size=8;
 const terrain=Array.from({length:6},()=>{const a=new Uint8Array(size*size*4);for(let i=0;i<a.length;i+=4){a[i]=96;a[i+1]=255;}return a;});
 const climate=Array.from({length:6},()=>new Uint8Array(size*size*4));
 const planet=renderer.upload({type:'aquatic',size,terrain,climate,bytes:48*size*size});
 const mvp=new Float32Array([.8,0,0,0,0,.8,0,0,0,0,.5,0,0,0,0,1]);
 gl.viewport(0,0,64,64);gl.enable(gl.DEPTH_TEST);
 const frames=[];
 try{for(const time of [0,2]){gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);renderer.draw(planet,{mvp,tier:0,time,eye:[0,0,-3],light:[.3,.2,-1],audio:1,delta:.016});const pixels=new Uint8Array(64*64*4);gl.readPixels(0,0,64,64,gl.RGBA,gl.UNSIGNED_BYTE,pixels);frames.push(pixels);}
 return {changed:frames[0].some((v,i)=>v!==frames[1][i]),error:gl.getError(),energy:planet.audioEnergy>0&&planet.audioEnergy<1};
 }finally{planet.dispose();renderer.dispose();}
 });
 assert.deepEqual(waterCheck,{changed:true,error:0,energy:true});
 const cityCheck=await page.evaluate(async()=>{
 const {createPlanetRenderer}=await import('./renderer.mjs');
 const canvas=document.createElement('canvas');canvas.width=canvas.height=256;
 const gl=canvas.getContext('webgl',{preserveDrawingBuffer:true}),renderer=await createPlanetRenderer(gl),size=8;
 const terrain=Array.from({length:6},()=>new Uint8Array(size*size*4)),climate=terrain.map(a=>a.slice());
 const planet=renderer.upload({type:'earth',size,terrain,climate,bytes:48*size*size,natural:{grid:8,cities:[{cell:1,dir:[0,0,-1]}],roads:[{cells:[0,1,2]}],bridges:[{cell:1}],vegetation:[{dir:[0,0,-1],kind:'pine'}]}});
 const mvp=new Float32Array([.8,0,0,0,0,.8,0,0,0,0,.5,0,0,0,0,1]);
 gl.viewport(0,0,256,256);gl.enable(gl.DEPTH_TEST);
 try{await planet.loadLandmarks();await planet.loadVegetation();for(const growth of [0,.5,1])renderer.draw(planet,{mvp,tier:2,eye:[0,0,-3],light:[0,0,-1],growth,time:growth*3});return {buildings:planet.cityMesh?.buildings,roads:planet.cityMesh?.roads,bridges:planet.cityMesh?.bridges,landmarks:planet.landmarks?.instances,modelBudget:planet.landmarks?.triangles<=12000,materialStride:planet.landmarks?.stride===11&&planet.vegetation?.stride===11,plants:planet.vegetation?.instances,error:gl.getError()};}finally{planet.dispose();renderer.dispose();}
 });
 assert.deepEqual(cityCheck,{buildings:9,roads:2,bridges:2,landmarks:1,modelBudget:true,materialStride:true,plants:3,error:0});
 const weatherCheck=await page.evaluate(async()=>{
 const {createPlanetRenderer}=await import('./renderer.mjs');
 const canvas=document.createElement('canvas');canvas.width=canvas.height=96;
 const gl=canvas.getContext('webgl',{preserveDrawingBuffer:true}),renderer=await createPlanetRenderer(gl),size=8;
 const terrain=Array.from({length:6},()=>{const a=new Uint8Array(size*size*4);for(let i=0;i<a.length;i+=4)a[i]=100;return a;});
 const climate=terrain.map(a=>{const b=new Uint8Array(a.length);for(let i=0;i<b.length;i+=4){b[i+2]=100;b[i+3]=180;}return b;});
 const mvp=new Float32Array([.8,0,0,0,0,.8,0,0,0,0,.5,0,0,0,0,1]);
 gl.viewport(0,0,96,96);gl.enable(gl.DEPTH_TEST);const results=[];
 try{for(const type of ['gas','volcanic']){
 const planet=renderer.upload({type,seed:42,size,terrain,climate,bytes:48*size*size});planet.stormCenter=[0,.3,-Math.sqrt(.91)];
 try{const frames=[];for(const time of [0,4]){gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);renderer.draw(planet,{mvp,tier:2,time,eye:[0,0,-3],light:[.3,.2,-1],audio:0});const p=new Uint8Array(96*96*4);gl.readPixels(0,0,96,96,gl.RGBA,gl.UNSIGNED_BYTE,p);frames.push(p);}
 results.push({type,changed:frames[0].some((v,i)=>v!==frames[1][i]),error:gl.getError()});}finally{planet.dispose();}
 }}finally{renderer.dispose();}return results;
 });
 assert.deepEqual(weatherCheck,[{type:'gas',changed:true,error:0},{type:'volcanic',changed:true,error:0}]);
 const microCheck=await page.evaluate(async()=>{
 const {createPlanetRenderer}=await import('./renderer.mjs');
 const canvas=document.createElement('canvas');canvas.width=canvas.height=128;
 const gl=canvas.getContext('webgl',{preserveDrawingBuffer:true}),renderer=await createPlanetRenderer(gl),size=8;
 const terrain=Array.from({length:6},()=>new Uint8Array(size*size*4)),climate=terrain.map(a=>a.slice());
 const planet=renderer.upload({type:'rock',size,terrain,climate,bytes:48*size*size});
 const mvp=new Float32Array([.8,0,0,0,0,.8,0,0,0,0,.5,0,0,0,0,1]);
 gl.viewport(0,0,128,128);gl.enable(gl.DEPTH_TEST);
 try{
  await planet.loadDetail('desert',{maxSize:128});
  function changedAtScale(scale){
   mvp[0]=mvp[5]=scale;
   const frames=[];
   for(const microStrength of [0,1]){
    gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);
    renderer.draw(planet,{mvp,tier:2,eye:[0,0,-3],light:[.8,.2,-.5],microStrength});
    const pixels=new Uint8Array(128*128*4);
    gl.readPixels(0,0,128,128,gl.RGBA,gl.UNSIGNED_BYTE,pixels);frames.push(pixels);
   }
   return frames[0].some((v,i)=>v!==frames[1][i]);
  }
  return {height:!!planet.heightDetail,distant:changedAtScale(.8),close:changedAtScale(12),error:gl.getError()};
 }finally{planet.dispose();renderer.dispose();}
 });
 assert.deepEqual(microCheck,{height:true,distant:false,close:true,error:0});
 await page.locator('#zoomin').click();await page.waitForFunction(()=>Number(document.querySelector('canvas').dataset.zoom)>1.15);
 await page.locator('#resetview').click();await page.waitForFunction(()=>Math.abs(Number(document.querySelector('canvas').dataset.zoom)-1)<.02);
 await page.selectOption('#quality','0');await page.waitForFunction(()=>document.querySelector('canvas').dataset.tier==='0');const ecoWidth=await page.locator('canvas').evaluate(c=>c.width);
 await page.selectOption('#quality','3');await page.waitForFunction(()=>document.querySelector('canvas').dataset.tier==='3');const ultraWidth=await page.locator('canvas').evaluate(c=>c.width);assert.ok(ultraWidth>ecoWidth);
 await page.selectOption('#quality','auto');
 const adapterCheck=await page.evaluate(async()=>{
 const {createWorldAdapter}=await import('./app-adapter.mjs');
 const canvas=document.createElement('canvas');canvas.width=canvas.height=64;const gl=canvas.getContext('webgl',{preserveDrawingBuffer:true});
 const adapter=createWorldAdapter({enabled:true});const mvp=new Float32Array([.8,0,0,0,0,.8,0,0,0,0,.5,0,0,0,0,1]);
 try{const init=await adapter.init(gl),legacy=await adapter.select({type:'rock',seed:42,generatorVersion:0}),ready=await adapter.select({type:'rock',seed:42,generatorVersion:10});gl.viewport(0,0,64,64);gl.enable(gl.DEPTH_TEST);
 const drawn=adapter.draw({mvp,tier:0,audio:.3,eye:[0,0,-3],light:[0,0,-1]});const p=new Uint8Array(4);gl.readPixels(32,32,1,1,gl.RGBA,gl.UNSIGNED_BYTE,p);return {init,legacy,ready,drawn,visible:p[0]+p[1]+p[2]>0,error:gl.getError()};}finally{adapter.dispose();}
 });
 assert.deepEqual(adapterCheck,{init:true,legacy:false,ready:true,drawn:true,visible:true,error:0});
 const sharedCheck=await page.evaluate(async()=>{
 const {createPlanetRenderer}=await import('./renderer.mjs');
 const canvas=document.createElement('canvas');canvas.width=canvas.height=128;const gl=canvas.getContext('webgl2',{preserveDrawingBuffer:true});
 if(!gl)throw Error('WebGL2 unavailable');
 const renderer=await createPlanetRenderer(gl),size=8;
 const terrain=Array.from({length:6},()=>new Uint8Array(size*size*4)),climate=terrain.map(a=>a.slice());
 const planet=renderer.upload({type:'earth',size,terrain,climate,bytes:48*size*size,natural:{cities:[{cell:1,dir:[0,0,-1]}]}});
 const vao=gl.createVertexArray(),buf=gl.createBuffer(),indexBuf=gl.createBuffer(),tex=gl.createTexture(),sampler=gl.createSampler();
 const mvp=new Float32Array([.8,0,0,0,0,.8,0,0,0,0,.5,0,0,0,0,1]);
 try{await planet.loadLandmarks();gl.bindVertexArray(vao);gl.bindBuffer(gl.ARRAY_BUFFER,buf);gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,indexBuf);gl.activeTexture(gl.TEXTURE2);gl.bindTexture(gl.TEXTURE_2D,tex);gl.bindSampler(2,sampler);if(gl.getError()!==gl.NO_ERROR)throw Error('Invalid WebGL2 sentinel setup');
 gl.viewport(0,0,128,128);gl.enable(gl.DEPTH_TEST);renderer.draw(planet,{mvp,tier:2,eye:[0,0,-3],light:[0,0,-1]});
 const pixel=new Uint8Array(4);gl.readPixels(64,64,1,1,gl.RGBA,gl.UNSIGNED_BYTE,pixel);
 return {visible:pixel[0]+pixel[1]+pixel[2]>0,vao:gl.getParameter(gl.VERTEX_ARRAY_BINDING)===vao,array:gl.getParameter(gl.ARRAY_BUFFER_BINDING)===buf,index:gl.getParameter(gl.ELEMENT_ARRAY_BUFFER_BINDING)===indexBuf,active:gl.getParameter(gl.ACTIVE_TEXTURE)===gl.TEXTURE2,texture:gl.getParameter(gl.TEXTURE_BINDING_2D)===tex,sampler:gl.getParameter(gl.SAMPLER_BINDING)===sampler,city:!!planet.cityMesh,landmarks:!!planet.landmarks,error:gl.getError()};
 }finally{planet.dispose();renderer.dispose();gl.deleteVertexArray(vao);gl.deleteBuffer(buf);gl.deleteBuffer(indexBuf);gl.deleteTexture(tex);gl.deleteSampler(sampler);}
 });
 assert.deepEqual(sharedCheck,{visible:true,vao:true,array:true,index:true,active:true,texture:true,sampler:true,city:true,landmarks:true,error:0});
 const composition=await page.evaluate(async()=>{
 const {createWorldAdapter}=await import('./app-adapter.mjs');const {createSceneCompositor,sceneFrame}=await import('./scene-bridge.mjs');
 const canvas=document.createElement('canvas');canvas.width=canvas.height=128;const gl=canvas.getContext('webgl2',{preserveDrawingBuffer:true});
 const adapter=createWorldAdapter({enabled:true}),compositor=createSceneCompositor(gl);
 try{await adapter.init(gl);await adapter.select({type:'rock',seed:42,generatorVersion:10});gl.viewport(0,0,128,128);gl.clearColor(.1,.2,.3,1);gl.clear(gl.COLOR_BUFFER_BIT);gl.disable(gl.DEPTH_TEST);gl.activeTexture(gl.TEXTURE5);const frame=sceneFrame({basis:[[1,0,0],[0,1,0],[0,0,1]],light:[0,0,1],tier:0});const ok=compositor.draw(adapter,{x:64,y:64,r:40},frame,128,128);const center=new Uint8Array(4),corner=new Uint8Array(4);gl.readPixels(64,64,1,1,gl.RGBA,gl.UNSIGNED_BYTE,center);gl.readPixels(0,0,1,1,gl.RGBA,gl.UNSIGNED_BYTE,corner);return {ok,center:center.some((v,i)=>v!==corner[i]),corner:Math.abs(corner[0]-26)<=1&&Math.abs(corner[1]-51)<=1,active:gl.getParameter(gl.ACTIVE_TEXTURE)===gl.TEXTURE5,depth:!gl.isEnabled(gl.DEPTH_TEST),error:gl.getError()};}finally{compositor.dispose();adapter.dispose();}
 });
 assert.deepEqual(composition,{ok:true,center:true,corner:true,active:true,depth:true,error:0});
 assert.deepEqual(errors,[]);
}finally{await browser.close();}
