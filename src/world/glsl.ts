/** A number the way a shader wants it: always with a point. For sums that exist both here and in a shader. */
export const float = (v: number): string => (Number.isInteger(v) ? v.toFixed(1) : String(v));
