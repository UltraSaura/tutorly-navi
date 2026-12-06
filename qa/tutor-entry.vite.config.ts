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
    optimizeDeps: {
      // Vite 5/6: disable runtime discovery in this isolated QA server.
      // Native ESM dependencies are served directly; lazy loading must not
      // trigger an optimizer-driven full reload during a learner session.
      noDiscovery: true,
      include: [],
      entries: [
        path.resolve(root, 'tutor-entry.html'),
        path.resolve(root, 'unified-multiplication-student.html'),
        // Explicitly scan the lazy lesson graph before the first homework click.
        path.resolve(root, '../src/pages/dev/UnifiedExplainPrototypePage.tsx'),
      ],
    },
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
