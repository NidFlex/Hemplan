export function shade(color: string, factor: number): string {
  const match = /^#([0-9a-f]{6})$/i.exec(color);
  if (!match) return color;
  const value = Number.parseInt(match[1], 16);
  const red = Math.min(255, Math.round(((value >> 16) & 255) * factor));
  const green = Math.min(255, Math.round(((value >> 8) & 255) * factor));
  const blue = Math.min(255, Math.round((value & 255) * factor));
  return `rgb(${red} ${green} ${blue})`;
}

export function mixColor(first: string, second: string, factor: number): string {
  const firstHex = Number.parseInt(first.slice(1), 16);
  const secondHex = Number.parseInt(second.slice(1), 16);
  const channels = [16, 8, 0].map(shift => {
    const start = (firstHex >> shift) & 255;
    const end = (secondHex >> shift) & 255;
    return Math.max(0, Math.min(255, Math.round(start + (end - start) * factor))).toString(16).padStart(2, '0');
  });
  return `#${channels.join('')}`;
}