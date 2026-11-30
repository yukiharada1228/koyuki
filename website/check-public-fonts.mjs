import assert from 'node:assert/strict';
import {readFileSync,readdirSync} from 'node:fs';
import {join} from 'node:path';
import {createHash} from 'node:crypto';
// Fail before replacing a previous build: only reviewed, unchanged fonts may ship.
export function checkPublicFonts(root) {
  const records=JSON.parse(readFileSync(join(root,'website/licenses/font-sources.json'),'utf8'));
  const fonts=records.filter(r=>(r.file??r.name).match(/\.(ttf|woff2)$/));
  const expected=fonts.map(r=>(r.file??r.name).split('/').at(-1)).sort();
  assert.deepEqual(readdirSync(join(root,'website/public/fonts')).sort(),expected,'Unreviewed public font');
  for(const r of fonts){
    const name=(r.file??r.name).split('/').at(-1);
    assert(!/optimistic/i.test(name),'Optimistic must remain outside publication');
    const bytes=readFileSync(join(root,'website/public/fonts',name));
    assert.equal(createHash('sha256').update(bytes).digest('hex'),r.sha256,'Font differs from reviewed upstream: '+name);
  }
  for(const license of ['figtree-OFL.txt','source-code-pro-OFL.txt'])
    assert(readFileSync(join(root,'website/licenses',license),'utf8').includes('SIL OPEN FONT LICENSE'),'Missing OFL notice');
}
