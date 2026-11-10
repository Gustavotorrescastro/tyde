import { getChatGPTUser } from "../../app/chatgpt-auth";

export async function authorizedRagUser(): Promise<string | null> {
  if (process.env.NODE_ENV !== "production") return "local-development";
  if (process.env.TYDE_RAG_TRUSTED_AUTH_PROXY !== "1") return null;
  const allowed = (process.env.TYDE_RAG_ALLOWED_EMAILS ?? "")
    .split(",").map((email) => email.trim().toLowerCase()).filter(Boolean);
  if (!allowed.length) return null;
  const user = await getChatGPTUser();
  if (!user || !allowed.includes(user.email.toLowerCase())) return null;
  return user.email.toLowerCase();
}
