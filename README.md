# Contour Studio

Turn a UV map into an editable Resolume Arena Advanced Output preset. Choose a mapper, open an image, check the overlay, and export the XML. Open the exported preset in Arena’s Advanced Output window.

## What this is and isn't

This is an experimental tool I use to handle complex polygon UV maps. It is not battle-tested in professional settings. Use at your own risk.

| Mapper | Use it for | How it works |
| --- | --- | --- |
| [Polygon mapper](https://depereovr.github.io/resolume-uv-tracer/) | Filled islands on a transparent or solid background | Traces each island’s outer edge into a polygon slice. Lower the edge tolerance for detail or raise it for fewer vertices. Interior holes export filled. |
| [Rectangle mapper](https://depereovr.github.io/resolume-uv-tracer/rectangles.html) | Checkerboard stage maps labelled with slice names, positions and dimensions | Reads high-contrast English labels such as `640, 208 // 480 x 480`. Each match becomes a regular rectangular slice. Review the editable table for missed labels or misread digits. |

The rectangle mapper recognizes upright labels and 90° turns in either direction. Width and height follow the slice axes. Left and top locate its rotated footprint. Click a slice to select it, middle-drag to pan, or use **Pan / grab** and drag with the left button. **Reset view** restores the centered fit. Set a separate virtual output size to scale the layout while preserving the input coordinates.

## Running it

Open either mapper in a current desktop browser. Both work on GitHub Pages without an installer or a Windows command file. Your selected image stays on your device. The rectangle mapper downloads its text reader from this site on demand and runs it in a browser worker. GitHub Pages receives ordinary requests for site files.

<details>
<summary>Security and browser OCR dependencies</summary>

- **Hosted OCR.** The project serves its own copies of the OCR engine, WebAssembly modules, Python packages and English model. The browser policy limits the reader's network connections and scripts to this site's origin. The release records each dependency's upstream URL, size and SHA-256 checksum in the [OCR manifest](vendor/ocr/manifest.json). Using the hosted app still requires trusting the published site and its maintainers. Pinned dependencies need periodic security updates.
</details>

## Dependencies and credits

- Polygon tracing uses an independent implementation of the Ramer–Douglas–Peucker simplification algorithm, credited to Urs Ramer, David Douglas and Thomas Peucker.
- The rectangle reader uses [OpenCV](https://opencv.org/), [NumPy](https://numpy.org/) and [Pillow](https://python-pillow.org/) to isolate and prepare label images. [Tesseract OCR](https://github.com/tesseract-ocr/tesseract) recognizes the text using English data distributed by [Tesseract.js](https://github.com/naptha/tessdata).
- Browser OCR runs through [Pyodide](https://pyodide.org/) and Robert Knight’s [tesseract-wasm](https://github.com/robertknight/tesseract-wasm).
- The [KPAX mapping tools](https://github.com/adriaq/kpax-tools-mapping/tree/837be32787ea863066ff7ce21406694eb0e4a5b4), credited to [is-k-pax](https://github.com/is-k-pax), were reviewed as a workflow reference. Contour Studio implements its own tracer and exporter.
- The XML templates were adapted from presets saved by Resolume Arena. The Obsidian Garden Rose and Furality Ultra maps supplied for testing guided development. The public rectangle demo uses an original two-screen layout.

## AI disclosure

DepereoVR specified the mapping workflow and provided test materials and feedback. OpenAI Codex assisted with implementation, documentation, and testing. The exported geometry is calculated from traced edges or recognized label values.
