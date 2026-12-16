export const LINES = [
  [0, 0, 0, 0, 0, 0, 0],
  [1, 1, 1, 1, 1, 1, 1],
  [2, 2, 2, 2, 2, 2, 2],
  [0, 1, 2, 1, 0, 1, 2],
  [2, 1, 0, 1, 2, 1, 0],
]
export const NAMES = ['Top', 'Middle', 'Bottom', 'Zigzag', 'Inverted Zigzag']

export const combinations = LINES.flatMap((_, i) =>
  LINES.flatMap((_, j) => LINES.flatMap((_, k) => (i < j && j < k ? [[i, j, k]] : []))),
)
