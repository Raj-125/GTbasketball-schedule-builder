export function zscore(values) {
  const nums = values.map((v) => (Number.isFinite(v) ? v : null));
  const valid = nums.filter((v) => v != null);
  if (valid.length < 2) return nums.map(() => 0);

  const mean = valid.reduce((s, v) => s + v, 0) / valid.length;
  const variance =
    valid.reduce((s, v) => s + (v - mean) ** 2, 0) / valid.length;
  const std = Math.sqrt(variance);
  if (std === 0) return nums.map(() => 0);

  return nums.map((v) => (v == null ? 0 : (v - mean) / std));
}
