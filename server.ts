import 'dotenv/config';
import express, { Request, Response } from 'express';
import path from 'path';
import { GoogleGenAI } from '@google/genai';

const PORT = Number(process.env.PORT) || 3000;
const app = express();

app.use(express.json({ limit: '25mb' }));

const ALLOWED_AUDIO_MIMES = new Set([
  'audio/webm',
  'audio/mp4',
  'audio/m4a',
  'audio/x-m4a',
  'audio/mpeg',
  'audio/mp3',
  'audio/wav',
  'audio/x-wav',
  'audio/wave',
  'audio/ogg',
  'audio/aac',
  'audio/flac',
]);

function normalizeAudioMime(rawMime?: string): string | null {
  if (!rawMime || typeof rawMime !== 'string') return null;
  const base = rawMime.split(';')[0].trim().toLowerCase();
  if (ALLOWED_AUDIO_MIMES.has(base)) {
    if (base === 'audio/m4a' || base === 'audio/x-m4a') return 'audio/mp4';
    if (base === 'audio/x-wav' || base === 'audio/wave') return 'audio/wav';
    if (base === 'audio/mp3') return 'audio/mpeg';
    return base;
  }
  return null;
}

function getGeminiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw Object.assign(
      new Error('Chave GEMINI_API_KEY não configurada no ambiente do servidor.'),
      { status: 500 }
    );
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
  });
}

function mapGeminiError(err: unknown): { status: number; message: string } {
  const e = err as { status?: number; message?: string; code?: number };
  const msg = e?.message || 'Erro desconhecido ao consultar o serviço de diagnóstico.';
  const status = typeof e?.status === 'number' ? e.status : 500;

  if (status === 403 || msg.includes('PERMISSION_DENIED') || msg.includes('API_KEY_INVALID')) {
    return {
      status: 403,
      message: 'Acesso negado pela API. Verifique a chave configurada em Settings > Secrets.',
    };
  }
  if (status === 429 || msg.includes('RESOURCE_EXHAUSTED')) {
    return {
      status: 429,
      message: 'Limite de requisições atingido temporariamente. Aguarde alguns instantes e tente novamente.',
    };
  }
  if (status === 400) {
    return {
      status: 400,
      message: 'Formato de áudio ou dados enviados inválidos para análise.',
    };
  }
  return { status: status >= 400 && status < 600 ? status : 500, message: msg };
}

const diagnosticReportSchema = {
  type: 'object',
  properties: {
    resumoExecutivo: { type: 'string' },
    gravidadeGeral: { type: 'string', enum: ['baixa', 'media', 'alta', 'critica'] },
    podeDirigir: { type: 'boolean' },
    orientacaoSeguranca: { type: 'string' },
    confiancaAnalise: { type: 'string', enum: ['alta', 'media', 'baixa'] },
    justificativaConfianca: { type: 'string' },
    diagnosticoPrincipal: {
      type: 'object',
      properties: {
        titulo: { type: 'string' },
        sistemaAfetado: { type: 'string' },
        explicacaoTecnica: { type: 'string' },
        correlacaoAudioObd: { type: 'string' },
      },
      required: ['titulo', 'sistemaAfetado', 'explicacaoTecnica', 'correlacaoAudioObd'],
    },
    assinaturaAcustica: {
      type: 'object',
      properties: {
        perfilSonoro: { type: 'string' },
        faixaFrequenciaRelevante: { type: 'string' },
        observacoes: { type: 'string' },
      },
      required: ['perfilSonoro', 'faixaFrequenciaRelevante', 'observacoes'],
    },
    problemasIdentificados: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          nome: { type: 'string' },
          sistema: { type: 'string' },
          probabilidade: { type: 'string', enum: ['alta', 'media', 'baixa'] },
          gravidade: { type: 'string', enum: ['baixa', 'media', 'alta', 'critica'] },
          evidencias: { type: 'array', items: { type: 'string' } },
          pecasEnvolvidas: { type: 'array', items: { type: 'string' } },
          explicacao: { type: 'string' },
        },
        required: ['nome', 'sistema', 'probabilidade', 'gravidade', 'evidencias', 'pecasEnvolvidas', 'explicacao'],
      },
    },
    codigosObdAnalisados: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          codigo: { type: 'string' },
          titulo: { type: 'string' },
          descricao: { type: 'string' },
          causasProvaveis: { type: 'array', items: { type: 'string' } },
          relacaoComSom: { type: 'string' },
        },
        required: ['codigo', 'titulo', 'descricao', 'causasProvaveis', 'relacaoComSom'],
      },
    },
    estimativaCusto: {
      type: 'object',
      properties: {
        moeda: { type: 'string', enum: ['BRL'] },
        pecasMin: { type: 'number' },
        pecasMax: { type: 'number' },
        maoDeObraMin: { type: 'number' },
        maoDeObraMax: { type: 'number' },
        totalMin: { type: 'number' },
        totalMax: { type: 'number' },
        tempoEstimadoHoras: { type: 'string' },
        observacoes: { type: 'string' },
      },
      required: [
        'moeda',
        'pecasMin',
        'pecasMax',
        'maoDeObraMin',
        'maoDeObraMax',
        'totalMin',
        'totalMax',
        'tempoEstimadoHoras',
        'observacoes',
      ],
    },
    planoDeSolucao: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          ordem: { type: 'number' },
          titulo: { type: 'string' },
          descricao: { type: 'string' },
          complexidade: { type: 'string', enum: ['simples', 'intermediaria', 'especializada'] },
          podeFazerEmCasa: { type: 'boolean' },
        },
        required: ['ordem', 'titulo', 'descricao', 'complexidade', 'podeFazerEmCasa'],
      },
    },
    testesConfirmacao: { type: 'array', items: { type: 'string' } },
    perguntasParaOficina: { type: 'array', items: { type: 'string' } },
  },
  required: [
    'resumoExecutivo',
    'gravidadeGeral',
    'podeDirigir',
    'orientacaoSeguranca',
    'confiancaAnalise',
    'justificativaConfianca',
    'diagnosticoPrincipal',
    'assinaturaAcustica',
    'problemasIdentificados',
    'codigosObdAnalisados',
    'estimativaCusto',
    'planoDeSolucao',
    'testesConfirmacao',
    'perguntasParaOficina',
  ],
};

const dtcLookupSchema = {
  type: 'object',
  properties: {
    codigo: { type: 'string' },
    sistema: { type: 'string' },
    titulo: { type: 'string' },
    descricao: { type: 'string' },
    gravidade: { type: 'string', enum: ['baixa', 'media', 'alta', 'critica'] },
    podeDirigir: { type: 'boolean' },
    causasComuns: { type: 'array', items: { type: 'string' } },
    planoSolucao: { type: 'array', items: { type: 'string' } },
    custoEstimadoMin: { type: 'number' },
    custoEstimadoMax: { type: 'number' },
    verificacaoInicial: { type: 'string' },
  },
  required: [
    'codigo',
    'sistema',
    'titulo',
    'descricao',
    'gravidade',
    'podeDirigir',
    'causasComuns',
    'planoSolucao',
    'custoEstimadoMin',
    'custoEstimadoMax',
    'verificacaoInicial',
  ],
};

const vinDecodeSchema = {
  type: 'object',
  properties: {
    marca: { type: 'string' },
    modelo: { type: 'string' },
    ano: { type: 'string' },
    motorizacao: { type: 'string' },
    combustivel: {
      type: 'string',
      enum: ['flex', 'gasolina', 'etanol', 'diesel', 'hibrido', 'eletrico'],
    },
    regiaoFabricacao: { type: 'string' },
    confianca: { type: 'string', enum: ['alta', 'media', 'baixa'] },
    observacao: { type: 'string' },
  },
  required: [
    'marca',
    'modelo',
    'ano',
    'motorizacao',
    'combustivel',
    'regiaoFabricacao',
    'confianca',
    'observacao',
  ],
};

const ZONE_LABELS: Record<string, string> = {
  geral: 'Inspeção geral do veículo',
  motor: 'Motor (bloco, cabeçote, válvulas, tuchos, ignição, injeção)',
  correias: 'Correias, polias, tensor, alternador e bomba d’água',
  freios: 'Sistema de freios (pastilhas, discos, pinças, fluido, ABS)',
  suspensao: 'Suspensão, amortecedores, bandejas, bieletas, coxins e rolamentos',
  escapamento: 'Sistema de escapamento, catalisador e coletores',
  transmissao: 'Câmbio/transmissão, embreagem, volante bimassa e homocinética',
  direcao: 'Direção hidráulica/elétrica, caixa, terminais e bomba',
};

const CONDITION_LABELS: Record<string, string> = {
  marcha_lenta: 'Marcha lenta',
  partida_frio: 'Partida a frio',
  aceleracao: 'Durante aceleração',
  desaceleracao: 'Ao tirar o pé / desacelerar',
  frenagem: 'Durante frenagem',
  curva: 'Em curvas',
  piso_irregular: 'Em piso irregular / lombadas',
  ar_condicionado: 'Com ar-condicionado ligado',
};

app.post('/api/diagnose', async (req: Request, res: Response) => {
  try {
    const body = req.body ?? {};
    const {
      vehicle,
      zone = 'geral',
      conditions = [],
      symptomsText = '',
      audioBase64,
      audioMimeType,
      acousticMetrics,
      obdCodes = [],
      obdPids = {},
    } = body;

    const hasAudio = typeof audioBase64 === 'string' && audioBase64.length > 64;
    const hasObdCodes = Array.isArray(obdCodes) && obdCodes.length > 0;
    const hasObdPids = obdPids && typeof obdPids === 'object' && Object.values(obdPids).some((v) => v !== undefined && v !== null && v !== '');
    const hasSymptoms = typeof symptomsText === 'string' && symptomsText.trim().length > 0;

    if (!hasAudio && !hasObdCodes && !hasObdPids && !hasSymptoms) {
      return res.status(400).json({
        error: 'Envie pelo menos uma gravação de áudio, um código OBD-II, leituras de sensores ou uma descrição do sintoma.',
      });
    }

    const ai = getGeminiClient();
    const safeVehicle = vehicle && typeof vehicle === 'object' ? vehicle : {};
    const safeConditions = Array.isArray(conditions)
      ? conditions.map((c: string) => CONDITION_LABELS[c] || c).join(', ')
      : '';

    const safeCodes = Array.isArray(obdCodes)
      ? obdCodes
          .slice(0, 25)
          .map((item: { code?: string; status?: string; description?: string }) => {
            const code = String(item?.code || '').trim().toUpperCase().slice(0, 8);
            const status = String(item?.status || 'manual').slice(0, 20);
            const desc = item?.description ? ` (${String(item.description).slice(0, 120)})` : '';
            return `- ${code} [${status}]${desc}`;
          })
          .join('\n')
      : '';

    const pidEntries = hasObdPids
      ? Object.entries(obdPids)
          .filter(([, value]) => value !== undefined && value !== null && value !== '')
          .map(([k, v]) => `- ${k}: ${String(v).slice(0, 32)}`)
          .join('\n')
      : '';

    const metricsSummary = acousticMetrics && typeof acousticMetrics === 'object'
      ? [
          `Duração: ${Number(acousticMetrics.duracaoSegundos || 0).toFixed(1)} s`,
          `Frequência dominante (pico): ${Math.round(Number(acousticMetrics.picoFrequenciaHz || 0))} Hz`,
          `Nível RMS médio: ${Number(acousticMetrics.rmsDb || 0).toFixed(1)} dBFS`,
          `Pico de amplitude: ${Number(acousticMetrics.picoDb || 0).toFixed(1)} dBFS`,
          `Fator de crista (transientes/batidas): ${Number(acousticMetrics.fatorCrista || 0).toFixed(2)}`,
          `Energia por faixa: Graves (20–250 Hz) ${Number(acousticMetrics.energiaGravePct || 0).toFixed(0)}%, Médios (250–2000 Hz) ${Number(acousticMetrics.energiaMediaPct || 0).toFixed(0)}%, Agudos (2–12 kHz) ${Number(acousticMetrics.energiaAgudaPct || 0).toFixed(0)}%`,
          `Transientes/impactos por segundo: ${Number(acousticMetrics.transientesPorSegundo || 0).toFixed(1)}/s`,
        ].join('\n')
      : '';

    const promptSections = [
      'Realize um diagnóstico automotivo técnico completo em português do Brasil (pt-BR), usando preços realistas do mercado brasileiro (em Reais, BRL) para peças e mão de obra de oficina independente.',
      '',
      'DADOS DO VEÍCULO:',
      `- Marca/Modelo: ${String(safeVehicle.marca || 'Não informado').slice(0, 60)} ${String(safeVehicle.modelo || '').slice(0, 60)}`.trim(),
      `- Ano: ${String(safeVehicle.ano || 'Não informado').slice(0, 12)}`,
      `- Motorização: ${String(safeVehicle.motorizacao || 'Não informada').slice(0, 40)}`,
      `- Quilometragem: ${String(safeVehicle.quilometragem || 'Não informada').slice(0, 20)} km`,
      `- Combustível: ${String(safeVehicle.combustivel || 'flex').slice(0, 20)}`,
      '',
      `REGIÃO FOCO DA INSPEÇÃO: ${ZONE_LABELS[zone] || ZONE_LABELS.geral}`,
      `CONDIÇÕES EM QUE O PROBLEMA OCORRE: ${safeConditions || 'Não especificadas'}`,
      `RELATO DO MOTORISTA: ${String(symptomsText || 'Sem relato adicional.').slice(0, 1500)}`,
    ];

    if (hasAudio) {
      promptSections.push(
        '',
        'ÁUDIO ANEXADO: Analise cuidadosamente o áudio real capturado (ritmo, batidas metálicas, chiado de correia, sopro de escape, assobio, falha de cilindro/misfire, zumbido de rolamento, estalos, variação de frequência com RPM, ruído de fundo).',
        'Seja honesto na confiança se o áudio tiver muito ruído ambiente, vento ou volume baixo.'
      );
    }

    if (metricsSummary) {
      promptSections.push('', 'MÉTRICAS ACÚSTICAS (FFT / WEB AUDIO):', metricsSummary);
    }

    if (safeCodes) {
      promptSections.push('', 'CÓDIGOS DE FALHA OBD-II (DTC):', safeCodes);
    }

    if (pidEntries) {
      promptSections.push('', 'LEITURAS OBD-II EM TEMPO REAL (PIDs):', pidEntries);
    }

    promptSections.push(
      '',
      'REGRAS DE RESPOSTA:',
      '- Responda exclusivamente no JSON estruturado solicitado.',
      '- Correlacione diretamente os achados do som com os códigos OBD-II e PIDs quando ambos estiverem presentes.',
      '- Se não houver códigos OBD-II, deixe `codigosObdAnalisados` como array vazio [].',
      '- Se não houver áudio enviado, explique na `assinaturaAcustica` que a análise foi feita sem áudio e indique qual padrão sonoro observar.',
      '- Garanta coerência matemática nos custos: totalMin = pecasMin + maoDeObraMin e totalMax = pecasMax + maoDeObraMax.',
      '- Seja objetivo, técnico, acessível ao proprietário e prático para levar a uma oficina mecânica.',
      '- Nunca invente leituras OBD ou códigos que não foram enviados.'
    );

    const inputBlocks: Array<
      | { type: 'text'; text: string }
      | { type: 'audio'; mime_type: string; data: string }
    > = [];

    if (hasAudio) {
      const normalizedMime = normalizeAudioMime(audioMimeType);
      if (!normalizedMime) {
        return res.status(400).json({
          error: `Formato de áudio não suportado (${String(audioMimeType)}). Use WAV, MP3, M4A, OGG ou WebM.`,
        });
      }
      const cleanBase64 = audioBase64.includes(',') ? audioBase64.split(',')[1] : audioBase64;
      inputBlocks.push({
        type: 'audio',
        mime_type: normalizedMime,
        data: cleanBase64,
      });
    }

    inputBlocks.push({
      type: 'text',
      text: promptSections.join('\n'),
    });

    const interaction = await ai.interactions.create({
      model: 'gemini-helium',
      system_instruction:
        'Você é um engenheiro automotivo sênior e especialista em diagnóstico acústico de motores, suspensão, freios, transmissão, escapamento e análise eletrônica OBD-II no mercado brasileiro. Você é rigoroso, honesto quanto ao nível de incerteza e prioriza a segurança do condutor.',
      input: inputBlocks,
      store: false,
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema: diagnosticReportSchema,
      },
    });

    const rawText = interaction.output_text?.trim();
    if (!rawText) {
      return res.status(502).json({
        error: 'O serviço não retornou um relatório estruturado. Tente gravar um trecho mais nítido ou detalhar o sintoma.',
      });
    }

    const report = JSON.parse(rawText);
    return res.json({ report });
  } catch (err) {
    const mapped = mapGeminiError(err);
    return res.status(mapped.status).json({ error: mapped.message });
  }
});

app.post('/api/obd-lookup', async (req: Request, res: Response) => {
  try {
    const rawCode = String(req.body?.code || '').trim().toUpperCase();
    const vehicle = req.body?.vehicle;

    if (!/^[PBCU][0-9A-F]{4}$/.test(rawCode)) {
      return res.status(400).json({
        error: 'Código DTC inválido. Use o padrão OBD-II, ex: P0301, P0171, P0420, C0035 ou U0100.',
      });
    }

    const ai = getGeminiClient();
    const vehicleLine =
      vehicle && (vehicle.marca || vehicle.modelo)
        ? `Veículo de referência: ${vehicle.marca || ''} ${vehicle.modelo || ''} ${vehicle.ano || ''} ${vehicle.motorizacao || ''}.`
        : 'Considere carros de passeio vendidos no Brasil.';

    const interaction = await ai.interactions.create({
      model: 'gemini-helium',
      system_instruction:
        'Você é um técnico especialista em injeção eletrônica, veículos híbridos/elétricos (EV/PHEV como BYD e GWM) e diagnóstico OBD-II no Brasil. Responda sempre em português claro e direto com possíveis soluções práticas e estimativas realistas em reais (BRL).',
      input: `Decodifique o código de falha OBD-II ${rawCode}. ${vehicleLine} Inclua causas comuns e passos objetivos em planoSolucao.`,
      store: false,
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema: dtcLookupSchema,
      },
    });

    const rawText = interaction.output_text?.trim();
    if (!rawText) {
      return res.status(502).json({ error: 'Não foi possível decodificar o código informado.' });
    }

    const data = JSON.parse(rawText);
    return res.json({ result: data });
  } catch (err) {
    const mapped = mapGeminiError(err);
    return res.status(mapped.status).json({ error: mapped.message });
  }
});

app.post('/api/decode-vin', async (req: Request, res: Response) => {
  try {
    const rawVin = String(req.body?.vin || '').trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
    const localHint = req.body?.localHint && typeof req.body.localHint === 'object' ? req.body.localHint : {};

    if (!/^[A-HJ-NPR-Z0-9]{17}$/.test(rawVin)) {
      return res.status(400).json({
        error: 'Número de chassi (VIN) inválido. Informe exatamente 17 caracteres alfanuméricos (sem I, O ou Q).',
      });
    }

    // Best-effort real lookup via public NHTSA vPIC database
    let nhtsaInfo: Record<string, string> | null = null;
    try {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 4500);
      const vpicRes = await fetch(
        `https://vpic.nhtsa.dot.gov/api/vehicles/decodevinvaluesextended/${encodeURIComponent(rawVin)}?format=json`,
        { signal: controller.signal }
      );
      clearTimeout(timeout);
      if (vpicRes.ok) {
        const json = (await vpicRes.json()) as { Results?: Array<Record<string, string>> };
        const row = json?.Results?.[0];
        if (row && (row.Make || row.Model || row.ModelYear)) {
          nhtsaInfo = {
            Make: row.Make || '',
            Model: row.Model || '',
            ModelYear: row.ModelYear || '',
            DisplacementL: row.DisplacementL || '',
            FuelTypePrimary: row.FuelTypePrimary || '',
            FuelTypeSecondary: row.FuelTypeSecondary || '',
            ElectrificationLevel: row.ElectrificationLevel || '',
            PlantCountry: row.PlantCountry || '',
            Series: row.Series || '',
          };
        }
      }
    } catch {
      // NHTSA lookup unavailable or timed out; continue with WMI + AI analysis
    }

    const hasNhtsaMatch = Boolean(nhtsaInfo && (nhtsaInfo.Make || nhtsaInfo.Model));
    const ai = getGeminiClient();

    const prompt = [
      `Decodifique o número de chassi (VIN) de 17 caracteres: ${rawVin}`,
      `WMI (3 primeiros caracteres): ${rawVin.slice(0, 3)}`,
      `VDS (posições 4–9): ${rawVin.slice(3, 9)}`,
      `Ano (10ª posição): ${rawVin[9]}`,
      `Dicas locais ISO 3779: marca=${String(localHint.marca || 'não identificada')}, ano=${String(localHint.ano || 'não identificado')}, região=${String(localHint.regiao || 'não identificada')}`,
      hasNhtsaMatch
        ? `Dados oficiais retornados pela base NHTSA vPIC: ${JSON.stringify(nhtsaInfo)}`
        : 'Base NHTSA vPIC não retornou correspondência (comum para carros fabricados exclusivamente no Brasil/Mercosul ou modelos chineses/europeus como BYD, GWM, Fiat, VW, Chevrolet, Caoa Chery).',
      '',
      'INSTRUÇÕES:',
      '- Seja 100% honesto: se o VIN identificar com clareza apenas a marca e o ano (ex.: BYD LGX/LC0), preencha marca e ano corretamente, indique os modelos compatíveis apenas se houver certeza pelos dígitos VDS, ou deixe `modelo` vazio ("") e explique na `observacao` para o usuário confirmar o modelo exato.',
      '- Nunca chute uma versão específica sem evidência.',
      '- Use nomes comerciais do mercado brasileiro em português (ex.: "elétrico", "híbrido", "flex").',
    ].join('\n');

    const interaction = await ai.interactions.create({
      model: 'gemini-helium',
      system_instruction:
        'Você é um especialista em decodificação de chassis (VIN ISO 3779) de veículos vendidos no Brasil, incluindo montadoras nacionais, europeias, japonesas e chinesas de elétricos e híbridos (como BYD, GWM e Caoa Chery). Priorize precisão e nunca invente dados que não constam no VIN.',
      input: prompt,
      store: false,
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema: vinDecodeSchema,
      },
    });

    const rawText = interaction.output_text?.trim();
    if (!rawText) {
      return res.status(502).json({ error: 'Não foi possível decodificar este chassi (VIN).' });
    }

    const decoded = JSON.parse(rawText);
    return res.json({
      result: {
        vin: rawVin,
        ...decoded,
        fonte: hasNhtsaMatch ? 'nhtsa+ia' : 'wmi+ia',
      },
    });
  } catch (err) {
    const mapped = mapGeminiError(err);
    return res.status(mapped.status).json({ error: mapped.message });
  }
});

async function startServer() {
  const isProd = process.env.NODE_ENV === 'production';

  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req: Request, res: Response) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`CarScan server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
