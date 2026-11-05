"use client";

import { Suspense, useState } from "react";
import { useSearchParams } from "next/navigation";
import { LogoMark } from "../components/Logo";

function LoginForm() {
  const params = useSearchParams();
  const next = params.get("next");
  // Só aceita caminho interno (evita redirecionar o usuário pra outro site).
  const destino = next && next.startsWith("/") && !next.startsWith("//") ? next : "/";

  const [senha, setSenha] = useState("");
  const [erro, setErro] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function entrar(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    setErro(null);
    try {
      const res = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ senha }),
      });
      if (res.ok) {
        window.location.href = destino;
        return;
      }
      const data = await res.json().catch(() => ({}));
      setErro(data.error ?? "Não foi possível entrar.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <main className="min-h-full flex flex-col items-center justify-center p-4">
      <form
        onSubmit={entrar}
        className="w-full max-w-sm rounded-2xl border p-6 space-y-4"
        style={{ background: "var(--surface-card)", borderColor: "var(--border-hairline)" }}
      >
        <div className="flex items-center gap-2">
          <LogoMark size={26} />
          <span className="font-semibold tracking-tight">JuriTech</span>
        </div>
        <p className="text-sm" style={{ color: "var(--text-secondary)" }}>
          Acesso restrito ao escritório.
        </p>
        <input
          type="password"
          autoFocus
          autoComplete="current-password"
          className="rounded-lg px-3 py-2 w-full text-sm outline-none"
          style={{
            background: "var(--surface-card-hover)",
            border: "1px solid var(--border-hairline)",
            color: "var(--text-primary)",
          }}
          placeholder="Senha"
          value={senha}
          onChange={(e) => setSenha(e.target.value)}
        />
        {erro && (
          <p className="text-xs" style={{ color: "var(--status-warning)" }}>
            {erro}
          </p>
        )}
        <button
          type="submit"
          disabled={loading || !senha}
          className="px-4 py-2 rounded-lg text-sm font-medium w-full disabled:opacity-50"
          style={{ background: "var(--brand)", color: "var(--brand-ink)" }}
        >
          {loading ? "Entrando..." : "Entrar"}
        </button>
      </form>
    </main>
  );
}

export default function LoginPage() {
  return (
    <Suspense>
      <LoginForm />
    </Suspense>
  );
}
