import {sourceEntries} from './atlas-index.js';

// Destination IDs refer to validated landing poses, never coordinates projected
// between different specimens. An organ entry can be a representative lumen.
const starts={
 mouth:['upper',1],pharynx:['upper',2],esophagus:['upper',3],stomach:['upper',4],
 'small-intestine':['upper',5],colon:['upper',11],larynx:['upper',6],lungs:['upper',7],
 heart:['circulation',1],vasculature:['circulation',12],brain:['brain',1],
 kidneys:['urinary',1],ureters:['urinary',2],bladder:['urinary',3],urethra:['urinary-outlet',2],
 gallbladder:['biliary',1],liver:['biliary',3],pancreas:['biliary',8],
};
export const correspondences=[
 ['heart','circulation',{
  VH_M_right_cardiac_atrium:1,VH_M_heart_right_ventricle:2,VH_M_left_cardiac_atrium:3,VH_M_heart_left_ventricle:4,
  VH_M_pulmonary_trunk:5,VH_M_pulmonary_artery_R:6,VH_M_pulmonary_artery_L:7,VH_M_pulmonary_vein_R_sup:8,
  VH_M_pulmonary_vein_R_inf:9,VH_M_pulmonary_vein_L_sup:10,VH_M_pulmonary_vein_L_inf:11,
 }],
 ['vasculature','circulation',{
  VH_M_ascending_aorta:12,VH_M_superior_vena_cava:13,VH_M_aortic_arch:16,
  VH_M_common_iliac_vein_R:50,VH_M_common_iliac_vein_L:51,VH_M_internal_iliac_vein_R:52,
  VH_M_external_iliac_vein_R:53,VH_M_internal_iliac_vein_L:54,VH_M_external_iliac_vein_L:55,
 }],
 ['lungs','upper',{
  VH_M_trachea:7,VH_M_left_main_bronchus:8,VH_M_right_main_bronchus:9,
  VH_M_right_superior_lobar_bronchus:16,VH_M_right_middle_lobar_bronchus:17,VH_M_right_lower_lobar_bronchus:18,
  VH_M_left_superior_lobar_bronchus:29,VH_M_left_inferior_lobar_bronchus:30,
 }],
 ['stomach','upper',{BP3D_stomach:4}],['esophagus','upper',{BP3D_esophagus:3}],
 ['small-intestine','duodenum',{VH_M_duodenum_superior:1,VH_M_duodenum_descending:2,VH_M_duodenum_horizonal:3,VH_M_duodenum_ascending:4}],
 ['colon','upper',{VH_M_transverse_colon:12}],
];
const byPart=new Map(),byLocation=new Map();
for(const [organ,key,parts] of correspondences)for(const [part,id] of Object.entries(parts)){
 byPart.set(part,[key,id]);byLocation.set(key+'/'+id,{organ,part});
}
export function atlasEntry(organ,part=''){
 const source=part.split(':').at(-1);
 const entry=Object.hasOwn(sourceEntries,source)?sourceEntries[source]:byPart.get(source);
 if(entry)return entry;
 if(/renal_(?:pyramid|pelvis)|calyx|renal_papilla/.test(part)&&/_L(?:_|$)/.test(part))return ['urinary',5];
 if(/urinary_bladder|trigone_of_urinary/.test(part))return ['urinary',3];
 if(/^VH_M_(jejunum|ileum)/.test(part))return ['upper',10];
 if(/^VH_M_(ascending_colon|caecum)$/.test(part))return ['upper',11];
 if(/^VH_M_(descending|sigmoid)_colon$/.test(part))return ['upper',13];
 if(/^VH_M_rectum$/.test(part))return ['upper',14];
 if(/^spl-abdomen-label-/.test(part))return ({3:starts.liver,6:starts.pancreas,7:['circulation',23],8:['circulation',14],10:starts.gallbladder,51:['urinary',1],52:['urinary',5]})[part.split('-').at(-1)];
 return Object.hasOwn(starts,organ)?starts[organ]:undefined;
}
export function atlasLocation(key,part){
 if(!part)return;
 const mapped=byLocation.get(key+'/'+part.id);
 if(mapped)return mapped;
 const source=part.sourceId;
 if(key==='brain'&&source)return {organ:'brain',part:source};
 if(key==='brain-csf')return {organ:'brain',parts:part.sourceIds};
 if(key==='biliary'&&source)return {organ:part.id>=7?'pancreas':'gallbladder',part:source};
 if(['urinary','urinary-outlet'].includes(key)&&source)return {organ:'kidneys',parts:part.sourceIds||[source]};
 if(/^ZA_/.test(source)&&part.kind&&['artery','vein'].includes(part.kind))return {whole:true,source};
}
