import { readFileSync } from 'node:fs';
import { declarationDiagnostics } from './shared/declaration-diagnostics.mjs';

const args = process.argv.slice(2), json = args.includes('--json');
const files = args.filter(arg => arg !== '--json');
if (files.length !== 1) { console.error('Usage: node scripts/check-declarations.mjs [--json] manifest.json|-'); process.exitCode = 2; }
else {
  try {
    const diagnostics = declarationDiagnostics(JSON.parse(readFileSync(files[0] === '-' ? 0 : files[0], 'utf8')));
    if (json) console.log(JSON.stringify(diagnostics, null, 2));
    else for (const diagnostic of diagnostics) console.log(`${files[0]}#${diagnostic.path}: ${diagnostic.severity} ${diagnostic.code}: ${diagnostic.message}`);
    if (diagnostics.some(diagnostic => diagnostic.severity === 'error')) process.exitCode = 1;
  } catch (cause) { console.error('Cannot read declaration JSON:', cause instanceof Error ? cause.message : String(cause)); process.exitCode = 2; }
}
