import type { ObdPidReadings } from '../types/diagnostic';
import {
  evaluateSensorStatus,
  type ObdSensorDefinition,
} from '../lib/obdSensorCatalog';

export interface FuelTankConfig {
  capacidadeLitros: number;
  consumoKmPorL: number;
  reservaLitros: number;
}

export const DEFAULT_FUEL_CONFIG: FuelTankConfig = {
  capacidadeLitros: 50,
  consumoKmPorL: 11.5,
  reservaLitros: 7,
};

export interface FuelAutonomyStats {
  pct: number;
  litrosAtuais: number;
  kmTotal: number;
  kmAteReserva: number;
  kmNaReserva: number;
  emReserva: boolean;
  criticoReserva: boolean;
}

export function calculateFuelAutonomy(
  pctRaw: number | undefined | null,
  config: FuelTankConfig
): FuelAutonomyStats | null {
  if (pctRaw === undefined || pctRaw === null || Number.isNaN(pctRaw)) return null;
  const pct = Math.max(0, Math.min(100, pctRaw));
  const cap = Math.max(1, config.capacidadeLitros);
  const cons = Math.max(0.5, config.consumoKmPorL);
  const res = Math.max(0, Math.min(cap * 0.4, config.reservaLitros));

  const litrosAtuais = (pct / 100) * cap;
  const kmTotal = litrosAtuais * cons;
  const litrosAteReserva = Math.max(0, litrosAtuais - res);
  const kmAteReserva = litrosAteReserva * cons;
  const litrosReservaDisp = Math.min(litrosAtuais, res);
  const kmNaReserva = litrosReservaDisp * cons;

  return {
    pct,
    litrosAtuais,
    kmTotal,
    kmAteReserva,
    kmNaReserva,
    emReserva: litrosAtuais <= res,
    criticoReserva: litrosAtuais <= Math.max(2, res * 0.4),
  };
}

function polarToCartesian(cx: number, cy: number, r: number, angleDeg: number) {
  const rad = ((angleDeg - 90) * Math.PI) / 180;
  return {
    x: cx + r * Math.cos(rad),
    y: cy + r * Math.sin(rad),
  };
}

function describeArc(
  cx: number,
  cy: number,
  r: number,
  startAngle: number,
  endAngle: number
) {
  const start = polarToCartesian(cx, cy, r, endAngle);
  const end = polarToCartesian(cx, cy, r, startAngle);
  const largeArc = endAngle - startAngle <= 180 ? '0' : '1';
  return `M ${start.x.toFixed(2)} ${start.y.toFixed(2)} A ${r} ${r} 0 ${largeArc} 0 ${end.x.toFixed(2)} ${end.y.toFixed(2)}`;
}

function clamp(v: number, min: number, max: number) {
  return Math.max(min, Math.min(max, v));
}

/* -------------------------------------------------------------------------- */
/*  Need for Speed-inspired Motorsport Speedometer (0–240 km/h)               */
/* -------------------------------------------------------------------------- */

interface SpeedometerGaugeProps {
  value: number | undefined;
  compact?: boolean;
  onChange?: (val: string) => void;
}

export function SpeedometerGauge({ value, compact = false, onChange }: SpeedometerGaugeProps) {
  const maxSpeed = 240;
  const hasVal = value !== undefined && !Number.isNaN(value);
  const speed = hasVal ? clamp(value, 0, maxSpeed) : 0;
  const startAngle = -135;
  const sweep = 270;
  const ratio = speed / maxSpeed;
  const activeAngle = startAngle + ratio * sweep;

  const cx = 130;
  const cy = 128;
  const outerR = 104;
  const trackR = 89;

  const isHighSpeed = hasVal && speed >= 120;
  const isRedZone = hasVal && speed >= 170;

  const majorTicks = [0, 20, 40, 60, 80, 100, 120, 140, 160, 180, 200, 220, 240];
  const minorTicks: number[] = [];
  for (let s = 10; s < maxSpeed; s += 20) minorTicks.push(s);

  const gradId = compact ? 'nfs-speed-grad-c' : 'nfs-speed-grad';

  return (
    <div className="flex flex-col items-center gap-2 w-full">
      <div className={`relative w-full ${compact ? 'max-w-[205px]' : 'max-w-[270px]'} aspect-square`}>
        <svg
          viewBox="0 0 260 245"
          className="w-full h-full overflow-visible select-none"
          role="img"
          aria-label={`Velocímetro: ${hasVal ? `${Math.round(speed)} km/h` : 'sem leitura'}`}
        >
          <defs>
            <linearGradient id={gradId} x1="0%" y1="100%" x2="100%" y2="0%">
              <stop offset="0%" stopColor="#38BDF8" />
              <stop offset="45%" stopColor="#F59E0B" />
              <stop offset="82%" stopColor="#F97316" />
              <stop offset="100%" stopColor="#F43F5E" />
            </linearGradient>
            <radialGradient id={`${gradId}-bg`} cx="50%" cy="48%" r="52%">
              <stop offset="0%" stopColor="#171E2C" />
              <stop offset="72%" stopColor="#0C1018" />
              <stop offset="100%" stopColor="#080B10" />
            </radialGradient>
            <filter id={`${gradId}-glow`} x="-25%" y="-25%" width="150%" height="150%">
              <feGaussianBlur stdDeviation="3.5" result="blur" />
              <feMerge>
                <feMergeNode in="blur" />
                <feMergeNode in="SourceGraphic" />
              </feMerge>
            </filter>
          </defs>

          {/* Outer dial housing */}
          <circle
            cx={cx}
            cy={cy}
            r={outerR + 8}
            fill={`url(#${gradId}-bg)`}
            stroke="#242E40"
            strokeWidth="2"
          />
          <circle
            cx={cx}
            cy={cy}
            r={outerR}
            fill="none"
            stroke="#1C2433"
            strokeWidth="1"
          />

          {/* Base arc track */}
          <path
            d={describeArc(cx, cy, trackR, startAngle, startAngle + sweep)}
            fill="none"
            stroke="#1A2230"
            strokeWidth="13"
            strokeLinecap="butt"
          />

          {/* Danger speed band (180–240) */}
          <path
            d={describeArc(cx, cy, outerR - 3, startAngle + (180 / maxSpeed) * sweep, startAngle + sweep)}
            fill="none"
            stroke="#F43F5E"
            strokeOpacity="0.65"
            strokeWidth="3.5"
          />

          {/* Illuminated active arc */}
          {hasVal && speed > 0 && (
            <path
              d={describeArc(cx, cy, trackR, startAngle, activeAngle)}
              fill="none"
              stroke={`url(#${gradId})`}
              strokeWidth="13"
              strokeLinecap="butt"
              filter={`url(#${gradId}-glow)`}
            />
          )}

          {/* Minor tick marks */}
          {minorTicks.map((s) => {
            const ang = startAngle + (s / maxSpeed) * sweep;
            const p1 = polarToCartesian(cx, cy, outerR - 2, ang);
            const p2 = polarToCartesian(cx, cy, outerR - 8, ang);
            const lit = hasVal && s <= speed;
            return (
              <line
                key={`m-${s}`}
                x1={p1.x}
                y1={p1.y}
                x2={p2.x}
                y2={p2.y}
                stroke={lit ? (s >= 180 ? '#F43F5E' : '#FBBF24') : '#38465E'}
                strokeWidth="1.5"
              />
            );
          })}

          {/* Major tick marks & numerals */}
          {majorTicks.map((s) => {
            const ang = startAngle + (s / maxSpeed) * sweep;
            const p1 = polarToCartesian(cx, cy, outerR - 1, ang);
            const p2 = polarToCartesian(cx, cy, outerR - 12, ang);
            const lbl = polarToCartesian(cx, cy, 70, ang);
            const lit = hasVal && s <= speed;
            return (
              <g key={`M-${s}`}>
                <line
                  x1={p1.x}
                  y1={p1.y}
                  x2={p2.x}
                  y2={p2.y}
                  stroke={lit ? '#F8FAFC' : s >= 180 ? '#F43F5E' : '#64748B'}
                  strokeWidth="2.4"
                />
                {(!compact || s % 40 === 0) && (
                  <text
                    x={lbl.x}
                    y={lbl.y + 4}
                    textAnchor="middle"
                    fill={lit ? '#F8FAFC' : s >= 180 ? '#FB7185' : '#6C788C'}
                    fontSize={compact ? '10' : '11'}
                    fontFamily="IBM Plex Mono, monospace"
                    fontWeight="600"
                  >
                    {s}
                  </text>
                )}
              </g>
            );
          })}

          {/* Needle group rotated smoothly around dial center */}
          <g
            style={{
              transform: `rotate(${activeAngle}deg)`,
              transformOrigin: `${cx}px ${cy}px`,
              transition: 'transform 220ms cubic-bezier(0.16, 1, 0.3, 1)',
            }}
          >
            {/* Needle shadow */}
            <polygon
              points={`${cx - 3.5},${cy + 14} ${cx + 3.5},${cy + 14} ${cx + 1},${cy - 86} ${cx - 1},${cy - 86}`}
              fill="#000000"
              opacity="0.45"
              transform="translate(2,2)"
            />
            {/* Sharp motorsport needle */}
            <polygon
              points={`${cx - 3.2},${cy + 14} ${cx + 3.2},${cy + 14} ${cx + 0.8},${cy - 88} ${cx - 0.8},${cy - 88}`}
              fill={isRedZone ? '#FB7185' : '#F59E0B'}
            />
          </g>

          {/* Center hub cap */}
          <circle cx={cx} cy={cy} r="14" fill="#171E2A" stroke="#334155" strokeWidth="2" />
          <circle cx={cx} cy={cy} r="5" fill={isRedZone ? '#F43F5E' : '#F59E0B'} />

          {/* Digital speed readout inside bottom gap */}
          <text
            x={cx}
            y={cy + 50}
            textAnchor="middle"
            fill={isRedZone ? '#FB7185' : isHighSpeed ? '#FBBF24' : '#F8FAFC'}
            fontSize={compact ? '30' : '38'}
            fontFamily="IBM Plex Mono, monospace"
            fontWeight="700"
          >
            {hasVal ? Math.round(speed) : '--'}
          </text>
          <text
            x={cx}
            y={cy + 67}
            textAnchor="middle"
            fill="#9AA5B8"
            fontSize="11"
            fontFamily="IBM Plex Mono, monospace"
            letterSpacing="1.5"
          >
            KM/H
          </text>
        </svg>
      </div>

      {onChange && (
        <div className="w-full max-w-[240px] flex items-center gap-2 text-[11px] text-[#6C788C]">
          <span>Ajustar</span>
          <input
            type="range"
            min={0}
            max={240}
            step={1}
            value={speed}
            onChange={(e) => onChange(e.target.value)}
            aria-label="Simular ou ajustar velocidade em km/h"
            className="flex-1 accent-amber-500 cursor-pointer"
          />
          <span className="font-mono text-[#E6EBF2] w-12 text-right">
            {hasVal ? `${Math.round(speed)}` : '--'}
          </span>
        </div>
      )}
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/*  Motorsport Tachometer / RPM (0–8000 rpm with Redline)                     */
/* -------------------------------------------------------------------------- */

interface TachometerGaugeProps {
  value: number | undefined;
  compact?: boolean;
  onChange?: (val: string) => void;
}

export function TachometerGauge({ value, compact = false, onChange }: TachometerGaugeProps) {
  const maxRpm = 8000;
  const redline = 6000;
  const hasVal = value !== undefined && !Number.isNaN(value);
  const rpm = hasVal ? clamp(value, 0, maxRpm) : 0;
  const startAngle = -135;
  const sweep = 270;
  const activeAngle = startAngle + (rpm / maxRpm) * sweep;

  const cx = 130;
  const cy = 128;
  const outerR = 104;
  const trackR = 89;
  const inRedline = hasVal && rpm >= redline;
  const gradId = compact ? 'rpm-grad-c' : 'rpm-grad';

  return (
    <div className="flex flex-col items-center gap-2 w-full">
      <div className={`relative w-full ${compact ? 'max-w-[205px]' : 'max-w-[270px]'} aspect-square`}>
        <svg
          viewBox="0 0 260 245"
          className="w-full h-full overflow-visible select-none"
          role="img"
          aria-label={`Conta-giros: ${hasVal ? `${Math.round(rpm)} rpm` : 'sem leitura'}`}
        >
          <defs>
            <linearGradient id={gradId} x1="0%" y1="100%" x2="100%" y2="0%">
              <stop offset="0%" stopColor="#10B981" />
              <stop offset="60%" stopColor="#F59E0B" />
              <stop offset="100%" stopColor="#F43F5E" />
            </linearGradient>
          </defs>

          <circle cx={cx} cy={cy} r={outerR + 8} fill="#0B0F17" stroke="#242E40" strokeWidth="2" />
          <path
            d={describeArc(cx, cy, trackR, startAngle, startAngle + sweep)}
            fill="none"
            stroke="#1A2230"
            strokeWidth="12"
          />
          {/* Redline zone 6000–8000 */}
          <path
            d={describeArc(cx, cy, outerR - 3, startAngle + (redline / maxRpm) * sweep, startAngle + sweep)}
            fill="none"
            stroke="#F43F5E"
            strokeWidth="5"
          />
          {hasVal && rpm > 0 && (
            <path
              d={describeArc(cx, cy, trackR, startAngle, activeAngle)}
              fill="none"
              stroke={`url(#${gradId})`}
              strokeWidth="12"
            />
          )}

          {[0, 1, 2, 3, 4, 5, 6, 7, 8].map((k) => {
            const val = k * 1000;
            const ang = startAngle + (val / maxRpm) * sweep;
            const p1 = polarToCartesian(cx, cy, outerR - 1, ang);
            const p2 = polarToCartesian(cx, cy, outerR - 12, ang);
            const lbl = polarToCartesian(cx, cy, 70, ang);
            const lit = hasVal && val <= rpm;
            return (
              <g key={k}>
                <line
                  x1={p1.x}
                  y1={p1.y}
                  x2={p2.x}
                  y2={p2.y}
                  stroke={val >= redline ? '#F43F5E' : lit ? '#F8FAFC' : '#64748B'}
                  strokeWidth="2.4"
                />
                <text
                  x={lbl.x}
                  y={lbl.y + 4}
                  textAnchor="middle"
                  fill={val >= redline ? '#FB7185' : lit ? '#F8FAFC' : '#6C788C'}
                  fontSize="12"
                  fontFamily="IBM Plex Mono, monospace"
                  fontWeight="600"
                >
                  {k}
                </text>
              </g>
            );
          })}

          <g
            style={{
              transform: `rotate(${activeAngle}deg)`,
              transformOrigin: `${cx}px ${cy}px`,
              transition: 'transform 180ms cubic-bezier(0.16, 1, 0.3, 1)',
            }}
          >
            <polygon
              points={`${cx - 3},${cy + 14} ${cx + 3},${cy + 14} ${cx + 0.8},${cy - 86} ${cx - 0.8},${cy - 86}`}
              fill={inRedline ? '#F43F5E' : '#F59E0B'}
            />
          </g>

          <circle cx={cx} cy={cy} r="13" fill="#171E2A" stroke="#334155" strokeWidth="2" />
          <circle cx={cx} cy={cy} r="4.5" fill={inRedline ? '#F43F5E' : '#F59E0B'} />

          <text
            x={cx}
            y={cy + 50}
            textAnchor="middle"
            fill={inRedline ? '#FB7185' : '#F8FAFC'}
            fontSize={compact ? '26' : '32'}
            fontFamily="IBM Plex Mono, monospace"
            fontWeight="700"
          >
            {hasVal ? Math.round(rpm) : '--'}
          </text>
          <text
            x={cx}
            y={cy + 67}
            textAnchor="middle"
            fill="#9AA5B8"
            fontSize="10"
            fontFamily="IBM Plex Mono, monospace"
          >
            RPM · ×1000
          </text>
        </svg>
      </div>

      {onChange && (
        <div className="w-full max-w-[240px] flex items-center gap-2 text-[11px] text-[#6C788C]">
          <span>Ajustar</span>
          <input
            type="range"
            min={0}
            max={8000}
            step={50}
            value={rpm}
            onChange={(e) => onChange(e.target.value)}
            aria-label="Simular ou ajustar rotação em RPM"
            className="flex-1 accent-amber-500 cursor-pointer"
          />
          <span className="font-mono text-[#E6EBF2] w-12 text-right">
            {hasVal ? Math.round(rpm) : '--'}
          </span>
        </div>
      )}
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/*  Fuel Tank & Autonomy Gauge (with Emergency Reserve Calculation)           */
/* -------------------------------------------------------------------------- */

interface FuelRangeGaugeProps {
  levelPct: number | undefined;
  config: FuelTankConfig;
  compact?: boolean;
  onLevelChange?: (val: string) => void;
}

export function FuelRangeGauge({
  levelPct,
  config,
  compact = false,
  onLevelChange,
}: FuelRangeGaugeProps) {
  const stats = calculateFuelAutonomy(levelPct, config);
  const reservePct = Math.max(0, Math.min(40, (config.reservaLitros / Math.max(1, config.capacidadeLitros)) * 100));
  const segments = compact ? 12 : 20;
  const filledSegments = stats ? Math.round((stats.pct / 100) * segments) : 0;

  return (
    <div className="w-full flex flex-col gap-3">
      {/* Main readout */}
      <div className="flex items-end justify-between gap-3">
        <div>
          <div className="flex items-baseline gap-1.5">
            <span
              className={`font-mono font-bold ${compact ? 'text-3xl' : 'text-4xl'} ${
                stats?.criticoReserva
                  ? 'text-rose-400'
                  : stats?.emReserva
                    ? 'text-amber-400'
                    : 'text-[#E6EBF2]'
              }`}
            >
              {stats ? `${Math.round(stats.pct)}` : '--'}
            </span>
            <span className="font-mono text-sm text-[#9AA5B8]">%</span>
          </div>
          <div className="text-[11px] font-mono text-[#9AA5B8]">
            {stats
              ? `${stats.litrosAtuais.toFixed(1).replace('.', ',')} L de ${config.capacidadeLitros} L`
              : `Tanque de ${config.capacidadeLitros} L`}
          </div>
        </div>

        <div className="text-right">
          <div className="text-[11px] text-[#6C788C]">Autonomia total</div>
          <div
            className={`font-mono font-semibold ${compact ? 'text-xl' : 'text-2xl'} ${
              stats?.criticoReserva
                ? 'text-rose-400'
                : stats?.emReserva
                  ? 'text-amber-400'
                  : 'text-emerald-400'
            }`}
          >
            {stats ? `~${Math.round(stats.kmTotal)} km` : '-- km'}
          </div>
          <div className="text-[11px] text-[#9AA5B8]">
            {stats?.emReserva
              ? 'Já está na reserva!'
              : stats
                ? `${Math.round(stats.kmAteReserva)} km até a reserva`
                : 'Inclui reserva de emergência'}
          </div>
        </div>
      </div>

      {/* Segmented fuel bar with reserve marker */}
      <div className="relative pt-2 pb-4">
        <div className="grid gap-1" style={{ gridTemplateColumns: `repeat(${segments}, minmax(0, 1fr))` }}>
          {Array.from({ length: segments }).map((_, i) => {
            const segPctEnd = ((i + 1) / segments) * 100;
            const isReserveZone = segPctEnd <= reservePct + 0.01;
            const isLit = i < filledSegments;
            let bg = 'bg-[#1A2230]';
            if (isLit) {
              if (stats?.criticoReserva) bg = 'bg-rose-500';
              else if (isReserveZone || stats?.emReserva) bg = 'bg-amber-500';
              else bg = 'bg-emerald-400';
            } else if (isReserveZone) {
              bg = 'bg-rose-950/70';
            }
            return (
              <div
                key={i}
                className={`${compact ? 'h-4' : 'h-6'} transition-colors ${bg}`}
              />
            );
          })}
        </div>

        {/* Reserve threshold tick line */}
        <div
          className="absolute top-0 bottom-2 w-px bg-rose-400"
          style={{ left: `${reservePct}%` }}
          aria-hidden="true"
        />

        {/* Labels E / Reserva / 1/2 / F */}
        <div className="mt-1.5 flex items-center justify-between text-[10px] font-mono text-[#6C788C]">
          <span className="text-rose-400 font-semibold">E · Vazio</span>
          <span className="text-amber-400">
            Reserva ({config.reservaLitros} L)
          </span>
          <span>1/2</span>
          <span className="text-emerald-400 font-semibold">F · Cheio</span>
        </div>
      </div>

      {/* Emergency reserve breakdown */}
      <div className="grid grid-cols-2 gap-2 pt-2 border-t border-[#1F2735] text-[11px]">
        <div>
          <div className="text-[#6C788C]">Antes da reserva</div>
          <div className="font-mono text-sm font-semibold text-[#E6EBF2]">
            {stats ? `${Math.round(stats.kmAteReserva)} km` : '-- km'}
          </div>
        </div>
        <div className="text-right">
          <div className="text-[#6C788C]">Reserva de emergência</div>
          <div className="font-mono text-sm font-semibold text-amber-400">
            {stats
              ? `${Math.round(stats.kmNaReserva)} km (${Math.min(stats.litrosAtuais, config.reservaLitros).toFixed(1).replace('.', ',')} L)`
              : `~${Math.round(config.reservaLitros * config.consumoKmPorL)} km`}
          </div>
        </div>
      </div>

      {onLevelChange && (
        <div className="flex items-center gap-2 text-[11px] text-[#6C788C]">
          <span>Ajustar %</span>
          <input
            type="range"
            min={0}
            max={100}
            step={1}
            value={stats ? Math.round(stats.pct) : 0}
            onChange={(e) => onLevelChange(e.target.value)}
            aria-label="Simular ou ajustar nível do tanque em porcentagem"
            className="flex-1 accent-amber-500 cursor-pointer"
          />
          <span className="font-mono text-[#E6EBF2] w-10 text-right">
            {stats ? `${Math.round(stats.pct)}%` : '--'}
          </span>
        </div>
      )}
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/*  Engine / Fluid Temperature Arc Gauge with Explicit Limits                 */
/* -------------------------------------------------------------------------- */

interface TemperatureArcGaugeProps {
  value: number | undefined;
  minScale?: number;
  maxScale?: number;
  coldLimit?: number;
  idealMin?: number;
  idealMax?: number;
  criticalLimit?: number;
  label?: string;
  compact?: boolean;
  onChange?: (val: string) => void;
}

export function TemperatureArcGauge({
  value,
  minScale = 40,
  maxScale = 130,
  coldLimit = 75,
  idealMin = 85,
  idealMax = 98,
  criticalLimit = 108,
  label = 'Temperatura do motor',
  compact = false,
  onChange,
}: TemperatureArcGaugeProps) {
  const hasVal = value !== undefined && !Number.isNaN(value);
  const clamped = hasVal ? clamp(value, minScale, maxScale) : minScale;
  const startAngle = -125;
  const sweep = 250;
  const toAngle = (t: number) =>
    startAngle + ((clamp(t, minScale, maxScale) - minScale) / (maxScale - minScale)) * sweep;

  const cx = 130;
  const cy = 122;
  const r = 88;
  const activeAngle = toAngle(clamped);

  let statusColor = '#64748B';
  let statusText = 'Sem leitura';
  let detailText = `Ideal: ${idealMin}–${idealMax} °C · Limite crítico: ${criticalLimit} °C`;

  if (hasVal) {
    if (value >= criticalLimit) {
      statusColor = '#F43F5E';
      statusText = 'Superaquecimento';
      detailText = `${Math.round(value - criticalLimit)} °C acima do limite crítico (${criticalLimit} °C)! Pare o carro.`;
    } else if (value > idealMax) {
      statusColor = '#F59E0B';
      statusText = 'Atenção (quente)';
      detailText = `Faltam ${Math.round(criticalLimit - value)} °C para o limite crítico (${criticalLimit} °C).`;
    } else if (value < coldLimit) {
      statusColor = '#38BDF8';
      statusText = 'Motor ainda frio';
      detailText = `Abaixo da faixa ideal (${idealMin}–${idealMax} °C). Evite acelerar forte.`;
    } else {
      statusColor = '#10B981';
      statusText = 'Temperatura ideal';
      detailText = `Folga de ${Math.round(criticalLimit - value)} °C até o limite crítico (${criticalLimit} °C).`;
    }
  }

  return (
    <div className="flex flex-col items-center gap-2 w-full">
      <div className={`relative w-full ${compact ? 'max-w-[200px]' : 'max-w-[255px]'}`}>
        <svg
          viewBox="0 0 260 198"
          className="w-full h-auto overflow-visible select-none"
          role="img"
          aria-label={`${label}: ${hasVal ? `${Math.round(value)} °C` : 'sem leitura'}`}
        >
          {/* Colored thermal zones along arc */}
          <path
            d={describeArc(cx, cy, r, toAngle(minScale), toAngle(coldLimit))}
            fill="none"
            stroke="#38BDF8"
            strokeOpacity="0.4"
            strokeWidth="12"
          />
          <path
            d={describeArc(cx, cy, r, toAngle(coldLimit), toAngle(idealMax))}
            fill="none"
            stroke="#10B981"
            strokeOpacity="0.45"
            strokeWidth="12"
          />
          <path
            d={describeArc(cx, cy, r, toAngle(idealMax), toAngle(criticalLimit))}
            fill="none"
            stroke="#F59E0B"
            strokeOpacity="0.5"
            strokeWidth="12"
          />
          <path
            d={describeArc(cx, cy, r, toAngle(criticalLimit), toAngle(maxScale))}
            fill="none"
            stroke="#F43F5E"
            strokeOpacity="0.65"
            strokeWidth="12"
          />

          {/* Limit tick markers */}
          {[
            { t: minScale, txt: `${minScale}°`, color: '#6C788C' },
            { t: idealMax, txt: `${idealMax}°`, color: '#34D399' },
            { t: criticalLimit, txt: `${criticalLimit}°`, color: '#FB7185' },
            { t: maxScale, txt: `${maxScale}°`, color: '#F43F5E' },
          ].map((m) => {
            const ang = toAngle(m.t);
            const p1 = polarToCartesian(cx, cy, r - 9, ang);
            const p2 = polarToCartesian(cx, cy, r + 9, ang);
            const lbl = polarToCartesian(cx, cy, r + 23, ang);
            return (
              <g key={m.t}>
                <line x1={p1.x} y1={p1.y} x2={p2.x} y2={p2.y} stroke={m.color} strokeWidth="2" />
                <text
                  x={lbl.x}
                  y={lbl.y + 4}
                  textAnchor="middle"
                  fill={m.color}
                  fontSize="10"
                  fontFamily="IBM Plex Mono, monospace"
                  fontWeight="600"
                >
                  {m.txt}
                </text>
              </g>
            );
          })}

          {/* Active needle */}
          {hasVal && (
            <g
              style={{
                transform: `rotate(${activeAngle}deg)`,
                transformOrigin: `${cx}px ${cy}px`,
                transition: 'transform 220ms cubic-bezier(0.16, 1, 0.3, 1)',
              }}
            >
              <polygon
                points={`${cx - 3},${cy + 10} ${cx + 3},${cy + 10} ${cx + 0.8},${cy - 78} ${cx - 0.8},${cy - 78}`}
                fill={statusColor}
              />
            </g>
          )}
          <circle cx={cx} cy={cy} r="10" fill="#171E2A" stroke="#334155" strokeWidth="2" />
          <circle cx={cx} cy={cy} r="3.5" fill={statusColor} />

          {/* Digital temperature readout */}
          <text
            x={cx}
            y={cy + 42}
            textAnchor="middle"
            fill={hasVal ? statusColor : '#6C788C'}
            fontSize={compact ? '26' : '32'}
            fontFamily="IBM Plex Mono, monospace"
            fontWeight="700"
          >
            {hasVal ? `${Math.round(value)}°C` : '--°C'}
          </text>
          <text
            x={cx}
            y={cy + 58}
            textAnchor="middle"
            fill={hasVal ? statusColor : '#6C788C'}
            fontSize="10.5"
            fontFamily="Plus Jakarta Sans, sans-serif"
            fontWeight="600"
          >
            {statusText}
          </text>
        </svg>
      </div>

      {/* Explicit limits strip */}
      <div className="w-full text-[11px] text-center text-[#9AA5B8] leading-relaxed">
        {detailText}
      </div>
      {!compact && (
        <div className="w-full grid grid-cols-3 gap-2 pt-2 border-t border-[#1F2735] text-center text-[10px] font-mono">
          <div>
            <span className="text-sky-400">Frio</span>
            <div className="text-[#CBD5E1]">&lt; {coldLimit}°C</div>
          </div>
          <div>
            <span className="text-emerald-400">Ideal</span>
            <div className="text-[#CBD5E1]">{idealMin}–{idealMax}°C</div>
          </div>
          <div>
            <span className="text-rose-400">Limite</span>
            <div className="text-[#CBD5E1]">≥ {criticalLimit}°C</div>
          </div>
        </div>
      )}

      {onChange && (
        <div className="w-full max-w-[240px] flex items-center gap-2 text-[11px] text-[#6C788C]">
          <span>Ajustar</span>
          <input
            type="range"
            min={minScale}
            max={maxScale}
            step={1}
            value={clamped}
            onChange={(e) => onChange(e.target.value)}
            aria-label={`Simular ou ajustar ${label} em graus Celsius`}
            className="flex-1 accent-amber-500 cursor-pointer"
          />
          <span className="font-mono text-[#E6EBF2] w-11 text-right">
            {hasVal ? `${Math.round(value)}°` : '--'}
          </span>
        </div>
      )}
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/*  Battery Voltage Bar (10V–16V)                                             */
/* -------------------------------------------------------------------------- */

export function BatteryGaugeBar({ value }: { value: number | undefined }) {
  const min = 10;
  const max = 16;
  const hasVal = value !== undefined && !Number.isNaN(value);
  const pct = hasVal ? clamp(((value - min) / (max - min)) * 100, 0, 100) : 0;
  const idealStart = ((12.2 - min) / (max - min)) * 100;
  const idealEnd = ((14.8 - min) / (max - min)) * 100;
  const color = !hasVal
    ? 'bg-[#334155]'
    : value < 11.6 || value > 15.2
      ? 'bg-rose-400'
      : value < 12.2 || value > 14.8
        ? 'bg-amber-400'
        : 'bg-emerald-400';

  return (
    <div className="w-full flex flex-col gap-1.5">
      <div className="relative h-2.5 bg-[#1A2230] w-full overflow-hidden">
        {/* Ideal zone tint */}
        <div
          className="absolute top-0 bottom-0 bg-emerald-500/20 border-x border-emerald-500/40"
          style={{ left: `${idealStart}%`, width: `${idealEnd - idealStart}%` }}
        />
        {hasVal && (
          <div
            className={`absolute top-0 bottom-0 w-1.5 -translate-x-1/2 ${color}`}
            style={{ left: `${pct}%` }}
          />
        )}
      </div>
      <div className="flex justify-between text-[10px] font-mono text-[#6C788C]">
        <span>10 V</span>
        <span className="text-emerald-400">12,2–14,8 V</span>
        <span>16 V</span>
      </div>
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/*  Bipolar Fuel Trim Bar (-25% to +25%)                                      */
/* -------------------------------------------------------------------------- */

export function BipolarTrimBar({ value }: { value: number | undefined }) {
  const hasVal = value !== undefined && !Number.isNaN(value);
  const clamped = hasVal ? clamp(value, -25, 25) : 0;
  const widthPct = (Math.abs(clamped) / 25) * 50;
  const leftPct = clamped >= 0 ? 50 : 50 - widthPct;
  const abs = Math.abs(clamped);
  const color = abs >= 20 ? 'bg-rose-400' : abs > 10 ? 'bg-amber-400' : 'bg-emerald-400';

  return (
    <div className="w-full flex flex-col gap-1.5">
      <div className="relative h-2.5 bg-[#1A2230] w-full">
        {/* Normal -10% to +10% zone */}
        <div className="absolute top-0 bottom-0 left-[30%] w-[40%] bg-emerald-500/15" />
        {/* Center zero line */}
        <div className="absolute top-0 bottom-0 left-1/2 w-px bg-[#4B586E]" />
        {hasVal && widthPct > 0 && (
          <div
            className={`absolute top-0 bottom-0 ${color}`}
            style={{ left: `${leftPct}%`, width: `${widthPct}%` }}
          />
        )}
      </div>
      <div className="flex justify-between text-[10px] font-mono text-[#6C788C]">
        <span>-25% rica</span>
        <span>0%</span>
        <span>+25% pobre</span>
      </div>
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/*  Generic Linear Sensor Bar                                                 */
/* -------------------------------------------------------------------------- */

export function LinearSensorBar({
  sensor,
  value,
}: {
  sensor: ObdSensorDefinition;
  value: number | undefined;
}) {
  const evaluation = evaluateSensorStatus(sensor, value);
  const hasVal = value !== undefined && !Number.isNaN(value);
  const maxRef =
    sensor.maxNormal !== undefined
      ? Math.max(sensor.maxNormal * 1.25, 1)
      : sensor.unit === '%'
        ? 100
        : Math.max(Number(sensor.placeholder) * 2 || 100, 1);
  const minRef = sensor.minNormal !== undefined && sensor.minNormal < 0 ? sensor.minNormal * 1.2 : 0;
  const pct = hasVal ? clamp(((value - minRef) / Math.max(1, maxRef - minRef)) * 100, 0, 100) : 0;

  const barColor =
    evaluation.status === 'critico'
      ? 'bg-rose-400'
      : evaluation.status === 'atencao'
        ? 'bg-amber-400'
        : evaluation.status === 'normal'
          ? 'bg-emerald-400'
          : 'bg-sky-400';

  return (
    <div className="w-full flex flex-col gap-1">
      <div className="h-2 w-full bg-[#1A2230] overflow-hidden">
        {hasVal && (
          <div
            className={`h-full transition-all duration-200 ${barColor}`}
            style={{ width: `${Math.max(2, pct)}%` }}
          />
        )}
      </div>
      <div className="flex justify-between text-[10px] font-mono text-[#6C788C]">
        <span>{minRef}</span>
        <span>{Math.round(maxRef)} {sensor.unit}</span>
      </div>
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/*  Smart Graphic Dispatcher for Custom Window & Catalog                      */
/* -------------------------------------------------------------------------- */

export function SensorGaugeVisual({
  sensor,
  value,
  fuelConfig,
  compact = true,
  onChange,
}: {
  sensor: ObdSensorDefinition;
  value: number | undefined;
  fuelConfig: FuelTankConfig;
  compact?: boolean;
  onChange?: (val: string) => void;
}) {
  const key: keyof ObdPidReadings = sensor.key;

  if (key === 'velocidadeKmh') {
    return <SpeedometerGauge value={value} compact={compact} onChange={onChange} />;
  }
  if (key === 'rpm') {
    return <TachometerGauge value={value} compact={compact} onChange={onChange} />;
  }
  if (key === 'nivelCombustivelPct') {
    return (
      <FuelRangeGauge
        levelPct={value}
        config={fuelConfig}
        compact={compact}
        onLevelChange={onChange}
      />
    );
  }
  if (key === 'tempArrefecimentoC') {
    return (
      <TemperatureArcGauge
        value={value}
        minScale={40}
        maxScale={130}
        coldLimit={75}
        idealMin={85}
        idealMax={98}
        criticalLimit={108}
        label={sensor.nomeDidatico}
        compact={compact}
        onChange={onChange}
      />
    );
  }
  if (key === 'tempOleoMotorC') {
    return (
      <TemperatureArcGauge
        value={value}
        minScale={40}
        maxScale={150}
        coldLimit={65}
        idealMin={85}
        idealMax={115}
        criticalLimit={132}
        label={sensor.nomeDidatico}
        compact={compact}
        onChange={onChange}
      />
    );
  }
  if (key === 'tempCatalisadorB1C') {
    return (
      <TemperatureArcGauge
        value={value}
        minScale={150}
        maxScale={1050}
        coldLimit={300}
        idealMin={350}
        idealMax={700}
        criticalLimit={920}
        label={sensor.nomeDidatico}
        compact={compact}
        onChange={onChange}
      />
    );
  }
  if (key === 'tempAdmissaoC') {
    return (
      <TemperatureArcGauge
        value={value}
        minScale={0}
        maxScale={100}
        coldLimit={10}
        idealMin={15}
        idealMax={60}
        criticalLimit={80}
        label={sensor.nomeDidatico}
        compact={compact}
        onChange={onChange}
      />
    );
  }
  if (key === 'voltagemBateriaV') {
    return <BatteryGaugeBar value={value} />;
  }
  if (key === 'stftPct' || key === 'ltftPct') {
    return <BipolarTrimBar value={value} />;
  }
  return <LinearSensorBar sensor={sensor} value={value} />;
}
