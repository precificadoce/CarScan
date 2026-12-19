import { useEffect, useMemo, useState } from 'react';
import {
  Bluetooth,
  Usb,
  Unplug,
  RefreshCw,
  Trash2,
  Plus,
  Search,
  AlertTriangle,
  CheckCircle2,
  Loader2,
  Check,
  Pin,
} from 'lucide-react';
import type {
  DtcQuickLookupResult,
  ObdDtcCode,
  ObdPidReadings,
  VehicleInfo,
  VinDecodeResult,
} from '../types/diagnostic';
import {
  Elm327Connection,
  type ObdConnectionMode,
  isNativeAppPlatform,
  isWebBluetoothSupported,
  isWebSerialSupported,
} from '../lib/obdClient';
import { getDtcSystemLabel, isValidDtc, lookupLocalDtc } from '../lib/dtcDictionary';
import { decodeVinLocally, isValidVin } from '../lib/vinDecoder';
import {
  DEFAULT_CUSTOM_SENSOR_KEYS,
  OBD_SENSOR_CATALOG,
  SENSOR_CATEGORY_LABELS,
  evaluateSensorStatus,
  type SensorCategory,
} from '../lib/obdSensorCatalog';
import { SEVERITY_META, formatBRL } from '../lib/formatters';
import {
  CustomSensorWindow,
  type WindowLayoutCols,
} from './CustomSensorWindow';

interface ObdPanelProps {
  connection: Elm327Connection;
  connectionMode: ObdConnectionMode;
  deviceName: string;
  onConnectionChange: (mode: ObdConnectionMode, name: string) => void;
  codes: ObdDtcCode[];
  onCodesChange: (codes: ObdDtcCode[]) => void;
  pids: ObdPidReadings;
  onPidsChange: (pids: ObdPidReadings) => void;
  vehicle: VehicleInfo;
  onVehicleDetected?: (patch: Partial<VehicleInfo>, meta?: VinDecodeResult) => void;
  detectedVin?: VinDecodeResult | null;
  onGoToDiagnosis?: () => void;
  compact?: boolean;
}

const OBD_IMAGE = '/src/assets/images/obd_connector_studio_1797639962792.jpg';

const CUSTOM_SENSORS_STORAGE_KEY = 'carscan_custom_sensors_v1';
const VALID_SENSOR_KEYS = new Set<keyof ObdPidReadings>(
  OBD_SENSOR_CATALOG.map((s) => s.key)
);

interface StoredCustomSensorConfig {
  keys: Array<keyof ObdPidReadings>;
  cols: WindowLayoutCols;
}

function loadCustomSensorConfig(): StoredCustomSensorConfig {
  try {
    const raw = window.localStorage.getItem(CUSTOM_SENSORS_STORAGE_KEY);
    if (!raw) return { keys: [...DEFAULT_CUSTOM_SENSOR_KEYS], cols: 3 };
    const parsed = JSON.parse(raw) as Partial<StoredCustomSensorConfig>;
    const keys = Array.isArray(parsed.keys)
      ? parsed.keys.filter((k): k is keyof ObdPidReadings => VALID_SENSOR_KEYS.has(k))
      : [...DEFAULT_CUSTOM_SENSOR_KEYS];
    const cols: WindowLayoutCols =
      parsed.cols === 1 || parsed.cols === 2 || parsed.cols === 3 ? parsed.cols : 3;
    return { keys, cols };
  } catch {
    return { keys: [...DEFAULT_CUSTOM_SENSOR_KEYS], cols: 3 };
  }
}

type SensorFilter = 'todos' | 'disponiveis' | 'lidos' | 'alertas' | 'janela' | SensorCategory;

export function ObdPanel({
  connection,
  connectionMode,
  deviceName,
  onConnectionChange,
  codes,
  onCodesChange,
  pids,
  onPidsChange,
  vehicle,
  onVehicleDetected,
  detectedVin,
  onGoToDiagnosis,
  compact = false,
}: ObdPanelProps) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [manualCode, setManualCode] = useState('');
  const [manualVin, setManualVin] = useState(detectedVin?.vin ?? '');
  const [vinLoading, setVinLoading] = useState(false);
  const [confirmClear, setConfirmClear] = useState(false);
  const [lookupResult, setLookupResult] = useState<DtcQuickLookupResult | null>(null);
  const [lookupLoading, setLookupLoading] = useState(false);
  const [imgFailed, setImgFailed] = useState(false);
  const [supportedPids, setSupportedPids] = useState<string[]>([]);
  const [sensorFilter, setSensorFilter] = useState<SensorFilter>('todos');
  const [sensorQuery, setSensorQuery] = useState('');
  const [initialCustomConfig] = useState<StoredCustomSensorConfig>(() =>
    loadCustomSensorConfig()
  );
  const [customSensorKeys, setCustomSensorKeys] = useState<Array<keyof ObdPidReadings>>(
    initialCustomConfig.keys
  );
  const [customLayoutCols, setCustomLayoutCols] = useState<WindowLayoutCols>(
    initialCustomConfig.cols
  );
  const [isWindowExpanded, setIsWindowExpanded] = useState(false);

  useEffect(() => {
    try {
      const payload: StoredCustomSensorConfig = {
        keys: customSensorKeys,
        cols: customLayoutCols,
      };
      window.localStorage.setItem(CUSTOM_SENSORS_STORAGE_KEY, JSON.stringify(payload));
    } catch {
      // ignore storage quota errors
    }
  }, [customSensorKeys, customLayoutCols]);

  const supportedSet = useMemo(
    () => new Set(supportedPids.map((p) => p.toUpperCase())),
    [supportedPids]
  );

  const customKeySet = useMemo(() => new Set(customSensorKeys), [customSensorKeys]);

  const sensorAlerts = useMemo(() => {
    return OBD_SENSOR_CATALOG.map((sensor) => {
      const value = pids[sensor.key];
      const evaluation = evaluateSensorStatus(sensor, value);
      return { sensor, value, evaluation };
    })
      .filter(
        (item) =>
          item.evaluation.status === 'atencao' || item.evaluation.status === 'critico'
      )
      .sort((a, b) => {
        if (a.evaluation.status === 'critico' && b.evaluation.status !== 'critico') return -1;
        if (b.evaluation.status === 'critico' && a.evaluation.status !== 'critico') return 1;
        return 0;
      });
  }, [pids]);

  const alertKeySet = useMemo(
    () => new Set(sensorAlerts.map((a) => a.sensor.key)),
    [sensorAlerts]
  );

  const readingCount = Object.keys(pids).length;

  function toggleSensorInWindow(key: keyof ObdPidReadings) {
    setCustomSensorKeys((prev) =>
      prev.includes(key) ? prev.filter((k) => k !== key) : [...prev, key]
    );
  }

  const filteredSensors = useMemo(() => {
    const q = sensorQuery.trim().toLowerCase();
    return OBD_SENSOR_CATALOG.filter((sensor) => {
      if (sensorFilter === 'disponiveis') {
        const isAvailable = supportedSet.has(sensor.pid) || pids[sensor.key] !== undefined;
        if (!isAvailable) return false;
      } else if (sensorFilter === 'lidos') {
        if (pids[sensor.key] === undefined) return false;
      } else if (sensorFilter === 'alertas') {
        if (!alertKeySet.has(sensor.key)) return false;
      } else if (sensorFilter === 'janela') {
        if (!customKeySet.has(sensor.key)) return false;
      } else if (sensorFilter !== 'todos') {
        if (sensor.categoria !== sensorFilter) return false;
      }
      if (!q) return true;
      return [
        sensor.nomeDidatico,
        sensor.nomeTecnico,
        sensor.oQueSignifica,
        sensor.quandoAtencao,
        sensor.pid,
      ]
        .join(' ')
        .toLowerCase()
        .includes(q);
    });
  }, [sensorFilter, sensorQuery, supportedSet, pids, alertKeySet, customKeySet]);

  const isHardwareConnected = connectionMode === 'bluetooth' || connectionMode === 'usb';
  const isNativeApp = isNativeAppPlatform();
  const btSupported = isWebBluetoothSupported();
  const usbSupported = isWebSerialSupported();

  async function decodeAndApplyVin(vinRaw: string, extraPatch?: Partial<VehicleInfo>) {
    const localHint = decodeVinLocally(vinRaw);
    if (!localHint.isValid) {
      throw new Error('Chassi (VIN) inválido. Informe os 17 caracteres alfanuméricos.');
    }

    // Immediately apply offline ISO 3779 WMI/year match before awaiting API
    if (onVehicleDetected && (localHint.marca || localHint.ano || extraPatch)) {
      onVehicleDetected({
        ...(localHint.marca ? { marca: localHint.marca } : {}),
        ...(localHint.ano ? { ano: localHint.ano } : {}),
        ...(extraPatch ?? {}),
      });
    }

    setVinLoading(true);
    try {
      const res = await fetch('/api/decode-vin', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ vin: localHint.vin, localHint }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Erro ao decodificar o VIN.');
      const decoded: VinDecodeResult = data.result;
      setManualVin(decoded.vin);
      onVehicleDetected?.(
        {
          ...(decoded.marca ? { marca: decoded.marca } : {}),
          ...(decoded.modelo ? { modelo: decoded.modelo } : {}),
          ...(decoded.ano ? { ano: decoded.ano } : {}),
          ...(decoded.motorizacao ? { motorizacao: decoded.motorizacao } : {}),
          ...(decoded.combustivel ? { combustivel: decoded.combustivel } : {}),
          ...(extraPatch ?? {}),
        },
        decoded
      );
      return decoded;
    } finally {
      setVinLoading(false);
    }
  }

  async function autoIdentifyVehicleFromObd(name: string) {
    const [vin, odometerKm, fuelType] = await Promise.all([
      connection.readVin(),
      connection.readOdometerKm(),
      connection.readFuelType(),
    ]);

    const extraPatch: Partial<VehicleInfo> = {};
    if (odometerKm && odometerKm > 0) extraPatch.quilometragem = String(odometerKm);
    if (fuelType) extraPatch.combustivel = fuelType;

    if (vin && isValidVin(vin)) {
      const decoded = await decodeAndApplyVin(vin, extraPatch);
      const label = [decoded.marca, decoded.modelo, decoded.ano].filter(Boolean).join(' ') || vin;
      setFeedback(`Conectado a ${name}. Veículo identificado pelo chassi: ${label}.`);
      return;
    }

    if (Object.keys(extraPatch).length > 0) {
      onVehicleDetected?.(extraPatch);
      setFeedback(
        `Conectado a ${name}. A central não informou o chassi (VIN) pelo Modo 09 — complete marca e modelo manualmente.`
      );
      return;
    }

    setFeedback(
      `Conectado a ${name}. Esta central não retornou o chassi (VIN) automaticamente; você pode informar o veículo manualmente.`
    );
  }

  async function handleConnectBluetooth() {
    setError(null);
    setFeedback(null);
    setBusy(true);
    try {
      const name = await connection.connectBluetooth();
      onConnectionChange('bluetooth', name);
      await autoIdentifyVehicleFromObd(name);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Falha ao conectar via Bluetooth.');
    } finally {
      setBusy(false);
    }
  }

  async function handleConnectUsb() {
    setError(null);
    setFeedback(null);
    setBusy(true);
    try {
      const name = await connection.connectSerial(38400);
      onConnectionChange('usb', name);
      await autoIdentifyVehicleFromObd(name);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Falha ao conectar via USB.');
    } finally {
      setBusy(false);
    }
  }

  async function handleReadVinFromObd() {
    setError(null);
    setFeedback(null);
    setBusy(true);
    try {
      await autoIdentifyVehicleFromObd(deviceName || 'OBD-II');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Não foi possível ler o chassi (VIN).');
    } finally {
      setBusy(false);
    }
  }

  async function handleDecodeManualVin(e?: React.FormEvent) {
    e?.preventDefault();
    setError(null);
    setFeedback(null);
    try {
      const decoded = await decodeAndApplyVin(manualVin);
      const summary = [decoded.marca, decoded.modelo, decoded.ano].filter(Boolean).join(' ') || decoded.vin;
      setFeedback(`Chassi decodificado: ${summary}. ${decoded.observacao}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao decodificar chassi (VIN).');
    }
  }

  async function handleDisconnect() {
    setBusy(true);
    setError(null);
    try {
      await connection.disconnect();
      onConnectionChange(codes.length > 0 ? 'manual' : 'desconectado', '');
      setFeedback('Adaptador desconectado.');
    } finally {
      setBusy(false);
    }
  }

  async function handleReadDtcsAndPids() {
    setError(null);
    setFeedback(null);
    setBusy(true);
    try {
      const [readCodes, pidResult] = await Promise.all([
        connection.readAllDtcs(),
        connection.readLivePids(supportedPids),
      ]);
      // Merge newly read DTCs with any manually added ones
      const merged = new Map<string, ObdDtcCode>();
      for (const c of codes) merged.set(c.code, c);
      for (const c of readCodes) merged.set(c.code, c);
      onCodesChange(Array.from(merged.values()));
      onPidsChange({ ...pids, ...pidResult.readings });
      setSupportedPids(pidResult.supportedPids);
      if (pidResult.supportedPids.length > 0) {
        setSensorFilter('disponiveis');
      }
      const pidCount = Object.keys(pidResult.readings).length;
      const availCount = OBD_SENSOR_CATALOG.filter((s) => pidResult.supportedPids.includes(s.pid)).length;
      setFeedback(
        `Leitura concluída: ${readCodes.length} código(s) OBD-II e ${pidCount} leitura(s) de ${availCount > 0 ? availCount : pidCount} sensor(es) disponível(is) neste carro.`
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao ler dados do adaptador OBD-II.');
    } finally {
      setBusy(false);
    }
  }

  async function handleClearDtcs() {
    setError(null);
    setFeedback(null);
    setBusy(true);
    try {
      const ok = await connection.clearDtcs();
      if (ok) {
        onCodesChange([]);
        setFeedback('Comando de limpeza (Modo 04) enviado à ECU com sucesso.');
      } else {
        setError('A central do veículo não confirmou a limpeza. Verifique se a ignição está ligada (motor desligado).');
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Falha ao limpar códigos OBD-II.');
    } finally {
      setBusy(false);
      setConfirmClear(false);
    }
  }

  function handleAddManualCode(e?: React.FormEvent) {
    e?.preventDefault();
    setError(null);
    const cleaned = manualCode.trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
    if (!cleaned) return;
    if (!isValidDtc(cleaned)) {
      setError('Código inválido. Use o padrão OBD-II de 5 caracteres (ex: P0301, P0171, P0420, C0035, U0100).');
      return;
    }
    if (codes.some((c) => c.code === cleaned)) {
      setError(`O código ${cleaned} já está na lista.`);
      return;
    }
    const next: ObdDtcCode = {
      code: cleaned,
      status: 'manual',
      description: lookupLocalDtc(cleaned),
    };
    onCodesChange([...codes, next]);
    if (!isHardwareConnected) onConnectionChange('manual', '');
    setManualCode('');
  }

  function handleRemoveCode(code: string) {
    const next = codes.filter((c) => c.code !== code);
    onCodesChange(next);
    if (next.length === 0 && !isHardwareConnected) {
      onConnectionChange('desconectado', '');
    }
  }

  function handlePidInput(key: keyof ObdPidReadings, rawVal: string) {
    const trimmed = rawVal.trim().replace(',', '.');
    if (trimmed === '') {
      const copy = { ...pids };
      delete copy[key];
      onPidsChange(copy);
      return;
    }
    const num = Number(trimmed);
    if (!Number.isNaN(num)) {
      onPidsChange({ ...pids, [key]: num });
      if (!isHardwareConnected) onConnectionChange('manual', '');
    }
  }

  async function handleQuickLookup(codeToCheck: string) {
    const cleaned = codeToCheck.trim().toUpperCase();
    if (!isValidDtc(cleaned)) {
      setError('Informe um código OBD-II válido antes de consultar.');
      return;
    }
    setError(null);
    setLookupLoading(true);
    try {
      const res = await fetch('/api/obd-lookup', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ code: cleaned, vehicle }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Erro ao consultar código.');
      setLookupResult(data.result);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Falha na consulta do código.');
    } finally {
      setLookupLoading(false);
    }
  }

  return (
    <div className="flex flex-col gap-6">
      {/* Connection Card */}
      <div className="bg-[#11161F] border border-[#1F2735] overflow-hidden">
        <div className={`grid grid-cols-1 ${compact ? '' : 'lg:grid-cols-12'} items-stretch`}>
          {!compact && (
            <div className="lg:col-span-4 relative bg-[#0A0D12] min-h-[210px] border-b lg:border-b-0 lg:border-r border-[#1F2735]">
              {!imgFailed ? (
                <img
                  src={OBD_IMAGE}
                  alt="Adaptador OBD-II de 16 pinos para diagnóstico automotivo"
                  referrerPolicy="no-referrer"
                  onError={() => setImgFailed(true)}
                  className="w-full h-full object-cover"
                />
              ) : (
                <div className="w-full h-full flex items-center justify-center p-6 text-xs font-mono text-[#6C788C]">
                  Conector OBD-II (SAE J1962)
                </div>
              )}
              <div className="absolute inset-0 bg-gradient-to-t from-[#0A0D12]/90 via-[#0A0D12]/20 to-transparent" />
              <div className="absolute bottom-4 left-4 right-4">
                <div className="text-[11px] font-mono text-amber-400">
                  PADRÃO ELM327 · SAE J1962
                </div>
                <div className="text-xs text-[#CBD5E1] mt-1">
                  Ligue a ignição na posição ON para ler códigos e sensores da central (ECU).
                </div>
              </div>
            </div>
          )}

          <div className={`${compact ? '' : 'lg:col-span-8'} p-5 flex flex-col justify-between gap-5`}>
            <div className="flex flex-wrap items-start justify-between gap-4 border-b border-[#1F2735] pb-4">
              <div>
                <h3 className="font-display text-lg font-semibold text-[#E6EBF2]">
                  Conexão com o OBD-II do carro
                </h3>
                <p className="text-xs text-[#9AA5B8] mt-1">
                  {isHardwareConnected
                    ? `Conectado a ${deviceName} · Protocolo ${connectionMode.toUpperCase()}`
                    : 'Conecte um adaptador ELM327 via Bluetooth LE ou USB, ou informe os códigos lidos no seu scanner.'}
                </p>
              </div>
              <div className="text-xs font-mono whitespace-nowrap shrink-0">
                {isHardwareConnected ? (
                  <span className="text-emerald-400">● Conectado</span>
                ) : connectionMode === 'manual' ? (
                  <span className="text-amber-400">▲ Entrada manual</span>
                ) : (
                  <span className="text-[#6C788C]">○ Desconectado</span>
                )}
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              {!isHardwareConnected ? (
                <>
                  <button
                    type="button"
                    onClick={handleConnectBluetooth}
                    disabled={busy}
                    className="inline-flex items-center gap-2 px-4 py-2 min-h-[40px] bg-amber-500 text-[#0A0D12] text-xs font-semibold hover:bg-amber-400 transition-colors disabled:opacity-50 whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <Bluetooth className="w-3.5 h-3.5" />
                    {isNativeApp ? 'Conectar OBD-II (Bluetooth)' : 'Conectar Bluetooth LE'}
                  </button>
                  {!isNativeApp && (
                    <button
                      type="button"
                      onClick={handleConnectUsb}
                      disabled={busy}
                      className="inline-flex items-center gap-2 px-4 py-2 min-h-[40px] border border-[#2E394C] text-[#E6EBF2] text-xs font-medium hover:bg-[#171E2A] hover:border-[#415069] transition-colors disabled:opacity-50 whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      <Usb className="w-3.5 h-3.5" />
                      Conectar USB (Serial)
                    </button>
                  )}
                </>
              ) : (
                <>
                  <button
                    type="button"
                    onClick={handleReadDtcsAndPids}
                    disabled={busy}
                    className="inline-flex items-center gap-2 px-4 py-2 min-h-[40px] bg-amber-500 text-[#0A0D12] text-xs font-semibold hover:bg-amber-400 transition-colors disabled:opacity-50 whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    {busy ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <RefreshCw className="w-3.5 h-3.5" />}
                    Ler códigos e sensores
                  </button>
                  <button
                    type="button"
                    onClick={handleReadVinFromObd}
                    disabled={busy || vinLoading}
                    className="inline-flex items-center gap-2 px-3.5 py-2 min-h-[40px] border border-[#2E394C] text-[#E6EBF2] text-xs font-medium hover:bg-[#171E2A] hover:border-[#415069] transition-colors disabled:opacity-50 whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    {vinLoading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Search className="w-3.5 h-3.5" />}
                    Ler chassi (VIN)
                  </button>
                  {!confirmClear ? (
                    <button
                      type="button"
                      onClick={() => setConfirmClear(true)}
                      disabled={busy}
                      className="inline-flex items-center gap-2 px-3.5 py-2 min-h-[40px] border border-[#2E394C] text-[#CBD5E1] text-xs font-medium hover:border-rose-500/50 hover:text-rose-400 transition-colors disabled:opacity-50 whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      Limpar falhas
                    </button>
                  ) : (
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={handleClearDtcs}
                        disabled={busy}
                        className="px-3 py-2 min-h-[40px] bg-rose-600 text-white text-xs font-semibold hover:bg-rose-500 whitespace-nowrap cursor-pointer"
                      >
                        Confirmar limpeza (Modo 04)
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmClear(false)}
                        className="px-3 py-2 min-h-[40px] border border-[#2E394C] text-xs text-[#9AA5B8] hover:text-[#E6EBF2] whitespace-nowrap cursor-pointer"
                      >
                        Cancelar
                      </button>
                    </div>
                  )}
                  <button
                    type="button"
                    onClick={handleDisconnect}
                    disabled={busy}
                    className="inline-flex items-center gap-2 px-3.5 py-2 min-h-[40px] border border-[#2E394C] text-[#9AA5B8] text-xs font-medium hover:text-[#E6EBF2] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <Unplug className="w-3.5 h-3.5" />
                    Desconectar
                  </button>
                </>
              )}

              {onGoToDiagnosis && codes.length > 0 && (
                <button
                  type="button"
                  onClick={onGoToDiagnosis}
                  className="ml-auto px-3.5 py-2 min-h-[40px] text-xs font-semibold text-amber-400 hover:text-amber-300 underline underline-offset-4 whitespace-nowrap shrink-0 cursor-pointer"
                >
                  Analisar com o som →
                </button>
              )}
            </div>

            {!isHardwareConnected && (!btSupported || !usbSupported) && (
              <p className="text-[11px] text-[#6C788C] leading-relaxed">
                {!btSupported && !usbSupported
                  ? 'Este navegador não suporta Web Bluetooth nem Web Serial. Para parear diretamente com adaptadores ELM327, use Chrome ou Edge — ou digite abaixo os códigos lidos por aplicativos como Car Scanner / Torque.'
                  : 'Compatibilidade direta: Chrome ou Edge (desktop e Android) para adaptadores BLE/USB. Você também pode digitar os códigos manualmente abaixo.'}
              </p>
            )}

            {error && (
              <div className="flex items-start gap-2.5 text-xs text-rose-300 bg-rose-500/10 border border-rose-500/30 p-3">
                <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-rose-400" />
                <span>{error}</span>
              </div>
            )}

            {feedback && (
              <div className="flex items-start gap-2.5 text-xs text-emerald-300 bg-emerald-500/10 border border-emerald-500/30 p-3">
                <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5 text-emerald-400" />
                <span>{feedback}</span>
              </div>
            )}

            {/* VIN Auto-Identification Bar (available in full view) */}
            {!compact && (
              <form
                onSubmit={handleDecodeManualVin}
                className="flex flex-wrap items-center gap-2 pt-3 border-t border-[#1F2735]"
              >
                <input
                  type="text"
                  value={manualVin}
                  onChange={(e) => setManualVin(e.target.value.toUpperCase())}
                  placeholder="Chassi / VIN (17 dígitos, ex.: LGX... BYD)"
                  maxLength={17}
                  className="flex-1 min-w-[240px] px-3 py-2 min-h-[40px] bg-[#0A0D12] border border-[#2E394C] text-xs font-mono text-[#E6EBF2] placeholder:text-[#556175] focus:outline-none focus:border-amber-500"
                />
                <button
                  type="submit"
                  disabled={vinLoading || manualVin.trim().length < 17}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 min-h-[40px] border border-[#2E394C] bg-[#171E2A] text-xs font-medium text-[#E6EBF2] hover:border-amber-500/60 disabled:opacity-40 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  {vinLoading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Search className="w-3.5 h-3.5" />}
                  Identificar carro
                </button>
              </form>
            )}
          </div>
        </div>
      </div>

      {/* DTC Codes Section */}
      <div className="bg-[#11161F] border border-[#1F2735] p-5 flex flex-col gap-4">
        <div className="flex flex-wrap items-end justify-between gap-4 border-b border-[#1F2735] pb-3">
          <div>
            <h4 className="font-display text-base font-semibold text-[#E6EBF2]">
              Códigos de falha (DTC)
            </h4>
            <p className="text-xs text-[#9AA5B8]">
              Adicione códigos lidos no painel/scanner ou importe diretamente do ELM327.
            </p>
          </div>
          <form onSubmit={handleAddManualCode} className="flex items-center gap-2">
            <input
              type="text"
              value={manualCode}
              onChange={(e) => setManualCode(e.target.value.toUpperCase())}
              placeholder="Ex: P0301"
              maxLength={6}
              className="w-32 px-3 py-2 min-h-[40px] bg-[#0A0D12] border border-[#2E394C] text-xs font-mono text-[#E6EBF2] placeholder:text-[#6C788C] focus:outline-none focus:border-amber-500"
            />
            <button
              type="submit"
              className="inline-flex items-center gap-1.5 px-3.5 py-2 min-h-[40px] border border-[#2E394C] bg-[#171E2A] text-xs font-medium text-[#E6EBF2] hover:border-amber-500/60 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              Adicionar
            </button>
            <button
              type="button"
              onClick={() => handleQuickLookup(manualCode)}
              disabled={lookupLoading || !manualCode.trim()}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 min-h-[40px] border border-[#2E394C] text-xs font-medium text-[#9AA5B8] hover:text-[#E6EBF2] hover:border-[#415069] disabled:opacity-40 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              {lookupLoading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Search className="w-3.5 h-3.5" />}
              Decodificar
            </button>
          </form>
        </div>

        {/* DTC Table / List */}
        {codes.length === 0 ? (
          <div className="py-6 text-center text-xs text-[#6C788C]">
            Nenhum código de falha adicionado. Conecte o OBD-II ou digite um código acima (ex.: P0171, P0300, P0420).
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs border-collapse">
              <thead>
                <tr className="border-b border-[#1F2735] text-[#6C788C]">
                  <th className="py-2 pr-4 font-medium">Código</th>
                  <th className="py-2 pr-4 font-medium">Sistema</th>
                  <th className="py-2 pr-4 font-medium">Descrição</th>
                  <th className="py-2 pr-4 font-medium">Origem</th>
                  <th className="py-2 text-right font-medium">Ações</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#1A222E]">
                {codes.map((c) => (
                  <tr key={c.code} className="hover:bg-[#151B26]/60 transition-colors">
                    <td className="py-3 pr-4 font-mono font-semibold text-amber-400 whitespace-nowrap">
                      {c.code}
                    </td>
                    <td className="py-3 pr-4 text-[#9AA5B8] whitespace-nowrap">
                      {getDtcSystemLabel(c.code)}
                    </td>
                    <td className="py-3 pr-4 text-[#E6EBF2]">
                      {c.description || 'Sem descrição local — clique em Decodificar ou rode o diagnóstico completo.'}
                    </td>
                    <td className="py-3 pr-4 text-[#6C788C] capitalize whitespace-nowrap">
                      {c.status}
                    </td>
                    <td className="py-3 text-right whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => handleQuickLookup(c.code)}
                        className="text-xs text-[#9AA5B8] hover:text-amber-400 mr-3 cursor-pointer"
                      >
                        Detalhes
                      </button>
                      <button
                        type="button"
                        onClick={() => handleRemoveCode(c.code)}
                        className="text-xs text-[#6C788C] hover:text-rose-400 cursor-pointer"
                      >
                        Remover
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {/* Quick AI Lookup Detail Box */}
        {lookupResult && (
          <div className="border border-[#2E394C] bg-[#0D1118] p-4 flex flex-col gap-3">
            <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[#1F2735] pb-3">
              <div>
                <div className="flex items-center gap-2 text-xs text-[#9AA5B8]">
                  <span className="font-mono font-semibold text-amber-400">{lookupResult.codigo}</span>
                  <span aria-hidden="true">·</span>
                  <span>{lookupResult.sistema}</span>
                  <span aria-hidden="true">·</span>
                  <span className={SEVERITY_META[lookupResult.gravidade].textClass}>
                    {SEVERITY_META[lookupResult.gravidade].glyph} Gravidade {SEVERITY_META[lookupResult.gravidade].label}
                  </span>
                </div>
                <h5 className="font-display text-sm font-semibold text-[#E6EBF2] mt-1">
                  {lookupResult.titulo}
                </h5>
              </div>
              <button
                type="button"
                onClick={() => setLookupResult(null)}
                className="text-xs text-[#6C788C] hover:text-[#E6EBF2] cursor-pointer"
              >
                Fechar
              </button>
            </div>
            <p className="text-xs text-[#CBD5E1] leading-relaxed">{lookupResult.descricao}</p>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4 pt-1 text-xs">
              <div>
                <div className="text-[#6C788C] mb-1">Causas mais comuns</div>
                <ul className="space-y-1 text-[#CBD5E1]">
                  {lookupResult.causasComuns.map((cause, idx) => (
                    <li key={idx}>• {cause}</li>
                  ))}
                </ul>
              </div>
              <div>
                <div className="text-[#6C788C] mb-1">Verificação inicial</div>
                <p className="text-[#CBD5E1] leading-relaxed">{lookupResult.verificacaoInicial}</p>
              </div>
              <div>
                <div className="text-[#6C788C] mb-1">Estimativa no Brasil</div>
                <div className="font-mono text-base font-semibold text-amber-400">
                  {formatBRL(lookupResult.custoEstimadoMin)} – {formatBRL(lookupResult.custoEstimadoMax)}
                </div>
                <div className="text-[11px] text-[#9AA5B8] mt-1">
                  {lookupResult.podeDirigir ? 'Pode rodar com cautela até a oficina.' : 'Evite rodar com o carro antes de avaliar.'}
                </div>
              </div>
            </div>
            {lookupResult.planoSolucao && lookupResult.planoSolucao.length > 0 && (
              <div className="pt-2 border-t border-[#1F2735] text-xs">
                <div className="text-[#6C788C] mb-1.5">Possíveis soluções</div>
                <ol className="space-y-1 text-[#CBD5E1]">
                  {lookupResult.planoSolucao.map((step, i) => (
                    <li key={i}>
                      <span className="font-mono text-amber-400 mr-1.5">{i + 1}.</span>
                      {step}
                    </li>
                  ))}
                </ol>
              </div>
            )}
          </div>
        )}
      </div>

      {/* Live Alert Summary, Custom Sensor Window & Didactic Explorer */}
      {!compact && (
        <div className="flex flex-col gap-6">
          {/* Active Sensor Alerts Summary */}
          {sensorAlerts.length > 0 ? (
            <div
              className={`border p-4 flex flex-col gap-3 ${
                sensorAlerts.some((a) => a.evaluation.status === 'critico')
                  ? 'bg-rose-500/10 border-rose-500/40'
                  : 'bg-amber-500/10 border-amber-500/40'
              }`}
              role="alert"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-xs font-semibold text-[#E6EBF2]">
                  <AlertTriangle
                    className={`w-4 h-4 shrink-0 ${
                      sensorAlerts.some((a) => a.evaluation.status === 'critico')
                        ? 'text-rose-400'
                        : 'text-amber-400'
                    }`}
                  />
                  <span>
                    Atenção: {sensorAlerts.length}{' '}
                    {sensorAlerts.length === 1
                      ? 'sensor está fora da faixa ideal'
                      : 'sensores estão fora da faixa ideal'}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => setSensorFilter('alertas')}
                  className="text-xs font-medium text-amber-300 hover:text-amber-200 underline underline-offset-4 cursor-pointer"
                >
                  Ver apenas alertas
                </button>
              </div>
              <div className="divide-y divide-[#1F2735]/60">
                {sensorAlerts.map(({ sensor, value, evaluation }) => (
                  <div
                    key={sensor.key}
                    className="py-2 flex flex-col sm:flex-row sm:items-baseline sm:justify-between gap-1 text-xs"
                  >
                    <div className="text-[#E6EBF2] leading-relaxed">
                      <strong className={evaluation.textClass}>
                        {evaluation.glyph} {evaluation.label}:
                      </strong>{' '}
                      <span className="font-semibold">{sensor.nomeDidatico}</span>{' '}
                      <span className="text-[#CBD5E1]">— {evaluation.motivo}</span>
                    </div>
                    <span className={`font-mono font-semibold whitespace-nowrap shrink-0 ${evaluation.textClass}`}>
                      {value} {sensor.unit}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          ) : (
            readingCount > 0 && (
              <div className="border border-emerald-500/30 bg-emerald-500/10 p-3.5 flex items-center gap-2.5 text-xs text-emerald-300">
                <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-400" />
                <span>
                  Todos os {readingCount} sensor(es) com leitura estão dentro da faixa esperada. Se algum sair do ideal, o app avisa automaticamente aqui em cima.
                </span>
              </div>
            )
          )}

          {/* User-Customizable Sensor Window */}
          <CustomSensorWindow
            selectedKeys={customSensorKeys}
            onSelectedKeysChange={setCustomSensorKeys}
            layoutCols={customLayoutCols}
            onLayoutColsChange={setCustomLayoutCols}
            pids={pids}
            onPidInput={handlePidInput}
            supportedSet={supportedSet}
            hasSupportedInfo={supportedPids.length > 0}
            isHardwareConnected={isHardwareConnected}
            busy={busy}
            onRefreshReadings={handleReadDtcsAndPids}
            isExpanded={isWindowExpanded}
            onToggleExpanded={setIsWindowExpanded}
          />

          {/* Full Didactic OBD-II Sensor Catalog */}
          <div className="bg-[#11161F] border border-[#1F2735] p-5 flex flex-col gap-5">
            <div className="flex flex-wrap items-end justify-between gap-4 border-b border-[#1F2735] pb-4">
              <div>
                <h4 className="font-display text-base font-semibold text-[#E6EBF2]">
                  Todos os sensores do veículo (explicados de forma simples)
                </h4>
                <p className="text-xs text-[#9AA5B8] mt-1">
                  {supportedPids.length > 0
                    ? `Esta central informou suporte a ${OBD_SENSOR_CATALOG.filter((s) => supportedSet.has(s.pid)).length} sensor(es) deste catálogo.`
                    : 'Conecte o OBD-II para detectar automaticamente os sensores do seu carro, ou preencha abaixo os valores que você já leu no scanner.'}
                </p>
              </div>
              <div className="relative">
                <Search className="w-3.5 h-3.5 text-[#6C788C] absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={sensorQuery}
                  onChange={(e) => setSensorQuery(e.target.value)}
                  placeholder="Buscar sensor (ex.: água, bateria)..."
                  className="pl-9 pr-3 py-2 min-h-[40px] w-64 bg-[#0A0D12] border border-[#2E394C] text-xs text-[#E6EBF2] placeholder:text-[#6C788C] focus:outline-none focus:border-amber-500"
                />
              </div>
            </div>

            {/* Interactive Filter Bar */}
            <div className="flex flex-wrap items-center gap-1.5">
              {(
                [
                  { id: 'todos', label: `Todos (${OBD_SENSOR_CATALOG.length})` },
                  ...(supportedPids.length > 0
                    ? [
                        {
                          id: 'disponiveis',
                          label: `Disponíveis no carro (${OBD_SENSOR_CATALOG.filter((s) => supportedSet.has(s.pid) || pids[s.key] !== undefined).length})`,
                        },
                      ]
                    : []),
                  ...(sensorAlerts.length > 0 || sensorFilter === 'alertas'
                    ? [{ id: 'alertas', label: `Alertas (${sensorAlerts.length})` }]
                    : []),
                  { id: 'janela', label: `Na janela (${customSensorKeys.length})` },
                  { id: 'lidos', label: `Com leitura (${readingCount})` },
                  ...Object.entries(SENSOR_CATEGORY_LABELS).map(([id, label]) => ({
                    id: id as SensorCategory,
                    label,
                  })),
                ] as Array<{ id: SensorFilter; label: string }>
              ).map((tab) => {
                const active = sensorFilter === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setSensorFilter(tab.id)}
                    className={`px-3 py-1.5 min-h-[36px] text-xs font-medium border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                      active
                        ? 'border-amber-500 bg-amber-500/12 text-amber-300'
                        : tab.id === 'alertas'
                          ? 'border-rose-500/40 bg-rose-500/10 text-rose-300 hover:border-rose-400'
                          : 'border-[#1F2735] bg-[#0D1118] text-[#9AA5B8] hover:text-[#E6EBF2] hover:border-[#334055]'
                    }`}
                  >
                    {tab.label}
                  </button>
                );
              })}
            </div>

            {filteredSensors.length === 0 ? (
              <div className="py-8 text-center text-xs text-[#6C788C]">
                Nenhum sensor encontrado neste filtro. Experimente selecionar “Todos” ou limpar a busca.
              </div>
            ) : (
              <div className="divide-y divide-[#1A222E] border-t border-[#1F2735]">
                {filteredSensors.map((sensor) => {
                  const value = pids[sensor.key];
                  const hasValue = value !== undefined && value !== null;
                  const isSupportedByEcu = supportedSet.has(sensor.pid);
                  const isPinned = customKeySet.has(sensor.key);
                  const evaluation = evaluateSensorStatus(sensor, value);

                  return (
                    <div
                      key={sensor.key}
                      className="py-4 grid grid-cols-1 lg:grid-cols-12 gap-4 items-start"
                    >
                      <div className="lg:col-span-7 flex flex-col gap-1.5">
                        <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] text-[#6C788C]">
                          <span>{SENSOR_CATEGORY_LABELS[sensor.categoria]}</span>
                          <span aria-hidden="true">·</span>
                          <span>{sensor.nomeTecnico}</span>
                          <span aria-hidden="true">·</span>
                          <span className="font-mono">PID 01{sensor.pid}</span>
                          {supportedPids.length > 0 && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span className={isSupportedByEcu ? 'text-emerald-400' : 'text-[#525E72]'}>
                                {isSupportedByEcu ? 'Disponível neste carro' : 'Não reportado'}
                              </span>
                            </>
                          )}
                        </div>

                        <label
                          htmlFor={`pid-${sensor.key}`}
                          className="font-display text-base font-semibold text-[#E6EBF2]"
                        >
                          {sensor.nomeDidatico}
                        </label>

                        <p className="text-xs text-[#CBD5E1] leading-relaxed">
                          <strong className="text-[#E6EBF2]">O que significa:</strong>{' '}
                          {sensor.oQueSignifica}
                        </p>
                        <p className="text-[11px] text-[#9AA5B8] leading-relaxed">
                          <strong className="text-[#CBD5E1]">Quando ficar atento:</strong>{' '}
                          {sensor.quandoAtencao}
                        </p>
                      </div>

                      <div className="lg:col-span-5 flex flex-col lg:items-end gap-2 pt-0.5">
                        <div
                          className={`flex items-baseline gap-2 border-b pb-1 w-full lg:max-w-[210px] ${
                            evaluation.status === 'critico'
                              ? 'border-rose-500/70'
                              : evaluation.status === 'atencao'
                                ? 'border-amber-500/70'
                                : 'border-[#2E394C]'
                          }`}
                        >
                          <input
                            id={`pid-${sensor.key}`}
                            type="number"
                            step="any"
                            value={value ?? ''}
                            onChange={(e) => handlePidInput(sensor.key, e.target.value)}
                            placeholder={sensor.placeholder}
                            className={`w-full bg-transparent font-mono text-2xl font-semibold lg:text-right placeholder:text-[#2A3445] focus:outline-none ${
                              evaluation.status === 'critico'
                                ? 'text-rose-400'
                                : evaluation.status === 'atencao'
                                  ? 'text-amber-300'
                                  : 'text-[#E6EBF2] focus:text-amber-300'
                            }`}
                          />
                          <span className="font-mono text-xs text-[#9AA5B8] shrink-0">
                            {sensor.unit}
                          </span>
                        </div>

                        <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] lg:justify-end">
                          <span className="text-[#6C788C]">Ideal: {sensor.normalRange}</span>
                          {hasValue && (
                            <>
                              <span aria-hidden="true" className="text-[#3B4861]">·</span>
                              <span className={`${evaluation.textClass} font-medium`}>
                                {evaluation.glyph} {evaluation.label}
                              </span>
                            </>
                          )}
                        </div>

                        {hasValue &&
                          (evaluation.status === 'atencao' || evaluation.status === 'critico') && (
                            <p
                              className={`text-[11px] lg:text-right max-w-[320px] leading-relaxed ${
                                evaluation.status === 'critico' ? 'text-rose-300' : 'text-amber-200/90'
                              }`}
                            >
                              {evaluation.motivo}
                            </p>
                          )}

                        <button
                          type="button"
                          onClick={() => toggleSensorInWindow(sensor.key)}
                          className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 min-h-[34px] border text-[11px] font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                            isPinned
                              ? 'border-amber-500/60 bg-amber-500/12 text-amber-300 hover:bg-amber-500/20'
                              : 'border-[#2E394C] bg-[#0D1118] text-[#9AA5B8] hover:text-[#E6EBF2] hover:border-[#415069]'
                          }`}
                        >
                          {isPinned ? (
                            <>
                              <Check className="w-3 h-3" />
                              Na janela
                            </>
                          ) : (
                            <>
                              <Pin className="w-3 h-3" />
                              Colocar na janela
                            </>
                          )}
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
