import type { AcousticMetrics } from '../types/diagnostic';

export interface AnalyzedAudioFile {
  blob: Blob;
  base64: string;
  mimeType: string;
  url: string;
  label: string;
  metrics: AcousticMetrics;
  spectrumSnapshot: number[]; // Normalized 0..1 values (128 bins)
  waveformSnapshot: number[]; // Normalized -1..1 samples (256 points)
}

export function pickSupportedAudioMime(): string {
  if (typeof MediaRecorder === 'undefined') return 'audio/webm';
  const candidates = [
    'audio/webm;codecs=opus',
    'audio/webm',
    'audio/mp4',
    'audio/ogg;codecs=opus',
    'audio/ogg',
  ];
  for (const mime of candidates) {
    if (MediaRecorder.isTypeSupported(mime)) return mime;
  }
  return '';
}

export async function blobToBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => {
      const result = typeof reader.result === 'string' ? reader.result : '';
      const base64 = result.includes(',') ? result.split(',')[1] : result;
      resolve(base64);
    };
    reader.onerror = () => reject(new Error('Falha ao converter o áudio para envio.'));
    reader.readAsDataURL(blob);
  });
}

/**
 * Extracts real acoustic telemetry (peak frequency, RMS dB, peak dB,
 * crest factor, band energy distribution, transients/s) from any audio Blob.
 */
export async function analyzeAudioBlob(blob: Blob): Promise<{
  metrics: AcousticMetrics;
  spectrumSnapshot: number[];
  waveformSnapshot: number[];
}> {
  const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
  if (!AudioCtx) {
    return {
      metrics: {
        duracaoSegundos: 0,
        picoFrequenciaHz: 0,
        rmsDb: -60,
        picoDb: -60,
        fatorCrista: 1,
        energiaGravePct: 33,
        energiaMediaPct: 34,
        energiaAgudaPct: 33,
        transientesPorSegundo: 0,
      },
      spectrumSnapshot: new Array(96).fill(0),
      waveformSnapshot: new Array(200).fill(0),
    };
  }

  const ctx = new AudioCtx();
  try {
    const arrayBuffer = await blob.arrayBuffer();
    const audioBuffer = await ctx.decodeAudioData(arrayBuffer.slice(0));
    const channelData = audioBuffer.getChannelData(0);
    const sampleRate = audioBuffer.sampleRate;
    const duration = audioBuffer.duration;
    const totalSamples = channelData.length;

    let sumSq = 0;
    let peak = 0;
    for (let i = 0; i < totalSamples; i++) {
      const s = channelData[i];
      const abs = Math.abs(s);
      if (abs > peak) peak = abs;
      sumSq += s * s;
    }
    const rms = Math.sqrt(sumSq / Math.max(1, totalSamples));
    const rmsDb = Math.max(-96, 20 * Math.log10(Math.max(rms, 1e-5)));
    const picoDb = Math.max(-96, 20 * Math.log10(Math.max(peak, 1e-5)));
    const fatorCrista = rms > 1e-5 ? peak / rms : 1;

    // Count sharp transient impulses (engine knock / tappets / clunks)
    const threshold = Math.max(rms * 2.4, 0.08);
    let transients = 0;
    const minSpacing = Math.floor(sampleRate * 0.035); // 35ms debounce
    let lastHit = -minSpacing;
    for (let i = 0; i < totalSamples; i++) {
      if (Math.abs(channelData[i]) > threshold && i - lastHit > minSpacing) {
        transients++;
        lastHit = i;
      }
    }
    const transientesPorSegundo = duration > 0.2 ? transients / duration : 0;

    // Downsample waveform for visual summary
    const waveformPoints = 200;
    const blockSize = Math.max(1, Math.floor(totalSamples / waveformPoints));
    const waveformSnapshot: number[] = [];
    for (let i = 0; i < waveformPoints; i++) {
      const start = i * blockSize;
      let maxSigned = 0;
      for (let j = 0; j < blockSize && start + j < totalSamples; j++) {
        const v = channelData[start + j];
        if (Math.abs(v) > Math.abs(maxSigned)) maxSigned = v;
      }
      waveformSnapshot.push(maxSigned);
    }

    // Compute FFT approximation using windowed DFT across key frequency bins
    const fftSize = 1024;
    const maxFreq = Math.min(12000, sampleRate / 2);
    const numBins = 96;
    const spectrumSnapshot: number[] = new Array(numBins).fill(0);

    const frameCount = Math.min(6, Math.max(1, Math.floor(totalSamples / fftSize)));
    const step = frameCount > 1 ? Math.floor((totalSamples - fftSize) / (frameCount - 1)) : 0;

    let graveEnergy = 0;
    let mediaEnergy = 0;
    let agudaEnergy = 0;
    let peakFreq = 0;
    let peakMag = 0;

    const binFreqs = new Float32Array(numBins);
    const minFreq = 25;
    for (let b = 0; b < numBins; b++) {
      // Logarithmic frequency axis for realistic acoustic inspection
      const ratio = b / (numBins - 1);
      binFreqs[b] = minFreq * Math.pow(maxFreq / minFreq, ratio);
    }

    for (let f = 0; f < frameCount; f++) {
      const offset = f * step;
      for (let b = 0; b < numBins; b++) {
        const freq = binFreqs[b];
        const omega = (2 * Math.PI * freq) / sampleRate;
        let re = 0;
        let im = 0;
        for (let n = 0; n < fftSize && offset + n < totalSamples; n++) {
          // Hann window
          const win = 0.5 * (1 - Math.cos((2 * Math.PI * n) / (fftSize - 1)));
          const sample = channelData[offset + n] * win;
          re += sample * Math.cos(omega * n);
          im -= sample * Math.sin(omega * n);
        }
        const mag = Math.sqrt(re * re + im * im) / (fftSize * 0.5);
        spectrumSnapshot[b] += mag;
      }
    }

    let maxBinVal = 1e-6;
    for (let b = 0; b < numBins; b++) {
      spectrumSnapshot[b] /= frameCount;
      const freq = binFreqs[b];
      const val = spectrumSnapshot[b];
      if (val > maxBinVal) maxBinVal = val;
      if (val > peakMag) {
        peakMag = val;
        peakFreq = freq;
      }
      if (freq < 250) graveEnergy += val;
      else if (freq < 2000) mediaEnergy += val;
      else agudaEnergy += val;
    }

    const totalEnergy = graveEnergy + mediaEnergy + agudaEnergy || 1;
    const normalizedSpectrum = spectrumSnapshot.map((v) => Math.min(1, v / maxBinVal));

    return {
      metrics: {
        duracaoSegundos: Number(duration.toFixed(1)),
        picoFrequenciaHz: Math.round(peakFreq),
        rmsDb: Number(rmsDb.toFixed(1)),
        picoDb: Number(picoDb.toFixed(1)),
        fatorCrista: Number(fatorCrista.toFixed(2)),
        energiaGravePct: Math.round((graveEnergy / totalEnergy) * 100),
        energiaMediaPct: Math.round((mediaEnergy / totalEnergy) * 100),
        energiaAgudaPct: Math.round((agudaEnergy / totalEnergy) * 100),
        transientesPorSegundo: Number(transientesPorSegundo.toFixed(1)),
      },
      spectrumSnapshot: normalizedSpectrum,
      waveformSnapshot,
    };
  } finally {
    await ctx.close().catch(() => {});
  }
}

export async function prepareAudioFile(file: Blob, label: string): Promise<AnalyzedAudioFile> {
  const mimeType = (file.type || 'audio/webm').split(';')[0];
  const [base64, analyzed] = await Promise.all([
    blobToBase64(file),
    analyzeAudioBlob(file),
  ]);
  const url = URL.createObjectURL(file);
  return {
    blob: file,
    base64,
    mimeType,
    url,
    label,
    metrics: analyzed.metrics,
    spectrumSnapshot: analyzed.spectrumSnapshot,
    waveformSnapshot: analyzed.waveformSnapshot,
  };
}
