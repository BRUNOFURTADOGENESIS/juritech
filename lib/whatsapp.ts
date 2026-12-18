// Z-API (zapi.io) — conecta via QR code como o WhatsApp Web, sem precisar de
// app aprovado pela Meta. Rápido de subir, ideal pro estágio atual (baixo/médio
// volume); migrar pra Cloud API oficial da Meta mais pra frente é só trocar
// este arquivo e o webhook — o resto do sistema (lib/atendimento.ts) não muda.
function getConfig() {
  const instanceId = process.env.ZAPI_INSTANCE_ID;
  const token = process.env.ZAPI_TOKEN;
  const clientToken = process.env.ZAPI_CLIENT_TOKEN;
  if (!instanceId || !token) {
    throw new Error(
      "ZAPI_INSTANCE_ID / ZAPI_TOKEN não configurados — crie uma instância em z-api.io, conecte via QR code e copie as credenciais pra .env"
    );
  }
  return { instanceId, token, clientToken };
}

// ZAPI_BASE_URL existe só pra teste local com uma Z-API simulada.
const BASE = process.env.ZAPI_BASE_URL || "https://api.z-api.io";

export function whatsappConfigurado() {
  return Boolean(process.env.ZAPI_INSTANCE_ID && process.env.ZAPI_TOKEN);
}

async function zapi(caminho: string, init: RequestInit = {}) {
  const { instanceId, token, clientToken } = getConfig();
  return fetch(`${BASE}/instances/${instanceId}/token/${token}/${caminho}`, {
    ...init,
    headers: {
      "Content-Type": "application/json",
      ...(clientToken ? { "Client-Token": clientToken } : {}),
    },
    cache: "no-store",
  });
}

export async function statusWhatsapp(): Promise<{ conectado: boolean; celularOnline: boolean; detalhe: string }> {
  const res = await zapi("status");
  if (!res.ok) throw new Error(`Z-API respondeu ${res.status} ao consultar o status`);
  const d = await res.json();
  return { conectado: d.connected === true, celularOnline: d.smartphoneConnected === true, detalhe: String(d.error ?? "") };
}

// A documentação da Z-API não mostra o nome do campo que traz a imagem, então
// aceitamos as formas possíveis: imagem direta, JSON com o base64 ou o desafio de Passkey.
export async function qrCodeWhatsapp(): Promise<{ imagem?: string; passkey?: boolean }> {
  const res = await zapi("qr-code/image");
  if (!res.ok) throw new Error(`Z-API respondeu ${res.status} ao pedir o QR code`);
  const tipo = res.headers.get("content-type") ?? "";
  if (tipo.startsWith("image/")) {
    return { imagem: `data:${tipo};base64,${Buffer.from(await res.arrayBuffer()).toString("base64")}` };
  }
  const texto = (await res.text()).trim();
  let valor: unknown = texto;
  if (texto.startsWith("{") || texto.startsWith('"')) {
    const json = JSON.parse(texto);
    if (json && typeof json === "object" && "challenge" in json) return { passkey: true };
    valor = typeof json === "string" ? json : json.value ?? json.image ?? json.qrCode ?? json.base64;
  }
  if (typeof valor !== "string" || valor.length < 100) throw new Error("A Z-API não devolveu um QR code (a instância pode já estar conectada).");
  return { imagem: valor.startsWith("data:") ? valor : `data:image/png;base64,${valor}` };
}

export async function configurarWebhookWhatsapp(urlBase: string) {
  const secret = process.env.ZAPI_WEBHOOK_SECRET;
  if (!secret) throw new Error("ZAPI_WEBHOOK_SECRET não está configurado.");
  if (!urlBase.startsWith("https://")) throw new Error("A Z-API só aceita endereço https. Configure o APP_URL com https://.");
  const url = `${urlBase.replace(/\/$/, "")}/api/webhooks/whatsapp?secret=${encodeURIComponent(secret)}`;
  const res = await zapi("update-webhook-received", { method: "PUT", body: JSON.stringify({ value: url }) });
  if (!res.ok) throw new Error(`Z-API respondeu ${res.status} ao configurar o recebimento`);
}

export async function enviarWhatsapp(params: { to: string; texto: string }) {
  const res = await zapi("send-text", {
    method: "POST",
    body: JSON.stringify({ phone: params.to, message: params.texto }),
  });

  if (!res.ok) {
    throw new Error(`Z-API respondeu ${res.status}: ${await res.text()}`);
  }
}
