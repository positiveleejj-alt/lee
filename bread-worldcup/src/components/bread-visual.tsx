"use client";

import { useState } from "react";
import type { Bread } from "@/data/breads";
import { breadPhotoPath } from "@/lib/photo";

/**
 * public/breads/<id>.jpg 사진이 있으면 보여 주고, 없거나 못 불러오면 이모지로 대신한다.
 * 빵이 바뀌면 이전 실패 상태가 남지 않도록 호출하는 쪽에서 key={bread.id}를 준다.
 */
export function BreadVisual({
  bread,
  emojiClassName,
  photoClassName,
}: {
  bread: Bread;
  emojiClassName: string;
  photoClassName: string;
}) {
  const [failed, setFailed] = useState(false);

  if (failed) {
    return (
      <span className={emojiClassName} aria-hidden>
        {bread.emoji}
      </span>
    );
  }
  return (
    // 사진 크기를 미리 알 수 없고 없을 수도 있어서 일반 img를 쓴다.
    // eslint-disable-next-line @next/next/no-img-element
    <img
      ref={(el) => {
        // 하이드레이션 전에 이미 실패한 요청은 onError가 놓칠 수 있어 마운트 시 한 번 더 확인한다.
        if (el && el.complete && el.naturalWidth === 0) setFailed(true);
      }}
      src={breadPhotoPath(bread.id)}
      alt={`${bread.shop} ${bread.name}`}
      className={photoClassName}
      onError={() => setFailed(true)}
      draggable={false}
    />
  );
}
