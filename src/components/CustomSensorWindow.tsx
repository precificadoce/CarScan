import { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  GripVertical,
  LayoutGrid,
  Maximize2,
  Minimize2,
  Plus,
  RefreshCw,
  RotateCcw,
  Trash2,
  X,
  Loader2,
} from 'lucide-react';
import type { ObdPidReadings } from '../types/diagnostic';
import {
  CUSTOM_WINDOW_PRESETS,
  OBD_SENSOR_CATALOG,
  SENSOR_CATEGORY_LABELS,
  evaluateSensorStatus,
  type ObdSensorDefinition,
} from '../lib/obdSensorCatalog';
import { SensorGaugeVisual, type FuelTankConfig } from './SensorGauges';

export type WindowLayoutCols = 1 | 2 | 3;

interface CustomSensorWindowProps {
  selectedKeys: Array<keyof ObdPidReadings>;
  onSelectedKeysChange: (keys: Array<keyof ObdPidReadings>) => void;
  layoutCols: WindowLayoutCols;
  onLayoutColsChange: (cols: WindowLayoutCols) => void;
  pids: ObdPidReadings;
  onPidInput: (key: keyof ObdPidReadings, rawVal: string) => void;
  fuelConfig: FuelTankConfig;
  supportedSet: Set<string>;
  hasSupportedInfo: boolean;
  isHardwareConnected: boolean;
  busy: boolean;
  onRefreshReadings: () => void;
  isExpanded: boolean;
  onToggleExpanded: (expanded: boolean) => void;
}

const SENSOR_BY_KEY = new Map<keyof ObdPidReadings, ObdSensorDefinition>(
  OBD_SENSOR_CATALOG.map((s) => [s.key, s])
);

function getGridClass(cols: WindowLayoutCols, isExpanded: boolean): string {
  if (cols === 1) return 'grid-cols-1';
  if (cols === 2) return 'grid-cols-1 sm:grid-cols-2';
  return isExpanded
    ? 'grid-cols-1 sm:grid-cols-2 lg:grid-cols-3'
    : 'grid-cols-1 sm:grid-cols-2 lg:grid-cols-3';
}

export function CustomSensorWindow({
  selectedKeys,
  onSelectedKeysChange,
  layoutCols,
  onLayoutColsChange,
  pids,
  onPidInput,
  fuelConfig,
  supportedSet,
  hasSupportedInfo,
  isHardwareConnected,
  busy,
  onRefreshReadings,
  isExpanded,
  onToggleExpanded,
}: CustomSensorWindowProps) {
  const [draggedKey, setDraggedKey] = useState<keyof ObdPidReadings | null>(null);
  const [dragOverKey, setDragOverKey] = useState<keyof ObdPidReadings | null>(null);
  const [showPicker, setShowPicker] = useState(false);
  const [showPresets, setShowPresets] = useState(false);
  const [pickerQuery, setPickerQuery] = useState('');

  useEffect(() => {
    if (!isExpanded) return;
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === 'Escape') onToggleExpanded(false);
    }
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isExpanded, onToggleExpanded]);

  const selectedSensors = useMemo(
    () =>
      selectedKeys
        .map((k) => SENSOR_BY_KEY.get(k))
        .filter((s): s is ObdSensorDefinition => Boolean(s)),
    [selectedKeys]
  );

  const availableToAdd = useMemo(() => {
    const selectedSet = new Set(selectedKeys);
    const q = pickerQuery.trim().toLowerCase();
    return OBD_SENSOR_CATALOG.filter((s) => {
      if (selectedSet.has(s.key)) return false;
      if (!q) return true;
      return [s.nomeDidatico, s.nomeTecnico, s.pid, SENSOR_CATEGORY_LABELS[s.categoria]]
        .join(' ')
        .toLowerCase()
        .includes(q);
    }).sort((a, b) => {
      if (!hasSupportedInfo) return 0;
      const aAvail = supportedSet.has(a.pid) ? 0 : 1;
      const bAvail = supportedSet.has(b.pid) ? 0 : 1;
      return aAvail - bAvail;
    });
  }, [selectedKeys, pickerQuery, supportedSet, hasSupportedInfo]);

  const alertSensors = useMemo(() => {
    return selectedSensors
      .map((sensor) => {
        const value = pids[sensor.key];
        const evaluation = evaluateSensorStatus(sensor, value);
        return { sensor, value, evaluation };
      })
      .filter((item) => item.evaluation.status === 'atencao' || item.evaluation.status === 'critico')
      .sort((a, b) => {
        if (a.evaluation.status === 'critico' && b.evaluation.status !== 'critico') return -1;
        if (b.evaluation.status === 'critico' && a.evaluation.status !== 'critico') return 1;
        return 0;
      });
  }, [selectedSensors, pids]);

  function moveSensor(fromIndex: number, toIndex: number) {
    if (toIndex < 0 || toIndex >= selectedKeys.length || fromIndex === toIndex) return;
    const next = [...selectedKeys];
    const [moved] = next.splice(fromIndex, 1);
    next.splice(toIndex, 0, moved);
    onSelectedKeysChange(next);
  }

  function removeSensor(key: keyof ObdPidReadings) {
    onSelectedKeysChange(selectedKeys.filter((k) => k !== key));
  }

  function addSensor(key: keyof ObdPidReadings) {
    if (selectedKeys.includes(key)) return;
    onSelectedKeysChange([...selectedKeys, key]);
  }

  function handleDrop(targetKey: keyof ObdPidReadings) {
    if (!draggedKey || draggedKey === targetKey) {
      setDraggedKey(null);
      setDragOverKey(null);
      return;
    }
    const fromIdx = selectedKeys.indexOf(draggedKey);
    const toIdx = selectedKeys.indexOf(targetKey);
    if (fromIdx !== -1 && toIdx !== -1) {
      moveSensor(fromIdx, toIdx);
    }
    setDraggedKey(null);
    setDragOverKey(null);
  }

  function applyPreset(keys: Array<keyof ObdPidReadings>) {
    onSelectedKeysChange([...keys]);
    setShowPresets(false);
  }

  const panelContent = (
    <div
      className={
        isExpanded
          ? 'w-full max-w-6xl mx-auto flex flex-col gap-5'
          : 'bg-[#11161F] border border-[#1F2735] p-5 flex flex-col gap-4'
      }
    >
      {/* Header */}
      <div className="flex flex-wrap items-start justify-between gap-4 border-b border-[#1F2735] pb-4">
        <div className="flex flex-col gap-1">
          <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
            <h4 className={`font-display font-semibold text-[#E6EBF2] ${isExpanded ? 'text-xl' : 'text-base'}`}>
              Minha janela de sensores
            </h4>
            <span className="text-xs font-mono text-[#6C788C]">
              {selectedSensors.length} {selectedSensors.length === 1 ? 'sensor' : 'sensores'}
            </span>
            {alertSensors.length > 0 && (
              <span
                className={`text-xs font-medium ${
                  alertSensors.some((a) => a.evaluation.status === 'critico')
                    ? 'text-rose-400'
                    : 'text-amber-400'
                }`}
              >
                ▲ {alertSensors.length} {alertSensors.length === 1 ? 'alerta ativo' : 'alertas ativos'}
              </span>
            )}
          </div>
          <p className="text-xs text-[#9AA5B8]">
            Escolha os sensores que quer acompanhar e organize a ordem usando as setas ou arrastando os blocos. Tudo fica salvo neste aparelho.
          </p>
        </div>

        {/* Toolbar actions */}
        <div className="flex flex-wrap items-center gap-2">
          {isHardwareConnected && (
            <button
              type="button"
              onClick={onRefreshReadings}
              disabled={busy}
              className="inline-flex items-center gap-1.5 px-3 py-2 min-h-[38px] bg-amber-500 text-[#0A0D12] text-xs font-semibold hover:bg-amber-400 disabled:opacity-50 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              {busy ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <RefreshCw className="w-3.5 h-3.5" />}
              Atualizar
            </button>
          )}

          <button
            type="button"
            onClick={() => {
              setShowPicker((v) => !v);
              setShowPresets(false);
            }}
            className={`inline-flex items-center gap-1.5 px-3 py-2 min-h-[38px] border text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              showPicker
                ? 'border-amber-500 bg-amber-500/12 text-amber-300'
                : 'border-[#2E394C] bg-[#0D1118] text-[#E6EBF2] hover:border-amber-500/60'
            }`}
          >
            <Plus className="w-3.5 h-3.5" />
            Adicionar sensor
          </button>

          <button
            type="button"
            onClick={() => {
              setShowPresets((v) => !v);
              setShowPicker(false);
            }}
            className={`inline-flex items-center gap-1.5 px-3 py-2 min-h-[38px] border text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              showPresets
                ? 'border-amber-500 bg-amber-500/12 text-amber-300'
                : 'border-[#2E394C] bg-[#0D1118] text-[#9AA5B8] hover:text-[#E6EBF2]'
            }`}
          >
            <RotateCcw className="w-3.5 h-3.5" />
            Modelos
          </button>

          {/* Column layout toggle */}
          <div className="inline-flex items-center border border-[#2E394C] bg-[#0A0D12]" role="group" aria-label="Colunas da janela">
            <span className="px-2 text-[#6C788C] hidden sm:inline-flex">
              <LayoutGrid className="w-3.5 h-3.5" />
            </span>
            {([1, 2, 3] as WindowLayoutCols[]).map((cols) => (
              <button
                key={cols}
                type="button"
                onClick={() => onLayoutColsChange(cols)}
                className={`px-2.5 py-2 min-h-[38px] text-xs font-mono transition-colors cursor-pointer ${
                  layoutCols === cols
                    ? 'bg-amber-500/15 text-amber-300 font-semibold'
                    : 'text-[#6C788C] hover:text-[#E6EBF2]'
                }`}
                title={`${cols} ${cols === 1 ? 'coluna' : 'colunas'}`}
              >
                {cols}col
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={() => onToggleExpanded(!isExpanded)}
            className="inline-flex items-center gap-1.5 px-3 py-2 min-h-[38px] border border-[#2E394C] bg-[#0D1118] text-xs font-medium text-[#E6EBF2] hover:border-amber-500/60 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            {isExpanded ? (
              <>
                <Minimize2 className="w-3.5 h-3.5" />
                Fechar janela
              </>
            ) : (
              <>
                <Maximize2 className="w-3.5 h-3.5" />
                Abrir em janela
              </>
            )}
          </button>
        </div>
      </div>

      {/* Alerts banner inside expanded window */}
      {isExpanded && alertSensors.length > 0 && (
        <div
          className={`p-3.5 border flex flex-col gap-2 ${
            alertSensors.some((a) => a.evaluation.status === 'critico')
              ? 'bg-rose-500/10 border-rose-500/40'
              : 'bg-amber-500/10 border-amber-500/40'
          }`}
        >
          <div className="flex items-center gap-2 text-xs font-semibold text-[#E6EBF2]">
            <AlertTriangle
              className={`w-4 h-4 shrink-0 ${
                alertSensors.some((a) => a.evaluation.status === 'critico')
                  ? 'text-rose-400'
                  : 'text-amber-400'
              }`}
            />
            <span>
              {alertSensors.length}{' '}
              {alertSensors.length === 1
                ? 'sensor fora da faixa ideal nesta janela'
                : 'sensores fora da faixa ideal nesta janela'}
            </span>
          </div>
          <div className="flex flex-col gap-1.5">
            {alertSensors.map(({ sensor, value, evaluation }) => (
              <div key={sensor.key} className="text-xs text-[#CBD5E1] leading-relaxed">
                <strong className={evaluation.textClass}>
                  {evaluation.label} — {sensor.nomeDidatico} ({value} {sensor.unit}):
                </strong>{' '}
                {evaluation.motivo}
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Presets drawer */}
      {showPresets && (
        <div className="border border-[#2E394C] bg-[#0A0D12] p-3.5 flex flex-col gap-2.5">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-medium text-[#CBD5E1]">
              Escolha um conjunto pronto para começar (você pode ajustar depois):
            </span>
            <button
              type="button"
              onClick={() => setShowPresets(false)}
              className="text-xs text-[#6C788C] hover:text-[#E6EBF2] cursor-pointer"
            >
              Fechar
            </button>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {CUSTOM_WINDOW_PRESETS.map((preset) => (
              <button
                key={preset.id}
                type="button"
                onClick={() => applyPreset(preset.keys)}
                className="px-3 py-2 min-h-[38px] border border-[#2E394C] bg-[#11161F] text-xs text-[#E6EBF2] hover:border-amber-500/60 hover:text-amber-300 transition-colors cursor-pointer"
              >
                {preset.label} ({preset.keys.length})
              </button>
            ))}
            {selectedKeys.length > 0 && (
              <button
                type="button"
                onClick={() => {
                  onSelectedKeysChange([]);
                  setShowPresets(false);
                }}
                className="inline-flex items-center gap-1.5 px-3 py-2 min-h-[38px] border border-[#2E394C] text-xs text-[#9AA5B8] hover:border-rose-500/50 hover:text-rose-400 transition-colors cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" />
                Limpar tudo
              </button>
            )}
          </div>
        </div>
      )}

      {/* Add sensor picker drawer */}
      {showPicker && (
        <div className="border border-[#2E394C] bg-[#0A0D12] p-3.5 flex flex-col gap-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <input
              type="text"
              value={pickerQuery}
              onChange={(e) => setPickerQuery(e.target.value)}
              placeholder="Buscar sensor para adicionar à janela..."
              className="flex-1 min-w-[200px] px-3 py-2 min-h-[38px] bg-[#11161F] border border-[#2E394C] text-xs text-[#E6EBF2] placeholder:text-[#6C788C] focus:outline-none focus:border-amber-500"
            />
            <button
              type="button"
              onClick={() => setShowPicker(false)}
              className="px-2.5 py-2 text-xs text-[#6C788C] hover:text-[#E6EBF2] cursor-pointer"
            >
              Fechar
            </button>
          </div>
          {availableToAdd.length === 0 ? (
            <div className="text-xs text-[#6C788C] py-2">
              Todos os sensores correspondentes já estão na sua janela.
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2 max-h-60 overflow-y-auto pr-1">
              {availableToAdd.map((sensor) => {
                const isAvail = supportedSet.has(sensor.pid);
                return (
                  <button
                    key={sensor.key}
                    type="button"
                    onClick={() => addSensor(sensor.key)}
                    className="flex items-start justify-between gap-2 p-2.5 text-left border border-[#1F2735] bg-[#11161F] hover:border-amber-500/60 hover:bg-[#171E2A] transition-colors cursor-pointer"
                  >
                    <div className="min-w-0">
                      <div className="text-xs font-medium text-[#E6EBF2] truncate">
                        {sensor.nomeDidatico}
                      </div>
                      <div className="text-[11px] text-[#6C788C] truncate mt-0.5">
                        {SENSOR_CATEGORY_LABELS[sensor.categoria]} · PID 01{sensor.pid}
                        {hasSupportedInfo && isAvail ? ' · Disponível' : ''}
                      </div>
                    </div>
                    <Plus className="w-3.5 h-3.5 text-amber-400 shrink-0 mt-0.5" />
                  </button>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* Custom sensor tiles */}
      {selectedSensors.length === 0 ? (
        <div className="py-10 px-4 border border-dashed border-[#2E394C] text-center flex flex-col items-center gap-3">
          <p className="text-xs text-[#9AA5B8] max-w-md">
            Sua janela ainda está vazia. Clique em <strong className="text-[#E6EBF2]">Adicionar sensor</strong>, use o botão <strong className="text-[#E6EBF2]">“+ Na janela”</strong> na lista abaixo ou escolha um modelo pronto.
          </p>
          <button
            type="button"
            onClick={() => applyPreset(CUSTOM_WINDOW_PRESETS[0].keys)}
            className="px-3.5 py-2 min-h-[38px] border border-amber-500/60 text-xs font-medium text-amber-300 hover:bg-amber-500/12 transition-colors cursor-pointer"
          >
            Carregar “Essenciais do motor”
          </button>
        </div>
      ) : (
        <div className={`grid gap-3 ${getGridClass(layoutCols, isExpanded)}`}>
          {selectedSensors.map((sensor, index) => {
            const value = pids[sensor.key];
            const evaluation = evaluateSensorStatus(sensor, value);
            const isDragging = draggedKey === sensor.key;
            const isDragTarget = dragOverKey === sensor.key && draggedKey !== sensor.key;

            return (
              <div
                key={sensor.key}
                draggable
                onDragStart={() => setDraggedKey(sensor.key)}
                onDragOver={(e) => {
                  e.preventDefault();
                  if (dragOverKey !== sensor.key) setDragOverKey(sensor.key);
                }}
                onDragLeave={() => {
                  if (dragOverKey === sensor.key) setDragOverKey(null);
                }}
                onDrop={(e) => {
                  e.preventDefault();
                  handleDrop(sensor.key);
                }}
                onDragEnd={() => {
                  setDraggedKey(null);
                  setDragOverKey(null);
                }}
                className={`bg-[#0D1118] border p-4 flex flex-col justify-between gap-3 transition-colors ${
                  isDragTarget
                    ? 'border-amber-400 bg-[#171E2A]'
                    : evaluation.status === 'critico'
                      ? 'border-rose-500/60'
                      : evaluation.status === 'atencao'
                        ? 'border-amber-500/50'
                        : 'border-[#1F2735] hover:border-[#2E394C]'
                } ${isDragging ? 'opacity-50' : ''}`}
              >
                {/* Tile top bar: drag handle + label + order/remove controls */}
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-start gap-1.5 min-w-0">
                    <span
                      className="text-[#4B586E] mt-0.5 cursor-grab active:cursor-grabbing shrink-0 hidden sm:inline-flex"
                      title="Arrastar para reordenar"
                      aria-hidden="true"
                    >
                      <GripVertical className="w-3.5 h-3.5" />
                    </span>
                    <div className="min-w-0">
                      <div className="text-[11px] font-mono text-[#6C788C] truncate">
                        {index + 1}. {SENSOR_CATEGORY_LABELS[sensor.categoria]} · 01{sensor.pid}
                      </div>
                      <h5 className="font-display text-sm font-semibold text-[#E6EBF2] leading-snug mt-0.5">
                        {sensor.nomeDidatico}
                      </h5>
                    </div>
                  </div>

                  <div className="flex items-center gap-0.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => moveSensor(index, index - 1)}
                      disabled={index === 0}
                      aria-label={`Mover ${sensor.nomeDidatico} para antes`}
                      title="Mover para antes"
                      className="p-1.5 text-[#6C788C] hover:text-[#E6EBF2] disabled:opacity-25 cursor-pointer disabled:cursor-default"
                    >
                      <ArrowLeft className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => moveSensor(index, index + 1)}
                      disabled={index === selectedSensors.length - 1}
                      aria-label={`Mover ${sensor.nomeDidatico} para depois`}
                      title="Mover para depois"
                      className="p-1.5 text-[#6C788C] hover:text-[#E6EBF2] disabled:opacity-25 cursor-pointer disabled:cursor-default"
                    >
                      <ArrowRight className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => removeSensor(sensor.key)}
                      aria-label={`Remover ${sensor.nomeDidatico} da janela`}
                      title="Remover da janela"
                      className="p-1.5 text-[#6C788C] hover:text-rose-400 cursor-pointer"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>

                {/* Dedicated visual instrument matched to sensor */}
                {(sensor.key === 'velocidadeKmh' ||
                  sensor.key === 'rpm' ||
                  sensor.key === 'nivelCombustivelPct' ||
                  sensor.key === 'tempArrefecimentoC' ||
                  sensor.key === 'tempOleoMotorC' ||
                  sensor.key === 'tempAdmissaoC' ||
                  sensor.key === 'tempCatalisadorB1C') ? (
                  <div className="py-1 flex flex-col items-center gap-2">
                    <SensorGaugeVisual
                      sensor={sensor}
                      value={value}
                      fuelConfig={fuelConfig}
                      compact
                      onChange={(val) => onPidInput(sensor.key, val)}
                    />
                  </div>
                ) : (
                  <div className="flex flex-col gap-3">
                    <div className="flex items-baseline gap-2 border-b border-[#1F2735] pb-1.5">
                      <input
                        type="number"
                        step="any"
                        value={value ?? ''}
                        onChange={(e) => onPidInput(sensor.key, e.target.value)}
                        placeholder={sensor.placeholder}
                        aria-label={`${sensor.nomeDidatico} (${sensor.unit})`}
                        className={`w-full bg-transparent font-mono font-semibold focus:outline-none placeholder:text-[#2A3445] ${
                          isExpanded ? 'text-4xl' : 'text-3xl'
                        } ${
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
                    <SensorGaugeVisual
                      sensor={sensor}
                      value={value}
                      fuelConfig={fuelConfig}
                      compact
                    />
                  </div>
                )}

                {/* Status + didactic hint */}
                <div className="flex flex-col gap-1 pt-1 border-t border-[#1F2735]/70">
                  <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
                    <span className={`font-medium ${evaluation.textClass}`}>
                      {evaluation.glyph} {evaluation.label}
                    </span>
                    <span className="text-[#6C788C]">Ideal: {sensor.normalRange}</span>
                  </div>
                  {(evaluation.status === 'atencao' || evaluation.status === 'critico') && (
                    <p
                      className={`text-[11px] leading-relaxed ${
                        evaluation.status === 'critico' ? 'text-rose-300' : 'text-amber-200/90'
                      }`}
                    >
                      {evaluation.motivo}
                    </p>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );

  if (isExpanded) {
    return (
      <div
        className="fixed inset-0 z-50 bg-[#0A0D12]/98 backdrop-blur-sm overflow-y-auto p-4 sm:p-6"
        role="dialog"
        aria-modal="true"
        aria-label="Janela personalizada de sensores"
      >
        {panelContent}
      </div>
    );
  }

  return panelContent;
}
