import {Group} from 'three';
import {layerFiles} from './render-packs.js';
import {initialLayers,scopeLayers} from './body-browse.js';
import {loadBodySystemDetail} from './body-system-detail.js';
import {disposeDetailModel,registerDetailController,unregisterDetailController} from './detail-resources.js';

// Owns asynchronously loaded layers in one immutable skeletal display frame.
// Visibility requests are last-write-wins, including while a download is pending.
export function createBodyLayerAssembly(manifest,{load=loadBodySystemDetail}={}){
 const root=new Group(),loaded=new Map(),pending=new Map(),desired=new Map(),releasePending=new Set();
 const assets=new Map(manifest.assets.map(asset=>[asset.layer,asset]));
 let disposed=false,fasciaVisible=false,region=null;
 root.userData.detail={id:'whole-source-body',kind:'source-surface',title:'전신 계통',revision:1,
  renderingQuality:'light',references:[manifest.source.url],assets:[],notice:manifest.status,
  sourceFrame:{unitScale:1,displayCenter:[...manifest.displayFrame.center],displayScale:manifest.displayFrame.scale}};
 function syncAssets(){root.userData.detail.assets=manifest.assets.flatMap(a=>loaded.get(a.layer)?.userData.detail.assets||[]);root.userData.detail.layerState=manifest.assets.map(({layer})=>({layer,loaded:loaded.has(layer),visible:desired.get(layer)===true}));}
 function applyCategories(model){model.traverse(mesh=>{if(mesh.isMesh&&mesh.userData.detail?.displayCategory==='fascia')mesh.visible=fasciaVisible;});}
 function setFasciaVisible(visible){
  if(disposed)throw Error('Body assembly disposed');
  fasciaVisible=!!visible;loaded.forEach(applyCategories);
  root.userData.detail.fasciaVisible=fasciaVisible;
 }
 async function setVisible(layer,visible){
  if(disposed)throw Error('Body assembly disposed');
  const asset=assets.get(layer);if(!asset)throw Error('Unknown body layer: '+layer);
  desired.set(layer,!!visible);if(visible)releasePending.delete(layer);syncAssets();
  if(loaded.has(layer)){loaded.get(layer).visible=!!visible;return loaded.get(layer);}
  if(!visible)return null;
  if(pending.has(layer))return pending.get(layer);
  const request=(async()=>{
   const files=layerFiles(asset,region);
   if(!files.length)throw Error('이 부위에 표시할 계통이 없습니다.');
   const model=await load({id:'whole-source-'+layer,label:layer,file:files[0].file,files:files.map(f=>f.file),count:files.reduce((n,f)=>n+f.count,0),
    includeBase:false,unitScale:1,source:manifest.source,displayFrame:manifest.displayFrame},manifest.identities,manifest.status);
   if(disposed||pending.get(layer)!==request){disposeDetailModel(model);return null;}
   if(releasePending.has(layer)){disposeDetailModel(model);releasePending.delete(layer);return null;}
   applyCategories(model);model.visible=desired.get(layer)===true;loaded.set(layer,model);root.add(model);delete root.userData.groupedExplosion;syncAssets();return model;
  })();
  pending.set(layer,request);
  try{return await request;}catch(error){if(pending.get(layer)===request){desired.set(layer,false);syncAssets();}throw error;}finally{if(pending.get(layer)===request)pending.delete(layer);}
 }
 async function restore(state){
  if(!Array.isArray(state?.layers))throw Error('Invalid saved body layers');
  const seen=new Set();
  for(const row of state.layers){if(!assets.has(row.layer)||seen.has(row.layer)||typeof row.loaded!=='boolean'||typeof row.visible!=='boolean'||row.visible&&!row.loaded)throw Error('Invalid saved body layer');seen.add(row.layer);}
  // Resolve only assets from the current trusted manifest, never saved URLs.
  for(const row of state.layers){if(row.loaded)await setVisible(row.layer,true);await setVisible(row.layer,row.visible);}
  for(const layer of assets.keys())if(!seen.has(layer))await setVisible(layer,false);
  setFasciaVisible(state.fasciaVisible===true);
 }
 function releaseHidden(){
  for(const layer of pending.keys())if(desired.get(layer)!==true)releasePending.add(layer);
  for(const [layer,model]of loaded)if(desired.get(layer)!==true){disposeDetailModel(model);model.removeFromParent();loaded.delete(layer);}
  delete root.userData.groupedExplosion;syncAssets();
 }
 function dispose(){
  if(disposed)return;disposed=true;unregisterDetailController(root);
  for(const model of loaded.values()){disposeDetailModel(model);model.removeFromParent();}
  loaded.clear();desired.clear();releasePending.clear();syncAssets();
 }
 function setScope(mode,value){
  const next=mode==='region'&&value!=='all'?value:null;
  if(region!==next){
   pending.clear();releasePending.clear();
   for(const [layer,model] of loaded){
    const asset=assets.get(layer),files=r=>layerFiles(asset,r).map(f=>f.file).join('|');
    if(files(region)===files(next))continue;
    disposeDetailModel(model);model.removeFromParent();loaded.delete(layer);desired.delete(layer);
   }
   region=next;delete root.userData.groupedExplosion;syncAssets();
  }
  return initialLayers(mode,value,manifest.assets);
 }
 const controller={root,setScope,setVisible,setFasciaVisible,restore,dispose,releaseHidden,scopeLayers:(mode,value)=>scopeLayers(mode,value,manifest.assets).filter(layer=>layerFiles(assets.get(layer),mode==='region'&&value!=='all'?value:null).length),getState:()=>manifest.assets.map(({layer})=>({layer,
  loaded:loaded.has(layer),loading:pending.has(layer),visible:desired.get(layer)===true}))};
 registerDetailController(root,controller);return controller;
}
