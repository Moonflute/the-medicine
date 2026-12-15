import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {gunzipSync} from 'node:zlib';
import {Group} from 'three';
import {createBodyLayerAssembly} from '../src/body-layer-assembly.js';
import {matchesBodyScope,withinRegion,clipAtRegion,initialLayers} from '../src/body-browse.js';
import {sourceLaterality} from '../src/laterality.js';
import {labelAnchors} from '../src/imaging/label-anchors.js';
import {parseNrrdVolume} from '../src/imaging/nrrd-volume.js';
import {pathology} from '../src/pathology.js';
import {modelSources} from '../src/model-sources.js';
import {lightModels} from '../src/light-model-manifest.js';
import {atlasEntry,atlasLocation,correspondences} from '../src/journey/atlas-entry.js';
import {sourceEntries} from '../src/journey/atlas-index.js';
import {journeyModes} from '../src/journey/learning-data.js';

const asset=file=>readFileSync(new URL('../static/'+file,import.meta.url));
const model=name=>JSON.parse(asset('models/current/'+name+'.json'));
const body=model('z-whole-manifest');
const organs=Object.entries(body.identities).filter(([,d])=>d.layer==='organs');
const organ=name=>organs.find(([,d])=>d.sourceMesh===name)[1];

test('body windows use the source frame, retain organs and exclude unrelated layers',()=>{
 assert.deepEqual(initialLayers('region','abdomen',body.assets),['organs','skeleton']);
 assert.deepEqual(initialLayers('region','lower-limbs',body.assets),['skeleton','muscles']);
 for(const [name,region] of [['Liver','abdomen'],['Kidney.l','abdomen'],['Superior lobe of right lung','thorax'],['Urinary bladder','pelvis']]){
  assert.ok(withinRegion(organ(name),region,.16,.9,1.4),name);
  assert.equal(clipAtRegion(organ(name)),false,name);
 }
 assert.equal(withinRegion(organ('Liver'),'thorax',0,1.1,1.26),false);
 assert.equal(clipAtRegion(organ('Ureter.l')),true);
 assert.equal(withinRegion({layer:'skeleton',sourceMesh:'Femur.l'},'lower-limbs',.12,.5,.884),true);
 assert.equal(withinRegion({layer:'skeleton',sourceMesh:'Radius.l'},'abdomen',.1,.83,1.12),false);
 for(const [,detail] of organs.filter(([,d])=>/thymus/i.test(d.sourceMesh))){
  assert.equal(matchesBodyScope({userData:{detail}},{mode:'system',value:'all'}),false);
 }
});

test('whole-body organ labels preserve suffixes and unassigned laterality',()=>{
 let paired=0;
 for(const [id,d] of organs){
  const side=sourceLaterality('detail:whole-source-organs:'+id,d);
  assert.equal(side,/\.([lr])$/.exec(d.sourceMesh)?.[1]?.toUpperCase()??null,d.sourceMesh);
  if(side)paired++;
 }
 assert.equal(paired,20);
 assert.equal(sourceLaterality('VH_M_left_renal_artery'),null);
 assert.equal(sourceLaterality('BP3D_FJ3378'),'R');
 assert.equal(sourceLaterality('BP3D_FJ3272'),'L');
});

test('an old region download cannot replace the visible region',async()=>{
 const queue=[],assembly=createBodyLayerAssembly(body,{load:()=>new Promise(resolve=>queue.push(resolve))});
 const group=()=>{const g=new Group();g.userData.detail={assets:[]};return g;};
 assembly.setScope('region','abdomen');
 const first=assembly.setVisible('arteries',true);
 assembly.setScope('region','thorax');
 const second=assembly.setVisible('arteries',true),current=group();
 queue[1](current);assert.equal(await second,current);
 queue[0](group());assert.equal(await first,null);
 assert.equal(assembly.root.children.length,1);
 assert.equal(assembly.root.children[0],current);
 assembly.dispose();
});

test('CT anchors land inside all selectable SPL labels, including thin structures',async()=>{
 const dir='imaging/spl-abdomen/';
 const {core}=JSON.parse(asset(dir+'spl-abdomen-manifest.json'));
 const seg=await parseNrrdVolume(asset(dir+'seg.nrrd'));
 const [nx,ny]=seg.dimensions,anchors=labelAnchors(seg,core.configuredLabelValues);
 assert.equal(anchors.size,11);
 for(const id of core.configuredLabelValues){
  const [x,y,z]=anchors.get(id);
  assert.equal(seg.data[x+nx*(y+ny*z)],id);
 }
 const thin=labelAnchors({dimensions:[3,1,1],spacingMm:[1,1,2],data:[1,2,1]},[1,3]);
 assert.notEqual(thin.get(1)[0],1);
 assert.equal(thin.has(3),false);
});

test('educational scenarios have source references and actual targets at each quality',()=>{
 for(const id of ['stomach','esophagus','gallbladder','nose','ears','pharynx','larynx','adrenals','testes']){
  const scenario=pathology[id][0];
  assert.ok(scenario.references.some(url=>url.startsWith('https://')),id);
  for(const url of new Set([modelSources[id].url,lightModels[id]?.url].filter(Boolean))){
   const glb=gunzipSync(asset(url)),doc=JSON.parse(glb.toString('utf8',20,20+glb.readUInt32LE(12)));
   const target=new RegExp(scenario.target);
   assert.ok(doc.nodes.some(n=>n.mesh!=null&&target.test(n.name)),url);
  }
 }
});

test('journey destinations exist and correspondences round-trip to atlas structures',()=>{
 const index={},destinations=new Set();
 for(const {id} of journeyModes){
  for(const part of model('journey-'+id).parts){
   if(part.navigable===false)continue;
   destinations.add(id+'/'+part.id);
   for(const source of part.sourceIds||[part.sourceId]){
    if(source&&/^(Allen|VH_M|ZA)_/.test(source))index[source]??=[id,part.id];
   }
  }
 }
 assert.deepEqual(sourceEntries,index);
 for(const [id,key,parts] of correspondences)for(const [part,location] of Object.entries(parts)){
  assert.ok(destinations.has(key+'/'+location),part);
  assert.deepEqual(atlasEntry(id,part),[key,location],part);
  assert.deepEqual(atlasLocation(key,{id:location}),{organ:id,part});
 }
 assert.deepEqual(atlasEntry('brain','Allen_thalamus_L'),['brain',53]);
 assert.deepEqual(atlasEntry('heart','VH_M_heart_left_ventricle'),['circulation',4]);
 assert.deepEqual(atlasEntry('stomach'),['upper',4]);
 assert.equal(atlasEntry('eyes'),undefined);
});
