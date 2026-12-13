import test from "node:test";
import assert from "node:assert/strict";
import { prepareTexSource } from "../src/tex-source.ts";

// The pinned engine's Node entry, reading the same bundled TeX resources the
// Worker build fetches from the plugin's assets. The declarations in
// src/vendor.d.ts describe only the browser entry.
const engine = await import("isomorphic-tikzjax") as unknown as {
  NodeResourceLoader: new () => object;
  tex(source: string, options: { showConsole: boolean }, loader: object): Promise<Uint8Array>;
  dvi2svg(dvi: Uint8Array, options: { disableSanitize: boolean; embedFontCss: boolean }): Promise<string>;
};
const loader = new engine.NodeResourceLoader();
/** Compile as the worker does, and list the fonts the SVG draws with. */
async function render(source: string): Promise<{ svg: string; fonts: Set<string> }> {
  const dvi = await engine.tex(prepareTexSource(source), { showConsole: false }, loader);
  const svg = await engine.dvi2svg(dvi, { disableSanitize: true, embedFontCss: false });
  return { svg, fonts: new Set([...svg.matchAll(/font-family[:=]\s*"?([a-z0-9]+)/gi)].map(match => match[1]!)) };
}

test("vectors labelled with \\boldsymbol render: A = [[2,1],[1,2]] turns u and stretches v threefold", async () => {
  const { svg, fonts } = await render(String.raw`\usepackage{tikz}
\begin{document}
\begin{tikzpicture}[thick]
\draw[->,gray] (-0.5,0)--(3.5,0);
\draw[->,gray] (0,-0.5)--(0,3.5);
\draw[->,blue] (0,0)--(1,0) node[below] {$\boldsymbol u$};
\draw[->,blue!60] (0,0)--(2,1) node[right] {$A\boldsymbol u$};
\draw[->,red] (0,0)--(1,1) node[left] {$\boldsymbol v$};
\draw[->,red!60] (0,0)--(3,3) node[above] {$A\boldsymbol v=3\boldsymbol v$};
\end{tikzpicture}
\end{document}`);
  assert.match(svg, /^<svg\b/);
  assert.ok(fonts.has("cmmib10"), `Bold vector labels use bold math italic: ${[...fonts].join(", ")}`);
});

test("bold symbols and the 5 pt bold size render with shipped fonts", async () => {
  const { svg, fonts } = await render(String.raw`\usepackage{tikz}
\begin{document}
\begin{tikzpicture}
\node at (0,0) {$\boldsymbol\nabla f\cdot\boldsymbol\alpha$};
\node at (0,-1) {$x^{\boldsymbol u^{\boldsymbol v}}$};
\end{tikzpicture}
\end{document}`);
  assert.match(svg, /^<svg\b/);
  // Bold symbols (cmbsy), and the second-level superscript drawn at 5 pt with the 6 pt design.
  for (const font of ["cmbsy10", "cmmib10", "cmmib7", "cmmib6"]) assert.ok(fonts.has(font), `${font} in ${[...fonts].join(", ")}`);
});
