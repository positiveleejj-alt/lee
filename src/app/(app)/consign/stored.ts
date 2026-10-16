import { useSyncExternalStore } from "react";

/*
 * 브라우저 저장소(localStorage)에 둔 작은 값들 (기준 설정, 준비 체크 등).
 * PC에 저장한 HTML 파일처럼 저장소가 막힌 환경에서는 메모리 값으로만 동작한다.
 */
const cache = new Map<string, string | null>();
const listeners = new Set<() => void>();

export function readStored(key: string): string | null {
  if (!cache.has(key)) {
    let value: string | null = null;
    try {
      value = localStorage.getItem(key);
    } catch {
      value = null;
    }
    cache.set(key, value);
  }
  return cache.get(key) ?? null;
}

export function writeStored(key: string, value: string) {
  cache.set(key, value);
  try {
    localStorage.setItem(key, value);
  } catch {
    /* 저장 불가 환경은 메모리 값만 쓴다 */
  }
  listeners.forEach((cb) => cb());
}

function subscribe(cb: () => void) {
  listeners.add(cb);
  return () => {
    listeners.delete(cb);
  };
}

/** 저장된 문자열 값 (서버 렌더링 때는 null) */
export function useStored(key: string): string | null {
  return useSyncExternalStore(subscribe, () => readStored(key), () => null);
}
