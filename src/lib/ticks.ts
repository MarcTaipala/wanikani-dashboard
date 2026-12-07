/**
 * Three clean y-axis ticks (0, step, 2×step) whose top covers `max`.
 * Steps are whole numbers from the 1 / 2 / 2.5 / 5 × 10ⁿ family.
 */
export function niceTicks(max: number): [number, number, number] {
  if (!(max > 0)) return [0, 5, 10]
  const target = max / 2
  const pow = 10 ** Math.floor(Math.log10(target))
  const step = [1, 2, 2.5, 5, 10].map((m) => m * pow).find((s) => s >= target) ?? 10 * pow
  const whole = Math.max(1, Math.ceil(step))
  return [0, whole, whole * 2]
}
