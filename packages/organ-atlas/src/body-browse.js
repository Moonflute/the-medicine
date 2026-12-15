// Region windows use the shared Z-Anatomy source frame in metres, not screen coordinates.
// Long vessels/nerves are clipped to the chosen window; these are browsing windows, not segmented anatomical boundaries.
export const bodySystems=[['all','전체'],['digestive','소화기'],['respiratory','호흡기'],['cardiovascular','심혈관'],['urinary','비뇨기'],['reproductive','남성 생식기'],['endocrine','내분비'],['lymphatic','림프·면역'],['skeleton','골격'],['muscles','근육'],['nervous','신경']];
export const bodyRegions=[['all','전체'],['head-neck','머리·목'],['thorax','흉부'],['abdomen','복부'],['pelvis','골반'],['upper-limbs','상지'],['lower-limbs','하지']];
// Source landmarks (metres): first rib 1.446, lung apex 1.431,
// liver dome 1.258, hip crest 1.012, proximal femur .884.
export const regionWindows={'head-neck':[1.38,1.9],thorax:[1.05,1.45],abdomen:[.84,1.26],pelvis:[.67,1.02],'upper-limbs':[.63,1.46],'lower-limbs':[0,.90]};
export function initialLayers(mode,value,assets){
 const allowed=scopeLayers(mode,value,assets);
 if(mode!=='region'||value==='all')return allowed;
 const primary=value.endsWith('-limbs')?['skeleton','muscles']:value==='head-neck'?['organs','skeleton','central-nerves']:['organs','skeleton'];
 return primary.filter(layer=>allowed.includes(layer));
}
export function scopeLayers(mode,value,assets){
 const layers=mode==='region'&&value!=='all'?['skeleton','organs','muscles','arteries','veins','nerves','central-nerves']:value==='all'?['skeleton','organs']:value==='skeleton'||value==='muscles'?[value]:value==='nervous'?['nerves','central-nerves']:value==='cardiovascular'?['organs','arteries','veins']:['organs'];
 if(mode!=='region'||value==='all'||!assets)return layers;
 return layers.filter(layer=>{
  // Reuse exactly the browsing windows below. Skip only layers proven to have
  // no matching structures; spanning vessels and nerves remain intact.
  if(layer==='organs'&&!organRegions[value])return false;
  const bounds=assets.find(asset=>asset.layer===layer)?.bounds,range=regionWindows[value];
  if(!bounds||!range)return true;
  if(bounds[1][1]<range[0]||bounds[0][1]>range[1])return false;
  if(value==='upper-limbs'&&bounds[0][0]>=-.15&&bounds[1][0]<=.15)return false;
  return true;
 });
}
const organRegions={
 'head-neck':/^(Parotid|Submandibular|Sublingual|Thyroid|Tongue|Trachea|Oesophagus)/i,
 thorax:/atrium|ventricle|lobe of .*lung|Trachea|bronchus|Oesophagus/i,
 abdomen:/Oesophagus|Stomach|Duodenum|Jejunum|colon|appendix|Liver|Gallbladder|Pancreas|Bile duct|Kidney|Ureter|Suprarenal|Spleen/i,
 pelvis:/Sigmoid colon|Ureter|Urinary bladder|Testis|Epididymis|Ductus deferens|Seminal gland|Prostate/i,
};
// Only conduits span several visceral windows. Keep named solid organs intact.
export function clipAtRegion(detail){
 return detail?.layer!=='organs'||/^(Oesophagus|Trachea|Ureter)/i.test(detail.sourceMesh);
}
const arm=/humerus|radius|ulna\b|brachial|radial|ulnar|carpal|metacarpal|palmar|median nerve|musculocutaneous|brachii|carpi|pollicis|deltoid|axillary|hand|thumb|finger|clavicle|scapula/i;
const leg=/femur|femoral|sciatic|glute|patella|tibia|fibula|tarsal|plantar|foot|toe|popliteal|saphenous/i;
export function withinRegion(d,region,x,min,max){
 if(d.layer==='organs'){
  if(!organRegions[region]?.test(d.sourceMesh))return false;
  if(!clipAtRegion(d))return true;
 }
 const range=regionWindows[region];if(!range||max<range[0]||min>range[1])return false;
 const name=d.sourceMesh||'',lateral=Math.abs(x);
 if(region==='upper-limbs')return !leg.test(name)&&(arm.test(name)||lateral>.15);
 if(region==='lower-limbs')return !arm.test(name)&&(leg.test(name)||lateral<.18||max<.60);
 if(region==='head-neck')return !arm.test(name)&&lateral<.15;
 return !arm.test(name)&&lateral<.145;
}
export function matchesBodyScope(mesh,scope,frame){
 const d=mesh.userData.detail||{};
 if(d.layer==='organs'&&/thymus/i.test(d.sourceMesh))return false;
 if(!scope||scope.value==='all')return true;
 if(scope.mode==='system')return scope.value==='nervous'?d.system==='nerves':scope.value==='cardiovascular'?(d.system==='vessels'||d.system==='cardiovascular'):scope.value==='endocrine'?(d.system==='endocrine'||d.sourceMesh==='Pancreas'):d.system===scope.value;
 if(!frame||!regionWindows[scope.value])return true;
 if(!mesh.geometry.boundingBox)mesh.geometry.computeBoundingBox();
 const {min,max}=mesh.geometry.boundingBox,{displayScale:s,displayCenter:c}=frame;
 return withinRegion(d,scope.value,(min.x+max.x)/(2*s)+c[0],min.y/s+c[1],max.y/s+c[1]);
}
