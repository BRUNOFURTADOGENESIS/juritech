-- CreateSchema
CREATE SCHEMA IF NOT EXISTS "public";

-- CreateEnum
CREATE TYPE "Canal" AS ENUM ('whatsapp', 'email', 'chat_site', 'instagram');

-- CreateEnum
CREATE TYPE "StatusLead" AS ENUM ('novo', 'em_triagem', 'desqualificado_ja_tem_advogado', 'desqualificado_nao_atende_requisitos', 'qualificado');

-- CreateEnum
CREATE TYPE "StatusCaso" AS ENUM ('qualificado', 'proposta_enviada', 'aguardando_assinatura', 'contratado', 'agendado', 'em_andamento_advogado', 'peticao_em_elaboracao', 'peticao_aprovada', 'protocolado', 'encerrado');

-- CreateEnum
CREATE TYPE "StatusContrato" AS ENUM ('pendente', 'assinado', 'recusado', 'expirado');

-- CreateEnum
CREATE TYPE "StatusPeticao" AS ENUM ('rascunho', 'em_revisao', 'aprovado_advogado', 'protocolado');

-- CreateEnum
CREATE TYPE "Remetente" AS ENUM ('lead', 'ia', 'advogado');

-- CreateTable
CREATE TABLE "TipoCaso" (
    "id" TEXT NOT NULL,
    "nome" TEXT NOT NULL,
    "nicho" TEXT NOT NULL,
    "percentualExitoPadrao" DOUBLE PRECISION NOT NULL,
    "honorarioInicialPadrao" DOUBLE PRECISION NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "TipoCaso_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "RequisitoChecklist" (
    "id" TEXT NOT NULL,
    "tipoCasoId" TEXT NOT NULL,
    "ordem" INTEGER NOT NULL,
    "pergunta" TEXT NOT NULL,
    "obrigatorio" BOOLEAN NOT NULL DEFAULT true,

    CONSTRAINT "RequisitoChecklist_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Lead" (
    "id" TEXT NOT NULL,
    "nome" TEXT,
    "telefone" TEXT,
    "email" TEXT,
    "canalOrigem" "Canal" NOT NULL,
    "origemUtm" TEXT,
    "status" "StatusLead" NOT NULL DEFAULT 'novo',
    "jaTemAdvogado" BOOLEAN,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Lead_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Caso" (
    "id" TEXT NOT NULL,
    "leadId" TEXT NOT NULL,
    "tipoCasoId" TEXT NOT NULL,
    "status" "StatusCaso" NOT NULL DEFAULT 'qualificado',
    "respostasChecklist" TEXT,
    "fatos" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Caso_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Contrato" (
    "id" TEXT NOT NULL,
    "casoId" TEXT NOT NULL,
    "honorarioInicial" DOUBLE PRECISION NOT NULL,
    "percentualExito" DOUBLE PRECISION NOT NULL,
    "status" "StatusContrato" NOT NULL DEFAULT 'pendente',
    "linkAssinatura" TEXT,
    "provedorAssinatura" TEXT,
    "idDocumentoExterno" TEXT,
    "assinadoEm" TIMESTAMP(3),
    "ultimoLembreteEm" TIMESTAMP(3),
    "tentativasLembrete" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Contrato_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "EventoWebhookProcessado" (
    "id" TEXT NOT NULL,
    "provedor" TEXT NOT NULL,
    "idEvento" TEXT NOT NULL,
    "processadoEm" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "EventoWebhookProcessado_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SlotAgendamento" (
    "id" TEXT NOT NULL,
    "inicio" TIMESTAMP(3) NOT NULL,
    "fim" TIMESTAMP(3) NOT NULL,
    "disponivel" BOOLEAN NOT NULL DEFAULT true,
    "casoId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "SlotAgendamento_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Peticao" (
    "id" TEXT NOT NULL,
    "casoId" TEXT NOT NULL,
    "tipoPeticao" TEXT NOT NULL,
    "conteudo" TEXT NOT NULL,
    "jurisprudenciaCitada" TEXT,
    "status" "StatusPeticao" NOT NULL DEFAULT 'rascunho',
    "arquivoDocxPath" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Peticao_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Mensagem" (
    "id" TEXT NOT NULL,
    "leadId" TEXT NOT NULL,
    "canal" "Canal" NOT NULL,
    "remetente" "Remetente" NOT NULL,
    "texto" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Mensagem_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "TipoCaso_nome_key" ON "TipoCaso"("nome");

-- CreateIndex
CREATE UNIQUE INDEX "Caso_leadId_key" ON "Caso"("leadId");

-- CreateIndex
CREATE UNIQUE INDEX "Contrato_casoId_key" ON "Contrato"("casoId");

-- CreateIndex
CREATE UNIQUE INDEX "Contrato_idDocumentoExterno_key" ON "Contrato"("idDocumentoExterno");

-- CreateIndex
CREATE UNIQUE INDEX "EventoWebhookProcessado_provedor_idEvento_key" ON "EventoWebhookProcessado"("provedor", "idEvento");

-- CreateIndex
CREATE UNIQUE INDEX "SlotAgendamento_casoId_key" ON "SlotAgendamento"("casoId");

-- AddForeignKey
ALTER TABLE "RequisitoChecklist" ADD CONSTRAINT "RequisitoChecklist_tipoCasoId_fkey" FOREIGN KEY ("tipoCasoId") REFERENCES "TipoCaso"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Caso" ADD CONSTRAINT "Caso_leadId_fkey" FOREIGN KEY ("leadId") REFERENCES "Lead"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Caso" ADD CONSTRAINT "Caso_tipoCasoId_fkey" FOREIGN KEY ("tipoCasoId") REFERENCES "TipoCaso"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Contrato" ADD CONSTRAINT "Contrato_casoId_fkey" FOREIGN KEY ("casoId") REFERENCES "Caso"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SlotAgendamento" ADD CONSTRAINT "SlotAgendamento_casoId_fkey" FOREIGN KEY ("casoId") REFERENCES "Caso"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Peticao" ADD CONSTRAINT "Peticao_casoId_fkey" FOREIGN KEY ("casoId") REFERENCES "Caso"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Mensagem" ADD CONSTRAINT "Mensagem_leadId_fkey" FOREIGN KEY ("leadId") REFERENCES "Lead"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

