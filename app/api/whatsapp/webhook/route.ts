import { NextResponse } from "next/server";
import { configurarWebhookWhatsapp } from "@/lib/whatsapp";

// Aponta a Z-API para este sistema (com o segredo na URL), sem copiar e colar no painel deles.
export async function POST() {
  try {
    await configurarWebhookWhatsapp(process.env.APP_URL ?? "");
    return NextResponse.json({ ok: true });
  } catch (e) {
    return NextResponse.json({ erro: e instanceof Error ? e.message : "erro" }, { status: 400 });
  }
}
