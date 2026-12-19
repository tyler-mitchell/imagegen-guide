---
image-guide:
  id: retail
  grid: 3x2
  cells: [original, citrus, cherry, grape, mint, reserve]
  output: { background: "#ffffff" }
references: [branding, packageShape]
schema:
  Input:
    branding: string
    packageShape: string
    brand: string
    product: string
    year: ["number.integer", "@", { default: 1996 }]
input: Input
---

Design a {{ year }} shelf family of miniature {{ product }} products under the name “{{ brand }}”. Borrow the typographic hierarchy and emblem placement from branding. Match the container silhouette, cap, seam and label boundaries of packageShape.

Show each item alone, upright at the same scale and three-quarter angle on white. Let one large emblem and a distinct color identify each variety from across a miniature shop. Keep the brand legible. Avoid fine print.

Top row: original in cream and red, citrus with a yellow sunburst, cherry with paired scarlet fruit.
Bottom row: grape with purple clusters, mint with cool green leaves, premium reserve in deep navy and gold.
Keep the mold identical. Change only the printed wrap and cap color. No props, shelf, price tags or detached pieces.
