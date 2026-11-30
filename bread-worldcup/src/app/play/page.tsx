import type { Metadata } from "next";
import { PlayClient } from "./play-client";

export const metadata: Metadata = { title: "빵 월드컵 진행 중" };

export default function PlayPage() {
  return <PlayClient />;
}
