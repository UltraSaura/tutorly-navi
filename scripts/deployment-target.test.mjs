import { describe, expect, it } from 'vitest';
import { validateVercelSupabaseTarget } from './deployment-target.mjs';

const anonKey = (ref) => `header.${Buffer.from(JSON.stringify({ ref, role: 'anon' })).toString('base64url')}.signature`;

describe('Vercel Supabase deployment target guard', () => {
  it('keeps Preview on StudyWiz and permits the existing staging defaults', () => {
    expect(() => validateVercelSupabaseTarget('preview', {})).not.toThrow();
    expect(() => validateVercelSupabaseTarget('preview', {
      VITE_SUPABASE_URL: 'https://sibprjxhbxahouejygeu.supabase.co',
      VITE_SUPABASE_PUBLISHABLE_KEY: anonKey('sibprjxhbxahouejygeu'),
    })).not.toThrow();
  });

  it('requires explicit production URL and key targeting tutorly-prod', () => {
    expect(() => validateVercelSupabaseTarget('production', {})).toThrow(/require explicit/);
    expect(() => validateVercelSupabaseTarget('production', {
      VITE_SUPABASE_URL: 'https://sibprjxhbxahouejygeu.supabase.co',
      VITE_SUPABASE_PUBLISHABLE_KEY: anonKey('sibprjxhbxahouejygeu'),
    })).toThrow(/must target Supabase project urskkwizwutodikgznas/);
    expect(() => validateVercelSupabaseTarget('production', {
      VITE_SUPABASE_URL: 'https://urskkwizwutodikgznas.supabase.co',
      VITE_SUPABASE_PUBLISHABLE_KEY: anonKey('sibprjxhbxahouejygeu'),
    })).toThrow(/publishable key must belong/);
    expect(() => validateVercelSupabaseTarget('production', {
      VITE_SUPABASE_URL: 'https://urskkwizwutodikgznas.supabase.co',
      VITE_SUPABASE_PUBLISHABLE_KEY: anonKey('urskkwizwutodikgznas'),
    })).not.toThrow();
  });

  it('does not impose Vercel-only restrictions on local builds', () => {
    expect(() => validateVercelSupabaseTarget(undefined, {})).not.toThrow();
  });
});
