import {bodySystems,bodyRegions,scopeLayers} from './body-browse.js';
import {referenceWithRevision,assetRevisionId} from './model-revision.js';
import {mountLocalModelControls} from './local-model-controls.js';
import {structureIdentityText} from './structure-identity-text.js';
import {detailExportMetadata} from './detail-export.js';
import {disposeDetailModel,getDetailController} from './detail-resources.js';
import {renderPathologyVisual} from './pathology-visual.js';
import './host-integration.css';
import {explosionAssembly} from './explosion-assemblies.js';
import {selectionEnglishName} from './selection-labels.js';
import {detailOptions,loadDetailModel as buildDetailModel} from './detail-catalog.js';
import {indexStructure,matchesStructure} from './structure-search.js';
import {contextGroupFor} from './context-groups.js';
import {organCatalog,organGroups,catalogEntryFor,matchesCatalogEntry,isUrinaryOrgan} from './organ-catalog.js';
import {compilePathologyStates,resolvePathologyTarget} from './pathology-targets.js';
import {renderPacks} from './render-packs.js';
import {sourceLaterality} from './laterality.js';
import {getStructureIdentity,findStructureIdentities} from './structure-identifiers.js';
import {configureDataProvider,saveAtlasView} from './data-provider.js';
import {modelSources} from './model-sources.js';
import {pathology,physiologicalMotion} from './pathology.js';
import {coverage,availableRoutes} from './inspection-data.js';
import './style.css';
import {organs,stateDefinitions,createOrganState,validateState} from './data.js';
import {anatomy} from './anatomy.js';
import {ModelRepository} from './reference-models.js';
import {AtlasScene} from './scene.js';
import {relatedRoutes,relationById} from './anatomy-relations.js';
import {guidedInspectionForChapter,guidedRouteById} from './guided-anatomy.js';
import {pathologyStageById,resolvePathologyStage} from './pathology-stages.js';
import {createSelectionHistory,normalizeSelectionState} from './selection-history.js';
let selectionBehavior='isolate';try{selectionBehavior=localStorage.getItem('atlas-selection-behavior')==='context'?'context':'isolate'}catch{}
let multiSelect=false;try{multiSelect=localStorage.getItem('atlas-multi-select')==='true'}catch{}
const selectionHistory=createSelectionHistory();
const scopeTitles={all:'Human Body',digestive:'Digestive System',respiratory:'Respiratory System',cardiovascular:'Cardiovascular System',urinary:'Urinary System',reproductive:'Male Reproductive System',endocrine:'Endocrine System',lymphatic:'Lymphatic System',skeleton:'Skeleton',muscles:'Muscular System',nervous:'Nervous System','head-neck':'Head & Neck',thorax:'Thorax',abdomen:'Abdomen',pelvis:'Pelvis','upper-limbs':'Upper Limbs','lower-limbs':'Lower Limbs'};
function currentSelectionState(){
 const q=scene?.inspection||{},selectedParts=q.parts?.length?q.parts:q.part?[q.part]:[];
 return normalizeSelectionState({selectedParts,hiddenParts:q.hiddenParts,fadedParts:q.fadedParts});
}
function applySelectionState(state,{record=false}={}){
 const next=normalizeSelectionState(state);if(record)selectionHistory.push(next);
 scene.freezeCameraMotion();const part=next.selectedParts.at(-1)||'';
 scene.inspect({part,parts:[...next.selectedParts],hiddenParts:[...next.hiddenParts],fadedParts:[...next.fadedParts],organ:'',route:'',side:'',mode:part?selectionBehavior:'all',relatedParts:[],relationStageParts:[],relationId:'',relationStage:0});
}
function selectSegment(part,{additive=multiSelect,record=true}={}){
 // A structure selection changes visibility only. Camera movement remains an
 // explicit user action, including immediately after an inertial drag.
 const current=currentSelectionState(),selected=[...current.selectedParts];let next=[];
 if(part&&additive){const found=selected.indexOf(part);if(found>=0)selected.splice(found,1);else selected.push(part);next=selected}else if(part)next=[part];
 applySelectionState({...current,selectedParts:next,hiddenParts:current.hiddenParts.filter(id=>!next.includes(id))},{record});
}
let detailMode='';const $=s=>document.querySelector(s);let selected=organs.some(o=>!['thymus','tonsils'].includes(o.id)&&o.id===new URLSearchParams(location.search).get('organ'))?new URLSearchParams(location.search).get('organ'):'heart',view=selected,panelOpen=true,panelTab='structure';const states=createOrganState();
import {organIcons as icons} from './organ-icons.js';
const icon=id=>`<svg viewBox="0 0 28 28" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${icons[id]||'M14 3C5 3 3 10 5 17C7 25 21 25 23 17C25 10 23 3 14 3ZM8 14H20M14 8V20'}"/></svg>`;
$('#app').innerHTML=`<header><a class="brand" href="#"><span class="brandmark">m<span>·</span></span><span>the medicine<span class="brand-sub">INTERACTIVE COLLECTION</span></span></a><span class="prototype"><i></i> 독립 프로토타입 <span> / 01</span></span></header>
<main>
<div class="workspace"><nav class="organ-nav" aria-label="장기 선택"><div class="catalog-controls"><input id="organ-search" type="search" placeholder="장기 찾기" aria-label="장기 이름 검색"><button id="organ-picker-toggle" aria-expanded="false" aria-controls="organ-menu">장기 선택 ▾</button><button id="body" class="body-button"><span>전체 보기</span> ↗</button></div><div id="organ-menu" hidden><div id="organ-list">${organCatalog.map((o,i)=>`<button class="organ-button" data-organ="${o.id}" aria-pressed="${o.id===selected}" style="--organ:${o.color}"><span class="organ-icon">${icon(o.id)}</span><span class="organ-text"><b>${o.name}</b><small>${o.english}</small></span><span class="organ-index">${String(i+1).padStart(2,'0')}</span></button>`).join('')}</div><p id="no-results" hidden>검색 결과가 없어요.</p></div></nav>
<section class="exhibit" aria-label="3D 장기 탐색"><div class="scene-head"><span id="scene-system">심혈관계</span><span>3D EXPLORER</span></div><div id="viewport"><span id="hover-label" hidden></span><div id="fallback" hidden>3D 화면을 사용할 수 없습니다. 장기 메뉴로 정보를 탐색할 수 있어요.</div></div><div class="specimen" hidden><h2 id="specimen-name">Heart</h2><span id="view-tag">심장 · 단독 보기</span></div><div class="angle-controls" aria-label="해부 시점"><button data-angle="front">앞</button><button data-angle="side">옆</button><button data-angle="back">뒤</button><button data-angle="top">위</button><button data-angle="bottom">아래</button></div><div class="view-controls"><button id="zoom-out" aria-label="축소">−</button><button id="reset" aria-label="시점 초기화">↺</button><button id="zoom-in" aria-label="확대">＋</button><button id="info" aria-label="정보 카드 열기" hidden>정보</button></div></section>
<aside id="panel" aria-label="장기 정보"><div class="card-top"><span class="eyebrow">ORGAN NOTES</span><button id="close" aria-label="정보 카드 닫기">×</button></div><div class="panel-tabs" role="tablist" aria-label="장기 탐색 탭"><button data-panel-tab="info" role="tab">정보</button><button data-panel-tab="structure" role="tab">구조</button><button data-panel-tab="pathology" role="tab">병태</button></div><div id="card-content" aria-live="polite"></div><section id="pathology-tools" hidden></section><section id="structure-tools" hidden></section><section class="state-section"><div class="state-heading"><b>상태 레이어</b><span>효과 미리보기</span></div><div class="states" role="group" aria-label="시각 상태">${Object.entries(stateDefinitions).map(([id,s])=>`<button data-state="${id}" aria-pressed="${id==='normal'}">${s.label}</button>`).join('')}</div><label class="intensity" for="intensity">효과 강도 <input id="intensity" type="range" min="0" max="100" value="65"><output id="intensity-value">65%</output></label><p class="state-note">색과 크기 변화는 시각 효과 예시입니다.<br>실제 병변의 형태·정도를 재현하지 않습니다.</p></section></aside>
</div>
<footer><span><i></i> 형태를 탐색하고, 지식을 연결하세요.</span><span><a href="./CREDITS.html" target="_blank" rel="noopener noreferrer">3D 출처·라이선스 ↗</a><b>VOL. 01</b></span></footer></main>
<dialog id="link-dialog"><button id="dialog-close" aria-label="닫기">×</button><span class="eyebrow">RELATED KNOWLEDGE</span><h2 id="link-title"></h2><p id="link-detail"></p><p class="dialog-note">현재는 독립 프로토타입입니다. 앱 통합 시 이 항목을 기존 지식 문서로 연결합니다.</p><button id="dialog-ok">도감으로 돌아가기</button></dialog>`;
let scene;let repository=new ModelRepository();let requestId=0;let contextEnabled=false;const hasAnatomicalContext=id=>!detailMode&&(isUrinaryOrgan(id)||contextEnabled)&&!!contextGroupFor(id);
const journeyButton=document.createElement('button');journeyButton.id='open-journey';journeyButton.disabled=true;journeyButton.textContent='내부 탐험';journeyButton.title='1인칭으로 내부 탐험';journeyButton.style.cssText='font-size:11px;padding:0 10px;white-space:nowrap';$('.view-controls').append(journeyButton);
let journeyOpen=false;
journeyButton.onclick=async()=>{if(journeyOpen||!scene)return;journeyOpen=true;journeyButton.disabled=true;scene.freezeCameraMotion();scene.setSuspended(true);try{const {openJourney}=await import('./journey/viewer.js');await openJourney({organ:view,partId:scene.inspection.part||'',onAtlas:showJourneyLocation,onClose:()=>{journeyOpen=false;journeyButton.disabled=false;if(!scene.disposed)scene.setSuspended(false);journeyButton.focus({preventScroll:true});}});}catch(error){journeyOpen=false;journeyButton.disabled=false;scene.setSuspended(false);journeyButton.textContent='탐험 다시 열기';console.error(error);}};
function render(){applyPanelTab();if($('#structure-tools'))$('#structure-tools').hidden=true;const o=catalogEntryFor(selected);const notes=o.members.map(id=>anatomy[id]);const landmarks=[...new Set(notes.flatMap(note=>note.landmarks))];const references=[...new Map(notes.map(note=>[note.reference,note])).values()];document.documentElement.style.setProperty('--selected',o.color);document.querySelectorAll('[data-organ]').forEach(b=>b.setAttribute('aria-pressed',b.dataset.organ===o.id&&view!=='body'));$('#card-content').innerHTML=`<span class="card-system">${o.system}</span><h2>${o.name}<span>${o.english}</span></h2><p class="description">${o.description}</p><div class="location"><span>위치</span>${o.position}</div><div class="related-heading">연결된 지식 <span>${String(o.links.length).padStart(2,'0')}</span></div><div class="related">${o.links.map(([type,label,key,organId])=>`<button data-link="${key}" data-link-organ="${organId}"><small>${type}</small><span>${label}</span><span>↗</span></button>`).join('')}</div><details class="anatomy-notes"><summary>해부 구조 살펴보기</summary><ul>${landmarks.map(l=>`<li>${l}</li>`).join('')}</ul>${references.map(note=>`<a href="${note.reference}" target="_blank" rel="noopener noreferrer">${note.source} ↗</a>`).join('')}<p>좌우는 인체 기준입니다. 아래 세부 구조 도구에서 내부를 살펴볼 수 있습니다.</p></details>`;
 $('#scene-system').textContent=view==='body'?'BODY OVERVIEW':o.system;$('#specimen-name').textContent=view==='body'?'Human Body':o.english;$('#view-tag').textContent=view==='body'?'남성 기준 · 시스템 필터로 내부를 살펴보세요':`${o.name} · ${['uterus','ovaries','fallopian-tubes'].includes(o.id)?'여성 자료 · ':''}단독 보기`;$('#body span').textContent=(view==='body'||detailMode==='whole-source-body')?'장기 단독보기':'전체 보기';$('#card-content').hidden=view==='body';$('.state-section').hidden=view==='body';syncState();$('#panel').classList.toggle('closed',!panelOpen);$('#info').hidden=panelOpen;$('#panel').classList.remove('enter');void $('#panel').offsetWidth;$('#panel').classList.add('enter');renderInspection();renderPathology();
}
function syncState(){document.querySelectorAll('[data-state]').forEach(b=>b.setAttribute('aria-pressed',b.dataset.state===states[selected].effect));$('#intensity').value=states[selected].intensity*100;$('#intensity').disabled=states[selected].effect==='normal';$('#intensity-value').textContent=Math.round(states[selected].intensity*100)+'%';scene?.setState(states[selected])}
function select(id){expandSheet(false);lastSingleOrgan=id;detailMode='';contextEnabled=false;window.dispatchEvent(new CustomEvent('atlas:select',{detail:{organId:id}}));selected=id;view=id;panelOpen=true;render();return showView(id)}
async function showJourneyLocation(location){
 panelTab='structure';
 let ids=location.parts||[location.part];
 if(location.whole){
  browseMode.value='system';fillBrowseValues();browseValue.value='cardiovascular';
  await enterBodyBrowse();
  ids=scene.getParts({scopeOnly:true}).filter(p=>p.detail?.sourcePartId===location.source).map(p=>p.id);
 }else if(!await select(location.organ))return;
 const present=new Set(scene.getParts({scopeOnly:true}).map(p=>p.id));
 const selectedParts=ids.filter(id=>present.has(id));if(!selectedParts.length)return;
 applySelectionState({selectedParts},{record:true});scene.focusPart(true,true);
 renderInspection();syncPresentationControls();
}
async function initialize(){try{$('#fallback').hidden=false;$('#fallback').textContent='해부 모델을 준비하고 있어요…';const initialId=selected,initial=hasAnatomicalContext(initialId)?await repository.getAnatomicalContext(initialId):await repository.get(initialId);const models={[initialId]:initial};$('#fallback').hidden=true;scene=new AtlasScene($('#viewport'),{models,onSelect:(id,partId,interaction={})=>{if(view==='body'||!partId){select(id);return;}panelOpen=true;panelTab='structure';const controller=getDetailController(scene.models[scene.active]);controller?.selectPart?.(partId);scene.dirty=true;selectSegment(partId,{additive:multiSelect||interaction.additive});render();syncPresentationControls();window.dispatchEvent(new CustomEvent('atlas:structure-select',{detail:{organId:id,partId,selectedParts:[...currentSelectionState().selectedParts]}}));},onHover:(id,label)=>{$('#hover-label').hidden=!id;$('#hover-label').textContent=label||organs.find(o=>o.id===id)?.english||''},onMotionStep:step=>{if(step&&!scene.inspection.part&&(scene.motionPlaying||scene.motionTime>0))document.querySelector('#selected-english').textContent=step}});scene.indications.setEnabled($('#indication-toggle').checked)}catch(e){$('#fallback').hidden=false;$('#fallback').textContent='해부 모델을 불러오지 못했습니다. 새로고침해 주세요. 장기 정보는 아래 메뉴로 볼 수 있어요.';console.error(e);document.querySelectorAll('.view-controls button:not(#info)').forEach(b=>b.disabled=true)}
await showView(view);journeyButton.disabled=!scene||!!scene.disposed;syncState();const initialScenario=new URLSearchParams(location.search).get('scenario');if(scene&&pathology[view]?.some(p=>p.id===initialScenario)){scene.setPathology({id:initialScenario,intensity:.65});panelTab='pathology';applyPanelTab();renderPathology();if(compactScreen.matches)expandSheet(true);}window.parent.postMessage({type:'atlas:ready'},location.origin);}
initialize();
$('.organ-nav').addEventListener('click',e=>{const b=e.target.closest('[data-organ]');if(b){select(b.dataset.organ);setOrganMenu(false);$('#organ-picker-toggle').focus()}});$('#body').onclick=()=>{if(detailMode==='whole-source-body'){select(lastSingleOrgan);}else enterBodyBrowse();};$('#close').onclick=()=>{panelOpen=false;render();$('#info').focus()};$('#info').onclick=()=>{panelOpen=true;render();$('#close').focus()};$('#reset').onclick=()=>scene?.reset();$('#zoom-in').onclick=()=>scene?.zoom(.85);$('#zoom-out').onclick=()=>scene?.zoom(1.15);
$('.states').onclick=e=>{const b=e.target.closest('[data-state]');if(b&&validateState(selected,b.dataset.state)){states[selected].effect=b.dataset.state;syncState()}};$('#intensity').oninput=e=>{states[selected].intensity=Number(e.target.value)/100;syncState()};$('#card-content').onclick=e=>{const b=e.target.closest('[data-link]');if(!b)return;const o=organs.find(o=>o.id===b.dataset.linkOrgan),link=o.links.find(l=>l[2]===b.dataset.link);const proceed=window.dispatchEvent(new CustomEvent('atlas:navigate',{cancelable:true,detail:{organId:o.id,kind:link[0],label:link[1],contentKey:link[2]}}));if(!proceed)return;$('#link-title').textContent=link[1];$('#link-detail').textContent=`${o.name} → ${link[0]} → ${link[1]}`;$('#link-dialog').showModal()};$('#dialog-close').onclick=$('#dialog-ok').onclick=()=>$('#link-dialog').close();render();
document.querySelectorAll('[data-angle]').forEach(b=>b.onclick=()=>scene?.setAngle(b.dataset.angle));


window.addEventListener('atlas:set-state',e=>{const {organId,effect,intensity=.65}=e.detail||{};if(!validateState(organId,effect)||!Number.isFinite(intensity))return;states[organId]={effect,intensity:Math.min(1,Math.max(0,intensity))};if(selected===organId)syncState()});

async function showView(id,{quality=repository.quality,restore=null,bodyScope}={}){
 if(!scene)return false;
 const token=++requestId,requestedDetail=detailMode,context=hasAnatomicalContext(id)?contextGroupFor(id):null;
 const requestRepository=quality===repository.quality?repository:new ModelRepository({quality});
 const release=requestRepository.beginRequest(id,{context:!!context,detail:!!requestedDetail});
 const host=$('#viewport'),canvas=host.querySelector('canvas');delete host.dataset.model;canvas.hidden=true;$('#fallback').hidden=false;$('#fallback').textContent='선택한 해부 모델을 불러오고 있어요…';
 try{
  const model=requestedDetail?await buildDetailModel(id,requestedDetail,{bodyScope}):context?await requestRepository.getAnatomicalContext(id):await requestRepository.get(id,(n,total)=>{if(token===requestId)$('#fallback').textContent='전신 모델 준비 · '+n+' / '+total});
  if(id==='eyes'&&!requestedDetail&&(restore?restore.presentation.side!=='L':scene.pathologyStates[id]?.side==='R'))await requestRepository.ensureEyeSide(restore?restore.presentation.side:'R');
  if(token!==requestId){if(model!==scene.models[scene.active])disposeDetailModel(model);return false;}
  const previousRepository=repository;repository=requestRepository;
  scene.replaceModel(id,model);scene.setView(id);if(!restore){selectionHistory.reset();scene.normalComparison=false;}
  for(const [key,old]of Object.entries(scene.models))if(key!==id){scene.scene.remove(old);disposeDetailModel(old);delete scene.models[key]}
  repository.releaseInactive(id,model);if(previousRepository!==repository)previousRepository.dispose();
  if(context||requestedDetail)scene.baseSide='';scene.setOverviewFilter('');syncState();
  host.dataset.model=id;host.dataset.context=context?context.id:'single';if(context)$('#view-tag').textContent=context.label;
  if(scene.baseSide)scene.baseSide=scene.pathologyStates[id]?.side||scene.baseSide;
  scene.inspect(bodyScope?{overviewScope:bodyScope}:{});
  if(scene.baseSide&&!restore)scene.focusPart(true,true);
  if(restore){
   scene.baseSide=restore.presentation.side||'';scene.inspect(restore.inspection);
   if(restore.presentation.explode){scene.setExplode(restore.presentation.explode);scene.explodeAmount=restore.presentation.explode;}
   scene.freezeCameraMotion();scene.camera.position.fromArray(restore.camera.position);scene.controls.target.fromArray(restore.camera.target);scene.controls.update();scene.focusTransition=null;scene.focused=restore.focused;scene.progress=1;scene.dirty=true;
  }
  canvas.hidden=false;$('#fallback').hidden=true;$('#model-quality').value=repository.quality;
  syncPresentationControls();renderInspection();renderPathology();return true;
 }catch(error){
  if(token!==requestId)return false;
  $('#fallback').hidden=false;
  if(restore){canvas.hidden=false;host.dataset.model=id;host.dataset.context=scene.models[scene.active]?.userData.context||'single';$('#model-quality').value=repository.quality;}
  $('#fallback').textContent='모델을 불러오지 못했어요. 다시 시도하세요.';const retry=document.createElement('button');retry.textContent='다시 시도';retry.onclick=()=>showView(id,{quality,restore,bodyScope});$('#fallback').append(retry);return false;
 }finally{release();if(requestRepository!==repository)requestRepository.dispose();}
}
// Navigation groups do not change anatomical membership or disease mappings.
for(const [title,ids] of organGroups){const section=document.createElement('section');section.className='organ-group';section.setAttribute('aria-label',title);const heading=document.createElement('h3');heading.textContent=title;const items=document.createElement('div');items.className='organ-group-items';for(const id of ids){const button=$('#organ-list [data-organ="'+id+'"]');if(button)items.append(button)}section.append(heading,items);$('#organ-list').append(section);}
function filterCatalog(){const text=$('#organ-search').value.trim().toLowerCase();let count=0;document.querySelectorAll('[data-organ]').forEach(b=>{const o=catalogEntryFor(b.dataset.organ);const visible=matchesCatalogEntry(o,text);b.hidden=!visible;if(visible)count++});$('#no-results').hidden=count>0;document.querySelectorAll('.organ-group').forEach(group=>group.hidden=![...group.querySelectorAll('[data-organ]')].some(button=>!button.hidden));}
function setOrganMenu(open){$('#organ-menu').hidden=!open;$('#organ-picker-toggle').setAttribute('aria-expanded',String(open));}
$('#organ-picker-toggle').onclick=()=>{filterCatalog();setOrganMenu($('#organ-menu').hidden)};
$('#organ-search').addEventListener('input',()=>{filterCatalog();setOrganMenu(true)});
$('.organ-nav').addEventListener('keydown',e=>{if(e.key==='Escape'){setOrganMenu(false);$('#organ-picker-toggle').focus()}});
document.addEventListener('pointerdown',e=>{if(!e.target.closest('.organ-nav'))setOrganMenu(false)});

function renderInspection(){const host=$('#structure-tools');if(!scene||$('#viewport').dataset.model!==view)return;host.hidden=false;displayGroup.querySelector('.inspection-row')?.remove();$('#settings-inspection')?.replaceChildren();const parts=scene.getParts({scopeOnly:true}).map(indexStructure);host.innerHTML='<details open class="structure-details"><summary>세부 구조 · '+parts.length+'개</summary><p class="coverage-note"></p><div class="structure-picker-row"><input id="part-search" type="search" placeholder="구조 찾기" aria-label="세부 구조 검색"><select id="part-picker" aria-label="구조 선택"><option value="">구조 선택</option></select><button id="restore-structures" aria-label="구조 표시 초기화" title="구조 표시 초기화">↺</button></div><p id="structure-identity" class="slice-note"></p><div class="inspection-row"><select id="part-side" aria-label="좌우 구조"><option value="">양쪽</option><option value="L">좌측 표기</option><option value="R">우측 표기</option></select></div><select id="vessel-route" aria-label="구조 경로"><option value="">모든 경로</option></select><label class="slice-toggle">절개하여 내부 보기 <input type="checkbox" id="slice-toggle"></label><div id="slice-plane" class="selection-pill slice-plane-pill" role="radiogroup" aria-label="해부학적 절개 방향"><label><input type="radio" name="slice-plane" value="axial"><span>Axial</span></label><label><input type="radio" name="slice-plane" value="coronal"><span>Coronal</span></label><label><input type="radio" name="slice-plane" value="sagittal"><span>Sagittal</span></label></div><label class="slice-toggle" id="slice-reverse-label">반대쪽 남기기 <input type="checkbox" id="slice-reverse"></label><input id="slice-position" type="range" min="0" max="100" value="50" aria-label="절개 위치"><p class="slice-note">폐쇄된 표면의 실제 절단 윤곽만 채웁니다. 열린 관·혈관은 내부 조직을 추정하지 않습니다.</p><a href="./ANATOMY_AUDIT.html" target="_blank" rel="noopener">전체 검수표 · 포함/누락 구조 ↗</a></details>';
 host.querySelector('.coverage-note').textContent=detailMode?scene.models[scene.active].userData.detail.notice:view==='body'?'남성 기준 조합. 혈관을 함께 배치하며 심장 항목과 같은 이름의 혈관은 중복 제거했습니다. 서로 다른 출처의 접합은 검토 중입니다.':coverage[view];
 if(!detailMode&&contextGroupFor(view)){const context=contextGroupFor(view);if(!isUrinaryOrgan(view)){const label=document.createElement('label');label.className='slice-toggle';const toggle=document.createElement('input');toggle.type='checkbox';toggle.id=context.controlId;toggle.checked=contextEnabled;label.append(toggle,document.createTextNode(context.label));host.querySelector('.coverage-note').before(label);toggle.onchange=()=>{contextEnabled=toggle.checked;render();showView(view)};}if(hasAnatomicalContext(view))host.querySelector('.coverage-note').textContent=context.description;}
 const organPicker=document.createElement('select');organPicker.id='inspection-organ';organPicker.setAttribute('aria-label','조합 내 장기 강조');organPicker.add(new Option('모든 장기',''));const members=hasAnatomicalContext(view)?contextGroupFor(view).members:view==='body'?[...new Set(parts.map(p=>p.organId))]:[];members.forEach(id=>organPicker.add(new Option(organs.find(o=>o.id===id).name,id)));organPicker.hidden=!members.length;host.querySelector('.coverage-note').after(organPicker);
 if(detailMode){for(const ref of scene.models[scene.active].userData.detail.references){const a=document.createElement('a');a.href=ref;a.target='_blank';a.rel='noopener noreferrer';a.textContent='상세 구조 근거 · '+new URL(ref).hostname+' ↗';host.querySelector('.coverage-note').after(a);}}const picker=$('#part-picker');const fill=()=>{const previous=picker.value;picker.replaceChildren(new Option('구조 선택',''));const text=$('#part-search').value.toLowerCase();parts.filter(p=>matchesStructure(p,text)||selectionEnglishName(p).toLowerCase().includes(text)).forEach(p=>picker.add(new Option(selectionEnglishName(p),p.id)));if(previous&&!([...picker.options].some(o=>o.value===previous))){const current=parts.find(p=>p.id===previous);if(current){const option=new Option(selectionEnglishName(current),previous);option.hidden=true;picker.add(option)}}picker.value=previous;};fill();
 if(['vasculature','heart','body'].includes(view)){const legend=document.createElement('p');legend.className='slice-note';legend.textContent='혈관 색: 체순환 동맥은 빨강, 정맥은 파랑 계열입니다. 폐순환은 산소화 방향에 따라 반대로 표시합니다.';host.querySelector('.coverage-note').after(legend);}
 const route=$('#vessel-route');const groups=availableRoutes(parts);route.hidden=!groups.length;groups.forEach(({label,pattern,count})=>route.add(new Option(label+' · '+count+'개',pattern)));
 
 const identity=()=>{const record=(view==='body'||hasAnatomicalContext(view))?findStructureIdentities(picker.value)[0]:getStructureIdentity(view,picker.value);$('#structure-identity').textContent=structureIdentityText(picker.value,record,scene.getParts().find(p=>p.id===picker.value)?.detail);};const apply=()=>{scene.freezeCameraMotion();const selectedPart=organPicker.value||route.value||$('#part-side').value?'':picker.value;scene.inspect({organ:organPicker.value,part:selectedPart,parts:selectedPart?[selectedPart]:[],mode:(organPicker.value||selectedPart||route.value||$('#part-side').value)?selectionBehavior:'all',side:$('#part-side').value,route:route.value,slice:$('#slice-toggle').checked,slicePlane:document.querySelector('input[name=slice-plane]:checked')?.value||'coronal',sliceReverse:$('#slice-reverse').checked,cut:Number($('#slice-position').value),relatedParts:[],relationStageParts:[],relationId:'',relationStage:0});identity();syncPresentationControls();};
 organPicker.onchange=()=>{picker.value='';route.value='';$('#part-side').value='';apply();};picker.onchange=()=>{organPicker.value='';route.value='';$('#part-side').value='';getDetailController(scene.models[scene.active])?.selectPart?.(picker.value);scene.dirty=true;selectSegment(picker.value);identity();renderRelationNavigator(host,parts);syncPresentationControls()};$('#part-search').oninput=()=>{fill()};for(const id of ['part-side','slice-toggle','slice-plane','slice-reverse','slice-position'])$('#'+id).oninput=apply;route.onchange=()=>{picker.value='';organPicker.value='';$('#part-side').value='';apply();};$('#restore-structures').onclick=()=>{scene.freezeCameraMotion();scene.inspect({part:'',parts:[],hiddenParts:[],fadedParts:[],organ:'',mode:'all',route:'',slice:false,sliceReverse:false,cut:50,side:'',relatedParts:[],relationStageParts:[],relationId:'',relationStage:0});selectionHistory.reset();renderInspection();syncPresentationControls()};
 const paired=!!scene.baseSide||(!hasAnatomicalContext(view)&&!detailMode&&['eyes','ovaries','knees','adrenals','testes'].includes(view));
 const sideFilter=$('#part-side'),availableSides=new Set(parts.map(p=>sourceLaterality(p.id,p.detail)).filter(Boolean));
 sideFilter.closest('.inspection-row').hidden=paired||!availableSides.size;
 for(const option of sideFilter.options)option.disabled=!!option.value&&!availableSides.has(option.value);
 const q=scene.inspection;organPicker.value=q.organ||'';picker.value=q.part;$('#part-side').value=q.side;route.value=q.route;$('#slice-toggle').checked=q.slice;$('#slice-reverse').checked=!!q.sliceReverse;document.querySelectorAll('input[name=slice-plane]').forEach(input=>input.checked=input.value===(q.slicePlane||'coronal'));$('#slice-position').value=q.cut;identity();
 const container=host.querySelector('.structure-details'),row=host.querySelector('.structure-picker-row');const advanced=document.createElement('details');advanced.className='structure-advanced';const summary=document.createElement('summary');summary.textContent='표시·절개 설정';advanced.append(summary);for(const child of [...container.children]){if(child!==row&&child.tagName!=='SUMMARY')advanced.append(child)}container.querySelector(':scope > summary').hidden=true;container.prepend(row);container.append(advanced);moveInspectionSettings(host);if(scene.models[scene.active]?.userData.detail?.imaging){for(const node of [$('#slice-toggle')?.closest('label'),$('#slice-plane'),$('#slice-reverse-label'),$('#slice-position')])if(node)node.hidden=true;}renderRelationNavigator(host,parts);if(scene.models[scene.active]?.userData.detail?.motionSequence){const button=document.createElement('button');button.id='detail-motion-toggle';const update=()=>{button.textContent=scene.motionPlaying?'경로 순서 일시정지':'경로 순서 재생';button.setAttribute('aria-pressed',String(scene.motionPlaying))};update();button.onclick=()=>{scene.setMotion(!scene.motionPlaying);update()};const note=document.createElement('small');note.textContent='연결 순서 표시 · 실제 이동 시간 아님';document.querySelector('#settings-inspection').append(button,note);}
}

function renderRelationNavigator(host,parts){
 host.querySelector('#anatomy-relations')?.remove();
 const routes=relatedRoutes(scene.inspection.part,parts);if(!routes.length)return;
 const section=document.createElement('section');section.id='anatomy-relations';section.setAttribute('aria-label','선택 구조의 해부학적 학습 경로');
 const heading=document.createElement('div');heading.className='relation-heading';heading.innerHTML='<strong>Guided anatomy</strong><small>검수된 연결</small>';
 const tabs=document.createElement('div');tabs.className='relation-tabs';tabs.setAttribute('role','group');tabs.setAttribute('aria-label','학습 경로 선택');
 const activate=(route,index)=>{const guide=guidedRouteById(route.id,parts),chapter=guide?.chapters[index];if(!guide||!chapter)return;scene.freezeCameraMotion();const payload=guidedInspectionForChapter(guide,chapter,{mode:selectionBehavior});payload.parts=[...chapter.structureIds];if(chapter.structureIds.includes(scene.inspection.part))payload.part=scene.inspection.part;scene.inspect(payload);renderInspection();syncPresentationControls();};
 for(const route of routes){const button=document.createElement('button');button.textContent=route.title;button.setAttribute('aria-pressed',String(scene.inspection.relationId===route.id));button.onclick=()=>activate(route,route.stageIndex);tabs.append(button)}
 section.append(heading,tabs);
 const active=scene.inspection.relationId&&relationById(scene.inspection.relationId,parts);
 if(active){
  const guide=guidedRouteById(active.id,parts),index=Math.min(active.stages.length-1,Math.max(0,Number(scene.inspection.relationStage)||0)),current=active.stages[index],chapter=guide?.chapters[index];
  const meta=document.createElement('div');meta.className='relation-meta';meta.innerHTML='<span>GUIDED · '+active.kindLabel+'</span><b>'+active.title+'</b><button type="button" class="relation-replay" aria-label="경로 처음부터">↺</button><button type="button" class="relation-close" aria-label="관계 경로 닫기">×</button>';meta.querySelector('.relation-replay').onclick=()=>activate(active,0);meta.querySelector('.relation-close').onclick=()=>{selectSegment(scene.inspection.part,{additive:false});renderInspection();syncPresentationControls()};section.append(meta);
  const progress=document.createElement('div');progress.className='guided-progress';progress.setAttribute('aria-label',`${index+1} / ${active.stages.length}`);active.stages.forEach((stage,stageIndex)=>{const marker=document.createElement('button');marker.type='button';marker.title=stage.label;marker.setAttribute('aria-label',`${stageIndex+1}. ${stage.label}`);marker.setAttribute('aria-current',String(stageIndex===index));marker.classList.toggle('is-complete',stageIndex<index);marker.onclick=()=>activate(active,stageIndex);progress.append(marker)});section.append(progress);
  if(Number.isInteger(active.parallelFrom)&&active.parallelFrom>=0&&active.parallelFrom<active.stages.length-1){const originIndex=active.parallelFrom,origin=active.stages[originIndex],brancher=document.createElement('div'),originButton=document.createElement('button'),branches=document.createElement('div');brancher.className='relation-brancher';originButton.className='relation-origin';originButton.setAttribute('aria-pressed',String(index===originIndex));originButton.innerHTML='<small>공통 기점</small><strong>'+origin.label+'</strong>';originButton.onclick=()=>activate(active,originIndex);branches.className='relation-branches';branches.setAttribute('role','group');branches.setAttribute('aria-label',origin.label+'의 병렬 분지');active.stages.slice(originIndex+1).forEach((stage,offset)=>{const stageIndex=originIndex+offset+1,button=document.createElement('button');button.setAttribute('aria-pressed',String(index===stageIndex));button.innerHTML='<small>분지</small><strong>'+stage.label+'</strong>';button.onclick=()=>activate(active,stageIndex);branches.append(button)});brancher.append(originButton,branches);section.append(brancher)}else{const stepper=document.createElement('div');stepper.className='relation-stepper';const previous=document.createElement('button'),next=document.createElement('button'),label=document.createElement('div');previous.textContent='←';next.textContent='→';previous.disabled=index===0;next.disabled=index===active.stages.length-1;previous.setAttribute('aria-label','이전 구조');next.setAttribute('aria-label','다음 구조');label.innerHTML='<small>'+(index+1)+' / '+active.stages.length+'</small><strong>'+current.label+'</strong>';previous.onclick=()=>activate(active,index-1);next.onclick=()=>activate(active,index+1);stepper.append(previous,label,next);section.append(stepper)}
  const note=document.createElement('p');note.textContent=(chapter?.role==='parallel-branch'?'같은 기점에서 갈라지는 병렬 분지입니다. ':'')+active.note;const source=document.createElement('a');source.href=active.source;source.target='_blank';source.rel='noopener noreferrer';source.textContent='해부 근거 ↗';section.append(note,source);
 }
 host.querySelector('#structure-identity').after(section);
}

async function ensureSide(side){
 if(view!=='eyes')return true;
 const token=requestId;
 try{await repository.ensureEyeSide(side);if(token===requestId)$('#fallback').hidden=true;}
 catch{
  if(token===requestId){$('#single-side').value=scene.baseSide;$('#fallback').hidden=false;$('#fallback').textContent='반대쪽 눈을 불러오지 못했어요. 다시 선택해 주세요.';}
  return false;
 }
 return token===requestId;
}
function supportsPathology(){
 if(detailMode)return false;
 if(view==='body')return true;
 const members=hasAnatomicalContext(view)?contextGroupFor(view).members:[view];
 return members.some(id=>pathology[id]?.length);
}
function renderPathology(){const host=$('#pathology-tools');if(!supportsPathology()){host.hidden=true;host.replaceChildren();return;}if(!scene||$('#viewport').dataset.model!==view){host.hidden=true;return;}const previousOrgan=host.querySelector('#scenario-organ')?.value;host.hidden=false;host.replaceChildren();const heading=document.createElement('h3');heading.textContent='정상과 병태생리';host.append(heading);const organSelect=document.createElement('select');organSelect.id='scenario-organ';organSelect.setAttribute('aria-label','시나리오 장기');const context=hasAnatomicalContext(view)?contextGroupFor(view):null;organs.filter(o=>!['thymus','tonsils'].includes(o.id)&&(context?context.members.includes(o.id):view!=='body'||o.overview!==false)).forEach(o=>organSelect.add(new Option(o.name,o.id)));organSelect.value=(context?.members.includes(previousOrgan)||view==='body'&&previousOrgan)?previousOrgan:view==='body'?selected:view;if(!organSelect.value)organSelect.value='heart';organSelect.hidden=view!=='body'&&!context;host.append(organSelect);
 const picker=document.createElement('select');picker.id='pathology-picker';picker.setAttribute('aria-label','병태생리 시나리오');
 const description=document.createElement('p');description.className='scenario-description';
 const stages=document.createElement('div');stages.id='pathology-stages';stages.className='selection-pill pathology-stage-pill';stages.setAttribute('role','radiogroup');stages.setAttribute('aria-label','병태 표현 단계');
 const stageCaveat=document.createElement('p');stageCaveat.className='pathology-stage-caveat';
 const intensity=document.createElement('input');intensity.type='range';intensity.min=0;intensity.max=100;intensity.id='pathology-intensity';intensity.setAttribute('aria-label','병태생리 표현 강도');
 const label=document.createElement('label');label.textContent='표현 강도 · 임상 중증도와 무관';label.append(intensity);host.append(picker,description,stages,stageCaveat,label);
 const references=document.createElement('p');references.id='scenario-references';references.className='slice-note';stageCaveat.after(references);const visual=document.createElement('div');description.after(visual);
 const scenarioFor=()=>pathology[organSelect.value]?.find(item=>item.id===picker.value);
 const selectedStageId=()=>stages.querySelector('input[name=pathology-stage]:checked')?.value||'';
 const resolvedScenario=()=>resolvePathologyStage(scenarioFor(),selectedStageId());
 const fillStages=(preferred='')=>{const scenario=scenarioFor();stages.replaceChildren();if(!scenario?.stages?.length){stages.hidden=true;stageCaveat.hidden=true;return null;}const active=pathologyStageById(scenario,preferred);for(const stage of scenario.stages){const item=document.createElement('label'),input=document.createElement('input'),text=document.createElement('span');input.type='radio';input.name='pathology-stage';input.value=stage.id;input.checked=stage.id===active.id;text.textContent=stage.label.split(' · ')[0];input.onchange=()=>{intensity.value=String(Math.round((stage.parameters.effectIntensity??.65)*100));apply()};item.append(input,text);stages.append(item)}stages.hidden=false;stageCaveat.hidden=false;stageCaveat.textContent=scenario.stageCaveat;return active;};
 const updateVisual=()=>renderPathologyVisual(visual,{id:picker.value,intensity:Number(intensity.value)/100,normal:scene.normalComparison,playing:scene.motionPlaying,speed:scene.motionSpeed,onLocate:()=>{const state=scene.pathologyStates[organSelect.value],scenario=scenarioFor();if(!scenario)return;scene.freezeCameraMotion();scene.inspect({part:state?.partId||'',parts:state?.partId?[state.partId]:[],organ:organSelect.value,route:scenario.target,side:state?.side||'',mode:'context',slice:false,relatedParts:[],relationStageParts:[],relationId:'',relationStage:0});renderInspection();syncPresentationControls();}});
 const showDescription=()=>{updateVisual();const scenario=resolvedScenario();description.textContent=scenario?.change||'기준 해부 구조를 표시합니다.';references.replaceChildren();for(const ref of scenario?.references||[]){let url;try{url=new URL(ref)}catch{continue}if(url.protocol!=='https:')continue;const link=document.createElement('a');link.href=url.href;link.target='_blank';link.rel='noopener noreferrer';link.textContent='병태 표현 근거 · '+url.hostname+' ↗';references.append(link,document.createElement('br'));}references.hidden=!references.childElementCount;};
const side=document.createElement('select');side.id='pathology-side';side.setAttribute('aria-label','병태 적용 측');const sideLabel=document.createElement('label');sideLabel.textContent='적용 측 · 인체 기준';sideLabel.append(side);host.append(sideLabel);const updateSides=()=>{const previous=side.value;const scenario=pathology[organSelect.value]?.find(p=>p.id===picker.value);const parts=scene.getParts().filter(p=>getStructureIdentity(organSelect.value,p.id)&&scenario&&new RegExp(scenario.target).test(p.id));const sides=new Set(parts.map(p=>sourceLaterality(p.id,p.detail)).filter(Boolean));
 if(scenario&&view==='eyes')for(const pack of renderPacks.organs.eyes||[])if(pack.names.some(name=>new RegExp(scenario.target).test(name)))sides.add(pack.side);
 side.replaceChildren(new Option('전체 대상',''));for(const [value,label] of [['L','좌측'],['R','우측']])if(sides.has(value))side.add(new Option(label,value));side.value=sides.has(previous)?previous:'';sideLabel.hidden=sides.size===0;side.disabled=sides.size===0;};
const local=document.createElement('select');local.id='pathology-local';local.setAttribute('aria-label','국소 병태 적용 부위');const localLabel=document.createElement('label');localLabel.textContent='국소 표시 · 해당 구조 안으로 범위 제한';localLabel.append(local);host.append(localLabel);const fillLocal=()=>{const previous=local.value,scenario=pathology[organSelect.value]?.find(p=>p.id===picker.value);local.replaceChildren(new Option('전체 대상 구조',''));scene.getParts().filter(p=>getStructureIdentity(organSelect.value,p.id)&&scenario&&new RegExp(scenario.target).test(p.id)&&(!side.value||sourceLaterality(p.id,p.detail)===side.value)).forEach(p=>local.add(new Option(p.label,p.id)));local.value=[...local.options].some(o=>o.value===previous)?previous:'';local.disabled=!scenario;};
 const compare=document.createElement('button');compare.id='compare-normal';compare.textContent=scene.normalComparison?'병태 상태로 돌아가기':'정상과 비교';compare.setAttribute('aria-pressed',String(scene.normalComparison));compare.onclick=()=>{scene.normalComparison=!scene.normalComparison;scene.dirty=true;scene.transitionUntil=performance.now()+500;renderPathology()};const motion=document.createElement('button');motion.id='motion-toggle';motion.textContent=scene.motionPlaying?'모션 일시정지':'모션 재생';motion.setAttribute('aria-pressed',String(scene.motionPlaying));motion.onclick=()=>{scene.setMotion(!scene.motionPlaying);renderPathology()};const speed=document.createElement('input');speed.type='range';speed.min=.25;speed.max=2;speed.step=.25;speed.value=scene.motionSpeed;speed.setAttribute('aria-label','모션 속도');speed.oninput=()=>{scene.setMotion(scene.motionPlaying,Number(speed.value));updateVisual()};host.append(compare,motion,speed);const note=document.createElement('p');note.className='slice-note';note.textContent='심장·폐는 수축/호흡 개념 모션, 나머지는 병변 강조 모션입니다. 실제 혈류·조직 역학을 계산하는 시뮬레이션은 아닙니다.';host.append(note);
 const targetBox=document.createElement('details');targetBox.id='pathology-targets';const targetSummary=document.createElement('summary'),targetPicker=document.createElement('select'),targetFocus=document.createElement('button');targetPicker.id='pathology-target-picker';targetPicker.setAttribute('aria-label','병태 적용 구조');targetFocus.id='pathology-target-focus';targetFocus.textContent='이 구조 선택';targetBox.append(targetSummary,targetPicker,targetFocus);host.append(targetBox);const refreshTargets=()=>{const previous=targetPicker.value;const candidates=compilePathologyStates(scene.pathologyStates,scene.normalComparison);const parts=scene.getParts({scopeOnly:true}).filter(p=>resolvePathologyTarget(p.id,candidates)?.organId===organSelect.value);targetSummary.textContent='현재 적용 구조 · '+parts.length+'개';targetPicker.replaceChildren();parts.forEach(p=>targetPicker.add(new Option(p.label,p.id)));if(parts.some(p=>p.id===previous))targetPicker.value=previous;targetPicker.disabled=!parts.length;targetFocus.disabled=!parts.length;};targetFocus.onclick=()=>{if(!targetPicker.value)return;const targetSide=sourceLaterality(targetPicker.value);if(scene.baseSide&&targetSide&&targetSide!==scene.baseSide){selectionHistory.reset();scene.setSide(targetSide);}else scene.freezeCameraMotion();scene.inspect({organ:'',part:targetPicker.value,parts:[targetPicker.value],mode:'context',side:'',route:'',slice:false,relatedParts:[],relationStageParts:[],relationId:'',relationStage:0});renderInspection();syncPresentationControls();};
 const fill=()=>{const id=organSelect.value,available=!!pathology[id]?.length;picker.disabled=!available;intensity.disabled=!available;compare.disabled=!available;motion.disabled=!available;if(!available)note.textContent='이 장기의 병태·모션 시나리오는 아직 구현하지 않았습니다.';picker.replaceChildren(new Option('정상',''));pathology[id]?.forEach(item=>picker.add(new Option(item.label,item.id)));const state=scene.pathologyStates[id]||{id:'',intensity:.65};picker.value=state.id||'';const stage=fillStages(state.stageId);intensity.value=Math.round((state.stageId?state.intensity:stage?.parameters.effectIntensity??state.intensity)*100);updateSides();side.value=[...side.options].some(option=>option.value===state.side)?state.side:'';fillLocal();local.value=[...local.options].some(option=>option.value===state.partId)?state.partId:'';showDescription();refreshTargets();};
 const apply=()=>{
  if(scene.normalComparison){scene.normalComparison=false;compare.textContent='정상과 비교';compare.setAttribute('aria-pressed','false');}
  const targetSide=sourceLaterality(local.value)||side.value;
  const changeSide=!!(scene.baseSide&&targetSide&&scene.baseSide!==targetSide);
  if(changeSide){selectionHistory.reset();scene.setSide(targetSide);}
  else scene.freezeCameraMotion();
  const active=scene.inspection;
  const hideConflict=picker.value&&(active.mode==='isolate'||active.hiddenParts?.length);
  if(hideConflict){selectionHistory.reset();scene.inspect({part:'',parts:[],side:'',organ:'',route:'',mode:'all',hiddenParts:[],fadedParts:[],relatedParts:[],relationStageParts:[],relationId:'',relationStage:0});}
  scene.setPathology({organId:organSelect.value,id:picker.value,stageId:selectedStageId(),side:side.value,partId:local.value,intensity:Number(intensity.value)/100});
  if(changeSide||hideConflict){renderInspection();syncPresentationControls();}
  showDescription();refreshTargets();
 };
 organSelect.onchange=fill;picker.onchange=()=>{updateSides();fillLocal();const stage=fillStages();if(stage)intensity.value=String(Math.round((stage.parameters.effectIntensity??.65)*100));apply();};side.onchange=async()=>{const requested=side.value;if(!await ensureSide(requested||scene.baseSide)||!side.isConnected||side.value!==requested)return;fillLocal();apply()};local.onchange=()=>{apply();if(local.value){scene.inspect({organ:'',part:local.value,parts:[local.value],mode:'context',side:'',route:'',slice:false,relatedParts:[],relationStageParts:[],relationId:'',relationStage:0});renderInspection();syncPresentationControls();}};intensity.oninput=apply;fill();
}

function exportView(){if(!scene||$("#viewport").dataset.model!==view)return null;const parts=scene.getParts(),selection=currentSelectionState(),selectedPart=parts.find(p=>p.id===scene.inspection.part);const detailExport=detailExportMetadata(scene.models[scene.active]?.userData.detail),controller=getDetailController(scene.models[scene.active]);const memberIds=hasAnatomicalContext(view)?contextGroupFor(view).members:[...new Set(parts.map(p=>p.organId))];const references=detailExport?detailExport.modelReferences:memberIds.flatMap(organId=>repository.assetsFor(organId).map(renderingAsset=>referenceWithRevision({organId,...structuredClone(modelSources[organId]),renderingAsset})));return {modelReferences:references,selectedDetailStructure:selectedPart?.detail||null,selectedStructure:selectedPart?structuredClone(getStructureIdentity(selectedPart.organId,selectedPart.id)):null,detailModel:structuredClone(scene.models[scene.active]?.userData.detail||null),imaging:controller?.getImagingState?.()||null,schemaVersion:1,organId:view,context:hasAnatomicalContext(view)?contextGroupFor(view).id:null,modelRevision:detailExport?detailExport.modelRevision:assetRevisionId(references,view==='body'?'hra-united-male-v1.10':view),selectedPartId:scene.inspection.part||null,selectedPartIds:[...selection.selectedParts],scenarioStates:structuredClone(scene.pathologyStates),presentation:{explodeLayout:scene.models[scene.active]?.userData.detail?.explodeLayout||'radial-assemblies-v2',quality:detailExport?.quality||repository.quality,side:scene.baseSide||null,explode:scene.explodeTarget||0},inspection:{...scene.inspection},camera:{position:scene.camera.position.toArray(),target:scene.controls.target.toArray()},motion:{playing:scene.motionPlaying,speed:scene.motionSpeed,timeSeconds:scene.motionTime}};}
async function restoreWholeBodyView(saved){
 if(saved?.schemaVersion!==1||saved.organId!=='skeleton'||saved.detailModel?.id!=='whole-source-body')throw Error('Unsupported saved whole-body view');
 const pose=saved.camera;
 if(!pose||![pose.position,pose.target].every(v=>Array.isArray(v)&&v.length===3&&v.every(n=>Number.isFinite(n)&&Math.abs(n)<100)))throw Error('Invalid saved camera');
 selected=view='skeleton';detailMode='whole-source-body';panelOpen=true;panelTab='structure';render();await showView('skeleton',{bodyScope:saved.inspection?.overviewScope});
 const model=scene.models[scene.active],controller=getDetailController(model);if(!controller)throw Error('Whole-body model unavailable');
 await controller.restore({layers:saved.detailModel.layerState,fasciaVisible:saved.detailModel.fasciaVisible});
 if(scene.models[scene.active]!==model)throw Error('View changed during restoration');
 const revision=detailExportMetadata(model.userData.detail).modelRevision;
 if(revision!==saved.modelRevision)throw Error('Saved model revision differs from current source assets');
 if(saved.selectedPartId&&!scene.getParts().some(p=>p.id===saved.selectedPartId))throw Error('Saved structure is not available');
 scene.inspect({...saved.inspection,part:saved.selectedPartId||''});
 if(saved.presentation?.explode)scene.setExplode(saved.presentation.explode);
 scene.focusTransition=null;scene.camera.position.fromArray(pose.position);scene.controls.target.fromArray(pose.target);scene.controls.update();scene.dirty=true;
 renderInspection();syncPresentationControls();return exportView();
}
window.organAtlas={configureDataProvider,getStructureIdentity,findStructureIdentities,exportView,restoreWholeBodyView,saveView:()=>saveAtlasView(exportView())};

const compactScreen=matchMedia('(max-width:800px)');
function expandSheet(expanded){
 const panel=$('#panel');panel.classList.toggle('sheet-expanded',expanded);
 const toggle=$('#sheet-toggle');
 toggle.setAttribute('aria-expanded',String(expanded));
 toggle.setAttribute('aria-label',expanded?'패널 접기':'패널 펼치기');
 for(const content of panel.querySelectorAll('#card-content,#structure-tools,#pathology-tools,.state-section'))content.inert=compactScreen.matches&&!expanded;
 if(!expanded)panel.scrollTop=0;
}
const sheetToggle=document.createElement('button');sheetToggle.id='sheet-toggle';sheetToggle.type='button';sheetToggle.innerHTML='<svg viewBox="0 0 24 24" width="19" height="19" aria-hidden="true"><path d="M5 15l7-7 7 7" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>';
$('.panel-tabs').append(sheetToggle);
sheetToggle.onclick=()=>expandSheet(!$('#panel').classList.contains('sheet-expanded'));
compactScreen.addEventListener('change',()=>expandSheet(false));
expandSheet(false);
function applyPanelTab(){const tab=view==='body'&&panelTab==='info'?'structure':panelTab;$('#panel').dataset.tab=tab;document.querySelectorAll('[data-panel-tab]').forEach(b=>b.setAttribute('aria-selected',String(b.dataset.panelTab===tab)));}
document.querySelector('.panel-tabs').onclick=e=>{const b=e.target.closest('[data-panel-tab]');if(b){const active=b.dataset.panelTab===panelTab;panelTab=b.dataset.panelTab;applyPanelTab();$('#panel').scrollTop=0;if(compactScreen.matches)expandSheet(!active||!$('#panel').classList.contains('sheet-expanded'));}};


const presentation=document.createElement('div');presentation.className='presentation-controls';presentation.innerHTML='<div class="selection-pill-row"><span id="selection-pill-label">선택</span><div id="selection-behavior" class="selection-pill" role="radiogroup" aria-labelledby="selection-pill-label"><label><input type="radio" name="selection-behavior" value="isolate"><span>Isolation</span></label><label><input type="radio" name="selection-behavior" value="context"><span>Emphasize</span></label></div></div><label id="detail-model-label">상세 <select id="detail-model" aria-label="해부학 확대 상세 보기"><option value="">기본 장기</option></select></label><label>모델 <select id="model-quality" aria-label="모델 품질"><option value="light">가볍게</option><option value="original">정밀 원본</option></select></label><label id="single-side-label">표시 <select id="single-side" aria-label="장기 한쪽 보기"><option value="L">왼쪽 하나</option><option value="R">오른쪽 하나</option><option value="">양쪽</option></select></label><label>묶음 분해 <input id="explode-view" aria-label="해부 구조 묶음 분해 정도" type="range" min="0" max="100" value="0"><small id="explode-count"></small></label><output id="picked-structure" aria-live="polite" hidden><strong id="selected-english"></strong><small id="selected-korean"></small></output><div id="selection-actions" hidden><div class="dissection-actions"><button id="selection-hide" title="선택 구조 숨기기">숨김</button><button id="selection-fade" title="선택 구조 흐리게">흐림</button><button id="selection-undo" aria-label="해부 작업 실행 취소">↶</button><button id="selection-redo" aria-label="해부 작업 다시 실행">↷</button><button id="selection-clear">전체 복원</button></div><label class="multi-select-toggle">여러 구조 선택 <input id="multi-select-toggle" type="checkbox"></label></div>';
$('.exhibit').append(presentation);
const settings=document.createElement('div');settings.className='model-settings';settings.innerHTML='<button id="settings-toggle" aria-label="모델 설정" title="모델 설정" aria-expanded="false" aria-controls="settings-sheet">⚙</button><section id="settings-sheet" aria-label="모델 설정" inert><div class="settings-heading"><strong>모델 설정</strong><button id="settings-close" aria-label="설정 닫기">×</button></div><label class="indication-toggle">Indication 보기 <input id="indication-toggle" type="checkbox"></label><div id="settings-presentation"></div><div id="settings-imaging" hidden></div><div id="settings-inspection"></div></section>';
$('.exhibit').append(settings);
$('#indication-toggle').onchange=e=>{if(scene){scene.indications.setEnabled(e.target.checked);scene.dirty=true;}};
for(const label of [...presentation.querySelectorAll(':scope > label, :scope > .selection-pill-row')])$('#settings-presentation').append(label);
$('#settings-presentation').append($('#selection-actions'));
$('#settings-presentation').append($('#multi-select-toggle').closest('label'));
$('#settings-sheet').append($('#model-quality').closest('label'));
const systemLayers=document.createElement('fieldset');systemLayers.id='body-system-layers';systemLayers.hidden=true;systemLayers.innerHTML='<legend>계통 표시</legend>'+[['organs','장기'],['skeleton','골격'],['muscles','근육'],['arteries','동맥'],['veins','정맥'],['nerves','신경']].map(([id,label])=>'<label>'+label+' <input type="checkbox" data-system-layer="'+id+'" checked></label>').join('');$('#settings-presentation').prepend(systemLayers);
const centralLabel=document.createElement('label');centralLabel.innerHTML='중추신경 <input type="checkbox" data-system-layer="central-nerves">';systemLayers.append(centralLabel);
const fasciaLabel=document.createElement('label');fasciaLabel.innerHTML='근막 <input type="checkbox" data-fascia>';systemLayers.append(fasciaLabel);
const layerStatus=document.createElement('span');layerStatus.setAttribute('role','status');systemLayers.append(layerStatus);
function syncSystemLayers(){
 const controller=getDetailController(scene.models[scene.active]),states=controller?.getState();
 const scope=scene.inspection.overviewScope;
 const available=new Set(scope?.mode==='region'&&scope.value!=='all'&&controller?.scopeLayers?controller.scopeLayers(scope.mode,scope.value):states?states.map(s=>s.layer):scene.getParts().map(p=>p.detail?.layer).filter(Boolean));
 systemLayers.hidden=available.size===0;
 systemLayers.querySelectorAll('[data-system-layer]').forEach(input=>{const state=states?.find(s=>s.layer===input.dataset.systemLayer);input.closest('label').hidden=!available.has(input.dataset.systemLayer);input.checked=state?state.visible:!(scene.inspection.hiddenLayers||[]).includes(input.dataset.systemLayer);input.setAttribute('aria-busy',String(!!state?.loading));});
 fasciaLabel.hidden=!controller;fasciaLabel.querySelector('input').checked=!!scene.models[scene.active]?.userData.detail?.fasciaVisible;
}
systemLayers.onchange=async event=>{
 const model=scene.models[scene.active],controller=getDetailController(model),input=event.target;
 if(controller){
  if(input.dataset.systemLayer&&!input.checked&&!systemLayers.querySelector('[data-system-layer]:checked')){input.checked=true;return;}
  if(input.hasAttribute('data-fascia'))controller.setFasciaVisible(input.checked);
  else if(input.dataset.systemLayer){
   const layer=input.dataset.systemLayer;layerStatus.textContent=input.checked?'불러오는 중…':'';
   try{await controller.setVisible(layer,input.checked);if(scene.models[scene.active]!==model)return;layerStatus.textContent='';}
   catch(error){if(scene.models[scene.active]!==model)return;layerStatus.textContent='불러오지 못했어요. 다시 선택해 주세요.';input.checked=false;}
  }
 }
 const hiddenLayers=[...systemLayers.querySelectorAll('[data-system-layer]')].filter(i=>!i.checked).map(i=>i.dataset.systemLayer);
 selectionHistory.reset();scene.inspect({hiddenLayers,part:'',parts:[],hiddenParts:[],fadedParts:[],organ:'',route:'',side:'',mode:'all',relatedParts:[],relationStageParts:[],relationId:'',relationStage:0});if(scene.explodeTarget>0)scene.setExplode(scene.explodeTarget);renderInspection();syncPresentationControls();
};

function setSettings(open){if(open&&compactScreen.matches)expandSheet(false);settings.classList.toggle('is-open',open);$('#settings-sheet').inert=!open;$('#settings-toggle').setAttribute('aria-expanded',String(open));if(open)$('#settings-close').focus();else $('#settings-toggle').focus();}
$('#settings-toggle').onclick=()=>setSettings(!settings.classList.contains('is-open'));$('#settings-close').onclick=()=>setSettings(false);
function settingGroup(title,children,open=false){
 const group=document.createElement('details'),summary=document.createElement('summary');
 group.className='settings-group';group.open=open;summary.textContent=title;group.append(summary,...children);
 $('#settings-sheet').append(group);return group;
}
const displayGroup=settingGroup('표시',[$('.indication-toggle'),systemLayers,$('#selection-behavior').parentElement,$('#single-side-label'),$('#multi-select-toggle').closest('label'),$('#selection-actions')],true);
const dissectionGroup=settingGroup('분해 · 절개',[$('#explode-view').closest('label'),$('#settings-inspection')],true);
const detailGroup=settingGroup('상세 모형 · CT',[$('#detail-model-label'),$('#settings-imaging')]);
const storageGroup=settingGroup('모델 품질 · 저장',[$('#model-quality').closest('label')]);
mountLocalModelControls(storageGroup,exportView);
settings.addEventListener('keydown',e=>{if(e.key==='Escape'){e.preventDefault();setSettings(false)}});
function moveInspectionSettings(host){const target=$('#settings-inspection');if(!target)return;
 for(const selector of ['.inspection-row','#vessel-route','.slice-toggle:has(#slice-toggle)','#slice-plane','#slice-reverse-label','#slice-position']){for(const node of host.querySelectorAll(selector))target.append(node)}
 const row=target.querySelector('.inspection-row');
 for(const select of target.querySelectorAll('select')){if(select.parentElement.tagName==='LABEL')continue;const label=document.createElement('label');label.textContent=select.getAttribute('aria-label')||'';label.hidden=select.hidden;select.before(label);label.append(select)}
 if(row)displayGroup.append(row);
 const advanced=host.querySelector('.structure-advanced');if(advanced){advanced.querySelector('summary').textContent='구조 정보';const context=document.createElement('div');context.className='structure-context';for(const node of advanced.querySelectorAll('.slice-toggle,#inspection-organ'))context.append(node);advanced.before(context);const identity=host.querySelector('#structure-identity');host.querySelector('.structure-picker-row').after(identity);}
}

function setSelectionBehavior(mode){selectionBehavior=mode==='context'?'context':'isolate';document.querySelectorAll('input[name=selection-behavior]').forEach(input=>input.checked=input.value===selectionBehavior);try{localStorage.setItem('atlas-selection-behavior',selectionBehavior)}catch{}if(scene){const q=scene.inspection;scene.freezeCameraMotion();if(q.relationId||q.parts?.length||q.part)scene.inspect({mode:selectionBehavior});else if(q.organ||q.route||q.side)scene.inspect({mode:selectionBehavior});renderInspection();syncPresentationControls()}}
document.querySelectorAll('input[name=selection-behavior]').forEach(input=>{input.checked=input.value===selectionBehavior;input.onchange=()=>setSelectionBehavior(input.value)});
let stopImagingSync=()=>{};
function renderImagingControls(){
 stopImagingSync();stopImagingSync=()=>{};const host=$('#settings-imaging'),controller=getDetailController(scene?.models[scene.active]);
 if(!controller?.getImagingState){host.hidden=true;host.replaceChildren();return;}
 host.hidden=false;host.innerHTML='<strong>영상 단면 · MPR</strong><div class="selection-pill imaging-plane-pill" role="radiogroup" aria-label="CT 단면 방향"><label><input type="radio" name="imaging-plane" value="axial"><span>Axial</span></label><label><input type="radio" name="imaging-plane" value="coronal"><span>Coronal</span></label><label><input type="radio" name="imaging-plane" value="sagittal"><span>Sagittal</span></label></div><label class="imaging-slice-label">현재 단면 <input id="imaging-slice" type="range" min="0" value="0"></label><div class="mpr-coordinate-controls" aria-label="MPR crosshair 위치"><label>Axial <input type="range" min="0" value="0" data-mpr-plane="axial"><output data-mpr-value="axial"></output></label><label>Coronal <input type="range" min="0" value="0" data-mpr-plane="coronal"><output data-mpr-value="coronal"></output></label><label>Sagittal <input type="range" min="0" value="0" data-mpr-plane="sagittal"><output data-mpr-value="sagittal"></output></label></div><label class="imaging-window-label">표시 창 <select id="imaging-window" aria-label="CT window preset"></select></label><label class="imaging-overlay-label">분할 색상 <input id="imaging-overlay" type="checkbox"></label><output id="imaging-status" aria-live="polite"></output><small>세 방향이 하나의 crosshair 좌표를 공유합니다 · 교육용, 진단용 아님</small>';
 const slider=host.querySelector('#imaging-slice'),overlay=host.querySelector('#imaging-overlay'),preset=host.querySelector('#imaging-window'),status=host.querySelector('#imaging-status');
 const sync=state=>{host.querySelectorAll('input[name=imaging-plane]').forEach(input=>input.checked=input.value===state.plane);slider.max=String(state.length-1);slider.value=String(state.index);overlay.checked=state.overlay;if(preset.options.length===0)for(const item of state.windowPresets||[])preset.add(new Option(item.label,item.id));preset.value=state.windowPreset||'source';for(const input of host.querySelectorAll('[data-mpr-plane]')){const plane=input.dataset.mprPlane,axis={sagittal:0,coronal:1,axial:2}[plane];input.max=String(state.dimensions[axis]-1);input.value=String(state.indices?.[plane]??state.index);host.querySelector('[data-mpr-value="'+plane+'"]').textContent=String((state.indices?.[plane]??state.index)+1);}const ras=(state.crosshairRas||[]).map(value=>Number(value).toFixed(1));status.textContent=`IJK ${(state.crosshairIJK||[]).join(' · ')}${ras.length===3?' · RAS '+ras.join(' · ')+' mm':''}`;};
 const change=callback=>{scene.freezeCameraMotion();callback();scene.dirty=true;};
 host.querySelectorAll('input[name=imaging-plane]').forEach(input=>input.onchange=()=>change(()=>controller.setPlane(input.value)));slider.oninput=()=>change(()=>controller.setSlice(Number(slider.value)));host.querySelectorAll('[data-mpr-plane]').forEach(input=>input.oninput=()=>change(()=>controller.setSlice(Number(input.value),input.dataset.mprPlane)));preset.onchange=()=>change(()=>controller.setWindowPreset?.(preset.value));overlay.onchange=()=>change(()=>controller.setOverlay(overlay.checked));stopImagingSync=controller.subscribe(sync);
}
function syncPresentationControls(){
 if(!scene)return;syncSystemLayers();
 const detailInfo=scene.models[scene.active]?.userData.detail,imaging=!!detailInfo?.imaging;
 $('#model-quality').closest('label').hidden=!!detailMode;const detail=$('#detail-model');detail.replaceChildren(new Option(isUrinaryOrgan(view)?'비뇨기계':'기본 장기',''));(detailOptions[view]||[]).forEach(([id,label])=>detail.add(new Option(label+(id==='spl-abdomen-ct'?'':' · 확대 모형'),id)));detail.value=detailMode;$('#detail-model-label').hidden=!detailOptions[view]||view==='body';
 $('#single-side-label').hidden=!['eyes','kidneys','ovaries','knees','tonsils','adrenals','testes'].includes(view)||hasAnatomicalContext(view)||!!detailMode;$('#single-side').value=scene.baseSide||'';
 const assemblyCount=new Set(scene.getParts().filter(part=>!scene.baseSide||sourceLaterality(part.id,part.detail)===scene.baseSide).map(part=>explosionAssembly(part.organId,part.id,part.detail))).size,explodeLabel=$('#explode-view').closest('label');explodeLabel.hidden=imaging;$('#explode-view').disabled=imaging||view==='body'||assemblyCount<2;$('#explode-count').textContent=view==='body'||imaging?'':assemblyCount+'묶음';$('#explode-view').title=assemblyCount<2?'이 모델은 하나의 묶음으로 유지합니다':'묶음 내부는 유지하고 묶음 사이만 벌립니다';$('#explode-view').value=(scene.explodeTarget||0)*100;
 detailGroup.hidden=$('#detail-model-label').hidden&&!imaging;dissectionGroup.hidden=imaging;
 if(imaging)detailGroup.open=true;
 const pathologyTab=$('[data-panel-tab="pathology"]');pathologyTab.hidden=!supportsPathology();if(pathologyTab.hidden&&panelTab==='pathology'){panelTab='structure';applyPanelTab()}
 const selection=currentSelectionState(),part=scene.getParts().find(item=>item.id===scene.inspection?.part),selectedCount=selection.selectedParts.length;
 $('#picked-structure').hidden=false;$('#selected-english').textContent=selectedCount>1?`${selectedCount} structures selected`:part?selectionEnglishName(part):(scopeTitles[scene.inspection.overviewScope?.value]||detailInfo?.title||$('#specimen-name').textContent);$('#selected-korean').textContent=selectedCount>1?(part?`Primary · ${part.label}`:''):part?.label||'';$('#selected-korean').hidden=!$('#selected-korean').textContent;
 const hasDissection=selectedCount>0||selection.hiddenParts.length>0||selection.fadedParts.length>0||selectionHistory.canUndo()||selectionHistory.canRedo();$('#selection-actions').hidden=!hasDissection;$('#selection-hide').disabled=!selectedCount;$('#selection-fade').disabled=!selectedCount;$('#selection-undo').disabled=!selectionHistory.canUndo();$('#selection-redo').disabled=!selectionHistory.canRedo();$('#multi-select-toggle').checked=multiSelect;
 renderImagingControls();
}
$('#single-side').onchange=async e=>{
 const side=e.target.value;
 if(!await ensureSide(side)||e.target.value!==side)return;
 selectionHistory.reset();scene.setSide(side);
 const state=scene.pathologyStates[view];
 if(side&&state?.id&&(state.side&&state.side!==side||state.partId&&sourceLaterality(state.partId)!==side)){
  scene.setPathology({id:''});
 }
 renderInspection();syncPresentationControls();renderPathology();
};
$('#explode-view').oninput=e=>{if(scene&&Number(e.target.value)>0&&(scene.inspection.part||scene.inspection.route||scene.inspection.organ)){scene.inspect({part:'',parts:[],route:'',organ:'',side:'',mode:'all',slice:false,relatedParts:[],relationStageParts:[],relationId:'',relationStage:0});scene.reset();renderInspection();}scene?.setExplode(Number(e.target.value)/100);syncPresentationControls()};

$('#model-quality').value=repository.quality;$('#model-quality').onchange=async e=>{const quality=e.target.value,saved=exportView();if(!saved)return;scene.freezeCameraMotion();saved.camera={position:scene.camera.position.toArray(),target:scene.controls.target.toArray()};saved.focused=scene.focused;const id=view;if(await showView(id,{quality,restore:saved})){const url=new URL(location.href);url.searchParams.set('quality',quality);url.searchParams.set('organ',id);history.replaceState(null,'',url);}};

$('#detail-model').onchange=e=>{detailMode=e.target.value;contextEnabled=false;showView(view)};


function finishDissection(state,{record=true}={}){applySelectionState(state,{record});renderInspection();syncPresentationControls()}
$('#selection-hide').onclick=()=>{const state=currentSelectionState();finishDissection({...state,selectedParts:[],hiddenParts:[...state.hiddenParts,...state.selectedParts],fadedParts:state.fadedParts.filter(id=>!state.selectedParts.includes(id))})};
$('#selection-fade').onclick=()=>{const state=currentSelectionState();finishDissection({...state,selectedParts:[],fadedParts:[...state.fadedParts,...state.selectedParts],hiddenParts:state.hiddenParts.filter(id=>!state.selectedParts.includes(id))})};
$('#selection-undo').onclick=()=>finishDissection(selectionHistory.undo(),{record:false});
$('#selection-redo').onclick=()=>finishDissection(selectionHistory.redo(),{record:false});
$('#selection-clear').onclick=()=>finishDissection({selectedParts:[],hiddenParts:[],fadedParts:[]});
$('#multi-select-toggle').onchange=e=>{multiSelect=e.target.checked;try{localStorage.setItem('atlas-multi-select',String(multiSelect))}catch{}};
document.addEventListener('keydown',event=>{if(journeyOpen||!(event.ctrlKey||event.metaKey)||!['z','y'].includes(event.key.toLowerCase())||event.target.closest('input,select,textarea,[contenteditable=true]'))return;event.preventDefault();if(event.key.toLowerCase()==='y'||event.shiftKey)$('#selection-redo').click();else $('#selection-undo').click()});

const selectionLayoutObserver=new ResizeObserver(()=>{const bottom=presentation.offsetTop+presentation.offsetHeight+8;$('.exhibit').style.setProperty('--model-toolbar-bottom',bottom+'px')});selectionLayoutObserver.observe(presentation);window.addEventListener('pagehide',event=>{if(!event.persisted)selectionLayoutObserver.disconnect()});

// The host owns routes; the isolated viewer owns WebGL and its lifecycle.
window.addEventListener('atlas:navigate',event=>{if(window.parent===window)return;event.preventDefault();window.parent.postMessage({type:'atlas:navigate',detail:event.detail},location.origin)});
window.addEventListener('atlas:select',event=>{if(window.parent!==window)window.parent.postMessage({type:'atlas:select',organId:event.detail.organId},location.origin)});
if(window.parent!==window){document.documentElement.classList.add('hosted-atlas');document.querySelector('.prototype')?.remove();}

window.addEventListener('pagehide',event=>{if(event.persisted)scene?.renderer.setAnimationLoop(null);else{scene?.dispose();repository.dispose()}});
window.addEventListener('pageshow',event=>{if(!event.persisted||!scene||scene.disposed)return;scene.resize();scene.visibilityHandler();});

let lastSingleOrgan=selected,browseRequest=0;
const browseMode=document.createElement('select'),browseValue=document.createElement('select');browseMode.id='body-browse-mode';browseMode.setAttribute('aria-label','탐색 기준');browseMode.add(new Option('계통별','system'));browseMode.add(new Option('부위별','region'));browseValue.id='body-browse-value';browseValue.setAttribute('aria-label','계통 또는 부위 선택');const browseStatus=document.createElement('span');browseStatus.setAttribute('role','status');browseStatus.className='body-browse-status';$('.catalog-controls').append(browseMode,browseValue,browseStatus);
function fillBrowseValues(){browseValue.replaceChildren(...(browseMode.value==='region'?bodyRegions:bodySystems).map(([id,label])=>new Option(label,id)));}
fillBrowseValues();browseMode.onchange=()=>{fillBrowseValues();enterBodyBrowse();};browseValue.onchange=()=>enterBodyBrowse();
async function enterBodyBrowse(){const request=++browseRequest,mode=browseMode.value,value=browseValue.value;let wanted=scopeLayers(mode,value);browseStatus.textContent='불러오는 중…';browseMode.disabled=browseValue.disabled=true;
try{if(detailMode!=='whole-source-body'){selected=view='skeleton';detailMode='whole-source-body';panelOpen=true;render();await showView('skeleton',{bodyScope:{mode,value}});}if(request!==browseRequest||view!=='skeleton'||detailMode!=='whole-source-body')return;const model=scene.models[scene.active],controller=getDetailController(model);if(!controller)throw Error('전신 모델을 불러오지 못했어요.');wanted=controller.setScope(mode,value);for(const layer of controller.getState()){await controller.setVisible(layer.layer,wanted.includes(layer.layer));if(request!==browseRequest||scene.models[scene.active]!==model)return;}controller.releaseHidden();selectionHistory.reset();scene.inspect({parts:[],hiddenParts:[],fadedParts:[],slice:false,sliceReverse:false,cut:50,overviewScope:{mode,value},hiddenLayers:controller.getState().filter(s=>!s.visible).map(s=>s.layer),part:'',organ:'',route:'',side:'',mode:'all',relatedParts:[],relationStageParts:[],relationId:'',relationStage:0});scene.focusPart(true);renderInspection();syncPresentationControls();browseStatus.textContent='';}
catch(error){browseStatus.textContent=error.message||'다시 선택해 주세요.';}
finally{if(request===browseRequest)browseMode.disabled=browseValue.disabled=false;}}
