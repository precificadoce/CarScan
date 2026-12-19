export const DTC_COMMON_PTBR: Record<string, string> = {
  P0100: 'Falha no circuito do sensor de fluxo de ar (MAF)',
  P0101: 'Faixa/desempenho fora do padrão no sensor MAF',
  P0106: 'Faixa/desempenho fora do padrão no sensor MAP',
  P0107: 'Sinal baixo no sensor de pressão absoluta (MAP)',
  P0108: 'Sinal alto no sensor de pressão absoluta (MAP)',
  P0113: 'Sinal alto no sensor de temperatura do ar de admissão (IAT)',
  P0115: 'Falha no circuito do sensor de temperatura do líquido de arrefecimento (ECT)',
  P0117: 'Sinal baixo no sensor de temperatura do arrefecimento (ECT)',
  P0118: 'Sinal alto no sensor de temperatura do arrefecimento (ECT)',
  P0120: 'Falha no sensor de posição da borboleta (TPS)',
  P0128: 'Termostato travado aberto — motor abaixo da temperatura ideal',
  P0130: 'Falha no circuito da sonda lambda (Banco 1, Sensor 1)',
  P0133: 'Resposta lenta da sonda lambda (Banco 1, Sensor 1)',
  P0135: 'Falha no aquecedor da sonda lambda (Banco 1, Sensor 1)',
  P0136: 'Falha no circuito da sonda lambda pós-catalisador (Banco 1, Sensor 2)',
  P0141: 'Falha no aquecedor da sonda lambda pós-catalisador (Banco 1, Sensor 2)',
  P0171: 'Mistura muito pobre (Banco 1)',
  P0172: 'Mistura muito rica (Banco 1)',
  P0174: 'Mistura muito pobre (Banco 2)',
  P0175: 'Mistura muito rica (Banco 2)',
  P0201: 'Falha no circuito do bico injetor do cilindro 1',
  P0202: 'Falha no circuito do bico injetor do cilindro 2',
  P0203: 'Falha no circuito do bico injetor do cilindro 3',
  P0204: 'Falha no circuito do bico injetor do cilindro 4',
  P0217: 'Superaquecimento detectado no motor',
  P0234: 'Pressão excessiva do turbocompressor',
  P0299: 'Baixa pressão de sobrealimentação no turbocompressor',
  P0300: 'Falha de ignição aleatória / múltiplos cilindros (misfire)',
  P0301: 'Falha de ignição detectada no cilindro 1',
  P0302: 'Falha de ignição detectada no cilindro 2',
  P0303: 'Falha de ignição detectada no cilindro 3',
  P0304: 'Falha de ignição detectada no cilindro 4',
  P0305: 'Falha de ignição detectada no cilindro 5',
  P0306: 'Falha de ignição detectada no cilindro 6',
  P0325: 'Falha no circuito do sensor de detonação (knock sensor)',
  P0335: 'Falha no circuito do sensor de rotação (CKP)',
  P0340: 'Falha no circuito do sensor de fase do comando (CMP)',
  P0351: 'Falha no circuito primário/secundário da bobina A',
  P0352: 'Falha no circuito primário/secundário da bobina B',
  P0353: 'Falha no circuito primário/secundário da bobina C',
  P0354: 'Falha no circuito primário/secundário da bobina D',
  P0401: 'Fluxo insuficiente na válvula EGR',
  P0420: 'Eficiência do catalisador abaixo do limite (Banco 1)',
  P0430: 'Eficiência do catalisador abaixo do limite (Banco 2)',
  P0441: 'Fluxo incorreto no sistema de purga do cânister (EVAP)',
  P0442: 'Pequeno vazamento detectado no sistema EVAP',
  P0455: 'Grande vazamento detectado no sistema EVAP',
  P0500: 'Falha no sensor de velocidade do veículo (VSS)',
  P0505: 'Falha no sistema de controle de marcha lenta',
  P0507: 'Rotação de marcha lenta acima do esperado',
  P0562: 'Voltagem do sistema elétrico baixa',
  P0563: 'Voltagem do sistema elétrico alta',
  P0606: 'Falha interna do processador da ECU / ECM',
  P0700: 'Solicitação de luz de falha pelo módulo da transmissão',
  P0715: 'Falha no sensor de rotação de entrada da transmissão',
  P0730: 'Relação de marcha incorreta na transmissão automática',
  P0741: 'Desempenho ou travamento do conversor de torque (TCC)',
  // Híbridos, Elétricos (EV / PHEV — ex.: BYD, GWM, Toyota Hybrid)
  P0A0F: 'Motor térmico não deu partida (sistema híbrido)',
  P0A1F: 'Falha no módulo de gerenciamento da bateria de alta tensão (BMS)',
  P0A7F: 'Degradação da bateria de tração de alta tensão',
  P0A80: 'Substituir/avaliar pack da bateria de alta tensão (HV)',
  P0A94: 'Falha de desempenho no conversor DC/DC de alta tensão',
  P0AA6: 'Falha de isolação elétrica no sistema de alta tensão',
  P0AC4: 'Solicitação de luz de anomalia pelo controlador híbrido/EV',
  P0B16: 'Tensão fora de faixa em célula/módulo da bateria de alta tensão',
  P0B24: 'Tensão instável no circuito de alta tensão',
  P0C73: 'Desempenho reduzido da bomba de arrefecimento do inversor/bateria',
  P0D11: 'Falha no circuito do carregador de bordo (OBC)',
  C0035: 'Falha no sensor de velocidade da roda dianteira esquerda (ABS)',
  C0040: 'Falha no sensor de velocidade da roda dianteira direita (ABS)',
  C0045: 'Falha no sensor de velocidade da roda traseira esquerda (ABS)',
  C0050: 'Falha no sensor de velocidade da roda traseira direita (ABS)',
  U0100: 'Perda de comunicação com a ECU do motor (ECM/PCM)',
  U0101: 'Perda de comunicação com o módulo de transmissão (TCM)',
  U0110: 'Perda de comunicação com o módulo de tração elétrica / inversor',
  U0121: 'Perda de comunicação com o módulo do freio ABS',
  U0140: 'Perda de comunicação com o módulo de carroceria (BCM)',
  U0155: 'Perda de comunicação com o painel de instrumentos',
};

export function lookupLocalDtc(code: string): string | undefined {
  return DTC_COMMON_PTBR[code.trim().toUpperCase()];
}

export function isValidDtc(code: string): boolean {
  return /^[PBCU][0-9A-F]{4}$/i.test(code.trim());
}

export function getDtcSystemLabel(code: string): string {
  const first = code.trim().toUpperCase()[0];
  switch (first) {
    case 'P':
      return 'Powertrain (motor / câmbio)';
    case 'B':
      return 'Carroceria (conforto / airbag)';
    case 'C':
      return 'Chassi (ABS / freios / direção)';
    case 'U':
      return 'Rede CAN / comunicação';
    default:
      return 'Sistema eletrônico';
  }
}
