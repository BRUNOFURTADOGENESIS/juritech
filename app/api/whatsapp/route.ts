import { NextResponse } from "next/server";
import { statusWhatsapp, whatsappConfigurado } from "@/lib/whatsapp";

// Protegida pelo proxy.ts (exige sessão). As credenciais da Z-API ficam só no servidor.
export async function GET() {
  const checklist = {
    credenciais: whatsappConfigurado(),
    segredoWebhook: Boolean(process.env.ZAPI_WEBHOOK_SECRET),
    appUrl: /^https:\/\//.test(process.env.APP_URL ?? ""),
    ia: Boolean(process.env.ANTHROPIC_API_KEY),
    audio: Boolean(process.env.GROQ_API_KEY),
  };
  if (!checklist.credenciais) return NextResponse.json({ checklist, status: null });
  try {
    return NextResponse.json({ checklist, status: await statusWhatsapp() });
  } catch (e) {
    return NextResponse.json({ checklist, status: null, erro: e instanceof Error ? e.message : "erro" });
  }
}
