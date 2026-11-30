// Check package ownership and reachability; only supported runtime modules may remain.
import assert from "node:assert/strict";
import { readFileSync, readdirSync, existsSync } from "node:fs";
import { resolve, dirname, relative } from "node:path";
import { parse } from "@babel/parser";
const root = resolve(import.meta.dirname, "..");
const source = resolve(root, "packages/koyuki/src");
const entries = [
  "index.ts",
  "core.ts",
  "testing.ts",
  "react-server.ts",
];
const reached = new Set();
function visit(file) {
  if (reached.has(file)) return;
  assert(file.startsWith(source + "/"), `Runtime escapes package: ${file}`);
  reached.add(file);
  const text = readFileSync(file, "utf8");
  const ast = parse(text, { sourceType: "module", plugins: ["typescript"] });
  function inspect(node) {
    if (!node || typeof node !== "object") return;
    const specifier = [
      "ImportDeclaration",
      "ExportNamedDeclaration",
      "ExportAllDeclaration",
      "ImportExpression",
      "TSImportType",
    ].includes(node.type)
      ? node.source
      : undefined;
    if (node.type === "ImportExpression")
      assert(specifier?.type === "StringLiteral", `Dynamic import needs a literal target for package inventory: ${relative(root, file)}`);
    if (specifier?.type === "StringLiteral") {
      const name = specifier.value;
      if (name.startsWith("."))
        visit(resolve(dirname(file), name.replace(/\.js$/, ".ts")));
      else
        assert(
          name.startsWith("effect/") || name === "@standard-schema/spec" ||
          (["react-server.ts", "react-host.ts"].includes(relative(source, file)) && ["react", "react-reconciler", "react-reconciler/constants.js"].includes(name)),
          `Unexpected runtime dependency ${name}`,
        );
    }
    for (const value of Object.values(node)) {
      if (Array.isArray(value)) value.forEach(inspect);
      else if (value && typeof value === "object") inspect(value);
    }
  }
  inspect(ast);
}
for (const entry of entries) visit(resolve(source, entry));
function sourceFiles(directory) {
  return readdirSync(directory, { withFileTypes: true }).flatMap(entry => {
    const file = resolve(directory, entry.name);
    return entry.isDirectory() ? sourceFiles(file) : entry.name.endsWith('.ts') ? [file] : [];
  });
}
const files = sourceFiles(source);
assert.deepEqual(
  files.filter(file => !reached.has(file)).map(file => relative(source, file)),
  [],
  "Unreachable runtime files need removal or an explicit entry",
);
assert(
  !existsSync(resolve(root, "src")),
  "Runtime belongs in packages/koyuki/src; tests and fixtures belong in tests, not a duplicate root src tree",
);
assert(existsSync(resolve(root, "tests")), "The repository must retain its tests and fixtures");
console.log(
  `Package ownership and public-entry reachability passed: ${reached.size} source files, ${entries.length} entries (${relative(root, source)}).`,
);
