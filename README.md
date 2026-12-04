# Contour Studio

A browser-based UV mask tracer for Resolume Arena. Open index.html directly, choose a raster image and switch between Source and Overlay. The static files also work on GitHub Pages from the root of main. There are no runtime dependencies, network calls or build steps.

## Tracing

Four-connected foreground regions become clockwise pixel-edge contours. Corner-only contact keeps islands separate. Edge tolerance simplifies both arcs of each closed outline using Ramer–Douglas–Peucker distances in source pixels. Zero retains every pixel-edge turn. Minimum island area filters small regions before export. Automatic detection uses alpha for transparent masks and brightness for opaque masks or translucent faces with opaque dark outlines. Override detection and threshold if islands merge or disappear.

The prototype targets filled UV masks. Shared foreground edges merge into one region. Interior holes export filled and the preview reports them. Strong simplification can cut across narrow concavities. Inspect the overlay before export.

## Arena export

Each island becomes one native Polygon under a single virtual screen, using the Arena 7.29 preset structure. Input and output contours share pixel coordinates, winding and vertex order. Both rectangles describe the contour bounds. Image dimensions set the composition texture and virtual output size.

For an import trial, use a spare Arena session or save your existing Advanced Output preset first. Open the generated XML from the Advanced Output preset menu. Check the polygon count, compare Input Selection and Output Transformation, and move one output vertex to confirm the slice is editable.

The independent implementation was informed by the supplied Arena preset and a review of [kpax-tools-mapping](https://github.com/adriaq/kpax-tools-mapping) at commit 837be32787ea863066ff7ce21406694eb0e4a5b4. KPAX provides a segmentation and PSD/SVG conversion workflow. This implementation traces raster masks directly into native polygon layers.
