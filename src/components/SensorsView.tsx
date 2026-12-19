import { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  Fuel,
  Gauge,
  Loader2,
  Pin,
  Radio,
  RefreshCw,
  Search,
  Settings2,
} from 'lucide-react';
import type { ObdPidReadings } from '../types/diagnostic';
import type { Elm327Connection, ObdConnectionMode } from '../lib/obdClient';
import {
  DEFAULT_CUSTOM_SENSOR_KEYS,
  OBD_SENSOR_CATALOG,
  SENSOR_CATEGORY_LABELS,
  evaluateSensorStatus,
  type SensorCategory,
} from '../lib/obdSensorCatalog';
import {
  CustomSensorWindow,
  type WindowLayoutCols,
} from './CustomSensorWindow';
import {
  DEFAULT_FUEL_CONFIG,
  FuelRangeGauge,
  SensorGaugeVisual,
  SpeedometerGauge,
  TachometerGauge,
  TemperatureArcGauge,
  type FuelTankConfig,
} from './SensorGauges';

const CUSTOM_SENSORS_STORAGE_KEY = 'carscan_custom_sensors_v1';
const FUEL_CONFIG_STORAGE_KEY = 'carscan_fuel_config_v1';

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

function loadFuelConfig(): FuelTankConfig {
  try {
    const raw = window.localStorage.getItem(FUEL_CONFIG_STORAGE_KEY);
    if (!raw) return { ...DEFAULT_FUEL_CONFIG };
    const parsed = JSON.parse(raw) as Partial<FuelTankConfig>;
    return {
      capacidadeLitros:
        typeof parsed.capacidadeLitros === 'number' && parsed.capacidadeLitros > 0
          ? parsed.capacidadeLitros
          : DEFAULT_FUEL_CONFIG.capacidadeLitros,
      consumoKmPorL:
        typeof parsed.consumoKmPorL === 'number' && parsed.consumoKmPorL > 0
          ? parsed.consumoKmPorL
          : DEFAULT_FUEL_CONFIG.consumoKmPorL,
      reservaLitros:
        typeof parsed.reservaLitros === 'number' && parsed.reservaLitros >= 0
          ? parsed.reservaLitros
          : DEFAULT_FUEL_CONFIG.reservaLitros,
    };
  } catch {
    return { ...DEFAULT_FUEL_CONFIG };
  }
}

type SensorFilter = 'todos' | 'disponiveis' | 'lidos' | 'alertas' | 'janela' | SensorCategory;

interface SensorsViewProps {
  connection: Elm327Connection;
  connectionMode: ObdConnectionMode;
  deviceName: string;
  pids: ObdPidReadings;
  onPidsChange: (pids: ObdPidReadings) => void;
  supportedPids: string[];
  onSupportedPidsChange: (pids: string[]) => void;
  onGoToObd: () => void;
}

export function SensorsView({
  connection,
  connectionMode,
  deviceName,
  pids,
  onPidsChange,
  supportedPids,
  onSupportedPidsChange,
  onGoToObd,
}: SensorsViewProps) {
  const isHardwareConnected = connectionMode === 'bluetooth' || connectionMode === 'usb';
  const [busy, setBusy] = useState(false);
  const [livePolling, setLivePolling] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sensorFilter, setSensorFilter] = useState<SensorFilter>(
    supportedPids.length > 0 ? 'disponiveis' : 'todos'
  );
  const [sensorQuery, setSensorQuery] = useState('');
  const [showFuelSettings, setShowFuelSettings] = useState(false);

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
  const [fuelConfig, setFuelConfig] = useState<FuelTankConfig>(() => loadFuelConfig());

  const pollingLockRef = useRef(false);
  const pidsRef = useRef(pids);
  pidsRef.current = pids;
  const supportedRef = useRef(supportedPids);
  supportedRef.current = supportedPids;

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

  useEffect(() => {
    try {
      window.localStorage.setItem(FUEL_CONFIG_STORAGE_KEY, JSON.stringify(fuelConfig));
    } catch {
      // ignore storage quota errors
    }
  }, [fuelConfig]);

  // Stop live polling automatically if hardware disconnects
  useEffect(() => {
    if (!isHardwareConnected && livePolling) {
      setLivePolling(false);
    }
  }, [isHardwareConnected, livePolling]);

  async function refreshSensors(silent = false) {
    if (!isHardwareConnected || pollingLockRef.current) return;
    pollingLockRef.current = true;
    if (!silent) {
      setBusy(true);
      setError(null);
    }
    try {
      const result = await connection.readLivePids(supportedRef.current);
      onPidsChange({ ...pidsRef.current, ...result.readings });
      if (result.supportedPids.length > 0) {
        onSupportedPidsChange(result.supportedPids);
      }
    } catch (err) {
      if (!silent) {
        setError(err instanceof Error ? err.message : 'Erro ao atualizar sensores do OBD-II.');
      }
    } finally {
      pollingLockRef.current = false;
      if (!silent) setBusy(false);
    }
  }

  // Real live polling when user toggles "Ao vivo" with OBD-II connected
  useEffect(() => {
    if (!livePolling || !isHardwareConnected) return;
    refreshSensors(true);
    const timer = window.setInterval(() => {
      refreshSensors(true);
    }, 1400);
    return () => window.clearInterval(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [livePolling, isHardwareConnected]);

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
    }
  }

  function toggleSensorInWindow(key: keyof ObdPidReadings) {
    setCustomSensorKeys((prev) =>
      prev.includes(key) ? prev.filter((k) => k !== key) : [...prev, key]
    );
  }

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

  return (
    <div className="flex flex-col gap-6">
      {/* Header & Connection Toolbar */}
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-[#1F2735] pb-4">
        <div>
          <h2 className="font-display text-2xl font-bold text-[#E6EBF2]">
            Painel de sensores
          </h2>
          <p className="text-sm text-[#9AA5B8] mt-1">
            Velocímetro, combustível com autonomia e reserva, temperatura com limites e sua janela personalizada de sensores.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {isHardwareConnected ? (
            <>
              <button
                type="button"
                onClick={() => setLivePolling((v) => !v)}
                className={`inline-flex items-center gap-2 px-3.5 py-2 min-h-[40px] border text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  livePolling
                    ? 'border-emerald-500 bg-emerald-500/15 text-emerald-300'
                    : 'border-[#2E394C] bg-[#11161F] text-[#E6EBF2] hover:border-amber-500/60'
                }`}
              >
                <Radio className="w-3.5 h-3.5" />
                {livePolling ? 'Ao vivo ligado' : 'Leitura ao vivo'}
              </button>
              <button
                type="button"
                onClick={() => refreshSensors(false)}
                disabled={busy}
                className="inline-flex items-center gap-2 px-4 py-2 min-h-[40px] bg-amber-500 text-[#0A0D12] text-xs font-semibold hover:bg-amber-400 disabled:opacity-50 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                {busy ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <RefreshCw className="w-3.5 h-3.5" />}
                Atualizar sensores
              </button>
            </>
          ) : (
            <button
              type="button"
              onClick={onGoToObd}
              className="inline-flex items-center gap-2 px-4 py-2 min-h-[40px] border border-[#2E394C] bg-[#11161F] text-xs font-medium text-[#E6EBF2] hover:border-amber-500/60 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Gauge className="w-3.5 h-3.5 text-amber-400" />
              Conectar OBD-II
            </button>
          )}
        </div>
      </div>

      {isHardwareConnected && (
        <div className="text-xs font-mono text-emerald-400 -mt-3">
          ● Conectado a {deviceName || 'OBD-II'}
          {supportedPids.length > 0 &&
            ` · ${OBD_SENSOR_CATALOG.filter((s) => supportedSet.has(s.pid)).length} sensor(es) suportados neste carro`}
        </div>
      )}

      {error && (
        <div className="flex items-start gap-2.5 text-xs text-rose-300 bg-rose-500/10 border border-rose-500/30 p-3">
          <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-rose-400" />
          <span>{error}</span>
        </div>
      )}

      {/* Active Alerts Summary */}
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
              Todos os {readingCount} sensor(es) com leitura estão dentro da faixa esperada.
            </span>
          </div>
        )
      )}

      {/* Primary Motorsport Instrument Cluster */}
      <section className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        {/* Speedometer */}
        <div className="bg-[#11161F] border border-[#1F2735] p-5 flex flex-col items-center gap-3">
          <div className="w-full flex items-center justify-between border-b border-[#1F2735] pb-2.5">
            <div>
              <h3 className="font-display text-base font-semibold text-[#E6EBF2]">
                Velocímetro
              </h3>
              <p className="text-[11px] text-[#6C788C]">
                Velocidade real medida pela central (PID 010D)
              </p>
            </div>
            <span className="text-[11px] font-mono text-amber-400">0–240 km/h</span>
          </div>
          <SpeedometerGauge
            value={pids.velocidadeKmh}
            onChange={(val) => handlePidInput('velocidadeKmh', val)}
          />
        </div>

        {/* Tachometer */}
        <div className="bg-[#11161F] border border-[#1F2735] p-5 flex flex-col items-center gap-3">
          <div className="w-full flex items-center justify-between border-b border-[#1F2735] pb-2.5">
            <div>
              <h3 className="font-display text-base font-semibold text-[#E6EBF2]">
                Conta-giros (RPM)
              </h3>
              <p className="text-[11px] text-[#6C788C]">
                Rotação do motor com faixa vermelha (PID 010C)
              </p>
            </div>
            <span className="text-[11px] font-mono text-rose-400">Redline 6.000+</span>
          </div>
          <TachometerGauge
            value={pids.rpm}
            onChange={(val) => handlePidInput('rpm', val)}
          />
        </div>

        {/* Fuel Tank & Autonomy with Emergency Reserve */}
        <div className="bg-[#11161F] border border-[#1F2735] p-5 flex flex-col gap-4">
          <div className="w-full flex items-start justify-between gap-3 border-b border-[#1F2735] pb-2.5">
            <div>
              <h3 className="font-display text-base font-semibold text-[#E6EBF2] inline-flex items-center gap-2">
                <Fuel className="w-4 h-4 text-amber-400" />
                Combustível e autonomia
              </h3>
              <p className="text-[11px] text-[#6C788C]">
                Tanque {fuelConfig.capacidadeLitros} L · Média {String(fuelConfig.consumoKmPorL).replace('.', ',')} km/L · Reserva {fuelConfig.reservaLitros} L
              </p>
            </div>
            <button
              type="button"
              onClick={() => setShowFuelSettings((v) => !v)}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 min-h-[34px] border border-[#2E394C] bg-[#0D1118] text-[11px] font-medium text-[#CBD5E1] hover:border-amber-500/60 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Settings2 className="w-3.5 h-3.5" />
              Configurar tanque
            </button>
          </div>

          {showFuelSettings && (
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 p-3 bg-[#0A0D12] border border-[#2E394C] text-xs">
              <div>
                <label htmlFor="fuel-cap" className="block text-[#9AA5B8] mb-1">
                  Tanque (litros)
                </label>
                <input
                  id="fuel-cap"
                  type="number"
                  min={10}
                  max={200}
                  step={1}
                  value={fuelConfig.capacidadeLitros}
                  onChange={(e) =>
                    setFuelConfig((prev) => ({
                      ...prev,
                      capacidadeLitros: Math.max(10, Number(e.target.value) || 50),
                    }))
                  }
                  className="w-full px-2.5 py-2 min-h-[38px] bg-[#11161F] border border-[#2E394C] font-mono text-[#E6EBF2] focus:outline-none focus:border-amber-500"
                />
              </div>
              <div>
                <label htmlFor="fuel-cons" className="block text-[#9AA5B8] mb-1">
                  Consumo médio (km/L)
                </label>
                <input
                  id="fuel-cons"
                  type="number"
                  min={1}
                  max={40}
                  step={0.1}
                  value={fuelConfig.consumoKmPorL}
                  onChange={(e) =>
                    setFuelConfig((prev) => ({
                      ...prev,
                      consumoKmPorL: Math.max(1, Number(e.target.value) || 10),
                    }))
                  }
                  className="w-full px-2.5 py-2 min-h-[38px] bg-[#11161F] border border-[#2E394C] font-mono text-[#E6EBF2] focus:outline-none focus:border-amber-500"
                />
              </div>
              <div>
                <label htmlFor="fuel-res" className="block text-[#9AA5B8] mb-1">
                  Reserva (litros)
                </label>
                <input
                  id="fuel-res"
                  type="number"
                  min={0}
                  max={40}
                  step={0.5}
                  value={fuelConfig.reservaLitros}
                  onChange={(e) =>
                    setFuelConfig((prev) => ({
                      ...prev,
                      reservaLitros: Math.max(0, Number(e.target.value) || 0),
                    }))
                  }
                  className="w-full px-2.5 py-2 min-h-[38px] bg-[#11161F] border border-[#2E394C] font-mono text-[#E6EBF2] focus:outline-none focus:border-amber-500"
                />
              </div>
            </div>
          )}

          <FuelRangeGauge
            levelPct={pids.nivelCombustivelPct}
            config={fuelConfig}
            onLevelChange={(val) => handlePidInput('nivelCombustivelPct', val)}
          />
        </div>

        {/* Engine Coolant Temperature with Explicit Limits */}
        <div className="bg-[#11161F] border border-[#1F2735] p-5 flex flex-col items-center gap-3">
          <div className="w-full flex items-center justify-between border-b border-[#1F2735] pb-2.5">
            <div>
              <h3 className="font-display text-base font-semibold text-[#E6EBF2]">
                Temperatura do motor
              </h3>
              <p className="text-[11px] text-[#6C788C]">
                Líquido de arrefecimento com zonas e limites (PID 0105)
              </p>
            </div>
            <span className="text-[11px] font-mono text-emerald-400">Ideal 85–98 °C</span>
          </div>
          <TemperatureArcGauge
            value={pids.tempArrefecimentoC}
            onChange={(val) => handlePidInput('tempArrefecimentoC', val)}
          />
        </div>
      </section>

      {/* Customizable Sensor Window (now with graphic gauges per tile!) */}
      <CustomSensorWindow
        selectedKeys={customSensorKeys}
        onSelectedKeysChange={setCustomSensorKeys}
        layoutCols={customLayoutCols}
        onLayoutColsChange={setCustomLayoutCols}
        pids={pids}
        onPidInput={handlePidInput}
        fuelConfig={fuelConfig}
        supportedSet={supportedSet}
        hasSupportedInfo={supportedPids.length > 0}
        isHardwareConnected={isHardwareConnected}
        busy={busy}
        onRefreshReadings={() => refreshSensors(false)}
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
                : 'Conecte o OBD-II para detectar automaticamente os sensores do seu carro, ou preencha abaixo os valores para testar os gráficos.'}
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
                      className={`flex items-baseline gap-2 border-b pb-1 w-full lg:max-w-[230px] ${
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

                    <div className="w-full lg:max-w-[230px]">
                      <SensorGaugeVisual
                        sensor={sensor}
                        value={value}
                        fuelConfig={fuelConfig}
                        compact
                      />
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
  );
}
