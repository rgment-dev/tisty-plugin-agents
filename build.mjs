import { copyFileSync, existsSync, mkdirSync, readdirSync, readFileSync, realpathSync, writeFileSync } from "node:fs";
import { dirname, isAbsolute, join, relative } from "node:path";
import { fileURLToPath } from "node:url";
import { build } from "vite";
import { filesIn, inside } from "./sdk/reading.mjs";

const here = longNamed(dirname(fileURLToPath(import.meta.url)));
const out = join(here, "package");

function longNamed(path) {
  try {
    const real = realpathSync.native(path);
    return real.startsWith("\\\\") ? path : real;
  } catch {
    return path;
  }
}

// Vite follows a link in these, and empties what package/ leads to.
for (const root of ["src", "sdk"]) for (const name of filesIn(join(here, root))) inside(here, `${root}/${name}`);
if (existsSync(out)) inside(here, "package");

const taken = (path) => {
  if (isAbsolute(path) && existsSync(path)) inside(here, relative(here, path));
};
// Vite tells no plugin of an `@import` in CSS, nor of a `?inline` that is not an import of JS: those pass.
const onlyFromHere = {
  name: "only-from-here",
  enforce: "pre",
  load: (id) => taken(id.split("?")[0]),
  generateBundle(_, files) {
    for (const { originalFileNames = [] } of Object.values(files)) for (const name of originalFileNames) taken(join(here, "src", name));
  },
};

const pages = readdirSync(join(here, "src")).filter((name) => name.endsWith(".html"));

await build({
  root: join(here, "src"),
  base: "./",
  configFile: false,
  logLevel: "warn",
  plugins: [onlyFromHere],
  worker: { plugins: () => [onlyFromHere] },
  build: {
    outDir: out,
    emptyOutDir: true,
    target: "es2022",
    modulePreload: false,
    assetsInlineLimit: 0,
    sourcemap: process.env.TISTY_MAPS ? "hidden" : false,
    rolldownOptions: {
      input: pages.map((name) => join(here, "src", name)),
      output: {
        entryFileNames: "[name].js",
        chunkFileNames: "[name].js",
        assetFileNames: "[name][extname]",
      },
    },
  },
});

const carried = [
  "manifest.json",
  "LICENSE",
  "README.md",
  ...readdirSync(here).filter((name) => /^(?:ART|guide(?:\.[a-z]+)?)\.md$/.test(name)),
  ...readdirSync(join(here, "locales")).map((name) => `locales/${name}`),
];
for (const name of carried) {
  mkdirSync(dirname(join(out, name)), { recursive: true });
  copyFileSync(inside(here, name), join(out, name));
}

// The icons are drawn in the code, so their notice is carried by hand.
writeFileSync(join(out, "NOTICES.txt"), readFileSync(join(here, "icons-notice.txt"), "utf8").replace(/\r\n/g, "\n"));

if (!existsSync(join(out, "index.html"))) throw new Error("src/index.html is the page that hears the commands");
