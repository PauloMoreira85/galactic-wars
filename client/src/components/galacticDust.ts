import {armPos} from "./universeGeometry";

// Uma nuvem de gás com filamentos em várias escalas. As cópias são orientadas
// pela tangente de cada braço e compostas uma vez, fora do ciclo de animação.
function cloud(rand:()=>number) {
  const n=192;
  const tile=document.createElement("canvas");
  tile.width=tile.height=n;
  const ctx=tile.getContext("2d")!;
  const image=ctx.createImageData(n,n);
  const grid=Float32Array.from({length:256*256},rand);
  const smooth=(x:number)=>x*x*(3-2*x);
  function noise(x:number,y:number){
    const ix=Math.floor(x),iy=Math.floor(y),u=smooth(x-ix),v=smooth(y-iy);
    const a=(iy&255)*256,b=((iy+1)&255)*256,l=ix&255,r=(ix+1)&255;
    return (grid[a+l]*(1-u)+grid[a+r]*u)*(1-v)+(grid[b+l]*(1-u)+grid[b+r]*u)*v;
  }
  for(let j=0;j<n;j++)for(let i=0;i<n;i++){
    const x=i/n,y=j/n;
    const falloff=1-4*((x-.5)**2+(y-.5)**2);
    if(falloff<=0)continue;
    const warp=noise(x*4,y*3)*.22+noise(x*11,y*9)*.065;
    let density=0;
    for(let k=0;k<6;k++){
      const f=2**k;
      density+=Math.abs(noise(5*f*x,3*f*(y+warp))-.5)*(.76**k);
    }
    const cursor=4*(j*n+i);
    image.data[cursor]=image.data[cursor+1]=image.data[cursor+2]=255;
    image.data[cursor+3]=255*falloff**1.65*Math.exp(-1.95*density)*(.68+.64*rand());
  }
  ctx.putImageData(image,0,0);
  return tile;
}

export const dustWidth=40.8,dustHeight=30;
let cached:{key:string;canvas:HTMLCanvasElement}|undefined;
export function galacticDust(sectors:number,parallels:number,compact:boolean){
  const key=[sectors,parallels,compact].join("/");
  if(cached?.key===key)return cached.canvas;
  let seed=2741;
  const rand=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
  const canvas=document.createElement("canvas");
  canvas.width=compact?816:1632;
  canvas.height=compact?600:1200;
  const ctx=canvas.getContext("2d")!;
  const scale=canvas.width/dustWidth;
  ctx.translate(canvas.width/2,canvas.height/2);
  ctx.scale(scale,-scale);
  const tile=cloud(rand);
  const tint=tile.getContext("2d")!;
  tint.globalCompositeOperation="source-in";
  const layers=[
    {color:"#395686",size:6.2,alpha:.23,offset:0},
    {color:"#49879d",size:3.9,alpha:.36,offset:-.34},
    {color:"#9384b2",size:2.75,alpha:.37,offset:.31},
    {color:"#080c1c",size:1.65,alpha:.94,offset:.07},
    {color:"#d5b189",size:1.35,alpha:.28,offset:-.26},
  ];
  const count=compact?24:39;
  for(const layer of layers){
    tint.fillStyle=layer.color;
    tint.fillRect(0,0,tile.width,tile.height);
    ctx.globalCompositeOperation="source-over";
    for(let sector=1;sector<=sectors;sector++){
      for(let j=0;j<count;j++){
        const u=(j+rand())/count;
        const p=1+(-.27+u*1.36)*(parallels-1);
        const a=armPos(sector,p,sectors,parallels),b=armPos(sector,p+.01,sectors,parallels);
        const length=layer.size*(.54+.73*rand());
        const offset=layer.offset+(rand()-.5)*layer.size*.27;
        ctx.save();
        ctx.translate(a.x,a.y);
        ctx.rotate(Math.atan2(b.y-a.y,b.x-a.x)+(rand()-.5)*.38);
        ctx.translate(0,offset);
        ctx.globalAlpha=Math.min(1,layer.alpha*39/count*(.15+1.22*rand())*Math.min(1,(1-u)*6,u*6));
        ctx.drawImage(tile,-length*.68,-length*.31,length*1.36,length*.62);
        ctx.restore();
      }
    }
  }
  ctx.globalCompositeOperation="source-over";
  ctx.scale(1.36,1);
  const core=ctx.createRadialGradient(0,0,0,0,0,5.6);
  core.addColorStop(0,"#ffeed3");
  core.addColorStop(.12,"#ffba76bc");
  core.addColorStop(.3,"#c7805d63");
  core.addColorStop(.65,"#a56e8530");
  core.addColorStop(1,"#59366700");
  ctx.fillStyle=core;
  ctx.fillRect(-6,-6,12,12);
  cached={key,canvas};
  return canvas;
}
