// Key the neutral studio backdrop against each row's edge luminance.
// Preserve the low-contrast stone steps and soft ground shadow.
function isolate(img, index) {
  const layer = new OffscreenCanvas(1000,720);
  layer.width=1000;
  layer.height=720;
  const c=layer.getContext('2d',{willReadFrequently:true});
  c.drawImage(img,-140,0);
  const pixels=c.getImageData(0,0,1000,720);
  const d=pixels.data;
  for (let y=0;y<720;y++) {
    const bg=d[(y*1000+986)*4];
    for (let x=0;x<1000;x++) {
      const k=(y*1000+x)*4;
      const low=Math.min(d[k],d[k+1],d[k+2]);
      const chroma=Math.max(d[k],d[k+1],d[k+2])-low;
      let opacity=Math.max((bg-low-20)/48,(chroma-12)/22,(d[k]-bg-9)/14);
      if(y>600 && chroma<12 && low>110) {
        opacity=Math.max((bg-low-4)/100,(d[k]-bg-9)/14);
        if(index<57 && y>657 && y<698 && Math.abs(x-500)<(y-654)*1.25+114) opacity=Math.max(opacity,.92);
      }
      const crop=index>=36 && index<=68 ? Math.min(1,y/90) : 1;
      d[k+3]=255*Math.min(1,opacity)*crop*Math.min(1,x/70,(1000-x)/70);
    }
  }
  c.putImageData(pixels,0,0);
  // Find solid pixels near each target so the leader stays attached as
  // eaves and walls move independently in the source sequence.
  const markers=[[380,252],[620,508],[330,317],[660,432],[290,166],[690,511]].map(([x,y])=>{
    let best=Infinity, point=[x,y];
    for(let j=y-85;j<y+85;j+=2) {
      for(let i=x-95;i<x+95;i+=2) {
        const k=(1000*j+i)*4+3;
        const dist=(x-i)**2+(y-j)**2;
        if(dist<best && d[k]>240 && d[k+20]>220 && d[k-20]>220 && d[k+16000]>220 && d[k-16000]>220){
          best=dist;
          point=[i,j];
        }
      }
    }
    return point;
  });
  return {layer,markers};
}

self.onmessage=async ({data:{n,blob}})=>{
  try {
    const image=await createImageBitmap(blob);
    const {layer,markers}=isolate(image,n);
    const frame=layer.transferToImageBitmap();
    image.close();
    self.postMessage({n,frame,markers},[frame]);
  } catch {
    self.postMessage({n});
  }
};
