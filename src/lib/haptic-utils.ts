export function triggerHaptic(pattern: number | number[] = 50) {
  if (typeof window !== 'undefined' && typeof navigator !== 'undefined' && 'vibrate' in navigator) {
    try {
      navigator.vibrate(pattern);
    } catch {
      // Ignore vibration error in non-supported devices or environments
    }
  }
}
