import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { defineConfig, mergeConfig } from 'vite';
import appConfig from '../vite.config';

const root = path.dirname(fileURLToPath(import.meta.url));
const stubs = path.resolve(root, 'tutor-entry-stubs.ts');
const resolvedNodeModules = fs.realpathSync(path.resolve(root, '../node_modules'));

export default defineConfig(async (environment) => {
  const base = typeof appConfig === 'function' ? await appConfig(environment) : appConfig;
  return mergeConfig(base, {
    server: {
      host: '127.0.0.1', port: 8090, strictPort: true,
      fs: { allow: [path.resolve(root, '..'), resolvedNodeModules] },
    },
    // The standard QA server uses node_modules/.vite. Keep this aliased,
    // provider-free server's optimized graph isolated from that server.
    cacheDir: path.join(resolvedNodeModules, '.vite-tutor-entry'),
    // Build the real fixture entrypoints with Rollup, rather than relying on
    // dev-server dependency optimization during student interaction.
    build: {
      outDir: path.resolve(root, '../dist-tutor-qa'),
      emptyOutDir: true,
      rollupOptions: {
        input: {
          tutor: path.resolve(root, 'tutor-entry.html'),
          student: path.resolve(root, 'unified-multiplication-student.html'),
        },
        output: { manualChunks: undefined },
      },
    },
    preview: { host: '127.0.0.1', port: 8090, strictPort: true },
    // Fixture-only compilation retains the existing development eligibility gate.
    // The production application config and preview-host allowlist are untouched.
    define: { 'import.meta.env.DEV': 'true' },
    resolve: {
      alias: [
        { find: '@/integrations/supabase/client', replacement: stubs },
        { find: '@/context/SimpleLanguageContext', replacement: stubs },
        { find: '@/context/FamilyProfileContext', replacement: stubs },
        { find: '@/context/AdminContext', replacement: stubs },
        { find: '@/hooks/useUserCurriculumProfile', replacement: stubs },
        { find: '@/hooks/useActiveSchoolLevel', replacement: stubs },
        { find: '@/hooks/useUserContext', replacement: stubs },
        { find: '@/i18n/useInterfaceTranslation', replacement: stubs },
        { find: '@', replacement: path.resolve(root, '../src') },
      ],
    },
  });
});
