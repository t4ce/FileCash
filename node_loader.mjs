// Public domain — same license as TempleOS.

// Maps the pinned jsDelivr import URLs used by filecash.mjs onto the locally
// installed @noble/hashes package so the exact reference file also runs in Node.
import { registerHooks } from 'node:module';

registerHooks({
  resolve(specifier, context, nextResolve) {
    if (specifier.includes('@noble/hashes@2.5.1/sha2.js')) {
      return {
        url: new URL('node_modules/@noble/hashes/sha2.js', import.meta.url).href,
        shortCircuit: true,
      };
    }
    if (specifier.includes('@noble/hashes@2.5.1/utils.js')) {
      return {
        url: new URL('node_modules/@noble/hashes/utils.js', import.meta.url).href,
        shortCircuit: true,
      };
    }
    return nextResolve(specifier, context);
  },
});
