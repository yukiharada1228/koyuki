import {test} from 'node:test';
import assert from 'node:assert/strict';
import {cpSync,mkdtempSync,mkdirSync,writeFileSync} from 'node:fs';
import {resolve,join} from 'node:path';
import {checkPublicFonts} from '../check-public-fonts.mjs';
const root=resolve(import.meta.dirname,'../..');
test('public fonts match reviewed upstream and retained OFL notices',()=>checkPublicFonts(root));
test('unreviewed font cannot enter a public build',()=>{
 mkdirSync(join(root,'artifacts'),{recursive:true});
 const fixture=mkdtempSync(join(root,'artifacts/public-font-guard-'));
 cpSync(join(root,'website/public/fonts'),join(fixture,'website/public/fonts'),{recursive:true});
 cpSync(join(root,'website/licenses'),join(fixture,'website/licenses'),{recursive:true});
 writeFileSync(join(fixture,'website/public/fonts/Optimistic.woff2'),'unapproved');
 assert.throws(()=>checkPublicFonts(fixture),/Unreviewed public font/);
});
