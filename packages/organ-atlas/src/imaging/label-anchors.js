// Mean voxel coordinates may lie in a hollow region or a neighbouring label.
// Prefer an interior voxel near the mean, with distances measured in millimetres.
export function labelAnchors({data,dimensions:[nx,ny,nz],spacingMm:[sx,sy,sz]},labels){
 const plane=nx*ny,stats=new Map(labels.map(id=>[id,{x:0,y:0,z:0,n:0,best:Infinity}]));
 for(let i=0;i<data.length;i++){
  const a=stats.get(data[i]);if(!a)continue;
  a.x+=i%nx;a.y+=Math.floor(i/nx)%ny;a.z+=Math.floor(i/plane);a.n++;
 }
 for(const a of stats.values())if(a.n){a.x/=a.n;a.y/=a.n;a.z/=a.n;}
 const anchors=new Map();
 for(let i=0;i<data.length;i++){
  const id=data[i],a=stats.get(id);if(!a)continue;
  const x=i%nx,y=Math.floor(i/nx)%ny,z=Math.floor(i/plane);
  const interior=x>0&&x<nx-1&&y>0&&y<ny-1&&z>0&&z<nz-1&&
   data[i-1]===id&&data[i+1]===id&&data[i-nx]===id&&data[i+nx]===id&&data[i-plane]===id&&data[i+plane]===id;
  const distance=((x-a.x)*sx)**2+((y-a.y)*sy)**2+((z-a.z)*sz)**2;
  // Prefer six matching neighbours, falling back to a real voxel even in thin vessels.
  if(a.interior&&!interior)continue;
  if((interior&&!a.interior)||distance<a.best){
   a.interior=interior;a.best=distance;anchors.set(id,[x,y,z]);
  }
 }
 return anchors;
}
