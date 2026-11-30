/** 같은 클릭/탭이 여러 번 들어와도 선택이 한 번만 반영되도록, 마지막으로 받아들인 시각부터 minGapMs 동안은 거절한다. */
export function createPickGuard(
  minGapMs: number,
  now: () => number = () => performance.now(),
): () => boolean {
  let last = -Infinity;
  return () => {
    const t = now();
    if (t - last < minGapMs) return false;
    last = t;
    return true;
  };
}
