import { useState, useEffect } from 'react';
import { toast } from 'sonner';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/context/AuthContext';

interface AiProvider {
  id: string;
  name: string;
  api_base_url: string;
  is_active: boolean;
}

interface AiModel {
  id: string;
  provider_id: string;
  name: string;
  model_id: string;
  capabilities: string[];
  is_active: boolean;
}

interface AiApiKey {
  id: string;
  provider_id: string;
  name: string;
  key_value: string;
  is_active: boolean;
  created_at: string;
  updated_at: string;
}

export type ModelMetadataError = { code?: string; message: string; status?: number };

/** Avoid firing authenticated metadata requests while the app is restoring auth. */
export const shouldLoadAdminModelData = (authLoading: boolean, userId?: string | null): boolean =>
  !authLoading && Boolean(userId);

/** Model metadata is auxiliary to the admin shell; keep failures structured and non-blocking. */
export function describeModelMetadataError(error: unknown): ModelMetadataError {
  const value = error && typeof error === 'object' ? error as Record<string, unknown> : {};
  const code = typeof value.code === 'string' ? value.code : undefined;
  const status = typeof value.status === 'number' ? value.status : undefined;
  const message = typeof value.message === 'string' && value.message.trim()
    ? value.message.trim()
    : 'AI model metadata is unavailable.';
  return { ...(code ? { code } : {}), ...(status !== undefined ? { status } : {}), message };
}

export function resolveModelMetadata(data: unknown, error: unknown): { models: AiModel[]; error?: ModelMetadataError } {
  if (error) return { models: [], error: describeModelMetadataError(error) };
  return { models: Array.isArray(data) ? data as AiModel[] : [] };
}

export const useAiModelManagementSecure = () => {
  const { user, loading: authLoading } = useAuth();
  const [providers, setProviders] = useState<AiProvider[]>([]);
  const [models, setModels] = useState<AiModel[]>([]);
  const [modelMetadataError, setModelMetadataError] = useState<ModelMetadataError | undefined>();
  const [apiKeys, setApiKeys] = useState<AiApiKey[]>([]);
  const [loading, setLoading] = useState(true);

  // Fetch all providers
  const fetchProviders = async (isCurrent: () => boolean = () => true) => {
    try {
      const { data, error } = await supabase
        .from('ai_model_providers')
        .select('*')
        .eq('is_active', true)
        .order('name');

      if (error) throw error;
      if (isCurrent()) setProviders(data || []);
    } catch (error) {
      if (!isCurrent()) return;
      console.error('Error fetching providers:', error);
      toast.error('Failed to fetch AI providers');
    }
  };

  // Fetch all models
  const fetchModels = async (isCurrent: () => boolean = () => true) => {
    try {
      const { data, error } = await supabase
        .from('ai_models')
        .select('*')
        .eq('is_active', true)
        .order('name');

      const result = resolveModelMetadata(data, error);
      if (!isCurrent()) return;
      setModels(result.models);
      setModelMetadataError(result.error);
      if (result.error) console.warn('AI model metadata unavailable; continuing without it.', result.error);
    } catch (error) {
      console.error('Error fetching models:', error);
    }
  };

  // Fetch API keys (admin only)
  const fetchApiKeys = async (isCurrent: () => boolean = () => true) => {
    try {
      const { data, error } = await supabase
        .from('ai_model_keys')
        .select('*')
        .eq('is_active', true)
        .order('name');

      if (error) throw error;
      if (isCurrent()) setApiKeys(data || []);
    } catch (error) {
      if (!isCurrent()) return;
      console.error('Error fetching API keys:', error);
      // Don't show error toast here as non-admin users won't have access
    }
  };

  // Add new API key (admin only)
  const addApiKey = async (providerId: string, name: string, keyValue: string) => {
    try {
      const { data, error } = await supabase.functions.invoke('manage-api-keys', {
        body: { action: 'add', providerId, name, keyValue }
      });

      if (error) {
        // Try to read the function's JSON error body
        let serverMsg = error.message;
        try {
          const context = (error as { context?: unknown }).context;
          if (context instanceof Response) {
            const body: unknown = await context.clone().json();
            if (body && typeof body === 'object' && 'error' in body && typeof body.error === 'string') {
              serverMsg = body.error;
            }
          } else if (context && typeof context === 'object' && 'json' in context) {
            const body = context.json;
            if (body && typeof body === 'object' && 'error' in body && typeof body.error === 'string') {
              serverMsg = body.error;
            }
          }
        } catch { /* retain the function error message when no JSON body is available */ }
        throw new Error(serverMsg);
      }

      if (data?.error) throw new Error(data.error);

      toast.success('API key added successfully');
      await fetchApiKeys();
    } catch (error: unknown) {
      console.error('Error adding API key:', error);
      toast.error(`Failed to add API key: ${error instanceof Error ? error.message : 'unknown error'}`);
    }
  };

  // Delete API key (admin only) - soft delete and removes from vault
  const deleteApiKey = async (keyId: string) => {
    try {
      const { error } = await supabase.functions.invoke('manage-api-keys', {
        body: {
          action: 'delete',
          keyId
        }
      });

      if (error) throw error;
      
      toast.success('API key deleted successfully');
      await fetchApiKeys(); // Refresh the list
    } catch (error) {
      console.error('Error deleting API key:', error);
      toast.error('Failed to delete API key');
    }
  };

  // Get models by provider
  const getModelsByProvider = (providerId: string) => {
    return models.filter(model => model.provider_id === providerId);
  };

  // Get API keys by provider
  const getApiKeysByProvider = (providerId: string) => {
    return apiKeys.filter(key => key.provider_id === providerId);
  };

  // Initialize data fetching
  useEffect(() => {
    let current = true;

    if (authLoading) return () => { current = false; };

    if (!shouldLoadAdminModelData(authLoading, user?.id)) {
      setProviders([]);
      setModels([]);
      setModelMetadataError(undefined);
      setApiKeys([]);
      setLoading(false);
      return () => { current = false; };
    }

    // Never leave one account's provider/key metadata visible while another
    // authenticated account's RLS-scoped requests are in flight.
    setProviders([]);
    setModels([]);
    setModelMetadataError(undefined);
    setApiKeys([]);

    const fetchAllData = async () => {
      setLoading(true);
      await Promise.all([fetchProviders(() => current), fetchApiKeys(() => current)]);
      if (current) setLoading(false);
    };

    void fetchAllData();
    return () => { current = false; };
  }, [authLoading, user?.id]);

  const refetch = () => {
    if (!user?.id || authLoading) return;
    fetchProviders();
    fetchModels();
    fetchApiKeys();
  };

  return {
    providers,
    models,
    modelMetadataError,
    apiKeys,
    loading,
    addApiKey,
    deleteApiKey,
    getModelsByProvider,
    getApiKeysByProvider,
    refetch
  };
};
