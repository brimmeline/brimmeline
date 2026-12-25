/**
 * Test-only resolution hook. app/src/core uses bundler-style extensionless
 * imports ('./types'); Rolldown resolves them for the build, and this lets
 * plain `node --test` (with native type stripping) resolve them too.
 * Import this first, then dynamically import anything that reaches app/src/core.
 */
import { registerHooks } from 'node:module';

let registered = false;

export function registerTsResolution(): void {
  if (registered) return;
  registered = true;
  registerHooks({
    resolve(specifier, context, nextResolve) {
      try {
        return nextResolve(specifier, context);
      } catch (error) {
        const relative = specifier.startsWith('./') || specifier.startsWith('../');
        if (!relative || /\.[cm]?[jt]s$/u.test(specifier)) throw error;
        return nextResolve(`${specifier}.ts`, context);
      }
    },
  });
}

registerTsResolution();
