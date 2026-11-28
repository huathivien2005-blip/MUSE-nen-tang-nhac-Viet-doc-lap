import React, { useEffect, useRef } from 'react';

export type VisualizerMode = 'bars' | 'wave';

interface AudioVisualizerProps {
  analyserRef?: React.RefObject<AnalyserNode | null>;
  isPlaying: boolean;
  bpm?: number;
  mode?: VisualizerMode;
  onToggleMode?: () => void;
  barCount?: number;
  className?: string;
}

export const AudioVisualizer: React.FC<AudioVisualizerProps> = ({
  analyserRef,
  isPlaying,
  bpm = 96,
  mode = 'bars',
  onToggleMode,
  barCount = 24,
  className = '',
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const smoothedRef = useRef<Float32Array>(new Float32Array(barCount));
  const peaksRef = useRef<Float32Array>(new Float32Array(barCount));
  const phaseRef = useRef<number>(0);

  useEffect(() => {
    smoothedRef.current = new Float32Array(barCount);
    peaksRef.current = new Float32Array(barCount);
  }, [barCount]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let rafId = 0;
    let lastTime = performance.now();
    let freqData: Uint8Array<ArrayBuffer> | null = null;
    let timeData: Uint8Array<ArrayBuffer> | null = null;

    const resizeCanvas = () => {
      const rect = canvas.getBoundingClientRect();
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const w = Math.max(1, Math.round(rect.width * dpr));
      const h = Math.max(1, Math.round(rect.height * dpr));
      if (canvas.width !== w || canvas.height !== h) {
        canvas.width = w;
        canvas.height = h;
      }
    };

    resizeCanvas();
    const observer =
      typeof ResizeObserver !== 'undefined' ? new ResizeObserver(resizeCanvas) : null;
    observer?.observe(canvas);

    const draw = (now: number) => {
      const dt = Math.min(0.05, Math.max(0.004, (now - lastTime) / 1000));
      lastTime = now;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);

      const width = canvas.width;
      const height = canvas.height;
      if (width <= 0 || height <= 0) {
        rafId = requestAnimationFrame(draw);
        return;
      }

      ctx.clearRect(0, 0, width, height);

      const smoothed = smoothedRef.current;
      const peaks = peaksRef.current;
      const analyser = analyserRef?.current || null;

      let hasLiveSignal = false;
      if (isPlaying && analyser) {
        if (!freqData || freqData.length !== analyser.frequencyBinCount) {
          freqData = new Uint8Array(new ArrayBuffer(analyser.frequencyBinCount));
        }
        analyser.getByteFrequencyData(freqData);
        let sum = 0;
        for (let i = 0; i < freqData.length; i++) {
          sum += freqData[i];
        }
        hasLiveSignal = sum > 12;
      }

      const beatHz = Math.max(0.8, Math.min(3.2, bpm / 60));
      if (isPlaying) {
        phaseRef.current += dt * beatHz * Math.PI * 2;
      }
      const phase = phaseRef.current;

      // Update smoothed bar amplitudes
      for (let i = 0; i < barCount; i++) {
        let target = 0.06;
        if (isPlaying) {
          if (hasLiveSignal && freqData) {
            // Focus on musical midrange/bass bins (first 75% of spectrum)
            const usableBins = Math.max(barCount, Math.floor(freqData.length * 0.78));
            const binStart = Math.floor((i / barCount) * usableBins);
            const binEnd = Math.max(binStart + 1, Math.floor(((i + 1) / barCount) * usableBins));
            let acc = 0;
            for (let b = binStart; b < binEnd && b < freqData.length; b++) {
              acc += freqData[b];
            }
            const avg = acc / Math.max(1, binEnd - binStart) / 255;
            // Subtle center-weighted boost for balanced visual symmetry
            const centerDist = Math.abs((i / (barCount - 1 || 1)) - 0.5) * 2;
            const envelope = 1.08 - centerDist * 0.22;
            target = Math.min(1, Math.max(0.1, avg * envelope * 1.15));
          } else {
            // BPM-synced rhythmic harmonic wave fallback (for muted / cross-origin external URLs)
            const norm = i / (barCount - 1 || 1);
            const bell = Math.sin(norm * Math.PI) * 0.45 + 0.55;
            const pulse =
              0.5 +
              0.3 * Math.sin(phase + i * 0.52) +
              0.2 * Math.cos(phase * 1.5 - i * 0.34);
            target = Math.min(0.95, Math.max(0.12, pulse * bell));
          }
        }

        const lerpRate = isPlaying ? Math.min(1, dt * 16) : Math.min(1, dt * 7);
        smoothed[i] += (target - smoothed[i]) * lerpRate;

        if (smoothed[i] >= peaks[i]) {
          peaks[i] = smoothed[i];
        } else {
          peaks[i] = Math.max(smoothed[i], peaks[i] - dt * 0.55);
        }
      }

      const grad = ctx.createLinearGradient(0, height, width, 0);
      grad.addColorStop(0, '#d92672');
      grad.addColorStop(0.55, '#c026d3');
      grad.addColorStop(1, '#9333ea');

      if (mode === 'wave') {
        // Dual smooth harmonic ribbon wave
        let liveTimeAvailable = false;
        if (isPlaying && analyser && hasLiveSignal) {
          if (!timeData || timeData.length !== analyser.fftSize) {
            timeData = new Uint8Array(new ArrayBuffer(analyser.fftSize));
          }
          analyser.getByteTimeDomainData(timeData);
          liveTimeAvailable = true;
        }

        const midY = height / 2;
        const maxAmp = height * 0.42;

        // Primary stroke
        ctx.beginPath();
        const points = Math.max(32, barCount * 2);
        for (let p = 0; p <= points; p++) {
          const t = p / points;
          const x = t * width;
          let yOffset = 0;

          if (isPlaying) {
            const edgeFade = Math.sin(t * Math.PI);
            if (liveTimeAvailable && timeData) {
              const idx = Math.min(timeData.length - 1, Math.floor(t * (timeData.length - 1)));
              const v = (timeData[idx] - 128) / 128;
              yOffset = v * maxAmp * 1.45 * (0.45 + 0.55 * edgeFade);
            } else {
              const barIdx = Math.min(barCount - 1, Math.floor(t * barCount));
              const amp = smoothed[barIdx];
              yOffset =
                Math.sin(t * Math.PI * 5 + phase) * amp * maxAmp * edgeFade;
            }
          }

          const y = midY + yOffset;
          if (p === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        }
        ctx.strokeStyle = grad;
        ctx.lineWidth = 2.2 * dpr;
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';
        ctx.stroke();

        // Secondary soft mirror echo ribbon
        ctx.beginPath();
        for (let p = 0; p <= points; p++) {
          const t = p / points;
          const x = t * width;
          const barIdx = Math.min(barCount - 1, Math.floor(t * barCount));
          const amp = smoothed[barIdx];
          const edgeFade = Math.sin(t * Math.PI);
          const yOffset = isPlaying
            ? Math.cos(t * Math.PI * 3.5 - phase * 0.85) * amp * maxAmp * 0.65 * edgeFade
            : 0;
          const y = midY + yOffset;
          if (p === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        }
        ctx.strokeStyle = 'rgba(244, 114, 182, 0.45)';
        ctx.lineWidth = 1.4 * dpr;
        ctx.stroke();
      } else {
        // Frequency Bars mode (centered symmetric pill-rounded bars)
        const totalGap = width * 0.34;
        const gap = totalGap / Math.max(1, barCount - 1);
        const barW = Math.max(2 * dpr, (width - totalGap) / barCount);
        const radius = Math.min(barW / 2, 3 * dpr);

        ctx.fillStyle = grad;
        for (let i = 0; i < barCount; i++) {
          const amp = smoothed[i];
          const barH = Math.max(3 * dpr, amp * (height - 4 * dpr));
          const x = i * (barW + gap);
          const y = (height - barH) / 2;

          ctx.beginPath();
          if (typeof ctx.roundRect === 'function') {
            ctx.roundRect(x, y, barW, barH, radius);
          } else {
            ctx.rect(x, y, barW, barH);
          }
          ctx.fill();

          // Subtle peak indicator cap when playing
          if (isPlaying && peaks[i] > 0.25) {
            const peakH = peaks[i] * (height - 4 * dpr);
            const peakY = Math.max(0, (height - peakH) / 2 - 2.5 * dpr);
            ctx.fillStyle = 'rgba(244, 114, 182, 0.72)';
            ctx.fillRect(x, peakY, barW, Math.max(1.5 * dpr, 1.5 * dpr));
            ctx.fillStyle = grad;
          }
        }
      }

      rafId = requestAnimationFrame(draw);
    };

    rafId = requestAnimationFrame(draw);

    return () => {
      cancelAnimationFrame(rafId);
      observer?.disconnect();
    };
  }, [analyserRef, isPlaying, bpm, mode, barCount]);

  const content = (
    <canvas
      ref={canvasRef}
      className="w-full h-full block"
      aria-hidden="true"
    />
  );

  if (onToggleMode) {
    return (
      <button
        type="button"
        onClick={onToggleMode}
        title={
          mode === 'bars'
            ? 'Sóng âm thanh dạng cột — Nhấn để đổi sang dạng dải sóng'
            : 'Sóng âm thanh dạng dải sóng — Nhấn để đổi sang dạng cột'
        }
        aria-label="Đổi kiểu hiển thị sóng âm thanh"
        className={`relative cursor-pointer rounded-xl px-2 py-1 hover:bg-[#fdf0f6]/70 dark:hover:bg-[#261635]/70 transition-colors ${className}`}
      >
        {content}
      </button>
    );
  }

  return <div className={`relative ${className}`}>{content}</div>;
};
