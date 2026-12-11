import { useInterfaceTranslation } from '@/i18n/useInterfaceTranslation';
import { AlertTriangle, RefreshCw, Home } from 'lucide-react';

export function ErrorFallback({ error, onReset }: { error?: Error; onReset?: () => void }) {
  const ui = useInterfaceTranslation();
  const handleGoHome = () => { window.location.href = '/'; };

  return (
    <div className="flex items-center justify-center min-h-screen bg-background p-6">
      <div className="max-w-md w-full bg-card border rounded-lg shadow-lg p-6 space-y-4">
        <div className="flex items-center gap-2 text-destructive">
          <AlertTriangle className="w-6 h-6" />
          <h2 className="text-xl font-semibold">{ui("Something went wrong")}</h2>
        </div>
        <p className="text-muted-foreground">
          {ui("An unexpected error occurred. Please try refreshing the page or go back to home.")}
        </p>
        {import.meta.env.DEV && error && (
          <div className="p-3 bg-muted rounded-md overflow-auto max-h-32">
            <p className="text-xs font-mono text-muted-foreground break-words">{error.message}</p>
          </div>
        )}
        <div className="flex gap-3 pt-2">
          {onReset && <button onClick={onReset} className="flex items-center gap-2 px-4 py-2 bg-primary text-primary-foreground rounded-md hover:bg-primary/90 transition-colors">
            <RefreshCw className="w-4 h-4" />{ui("Try Again")}
          </button>}
          <button onClick={handleGoHome} className="flex items-center gap-2 px-4 py-2 border rounded-md hover:bg-muted transition-colors">
            <Home className="w-4 h-4" />{ui("Go Home")}
          </button>
        </div>
      </div>
    </div>
  );
}
