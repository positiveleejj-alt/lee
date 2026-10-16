/**
 * 수탁사업비 정리 단독 실행 HTML 만들기
 *   npm run build:html            → standalone/consign-tool.html
 *   node scripts/build-consign-html.mjs <출력경로>
 *
 * 화면·계산 코드(React, SheetJS, ExcelJS 포함)와 스타일을 HTML 한 파일에 넣는다.
 * 인터넷·서버·로그인 없이 PC에서 파일을 더블클릭해 열 수 있다.
 */
import { build } from "esbuild";
import postcss from "postcss";
import tailwind from "@tailwindcss/postcss";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const out = resolve(root, process.argv[2] ?? "standalone/consign-tool.html");

const versionSrc = readFileSync(resolve(root, "src/lib/consign/version.ts"), "utf8");
const version = versionSrc.match(/CONSIGN_VERSION = "([^"]+)"/)?.[1] ?? "0.0.0";

// 1) 스크립트: React·SheetJS·ExcelJS까지 한 덩어리로 (tsconfig의 @/ 경로 별칭을 그대로 씀)
const js = await build({
  entryPoints: [resolve(root, "src/standalone/main.tsx")],
  absWorkingDir: root,
  bundle: true,
  write: false,
  minify: true,
  format: "iife",
  platform: "browser",
  target: ["chrome90", "edge90", "firefox90", "safari15"],
  jsx: "automatic",
  define: { "process.env.NODE_ENV": '"production"' },
  legalComments: "none",
  logLevel: "warning",
  logOverride: { "module-level-directive": "silent" },
});
let script = js.outputFiles[0].text;
// 인라인 <script> 안에서 태그가 끝나 버리지 않도록
script = script.replace(/<\/script/gi, "<\\/script").replace(/<!--/g, "<\\!--");

// 2) 스타일: 웹 앱과 같은 Tailwind 테마에서 쓰는 클래스만 추출
const cssPath = resolve(root, "src/standalone/standalone.css");
const css = (
  await postcss([tailwind({ base: root, optimize: { minify: true } })]).process(readFileSync(cssPath, "utf8"), {
    from: cssPath,
  })
).css;

const html = `<!doctype html>
<html lang="ko">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="generator" content="수탁사업비 정리 v${version}">
<title>수탁사업비 정리 v${version}</title>
<style>${css}</style>
</head>
<body>
<div id="root"></div>
<noscript>이 파일은 자바스크립트가 필요합니다. Chrome 또는 Edge로 여세요.</noscript>
<script>${script}</script>
</body>
</html>
`;

mkdirSync(dirname(out), { recursive: true });
writeFileSync(out, html);
console.log(`${relative(root, out)}  v${version}  ${(Buffer.byteLength(html) / 1024 / 1024).toFixed(2)}MB`);
