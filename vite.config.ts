import { readPack } from "./tools/pack.mjs";
import { defineConfig } from "vite";
import { viteSingleFile } from "vite-plugin-singlefile";
import { readFileSync } from "node:fs";
export default defineConfig(({ mode }) => {
  const offline = mode === "offline";
  const name = process.env.ATLAS_PACK ?? "demo";
  const { dir, logo } = readPack(name);
  const prefix = name === "demo" ? "" : "build-local/" + name + "/";
  return {
    base: "./",
    define: { __ATLAS_LOGO__: JSON.stringify(logo) },
    resolve: { alias: { "@pack": dir } },
    plugins: [
      ...(offline ? [viteSingleFile()] : []),
      {
        name: "credit-three",
        enforce: "post",
        transformIndexHtml(html: string) {
          return html.replace(
            "</html>",
            "<!-- " +
              readFileSync("LICENSE", "utf8") +
              "\n" +
              readFileSync("node_modules/three/LICENSE", "utf8") +
              " -->\n</html>",
          );
        },
      },
    ],
    build: {
      outDir: prefix + (offline ? "offline" : "dist"),
      chunkSizeWarningLimit: offline ? 16500 : 850,
    },
  };
});
