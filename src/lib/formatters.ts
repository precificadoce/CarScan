import type {
  ConfidenceLevel,
  OperatingCondition,
  SavedDiagnosticRecord,
  SeverityLevel,
  VehicleZone,
} from '../types/diagnostic';

const HISTORY_KEY = 'motriz_diag_history_v1';

export function formatBRL(value: number): string {
  const safe = Number.isFinite(value) ? value : 0;
  return new Intl.NumberFormat('pt-BR', {
    style: 'currency',
    currency: 'BRL',
    maximumFractionDigits: 0,
  }).format(safe);
}

export function formatDateTime(iso: string): string {
  try {
    return new Intl.DateTimeFormat('pt-BR', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    }).format(new Date(iso));
  } catch {
    return iso;
  }
}

export const SEVERITY_META: Record<
  SeverityLevel,
  { label: string; glyph: string; textClass: string; borderClass: string }
> = {
  baixa: {
    label: 'Baixa',
    glyph: '●',
    textClass: 'text-emerald-400',
    borderClass: 'border-emerald-500/30',
  },
  media: {
    label: 'Média',
    glyph: '▲',
    textClass: 'text-amber-400',
    borderClass: 'border-amber-500/30',
  },
  alta: {
    label: 'Alta',
    glyph: '▲',
    textClass: 'text-orange-400',
    borderClass: 'border-orange-500/30',
  },
  critica: {
    label: 'Crítica',
    glyph: '✖',
    textClass: 'text-rose-400',
    borderClass: 'border-rose-500/40',
  },
};

export const CONFIDENCE_LABELS: Record<ConfidenceLevel, string> = {
  alta: 'Confiança alta',
  media: 'Confiança média',
  baixa: 'Confiança baixa',
};

export const ZONE_OPTIONS: Array<{ id: VehicleZone; label: string; hint: string }> = [
  { id: 'geral', label: 'Geral', hint: 'Não sei a origem exata' },
  { id: 'motor', label: 'Motor', hint: 'Cabeçote, válvulas, ignição' },
  { id: 'correias', label: 'Correias e polias', hint: 'Tensor, alternador, bomba' },
  { id: 'freios', label: 'Freios', hint: 'Pastilhas, discos, pinças' },
  { id: 'suspensao', label: 'Suspensão', hint: 'Amortecedores, buchas, rodas' },
  { id: 'escapamento', label: 'Escapamento', hint: 'Coletor, catalisador, silenciador' },
  { id: 'transmissao', label: 'Transmissão', hint: 'Câmbio, embreagem, homocinética' },
  { id: 'direcao', label: 'Direção', hint: 'Caixa, bomba, terminais' },
];

export const CONDITION_OPTIONS: Array<{ id: OperatingCondition; label: string }> = [
  { id: 'marcha_lenta', label: 'Marcha lenta' },
  { id: 'partida_frio', label: 'Partida a frio' },
  { id: 'aceleracao', label: 'Acelerando' },
  { id: 'desaceleracao', label: 'Desacelerando' },
  { id: 'frenagem', label: 'Freando' },
  { id: 'curva', label: 'Fazendo curva' },
  { id: 'piso_irregular', label: 'Piso irregular' },
  { id: 'ar_condicionado', label: 'Com ar-condicionado' },
];

export function getZoneLabel(zone: VehicleZone): string {
  return ZONE_OPTIONS.find((z) => z.id === zone)?.label ?? 'Geral';
}

export function getConditionLabel(cond: OperatingCondition): string {
  return CONDITION_OPTIONS.find((c) => c.id === cond)?.label ?? cond;
}

export function loadHistory(): SavedDiagnosticRecord[] {
  try {
    const raw = localStorage.getItem(HISTORY_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveHistory(records: SavedDiagnosticRecord[]): void {
  try {
    localStorage.setItem(HISTORY_KEY, JSON.stringify(records.slice(0, 50)));
  } catch {
    // Ignore storage quota issues
  }
}
