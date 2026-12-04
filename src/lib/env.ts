import "server-only";

/** Leitura centralizada de variáveis de ambiente (somente servidor). */
const v = (k: string) => (process.env[k] ?? "").trim();

export const env = {
  appUrl: () => v("APP_URL") || "http://localhost:3000",
  defaultCompanySlug: () => v("DEFAULT_COMPANY_SLUG") || "nexo",
  authSecret: () => {
    const s = v("AUTH_SECRET");
    if (s.length >= 32) return s;
    if (process.env.NODE_ENV === "production" && v("DATA_PROVIDER") === "supabase") {
      throw new Error("AUTH_SECRET ausente ou curto (mín. 32 caracteres).");
    }
    return "dev-only-insecure-secret-change-me-0123456789";
  },
  demoEmail: () => v("DEMO_ADMIN_EMAIL") || "gestor@nexo.demo",
  demoPassword: () => v("DEMO_ADMIN_PASSWORD") || "demo1234",
  /** Com Supabase: permite o login de demonstração (vitrine pública). */
  demoLoginEnabled: () => v("DATA_PROVIDER") !== "supabase" || v("DEMO_LOGIN_ENABLED") === "true",
  dataProvider: (): "local" | "supabase" => (v("DATA_PROVIDER") === "supabase" ? "supabase" : "local"),
  dataDir: () => v("DATA_DIR") || (process.env.VERCEL ? "/tmp/smart-operations" : ".data"),
  supabaseUrl: () => v("SUPABASE_URL"),
  supabaseAnonKey: () => v("SUPABASE_ANON_KEY"),
  supabaseServiceKey: () => v("SUPABASE_SERVICE_ROLE_KEY"),
  supabaseBucket: () => v("SUPABASE_STORAGE_BUCKET") || "attachments",
  n8nBaseUrl: () => v("N8N_WEBHOOK_BASE_URL").replace(/\/$/, ""),
  n8nSecret: () => v("N8N_WEBHOOK_SECRET"),
  openaiKey: () => v("OPENAI_API_KEY"),
  openaiModel: () => v("OPENAI_MODEL") || "gpt-4o-mini",
  whatsappEnabled: () => v("WHATSAPP_ENABLED") === "true" && !!v("WHATSAPP_TOKEN") && !!v("WHATSAPP_PHONE_NUMBER_ID"),
  whatsappToken: () => v("WHATSAPP_TOKEN"),
  whatsappPhoneId: () => v("WHATSAPP_PHONE_NUMBER_ID"),
  whatsappVersion: () => v("WHATSAPP_API_VERSION") || "v21.0",
  whatsappTemplate: () => v("WHATSAPP_TEMPLATE_NAME"),
  whatsappTemplateLang: () => v("WHATSAPP_TEMPLATE_LANG") || "pt_BR",
};

export function integrationStatus() {
  return {
    database: env.dataProvider() === "supabase" ? ("supabase" as const) : ("local" as const),
    orchestrator: env.n8nBaseUrl() ? ("n8n" as const) : ("local" as const),
    ai: env.openaiKey() ? ("openai" as const) : ("regras" as const),
    whatsapp: env.whatsappEnabled() ? ("real" as const) : ("simulado" as const),
    demo: env.dataProvider() === "local" || env.demoLoginEnabled(),
  };
}
export type IntegrationStatus = ReturnType<typeof integrationStatus>;
