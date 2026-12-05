"""Local rectangle mapper. Run python serve_rectangles.py and open the printed URL."""
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from io import BytesIO
import json
import mimetypes
from urllib.parse import urlsplit
from rectangle_ocr import recognize
from PIL import Image, UnidentifiedImageError

ROOT = Path(__file__).resolve().parent
FILES = {"/"+name:name for name in ("index.html","rectangles.html","style.css","app.js","rectangles.js",
                                     "rectangle-demo.png","trace.js","arena-template.js","slice-template.js")}
FILES.update({"/":"index.html","/example.png":"local-results/rectangle-example.png"})
class Handler(BaseHTTPRequestHandler):
    def reply(self,code,data,mime):
        self.send_response(code)
        self.send_header("Content-Type",mime)
        self.send_header("Content-Length",str(len(data)))
        self.send_header("Cache-Control","no-store")
        self.end_headers()
        self.wfile.write(data)
    def do_GET(self):
        filename=FILES.get(urlsplit(self.path).path)
        if not filename or not (ROOT/filename).is_file():
            return self.send_error(404)
        self.reply(200,(ROOT/filename).read_bytes(),mimetypes.guess_type(filename)[0] or "application/octet-stream")
    def do_POST(self):
        if self.path!="/recognize": return self.send_error(404)
        origin=self.headers.get("Origin")
        if origin and origin!="http://"+self.headers.get("Host",""): return self.send_error(403)
        if self.headers.get_content_type()!="application/octet-stream": return self.send_error(415)
        try:
            size=int(self.headers.get("Content-Length",0))
            if not 0<size<=32*1024*1024: return self.send_error(413)
            with Image.open(BytesIO(self.rfile.read(size))) as img:
                if img.width*img.height>16777216: return self.send_error(413)
                result=recognize(img)
            self.reply(200,json.dumps(result).encode(),"application/json")
        except (ValueError, OSError, UnidentifiedImageError, Image.DecompressionBombError):
            self.send_error(400,"Unreadable image")
        except RuntimeError:
            self.send_error(503,"Local OCR unavailable")
if __name__=="__main__":
    server=ThreadingHTTPServer(("127.0.0.1",8358),Handler)
    print("http://127.0.0.1:8358/rectangles.html",flush=True)
    server.serve_forever()
