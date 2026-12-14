// Projeção em perspectiva e amostragem esférica de textura sem depender de WebGL.
export type Atlas={pixels:Uint8ClampedArray; width:number; height:number};
export function globe(atlas:Atlas,angle:number,light:number,n:number) {
  const el=document.createElement("canvas");el.width=el.height=n;
  const c=el.getContext("2d")!, image=c.createImageData(n,n);
  const {width,height,pixels}=atlas;
  const lx=Math.cos(light),ly=Math.sin(light);
  for(let i=0;i<n*n;i++){
    const x=((i%n)+.5)*2/n-1,y=(Math.floor(i/n)+.5)*2/n-1;
    const d=1-x*x-y*y;
    if(d<0)continue;
    const z=Math.sqrt(d);
    const u=Math.floor(((Math.atan2(x,z)/(2*Math.PI)+angle+.5)%1)*width);
    const v=Math.floor((Math.asin(y)/Math.PI+.5)*height);
    const a=4*(u+v*width),b=i*4;
    const lit=.12+1.18*Math.max(0,x*lx*.86+y*ly*.86+z*.52)**.68;
    const rim=(1-z)**3;
    for(let ch=0;ch<3;ch++)image.data[b+ch]=pixels[a+ch]*lit+rim*(65+ch*65);
    image.data[b+3]=255;
  }
  c.putImageData(image,0,0);return el;
}
