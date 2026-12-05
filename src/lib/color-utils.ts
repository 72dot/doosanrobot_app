/**
 * CSS 변수 문자열(예: 'var(--color-doosan-primary)' 또는 '--color-doosan-primary')을
 * 실제 계산된 색상 값(Hex/RGB 등)으로 변환합니다.
 * 일반 색상 문자열이 전달되면 그대로 반환합니다.
 */
export function resolveCssColor(color: string | undefined, fallback = '#ffffff'): string {
  if (!color) {
    return resolveCssColorValue(fallback, '#ffffff');
  }

  return resolveCssColorValue(color, fallback);
}

function resolveCssColorValue(value: string, fallback: string): string {
  const trimmed = value.trim();
  if (!trimmed) {
    return fallback;
  }

  let varName: string | null = null;

  if (trimmed.startsWith('var(') && trimmed.endsWith(')')) {
    const inner = trimmed.slice(4, -1).trim();
    const commaIdx = inner.indexOf(',');
    varName = (commaIdx !== -1 ? inner.slice(0, commaIdx) : inner).trim();
  } else if (trimmed.startsWith('--')) {
    varName = trimmed;
  }

  if (varName) {
    if (typeof window === 'undefined' || typeof document === 'undefined') {
      return fallback;
    }
    const resolved = getComputedStyle(document.documentElement).getPropertyValue(varName).trim();
    if (resolved) {
      return resolved;
    }
    return fallback;
  }

  return trimmed;
}
