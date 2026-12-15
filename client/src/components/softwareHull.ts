import {Box3,Matrix3,Matrix4,Mesh,MeshStandardMaterial,Vector2,Vector3} from "three";
import {GLTFLoader} from "three/examples/jsm/loaders/GLTFLoader.js";
import {MeshoptDecoder} from "three/examples/jsm/libs/meshopt_decoder.module.js";

// Os GLBs do hangar possuem uma malha indexada e um atlas de cor.
// A projeção ortográfica permite interpolar as coordenadas UV diretamente.
export async function loadHull(model:string){
  const {scene}=await new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).loadAsync("/art/ships3d/"+model+".glb");
  scene.updateMatrixWorld(true);
  const mesh=scene.getObjectByProperty("isMesh",true) as Mesh;
  const map=(mesh.material as MeshStandardMaterial).map!;
  const canvas=document.createElement("canvas");
  const w=canvas.width=map.image.width,h=canvas.height=map.image.height;
  const ctx=canvas.getContext("2d")!;
  ctx.drawImage(map.image,0,0);
  const pixels=ctx.getImageData(0,0,w,h).data;
  const {position,normal,uv}=mesh.geometry.attributes;
  const indices=mesh.geometry.index!.array;
  const bounds=new Box3().setFromObject(mesh,true);
  const center=bounds.getCenter(new Vector3());
  const size=bounds.getSize(new Vector3()).length();
  const normals=new Matrix3().getNormalMatrix(mesh.matrixWorld);
  const vertices=new Float32Array(position.count*8);
  const v=new Vector3(),t=new Vector2();
  map.updateMatrix();
  for(let i=0;i<position.count;i++){
    v.fromBufferAttribute(position,i).applyMatrix4(mesh.matrixWorld).sub(center).divideScalar(size).toArray(vertices,i*8);
    v.fromBufferAttribute(normal,i).applyNormalMatrix(normals).toArray(vertices,i*8+3);
    t.set(uv.getX(i),uv.getY(i)).applyMatrix3(map.matrix);
    vertices[i*8+6]=t.x*w;
    vertices[i*8+7]=t.y*h;
  }
  const projected=new Float32Array(vertices.length);
  const rotation=new Matrix4(),yawMatrix=new Matrix4();
  const buffer=document.createElement("canvas");
  const pen=buffer.getContext("2d")!;
  let image:ImageData,depth:Float32Array;
  return (yaw:number,pitch:number,n:number)=>{
    if(buffer.width!==n || !image){
      buffer.width=buffer.height=n;
      image=pen.createImageData(n,n);
      depth=new Float32Array(n*n);
    }
    depth.fill(-Infinity);
    const out=image.data;
    out.fill(0);
    const m=rotation.makeRotationX(pitch).multiply(yawMatrix.makeRotationY(yaw)).elements;
    for(let i=0;i<vertices.length;i+=8){
      const x=vertices[i],y=vertices[i+1],z=vertices[i+2];
      projected[i]=n*(.5+m[0]*x+m[4]*y+m[8]*z);
      projected[i+1]=n*(.5-m[1]*x-m[5]*y-m[9]*z);
      projected[i+2]=m[2]*x+m[6]*y+m[10]*z;
      const a=vertices[i+3],b=vertices[i+4],c=vertices[i+5];
      const nx=m[0]*a+m[4]*b+m[8]*c,ny=m[1]*a+m[5]*b+m[9]*c,nz=m[2]*a+m[6]*b+m[10]*c;
      projected[i+3]=.52+.76*Math.max(0,-.43*nx+.76*ny+.48*nz);
      projected[i+4]=Math.max(0,.9*nx+.28*ny-.32*nz)**3*85;
    }
    for(let j=0;j<indices.length;j+=3){
      const a=indices[j]*8,b=indices[j+1]*8,c=indices[j+2]*8;
      const ax=projected[a],ay=projected[a+1],bx=projected[b],by=projected[b+1],cx=projected[c],cy=projected[c+1];
      const det=(by-cy)*(ax-cx)+(cx-bx)*(ay-cy);
      if(det>=-1e-6)continue;
      const left=Math.max(0,Math.ceil(Math.min(ax,bx,cx))),right=Math.min(n-1,Math.max(ax,bx,cx));
      const bottom=Math.min(n-1,Math.max(ay,by,cy));
      for(let y=Math.max(0,Math.ceil(Math.min(ay,by,cy)));y<=bottom;y++){
        for(let x=left;x<=right;x++){
          const u=((by-cy)*(x-cx)+(cx-bx)*(y-cy))/det;
          const v=((cy-ay)*(x-cx)+(ax-cx)*(y-cy))/det;
          const r=1-u-v;
          if(u<0||v<0||r<0)continue;
          const p=y*n+x;
          const z=projected[a+2]*u+projected[b+2]*v+projected[c+2]*r;
          if(z<=depth[p])continue;
          depth[p]=z;
          // Filtragem bilinear para evitar cintilação nos painéis durante o giro.
          const tx=Math.min(w-1.001,Math.max(0,vertices[a+6]*u+vertices[b+6]*v+vertices[c+6]*r-.5));
          const ty=Math.min(h-1.001,Math.max(0,vertices[a+7]*u+vertices[b+7]*v+vertices[c+7]*r-.5));
          const x0=Math.floor(tx),y0=Math.floor(ty),fx=tx-x0,fy=ty-y0;
          const k=4*(y0*w+x0),l=k+w*4;
          const light=projected[a+3]*u+projected[b+3]*v+projected[c+3]*r;
          const rim=projected[a+4]*u+projected[b+4]*v+projected[c+4]*r;
          for(let q=0;q<3;q++){
            const top=pixels[k+q]*(1-fx)+pixels[k+q+4]*fx;
            const bottomColor=pixels[l+q]*(1-fx)+pixels[l+q+4]*fx;
            out[p*4+q]=(top*(1-fy)+bottomColor*fy)*light+rim*(q===0?.38:q===1?.75:1);
          }
          out[p*4+3]=255;
        }
      }
    }
    pen.putImageData(image,0,0);
    return buffer;
  };
}
