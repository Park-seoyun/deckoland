// Legacy kind IDs remain stable in saves, but now identify silhouettes only.
const legacyColors: Record<string, string> = {
  red: '#df6351',
  yellow: '#e9ad52',
  blue: '#557cca',
  green: '#8fa65b',
};

export const SHAPE_NAMES: Record<string, string> = {
  red: '둥근형',
  yellow: '물결형',
  blue: '긴형',
  green: '납작형',
};

export const AVATAR_COLOR_PATTERN = /^#[0-9a-f]{6}$/i;
export function avatarColor(value: unknown, shape = 'red'): string {
  return typeof value === 'string' && AVATAR_COLOR_PATTERN.test(value)
    ? value.toLowerCase()
    : (legacyColors[shape] ?? legacyColors.red!);
}
