import { useEffect, useRef, useState } from 'react';
import { Mic, Square, Upload, Trash2, Volume2, AlertTriangle } from 'lucide-react';
import {
  type AnalyzedAudioFile,
  pickSupportedAudioMime,
  prepareAudioFile,
} from '../lib/audioAnalyzer';

interface AcousticStageProps {
  audio: AnalyzedAudioFile | null;
  onAudioChange: (audio: AnalyzedAudioFile | null) => void;
  expanded?: boolean;
}

export function AcousticStage({ audio, onAudioChange, expanded = false }: AcousticStageProps) {
  const [isRecording, setIsRecording] = useState(false);
  const [isProcessing, setIsProcessing] = useState(false);
  const [recordSeconds, setRecordSeconds] = useState(0);
  const [micError, setMicError] = useState<string | null>(null);
  const [livePeakHz, setLivePeakHz] = useState<number>(0);
  const [liveRmsDb, setLiveRmsDb] = useState<number>(-60);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const analyserRef = useRef<AnalyserNode | null>(null);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const rafRef = useRef<number | null>(null);
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const recordStartRef = useRef<number>(0);

  // Clean up on unmount
  useEffect(() => {
    return () => {
      stopStreamsOnly();
    };
  }, []);

  // Draw static snapshot whenever an audio file is loaded and we're not live recording
  useEffect(() => {
    if (isRecording) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const dpr = window.devicePixelRatio || 1;
    const rect = canvas.getBoundingClientRect();
    if (rect.width === 0 || rect.height === 0) return;
    canvas.width = Math.round(rect.width * dpr);
    canvas.height = Math.round(rect.height * dpr);
    ctx.scale(dpr, dpr);

    const w = rect.width;
    const h = rect.height;

    drawGrid(ctx, w, h);

    if (!audio) {
      // Quiet calibrated baseline line
      ctx.strokeStyle = '#2E394C';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(0, h * 0.5);
      ctx.lineTo(w, h * 0.5);
      ctx.stroke();

      ctx.fillStyle = '#6C788C';
      ctx.font = '12px "IBM Plex Mono", monospace';
      ctx.textAlign = 'center';
      ctx.fillText('Aguardando gravação ou arquivo de áudio do veículo', w / 2, h * 0.5 - 12);
      return;
    }

    // Top half: FFT Spectrum bars (logarithmic bins)
    const specHeight = h * 0.58;
    const bins = audio.spectrumSnapshot;
    const barW = w / bins.length;
    for (let i = 0; i < bins.length; i++) {
      const mag = bins[i];
      const bh = Math.max(2, mag * (specHeight - 16));
      ctx.fillStyle = mag > 0.72 ? '#F59E0B' : mag > 0.38 ? '#B47918' : '#334257';
      ctx.fillRect(i * barW + 1, specHeight - bh, Math.max(1, barW - 2), bh);
    }

    // Divider line between spectrum and waveform
    ctx.strokeStyle = '#1F2735';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(0, specHeight);
    ctx.lineTo(w, specHeight);
    ctx.stroke();

    // Bottom half: Waveform trace
    const waveTop = specHeight + 6;
    const waveH = h - waveTop - 18;
    const midY = waveTop + waveH / 2;
    const samples = audio.waveformSnapshot;
    ctx.strokeStyle = '#F59E0B';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    for (let i = 0; i < samples.length; i++) {
      const x = (i / (samples.length - 1)) * w;
      const y = midY - samples[i] * (waveH * 0.45);
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.stroke();

    // Frequency axis labels
    drawFreqLabels(ctx, w, h);
  }, [audio, isRecording, expanded]);

  function drawGrid(ctx: CanvasRenderingContext2D, w: number, h: number) {
    ctx.fillStyle = '#070A0F';
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = '#141A24';
    ctx.lineWidth = 1;
    const cols = 8;
    const rows = 4;
    for (let i = 1; i < cols; i++) {
      const x = (w / cols) * i;
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, h);
      ctx.stroke();
    }
    for (let j = 1; j < rows; j++) {
      const y = (h / rows) * j;
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(w, y);
      ctx.stroke();
    }
  }

  function drawFreqLabels(ctx: CanvasRenderingContext2D, w: number, h: number) {
    ctx.fillStyle = '#6C788C';
    ctx.font = '10px "IBM Plex Mono", monospace';
    ctx.textAlign = 'left';
    ctx.fillText('25 Hz', 8, h - 5);
    ctx.textAlign = 'center';
    ctx.fillText('250 Hz', w * 0.34, h - 5);
    ctx.fillText('1.5 kHz', w * 0.65, h - 5);
    ctx.textAlign = 'right';
    ctx.fillText('12 kHz', w - 8, h - 5);
  }

  function stopStreamsOnly() {
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    if (timerRef.current) {
      clearInterval(timerRef.current);
      timerRef.current = null;
    }
    streamRef.current?.getTracks().forEach((t) => t.stop());
    streamRef.current = null;
    audioCtxRef.current?.close().catch(() => {});
    audioCtxRef.current = null;
    analyserRef.current = null;
  }

  function startLiveCanvasLoop() {
    const analyser = analyserRef.current;
    const ctxAudio = audioCtxRef.current;
    if (!analyser || !ctxAudio) return;

    const freqData = new Uint8Array(analyser.frequencyBinCount);
    const timeData = new Uint8Array(analyser.fftSize);

    const draw = () => {
      const canvas = canvasRef.current;
      if (!canvas || !analyserRef.current) return;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      const dpr = window.devicePixelRatio || 1;
      const rect = canvas.getBoundingClientRect();
      if (canvas.width !== Math.round(rect.width * dpr) || canvas.height !== Math.round(rect.height * dpr)) {
        canvas.width = Math.round(rect.width * dpr);
        canvas.height = Math.round(rect.height * dpr);
      }
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

      const w = rect.width;
      const h = rect.height;
      drawGrid(ctx, w, h);

      analyser.getByteFrequencyData(freqData);
      analyser.getByteTimeDomainData(timeData);

      // Live RMS and Peak Hz
      let sumSq = 0;
      for (let i = 0; i < timeData.length; i++) {
        const norm = (timeData[i] - 128) / 128;
        sumSq += norm * norm;
      }
      const rms = Math.sqrt(sumSq / timeData.length);
      const db = Math.max(-72, 20 * Math.log10(Math.max(rms, 1e-4)));
      setLiveRmsDb(Math.round(db));

      let maxVal = 0;
      let maxIdx = 0;
      for (let i = 2; i < freqData.length; i++) {
        if (freqData[i] > maxVal) {
          maxVal = freqData[i];
          maxIdx = i;
        }
      }
      const nyquist = ctxAudio.sampleRate / 2;
      const freqHz = Math.round((maxIdx / freqData.length) * nyquist);
      setLivePeakHz(maxVal > 18 ? freqHz : 0);

      // Spectrum bars (top 60%)
      const specHeight = h * 0.6;
      const barCount = 80;
      const barW = w / barCount;
      for (let i = 0; i < barCount; i++) {
        const binIndex = Math.floor(Math.pow(i / barCount, 1.8) * (freqData.length * 0.65));
        const val = freqData[binIndex] / 255;
        const bh = Math.max(2, val * (specHeight - 16));
        ctx.fillStyle = val > 0.72 ? '#F59E0B' : val > 0.35 ? '#C2821B' : '#334257';
        ctx.fillRect(i * barW + 1, specHeight - bh, Math.max(1, barW - 2), bh);
      }

      // Live waveform (bottom 40%)
      const waveTop = specHeight + 6;
      const waveH = h - waveTop - 18;
      const midY = waveTop + waveH / 2;
      ctx.strokeStyle = '#F59E0B';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      for (let i = 0; i < timeData.length; i++) {
        const x = (i / (timeData.length - 1)) * w;
        const y = midY + ((timeData[i] - 128) / 128) * (waveH * 0.45);
        if (i === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.stroke();

      drawFreqLabels(ctx, w, h);
      rafRef.current = requestAnimationFrame(draw);
    };

    rafRef.current = requestAnimationFrame(draw);
  }

  async function handleStartRecording() {
    setMicError(null);
    if (!navigator.mediaDevices?.getUserMedia) {
      setMicError('Microfone não suportado neste navegador. Use o botão de enviar arquivo de áudio.');
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          echoCancellation: false,
          noiseSuppression: false,
          autoGainControl: false,
        },
      });
      streamRef.current = stream;

      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      const audioCtx = new AudioCtx();
      audioCtxRef.current = audioCtx;
      const source = audioCtx.createMediaStreamSource(stream);
      const analyser = audioCtx.createAnalyser();
      analyser.fftSize = 2048;
      analyser.smoothingTimeConstant = 0.72;
      source.connect(analyser);
      analyserRef.current = analyser;

      const preferredMime = pickSupportedAudioMime();
      const recorder = preferredMime
        ? new MediaRecorder(stream, { mimeType: preferredMime })
        : new MediaRecorder(stream);

      chunksRef.current = [];
      recorder.ondataavailable = (ev) => {
        if (ev.data.size > 0) chunksRef.current.push(ev.data);
      };

      recorder.onstop = async () => {
        setIsProcessing(true);
        try {
          const finalMime = recorder.mimeType || preferredMime || 'audio/webm';
          const blob = new Blob(chunksRef.current, { type: finalMime });
          if (blob.size < 1000) {
            setMicError('Gravação muito curta. Grave entre 5 e 15 segundos próximo à fonte do ruído.');
            return;
          }
          if (audio?.url) URL.revokeObjectURL(audio.url);
          const stamp = new Date().toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
          const analyzed = await prepareAudioFile(blob, `Gravação do veículo · ${stamp}`);
          onAudioChange(analyzed);
        } catch (err) {
          setMicError(err instanceof Error ? err.message : 'Erro ao processar o áudio gravado.');
        } finally {
          setIsProcessing(false);
        }
      };

      recorderRef.current = recorder;
      recorder.start();
      setIsRecording(true);
      recordStartRef.current = Date.now();
      setRecordSeconds(0);

      timerRef.current = setInterval(() => {
        const elapsed = Math.floor((Date.now() - recordStartRef.current) / 1000);
        setRecordSeconds(elapsed);
        if (elapsed >= 45) {
          handleStopRecording();
        }
      }, 250);

      startLiveCanvasLoop();
    } catch (err) {
      stopStreamsOnly();
      const name = (err as { name?: string })?.name || '';
      if (name === 'NotAllowedError' || name === 'PermissionDeniedError') {
        setMicError('Permissão do microfone negada. Libere o acesso no navegador ou envie um arquivo de áudio gravado no celular.');
      } else {
        setMicError('Não foi possível acessar o microfone. Você pode enviar um arquivo WAV, MP3, M4A ou OGG.');
      }
    }
  }

  function handleStopRecording() {
    if (recorderRef.current && recorderRef.current.state !== 'inactive') {
      recorderRef.current.stop();
    }
    stopStreamsOnly();
    setIsRecording(false);
  }

  async function handleFileSelect(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setMicError(null);

    if (file.size > 18 * 1024 * 1024) {
      setMicError('Arquivo muito grande. Envie um trecho de áudio de até 18 MB.');
      return;
    }

    setIsProcessing(true);
    try {
      if (audio?.url) URL.revokeObjectURL(audio.url);
      const analyzed = await prepareAudioFile(file, file.name);
      onAudioChange(analyzed);
    } catch {
      setMicError('Não foi possível decodificar este arquivo de áudio. Prefira WAV, MP3, M4A, OGG ou WebM.');
    } finally {
      setIsProcessing(false);
    }
  }

  function handleClearAudio() {
    if (audio?.url) URL.revokeObjectURL(audio.url);
    onAudioChange(null);
    setMicError(null);
  }

  return (
    <div className="bg-[#11161F] border border-[#1F2735] p-5 flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="font-display text-base font-semibold text-[#E6EBF2]">
            Captura acústica do veículo
          </h3>
          <p className="text-xs text-[#9AA5B8]">
            Grave de 5 a 20 segundos próximo ao motor, roda ou escapamento (evite vento direto).
          </p>
        </div>

        <div className="flex items-center gap-2">
          {!isRecording ? (
            <button
              type="button"
              onClick={handleStartRecording}
              disabled={isProcessing}
              className="inline-flex items-center gap-2 px-4 py-2 min-h-[40px] bg-amber-500 text-[#0A0D12] text-xs font-semibold hover:bg-amber-400 transition-colors disabled:opacity-50 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Mic className="w-3.5 h-3.5" />
              {audio ? 'Regravar' : 'Gravar som'}
            </button>
          ) : (
            <button
              type="button"
              onClick={handleStopRecording}
              className="inline-flex items-center gap-2 px-4 py-2 min-h-[40px] bg-rose-600 text-white text-xs font-semibold hover:bg-rose-500 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Square className="w-3.5 h-3.5 fill-current" />
              Parar ({recordSeconds}s)
            </button>
          )}

          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            disabled={isRecording || isProcessing}
            className="inline-flex items-center gap-2 px-3.5 py-2 min-h-[40px] border border-[#2E394C] text-[#E6EBF2] text-xs font-medium hover:border-[#415069] hover:bg-[#171E2A] transition-colors disabled:opacity-50 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Upload className="w-3.5 h-3.5" />
            Enviar áudio
          </button>
          <input
            ref={fileInputRef}
            type="file"
            accept="audio/*,.wav,.mp3,.m4a,.ogg,.webm"
            onChange={handleFileSelect}
            className="hidden"
          />

          {audio && !isRecording && (
            <button
              type="button"
              onClick={handleClearAudio}
              aria-label="Remover áudio"
              className="inline-flex items-center justify-center w-10 h-10 border border-[#2E394C] text-[#9AA5B8] hover:text-rose-400 hover:border-rose-500/40 transition-colors cursor-pointer"
            >
              <Trash2 className="w-4 h-4" />
            </button>
          )}
        </div>
      </div>

      {/* Calibrated Oscilloscope + FFT Spectrum Canvas */}
      <div className="relative border border-[#1F2735] bg-[#070A0F]">
        <canvas
          ref={canvasRef}
          className={`w-full block ${expanded ? 'h-[300px]' : 'h-[210px]'}`}
        />
        {isRecording && (
          <div className="absolute top-2.5 right-3 flex items-center gap-2 text-[11px] font-mono text-amber-400 bg-[#0A0D12]/85 px-2 py-1 border border-amber-500/30">
            <span className="w-1.5 h-1.5 rounded-full bg-rose-500" />
            GRAVANDO · {recordSeconds}s / 45s
          </div>
        )}
        {isProcessing && (
          <div className="absolute inset-0 bg-[#0A0D12]/80 flex items-center justify-center text-xs font-mono text-amber-400">
            Analisando espectro e forma de onda...
          </div>
        )}
      </div>

      {/* Live or Extracted Acoustic Telemetry Strip */}
      <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-6 gap-x-4 gap-y-3 pt-1 border-t border-[#1F2735]">
        <div>
          <div className="text-[11px] text-[#6C788C]">Pico dominante</div>
          <div className="font-mono text-base font-semibold text-[#E6EBF2] mt-0.5">
            {isRecording
              ? livePeakHz > 0
                ? `${livePeakHz} Hz`
                : '—'
              : audio
                ? `${audio.metrics.picoFrequenciaHz} Hz`
                : '—'}
          </div>
        </div>
        <div>
          <div className="text-[11px] text-[#6C788C]">Nível RMS</div>
          <div className="font-mono text-base font-semibold text-[#E6EBF2] mt-0.5">
            {isRecording
              ? `${liveRmsDb} dB`
              : audio
                ? `${audio.metrics.rmsDb} dB`
                : '—'}
          </div>
        </div>
        <div>
          <div className="text-[11px] text-[#6C788C]">Duração</div>
          <div className="font-mono text-base font-semibold text-[#E6EBF2] mt-0.5">
            {isRecording ? `${recordSeconds} s` : audio ? `${audio.metrics.duracaoSegundos} s` : '—'}
          </div>
        </div>
        <div>
          <div className="text-[11px] text-[#6C788C]">Fator de crista</div>
          <div className="font-mono text-base font-semibold text-[#E6EBF2] mt-0.5">
            {audio && !isRecording ? `${audio.metrics.fatorCrista}` : '—'}
          </div>
        </div>
        <div>
          <div className="text-[11px] text-[#6C788C]">Batidas/segundo</div>
          <div className="font-mono text-base font-semibold text-[#E6EBF2] mt-0.5">
            {audio && !isRecording ? `${audio.metrics.transientesPorSegundo}/s` : '—'}
          </div>
        </div>
        <div>
          <div className="text-[11px] text-[#6C788C]">Distribuição</div>
          <div className="font-mono text-xs font-medium text-[#9AA5B8] mt-1.5">
            {audio && !isRecording
              ? `G ${audio.metrics.energiaGravePct}% · M ${audio.metrics.energiaMediaPct}% · A ${audio.metrics.energiaAgudaPct}%`
              : '—'}
          </div>
        </div>
      </div>

      {/* Audio Playback */}
      {audio && !isRecording && (
        <div className="flex flex-col sm:flex-row sm:items-center gap-3 pt-2 border-t border-[#1F2735]">
          <div className="flex items-center gap-2 text-xs text-[#9AA5B8] min-w-0">
            <Volume2 className="w-3.5 h-3.5 text-amber-400 shrink-0" />
            <span className="truncate">{audio.label}</span>
          </div>
          <audio controls src={audio.url} className="h-9 flex-1 max-w-md" />
        </div>
      )}

      {micError && (
        <div className="flex items-start gap-2.5 text-xs text-amber-300 bg-amber-500/10 border border-amber-500/30 p-3">
          <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-amber-400" />
          <span>{micError}</span>
        </div>
      )}
    </div>
  );
}
