export function sailThrustFraction(windSpeedKt: number, windFromDeg: number, headingDeg: number): number {
  // Rule 1: return 0 if any argument is not finite or windSpeedKt <= 0
  if (!Number.isFinite(windSpeedKt) || !Number.isFinite(windFromDeg) || !Number.isFinite(headingDeg) || windSpeedKt <= 0) {
    return 0;
  }

  // Rule 2: calculate relative wind angle (0 = head to wind, 180 = dead downwind)
  const rel = Math.abs(((((windFromDeg - headingDeg + 540) % 360) + 360) % 360) - 180);

  // Rule 3: return 0 if in irons (< 35 degrees apparent wind)
  if (rel < 35) {
    return 0;
  }

  // Rule 4: compute thrust fraction with cap at 1.2
  return Math.min(1.2, (windSpeedKt / 15) ** 2) * (0.55 + 0.45 * Math.sin(rel * Math.PI / 180));
}
