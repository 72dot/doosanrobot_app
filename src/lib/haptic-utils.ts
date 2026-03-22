export function triggerHaptic(pattern: number | number[]) {
  if (typeof window !== 'undefined' && navigator.vibrate) {
    navigator.vibrate(pattern);
  }
}
