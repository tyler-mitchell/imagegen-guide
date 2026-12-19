---
image-guide:
  id: footwear
  grid: 3x2
  cells: [sneaker, work-boot, combat-boot, oxford, slip-on, sandal]
  output: { background: "#ffffff" }
references: [foot, collection]
schema:
  Input:
    foot: string
    collection: string
    side: ["'left' | 'right'", "@", { default: left }]
    palette?: string
input: Input
---

Photograph six alternate {{ side }} foot castings for one toy. Match the length, toe direction, heel position and ankle interface of foot. Match the period, colors and level of detail of collection.
<$show if={palette}>Use this color direction: {{ palette }}.</$show>

Top row: a paneled court sneaker with crossed laces, a round-toe work boot with a padded collar, a combat boot with an ankle strap and deep tread.
Bottom row: a polished cap-toe Oxford with a low stacked heel, a simple slip-on with elastic gussets and a rubber sidewall, a two-strap sports sandal with all five molded toes visible.

Show one wearable part per cell at the same magnification against pure white. Keep the sole and heel on the same baseline. Use a slightly elevated three-quarter view that shows the ankle opening and the full sole edge. Mold laces and buckles against the surface. No free ends, detached pieces, legs, pegs, text or shadows.
