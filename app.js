"use strict";
const el=id=>document.getElementById(id);
const original=document.createElement("canvas"), ctx=original.getContext("2d",{willReadFrequently:true});
let pixels, autoMode="light", name="", raw, polygons=[], overlay=true, epoch=0;
function draw() {
  const c=el("preview"), g=c.getContext("2d");
  g.clearRect(0,0,c.width,c.height); g.drawImage(original,0,0);
  if (!overlay) return;
  g.lineWidth=Math.max(1,c.width/1200); g.strokeStyle="#adf079"; g.fillStyle="#adf07916";
  for (const points of polygons) {
    g.beginPath(); points.forEach(([x,y],i)=>i ? g.lineTo(x,y):g.moveTo(x,y));
    g.closePath(); g.fill(); g.stroke();
  }
  if (el("vertices").checked) {
    const r=Math.max(1.4,c.width/820); g.fillStyle="#e1ffc0";
    for (const points of polygons) for (const [x,y] of points) g.fillRect(x-r,y-r,2*r,2*r);
  }
}
function update(resegment=true) {
  el("level").textContent=el("threshold").value;
  el("error").textContent=el("tolerance").value+" px";
  try {
    if (resegment || !raw) {
      const mode=el("mode").value;
      const selected=mode==="auto" ? autoMode : mode;
      const threshold=Number(el("threshold").value), mask=new Uint8Array(pixels.length/4);
      for (let i=0;i<mask.length;i++) {
        const k=i*4, a=pixels[k+3], l=.2126*pixels[k]+.7152*pixels[k+1]+.0722*pixels[k+2];
        mask[i]=selected==="alpha" ? a>=threshold : a>0 && (selected==="dark" ? 255-l : l)>=threshold;
      }
      raw=extractContours(mask,original.width,original.height);
      raw.mode=selected;
    }
    const min=Math.max(1,Number(el("minimum").value)||1);
    polygons=raw.rings.filter(r=>r.area>=min).map(r=>simplify(r.points,Number(el("tolerance").value)));
    el("status").textContent=(polygons.length ? ({alpha:"Alpha channel",light:"Light on dark",dark:"Dark on light"}[raw.mode]) : "No islands at these settings.")
      +(raw.holes ? " · "+raw.holes+" interior hole(s) filled in export." : "");
  } catch(e) { raw=null; polygons=[]; el("status").textContent=e.message; }
  el("count").textContent=polygons.reduce((n,p)=>n+p.length,0).toLocaleString();
  el("islands").textContent=polygons.length; el("export").disabled=!polygons.length; draw();
}
function useImage(img,label) {
  const w=img.naturalWidth||img.width,h=img.naturalHeight||img.height;
  if (w*h>16777216 || w>32768 || h>32768) throw Error("Image exceeds the prototype limit of 16 megapixels or 32,768 px per side.");
  original.width=el("preview").width=w; original.height=el("preview").height=h;
  ctx.drawImage(img,0,0); pixels=ctx.getImageData(0,0,w,h).data;
  // Opaque dark outlines can connect translucent light faces in an alpha mask.
  let transparent=0, opaqueDark=0, lightFaces=0;
  for(let i=0;i<pixels.length;i+=4) {
    const a=pixels[i+3], peak=Math.max(pixels[i],pixels[i+1],pixels[i+2]);
    if (!a) transparent++;
    else if (a>=240 && peak<12) opaqueDark++;
    else if (a>=24 && a<240 && peak>=32) lightFaces++;
  }
  const outlined=opaqueDark>32 && lightFaces>4*opaqueDark;
  autoMode=transparent && !outlined ? "alpha" : "light";
  name=label; el("filename").textContent=name; el("dimensions").textContent=w+" × "+h; update();
}
el("file").onchange=async e=>{
  const file=e.target.files[0]; if(!file)return;
  const token=++epoch,url=URL.createObjectURL(file);
  try {const img=new Image(); img.src=url; await img.decode(); if(token===epoch) useImage(img,file.name);}
  catch(err){if(token===epoch) el("status").textContent="Could not open image. "+err.message;}
  finally {URL.revokeObjectURL(url);}
};
for(const id of ["threshold","mode","minimum","tolerance"]) el(id).oninput=()=>update(id==="threshold"||id==="mode");
el("vertices").onchange=draw;
for (const id of ["source","overlay"]) el(id).onclick=()=>{
  overlay=id==="overlay"; el("overlay").setAttribute("aria-pressed",overlay);
  el("source").setAttribute("aria-pressed",!overlay); draw();
};
el("export").onclick=()=>{
  const title=name.replace(/\.[^.]+$/,"")+" - UV map";
  const xml=makePreset(title,original.width,original.height,polygons);
  const url=URL.createObjectURL(new Blob([xml],{type:"application/xml"})), a=document.createElement("a");
  a.href=url; a.download=title+".xml"; a.click(); setTimeout(()=>URL.revokeObjectURL(url),2000);
};
// A synthetic faceted iris exercises concave, triangular and curved boundaries.
const demo=document.createElement("canvas"); demo.width=960; demo.height=600;
const brush=demo.getContext("2d");
brush.translate(480,300);
for(let i=0;i<12;i++){
  brush.save(); brush.rotate(i*Math.PI/6);
  brush.fillStyle=i%2?"#667869":"#758879";
  brush.beginPath(); brush.moveTo(36,-1); brush.lineTo(111,-24); brush.lineTo(186,-9);
  brush.lineTo(152,18); brush.lineTo(90,10); brush.lineTo(65,15); brush.closePath(); brush.fill();
  brush.fillStyle="#4b5d50"; brush.beginPath(); brush.moveTo(171,29); brush.lineTo(246,9);
  brush.lineTo(214,47); brush.closePath(); brush.fill(); brush.restore();
}
brush.fillStyle="#809483"; brush.beginPath(); brush.ellipse(0,0,24,20,0,0,2*Math.PI);brush.fill();
useImage(demo,"Faceted iris · demo");
