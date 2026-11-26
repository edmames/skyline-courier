// Procedural WebAudio synthesizer for engine hum, slipstream wind, and flight effects.

function createNoiseBuffer(ctx, durationSeconds = 2.0) {
  const sampleCount = Math.floor(ctx.sampleRate * durationSeconds);
  const buffer = ctx.createBuffer(1, sampleCount, ctx.sampleRate);
  const channel = buffer.getChannelData(0);
  let brown = 0;
  for (let i = 0; i < sampleCount; i++) {
    const white = Math.random() * 2 - 1;
    brown = (brown + 0.04 * white) / 1.04;
    channel[i] = white * 0.55 + brown * 1.45;
  }
  return buffer;
}

export function createFlightAudio() {
  let ctx = null;
  let masterGain = null;
  let noiseBuffer = null;
  let engineOscPrimary = null;
  let engineOscHarmonic = null;
  let bladeLfo = null;
  let bladeLfoGain = null;
  let engineFilter = null;
  let engineGain = null;
  let windFilter = null;
  let windGain = null;
  let rollFilter = null;
  let rollGain = null;
  let muted = false;
  let stallBeepTimer = 0;
  let ready = false;

  function unlock() {
    if (ready) {
      if (ctx && ctx.state === 'suspended') {
        ctx.resume().catch(() => {});
      }
      return;
    }

    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;

    try {
      ctx = new AudioCtx();
      noiseBuffer = createNoiseBuffer(ctx, 2.2);

      masterGain = ctx.createGain();
      masterGain.gain.value = muted ? 0 : 0.36;
      masterGain.connect(ctx.destination);

      // Piston mail-plane engine: fundamental sawtooth + octave/fifth triangle + propeller pulse
      engineFilter = ctx.createBiquadFilter();
      engineFilter.type = 'lowpass';
      engineFilter.frequency.value = 220;
      engineFilter.Q.value = 1.8;

      engineGain = ctx.createGain();
      engineGain.gain.value = 0.001;

      engineOscPrimary = ctx.createOscillator();
      engineOscPrimary.type = 'sawtooth';
      engineOscPrimary.frequency.value = 58;

      engineOscHarmonic = ctx.createOscillator();
      engineOscHarmonic.type = 'triangle';
      engineOscHarmonic.frequency.value = 116;

      const harmonicMix = ctx.createGain();
      harmonicMix.gain.value = 0.55;

      bladeLfo = ctx.createOscillator();
      bladeLfo.type = 'sine';
      bladeLfo.frequency.value = 18;

      bladeLfoGain = ctx.createGain();
      bladeLfoGain.gain.value = 0.04;

      engineOscPrimary.connect(engineFilter);
      engineOscHarmonic.connect(harmonicMix);
      harmonicMix.connect(engineFilter);
      engineFilter.connect(engineGain);
      bladeLfo.connect(bladeLfoGain);
      bladeLfoGain.connect(engineGain.gain);
      engineGain.connect(masterGain);

      engineOscPrimary.start();
      engineOscHarmonic.start();
      bladeLfo.start();

      // Slipstream wind rush
      const windSource = ctx.createBufferSource();
      windSource.buffer = noiseBuffer;
      windSource.loop = true;

      windFilter = ctx.createBiquadFilter();
      windFilter.type = 'bandpass';
      windFilter.frequency.value = 420;
      windFilter.Q.value = 0.9;

      windGain = ctx.createGain();
      windGain.gain.value = 0.001;

      windSource.connect(windFilter);
      windFilter.connect(windGain);
      windGain.connect(masterGain);
      windSource.start();

      // Runway tire rolling rumble
      const rollSource = ctx.createBufferSource();
      rollSource.buffer = noiseBuffer;
      rollSource.loop = true;

      rollFilter = ctx.createBiquadFilter();
      rollFilter.type = 'lowpass';
      rollFilter.frequency.value = 135;
      rollFilter.Q.value = 1.4;

      rollGain = ctx.createGain();
      rollGain.gain.value = 0.0;

      rollSource.connect(rollFilter);
      rollFilter.connect(rollGain);
      rollGain.connect(masterGain);
      rollSource.start();

      ready = true;
      if (ctx.state === 'suspended') {
        ctx.resume().catch(() => {});
      }
    } catch {
      ready = false;
    }
  }

  function updateFlightSound({
    rpm = 0.5,
    speed = 45,
    rollRate = 0,
    onGround = false,
    stallWarning = false,
    paused = false,
    active = true,
    dt = 0.016,
  }) {
    if (!ready || !ctx) return;
    const now = ctx.currentTime;
    const silent = muted || paused || !active;

    if (silent) {
      engineGain.gain.setTargetAtTime(0.0001, now, 0.06);
      windGain.gain.setTargetAtTime(0.0001, now, 0.06);
      rollGain.gain.setTargetAtTime(0.0001, now, 0.06);
      return;
    }

    const clampedRpm = Math.max(0, Math.min(1, rpm));
    const baseFreq = 46 + clampedRpm * 86;
    engineOscPrimary.frequency.setTargetAtTime(baseFreq, now, 0.05);
    engineOscHarmonic.frequency.setTargetAtTime(baseFreq * 2.01, now, 0.05);
    bladeLfo.frequency.setTargetAtTime(12 + clampedRpm * 28, now, 0.05);
    bladeLfoGain.gain.setTargetAtTime(0.018 + clampedRpm * 0.045, now, 0.06);
    engineFilter.frequency.setTargetAtTime(165 + clampedRpm * 460, now, 0.06);
    engineGain.gain.setTargetAtTime(0.055 + clampedRpm * 0.145, now, 0.06);

    const speedRatio = Math.max(0, Math.min(1.4, speed / 62));
    const turnLoad = Math.min(0.4, Math.abs(rollRate) * 0.16);
    windFilter.frequency.setTargetAtTime(260 + speedRatio * 760, now, 0.08);
    windGain.gain.setTargetAtTime(
      Math.min(0.22, speedRatio * speedRatio * 0.11 + turnLoad * 0.08),
      now,
      0.08
    );

    const groundRoll = onGround ? Math.max(0, Math.min(1, speed / 34)) : 0;
    rollFilter.frequency.setTargetAtTime(85 + groundRoll * 170, now, 0.05);
    rollGain.gain.setTargetAtTime(groundRoll * 0.2, now, 0.05);

    if (stallWarning && !onGround) {
      stallBeepTimer -= dt;
      if (stallBeepTimer <= 0) {
        stallBeepTimer = 0.28;
        playTone(780, 620, 0.11, 'square', 0.055);
      }
    } else {
      stallBeepTimer = 0;
    }
  }

  function playTone(startFreq, endFreq, duration, type = 'sine', volume = 0.14, delay = 0) {
    if (!ready || !ctx || muted) return;
    const start = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(startFreq, start);
    if (endFreq !== startFreq) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(20, endFreq), start + duration);
    }
    gain.gain.setValueAtTime(0.0001, start);
    gain.gain.linearRampToValueAtTime(volume, start + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0001, start + duration);
    osc.connect(gain);
    gain.connect(masterGain);
    osc.start(start);
    osc.stop(start + duration + 0.02);
  }

  function playNoiseBurst(filterFreq, duration, volume = 0.16, filterType = 'bandpass') {
    if (!ready || !ctx || !noiseBuffer || muted) return;
    const start = ctx.currentTime;
    const src = ctx.createBufferSource();
    src.buffer = noiseBuffer;
    const filter = ctx.createBiquadFilter();
    filter.type = filterType;
    filter.frequency.setValueAtTime(filterFreq, start);
    filter.Q.value = 1.2;
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(volume, start);
    gain.gain.exponentialRampToValueAtTime(0.0001, start + duration);
    src.connect(filter);
    filter.connect(gain);
    gain.connect(masterGain);
    src.start(start);
    src.stop(start + duration + 0.02);
  }

  function playRingChime(ringNumber = 1, totalRings = 8) {
    const semitoneLift = Math.min(12, (ringNumber - 1) * 1.5);
    const root = 523.25 * Math.pow(2, semitoneLift / 12);
    playTone(root, root, 0.28, 'triangle', 0.18, 0);
    playTone(root * 1.25, root * 1.25, 0.34, 'sine', 0.16, 0.055);
    playTone(root * 1.5, root * 1.5, 0.42, 'sine', 0.14, 0.11);
    if (ringNumber >= totalRings) {
      playTone(root * 2, root * 2, 0.55, 'triangle', 0.18, 0.18);
    }
  }

  function playParcelDrop() {
    playTone(320, 145, 0.14, 'triangle', 0.14, 0);
    playNoiseBurst(920, 0.16, 0.11, 'bandpass');
  }

  function playParcelLand({ hitZone = false, bullseye = false, inWater = false } = {}) {
    if (inWater) {
      playNoiseBurst(620, 0.34, 0.2, 'bandpass');
      playTone(190, 75, 0.22, 'sine', 0.12, 0);
      return;
    }
    // Soft parcel thump on island turf/sand
    playTone(135, 44, 0.2, 'sine', 0.24, 0);
    playNoiseBurst(240, 0.12, 0.12, 'lowpass');
    if (hitZone) {
      playTone(587.33, 587.33, 0.22, 'triangle', 0.16, 0.06);
      playTone(bullseye ? 880 : 783.99, bullseye ? 1046.5 : 783.99, 0.34, 'sine', 0.17, 0.13);
    }
  }

  function playTouchdown(grade = 'FIRM') {
    playNoiseBurst(1250, 0.14, 0.15, 'bandpass');
    playTone(115, 48, 0.18, 'sine', 0.2, 0);
    if (grade === 'SMOOTH') {
      playTone(523.25, 659.25, 0.28, 'sine', 0.13, 0.08);
      playTone(783.99, 783.99, 0.36, 'triangle', 0.13, 0.16);
    } else if (grade === 'ROUGH') {
      playNoiseBurst(320, 0.26, 0.22, 'lowpass');
    }
  }

  function playImpact(severity = 0.6) {
    const s = Math.max(0.2, Math.min(1, severity));
    playNoiseBurst(340, 0.42 * s + 0.15, 0.3 * s, 'lowpass');
    playTone(125, 34, 0.35, 'sawtooth', 0.22 * s, 0);
  }

  function playRefuelTick() {
    playTone(660, 880, 0.09, 'sine', 0.07, 0);
  }

  function toggleMute() {
    muted = !muted;
    if (ready && ctx && masterGain) {
      masterGain.gain.setTargetAtTime(muted ? 0 : 0.36, ctx.currentTime, 0.04);
    }
    return muted;
  }

  return {
    unlock,
    updateFlightSound,
    playRingChime,
    playParcelDrop,
    playParcelLand,
    playTouchdown,
    playImpact,
    playRefuelTick,
    toggleMute,
    isMuted: () => muted,
  };
}
