"use strict";

// Follow exposed pixel edges clockwise. At a diagonal contact, keep the
// foreground on the right so two corner-touching islands stay separate.
function extractContours(mask, width, height) {
  const stride = width + 1, edges = new Map();
  function add(key, dir) { edges.set(key, (edges.get(key) || 0) | (1 << dir)); }
  for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) {
    const i = y * width + x;
    if (!mask[i]) continue;
    const key = y * stride + x;
    if (!y || !mask[i-width]) add(key, 0);
    if (x+1 === width || !mask[i+1]) add(key+1, 1);
    if (y+1 === height || !mask[i+width]) add(key+stride+1, 2);
    if (!x || !mask[i-1]) add(key+stride, 3);
    if (edges.size > 500000) throw Error("Too many edges. Try a cleaner mask or a smaller image.");
  }
  const offsets = [1, stride, -1, -stride], rings = [];
  let holes = 0;
  for (const start of edges.keys()) {
    while (edges.has(start)) {
      let key = start, dir = Math.log2(edges.get(key) & -edges.get(key)), area2 = 0;
      const corners = [[key % stride, Math.floor(key / stride)]];
      do {
        const remaining = edges.get(key) ^ (1 << dir);
        if (remaining) edges.set(key, remaining); else edges.delete(key);
        const next = key + offsets[dir];
        const x = key % stride, y = Math.floor(key / stride);
        area2 += x * Math.floor(next / stride) - y * (next % stride);
        const choices = edges.get(next) || 0;
        if (next === start) break;
        const nextDir = [(dir+1)%4, dir, (dir+3)%4, (dir+2)%4].find(d => choices & (1<<d));
        if (nextDir === undefined) throw Error("Open contour in mask.");
        if (dir !== nextDir) corners.push([next % stride, Math.floor(next / stride)]);
        key = next; dir = nextDir;
      } while (true);
      if (area2 > 0) rings.push({points:corners, area:area2/2});
      else holes++;
    }
  }
  return {rings, holes};
}

function distanceSquared(p, a, b) {
  const dx=b[0]-a[0], dy=b[1]-a[1];
  const t=Math.max(0,Math.min(1,((p[0]-a[0])*dx+(p[1]-a[1])*dy)/(dx*dx+dy*dy || 1)));
  return (p[0]-a[0]-t*dx)**2 + (p[1]-a[1]-t*dy)**2;
}

// Split a closed contour at its farthest point, then simplify both arcs.
function simplify(points, tolerance) {
  if (!tolerance || points.length<=3) return points;
  const n=points.length, path=[...points, points[0]], keep=new Set([0]);
  let split=1;
  for (let i=2;i<n;i++) if (distanceSquared(path[i],path[0],path[0]) >
    distanceSquared(path[split],path[0],path[0])) split=i;
  keep.add(split);
  const stack=[[0,split],[split,n]];
  while (stack.length) {
    const [a,b]=stack.pop();
    let best=tolerance*tolerance, index=-1;
    for (let i=a+1;i<b;i++) {
      const d=distanceSquared(path[i],path[a],path[b]);
      if (d>best) { best=d; index=i; }
    }
    if (index>=0) {keep.add(index); stack.push([a,index],[index,b]);}
  }
  const result=points.filter((_,i)=>keep.has(i));
  return result.length>=3 ? result : simplify(points,tolerance/2);
}

function escapeXML(s) {
  return s.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g,"").replaceAll("&","&amp;").replaceAll('"',"&quot;").replaceAll("<","&lt;").replaceAll(">","&gt;");
}
function makePreset(title, width, height, polygons) {
  const vertex=([x,y])=>`<v x="${x}" y="${y}"/>`;
  const base=Date.now(), layers=polygons.map((points,i)=>{
    let left=width, top=height, right=0, bottom=0;
    for (const [x,y] of points) { left=Math.min(left,x); right=Math.max(right,x); top=Math.min(top,y); bottom=Math.max(bottom,y); }
    const rect=[[left,top],[right,top],[right,bottom],[left,bottom]].map(vertex).join("");
    const contour=`<points>${points.map(vertex).join("")}</points><segments>${"L".repeat(points.length)}</segments>`;
    const geo=["Input","Output"].map(k=>`<${k}Rect orientation="0">${rect}</${k}Rect>`).join("")
      + ["Input","Output"].map(k=>`<${k}Contour closed="1">${contour}</${k}Contour>`).join("");
    return arenaPolygon.replace("{id}",base+i+1).replace("{label}","Island "+String(i+1).padStart(3,"0")).replace("<geometry-slot />",geo);
  });
  return '<?xml version="1.0" encoding="utf-8"?>\n'+arenaShell.replaceAll("{width}",width).replaceAll("{height}",height)
    .replace("{screenId}",base).replace("<polygon-slot />",()=>layers.join("\n")).replace("{title}",()=>escapeXML(title));
}
