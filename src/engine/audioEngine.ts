import {
  AudioChannelId,
  AudioChannelState,
  AudioFilterSettings,
  AudioMeterSnapshot,
} from '../types/studio';

interface ChannelNodes {
  source: MediaStreamAudioSourceNode | null;
  inputGain: GainNode;
  highPass: BiquadFilterNode;
  lowPass: BiquadFilterNode;
  eqBass: BiquadFilterNode;
  eqMid: BiquadFilterNode;
  eqTreble: BiquadFilterNode;
  preGateAnalyser: AnalyserNode;
  gateGain: GainNode;
  compressor: DynamicsCompressorNode;
  faderGain: GainNode;
  monitorGain: GainNode;
  postAnalyser: AnalyserNode;
  gateBuf: Float32Array<ArrayBuffer>;
  timeBuf: Float32Array<ArrayBuffer>;
  freqBuf: Uint8Array<ArrayBuffer>;
  peakHoldDb: number;
  peakHoldAt: number;
  gateClosed: boolean;
}

function dbToLinear(db: number): number {
  return Math.pow(10, db / 20);
}

function linearToDb(value: number): number {
  if (value <= 0.0001) return -60;
  return Math.max(-60, Math.min(6, 20 * Math.log10(value)));
}

export class StudioAudioEngine {
  private ctx: AudioContext | null = null;
  private masterDest: MediaStreamAudioDestinationNode | null = null;
  private masterBusGain: GainNode | null = null;
  private monitorBusGain: GainNode | null = null;
  private rawBroadcastDest: MediaStreamAudioDestinationNode | null = null;
  private studioOutGain = 1.0;
  private studioOutMuted = false;
  private monitorOutGain = 1.0;
  private monitorOutMuted = false;
  private channels = new Map<AudioChannelId, ChannelNodes>();
  private channelConfigs = new Map<AudioChannelId, AudioChannelState>();
  private guestSources = new Map<string, MediaStreamAudioSourceNode>();
  private mediaElementSources = new WeakMap<
    HTMLMediaElement,
    MediaElementAudioSourceNode
  >();
  private mediaElementGains = new Map<string, GainNode>();

  public setBusGains(opts: {
    studioOutGain?: number;
    studioOutMuted?: boolean;
    monitorGain?: number;
    monitorMuted?: boolean;
  }): void {
    if (typeof opts.studioOutGain === 'number') {
      this.studioOutGain = Math.max(0, Math.min(2.0, opts.studioOutGain));
    }
    if (typeof opts.studioOutMuted === 'boolean') {
      this.studioOutMuted = opts.studioOutMuted;
    }
    if (typeof opts.monitorGain === 'number') {
      this.monitorOutGain = Math.max(0, Math.min(2.0, opts.monitorGain));
    }
    if (typeof opts.monitorMuted === 'boolean') {
      this.monitorOutMuted = opts.monitorMuted;
    }
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    if (this.masterBusGain) {
      this.masterBusGain.gain.setTargetAtTime(
        this.studioOutMuted ? 0 : this.studioOutGain,
        now,
        0.02
      );
    }
    if (this.monitorBusGain) {
      this.monitorBusGain.gain.setTargetAtTime(
        this.monitorOutMuted ? 0 : this.monitorOutGain,
        now,
        0.02
      );
    }
  }

  public attachMediaElement(
    key: string,
    el: HTMLMediaElement,
    volume = 0.9,
    muted = false
  ): void {
    const ctx = this.ensureContext();
    let src = this.mediaElementSources.get(el);
    if (!src) {
      try {
        src = ctx.createMediaElementSource(el);
        this.mediaElementSources.set(el, src);
      } catch {
        return;
      }
    }
    let gain = this.mediaElementGains.get(key);
    if (!gain) {
      gain = ctx.createGain();
      src.connect(gain);
      if (this.masterBusGain) {
        gain.connect(this.masterBusGain);
      }
      if (this.rawBroadcastDest) {
        gain.connect(this.rawBroadcastDest);
      }
      if (this.monitorBusGain) {
        gain.connect(this.monitorBusGain);
      }
      this.mediaElementGains.set(key, gain);
    }
    el.muted = false;
    el.volume = 1;
    const target = muted ? 0 : Math.max(0, Math.min(1, volume));
    gain.gain.setTargetAtTime(target, ctx.currentTime, muted ? 0.005 : 0.02);
  }

  public setMediaElementVolume(
    key: string,
    volume: number,
    muted: boolean
  ): void {
    const gain = this.mediaElementGains.get(key);
    if (!gain || !this.ctx) return;
    const target = muted ? 0 : Math.max(0, Math.min(1, volume));
    gain.gain.setTargetAtTime(target, this.ctx.currentTime, muted ? 0.005 : 0.02);
  }

  public detachMediaElement(key: string): void {
    const gain = this.mediaElementGains.get(key);
    if (gain) {
      try {
        gain.disconnect();
      } catch {
        // ignore
      }
      this.mediaElementGains.delete(key);
    }
  }

  public attachGuestStream(guestId: string, stream: MediaStream): void {
    if (stream.getAudioTracks().length === 0) return;
    const ctx = this.ensureContext();
    this.detachGuestStream(guestId);
    const audioOnly = new MediaStream(stream.getAudioTracks());
    const src = ctx.createMediaStreamSource(audioOnly);
    if (this.masterBusGain) {
      src.connect(this.masterBusGain);
    }
    if (this.rawBroadcastDest) {
      src.connect(this.rawBroadcastDest);
    }
    if (this.monitorBusGain) {
      src.connect(this.monitorBusGain);
    }
    this.guestSources.set(guestId, src);
  }

  public detachGuestStream(guestId: string): void {
    const src = this.guestSources.get(guestId);
    if (src) {
      try {
        src.disconnect();
      } catch {
        // ignore
      }
      this.guestSources.delete(guestId);
    }
  }

  private ensureContext(): AudioContext {
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext })
          .webkitAudioContext;
      this.ctx = new AudioCtx({ latencyHint: 'interactive' });
      this.masterDest = this.ctx.createMediaStreamDestination();
      this.rawBroadcastDest = this.ctx.createMediaStreamDestination();
      this.masterBusGain = this.ctx.createGain();
      this.masterBusGain.gain.value = this.studioOutMuted ? 0 : this.studioOutGain;
      this.masterBusGain.connect(this.masterDest);

      this.monitorBusGain = this.ctx.createGain();
      this.monitorBusGain.gain.value = this.monitorOutMuted ? 0 : this.monitorOutGain;
      this.monitorBusGain.connect(this.ctx.destination);
    }
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume();
    }
    return this.ctx;
  }

  private ensureChannel(id: AudioChannelId): ChannelNodes {
    const existing = this.channels.get(id);
    if (existing) return existing;

    const ctx = this.ensureContext();

    const inputGain = ctx.createGain();
    const highPass = ctx.createBiquadFilter();
    highPass.type = 'highpass';
    highPass.Q.value = 0.707;

    const lowPass = ctx.createBiquadFilter();
    lowPass.type = 'lowpass';
    lowPass.Q.value = 0.707;

    const eqBass = ctx.createBiquadFilter();
    eqBass.type = 'lowshelf';
    eqBass.frequency.value = 180;

    const eqMid = ctx.createBiquadFilter();
    eqMid.type = 'peaking';
    eqMid.frequency.value = 1200;
    eqMid.Q.value = 1.1;

    const eqTreble = ctx.createBiquadFilter();
    eqTreble.type = 'highshelf';
    eqTreble.frequency.value = 4800;

    const preGateAnalyser = ctx.createAnalyser();
    preGateAnalyser.fftSize = 256;
    preGateAnalyser.smoothingTimeConstant = 0.25;

    const gateGain = ctx.createGain();
    gateGain.gain.value = 1;

    const compressor = ctx.createDynamicsCompressor();
    compressor.attack.value = 0.008;
    compressor.release.value = 0.14;
    compressor.knee.value = 8;

    const faderGain = ctx.createGain();
    const monitorGain = ctx.createGain();
    monitorGain.gain.value = 0;

    const postAnalyser = ctx.createAnalyser();
    postAnalyser.fftSize = 512;
    postAnalyser.smoothingTimeConstant = 0.7;

    // Wire DSP processing chain
    inputGain.connect(highPass);
    highPass.connect(lowPass);
    lowPass.connect(eqBass);
    eqBass.connect(eqMid);
    eqMid.connect(eqTreble);
    eqTreble.connect(preGateAnalyser);
    preGateAnalyser.connect(gateGain);
    gateGain.connect(compressor);
    compressor.connect(faderGain);
    faderGain.connect(postAnalyser);

    // Route independently to Master Output, Raw Broadcast Mix (Radio/TV), and Local Monitor Bus
    if (this.masterBusGain) {
      faderGain.connect(this.masterBusGain);
    }
    if (this.rawBroadcastDest) {
      faderGain.connect(this.rawBroadcastDest);
    }
    faderGain.connect(monitorGain);
    if (this.monitorBusGain) {
      monitorGain.connect(this.monitorBusGain);
    }

    const nodes: ChannelNodes = {
      source: null,
      inputGain,
      highPass,
      lowPass,
      eqBass,
      eqMid,
      eqTreble,
      preGateAnalyser,
      gateGain,
      compressor,
      faderGain,
      monitorGain,
      postAnalyser,
      gateBuf: new Float32Array(preGateAnalyser.fftSize) as Float32Array<ArrayBuffer>,
      timeBuf: new Float32Array(postAnalyser.fftSize) as Float32Array<ArrayBuffer>,
      freqBuf: new Uint8Array(postAnalyser.frequencyBinCount) as Uint8Array<ArrayBuffer>,
      peakHoldDb: -60,
      peakHoldAt: 0,
      gateClosed: false,
    };

    this.channels.set(id, nodes);

    const savedCfg = this.channelConfigs.get(id);
    if (savedCfg) {
      this.applyChannelConfig(id, savedCfg);
    }

    return nodes;
  }

  public attachStream(id: AudioChannelId, stream: MediaStream | null): boolean {
    if (!stream || stream.getAudioTracks().length === 0) {
      this.detachStream(id);
      return false;
    }

    const ctx = this.ensureContext();
    const nodes = this.ensureChannel(id);
    if (nodes.source) {
      try {
        nodes.source.disconnect();
      } catch {
        // ignore already disconnected
      }
      nodes.source = null;
    }

    const audioOnlyStream = new MediaStream(stream.getAudioTracks());
    const source = ctx.createMediaStreamSource(audioOnlyStream);
    source.connect(nodes.inputGain);
    nodes.source = source;
    return true;
  }

  public detachStream(id: AudioChannelId): void {
    const nodes = this.channels.get(id);
    if (nodes?.source) {
      try {
        nodes.source.disconnect();
      } catch {
        // ignore
      }
      nodes.source = null;
    }
  }

  public applyChannelConfig(id: AudioChannelId, config: AudioChannelState): void {
    this.channelConfigs.set(id, config);
    const nodes = this.channels.get(id);
    if (!nodes || !this.ctx) return;

    const now = this.ctx.currentTime;
    const f = config.filters;

    nodes.inputGain.gain.setTargetAtTime(dbToLinear(f.gainDb), now, 0.02);
    nodes.highPass.frequency.setTargetAtTime(
      f.highPassEnabled ? Math.max(20, f.highPassFreq) : 10,
      now,
      0.02
    );
    nodes.lowPass.frequency.setTargetAtTime(
      f.lowPassEnabled ? Math.min(20000, f.lowPassFreq) : 22050,
      now,
      0.02
    );

    nodes.eqBass.gain.setTargetAtTime(f.eqEnabled ? f.eqBassDb : 0, now, 0.02);
    nodes.eqMid.gain.setTargetAtTime(f.eqEnabled ? f.eqMidDb : 0, now, 0.02);
    nodes.eqTreble.gain.setTargetAtTime(
      f.eqEnabled ? f.eqTrebleDb : 0,
      now,
      0.02
    );

    nodes.compressor.threshold.setTargetAtTime(
      f.compressorEnabled ? f.compressorThresholdDb : 0,
      now,
      0.02
    );
    nodes.compressor.ratio.setTargetAtTime(
      f.compressorEnabled ? Math.max(1, f.compressorRatio) : 1,
      now,
      0.02
    );

    const faderVal = config.muted ? 0 : config.volume;
    nodes.faderGain.gain.setTargetAtTime(faderVal, now, 0.015);
    nodes.monitorGain.gain.setTargetAtTime(
      config.monitoring && !config.muted ? 0.7 : 0,
      now,
      0.02
    );
  }

  public applyFilters(id: AudioChannelId, filters: AudioFilterSettings): void {
    const existing = this.channelConfigs.get(id);
    if (!existing) return;
    this.applyChannelConfig(id, { ...existing, filters });
  }

  public resume(): void {
    if (this.ctx && this.ctx.state === 'suspended') {
      void this.ctx.resume();
    }
  }

  public getMasterAudioStream(): MediaStream | null {
    return this.masterDest ? this.masterDest.stream : null;
  }

  public ensureMasterAudioStream(): MediaStream | null {
    try {
      const ctx = this.ensureContext();
      if (ctx.state === 'suspended') {
        void ctx.resume();
      }
      return this.masterDest ? this.masterDest.stream : null;
    } catch {
      return null;
    }
  }

  /**
   * Captures live mixed studio audio (mic + media/MP3/video + duplex guests)
   * as downsampled Int16LE PCM frames for universal WebSocket playback (Chrome,
   * Firefox, Edge, Safari/iOS). Returns a cleanup stop() function.
   */
  public startMasterPcmTap(
    onChunk: (pcmInt16: Int16Array, level: number) => void,
    targetSampleRate = 24000,
    getOutputGain?: () => number,
    channels: 1 | 2 = 1
  ): { stop: () => void; sampleRate: number; channels: 1 | 2 } | null {
    const ctx = this.ensureContext();
    const stream = this.rawBroadcastDest ? this.rawBroadcastDest.stream : this.masterDest?.stream;
    if (!stream || !ctx || stream.getAudioTracks().length === 0) {
      return null;
    }
    const source = ctx.createMediaStreamSource(stream);
    const bufferSize = 4096;
    const processor = ctx.createScriptProcessor(bufferSize, 2, 1);
    const silentGain = ctx.createGain();
    silentGain.gain.value = 0;

    const srcRate = ctx.sampleRate;
    const ratio = srcRate / targetSampleRate;
    const outChannels: 1 | 2 = channels === 2 ? 2 : 1;

    processor.onaudioprocess = (ev) => {
      const left = ev.inputBuffer.getChannelData(0);
      const right = ev.inputBuffer.numberOfChannels > 1 ? ev.inputBuffer.getChannelData(1) : left;
      const frames = Math.max(1, Math.floor(left.length / ratio));
      const pcm = new Int16Array(frames * outChannels);
      const busGain = getOutputGain ? Math.max(0, Math.min(2.5, getOutputGain())) : 1.0;
      let sumSq = 0;
      const softClip = (v: number) => {
        let s = v * busGain;
        if (s > 0.9 || s < -0.9) s = Math.tanh(s);
        return Math.max(-1, Math.min(1, s));
      };
      for (let i = 0; i < frames; i++) {
        const start = Math.floor(i * ratio);
        const end = Math.min(left.length, Math.max(start + 1, Math.floor((i + 1) * ratio)));
        const count = end - start;
        if (outChannels === 2) {
          let accL = 0;
          let accR = 0;
          for (let j = start; j < end; j++) {
            accL += left[j];
            accR += right[j];
          }
          const sL = softClip(accL / count);
          const sR = softClip(accR / count);
          sumSq += 0.5 * (sL * sL + sR * sR);
          pcm[i * 2] = sL < 0 ? Math.round(sL * 32768) : Math.round(sL * 32767);
          pcm[i * 2 + 1] = sR < 0 ? Math.round(sR * 32768) : Math.round(sR * 32767);
        } else {
          let acc = 0;
          for (let j = start; j < end; j++) {
            acc += 0.5 * (left[j] + right[j]);
          }
          const sample = softClip(acc / count);
          sumSq += sample * sample;
          pcm[i] = sample < 0 ? Math.round(sample * 32768) : Math.round(sample * 32767);
        }
      }
      const rms = Math.min(1, Math.sqrt(sumSq / frames) * 3.2);
      onChunk(pcm, rms);
    };

    source.connect(processor);
    processor.connect(silentGain);
    silentGain.connect(ctx.destination);

    return {
      sampleRate: targetSampleRate,
      channels: outChannels,
      stop: () => {
        try {
          processor.onaudioprocess = null;
          source.disconnect();
          processor.disconnect();
          silentGain.disconnect();
        } catch {
          // ignore
        }
      },
    };
  }

  public async setOutputDevice(deviceId: string): Promise<boolean> {
    const ctx = this.ensureContext() as AudioContext & {
      setSinkId?: (id: string) => Promise<void>;
    };
    if (typeof ctx.setSinkId !== 'function') {
      return false;
    }
    try {
      await ctx.setSinkId(deviceId || '');
      return true;
    } catch {
      return false;
    }
  }

  public sampleMeter(id: AudioChannelId): AudioMeterSnapshot {
    const nodes = this.channels.get(id);
    const config = this.channelConfigs.get(id);

    if (!nodes || !this.ctx) {
      return {
        peakDb: -60,
        rmsDb: -60,
        peakHoldDb: -60,
        reductionDb: 0,
        gateClosed: false,
        waveform: new Float32Array(128),
        spectrum: new Uint8Array(64),
      };
    }

    // Real-time noise gate envelope follower
    const f = config?.filters;
    if (f?.noiseGateEnabled && nodes.source) {
      nodes.preGateAnalyser.getFloatTimeDomainData(nodes.gateBuf);
      let sumSq = 0;
      for (let i = 0; i < nodes.gateBuf.length; i++) {
        sumSq += nodes.gateBuf[i] * nodes.gateBuf[i];
      }
      const preRms = Math.sqrt(sumSq / nodes.gateBuf.length);
      const preDb = linearToDb(preRms);
      const shouldClose = preDb < f.noiseGateThresholdDb;
      nodes.gateClosed = shouldClose;
      const target = shouldClose ? 0.02 : 1;
      nodes.gateGain.gain.setTargetAtTime(
        target,
        this.ctx.currentTime,
        shouldClose ? 0.08 : 0.008
      );
    } else {
      nodes.gateClosed = false;
      nodes.gateGain.gain.setTargetAtTime(1, this.ctx.currentTime, 0.01);
    }

    // Post-fader metering
    nodes.postAnalyser.getFloatTimeDomainData(nodes.timeBuf);
    nodes.postAnalyser.getByteFrequencyData(nodes.freqBuf);

    let peak = 0;
    let sum = 0;
    for (let i = 0; i < nodes.timeBuf.length; i++) {
      const s = Math.abs(nodes.timeBuf[i]);
      if (s > peak) peak = s;
      sum += s * s;
    }

    const rms = Math.sqrt(sum / nodes.timeBuf.length);
    const peakDb = linearToDb(peak);
    const rmsDb = linearToDb(rms);

    const nowMs = performance.now();
    if (peakDb >= nodes.peakHoldDb || nowMs - nodes.peakHoldAt > 1400) {
      nodes.peakHoldDb = peakDb;
      nodes.peakHoldAt = nowMs;
    }

    const reductionDb = f?.compressorEnabled ? nodes.compressor.reduction : 0;

    return {
      peakDb,
      rmsDb,
      peakHoldDb: nodes.peakHoldDb,
      reductionDb,
      gateClosed: nodes.gateClosed,
      waveform: nodes.timeBuf,
      spectrum: nodes.freqBuf,
    };
  }

  public isChannelActive(id: AudioChannelId): boolean {
    const nodes = this.channels.get(id);
    return !!nodes?.source;
  }

  public dispose(): void {
    this.channels.forEach((_, id) => this.detachStream(id));
    this.channels.clear();
    this.mediaElementGains.forEach((_, key) => this.detachMediaElement(key));
    this.mediaElementGains.clear();
    if (this.ctx) {
      void this.ctx.close();
      this.ctx = null;
      this.masterDest = null;
    }
  }
}
