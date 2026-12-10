"use strict";

function escapeXML(s) {
  return s.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g,"").replaceAll("&","&amp;").replaceAll('"',"&quot;").replaceAll("<","&lt;").replaceAll(">","&gt;");
}
function makeArenaXML(title, inputWidth, inputHeight, outputWidth, outputHeight, screenId, layers) {
  const shell = arenaShell.replaceAll("{width}", outputWidth).replaceAll("{height}", outputHeight)
    .replace(/<CurrentCompositionTextureSize[^>]+\/>/, `<CurrentCompositionTextureSize width="${inputWidth}" height="${inputHeight}"/>`)
    .replace("{screenId}", screenId)
    .replace("<polygon-slot />", () => layers.join("\n"))
    .replace("{title}", () => escapeXML(title));
  return '<?xml version="1.0" encoding="utf-8"?>\n' + shell;
}

function downloadArenaXML(title, xml) {
  const url = URL.createObjectURL(new Blob([xml], {type: "application/xml"}));
  const link = document.createElement("a");
  link.href = url;
  link.download = title + ".xml";
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}
