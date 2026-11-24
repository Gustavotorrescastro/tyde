// Imported only by server routes. Never use NEXT_PUBLIC_ for the secret.
export function analyticsSettings() {
  return {
    enabled: process.env.ANALYTICS_ENABLED, url: process.env.SUPABASE_URL,
    secret: process.env.SUPABASE_SECRET_KEY, environment: process.env.ANALYTICS_ENVIRONMENT,
    version: process.env.ANALYTICS_APP_VERSION,
  };
}
