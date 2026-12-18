"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Card } from "@/app/components/Card";

type Estado = {
  checklist: { credenciais: boolean; segredoWebhook: boolean; appUrl: boolean; ia: boolean; audio: boolean };
  status: { conectado: boolean; celularOnline: boolean; detalhe: string } | null;
  erro?: string;
};

const ITENS: { chave: keyof Estado["checklist"]; label: string; ajuda: string; obrigatorio: boolean }[] = [
  { chave: "credenciais", label: "Conta da Z-API", ajuda: "Variáveis ZAPI_INSTANCE_ID, ZAPI_TOKEN e ZAPI_CLIENT_TOKEN na Vercel.", obrigatorio: true },
  { chave: "segredoWebhook", label: "Segredo do recebimento", ajuda: "Variável ZAPI_WEBHOOK_SECRET na Vercel (um texto aleatório longo).", obrigatorio: true },
  { chave: "appUrl", label: "Endereço do sistema (https)", ajuda: "Variável APP_URL na Vercel, começando com https://.", obrigatorio: true },
  { chave: "ia", label: "IA da Bia", ajuda: "Variável ANTHROPIC_API_KEY na Vercel.", obrigatorio: true },
  { chave: "audio", label: "Entender áudios (opcional)", ajuda: "Variável GROQ_API_KEY. Sem ela, a Bia ignora mensagens de voz.", obrigatorio: false },
];

export default function WhatsappPage() {
  const [estado, setEstado] = useState<Estado | null>(null);
  const [qr, setQr] = useState<{ imagem?: string; passkey?: boolean; erro?: string } | null>(null);
  const [msg, setMsg] = useState<{ ok: boolean; texto: string } | null>(null);
  const [trabalhando, setTrabalhando] = useState(false);
  const conectado = estado?.status?.conectado === true;
  const temCredenciais = estado?.checklist.credenciais === true;

  const conectadoRef = useRef(false);
  useEffect(() => { conectadoRef.current = conectado; }, [conectado]);

  const carregar = useCallback(async () => {
    const res = await fetch("/api/whatsapp");
    if (res.ok) setEstado(await res.json());
  }, []);

  // Confere a situação a cada 4 s (a cada 20 s se já estiver conectado) e, enquanto
  // estiver desconectado, renova o QR code a cada 20 s, porque ele expira.
  useEffect(() => {
    let vivo = true;
    let n = 0;
    const tick = async () => {
      const devagar = conectadoRef.current && n % 5 !== 0;
      n++;
      if (devagar) return;
      const res = await fetch("/api/whatsapp");
      if (!vivo || !res.ok) return;
      const d: Estado = await res.json();
      setEstado(d);
      if (d.checklist.credenciais && d.status && !d.status.conectado && (n - 1) % 5 === 0) {
        const q = await fetch("/api/whatsapp/qr");
        if (vivo) setQr(await q.json());
      }
    };
    tick();
    const t = setInterval(tick, 4000);
    return () => { vivo = false; clearInterval(t); };
  }, []);

  async function configurarWebhook() {
    setTrabalhando(true); setMsg(null);
    const res = await fetch("/api/whatsapp/webhook", { method: "POST" });
    const d = await res.json().catch(() => ({}));
    if (res.ok) carregar();
    setMsg(res.ok ? { ok: true, texto: "Pronto: as mensagens recebidas agora chegam na Bia." } : { ok: false, texto: d.erro ?? "Não consegui configurar." });
    setTrabalhando(false);
  }

  return (
    <main className="max-w-2xl p-8 space-y-4">
      <div>
        <h1 className="text-xl font-bold">WhatsApp</h1>
        <p className="text-sm" style={{ color: "var(--text-muted)" }}>
          Conecte o número do escritório para a Bia atender. Use um chip exclusivo, não o número principal.
        </p>
      </div>

      <Card className="space-y-2">
        <div className="text-sm font-medium">Antes de conectar</div>
        {estado ? ITENS.map((i) => {
          const ok = estado.checklist[i.chave];
          return (
            <div key={i.chave} className="text-sm flex gap-2">
              <span style={{ color: ok ? "var(--brand)" : i.obrigatorio ? "var(--status-warning)" : "var(--text-muted)" }}>{ok ? "✓" : i.obrigatorio ? "✗" : "○"}</span>
              <span>
                {i.label}
                {!ok && <span className="block text-xs" style={{ color: "var(--text-muted)" }}>{i.ajuda}</span>}
              </span>
            </div>
          );
        }) : <div className="text-sm" style={{ color: "var(--text-muted)" }}>Carregando…</div>}
      </Card>

      {temCredenciais && (
        <Card className="space-y-3">
          <div className="flex items-center gap-2 text-sm font-medium">
            Situação:
            {estado?.status
              ? conectado
                ? <span style={{ color: "var(--brand)" }}>● Conectado{estado.status.celularOnline ? "" : " (celular sem internet)"}</span>
                : <span style={{ color: "var(--status-warning)" }}>● Desconectado</span>
              : <span style={{ color: "var(--status-warning)" }}>● Não consegui consultar a Z-API</span>}
          </div>
          {estado?.erro && <div className="text-xs" style={{ color: "var(--status-warning)" }}>{estado.erro}</div>}

          {!conectado && estado?.status && (
            <div className="space-y-2">
              <ol className="text-sm list-decimal pl-5 space-y-1" style={{ color: "var(--text-secondary)" }}>
                <li>No celular do chip: WhatsApp → Aparelhos conectados → Conectar um aparelho.</li>
                <li>Aponte a câmera para o QR code abaixo. Ele se renova sozinho.</li>
              </ol>
              {qr?.imagem && <img src={qr.imagem} alt="QR code do WhatsApp" className="w-60 h-60 bg-white p-2 rounded-lg" />}
              {qr?.passkey && <div className="text-sm" style={{ color: "var(--status-warning)" }}>Este número pede chave de acesso (Passkey). Conecte pelo painel da Z-API.</div>}
              {qr?.erro && <div className="text-xs" style={{ color: "var(--status-warning)" }}>{qr.erro}</div>}
              {!qr && <div className="text-sm" style={{ color: "var(--text-muted)" }}>Gerando o QR code…</div>}
            </div>
          )}

          {conectado && (
            <div className="space-y-2">
              <p className="text-sm" style={{ color: "var(--text-secondary)" }}>
                Último passo: avisar a Z-API para enviar as mensagens recebidas para a Bia. Faça uma vez, e de novo se mudar o endereço do sistema.
              </p>
              <button className="px-4 py-2 rounded-lg text-sm font-medium disabled:opacity-50" style={{ background: "var(--brand)", color: "var(--brand-ink)" }} onClick={configurarWebhook} disabled={trabalhando || !estado?.checklist.segredoWebhook || !estado?.checklist.appUrl}>
                {trabalhando ? "Configurando…" : "Ligar a Bia neste número"}
              </button>
            </div>
          )}
          {msg && <div className="text-sm" style={{ color: msg.ok ? "var(--brand)" : "var(--status-warning)" }}>{msg.texto}</div>}
        </Card>
      )}
    </main>
  );
}
