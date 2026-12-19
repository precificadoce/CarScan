import type { VehicleZone } from '../types/diagnostic';
import { ZONE_OPTIONS } from '../lib/formatters';

interface VehicleZoneDiagramProps {
  selectedZone: VehicleZone;
  onSelect: (zone: VehicleZone) => void;
}

export function VehicleZoneDiagram({ selectedZone, onSelect }: VehicleZoneDiagramProps) {
  const isSelected = (zone: VehicleZone) => selectedZone === zone;

  return (
    <div className="flex flex-col gap-5">
      <div className="flex items-center justify-between gap-4 border-b border-[#1F2735] pb-3">
        <div>
          <h3 className="font-display text-base font-semibold text-[#E6EBF2]">
            Origem do ruído ou sintoma
          </h3>
          <p className="text-xs text-[#9AA5B8]">
            Clique na região do veículo ou selecione uma opção abaixo.
          </p>
        </div>
        <button
          type="button"
          onClick={() => onSelect('geral')}
          className={`px-3 py-1.5 text-xs font-medium whitespace-nowrap shrink-0 border transition-colors cursor-pointer ${
            selectedZone === 'geral'
              ? 'border-amber-500 text-amber-400 bg-amber-500/10'
              : 'border-[#2E394C] text-[#9AA5B8] hover:text-[#E6EBF2] hover:border-[#415069]'
          }`}
        >
          Inspeção geral
        </button>
      </div>

      {/* Interactive precision top-down automotive chassis SVG */}
      <div className="bg-[#0D1118] border border-[#1F2735] p-4 flex items-center justify-center">
        <svg
          viewBox="0 0 640 240"
          className="w-full max-w-[600px] h-auto select-none"
          role="img"
          aria-label="Diagrama superior do veículo para seleção da região com problema"
        >
          {/* Subtle calibration grid */}
          <defs>
            <pattern id="chassisGrid" width="32" height="32" patternUnits="userSpaceOnUse">
              <path d="M 32 0 L 0 0 0 32" fill="none" stroke="#18202C" strokeWidth="0.75" />
            </pattern>
          </defs>
          <rect width="640" height="240" fill="url(#chassisGrid)" />

          {/* Center longitudinal axis */}
          <line x1="40" y1="120" x2="600" y2="120" stroke="#1F2735" strokeDasharray="4 4" strokeWidth="1" />

          {/* Front label / Rear label */}
          <text x="58" y="24" fill="#6C788C" fontSize="10" fontFamily="IBM Plex Mono, monospace">
            FRENTE
          </text>
          <text x="536" y="24" fill="#6C788C" fontSize="10" fontFamily="IBM Plex Mono, monospace">
            TRASEIRA
          </text>

          {/* Outer vehicle body silhouette */}
          <path
            d="M 85 68 C 98 48, 130 42, 180 42 L 470 42 C 518 42, 548 52, 560 72 L 566 120 L 560 168 C 548 188, 518 198, 470 198 L 180 198 C 130 198, 98 192, 85 172 L 78 120 Z"
            fill="#11161F"
            stroke="#2E394C"
            strokeWidth="1.5"
          />

          {/* Cabin outline */}
          <path
            d="M 225 56 L 440 56 C 460 56, 472 70, 474 88 L 474 152 C 472 170, 460 184, 440 184 L 225 184 C 210 184, 200 172, 198 156 L 198 84 C 200 68, 210 56, 225 56 Z"
            fill="none"
            stroke="#253042"
            strokeWidth="1"
          />

          {/* 4 Wheels / Brakes hotspots */}
          {[
            { x: 138, y: 28 },
            { x: 138, y: 196 },
            { x: 452, y: 28 },
            { x: 452, y: 196 },
          ].map((w, i) => (
            <g
              key={i}
              onClick={() => onSelect('freios')}
              className="cursor-pointer transition-opacity hover:opacity-100"
            >
              <rect
                x={w.x}
                y={w.y}
                width="60"
                height="16"
                rx="3"
                fill={isSelected('freios') ? 'rgba(245, 158, 11, 0.35)' : '#171E2A'}
                stroke={isSelected('freios') ? '#F59E0B' : '#3B4861'}
                strokeWidth={isSelected('freios') ? 1.8 : 1.2}
              />
            </g>
          ))}

          {/* Zone: Motor */}
          <g onClick={() => onSelect('motor')} className="cursor-pointer group">
            <rect
              x="104"
              y="74"
              width="76"
              height="68"
              rx="3"
              fill={isSelected('motor') ? 'rgba(245, 158, 11, 0.22)' : '#151B26'}
              stroke={isSelected('motor') ? '#F59E0B' : '#38465E'}
              strokeWidth={isSelected('motor') ? 1.8 : 1.2}
            />
            {/* Cylinder marks */}
            {[90, 106, 122].map((cy, idx) => (
              <circle
                key={idx}
                cx="142"
                cy={cy}
                r="5.5"
                fill="none"
                stroke={isSelected('motor') ? '#F59E0B' : '#4C5C78'}
                strokeWidth="1.2"
              />
            ))}
            <text
              x="142"
              y="135"
              textAnchor="middle"
              fill={isSelected('motor') ? '#FBBF24' : '#9AA5B8'}
              fontSize="10"
              fontFamily="IBM Plex Mono, monospace"
            >
              MOTOR
            </text>
          </g>

          {/* Zone: Correias / Polias (front accessory side) */}
          <g onClick={() => onSelect('correias')} className="cursor-pointer">
            <rect
              x="104"
              y="148"
              width="76"
              height="34"
              rx="3"
              fill={isSelected('correias') ? 'rgba(245, 158, 11, 0.22)' : '#151B26'}
              stroke={isSelected('correias') ? '#F59E0B' : '#38465E'}
              strokeWidth={isSelected('correias') ? 1.8 : 1.2}
            />
            <text
              x="142"
              y="169"
              textAnchor="middle"
              fill={isSelected('correias') ? '#FBBF24' : '#9AA5B8'}
              fontSize="9.5"
              fontFamily="IBM Plex Mono, monospace"
            >
              CORREIAS
            </text>
          </g>

          {/* Zone: Direção */}
          <g onClick={() => onSelect('direcao')} className="cursor-pointer">
            <rect
              x="188"
              y="66"
              width="48"
              height="36"
              rx="3"
              fill={isSelected('direcao') ? 'rgba(245, 158, 11, 0.22)' : '#151B26'}
              stroke={isSelected('direcao') ? '#F59E0B' : '#38465E'}
              strokeWidth={isSelected('direcao') ? 1.8 : 1.2}
            />
            <text
              x="212"
              y="88"
              textAnchor="middle"
              fill={isSelected('direcao') ? '#FBBF24' : '#9AA5B8'}
              fontSize="9"
              fontFamily="IBM Plex Mono, monospace"
            >
              DIREÇÃO
            </text>
          </g>

          {/* Zone: Transmissão */}
          <g onClick={() => onSelect('transmissao')} className="cursor-pointer">
            <rect
              x="208"
              y="108"
              width="98"
              height="42"
              rx="3"
              fill={isSelected('transmissao') ? 'rgba(245, 158, 11, 0.22)' : '#151B26'}
              stroke={isSelected('transmissao') ? '#F59E0B' : '#38465E'}
              strokeWidth={isSelected('transmissao') ? 1.8 : 1.2}
            />
            <text
              x="257"
              y="133"
              textAnchor="middle"
              fill={isSelected('transmissao') ? '#FBBF24' : '#9AA5B8'}
              fontSize="9.5"
              fontFamily="IBM Plex Mono, monospace"
            >
              TRANSMISSÃO
            </text>
          </g>

          {/* Zone: Suspensão (front & rear axles) */}
          <g onClick={() => onSelect('suspensao')} className="cursor-pointer">
            <line
              x1="482"
              y1="46"
              x2="482"
              y2="194"
              stroke={isSelected('suspensao') ? '#F59E0B' : '#38465E'}
              strokeWidth={isSelected('suspensao') ? 3 : 2}
            />
            <rect
              x="442"
              y="98"
              width="82"
              height="44"
              rx="3"
              fill={isSelected('suspensao') ? 'rgba(245, 158, 11, 0.22)' : '#151B26'}
              stroke={isSelected('suspensao') ? '#F59E0B' : '#38465E'}
              strokeWidth={isSelected('suspensao') ? 1.8 : 1.2}
            />
            <text
              x="483"
              y="124"
              textAnchor="middle"
              fill={isSelected('suspensao') ? '#FBBF24' : '#9AA5B8'}
              fontSize="9.5"
              fontFamily="IBM Plex Mono, monospace"
            >
              SUSPENSÃO
            </text>
          </g>

          {/* Zone: Escapamento */}
          <g onClick={() => onSelect('escapamento')} className="cursor-pointer">
            <rect
              x="316"
              y="156"
              width="216"
              height="26"
              rx="3"
              fill={isSelected('escapamento') ? 'rgba(245, 158, 11, 0.22)' : '#151B26'}
              stroke={isSelected('escapamento') ? '#F59E0B' : '#38465E'}
              strokeWidth={isSelected('escapamento') ? 1.8 : 1.2}
            />
            <text
              x="424"
              y="173"
              textAnchor="middle"
              fill={isSelected('escapamento') ? '#FBBF24' : '#9AA5B8'}
              fontSize="9.5"
              fontFamily="IBM Plex Mono, monospace"
            >
              ESCAPAMENTO / CATALISADOR
            </text>
          </g>

          {/* Freios label helper */}
          <text
            x="168"
            y="229"
            textAnchor="middle"
            fill={isSelected('freios') ? '#FBBF24' : '#6C788C'}
            fontSize="9"
            fontFamily="IBM Plex Mono, monospace"
            onClick={() => onSelect('freios')}
            className="cursor-pointer"
          >
            FREIOS / RODAS
          </text>
        </svg>
      </div>

      {/* Text button matrix for fast touch/keyboard selection */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
        {ZONE_OPTIONS.map((opt) => {
          const active = selectedZone === opt.id;
          return (
            <button
              key={opt.id}
              type="button"
              onClick={() => onSelect(opt.id)}
              className={`text-left px-3 py-2.5 border transition-colors cursor-pointer min-h-[44px] ${
                active
                  ? 'border-amber-500 bg-amber-500/10 text-[#E6EBF2]'
                  : 'border-[#1F2735] bg-[#11161F] text-[#9AA5B8] hover:border-[#334055] hover:text-[#E6EBF2]'
              }`}
            >
              <div className="text-xs font-semibold leading-tight whitespace-nowrap truncate">
                {opt.label}
              </div>
              <div className="text-[11px] text-[#6C788C] leading-tight mt-0.5 truncate">
                {opt.hint}
              </div>
            </button>
          );
        })}
      </div>
    </div>
  );
}
