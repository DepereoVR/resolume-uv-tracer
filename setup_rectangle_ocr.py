"""Install the local OCR dependencies for the rectangle prototype (Windows Python 3.10)."""
import gzip
import hashlib
import io
from pathlib import Path
import subprocess
import sys
import tarfile
import urllib.request

target=Path(__file__).resolve().parent/"local-results"/"ocr-runtime"
target.mkdir(parents=True,exist_ok=True)
subprocess.run([sys.executable,"-m","pip","install","--only-binary=:all:","--target",str(target),
                "tesserocr==2.13.0","opencv-python==4.11.0.86","numpy<2.3","Pillow>=10,<13"],check=True)
url="https://registry.npmjs.org/@tesseract.js-data/eng/-/eng-1.0.0.tgz"
with urllib.request.urlopen(url,timeout=60) as response:
    with tarfile.open(fileobj=io.BytesIO(response.read())) as tar:
        model=gzip.decompress(tar.extractfile("package/4.0.0_best_int/eng.traineddata.gz").read())
if hashlib.sha256(model).hexdigest()!="5dc5d8d640a212c9d6184921ba103b186f50e0fed9ee716c53e6b312b400d747":
    raise RuntimeError("Unexpected English model checksum")
(target/"eng.traineddata").write_bytes(model)
