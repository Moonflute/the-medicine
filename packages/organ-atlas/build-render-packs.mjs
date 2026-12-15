// Build-only derivatives. Originals, names and common coordinates stay in the repository.
import fs from 'node:fs';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {gzipSync,gunzipSync} from 'node:zlib';
import {Document,NodeIO} from '@gltf-transform/core';
import {copyToDocument} from '@gltf-transform/functions';
import {EXTMeshoptCompression} from '@gltf-transform/extensions';
import {MeshoptEncoder,MeshoptDecoder,MeshoptSimplifier} from 'meshoptimizer';
import {components} from './mesh-surface-screen.mjs';
import {MeshBVH} from 'three-mesh-bvh';
import {BufferGeometry,BufferAttribute,Vector3,Box3} from 'three';
import {bodyRegions,withinRegion} from './src/body-browse.js';
import {sourceLaterality} from './src/laterality.js';

const url='./models/current/';
const tolerances={eyes:.000012,brain:.00009,'spinal-cord':.000055,mouth:.00006};
function surface(positions,indices){
 const g=new BufferGeometry();
 g.setAttribute('position',new BufferAttribute(positions,3));g.setIndex(new BufferAttribute(indices,1));
 return new MeshBVH(g,{indirect:true});
}
function sampledWithin(points,indices,tree,max){
 const point=new Vector3(),other=new Vector3(),hit={point:new Vector3()};
 const passes=()=>{const h=tree.closestPointToPoint(point,hit,0,max);return h&&h.distance<=max;};
 for(let i=0;i<points.length;i+=3*Math.max(1,Math.floor(points.length/1536))){
  point.fromArray(points,i);if(!passes())return false;
 }
 for(let i=0;i<indices.length;i+=3*Math.max(1,Math.floor(indices.length/1536))){
  point.fromArray(points,indices[i]*3);
  point.add(other.fromArray(points,indices[i+1]*3)).add(other.fromArray(points,indices[i+2]*3)).multiplyScalar(1/3);
  if(!passes())return false;
 }
 return true;
}
function reduceSurface(p,id,name){
 const source=new Uint32Array(p.getIndices().getArray()),pos=p.getAttribute('POSITION').getArray();
 // Preserve small structures, vessels, neural tracts and delicate optical surfaces.
 const max=tolerances[id];
 if(!max||source.length<12000||/artery|arteries|vein|nerve|canal|retina|lens|cornea|optic_disc|trabecular|spinal_cord|ciliary_process/i.test(name))return;
 const [next,error]=MeshoptSimplifier.simplify(source,pos,3,Math.floor(source.length*.46/3)*3,max,['LockBorder','ErrorAbsolute']);
 if(error>max||next.length>source.length*.93||components(next)!==components(source))return;
 const map=new Map(),compact=new Uint32Array(next.length);
 for(let i=0;i<next.length;i++){if(!map.has(next[i]))map.set(next[i],map.size);compact[i]=map.get(next[i]);}
 const remap=arr=>{const dst=new Float32Array(3*map.size);for(const [a,b] of map)dst.set(arr.subarray(3*a,3*a+3),3*b);return dst;};
 const pts=remap(pos);
 if(!sampledWithin(pos,source,surface(pts,compact),max*2)||!sampledWithin(pts,compact,surface(pos,source),max*2))return;
 p.getIndices().setArray(compact);
 p.getAttribute('POSITION').setArray(pts);
 const normal=p.getAttribute('NORMAL');if(normal)normal.setArray(remap(normal.getArray()));
}
function packRegions(node,d){
 const p=node.getMesh().listPrimitives()[0].getAttribute('POSITION'),lo=p.getMin([]),hi=p.getMax([]);
 // Z-Anatomy root rotates local Z onto patient height.
 return bodyRegions.slice(1).map(([id])=>id).filter(id=>withinRegion(d,id,(lo[0]+hi[0])/2,lo[2]-.000001,hi[2]+.000001));
}
function partition(nodes,manifest){
 const groups=new Map();
 for(const node of nodes){
  const regions=packRegions(node,manifest.identities[node.getName()]),key=regions.join('+');
  if(!groups.has(key))groups.set(key,{nodes:[],regions});
  groups.get(key).nodes.push(node);
 }
 // Merge tiny shared boundary groups, never duplicating a structure.
 const list=[...groups.values()].sort((a,b)=>b.nodes.length-a.nodes.length);
 while(list.length>9){
  const last=list.pop();
  const fit=list.find(g=>g.regions.every(r=>last.regions.includes(r)))||list.at(-1);
  fit.nodes.push(...last.nodes);fit.regions=[...new Set([...fit.regions,...last.regions])];
 }
 return list;
}
export async function buildRenderPacks(directory){
 await Promise.all([MeshoptEncoder.ready,MeshoptDecoder.ready,MeshoptSimplifier.ready]);
 const io=new NodeIO().registerExtensions([EXTMeshoptCompression]).registerDependencies({'meshopt.decoder':MeshoptDecoder,'meshopt.encoder':MeshoptEncoder});
 const files=new Map(),index={body:{},organs:{}},replaced=[],manifest=JSON.parse(fs.readFileSync(path.join(directory,'z-whole-manifest.json')));
 const source=file=>io.readBinary(gunzipSync(fs.readFileSync(path.join(directory,file))));
 async function write(doc,nodes,file,id){
  const target=new Document(),scene=target.createScene(),map=copyToDocument(target,doc,nodes);
  target.getRoot().setDefaultScene(scene);
  target.createExtension(EXTMeshoptCompression).setRequired(true);
  const buffer=target.getRoot().listBuffers()[0]||target.createBuffer();
  let before=0,after=0;
  for(const node of nodes){
   const n=map.get(node);scene.addChild(n);n.setMatrix(node.getWorldMatrix());
   for(const p of n.getMesh().listPrimitives()){
    // Atlas materials use only position, normal and the runtime clinical palette.
    p.setMaterial(null);for(const semantic of p.listSemantics())if(!['POSITION','NORMAL'].includes(semantic))p.setAttribute(semantic,null);
    before+=p.getIndices().getCount()/3;
    if(id)reduceSurface(p,id,n.getName());
    after+=p.getIndices().getCount()/3;
   }
  }
  for(const m of target.getRoot().listMaterials())m.dispose();
  for(const a of target.getRoot().listAccessors()){
   if(a.listParents().every(parent=>parent.propertyType==='Root'))a.dispose();
   else a.setBuffer(buffer);
  }
  const bytes=gzipSync(await io.writeBinary(target),{level:6});
  files.set(file,bytes);return {file,count:nodes.length,before,after,bytes:bytes.length};
 }
 for(const asset of manifest.assets){
  if(['organs','skeleton'].includes(asset.layer))continue;
  const doc=await source(asset.file),nodes=doc.getRoot().listNodes().filter(n=>n.getMesh());
  if(nodes.length!==asset.count)throw Error('Unexpected source count for '+asset.layer);
  const groups=partition(nodes,manifest),packs=[];
  for(const [i,g] of groups.entries())packs.push({...await write(doc,g.nodes,'atlas-'+asset.layer+'-'+i+'.glb.gz'),regions:g.regions});
  index.body[asset.layer]=packs;replaced.push(asset.file);
 }
 for(const id of Object.keys(tolerances)){
  const file=id+'-light.glb.gz',doc=await source(file),nodes=doc.getRoot().listNodes().filter(n=>n.getMesh());
  const packs=[],box=new Box3();
  for(const n of nodes)for(const p of n.getMesh().listPrimitives()){
   const pos=p.getAttribute('POSITION');box.expandByPoint(new Vector3(...pos.getMin([])));box.expandByPoint(new Vector3(...pos.getMax([])));
  }
  for(const side of id==='eyes'?['L','R']:['']){
   const selected=nodes.filter(n=>!side||sourceLaterality(n.getName())===side);
   const record=await write(doc,selected,'atlas-'+id+side+'.glb.gz',id);
   packs.push({...record,side,...(side?{names:selected.map(n=>n.getName()),bounds:[box.min.toArray(),box.max.toArray()]}:{})});
  }
  if(packs.reduce((sum,p)=>sum+p.count,0)!==nodes.length)throw Error('Lost organ structure '+id);
  index.organs[id]=packs;replaced.push(file);
 }
 return {files,index,replaced};
}

export function renderPackPlugin(){
 let packs,models,output;
 return {name:'atlas-runtime-packs',apply:'build',
  configResolved(c){models=path.resolve(c.root,'static/models/current');output=path.resolve(c.root,c.build.outDir,'models/current');},
  async buildStart(){
   packs=await buildRenderPacks(models);
   for(const [name,source]of packs.files)this.emitFile({type:'asset',fileName:'models/current/'+name,source});
  },
  transform(code,id){
   if(id.endsWith('/src/render-packs.js'))return code.replace('={body:{},organs:{}}','='+JSON.stringify(packs.index));
   if(!id.endsWith('/src/asset-revisions.js'))return;
   const entries=JSON.parse(code.slice(code.indexOf('={')+1,code.lastIndexOf('}')+1));
   for(const name of packs.replaced)delete entries[url+name];
   for(const [name,bytes] of packs.files)entries[url+name]={bytes:bytes.length,sha256:createHash('sha256').update(bytes).digest('hex')};
   return 'export const assetRevisions='+JSON.stringify(entries)+';';
  },
  writeBundle(){
   // Omit superseded copies only in the Vite output, never in static/models.
   if(output===models||!output.endsWith(path.join('organ-atlas','models','current')))throw Error('Unexpected atlas build destination');
   for(const file of packs.replaced){
    if(path.basename(file)!==file||!fs.existsSync(path.join(output,'atlas-eyesL.glb.gz')))throw Error('Incomplete atlas pack output');
    const copy=path.join(output,file);if(fs.existsSync(copy))fs.unlinkSync(copy);
   }
  }
 };
}
