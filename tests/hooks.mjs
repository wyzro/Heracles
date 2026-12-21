
import { readFileSync, statSync } from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const require = createRequire(import.meta.url);
const ts = require("typescript");

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const srcRoot = path.join(repoRoot, "src");

const STUBS = new Map([
  [
    "react-native",
    `
      export const ActivityIndicator = "ActivityIndicator";
      export const FlatList = "FlatList";
      export const Platform = { OS: "ios", select: (options) => options.ios ?? options.default };
      export const Pressable = "Pressable";
      export const RefreshControl = "RefreshControl";
      export const Text = "Text";
      export const View = "View";
    `,
  ],
  [
    "react-native-reanimated",
    `
      const Animated = {
        View: "Animated.View",
        createAnimatedComponent: (component) => component,
      };
      export default Animated;
      export const FadeIn = { duration: () => ({}) };
      export const FadeInDown = {
        delay: () => ({ springify: () => ({ damping: () => ({ stiffness: () => ({}) }) }) }),
      };
    `,
  ],
  [
    "@/lib/theme",
    `
      export function useThemeScheme() { return "dark"; }
      export function useTheme() {
        return { preference: "system", scheme: "dark", setPreference() {}, toggleScheme() {} };
      }
    `,
  ],
  [
    "@/design/motion",
    `
      export function haptic() {}
      export function useReducedMotion() { return true; }
    `,
  ],
]);

function probeFile(basePath) {
  const candidates = [
    basePath,
    `${basePath}.ts`,
    `${basePath}.tsx`,
    path.join(basePath, "index.ts"),
    path.join(basePath, "index.tsx"),
  ];
  return candidates.find((candidate) => {
    try {
      return statSync(candidate).isFile();
    } catch {
      return false;
    }
  });
}

export async function resolve(specifier, context, nextResolve) {
  const stub = STUBS.get(specifier);
  if (stub !== undefined) {
    return {
      url: `data:text/javascript,${encodeURIComponent(stub)}`,
      shortCircuit: true,
    };
  }
  if (specifier.startsWith("@/")) {
    const found = probeFile(path.join(srcRoot, specifier.slice(2)));
    if (found) return { url: pathToFileURL(found).href, shortCircuit: true };
  }
  if (
    (specifier.startsWith("./") || specifier.startsWith("../")) &&
    context.parentURL?.startsWith("file:")
  ) {
    const parentDir = path.dirname(fileURLToPath(context.parentURL));
    const found = probeFile(path.resolve(parentDir, specifier));
    if (found) return { url: pathToFileURL(found).href, shortCircuit: true };
  }
  return nextResolve(specifier, context);
}

export async function load(url, context, nextLoad) {
  if (url.startsWith("file:") && /\.tsx?$/.test(url)) {
    const filePath = fileURLToPath(url);
    const source = readFileSync(filePath, "utf8");
    const { outputText } = ts.transpileModule(source, {
      fileName: filePath,
      compilerOptions: {
        module: ts.ModuleKind.ESNext,
        target: ts.ScriptTarget.ES2022,
        jsx: ts.JsxEmit.ReactJSX,
        isolatedModules: true,
      },
    });
    return { format: "module", source: outputText, shortCircuit: true };
  }
  return nextLoad(url, context);
}
