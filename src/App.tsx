import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  ArrowRight,
  CarFront,
  ChevronRight,
  Loader2,
} from 'lucide-react';
import type {
  ActiveTab,
  ObdDtcCode,
  ObdPidReadings,
  OperatingCondition,
  SavedDiagnosticRecord,
  VehicleInfo,
  VehicleZone,
  VinDecodeResult,
} from './types/diagnostic';
import type { AnalyzedAudioFile } from './lib/audioAnalyzer';
import { Elm327Connection, type ObdConnectionMode } from './lib/obdClient';
import {
  CONDITION_OPTIONS,
  getZoneLabel,
  loadHistory,
  saveHistory,
} from './lib/formatters';
import { AcousticStage } from './components/AcousticStage';
import { VehicleZoneDiagram } from './components/VehicleZoneDiagram';
import { ObdPanel } from './components/ObdPanel';
import { SensorsView } from './components/SensorsView';
import { DiagnosticReportView } from './components/DiagnosticReportView';
import { HistoryView } from './components/HistoryView';
import { OfflineIndicator, PWAInstallButton } from './components/PWAInstallButton';

const HERO_IMAGE = '/src/assets/images/engine_diagnostic_bay_1797639962448.jpg';

const INITIAL_VEHICLE: VehicleInfo = {
  marca: '',
  modelo: '',
  ano: '',
  motorizacao: '',
  quilometragem: '',
  combustivel: 'flex',
};

export default function App() {
  const [activeTab, setActiveTab] = useState<ActiveTab>('diagnostico');
  const [vehicle, setVehicle] = useState<VehicleInfo>(INITIAL_VEHICLE);
  const [zone, setZone] = useState<VehicleZone>('motor');
  const [conditions, setConditions] = useState<OperatingCondition[]>(['marcha_lenta']);
  const [symptomsText, setSymptomsText] = useState('');
  const [audio, setAudio] = useState<AnalyzedAudioFile | null>(null);

  // OBD-II state shared across tabs
  const obdRef = useRef<Elm327Connection | null>(null);
  if (!obdRef.current) obdRef.current = new Elm327Connection();
  const [obdMode, setObdMode] = useState<ObdConnectionMode>('desconectado');
  const [obdDeviceName, setObdDeviceName] = useState('');
  const [obdCodes, setObdCodes] = useState<ObdDtcCode[]>([]);
  const [obdPids, setObdPids] = useState<ObdPidReadings>({});
  const [obdSupportedPids, setObdSupportedPids] = useState<string[]>([]);
  const [detectedVin, setDetectedVin] = useState<VinDecodeResult | null>(null);

  function handleVehicleDetected(patch: Partial<VehicleInfo>, meta?: VinDecodeResult) {
    setVehicle((prev) => ({
      ...prev,
      ...patch,
    }));
    if (meta) setDetectedVin(meta);
  }

  // Submission / report state
  const [isDiagnosing, setIsDiagnosing] = useState(false);
  const [diagnoseError, setDiagnoseError] = useState<string | null>(null);
  const [activeReport, setActiveReport] = useState<SavedDiagnosticRecord | null>(null);
  const [history, setHistory] = useState<SavedDiagnosticRecord[]>(() => loadHistory());
  const [heroImgFailed, setHeroImgFailed] = useState(false);

  const formRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    saveHistory(history);
  }, [history]);

  useEffect(() => {
    return () => {
      obdRef.current?.disconnect().catch(() => {});
    };
  }, []);

  const hasAnyEvidence = useMemo(() => {
    return (
      audio !== null ||
      obdCodes.length > 0 ||
      Object.keys(obdPids).length > 0 ||
      symptomsText.trim().length > 0
    );
  }, [audio, obdCodes, obdPids, symptomsText]);

  function toggleCondition(id: OperatingCondition) {
    setConditions((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  }

  function handleResetForNew() {
    setActiveReport(null);
    setDiagnoseError(null);
    setActiveTab('diagnostico');
    setTimeout(() => {
      formRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }, 50);
  }

  async function handleRunDiagnosis() {
    setDiagnoseError(null);
    if (!hasAnyEvidence) {
      setDiagnoseError(
        'Para gerar um diagnóstico real, grave/envie o som do veículo, conecte ou informe códigos OBD-II, ou descreva o sintoma percebido.'
      );
      return;
    }

    setIsDiagnosing(true);
    try {
      const response = await fetch('/api/diagnose', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          vehicle,
          zone,
          conditions,
          symptomsText,
          audioBase64: audio?.base64,
          audioMimeType: audio?.mimeType,
          acousticMetrics: audio?.metrics,
          obdCodes,
          obdPids,
        }),
      });

      const data = await response.json();
      if (!response.ok) {
        throw new Error(data.error || 'Erro ao executar o diagnóstico completo.');
      }

      const newRecord: SavedDiagnosticRecord = {
        id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        createdAt: new Date().toISOString(),
        vehicle: { ...vehicle },
        zone,
        conditions: [...conditions],
        symptomsText: symptomsText.trim(),
        hasAudio: Boolean(audio),
        audioLabel: audio?.label,
        acousticMetrics: audio?.metrics,
        obdCodes: [...obdCodes],
        obdPids: { ...obdPids },
        obdConnectionMode: obdMode,
        report: data.report,
      };

      setHistory((prev) => [newRecord, ...prev]);
      setActiveReport(newRecord);
      setActiveTab('diagnostico');
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } catch (err) {
      setDiagnoseError(
        err instanceof Error
          ? err.message
          : 'Não foi possível concluir a análise agora. Tente novamente.'
      );
    } finally {
      setIsDiagnosing(false);
    }
  }

  function handleDeleteRecord(id: string) {
    setHistory((prev) => prev.filter((item) => item.id !== id));
    if (activeReport?.id === id) setActiveReport(null);
  }

  return (
    <div className="min-h-screen flex flex-col bg-[#0A0D12] text-[#E6EBF2]">
      {/* Top Bar Contract: Brand wordmark | 4 concise links | 1 primary action */}
      <header className="no-print sticky top-0 z-30 h-16 bg-[#0A0D12]/95 backdrop-blur border-b border-[#1F2735]">
        <div className="max-w-[1320px] mx-auto h-full px-4 sm:px-8 flex items-center justify-between gap-8">
          <button
            type="button"
            onClick={() => {
              setActiveTab('diagnostico');
              setActiveReport(null);
            }}
            className="font-display text-lg font-bold tracking-tight text-[#E6EBF2] whitespace-nowrap shrink-0 cursor-pointer"
          >
            CarScan
          </button>

          <nav className="hidden md:flex items-center gap-7 text-sm font-medium text-[#9AA5B8]">
            {(
              [
                { id: 'diagnostico', label: 'Diagnóstico' },
                { id: 'obd', label: 'OBD-II' },
                { id: 'sensores', label: 'Sensores' },
                { id: 'espectro', label: 'Espectro' },
                { id: 'historico', label: 'Histórico' },
              ] as Array<{ id: ActiveTab; label: string }>
            ).map((item) => {
              const active = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setActiveTab(item.id)}
                  className={`py-1 whitespace-nowrap shrink-0 transition-colors cursor-pointer border-b-2 ${
                    active
                      ? 'text-[#E6EBF2] border-amber-500'
                      : 'text-[#9AA5B8] border-transparent hover:text-[#E6EBF2]'
                  }`}
                >
                  {item.label}
                </button>
              );
            })}
          </nav>

          <div className="flex items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={handleResetForNew}
              className="px-4 py-2 min-h-[40px] bg-amber-500 text-[#0A0D12] text-xs font-semibold hover:bg-amber-400 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Novo diagnóstico
            </button>
          </div>
        </div>
      </header>

      {/* Mobile navigation strip (compact, under sticky cap) */}
      <nav className="no-print md:hidden border-b border-[#1F2735] bg-[#0D1118] px-3 py-1.5 flex items-center gap-1 overflow-x-auto">
        {(
          [
            { id: 'diagnostico', label: 'Diagnóstico' },
            { id: 'obd', label: 'OBD-II' },
            { id: 'sensores', label: 'Sensores' },
            { id: 'espectro', label: 'Espectro' },
            { id: 'historico', label: 'Histórico' },
          ] as Array<{ id: ActiveTab; label: string }>
        ).map((item) => (
          <button
            key={item.id}
            type="button"
            onClick={() => setActiveTab(item.id)}
            className={`px-3 py-2 text-xs font-medium whitespace-nowrap shrink-0 cursor-pointer ${
              activeTab === item.id
                ? 'text-amber-400 bg-amber-500/10'
                : 'text-[#9AA5B8]'
            }`}
          >
            {item.label}
          </button>
        ))}
      </nav>

      {/* Main Content */}
      <main className="flex-1 max-w-[1320px] w-full mx-auto px-4 sm:px-8 py-8 sm:py-10">
        {activeTab === 'diagnostico' && activeReport ? (
          <DiagnosticReportView
            record={activeReport}
            onBack={() => setActiveReport(null)}
            onNewDiagnosis={handleResetForNew}
          />
        ) : activeTab === 'diagnostico' ? (
          <div className="flex flex-col gap-10">
            {/* Hero Banner: Precision Split with Photography */}
            <section className="grid grid-cols-1 lg:grid-cols-12 items-stretch border border-[#1F2735] bg-[#11161F]">
              <div className="lg:col-span-6 p-6 sm:p-10 flex flex-col justify-between gap-6">
                <div className="flex flex-col gap-4">
                  <div className="text-xs font-mono text-amber-400">
                    Acústica do motor · Telemetria OBD-II · Orçamento em reais
                  </div>
                  <h1 className="font-display text-3xl sm:text-4xl font-bold text-[#E6EBF2] leading-[1.1] text-balance">
                    Escute o problema antes de gastar na oficina.
                  </h1>
                  <p className="text-sm sm:text-[15px] text-[#9AA5B8] leading-relaxed max-w-[54ch]">
                    Grave ou envie o som do motor, freios, correias ou suspensão e combine com os códigos OBD-II do veículo para receber diagnóstico técnico, estimativa de preço e plano de reparo.
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-3">
                  <button
                    type="button"
                    onClick={() =>
                      formRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })
                    }
                    className="inline-flex items-center gap-2 px-5 py-2.5 min-h-[44px] bg-amber-500 text-[#0A0D12] text-xs font-semibold hover:bg-amber-400 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    Iniciar diagnóstico
                    <ArrowRight className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setActiveTab('obd')}
                    className="inline-flex items-center gap-2 px-4 py-2.5 min-h-[44px] border border-[#2E394C] text-[#E6EBF2] text-xs font-medium hover:bg-[#171E2A] hover:border-[#415069] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    Conectar OBD-II
                    <ChevronRight className="w-3.5 h-3.5 text-[#6C788C]" />
                  </button>
                  <PWAInstallButton />
                </div>
              </div>

              <div className="lg:col-span-6 relative min-h-[240px] lg:min-h-[320px] bg-[#0A0D12] border-t lg:border-t-0 lg:border-l border-[#1F2735] overflow-hidden">
                {!heroImgFailed ? (
                  <img
                    src={HERO_IMAGE}
                    alt="Cofre do motor iluminado para diagnóstico acústico e eletrônico"
                    referrerPolicy="no-referrer"
                    onError={() => setHeroImgFailed(true)}
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <div className="w-full h-full flex flex-col items-center justify-center p-8 text-[#6C788C] gap-2">
                    <CarFront className="w-10 h-10 text-amber-500/50" />
                    <span className="text-xs font-mono">Bancada de diagnóstico automotivo</span>
                  </div>
                )}
                <div className="absolute inset-0 bg-gradient-to-r from-[#11161F]/55 via-transparent to-transparent" />
              </div>
            </section>

            {/* Unified Evidence Summary Row (Full Width below hero split) */}
            <section className="grid grid-cols-2 lg:grid-cols-4 border-y border-[#1F2735] divide-x divide-[#1F2735]">
              <div className="py-4 px-4 sm:px-6">
                <div className="text-[11px] text-[#6C788C]">Região selecionada</div>
                <div className="font-display text-base font-semibold text-[#E6EBF2] mt-1 truncate">
                  {getZoneLabel(zone)}
                </div>
              </div>
              <div className="py-4 px-4 sm:px-6">
                <div className="text-[11px] text-[#6C788C]">Áudio do veículo</div>
                <div className={`font-mono text-base font-semibold mt-1 ${audio ? 'text-emerald-400' : 'text-[#6C788C]'}`}>
                  {audio ? `${audio.metrics.duracaoSegundos} s · ${audio.metrics.picoFrequenciaHz} Hz` : 'Pendente'}
                </div>
              </div>
              <div className="py-4 px-4 sm:px-6 border-t lg:border-t-0 border-[#1F2735]">
                <div className="text-[11px] text-[#6C788C]">Códigos OBD-II</div>
                <div className={`font-mono text-base font-semibold mt-1 ${obdCodes.length > 0 ? 'text-amber-400' : 'text-[#6C788C]'}`}>
                  {obdCodes.length > 0 ? `${obdCodes.length} código(s)` : 'Nenhum ainda'}
                </div>
              </div>
              <div className="py-4 px-4 sm:px-6 border-t lg:border-t-0 border-[#1F2735]">
                <div className="text-[11px] text-[#6C788C]">Leituras de sensores</div>
                <div className="font-mono text-base font-semibold text-[#E6EBF2] mt-1">
                  {Object.keys(obdPids).length} / 25 sensores
                </div>
              </div>
            </section>

            {/* Primary Diagnostic Console */}
            <div ref={formRef} className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start scroll-mt-24">
              {/* Left Column: Capture Audio + Vehicle Zone Diagram + Symptoms */}
              <div className="lg:col-span-8 flex flex-col gap-8">
                <AcousticStage audio={audio} onAudioChange={setAudio} />

                <VehicleZoneDiagram selectedZone={zone} onSelect={setZone} />

                <div className="bg-[#11161F] border border-[#1F2735] p-5 flex flex-col gap-5">
                  <div className="border-b border-[#1F2735] pb-3">
                    <h3 className="font-display text-base font-semibold text-[#E6EBF2]">
                      Quando o problema acontece e relato do sintoma
                    </h3>
                    <p className="text-xs text-[#9AA5B8]">
                      Marque as situações em que o barulho ou falha aparece para aumentar a precisão da análise.
                    </p>
                  </div>

                  <div className="flex flex-wrap gap-2">
                    {CONDITION_OPTIONS.map((cond) => {
                      const active = conditions.includes(cond.id);
                      return (
                        <button
                          key={cond.id}
                          type="button"
                          onClick={() => toggleCondition(cond.id)}
                          className={`px-3 py-2 min-h-[40px] text-xs font-medium border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                            active
                              ? 'border-amber-500 bg-amber-500/12 text-amber-300'
                              : 'border-[#263042] bg-[#0D1118] text-[#9AA5B8] hover:text-[#E6EBF2] hover:border-[#3A4860]'
                          }`}
                        >
                          {cond.label}
                        </button>
                      );
                    })}
                  </div>

                  <div>
                    <label
                      htmlFor="symptoms-textarea"
                      className="block text-xs font-medium text-[#9AA5B8] mb-2"
                    >
                      Descreva o que você percebe (ex.: vibração no volante, cheiro de combustível, luz da injeção piscando, fumaça no escape)
                    </label>
                    <textarea
                      id="symptoms-textarea"
                      rows={4}
                      value={symptomsText}
                      onChange={(e) => setSymptomsText(e.target.value)}
                      placeholder="Ex.: Na partida a frio o motor faz um tec-tec metálico por uns 20 segundos que depois diminui. Quando acelero acima de 3.000 rpm parece perder força..."
                      className="w-full px-3.5 py-3 bg-[#0A0D12] border border-[#2E394C] text-sm text-[#E6EBF2] placeholder:text-[#556175] focus:outline-none focus:border-amber-500 resize-y leading-relaxed"
                    />
                  </div>
                </div>
              </div>

              {/* Right Column: Vehicle Details + Quick OBD-II + Generate CTA */}
              <div className="lg:col-span-4 flex flex-col gap-6 lg:sticky lg:top-24">
                <div className="bg-[#11161F] border border-[#1F2735] p-5 flex flex-col gap-4">
                  <div className="border-b border-[#1F2735] pb-3">
                    <h3 className="font-display text-base font-semibold text-[#E6EBF2]">
                      Dados do veículo
                    </h3>
                    {detectedVin ? (
                      <p className="text-[11px] font-mono text-emerald-400 mt-1">
                        VIN {detectedVin.vin} · {detectedVin.regiaoFabricacao} · Confiança {detectedVin.confianca}
                      </p>
                    ) : (
                      <p className="text-xs text-[#9AA5B8]">
                        Preenchidos automaticamente via OBD-II (quando disponível) ou manualmente.
                      </p>
                    )}
                  </div>

                  <div className="grid grid-cols-2 gap-3 text-xs">
                    <div>
                      <label htmlFor="veh-marca" className="block text-[#9AA5B8] mb-1">Marca</label>
                      <input
                        id="veh-marca"
                        type="text"
                        value={vehicle.marca}
                        onChange={(e) => setVehicle({ ...vehicle, marca: e.target.value })}
                        placeholder="Ex: Chevrolet"
                        className="w-full px-3 py-2 min-h-[40px] bg-[#0A0D12] border border-[#2E394C] text-[#E6EBF2] placeholder:text-[#556175] focus:outline-none focus:border-amber-500"
                      />
                    </div>
                    <div>
                      <label htmlFor="veh-modelo" className="block text-[#9AA5B8] mb-1">Modelo</label>
                      <input
                        id="veh-modelo"
                        type="text"
                        value={vehicle.modelo}
                        onChange={(e) => setVehicle({ ...vehicle, modelo: e.target.value })}
                        placeholder="Ex: Onix LT"
                        className="w-full px-3 py-2 min-h-[40px] bg-[#0A0D12] border border-[#2E394C] text-[#E6EBF2] placeholder:text-[#556175] focus:outline-none focus:border-amber-500"
                      />
                    </div>
                    <div>
                      <label htmlFor="veh-ano" className="block text-[#9AA5B8] mb-1">Ano</label>
                      <input
                        id="veh-ano"
                        type="text"
                        inputMode="numeric"
                        maxLength={4}
                        value={vehicle.ano}
                        onChange={(e) => setVehicle({ ...vehicle, ano: e.target.value })}
                        placeholder="2019"
                        className="w-full px-3 py-2 min-h-[40px] bg-[#0A0D12] border border-[#2E394C] font-mono text-[#E6EBF2] placeholder:text-[#556175] focus:outline-none focus:border-amber-500"
                      />
                    </div>
                    <div>
                      <label htmlFor="veh-motor" className="block text-[#9AA5B8] mb-1">Motor</label>
                      <input
                        id="veh-motor"
                        type="text"
                        value={vehicle.motorizacao}
                        onChange={(e) => setVehicle({ ...vehicle, motorizacao: e.target.value })}
                        placeholder="1.0 Turbo"
                        className="w-full px-3 py-2 min-h-[40px] bg-[#0A0D12] border border-[#2E394C] text-[#E6EBF2] placeholder:text-[#556175] focus:outline-none focus:border-amber-500"
                      />
                    </div>
                    <div>
                      <label htmlFor="veh-km" className="block text-[#9AA5B8] mb-1">Quilometragem</label>
                      <input
                        id="veh-km"
                        type="text"
                        inputMode="numeric"
                        value={vehicle.quilometragem}
                        onChange={(e) => setVehicle({ ...vehicle, quilometragem: e.target.value })}
                        placeholder="85000"
                        className="w-full px-3 py-2 min-h-[40px] bg-[#0A0D12] border border-[#2E394C] font-mono text-[#E6EBF2] placeholder:text-[#556175] focus:outline-none focus:border-amber-500"
                      />
                    </div>
                    <div>
                      <label htmlFor="veh-comb" className="block text-[#9AA5B8] mb-1">Combustível</label>
                      <select
                        id="veh-comb"
                        value={vehicle.combustivel}
                        onChange={(e) =>
                          setVehicle({
                            ...vehicle,
                            combustivel: e.target.value as VehicleInfo['combustivel'],
                          })
                        }
                        className="w-full px-3 py-2 min-h-[40px] bg-[#0A0D12] border border-[#2E394C] text-[#E6EBF2] focus:outline-none focus:border-amber-500"
                      >
                        <option value="flex">Flex</option>
                        <option value="gasolina">Gasolina</option>
                        <option value="etanol">Etanol</option>
                        <option value="diesel">Diesel</option>
                        <option value="hibrido">Híbrido</option>
                        <option value="eletrico">Elétrico</option>
                      </select>
                    </div>
                  </div>
                </div>

                {/* Compact OBD-II Quick Access */}
                <ObdPanel
                  compact
                  connection={obdRef.current}
                  connectionMode={obdMode}
                  deviceName={obdDeviceName}
                  onConnectionChange={(mode, name) => {
                    setObdMode(mode);
                    setObdDeviceName(name);
                  }}
                  codes={obdCodes}
                  onCodesChange={setObdCodes}
                  pids={obdPids}
                  onPidsChange={setObdPids}
                  supportedPids={obdSupportedPids}
                  onSupportedPidsChange={setObdSupportedPids}
                  vehicle={vehicle}
                  onVehicleDetected={handleVehicleDetected}
                  detectedVin={detectedVin}
                  onGoToSensors={() => setActiveTab('sensores')}
                />

                {/* Execute Diagnostic CTA */}
                <div className="bg-[#11161F] border border-[#1F2735] p-5 flex flex-col gap-3">
                  <button
                    type="button"
                    onClick={handleRunDiagnosis}
                    disabled={isDiagnosing}
                    className="w-full inline-flex items-center justify-center gap-2 px-5 py-3 min-h-[48px] bg-amber-500 text-[#0A0D12] text-sm font-bold hover:bg-amber-400 transition-colors disabled:opacity-60 cursor-pointer"
                  >
                    {isDiagnosing ? (
                      <>
                        <Loader2 className="w-4 h-4 animate-spin" />
                        Analisando som e dados...
                      </>
                    ) : (
                      <>
                        <Activity className="w-4 h-4" />
                        Gerar diagnóstico completo
                      </>
                    )}
                  </button>

                  <p className="text-[11px] text-[#6C788C] leading-relaxed">
                    Inclui gravidade, orientação de segurança, causas prováveis, estimativa de peças e mão de obra (R$) e passos de solução.
                  </p>

                  {diagnoseError && (
                    <div className="flex items-start gap-2.5 text-xs text-rose-300 bg-rose-500/10 border border-rose-500/30 p-3">
                      <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-rose-400" />
                      <span>{diagnoseError}</span>
                    </div>
                  )}
                </div>
              </div>
            </div>
          </div>
        ) : activeTab === 'obd' ? (
          <div className="flex flex-col gap-6">
            <div className="border-b border-[#1F2735] pb-4">
              <h2 className="font-display text-2xl font-bold text-[#E6EBF2]">
                Scanner OBD-II (ELM327)
              </h2>
              <p className="text-sm text-[#9AA5B8] mt-1">
                Conecte diretamente o adaptador Bluetooth LE ou USB do seu carro para identificar o veículo, ler códigos de falha e apagar a luz da injeção.
              </p>
            </div>
            <ObdPanel
              connection={obdRef.current}
              connectionMode={obdMode}
              deviceName={obdDeviceName}
              onConnectionChange={(mode, name) => {
                setObdMode(mode);
                setObdDeviceName(name);
              }}
              codes={obdCodes}
              onCodesChange={setObdCodes}
              pids={obdPids}
              onPidsChange={setObdPids}
              supportedPids={obdSupportedPids}
              onSupportedPidsChange={setObdSupportedPids}
              vehicle={vehicle}
              onVehicleDetected={handleVehicleDetected}
              detectedVin={detectedVin}
              onGoToDiagnosis={() => setActiveTab('diagnostico')}
              onGoToSensors={() => setActiveTab('sensores')}
            />
          </div>
        ) : activeTab === 'sensores' ? (
          <SensorsView
            connection={obdRef.current}
            connectionMode={obdMode}
            deviceName={obdDeviceName}
            pids={obdPids}
            onPidsChange={setObdPids}
            supportedPids={obdSupportedPids}
            onSupportedPidsChange={setObdSupportedPids}
            onGoToObd={() => setActiveTab('obd')}
          />
        ) : activeTab === 'espectro' ? (
          <div className="flex flex-col gap-6">
            <div className="border-b border-[#1F2735] pb-4">
              <h2 className="font-display text-2xl font-bold text-[#E6EBF2]">
                Analisador acústico e espectro
              </h2>
              <p className="text-sm text-[#9AA5B8] mt-1">
                Visualize frequências em tempo real (25 Hz a 12 kHz) e identifique batidas secas, chiados de correia ou ressonâncias metálicas antes de enviar para o laudo.
              </p>
            </div>
            <AcousticStage audio={audio} onAudioChange={setAudio} expanded />
            <div className="grid grid-cols-1 md:grid-cols-3 gap-6 border-t border-[#1F2735] pt-6 text-xs">
              <div>
                <div className="font-mono text-amber-400 mb-1.5">20 – 250 Hz · Graves</div>
                <p className="text-[#9AA5B8] leading-relaxed">
                  Concentra ruídos de combustão, escapamento furado, coxim rasgado, batida de biela e ronco grave de rolamento de roda em velocidade.
                </p>
              </div>
              <div>
                <div className="font-mono text-amber-400 mb-1.5">250 – 2.000 Hz · Médios</div>
                <p className="text-[#9AA5B8] leading-relaxed">
                  Faixa típica de tuchos hidráulicos, batida de válvulas, folga em corrente de comando, estalos de homocinética e falhas de suspensão.
                </p>
              </div>
              <div>
                <div className="font-mono text-amber-400 mb-1.5">2 – 12 kHz · Agudos</div>
                <p className="text-[#9AA5B8] leading-relaxed">
                  Evidencia chiado de correia dentada ou poly-V, pastilha de freio raspando no disco, vazamento de ar/vácuo e rolamento seco de alternador.
                </p>
              </div>
            </div>
          </div>
        ) : (
          <HistoryView
            records={history}
            onOpenRecord={(rec) => {
              setActiveReport(rec);
              setActiveTab('diagnostico');
              window.scrollTo({ top: 0, behavior: 'smooth' });
            }}
            onDeleteRecord={handleDeleteRecord}
            onStartNew={handleResetForNew}
          />
        )}
      </main>

      {/* Quiet minimal footer */}
      <footer className="no-print border-t border-[#1F2735] mt-12">
        <div className="max-w-[1320px] mx-auto px-4 sm:px-8 py-6 flex flex-wrap items-center justify-between gap-4 text-xs text-[#6C788C]">
          <span>CarScan — Diagnóstico automotivo acústico e OBD-II</span>
          <span>Estimativas de referência em reais (BRL) · Confirme sempre com inspeção física</span>
        </div>
      </footer>

      <OfflineIndicator />
    </div>
  );
}
