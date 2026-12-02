/** 빵 사진은 public/breads/<id>.jpg 에 둔다. 파일이 없으면 화면이 이모지로 대신한다. */
export function breadPhotoPath(id: string): string {
  // id는 b01~b64 형태지만, 경로를 벗어나는 문자는 걸러 둔다.
  const safe = id.replace(/[^a-zA-Z0-9_-]/g, "");
  return `/breads/${safe}.jpg`;
}
