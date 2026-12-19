export type SeverityLevel = 'baixa' | 'media' | 'alta' | 'critica';

export type ConfidenceLevel = 'alta' | 'media' | 'baixa';

export type VehicleZone =
  | 'geral'
  | 'motor'
  | 'correias'
  | 'freios'
  | 'suspensao'
  | 'escapamento'
  | 'transmissao'
  | 'direcao';

export type OperatingCondition =
  | 'marcha_lenta'
  | 'partida_frio'
  | 'aceleracao'
  | 'desaceleracao'
  | 'frenagem'
  | 'curva'
  | 'piso_irregular'
  | 'ar_condicionado';

export interface VehicleInfo {
  marca: string;
  modelo: string;
  ano: string;
  motorizacao: string;
  quilometragem: string;
  combustivel: 'flex' | 'gasolina' | 'etanol' | 'diesel' | 'hibrido' | 'eletrico';
}

export interface AcousticMetrics {
  duracaoSegundos: number;
  picoFrequenciaHz: number;
  rmsDb: number;
  picoDb: number;
  fatorCrista: number;
  energiaGravePct: number; // 20 - 250 Hz
  energiaMediaPct: number; // 250 - 2000 Hz
  energiaAgudaPct: number; // 2000 - 12000 Hz
  transientesPorSegundo: number;
}

export interface ObdPidReadings {
  rpm?: number;
  velocidadeKmh?: number;
  tempArrefecimentoC?: number;
  cargaMotorPct?: number;
  borboletaPct?: number;
  pressaoMapKpa?: number;
  fluxoMafGs?: number;
  stftPct?: number;
  ltftPct?: number;
  voltagemBateriaV?: number;
  tempAdmissaoC?: number;
  avancoIgnicaoGraus?: number;
  nivelCombustivelPct?: number;
  pressaoCombustivelKpa?: number;
  pressaoBarometricaKpa?: number;
  tempCatalisadorB1C?: number;
  sondaLambdaB1S1V?: number;
  sondaLambdaB1S2V?: number;
  tempOleoMotorC?: number;
  pressaoRailKpa?: number;
  distanciaComLuzKm?: number;
  distanciaDesdeLimpezaKm?: number;
  tempoLigadoSeg?: number;
  odometroKm?: number;
  pedalAceleradorPct?: number;
}

export interface ObdDtcCode {
  code: string;
  status: 'armazenado' | 'pendente' | 'permanente' | 'manual';
  description?: string;
}

export interface DiagnosedIssue {
  nome: string;
  sistema: string;
  probabilidade: ConfidenceLevel;
  gravidade: SeverityLevel;
  evidencias: string[];
  pecasEnvolvidas: string[];
  explicacao: string;
}

export interface CostEstimate {
  moeda: 'BRL';
  pecasMin: number;
  pecasMax: number;
  maoDeObraMin: number;
  maoDeObraMax: number;
  totalMin: number;
  totalMax: number;
  tempoEstimadoHoras: string;
  observacoes: string;
}

export interface SolutionStep {
  ordem: number;
  titulo: string;
  descricao: string;
  complexidade: 'simples' | 'intermediaria' | 'especializada';
  podeFazerEmCasa: boolean;
}

export interface ObdCodeAnalysis {
  codigo: string;
  titulo: string;
  descricao: string;
  causasProvaveis: string[];
  relacaoComSom: string;
}

export interface DiagnosticReport {
  resumoExecutivo: string;
  gravidadeGeral: SeverityLevel;
  podeDirigir: boolean;
  orientacaoSeguranca: string;
  confiancaAnalise: ConfidenceLevel;
  justificativaConfianca: string;
  diagnosticoPrincipal: {
    titulo: string;
    sistemaAfetado: string;
    explicacaoTecnica: string;
    correlacaoAudioObd: string;
  };
  assinaturaAcustica: {
    perfilSonoro: string;
    faixaFrequenciaRelevante: string;
    observacoes: string;
  };
  problemasIdentificados: DiagnosedIssue[];
  codigosObdAnalisados: ObdCodeAnalysis[];
  estimativaCusto: CostEstimate;
  planoDeSolucao: SolutionStep[];
  testesConfirmacao: string[];
  perguntasParaOficina: string[];
}

export interface SavedDiagnosticRecord {
  id: string;
  createdAt: string;
  vehicle: VehicleInfo;
  zone: VehicleZone;
  conditions: OperatingCondition[];
  symptomsText: string;
  hasAudio: boolean;
  audioLabel?: string;
  acousticMetrics?: AcousticMetrics;
  obdCodes: ObdDtcCode[];
  obdPids: ObdPidReadings;
  obdConnectionMode: 'desconectado' | 'bluetooth' | 'usb' | 'manual';
  report: DiagnosticReport;
}

export interface DtcQuickLookupResult {
  codigo: string;
  sistema: string;
  titulo: string;
  descricao: string;
  gravidade: SeverityLevel;
  podeDirigir: boolean;
  causasComuns: string[];
  planoSolucao: string[];
  custoEstimadoMin: number;
  custoEstimadoMax: number;
  verificacaoInicial: string;
}

export interface VinDecodeResult {
  vin: string;
  marca: string;
  modelo: string;
  ano: string;
  motorizacao: string;
  combustivel: VehicleInfo['combustivel'];
  regiaoFabricacao: string;
  confianca: ConfidenceLevel;
  observacao: string;
  fonte: 'nhtsa+ia' | 'wmi+ia';
}

export type ActiveTab = 'diagnostico' | 'obd' | 'sensores' | 'espectro' | 'historico';
