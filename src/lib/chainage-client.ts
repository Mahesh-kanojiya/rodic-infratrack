export function formatChainageClient(metres: number): string {
  if (!Number.isFinite(metres) || metres < 0) return "0+000";
  const rounded = Math.round(metres);
  const km = Math.floor(rounded / 1000);
  const rem = rounded % 1000;
  return `${km}+${String(rem).padStart(3, "0")}`;
}

export function formatChainageRangeClient(start: number, end: number): string {
  return `${formatChainageClient(start)} to ${formatChainageClient(end)}`;
}

export function parseChainageClient(input: string): number | null {
  const trimmed = input.trim();
  if (/^\d+$/.test(trimmed)) {
    return Number(trimmed);
  }
  const match = /^(\d+)\+(\d{3})$/.exec(trimmed);
  if (!match) return null;
  return Number(match[1]) * 1000 + Number(match[2]);
}

export function formatLengthKm(start: number, end: number): string {
  return `${((end - start) / 1000).toFixed(3)} km`;
}
