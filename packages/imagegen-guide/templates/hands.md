---
image-guide:
  id: hands
  grid: 4x3
  cells: [cupped, relaxed, fist, flat, spread, point, pinch, indexed, thumb, peace, ok, claw]
  output: { background: "#ffffff" }
references: [figure, sculpt]
schema:
  Input:
    figure: string
    sculpt: string
    side: ["'left' | 'right'", "@", { default: right }]
    finish?: string
input: Input
---

Photograph twelve interchangeable {{ side }} hands for the figure. Use the figure for scale, color and proportions. Use the sculpt for the exact wrist rim, open grip and molded finger detail.
<$show if={finish}>Apply this finish to every piece: {{ finish }}.</$show>

Keep the same camera, soft highlights and magnification. Show each complete part against seamless white. Keep the flat wrist cuff visible at the top center in all twelve cells. End at the cuff. Omit pegs, arms, held objects and cast shadows.

Top row, left to right: open C grip matching the sculpt with daylight between fingertips and thumb, relaxed hanging fingers, tight fist with thumb outside, flat hand with fingers together.
Middle row: all five digits spread, index pointing down, precision pinch, open handle grip with straight index along the side and three curled fingers.
Bottom row: four fingers folded and thumb extended sideways, two-finger V, thumb and index touching in a ring with three fingers extended, wide claw grasp.
