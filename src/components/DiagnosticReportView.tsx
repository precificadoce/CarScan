import { useState } from 'react';
import {
  Printer,
  Copy,
  Check,
  ShieldAlert,
  ShieldCheck,
  Wrench,
  Clock,
  ArrowLeft,
} from 'lucide-react';
import type { SavedDiagnosticRecord } from '../types/diagnostic';
import {
  CONFIDENCE_LABELS,
  SEVERITY_META,
  formatBRL,
  formatDateTime,
  getConditionLabel,
  getZoneLabel,
} from '../lib/formatters';

interface DiagnosticReportViewProps {
  record: SavedDiagnosticRecord;
  onBack?: () => void;
  onNewDiagnosis?: () => void;
}

export function DiagnosticReportView({
  record,
  onBack,
  onNewDiagnosis,
}: DiagnosticReportViewProps) {
  const [copied, setCopied] = useState(false);
  const { report } = record;
  const sev = SEVERITY_META[report.gravidadeGeral] ?? SEVERITY_META.media;

  const cost = report.estimativaCusto;
  const totalMaxSafe = Math.max(1, cost.totalMax || cost.pecasMax + cost.maoDeObraMax);
  const pecasSharePct = Math.min(100, Math.round((cost.pecasMax / totalMaxSafe) * 100));
  const maoDeObraSharePct = Math.max(0, 100 - pecasSharePct);

  const vehicleTitle = [record.vehicle.marca, record.vehicle.modelo, record.vehicle.ano]
    .filter(Boolean)
    .join(' ') || 'Veículo não identificado';

  async function handleCopySummary() {
    const lines = [
      `RELATÓRIO CARSCAN — ${vehicleTitle}`,
      `Data: ${formatDateTime(record.createdAt)}`,
      `Gravidade: ${sev.label} | Pode dirigir: ${report.podeDirigir ? 'Sim, com cautela' : 'Não recomendado'}`,
      ``,
      `DIAGNÓSTICO PRINCIPAL: ${report.diagnosticoPrincipal.titulo}`,
      report.resumoExecutivo,
      ``,
      `ESTIMATIVA DE CUSTO (BRL):`,
      `- Peças: ${formatBRL(cost.pecasMin)} a ${formatBRL(cost.pecasMax)}`,
      `- Mão de obra: ${formatBRL(cost.maoDeObraMin)} a ${formatBRL(cost.maoDeObraMax)}`,
      `- Total estimado: ${formatBRL(cost.totalMin)} a ${formatBRL(cost.totalMax)} (${cost.tempoEstimadoHoras})`,
      ``,
      `PROBLEMAS PROVÁVEIS:`,
      ...report.problemasIdentificados.map((p, i) => `${i + 1}. ${p.nome} (${p.sistema}) — Prob. ${p.probabilidade}`),
      ``,
      `TESTES DE CONFIRMAÇÃO:`,
      ...report.testesConfirmacao.map((t) => `- ${t}`),
    ];

    try {
      await navigator.clipboard.writeText(lines.join('\n'));
      setCopied(true);
      setTimeout(() => setCopied(false), 2500);
    } catch {
      setCopied(false);
    }
  }

  return (
    <div className="print-report flex flex-col gap-8">
      {/* Top Action Bar */}
      <div className="no-print flex flex-wrap items-center justify-between gap-4 border-b border-[#1F2735] pb-4">
        <div className="flex items-center gap-4">
          {onBack && (
            <button
              type="button"
              onClick={onBack}
              className="inline-flex items-center gap-1.5 text-xs font-medium text-[#9AA5B8] hover:text-[#E6EBF2] transition-colors cursor-pointer"
            >
              <ArrowLeft className="w-4 h-4" />
              Voltar
            </button>
          )}
          <div className="text-xs text-[#6C788C] flex items-center gap-2">
            <span>{vehicleTitle}</span>
            <span aria-hidden="true">·</span>
            <span>{getZoneLabel(record.zone)}</span>
            <span aria-hidden="true">·</span>
            <span>{formatDateTime(record.createdAt)}</span>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={handleCopySummary}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 min-h-[40px] border border-[#2E394C] text-xs font-medium text-[#E6EBF2] hover:bg-[#171E2A] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            {copied ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
            {copied ? 'Copiado' : 'Copiar para oficina'}
          </button>
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 min-h-[40px] border border-[#2E394C] text-xs font-medium text-[#E6EBF2] hover:bg-[#171E2A] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Printer className="w-3.5 h-3.5" />
            Imprimir / PDF
          </button>
          {onNewDiagnosis && (
            <button
              type="button"
              onClick={onNewDiagnosis}
              className="px-4 py-2 min-h-[40px] bg-amber-500 text-[#0A0D12] text-xs font-semibold hover:bg-amber-400 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Novo diagnóstico
            </button>
          )}
        </div>
      </div>

      {/* Executive Verdict Header */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start border-b border-[#1F2735] pb-8">
        <div className="lg:col-span-8 flex flex-col gap-4">
          <div className="flex flex-wrap items-center gap-2 text-xs text-[#9AA5B8]">
            <span className={`font-semibold ${sev.textClass}`}>
              {sev.glyph} Gravidade {sev.label}
            </span>
            <span aria-hidden="true">·</span>
            <span>{CONFIDENCE_LABELS[report.confiancaAnalise]}</span>
            <span aria-hidden="true">·</span>
            <span>{report.diagnosticoPrincipal.sistemaAfetado}</span>
          </div>

          <h2 className="font-display text-2xl sm:text-3xl font-bold text-[#E6EBF2] leading-tight text-balance">
            {report.diagnosticoPrincipal.titulo}
          </h2>

          <p className="text-sm sm:text-[15px] text-[#CBD5E1] leading-relaxed max-w-[70ch]">
            {report.resumoExecutivo}
          </p>

          <div
            className={`flex items-start gap-3 p-4 border text-xs leading-relaxed ${
              report.podeDirigir
                ? 'border-emerald-500/30 bg-emerald-500/5 text-emerald-200'
                : 'border-rose-500/40 bg-rose-500/5 text-rose-200'
            }`}
          >
            {report.podeDirigir ? (
              <ShieldCheck className="w-5 h-5 text-emerald-400 shrink-0 mt-0.5" />
            ) : (
              <ShieldAlert className="w-5 h-5 text-rose-400 shrink-0 mt-0.5" />
            )}
            <div>
              <div className="font-semibold text-[#E6EBF2] mb-0.5">
                {report.podeDirigir
                  ? 'Pode dirigir com cautela até a verificação'
                  : 'Não recomendado continuar rodando antes da inspeção'}
              </div>
              <p className="text-[#CBD5E1]">{report.orientacaoSeguranca}</p>
            </div>
          </div>
        </div>

        {/* Cost Estimate Summary Panel */}
        <div className="lg:col-span-4 bg-[#11161F] border border-[#1F2735] p-5 flex flex-col gap-4">
          <div className="flex items-center justify-between text-xs text-[#9AA5B8]">
            <span>Estimativa de reparo (Brasil)</span>
            <span className="inline-flex items-center gap-1 font-mono text-[#CBD5E1]">
              <Clock className="w-3.5 h-3.5 text-amber-400" />
              {cost.tempoEstimadoHoras}
            </span>
          </div>

          <div className="font-mono text-2xl sm:text-3xl font-semibold text-amber-400 tracking-tight">
            {formatBRL(cost.totalMin)} – {formatBRL(cost.totalMax)}
          </div>

          {/* Minimalist Cost Split Bar */}
          <div className="flex flex-col gap-1.5">
            <div className="h-2 w-full bg-[#1F2735] flex overflow-hidden">
              <div className="bg-amber-500 h-full" style={{ width: `${pecasSharePct}%` }} />
              <div className="bg-[#566782] h-full" style={{ width: `${maoDeObraSharePct}%` }} />
            </div>
            <div className="flex justify-between text-[11px] font-mono text-[#9AA5B8]">
              <span>Peças ({pecasSharePct}%)</span>
              <span>Mão de obra ({maoDeObraSharePct}%)</span>
            </div>
          </div>

          <div className="divide-y divide-[#1F2735] text-xs border-t border-[#1F2735]">
            <div className="py-2.5 flex justify-between gap-2">
              <span className="text-[#9AA5B8]">Peças estimadas</span>
              <span className="font-mono text-[#E6EBF2]">
                {formatBRL(cost.pecasMin)} – {formatBRL(cost.pecasMax)}
              </span>
            </div>
            <div className="py-2.5 flex justify-between gap-2">
              <span className="text-[#9AA5B8]">Mão de obra</span>
              <span className="font-mono text-[#E6EBF2]">
                {formatBRL(cost.maoDeObraMin)} – {formatBRL(cost.maoDeObraMax)}
              </span>
            </div>
          </div>

          <p className="text-[11px] text-[#6C788C] leading-relaxed">{cost.observacoes}</p>
        </div>
      </section>

      {/* Technical Correlation & Acoustic Signature */}
      <section className="grid grid-cols-1 lg:grid-cols-2 gap-8 border-b border-[#1F2735] pb-8">
        <div className="flex flex-col gap-3">
          <h3 className="font-display text-lg font-semibold text-[#E6EBF2]">
            Análise técnica e correlação
          </h3>
          <p className="text-sm text-[#CBD5E1] leading-relaxed">
            {report.diagnosticoPrincipal.explicacaoTecnica}
          </p>
          <p className="text-xs text-[#9AA5B8] leading-relaxed pt-2 border-t border-[#1F2735]">
            <strong className="text-[#E6EBF2]">Correlação áudio + OBD-II:</strong>{' '}
            {report.diagnosticoPrincipal.correlacaoAudioObd}
          </p>
          <p className="text-xs text-[#6C788C] leading-relaxed">
            <strong className="text-[#9AA5B8]">Base da confiança:</strong>{' '}
            {report.justificativaConfianca}
          </p>
        </div>

        <div className="flex flex-col gap-3">
          <h3 className="font-display text-lg font-semibold text-[#E6EBF2]">
            Assinatura acústica analisada
          </h3>
          <div className="divide-y divide-[#1F2735] border-y border-[#1F2735] text-xs">
            <div className="py-3 flex justify-between gap-4">
              <span className="text-[#6C788C] shrink-0">Perfil sonoro</span>
              <span className="text-[#E6EBF2] text-right">{report.assinaturaAcustica.perfilSonoro}</span>
            </div>
            <div className="py-3 flex justify-between gap-4">
              <span className="text-[#6C788C] shrink-0">Faixa relevante</span>
              <span className="font-mono text-amber-400 text-right">
                {report.assinaturaAcustica.faixaFrequenciaRelevante}
              </span>
            </div>
            {record.acousticMetrics && (
              <div className="py-3 flex justify-between gap-4">
                <span className="text-[#6C788C] shrink-0">Pico medido / RMS</span>
                <span className="font-mono text-[#E6EBF2] text-right">
                  {record.acousticMetrics.picoFrequenciaHz} Hz · {record.acousticMetrics.rmsDb} dB
                </span>
              </div>
            )}
            {record.conditions.length > 0 && (
              <div className="py-3 flex justify-between gap-4">
                <span className="text-[#6C788C] shrink-0">Condições relatadas</span>
                <span className="text-[#CBD5E1] text-right">
                  {record.conditions.map(getConditionLabel).join(' · ')}
                </span>
              </div>
            )}
          </div>
          <p className="text-xs text-[#9AA5B8] leading-relaxed">
            {report.assinaturaAcustica.observacoes}
          </p>
        </div>
      </section>

      {/* Identified Issues */}
      <section className="flex flex-col gap-4 border-b border-[#1F2735] pb-8">
        <h3 className="font-display text-lg font-semibold text-[#E6EBF2]">
          Causas e problemas identificados
        </h3>
        <div className="divide-y divide-[#1F2735] border-y border-[#1F2735]">
          {report.problemasIdentificados.map((issue, idx) => {
            const issueSev = SEVERITY_META[issue.gravidade] ?? SEVERITY_META.media;
            return (
              <div key={idx} className="py-5 grid grid-cols-1 lg:grid-cols-12 gap-5">
                <div className="lg:col-span-5 flex flex-col gap-1.5">
                  <div className="flex items-center gap-2 text-xs text-[#9AA5B8]">
                    <span className="font-mono text-[#6C788C]">0{idx + 1}.</span>
                    <span>{issue.sistema}</span>
                    <span aria-hidden="true">·</span>
                    <span className={issueSev.textClass}>
                      {issueSev.glyph} {issueSev.label}
                    </span>
                  </div>
                  <h4 className="font-display text-base font-semibold text-[#E6EBF2]">
                    {issue.nome}
                  </h4>
                  <div className="text-xs text-[#9AA5B8]">
                    Probabilidade <strong className="text-[#E6EBF2]">{issue.probabilidade}</strong>
                  </div>
                </div>
                <div className="lg:col-span-7 flex flex-col gap-3 text-xs">
                  <p className="text-[#CBD5E1] leading-relaxed">{issue.explicacao}</p>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-1">
                    <div>
                      <div className="text-[#6C788C] mb-1">Evidências</div>
                      <ul className="space-y-1 text-[#CBD5E1]">
                        {issue.evidencias.map((ev, i) => (
                          <li key={i}>• {ev}</li>
                        ))}
                      </ul>
                    </div>
                    <div>
                      <div className="text-[#6C788C] mb-1">Peças envolvidas</div>
                      <ul className="space-y-1 text-[#CBD5E1]">
                        {issue.pecasEnvolvidas.map((part, i) => (
                          <li key={i}>• {part}</li>
                        ))}
                      </ul>
                    </div>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* Analyzed OBD-II Codes */}
      {report.codigosObdAnalisados && report.codigosObdAnalisados.length > 0 && (
        <section className="flex flex-col gap-4 border-b border-[#1F2735] pb-8">
          <h3 className="font-display text-lg font-semibold text-[#E6EBF2]">
            Interpretação dos códigos OBD-II enviados
          </h3>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs border-collapse">
              <thead>
                <tr className="border-b border-[#1F2735] text-[#6C788C]">
                  <th className="py-2 pr-4 font-medium">Código</th>
                  <th className="py-2 pr-4 font-medium">Diagnóstico</th>
                  <th className="py-2 pr-4 font-medium">Causas prováveis</th>
                  <th className="py-2 font-medium">Relação com o som</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#1A222E]">
                {report.codigosObdAnalisados.map((item) => (
                  <tr key={item.codigo} className="align-top">
                    <td className="py-3 pr-4 font-mono font-semibold text-amber-400 whitespace-nowrap">
                      {item.codigo}
                    </td>
                    <td className="py-3 pr-4 text-[#E6EBF2]">
                      <div className="font-semibold mb-1">{item.titulo}</div>
                      <div className="text-[#9AA5B8] leading-relaxed">{item.descricao}</div>
                    </td>
                    <td className="py-3 pr-4 text-[#CBD5E1]">
                      {item.causasProvaveis.join(', ')}
                    </td>
                    <td className="py-3 text-[#9AA5B8] leading-relaxed">{item.relacaoComSom}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {/* Action / Solution Plan */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-8">
        <div className="lg:col-span-7 flex flex-col gap-4">
          <h3 className="font-display text-lg font-semibold text-[#E6EBF2] inline-flex items-center gap-2">
            <Wrench className="w-4 h-4 text-amber-400" />
            Plano de solução recomendado
          </h3>
          <ol className="divide-y divide-[#1F2735] border-y border-[#1F2735]">
            {report.planoDeSolucao.map((step) => (
              <li key={step.ordem} className="py-4 flex gap-4">
                <span className="font-mono text-sm font-semibold text-amber-400 shrink-0 w-7">
                  {String(step.ordem).padStart(2, '0')}
                </span>
                <div className="flex flex-col gap-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-sm font-semibold text-[#E6EBF2]">{step.titulo}</span>
                    <span className="text-[11px] text-[#6C788C]">
                      · Complexidade {step.complexidade}
                      {step.podeFazerEmCasa ? ' · Inspeção possível em casa' : ' · Oficina recomendada'}
                    </span>
                  </div>
                  <p className="text-xs text-[#CBD5E1] leading-relaxed">{step.descricao}</p>
                </div>
              </li>
            ))}
          </ol>
        </div>

        <div className="lg:col-span-5 flex flex-col gap-6">
          <div>
            <h3 className="font-display text-base font-semibold text-[#E6EBF2] mb-3">
              Testes para confirmar antes de trocar peças
            </h3>
            <ul className="space-y-2.5 text-xs text-[#CBD5E1] leading-relaxed">
              {report.testesConfirmacao.map((t, i) => (
                <li key={i} className="flex gap-2.5 border-b border-[#1A222E] pb-2.5">
                  <span className="font-mono text-amber-400 shrink-0">{i + 1}.</span>
                  <span>{t}</span>
                </li>
              ))}
            </ul>
          </div>

          <div>
            <h3 className="font-display text-base font-semibold text-[#E6EBF2] mb-3">
              O que perguntar ao mecânico
            </h3>
            <ul className="space-y-2 text-xs text-[#9AA5B8] leading-relaxed">
              {report.perguntasParaOficina.map((q, i) => (
                <li key={i}>• {q}</li>
              ))}
            </ul>
          </div>
        </div>
      </section>

      <p className="text-[11px] text-[#6C788C] border-t border-[#1F2735] pt-4 leading-relaxed">
        Este relatório é uma pré-análise assistida por áudio e telemetria OBD-II com valores de referência para o mercado brasileiro. Confirme sempre o diagnóstico com inspeção física presencial em uma oficina de confiança antes da compra de peças.
      </p>
    </div>
  );
}
