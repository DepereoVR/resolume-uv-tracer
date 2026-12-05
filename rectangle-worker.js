// Image bytes and recognized labels stay inside this worker.
const runtimeRoot="https://cdn.jsdelivr.net/pyodide/v0.27.7/full/";
const modelURL="https://cdn.jsdelivr.net/npm/@tesseract.js-data/eng@1.0.0/4.0.0_best_int/eng.traineddata.gz";
async function fetchOK(url){
  const response=await fetch(url);
  if(!response.ok)throw Error("Could not load "+url.split("/").pop()+" ("+response.status+")");
  return response;
}
self.onmessage=async ({data:file})=>{
  let engine;
  try{
    postMessage({status:"Loading the browser OCR engine and English model…"});
    importScripts(runtimeRoot+"pyodide.js");
    const [py,tess,model,source]=await Promise.all([
      loadPyodide({indexURL:runtimeRoot}),
      import("https://cdn.jsdelivr.net/npm/tesseract-wasm@0.11.0/dist/lib.js"),
      fetchOK(modelURL).then(r=>new Response(r.body.pipeThrough(new DecompressionStream("gzip"))).arrayBuffer()),
      fetchOK("rectangle_ocr.py").then(r=>r.text())
    ]);
    [engine]=await Promise.all([tess.createOCREngine(),py.loadPackage(["opencv-python","pillow"])]);
    engine.loadModel(model);engine.setVariable("tessedit_pageseg_mode","7");
    py.FS.writeFile("/tmp/rectangle_ocr.py",source);
    py.FS.writeFile("/tmp/input",new Uint8Array(await file.arrayBuffer()));
    py.globals.set("read_tile",(bytes,width,height)=>{
      const view=bytes.getBuffer("u8");
      try{
        const rgba=new Uint8ClampedArray(width*height*4);
        for(let i=0;i<view.data.length;i++){
          const k=4*i;rgba[k]=rgba[k+1]=rgba[k+2]=view.data[i];rgba[k+3]=255;
        }
        engine.loadImage(new ImageData(rgba,width,height));
        return engine.getText();
      }finally{view.release();}
    });
    postMessage({status:"Reading horizontal and rotated labels…"});
    const serialized=py.runPython(`
import sys, json
sys.path.insert(0,"/tmp")
from rectangle_ocr import assemble, read_lines
from PIL import Image
import numpy as np
def read(line):
    return read_tile(memoryview(line), line.shape[1], line.shape[0]), 0
with Image.open("/tmp/input") as img:
    result=assemble(read_lines(read,np.asarray(img.convert("RGB"))))
json.dumps(result)
`);
    postMessage({rows:JSON.parse(serialized)});
  }catch(e){postMessage({error:"Browser OCR failed. "+e.message});}
  finally{if(engine)engine.destroy();}
};
