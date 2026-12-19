import { useMemo, useState } from 'react';
import { Search, Trash2, ArrowRight } from 'lucide-react';
import type { SavedDiagnosticRecord, SeverityLevel } from '../types/diagnostic';
import { SEVERITY_META, formatBRL, formatDateTime, getZoneLabel } from '../lib/formatters';

interface HistoryViewProps {
  records: SavedDiagnosticRecord[];
  onOpenRecord: (record: SavedDiagnosticRecord) => void;
  onDeleteRecord: (id: string) => void;
  onStartNew: () => void;
}

export function HistoryView({
  records,
  onOpenRecord,
  onDeleteRecord,
  onStartNew,
}: HistoryViewProps) {
  const [query, setQuery] = useState('');
  const [severityFilter, setSeverityFilter] = useState<'todas' | SeverityLevel>('todas');

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return records.filter((rec) => {
      if (severityFilter !== 'todas' && rec.report.gravidadeGeral !== severityFilter) {
        return false;
      }
      if (!q) return true;
      const haystack = [
        rec.vehicle.marca,
        rec.vehicle.modelo,
        rec.vehicle.ano,
        rec.report.diagnosticoPrincipal.titulo,
        rec.symptomsText,
        ...rec.obdCodes.map((c) => c.code),
      ]
        .join(' ')
        .toLowerCase();
      return haystack.includes(q);
    });
  }, [records, query, severityFilter]);

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-[#1F2735] pb-4">
        <div>
          <h2 className="font-display text-2xl font-bold text-[#E6EBF2]">
            Histórico de diagnósticos
          </h2>
          <p className="text-xs text-[#9AA5B8] mt-1">
            Registros salvos localmente neste navegador ({records.length} análise{records.length === 1 ? '' : 's'}).
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-[#6C788C] absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Buscar carro, falha ou código..."
              className="pl-9 pr-3 py-2 min-h-[40px] w-60 bg-[#11161F] border border-[#1F2735] text-xs text-[#E6EBF2] placeholder:text-[#6C788C] focus:outline-none focus:border-amber-500"
            />
          </div>

          <div className="flex items-center gap-1 bg-[#11161F] border border-[#1F2735] p-1">
            {(['todas', 'critica', 'alta', 'media', 'baixa'] as const).map((level) => (
              <button
                key={level}
                type="button"
                onClick={() => setSeverityFilter(level)}
                className={`px-2.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  severityFilter === level
                    ? 'bg-[#1F2735] text-[#E6EBF2]'
                    : 'text-[#6C788C] hover:text-[#CBD5E1]'
                }`}
              >
                {level === 'todas' ? 'Todas' : SEVERITY_META[level].label}
              </button>
            ))}
          </div>
        </div>
      </div>

      {records.length === 0 ? (
        <div className="bg-[#11161F] border border-[#1F2735] py-16 px-6 text-center flex flex-col items-center gap-4">
          <p className="text-sm text-[#9AA5B8] max-w-md">
            Nenhum diagnóstico salvo ainda. Grave o som do veículo ou leia os códigos OBD-II para gerar seu primeiro relatório completo.
          </p>
          <button
            type="button"
            onClick={onStartNew}
            className="px-4 py-2 min-h-[40px] bg-amber-500 text-[#0A0D12] text-xs font-semibold hover:bg-amber-400 transition-colors cursor-pointer"
          >
            Fazer primeiro diagnóstico
          </button>
        </div>
      ) : filtered.length === 0 ? (
        <div className="py-12 text-center text-xs text-[#6C788C]">
          Nenhum registro corresponde ao filtro atual.
        </div>
      ) : (
        <div className="overflow-x-auto bg-[#11161F] border border-[#1F2735]">
          <table className="w-full text-left text-xs border-collapse">
            <thead>
              <tr className="border-b border-[#1F2735] text-[#6C788C]">
                <th className="py-3 px-4 font-medium">Data</th>
                <th className="py-3 px-4 font-medium">Veículo</th>
                <th className="py-3 px-4 font-medium">Diagnóstico principal</th>
                <th className="py-3 px-4 font-medium">Fontes</th>
                <th className="py-3 px-4 font-medium">Gravidade</th>
                <th className="py-3 px-4 font-medium text-right">Estimativa</th>
                <th className="py-3 px-4 font-medium text-right">Ações</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#1A222E]">
              {filtered.map((rec) => {
                const sev = SEVERITY_META[rec.report.gravidadeGeral] ?? SEVERITY_META.media;
                const vehicleLabel =
                  [rec.vehicle.marca, rec.vehicle.modelo, rec.vehicle.ano].filter(Boolean).join(' ') ||
                  'Veículo sem nome';
                const sources = [
                  rec.hasAudio ? 'Áudio' : null,
                  rec.obdCodes.length > 0 ? `${rec.obdCodes.length} DTC` : null,
                  Object.keys(rec.obdPids).length > 0 ? 'PIDs' : null,
                ]
                  .filter(Boolean)
                  .join(' · ') || 'Relato';

                return (
                  <tr
                    key={rec.id}
                    className="hover:bg-[#151C27] transition-colors"
                  >
                    <td className="py-3.5 px-4 font-mono text-[#9AA5B8] whitespace-nowrap">
                      {formatDateTime(rec.createdAt)}
                    </td>
                    <td className="py-3.5 px-4 text-[#E6EBF2] whitespace-nowrap">
                      <div>{vehicleLabel}</div>
                      <div className="text-[11px] text-[#6C788C]">{getZoneLabel(rec.zone)}</div>
                    </td>
                    <td className="py-3.5 px-4 text-[#E6EBF2] max-w-xs truncate">
                      {rec.report.diagnosticoPrincipal.titulo}
                    </td>
                    <td className="py-3.5 px-4 text-[#9AA5B8] whitespace-nowrap">
                      {sources}
                    </td>
                    <td className={`py-3.5 px-4 whitespace-nowrap font-medium ${sev.textClass}`}>
                      {sev.glyph} {sev.label}
                    </td>
                    <td className="py-3.5 px-4 font-mono text-right text-[#E6EBF2] whitespace-nowrap">
                      {formatBRL(rec.report.estimativaCusto.totalMin)} –{' '}
                      {formatBRL(rec.report.estimativaCusto.totalMax)}
                    </td>
                    <td className="py-3.5 px-4 text-right whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => onOpenRecord(rec)}
                        className="inline-flex items-center gap-1 text-amber-400 hover:text-amber-300 font-medium mr-3 cursor-pointer"
                      >
                        Abrir
                        <ArrowRight className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => onDeleteRecord(rec.id)}
                        aria-label="Excluir diagnóstico"
                        className="text-[#6C788C] hover:text-rose-400 align-middle cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
