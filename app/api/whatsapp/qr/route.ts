import { NextResponse } from "next/server";
import { qrCodeWhatsapp } from "@/lib/whatsapp";

export async function GET() {
  try {
    return NextResponse.json(await qrCodeWhatsapp());
  } catch (e) {
    return NextResponse.json({ erro: e instanceof Error ? e.message : "erro" }, { status: 502 });
  }
}
