---
references: [shape, finish]
schema:
  Input:
    shape: string
    finish: string
    subject: string
    view: ["string", "@", { default: "front three-quarter view, slightly above" }]
    preserve?: string
input: Input
---

Photograph one isolated {{ subject }} for 3D reconstruction. Use shape for geometry and proportions. Take only the material, color and surface finish from finish.
<$show if={preserve}>Preserve these features exactly: {{ preserve }}.</$show>

Camera: {{ view }}. Keep perspective gentle. Use a broad key light and a soft fill so the silhouette, changes of plane and recessed details remain visible. Show the entire object with clear space on every side. Use pure white around it, with no floor shadow, captions, comparison panels or accessories.
