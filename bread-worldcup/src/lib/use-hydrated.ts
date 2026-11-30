"use client";

import { useSyncExternalStore } from "react";

const subscribe = () => () => {};

/** 서버 렌더링과 첫 하이드레이션에서는 false, 이후 클라이언트에서는 true. localStorage를 읽는 컴포넌트를 감쌀 때 쓴다. */
export function useHydrated(): boolean {
  return useSyncExternalStore(
    subscribe,
    () => true,
    () => false,
  );
}
