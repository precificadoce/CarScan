import type { ObdPidReadings } from '../types/diagnostic';

export type SensorCategory =
  | 'motor'
  | 'temperatura'
  | 'combustivel'
  | 'ar'
  | 'eletrica'
  | 'emissoes'
  | 'uso';

export interface ObdSensorDefinition {
  pid: string; // Hex PID without "01" prefix (e.g. "0C")
  key: keyof ObdPidReadings;
  nomeDidatico: string;
  nomeTecnico: string;
  categoria: SensorCategory;
  unit: string;
  placeholder: string;
  normalRange: string;
  oQueSignifica: string;
  quandoAtencao: string;
  minNormal?: number;
  maxNormal?: number;
}

export const SENSOR_CATEGORY_LABELS: Record<SensorCategory, string> = {
  motor: 'Motor',
  temperatura: 'Temperatura',
  combustivel: 'Combustível',
  ar: 'Ar e admissão',
  eletrica: 'Elétrica',
  emissoes: 'Escapamento',
  uso: 'Uso e histórico',
};

export const OBD_SENSOR_CATALOG: ObdSensorDefinition[] = [
  {
    pid: '0C',
    key: 'rpm',
    nomeDidatico: 'Giros do motor',
    nomeTecnico: 'Rotação (RPM)',
    categoria: 'motor',
    unit: 'rpm',
    placeholder: '820',
    normalRange: '650–950 em lenta',
    oQueSignifica: 'Quantas voltas o motor dá por minuto. Mostra se o carro está trabalhando calmo ou acelerado demais.',
    quandoAtencao: 'Se ficar oscilando ou acima de 1.100 rpm parado com motor quente, pode haver entrada falsa de ar ou sujeira na borboleta.',
    minNormal: 550,
    maxNormal: 4500,
  },
  {
    pid: '05',
    key: 'tempArrefecimentoC',
    nomeDidatico: 'Temperatura da água do motor',
    nomeTecnico: 'Líquido de arrefecimento (ECT)',
    categoria: 'temperatura',
    unit: '°C',
    placeholder: '90',
    normalRange: '85–98 °C',
    oQueSignifica: 'Indica o quanto o motor está quente. É um dos sensores mais importantes para evitar danos graves.',
    quandoAtencao: 'Acima de 103 °C há risco de superaquecimento (pare o carro). Se nunca passar de 75 °C, a válvula termostática pode estar travada aberta.',
    minNormal: 75,
    maxNormal: 103,
  },
  {
    pid: '42',
    key: 'voltagemBateriaV',
    nomeDidatico: 'Energia da bateria e alternador',
    nomeTecnico: 'Tensão do módulo (ECU)',
    categoria: 'eletrica',
    unit: 'V',
    placeholder: '13.8',
    normalRange: '13,4–14,6 V ligado',
    oQueSignifica: 'Mostra se a bateria tem carga e se o alternador está recarregando corretamente enquanto o motor gira.',
    quandoAtencao: 'Abaixo de 12,2 V desligado sugere bateria fraca. Abaixo de 13,0 V ligado (ou acima de 15,0 V) pode indicar problema no alternador ou regulador.',
    minNormal: 12.2,
    maxNormal: 14.8,
  },
  {
    pid: '04',
    key: 'cargaMotorPct',
    nomeDidatico: 'Esforço do motor',
    nomeTecnico: 'Carga calculada do motor',
    categoria: 'motor',
    unit: '%',
    placeholder: '22',
    normalRange: '15–30% em lenta',
    oQueSignifica: 'Mostra o quanto do fôlego do motor está sendo usado naquele momento.',
    quandoAtencao: 'Se estiver acima de 40% com o carro parado e ar desligado, algo pode estar pesando no motor (alternador, compressor, freio preso ou falha de combustão).',
    minNormal: 5,
    maxNormal: 90,
  },
  {
    pid: '11',
    key: 'borboletaPct',
    nomeDidatico: 'Abertura da entrada de ar',
    nomeTecnico: 'Posição da borboleta (TPS)',
    categoria: 'ar',
    unit: '%',
    placeholder: '12',
    normalRange: '8–18% em lenta',
    oQueSignifica: 'A abertura da válvula que deixa o ar entrar no motor quando você pisa no acelerador.',
    quandoAtencao: 'Valores muito altos em marcha lenta ou que não respondem suavemente podem indicar corpo de borboleta sujo ou descalibrado.',
  },
  {
    pid: '49',
    key: 'pedalAceleradorPct',
    nomeDidatico: 'Posição do pedal do acelerador',
    nomeTecnico: 'Sensor do pedal (APP)',
    categoria: 'motor',
    unit: '%',
    placeholder: '15',
    normalRange: '0–100% progressivo',
    oQueSignifica: 'Quanto o motorista está pressionando o pedal do acelerador.',
    quandoAtencao: 'Se não zerar quando você tira o pé ou der saltos bruscos, pode ser defeito no sensor do pedal.',
  },
  {
    pid: '0B',
    key: 'pressaoMapKpa',
    nomeDidatico: 'Vácuo / pressão do ar no motor',
    nomeTecnico: 'Pressão do coletor (MAP)',
    categoria: 'ar',
    unit: 'kPa',
    placeholder: '34',
    normalRange: '28–42 kPa em lenta',
    oQueSignifica: 'Mede a sucção de ar dentro do coletor. Em carros turbo, também mostra quando o turbo enche.',
    quandoAtencao: 'Acima de 48 kPa em marcha lenta pode indicar mangueira solta, entrada falsa de ar ou fora de ponto.',
    minNormal: 20,
    maxNormal: 240,
  },
  {
    pid: '10',
    key: 'fluxoMafGs',
    nomeDidatico: 'Quantidade de ar entrando',
    nomeTecnico: 'Fluxo de massa de ar (MAF)',
    categoria: 'ar',
    unit: 'g/s',
    placeholder: '2.8',
    normalRange: '2,0–4,5 g/s em lenta',
    oQueSignifica: 'Quantos gramas de ar por segundo o motor está respirando. O carro usa isso para calcular quanto combustível injetar.',
    quandoAtencao: 'Leitura travada, muito baixa ou zero com motor ligado indica sensor MAF sujo, com mau contato ou vazamento após o filtro.',
    minNormal: 1.0,
    maxNormal: 180,
  },
  {
    pid: '06',
    key: 'stftPct',
    nomeDidatico: 'Correção rápida do combustível',
    nomeTecnico: 'Ajuste de curto prazo (STFT)',
    categoria: 'combustivel',
    unit: '%',
    placeholder: '1.2',
    normalRange: '-10% a +10%',
    oQueSignifica: 'Mostra se o computador está precisando colocar mais combustível (+) ou tirar combustível (-) neste exato instante.',
    quandoAtencao: 'Positivo alto (+15% ou mais): falta combustível ou entra ar demais. Negativo alto (-15% ou menos): excesso de combustível ou bico vazando.',
    minNormal: -10,
    maxNormal: 10,
  },
  {
    pid: '07',
    key: 'ltftPct',
    nomeDidatico: 'Correção habitual do combustível',
    nomeTecnico: 'Ajuste de longo prazo (LTFT)',
    categoria: 'combustivel',
    unit: '%',
    placeholder: '2.5',
    normalRange: '-10% a +10%',
    oQueSignifica: 'A “memória” de quanto o carro precisou compensar a mistura nos últimos dias (bom para ver desgaste constante).',
    quandoAtencao: 'Fora de -10% a +10% costuma acender a luz da injeção (P0171/P0172). Pode ser combustível ruim, bomba fraca ou entrada de ar.',
    minNormal: -10,
    maxNormal: 10,
  },
  {
    pid: '0F',
    key: 'tempAdmissaoC',
    nomeDidatico: 'Temperatura do ar de entrada',
    nomeTecnico: 'Ar de admissão (IAT)',
    categoria: 'temperatura',
    unit: '°C',
    placeholder: '32',
    normalRange: '15–60 °C',
    oQueSignifica: 'Quão quente está o ar antes de entrar no motor. Ar muito quente tira um pouco de força do carro.',
    quandoAtencao: 'Se mostrar -40 °C ou acima de 80 °C parado em dia fresco, o sensor IAT pode estar desconectado ou com defeito.',
    minNormal: 0,
    maxNormal: 70,
  },
  {
    pid: '5C',
    key: 'tempOleoMotorC',
    nomeDidatico: 'Temperatura do óleo do motor',
    nomeTecnico: 'Óleo do motor (EOT)',
    categoria: 'temperatura',
    unit: '°C',
    placeholder: '96',
    normalRange: '85–115 °C',
    oQueSignifica: 'Mostra se o óleo que lubrifica o motor está na temperatura certa para proteger as peças internas.',
    quandoAtencao: 'Acima de 125 °C em uso normal pode indicar óleo vencido, nível baixo ou problema no trocador de calor.',
    minNormal: 65,
    maxNormal: 125,
  },
  {
    pid: '0E',
    key: 'avancoIgnicaoGraus',
    nomeDidatico: 'Momento da faísca (ponto)',
    nomeTecnico: 'Avanço de ignição',
    categoria: 'motor',
    unit: '°',
    placeholder: '10',
    normalRange: '5°–20° em lenta',
    oQueSignifica: 'Quantos graus antes do topo do pistão a vela solta a faísca para queimar o combustível.',
    quandoAtencao: 'Se ficar atrasando muito (valores negativos em aceleração), pode ser combustível adulterado ou “batida de pino” detectada.',
  },
  {
    pid: '2F',
    key: 'nivelCombustivelPct',
    nomeDidatico: 'Nível do tanque',
    nomeTecnico: 'Nível de combustível',
    categoria: 'combustivel',
    unit: '%',
    placeholder: '54',
    normalRange: '0–100%',
    oQueSignifica: 'Porcentagem de combustível disponível no tanque segundo a boia eletrônica.',
    quandoAtencao: 'Se der saltos rápidos ou não bater com o painel, a boia ou o sensor de nível podem estar gastos.',
  },
  {
    pid: '0A',
    key: 'pressaoCombustivelKpa',
    nomeDidatico: 'Pressão da gasolina/etanol',
    nomeTecnico: 'Pressão de combustível',
    categoria: 'combustivel',
    unit: 'kPa',
    placeholder: '350',
    normalRange: '280–420 kPa (multiponto)',
    oQueSignifica: 'A força com que a bomba empurra o combustível até os bicos injetores.',
    quandoAtencao: 'Pressão baixa causa engasgos, falha ao acelerar e dificuldade na partida.',
  },
  {
    pid: '23',
    key: 'pressaoRailKpa',
    nomeDidatico: 'Pressão da injeção direta',
    nomeTecnico: 'Pressão do rail (FRP)',
    categoria: 'combustivel',
    unit: 'kPa',
    placeholder: '4500',
    normalRange: 'Depende do motor (alta pressão)',
    oQueSignifica: 'Usado em carros turbo/injeção direta e diesel para medir a altíssima pressão da flauta.',
    quandoAtencao: 'Quedas bruscas sob aceleração podem indicar bomba de alta pressão ou sensor do rail falhando.',
  },
  {
    pid: '14',
    key: 'sondaLambdaB1S1V',
    nomeDidatico: 'Sonda lambda (entrada do escape)',
    nomeTecnico: 'Sensor de oxigênio B1S1',
    categoria: 'emissoes',
    unit: 'V',
    placeholder: '0.45',
    normalRange: '0,10–0,90 V oscilando',
    oQueSignifica: 'Mede o oxigênio dos gases assim que saem do motor para saber se a queima está econômica e limpa.',
    quandoAtencao: 'Se ficar travada em um número fixo com motor quente, a sonda pode estar cansada ou queimada.',
    minNormal: 0.05,
    maxNormal: 0.98,
  },
  {
    pid: '15',
    key: 'sondaLambdaB1S2V',
    nomeDidatico: 'Sonda lambda (saída do catalisador)',
    nomeTecnico: 'Sensor de oxigênio B1S2',
    categoria: 'emissoes',
    unit: 'V',
    placeholder: '0.65',
    normalRange: '0,55–0,80 V estável',
    oQueSignifica: 'Confere se o catalisador está realmente filtrando os gases antes de saírem pelo escapamento.',
    quandoAtencao: 'Se ficar oscilando igual à primeira sonda, o catalisador pode estar perdendo eficiência (código P0420).',
    minNormal: 0.1,
    maxNormal: 0.95,
  },
  {
    pid: '3C',
    key: 'tempCatalisadorB1C',
    nomeDidatico: 'Temperatura do catalisador',
    nomeTecnico: 'Catalisador Banco 1',
    categoria: 'emissoes',
    unit: '°C',
    placeholder: '480',
    normalRange: '350–700 °C em uso',
    oQueSignifica: 'O calor da peça que limpa os gases do escapamento.',
    quandoAtencao: 'Acima de 850 °C há risco de entupimento ou excesso de combustível cru queimando no escape.',
    maxNormal: 850,
  },
  {
    pid: '33',
    key: 'pressaoBarometricaKpa',
    nomeDidatico: 'Pressão do ar ambiente (altitude)',
    nomeTecnico: 'Pressão barométrica',
    categoria: 'ar',
    unit: 'kPa',
    placeholder: '98',
    normalRange: '90–103 kPa (varia com altitude)',
    oQueSignifica: 'Ajuda o carro a saber se está no nível do mar ou na serra para ajustar a queima.',
    quandoAtencao: 'No nível do mar deve ficar perto de 101 kPa; valores muito diferentes indicam sensor descalibrado.',
  },
  {
    pid: '0D',
    key: 'velocidadeKmh',
    nomeDidatico: 'Velocidade do carro',
    nomeTecnico: 'Velocidade do veículo (VSS)',
    categoria: 'uso',
    unit: 'km/h',
    placeholder: '0',
    normalRange: '0 parado',
    oQueSignifica: 'A velocidade real que a central eletrônica está enxergando pelas rodas ou câmbio.',
    quandoAtencao: 'Se marcar velocidade com o carro parado ou zero andando, o sensor de velocidade pode estar com falha.',
  },
  {
    pid: 'A6',
    key: 'odometroKm',
    nomeDidatico: 'Quilometragem total (odômetro)',
    nomeTecnico: 'Odômetro via OBD-II',
    categoria: 'uso',
    unit: 'km',
    placeholder: '85000',
    normalRange: 'Igual ao painel',
    oQueSignifica: 'Total de quilômetros rodados registrados pela central (disponível nos carros mais recentes).',
    quandoAtencao: 'Se divergir muito do painel em um carro seminovo, vale investigar histórico de troca de painel ou adulteração.',
  },
  {
    pid: '21',
    key: 'distanciaComLuzKm',
    nomeDidatico: 'Rodado com luz da injeção acesa',
    nomeTecnico: 'Distância com MIL ativa',
    categoria: 'uso',
    unit: 'km',
    placeholder: '0',
    normalRange: '0 km ideal',
    oQueSignifica: 'Quantos quilômetros o carro andou desde que a luz de falha acendeu no painel.',
    quandoAtencao: 'Ajuda a entender se o problema é recente ou se já vem se arrastando há muito tempo.',
  },
  {
    pid: '31',
    key: 'distanciaDesdeLimpezaKm',
    nomeDidatico: 'Rodado desde que apagaram falhas',
    nomeTecnico: 'Distância pós-reset de DTC',
    categoria: 'uso',
    unit: 'km',
    placeholder: '1200',
    normalRange: 'Acima de 100 km confirma leitura',
    oQueSignifica: 'Mostra há quantos km ninguém apaga a memória de erros da central.',
    quandoAtencao: 'Muito útil ao comprar carro usado: se estiver em 0–50 km, alguém acabou de apagar os erros recentemente.',
  },
  {
    pid: '1F',
    key: 'tempoLigadoSeg',
    nomeDidatico: 'Tempo com motor ligado',
    nomeTecnico: 'Tempo desde a partida',
    categoria: 'uso',
    unit: 's',
    placeholder: '320',
    normalRange: 'Conta a partir de 0 s',
    oQueSignifica: 'Há quantos segundos o motor está funcionando desde a última vez que você deu partida.',
    quandoAtencao: 'Ajuda a saber se o motor já está na fase quente ou ainda em partida a frio na hora da análise.',
  },
];

export type SensorStatusLevel = 'normal' | 'atencao' | 'critico' | 'sem_referencia';

export interface SensorEvaluation {
  status: SensorStatusLevel;
  glyph: string;
  label: string;
  motivo: string;
  textClass: string;
  borderClass: string;
}

const CRITICAL_THRESHOLDS: Partial<Record<keyof ObdPidReadings, { min?: number; max?: number }>> = {
  tempArrefecimentoC: { max: 108 },
  voltagemBateriaV: { min: 11.6, max: 15.2 },
  tempOleoMotorC: { max: 132 },
  tempCatalisadorB1C: { max: 920 },
  stftPct: { min: -20, max: 20 },
  ltftPct: { min: -20, max: 20 },
  rpm: { max: 6000 },
};

export function evaluateSensorStatus(
  sensor: ObdSensorDefinition,
  value: number | undefined | null
): SensorEvaluation {
  if (value === undefined || value === null || Number.isNaN(value)) {
    return {
      status: 'sem_referencia',
      glyph: '○',
      label: 'Sem leitura',
      motivo: 'Conecte o OBD-II ou informe um valor para avaliar.',
      textClass: 'text-[#6C788C]',
      borderClass: 'border-[#1F2735]',
    };
  }

  const critical = CRITICAL_THRESHOLDS[sensor.key];
  const isCriticalLow = critical?.min !== undefined && value < critical.min;
  const isCriticalHigh = critical?.max !== undefined && value > critical.max;

  if (isCriticalLow || isCriticalHigh) {
    return {
      status: 'critico',
      glyph: '▲',
      label: 'Crítico',
      motivo: isCriticalHigh
        ? `Valor muito acima do limite seguro (${sensor.normalRange}). ${sensor.quandoAtencao}`
        : `Valor muito abaixo do limite seguro (${sensor.normalRange}). ${sensor.quandoAtencao}`,
      textClass: 'text-rose-400',
      borderClass: 'border-rose-500/50',
    };
  }

  const isLow = sensor.minNormal !== undefined && value < sensor.minNormal;
  const isHigh = sensor.maxNormal !== undefined && value > sensor.maxNormal;

  if (isLow || isHigh) {
    return {
      status: 'atencao',
      glyph: '▲',
      label: 'Atenção',
      motivo: isHigh
        ? `Acima da faixa esperada (${sensor.normalRange}). ${sensor.quandoAtencao}`
        : `Abaixo da faixa esperada (${sensor.normalRange}). ${sensor.quandoAtencao}`,
      textClass: 'text-amber-400',
      borderClass: 'border-amber-500/50',
    };
  }

  if (sensor.minNormal === undefined && sensor.maxNormal === undefined) {
    return {
      status: 'sem_referencia',
      glyph: '●',
      label: 'Informativo',
      motivo: `Leitura informativa. Referência: ${sensor.normalRange}.`,
      textClass: 'text-[#9AA5B8]',
      borderClass: 'border-[#2E394C]',
    };
  }

  return {
    status: 'normal',
    glyph: '●',
    label: 'Normal',
    motivo: `Dentro da faixa ideal (${sensor.normalRange}).`,
    textClass: 'text-emerald-400',
    borderClass: 'border-[#1F2735]',
  };
}

export interface SensorWindowPreset {
  id: string;
  label: string;
  keys: Array<keyof ObdPidReadings>;
}

export const CUSTOM_WINDOW_PRESETS: SensorWindowPreset[] = [
  {
    id: 'essenciais',
    label: 'Essenciais do motor',
    keys: [
      'rpm',
      'tempArrefecimentoC',
      'voltagemBateriaV',
      'velocidadeKmh',
      'cargaMotorPct',
      'stftPct',
    ],
  },
  {
    id: 'consumo',
    label: 'Consumo e mistura',
    keys: [
      'stftPct',
      'ltftPct',
      'sondaLambdaB1S1V',
      'sondaLambdaB1S2V',
      'fluxoMafGs',
      'nivelCombustivelPct',
    ],
  },
  {
    id: 'temperatura',
    label: 'Saúde e temperatura',
    keys: [
      'tempArrefecimentoC',
      'tempOleoMotorC',
      'tempAdmissaoC',
      'tempCatalisadorB1C',
      'voltagemBateriaV',
    ],
  },
  {
    id: 'compra',
    label: 'Vistoria (carro usado)',
    keys: [
      'odometroKm',
      'distanciaDesdeLimpezaKm',
      'distanciaComLuzKm',
      'tempArrefecimentoC',
      'voltagemBateriaV',
      'ltftPct',
    ],
  },
];

export const DEFAULT_CUSTOM_SENSOR_KEYS: Array<keyof ObdPidReadings> =
  CUSTOM_WINDOW_PRESETS[0].keys;

