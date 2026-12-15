// Source tree and unit tests use the original files. The build plugin supplies
// the matching pack index and content hashes in a single in-memory generation.
export const renderPacks={body:{},organs:{}};
export function layerFiles(asset,region){
 const files=renderPacks.body[asset.layer];
 if(!files)return [asset];
 return region?files.filter(file=>file.regions.includes(region)):files;
}
export function organFiles(id,side){
 const files=renderPacks.organs[id]||[];
 return files.filter(file=>!side||!file.side||side===file.side).map(p=>'./models/current/'+p.file);
}
