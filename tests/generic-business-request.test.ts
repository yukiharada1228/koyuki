import test from 'node:test';
import {verifyGenericDeclarations} from '../scripts/fixtures/docs-examples/generic-declarations.js';
test('generic request factories preserve input, result, and save context', verifyGenericDeclarations);
