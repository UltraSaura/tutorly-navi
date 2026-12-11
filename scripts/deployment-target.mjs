const projectRefs = {
  production: 'urskkwizwutodikgznas',
  preview: 'sibprjxhbxahouejygeu',
};

function projectRefFromUrl(value) {
  try {
    const url = new URL(value);
    if (url.protocol !== 'https:' || !url.hostname.endsWith('.supabase.co')) return null;
    return url.hostname.slice(0, -'.supabase.co'.length);
  } catch {
    return null;
  }
}

function projectRefFromJwt(value) {
  try {
    const payload = JSON.parse(Buffer.from(value.split('.')[1], 'base64url').toString('utf8'));
    return typeof payload.ref === 'string' && payload.role === 'anon' ? payload.ref : null;
  } catch {
    return null;
  }
}

/** Fail a Vercel build if its browser client would use the wrong Supabase project. */
export function validateVercelSupabaseTarget(vercelEnv, env) {
  if (vercelEnv !== 'production' && vercelEnv !== 'preview') return;

  const expectedRef = projectRefs[vercelEnv];
  const configuredUrl = env.VITE_SUPABASE_URL;
  const configuredKey = env.VITE_SUPABASE_PUBLISHABLE_KEY;

  if (vercelEnv === 'production' && (!configuredUrl || !configuredKey)) {
    throw new Error('Production builds require explicit VITE_SUPABASE_URL and VITE_SUPABASE_PUBLISHABLE_KEY values.');
  }

  // Preview may use the checked-in staging defaults; production never may.
  const url = configuredUrl || (vercelEnv === 'preview' ? 'https://sibprjxhbxahouejygeu.supabase.co' : '');
  const urlRef = projectRefFromUrl(url);
  if (urlRef !== expectedRef) {
    throw new Error(`The ${vercelEnv} build must target Supabase project ${expectedRef}; received ${urlRef || 'an invalid URL'}.`);
  }

  if (configuredKey) {
    const keyRef = projectRefFromJwt(configuredKey);
    if (keyRef !== expectedRef) {
      throw new Error(`The ${vercelEnv} publishable key must belong to Supabase project ${expectedRef}.`);
    }
  }
}
