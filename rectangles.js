"use strict";
const $=id=>document.getElementById(id);
const fields=["name","left","top","width","height","rotation"];
let rows=[], image=null, title="", active=-1, overlay=true, sequence=0, busy=false;
const num=id=>Number($(id).value);
const dimOK=n=>Number.isInteger(n)&&n>=1&&n<=32768;
// Left and top locate the rotated footprint. Width and height follow the slice axes.
function corners(r){
  const angle=(r.rotation || 0)*Math.PI/180;
  const cos=Math.cos(angle),sin=Math.sin(angle);
  const u=[r.width*cos,r.width*sin],v=[-r.height*sin,r.height*cos];
  const offsets=[[0,0],u,[u[0]+v[0],u[1]+v[1]],v];
  const minX=Math.min(...offsets.map(p=>p[0])),minY=Math.min(...offsets.map(p=>p[1]));
  return offsets.map(([x,y])=>[r.left+x-minX,r.top+y-minY].map(n=>Math.round(n*1e9)/1e9));
}
function valid(r){
  return r.name.trim() && ["left","top","width","height"].every(k=>Number.isInteger(r[k])) &&
    Number.isFinite(r.rotation ?? 0) && r.width>0 && r.height>0 && r.left>=0 && r.top>=0 &&
    corners(r).every(([x,y])=>x<=num("iw")+1e-7 && y<=num("ih")+1e-7);
}
function draw(){
  if(!image)return;
  const c=$("preview"),g=c.getContext("2d");
  g.clearRect(0,0,c.width,c.height);g.drawImage(image,0,0);
  if(!overlay || !num("iw") || !num("ih"))return;
  const displayScale=c.width/(c.getBoundingClientRect().width || c.width);
  const order=rows.map((_,i)=>i).filter(i=>i!==active);
  if(active>=0)order.push(active);
  for(const i of order){
    const r=rows[i];if(!valid(r))continue;
    g.beginPath();
    corners(r).forEach(([x,y],j)=>g[j?"lineTo":"moveTo"](x*c.width/num("iw"),y*c.height/num("ih")));
    g.closePath();g.fillStyle=i===active?"rgba(255,248,154,.53)":"rgba(191,227,255,.27)";g.fill();
    g.lineJoin="round";g.lineWidth=(i===active?5:3.5)*displayScale;g.strokeStyle="#182223";g.stroke();
    g.lineWidth=(i===active?3:1.8)*displayScale;g.strokeStyle=i===active?"#fff090":"#d7ffb7";g.stroke();
  }
}
function refresh(){
  if($("match").checked){$("ow").value=$("iw").value;$("oh").value=$("ih").value;}
  $("ow").disabled=$("oh").disabled=$("match").checked;
  const goodSize=["iw","ih","ow","oh"].every(id=>dimOK(num(id)));
  const errors=rows.filter(r=>!valid(r)).length;
  $("heading").textContent="Slices · "+rows.length+(errors?" · "+errors+" invalid":"");
  $("export").disabled=busy||!rows.length||!goodSize||!!errors;
  $("add").disabled=busy||!image;
  Array.from($("rows").children).forEach((tr,i)=>{
    tr.classList.toggle("active",i===active);
    tr.classList.toggle("invalid",!valid(rows[i]));
  });
  draw();
}
function render(){
  $("rows").replaceChildren();
  rows.forEach((r,i)=>{
    const tr=$("rows").insertRow();
    for(const key of fields){
      const input=document.createElement("input");input.type=key==="name"?"text":"number";
      if(key==="rotation")input.step="any";
      else if(key!=="name")input.min=["width","height"].includes(key)?"1":"0";
      input.value=r[key];input.setAttribute("aria-label",key+" for slice "+(i+1));
      input.onfocus=()=>{active=i;refresh();};
      input.oninput=()=>{r[key]=key==="name"?input.value:input.valueAsNumber;refresh();};
      tr.insertCell().append(input);
    }
    const del=document.createElement("button");del.textContent="Remove";
    del.onclick=()=>{rows.splice(i,1);active=-1;render();};
    tr.insertCell().append(del);
  });
  refresh();
}
const localOCR=location.hostname==="127.0.0.1" && location.port==="8358";
if(localOCR) $("imagePrivacy").textContent="Your image stays on this device. The local Windows reader processes it.";
let pendingWorker;
async function readLabels(file){
  if(localOCR){
    const response=await fetch("/recognize",{method:"POST",headers:{"Content-Type":"application/octet-stream"},body:file});
    if(!response.ok)throw Error("The local label reader could not process this image.");
    return response.json();
  }
  if(location.protocol==="file:")throw Error("Open the hosted mapper or run Start-Rectangle-Mapper.cmd for label recognition.");
  return new Promise((resolve,reject)=>{
    // Blob workers inherit the creating document's CSP on static hosts.
    const projectBase=new URL("./",location.href).href;
    const bootstrap="const projectBase="+JSON.stringify(projectBase)+";importScripts(new URL('rectangle-worker.js',projectBase).href);";
    const address=URL.createObjectURL(new Blob([bootstrap],{type:"text/javascript"}));
    const worker=new Worker(address);
    function finish(callback,value){worker.terminate();URL.revokeObjectURL(address);pendingWorker=null;callback(value);}
    pendingWorker=()=>finish(reject,new Error("Image replaced"));
    worker.onerror=e=>finish(reject,new Error(e.message||"Browser OCR failed to load."));
    worker.onmessage=({data})=>{
      if(data.status)$("message").textContent=data.status;
      else if(data.error)finish(reject,new Error(data.error));
      else finish(resolve,data.rows);
    };
    worker.postMessage(file);
  });
}
async function load(getFile,label){
  if(pendingWorker)pendingWorker();
  const token=++sequence;busy=true;image=null;resetView();rows=[];active=-1;render();
  $("preview").hidden=true;$("empty").hidden=false;$("filename").textContent=label;$("pixelSize").textContent="";
  $("message").textContent="Reading labels…";let url;
  try{
    const file=await getFile();url=URL.createObjectURL(file);
    const img=new Image();img.src=url;await img.decode();if(token!==sequence)return;
    if(img.width*img.height>16777216 || file.size>32*1024*1024)throw Error("The local reader supports up to 16 megapixels and 32 MiB.");
    image=img;title=label.replace(/\.[^.]+$/,"");
    $("iw").value=img.width;$("ih").value=img.height;$("preview").width=img.width;$("preview").height=img.height;
    $("preview").hidden=false;$("empty").hidden=true;$("pixelSize").textContent=img.width+" × "+img.height;refresh();
    const result=await readLabels(file);if(token!==sequence)return;rows=result.map(r=>({...r,rotation:r.rotation ?? 0}));
    $("message").textContent=result.length?"Select a field to highlight its rectangle. Review the labels and add any missed slices.":"No complete slice labels found. You can add slices manually.";
  }catch(err){if(token===sequence)$("message").textContent=err.message;}
  finally{if(url)URL.revokeObjectURL(url);if(token===sequence){busy=false;render();}}
}
$("file").onchange=e=>{const f=e.target.files[0];if(f)load(()=>f,f.name);};
if(!localOCR)$("example").textContent="Open example map";
$("example").onclick=()=>load(async()=>{
  let r=await fetch(localOCR?"/example.png":"rectangle-demo.png");
  if(!r.ok && localOCR)r=await fetch("rectangle-demo.png");
  if(!r.ok)throw Error("Example unavailable. Open an image from your computer.");
  return r.blob();
},localOCR?"Example map.png":"Stage layout.png");
for(const id of ["iw","ih","ow","oh","match"])$(id).oninput=refresh;
for(const id of ["source","overlay"])$(id).onclick=()=>{overlay=id==="overlay";$("source").setAttribute("aria-pressed",!overlay);$("overlay").setAttribute("aria-pressed",overlay);draw();};
$("add").onclick=()=>{rows.push({name:"New slice",left:0,top:0,width:1,height:1,rotation:0});active=rows.length-1;render();$("rows").lastChild.querySelector("input").focus();};
const viewport=$("viewport"), preview=$("preview");
let mode="select", panX=0, panY=0, gesture=null;
function applyView(){
  preview.style.transform="translate("+panX+"px,"+panY+"px) scale("+num("zoom")/100+")";
  $("zoomValue").value=num("zoom")+"%";
  draw();
}
function resetView(){panX=panY=0;$("zoom").value=100;applyView();}
$("resetView").onclick=resetView;
$("zoom").oninput=applyView;
for(const [id,value] of [["selectMode","select"],["panMode","pan"]]){
  $(id).onclick=()=>{
    mode=value;viewport.dataset.mode=mode;
    $("selectMode").setAttribute("aria-pressed",mode==="select");
    $("panMode").setAttribute("aria-pressed",mode==="pan");
  };
}
function selectAt(event){
  const box=preview.getBoundingClientRect();
  const x=(event.clientX-box.left)/box.width*num("iw"),y=(event.clientY-box.top)/box.height*num("ih");
  active=rows.findLastIndex(r=>{
    if(!valid(r))return false;
    const points=corners(r);
    return points.every(([a,b],i)=>{
      const [c,d]=points[(i+1)%4];return (c-a)*(y-b)-(d-b)*(x-a)>=-1e-7;
    });
  });
  refresh();
  if(active>=0){
    const tr=$("rows").children[active],list=tr.closest(".scroll");
    list.scrollTop+=tr.getBoundingClientRect().top-list.getBoundingClientRect().top-list.clientHeight/2;
  }
}
viewport.onpointerdown=e=>{
  if(!image || gesture || ![0,1].includes(e.button))return;
  e.preventDefault();viewport.setPointerCapture(e.pointerId);
  gesture={id:e.pointerId,x:e.clientX,y:e.clientY,startX:panX,startY:panY,pan:e.button===1 || mode==="pan",dragged:false,button:e.button};
  if(gesture.pan)viewport.classList.add("dragging");
};
viewport.onpointermove=e=>{
  if(gesture?.id!==e.pointerId)return;
  const dx=e.clientX-gesture.x,dy=e.clientY-gesture.y;
  if(Math.hypot(dx,dy)>3)gesture.dragged=true;
  if(gesture.pan && gesture.dragged){
    panX=gesture.startX+dx;panY=gesture.startY+dy;
    preview.style.transform="translate("+panX+"px,"+panY+"px) scale("+num("zoom")/100+")";
  }
};
function endGesture(e){
  if(gesture?.id!==e.pointerId)return;
  if(e.type==="pointerup" && gesture.button===0 && !gesture.dragged)selectAt(e);
  gesture=null;viewport.classList.remove("dragging");
}
viewport.onpointerup=viewport.onpointercancel=viewport.onlostpointercapture=endGesture;
viewport.onauxclick=e=>{if(e.button===1)e.preventDefault();};
new ResizeObserver(()=>draw()).observe(viewport);
function rectangleXML(name,iw,ih,ow,oh,slices){
  const vertex=(x,y)=>`<v x="${x}" y="${y}"/>`;
  const base=Date.now();
  const layers=slices.map((r,i)=>{
    const points=corners(r), scaled=points.map(([x,y])=>[x*ow/iw,y*oh/ih]);
    const input=points.map(p=>vertex(...p)).join(""),output=scaled.map(p=>vertex(...p)).join("");
    const inputAngle=(r.rotation || 0)*Math.PI/180;
    const [origin,right,,bottom]=scaled;
    const outputAngle=Math.atan2(right[1]-origin[1],right[0]-origin[0]);
    const grid=[];
    for(let j=0;j<4;j++)for(let k=0;k<4;k++){
      grid.push(vertex(...origin.map((n,axis)=>n+(right[axis]-n)*k/3+(bottom[axis]-n)*j/3)));
    }
    const geometry=`<InputRect orientation="${inputAngle}">${input}</InputRect><OutputRect orientation="${outputAngle}">${output}</OutputRect><Warper><Params name="Warper"><ParamChoice name="Point Mode" default="PM_LINEAR" value="PM_LINEAR" storeChoices="0"/><Param name="Flip" T="UINT8" default="0" value="0"/></Params><BezierWarper controlWidth="4" controlHeight="4"><vertices>${grid.join("")}</vertices></BezierWarper><Homography><src>${output}</src><dst>${output}</dst></Homography></Warper>`;
    return sliceTemplate.replace("{id}",base+i+1).replace("<rect-geometry />",()=>geometry).replace("{label}",()=>escapeXML(r.name));
  });
  const shell=arenaShell.replace(/<CurrentCompositionTextureSize[^>]+\/>/,`<CurrentCompositionTextureSize width="${iw}" height="${ih}"/>`)
    .replaceAll("{width}",ow).replaceAll("{height}",oh).replace("{screenId}",base).replace("{title}",()=>escapeXML(name));
  return '<?xml version="1.0" encoding="utf-8"?>\n'+shell.replace("<polygon-slot />",()=>layers.join("\n"));
}
$("export").onclick=()=>{
  const name=title+" - rectangles",xml=rectangleXML(name,num("iw"),num("ih"),num("ow"),num("oh"),rows);
  const url=URL.createObjectURL(new Blob([xml],{type:"application/xml"})),a=document.createElement("a");
  a.href=url;a.download=name+".xml";a.click();setTimeout(()=>URL.revokeObjectURL(url),2000);
};
