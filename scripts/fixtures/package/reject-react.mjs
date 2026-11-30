import {registerHooks} from 'node:module';

// Preload only in processes which prove the business entries need no React.
registerHooks({resolve(specifier,context,nextResolve) {
  if (/^react(?:$|[-/])/.test(specifier)) throw Error('Business entry loaded React: '+specifier);
  return nextResolve(specifier,context);
}});
