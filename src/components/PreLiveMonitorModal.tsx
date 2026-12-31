import React, { useEffect, useRef, useState } from 'react';
import {
  CheckCircle2,
  Headphones,
  Play,
  Radio,
  Square,
  Video,
  Volume2,
  VolumeX,
  X,
  AlertCircle,
} from 'lucide-react';
import { StudioAudioEngine } from '../engine/audioEngine';

interface PreLiveMonitorModalProps {
  programCanvasRef: React.MutableRefObject<HTMLCanvasElement | null>;
  audioEngine: StudioAudioEngine;
  cameraActive: boolean;
  micActive: boolean;
  isOnline: boolean;
  onStartLive: () => void;
  onStartRecord: () => void;
  onClose: () => void;
}

export const PreLiveMonitorModal: React.FC<PreLiveMonitorModalProps> = ({
  programCanvasRef,
  audioEngine,
  cameraActive,
  micActive,
  isOnline,
  onStartLive,
  onStartRecord,
  onClose,
}) => {
  const previewVideoRef = useRef<HTMLVideoElement | null>(null);
  const monitorAudioRef = useRef<HTMLAudioElement | null>(null);
  const testRecorderRef = useRef<MediaRecorder | null>(null);
  const testChunksRef = useRef<Blob[]>([]);

  const [listening, setListening] = useState(false);
  const [monitorVol, setMonitorVol] = useState(0.8);
  const [meterPct, setMeterPct] = useState(0);
  const [testing, setTesting] = useState(false);
  const [testSecondsLeft, setTestSecondsLeft] = useState(0);
  const [testClipUrl, setTestClipUrl] = useState<string | null>(null);

  useEffect(() => {
    const canvas = programCanvasRef.current;
    const vid = previewVideoRef.current;
    if (!canvas || !vid) return;
    let stream: MediaStream | null = null;
    try {
      stream = canvas.captureStream(24);
      vid.srcObject = stream;
      void vid.play().catch(() => {});
    } catch {
      // ignore
    }
    return () => {
      if (vid) vid.srcObject = null;
      stream?.getTracks().forEach((t) => t.stop());
    };
  }, [programCanvasRef]);

  useEffect(() => {
    const audioEl = monitorAudioRef.current;
    if (!audioEl) return;
    if (listening) {
      audioEngine.resume();
      const master = audioEngine.getMasterAudioStream();
      if (master) {
        audioEl.srcObject = master;
        audioEl.volume = monitorVol;
        void audioEl.play().catch(() => {});
      }
    } else {
      audioEl.pause();
      audioEl.srcObject = null;
    }
  }, [listening, audioEngine, monitorVol]);

  useEffect(() => {
    if (monitorAudioRef.current) {
      monitorAudioRef.current.volume = monitorVol;
    }
  }, [monitorVol]);

  useEffect(() => {
    const id = window.setInterval(() => {
      const mic = audioEngine.sampleMeter('mic');
      const desk = audioEngine.sampleMeter('desktop');
      const db = Math.max(mic.peakDb, desk.peakDb);
      const pct = Math.max(0, Math.min(100, ((db + 60) / 60) * 100));
      setMeterPct(pct);
    }, 80);
    return () => window.clearInterval(id);
  }, [audioEngine]);

  useEffect(() => {
    return () => {
      if (testClipUrl) URL.revokeObjectURL(testClipUrl);
      if (testRecorderRef.current?.state === 'recording') {
        testRecorderRef.current.stop();
      }
    };
  }, [testClipUrl]);

  const run5SecTest = () => {
    const canvas = programCanvasRef.current;
    if (!canvas || testing) return;
    if (testClipUrl) {
      URL.revokeObjectURL(testClipUrl);
      setTestClipUrl(null);
    }
    audioEngine.resume();
    const videoStream = canvas.captureStream(24);
    const tracks: MediaStreamTrack[] = [...videoStream.getVideoTracks()];
    const audioStream = audioEngine.getMasterAudioStream();
    if (audioStream) tracks.push(...audioStream.getAudioTracks());
    const combined = new MediaStream(tracks);

    const mime = MediaRecorder.isTypeSupported('video/webm;codecs=vp8,opus')
      ? 'video/webm;codecs=vp8,opus'
      : 'video/webm';
    const recorder = new MediaRecorder(combined, { mimeType: mime });
    testChunksRef.current = [];
    recorder.ondataavailable = (e) => {
      if (e.data.size > 0) testChunksRef.current.push(e.data);
    };
    recorder.onstop = () => {
      const blob = new Blob(testChunksRef.current, { type: mime });
      setTestClipUrl(URL.createObjectURL(blob));
      setTesting(false);
      setTestSecondsLeft(0);
      videoStream.getTracks().forEach((t) => t.stop());
    };
    recorder.start(250);
    testRecorderRef.current = recorder;
    setTesting(true);
    setTestSecondsLeft(5);

    let left = 5;
    const countdown = window.setInterval(() => {
      left -= 1;
      setTestSecondsLeft(Math.max(0, left));
      if (left <= 0) {
        window.clearInterval(countdown);
        if (recorder.state === 'recording') recorder.stop();
      }
    }, 1000);
  };

  const stopTestEarly = () => {
    if (testRecorderRef.current?.state === 'recording') {
      testRecorderRef.current.stop();
    }
  };

  const CheckRow = ({
    ok,
    label,
  }: {
    ok: boolean;
    label: string;
  }) => (
    <div className="flex items-center gap-2 text-xs">
      {ok ? (
        <CheckCircle2 className="h-4 w-4 shrink-0 text-[#22C55E]" />
      ) : (
        <AlertCircle className="h-4 w-4 shrink-0 text-amber-400" />
      )}
      <span className={ok ? 'text-[#E2E8F0]' : 'text-amber-200'}>{label}</span>
    </div>
  );

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-3 sm:p-6 backdrop-blur-sm">
      <audio ref={monitorAudioRef} autoPlay className="hidden" />
      <div className="flex max-h-[92vh] w-full max-w-4xl flex-col overflow-hidden rounded-xl border border-[#2C333F] bg-[#11151B] shadow-2xl">
        <div className="flex items-center justify-between border-b border-[#232830] bg-[#141921] px-5 py-3.5">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-[#3B82F6]/20 text-[#60A5FA]">
              <Headphones className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-sm sm:text-base font-bold text-white">
                Retour d’audition &amp; contrôle avant le Direct
              </h2>
              <p className="text-xs text-[#94A3B8]">
                Vérifiez l’image, écoutez votre son au casque et enregistrez un test de 5 s avant de lancer
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="flex h-8 w-8 items-center justify-center rounded-lg border border-[#2C333F] bg-[#1A1E24] text-[#94A3B8] hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="grid flex-1 grid-cols-1 gap-4 overflow-y-auto p-4 sm:grid-cols-5 sm:p-5">
          <div className="space-y-3 sm:col-span-3">
            <div className="overflow-hidden rounded-lg border border-[#2C333F] bg-black">
              <video
                ref={previewVideoRef}
                muted
                playsInline
                autoPlay
                className="aspect-video w-full object-contain"
              />
            </div>

            {testClipUrl && (
              <div className="rounded-lg border border-[#22C55E]/40 bg-[#0C1911] p-3">
                <div className="mb-1.5 flex items-center justify-between text-xs font-semibold text-[#86EFAC]">
                  <span>Relecture du test vidéo + son (5 s)</span>
                  <button
                    type="button"
                    onClick={() => {
                      URL.revokeObjectURL(testClipUrl);
                      setTestClipUrl(null);
                    }}
                    className="text-[11px] text-[#94A3B8] hover:text-white"
                  >
                    Effacer
                  </button>
                </div>
                <video
                  src={testClipUrl}
                  controls
                  autoPlay
                  className="aspect-video w-full rounded bg-black"
                />
              </div>
            )}
          </div>

          <div className="space-y-4 sm:col-span-2">
            <div className="rounded-lg border border-[#262B34] bg-[#161B23] p-3.5 space-y-3">
              <div className="text-xs font-semibold uppercase tracking-wide text-[#94A3B8]">
                Écoute casque (Retour audio)
              </div>
              <button
                type="button"
                onClick={() => setListening((v) => !v)}
                className={`flex w-full items-center justify-center gap-2 rounded-lg border py-2.5 text-xs font-semibold transition-colors ${
                  listening
                    ? 'border-[#22C55E] bg-[#22C55E]/20 text-[#86EFAC]'
                    : 'border-[#2C333F] bg-[#1D232E] text-white hover:bg-[#252D3B]'
                }`}
              >
                {listening ? (
                  <>
                    <Volume2 className="h-4 w-4" />
                    <span>Arrêter l’écoute retour</span>
                  </>
                ) : (
                  <>
                    <VolumeX className="h-4 w-4" />
                    <span>Auditionner le son maître</span>
                  </>
                )}
              </button>

              <div className="flex items-center gap-2 text-xs text-[#CBD5E1]">
                <span>Vol.</span>
                <input
                  type="range"
                  min={0}
                  max={1}
                  step={0.05}
                  value={monitorVol}
                  onChange={(e) => setMonitorVol(parseFloat(e.target.value))}
                  className="flex-1"
                />
                <span className="w-9 text-right font-mono text-[11px]">
                  {Math.round(monitorVol * 100)}%
                </span>
              </div>

              <div>
                <div className="mb-1 flex justify-between text-[10px] text-[#94A3B8]">
                  <span>Niveau audio</span>
                  <span className="font-mono">{Math.round(meterPct)}%</span>
                </div>
                <div className="h-2.5 w-full overflow-hidden rounded-full bg-[#090C11]">
                  <div
                    className={`h-full transition-all duration-75 ${
                      meterPct > 85
                        ? 'bg-[#EF4444]'
                        : meterPct > 65
                          ? 'bg-amber-400'
                          : 'bg-[#22C55E]'
                    }`}
                    style={{ width: `${meterPct}%` }}
                  />
                </div>
              </div>
            </div>

            <div className="rounded-lg border border-[#262B34] bg-[#161B23] p-3.5 space-y-2.5">
              <div className="text-xs font-semibold uppercase tracking-wide text-[#94A3B8]">
                Enregistrement test (5 s)
              </div>
              {!testing ? (
                <button
                  type="button"
                  onClick={run5SecTest}
                  className="flex w-full items-center justify-center gap-2 rounded-lg bg-[#3B82F6] py-2 text-xs font-semibold text-white hover:bg-[#2563EB]"
                >
                  <Play className="h-3.5 w-3.5" />
                  <span>Tester 5 s (image + son)</span>
                </button>
              ) : (
                <button
                  type="button"
                  onClick={stopTestEarly}
                  className="flex w-full items-center justify-center gap-2 rounded-lg bg-[#E53935] py-2 text-xs font-semibold text-white"
                >
                  <Square className="h-3.5 w-3.5" />
                  <span>Enregistrement test... {testSecondsLeft}s</span>
                </button>
              )}
            </div>

            <div className="rounded-lg border border-[#262B34] bg-[#161B23] p-3.5 space-y-2">
              <div className="text-xs font-semibold uppercase tracking-wide text-[#94A3B8]">
                Vérifications rapides
              </div>
              <CheckRow ok={cameraActive} label={cameraActive ? 'Caméra active' : 'Aucune caméra locale active'} />
              <CheckRow ok={micActive} label={micActive ? 'Microphone actif' : 'Microphone coupé'} />
              <CheckRow ok={isOnline} label={isOnline ? 'Connexion réseau disponible' : 'Mode hors ligne'} />
            </div>

            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onStartRecord();
                }}
                className="flex items-center justify-center gap-1.5 rounded-lg border border-[#3B82F6]/60 bg-[#3B82F6]/15 py-2.5 text-xs font-semibold text-[#93C5FD] hover:bg-[#3B82F6]/25"
              >
                <Video className="h-3.5 w-3.5" />
                <span>Enregistrer</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onStartLive();
                }}
                className="flex items-center justify-center gap-1.5 rounded-lg bg-[#E53935] py-2.5 text-xs font-semibold text-white hover:bg-[#DC2626]"
              >
                <Radio className="h-3.5 w-3.5" />
                <span>Lancer le Live</span>
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
