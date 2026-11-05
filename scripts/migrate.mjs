// Aplica as migrations do Prisma no build.
//
// Caso especial: o banco de produção foi criado antes das migrations existirem (via `db push`),
// então já tem as tabelas mas nenhum histórico, e `migrate deploy` falha com P3005.
// Nesse caso, e SOMENTE se o banco for idêntico ao schema atual, marcamos a migration inicial
// (0_init) como já aplicada e seguimos. Se houver qualquer diferença, o build falha de propósito
// (nunca alteramos um banco com dados no escuro).
import { spawnSync } from "node:child_process";

function prisma(args) {
  const r = spawnSync("npx", ["prisma", ...args], { encoding: "utf8", shell: true });
  process.stdout.write(r.stdout || "");
  process.stderr.write(r.stderr || "");
  return { status: r.status ?? 1, out: (r.stdout || "") + (r.stderr || "") };
}

let r = prisma(["migrate", "deploy"]);
if (r.status === 0) process.exit(0);

if (!r.out.includes("P3005")) process.exit(r.status);

console.log("\n[migrate] Banco já tem tabelas e nenhum histórico de migrations (P3005).");
console.log("[migrate] Conferindo se o banco é idêntico ao schema antes de marcar 0_init como aplicada...");
const diff = prisma([
  "migrate", "diff",
  "--from-schema-datasource", "prisma/schema.prisma",
  "--to-schema-datamodel", "prisma/schema.prisma",
  "--exit-code",
]);
if (diff.status !== 0) {
  console.error("[migrate] O banco NÃO é idêntico ao schema (ou não foi possível comparar). Parando o build sem alterar nada.");
  process.exit(1);
}
console.log("[migrate] Idêntico. Marcando 0_init como aplicada (sem executar SQL).");
const b = prisma(["migrate", "resolve", "--applied", "0_init"]);
if (b.status !== 0) process.exit(b.status);
r = prisma(["migrate", "deploy"]);
process.exit(r.status);
