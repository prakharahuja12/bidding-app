export function computeClockOffsetMs(serverNowIso: string, clientNowMs = Date.now()): number {
  const parsed = Date.parse(serverNowIso);
  if (Number.isNaN(parsed)) return 0;
  return parsed - clientNowMs;
}

export function computeRemainingSeconds(
  endsAtIso: string | null,
  pausedRemainingMs: number | null,
  isPaused: boolean,
  clockOffsetMs: number,
  clientNowMs = Date.now(),
): number {
  if (isPaused && pausedRemainingMs !== null) {
    return Math.max(0, Math.ceil(pausedRemainingMs / 1000));
  }
  if (!endsAtIso) return 0;
  const endsAtMs = Date.parse(endsAtIso);
  if (Number.isNaN(endsAtMs)) return 0;
  const estimatedServerNow = clientNowMs + clockOffsetMs;
  return Math.max(0, Math.ceil((endsAtMs - estimatedServerNow) / 1000));
}
