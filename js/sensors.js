/**
 * HG-01 // Phone-Native Physical Magic (Zero-Dependency ES Module)
 *
 * Provides:
 *  - Haptics          : Throttled, cross-platform tactile feedback patterns
 *  - CameraReflector  : Live WebGL2 camera reflection texture for AR Mirror Chrome
 *  - MotionController : Calibrated gyroscope tilt slosh + high-pass shake-to-reform
 */

const clamp = (v, min, max) => (v < min ? min : v > max ? max : v);

const nowMs = () =>
  typeof performance !== 'undefined' && typeof performance.now === 'function'
    ? performance.now()
    : Date.now();

/**
 * Normalize angle delta into [-180, 180] degrees so baseline wrapping never jumps.
 */
const angleDeltaDeg = (current, baseline) => {
  let d = current - baseline;
  while (d > 180) d -= 360;
  while (d < -180) d += 360;
  return d;
};

/**
 * Safely read current screen orientation angle in degrees (0, 90, -90/270, 180).
 */
const getScreenAngle = () => {
  if (typeof window === 'undefined') return 0;
  if (window.screen && window.screen.orientation && typeof window.screen.orientation.angle === 'number') {
    return window.screen.orientation.angle;
  }
  if (typeof window.orientation === 'number') {
    return window.orientation;
  }
  return 0;
};

// ============================================================================
// 1. HAPTICS
// ============================================================================

export class Haptics {
  static _lastTapMs = -Infinity;
  static _lastPatternMs = -Infinity;

  static _canVibrate() {
    if (typeof navigator === 'undefined' || typeof navigator.vibrate !== 'function') {
      return false;
    }
    if (typeof document !== 'undefined' && document.hidden) {
      return false;
    }
    return true;
  }

  static _trigger(pattern, cooldownMs, isTap = false) {
    if (!Haptics._canVibrate()) return false;

    const now = nowMs();
    if (isTap) {
      // Never spam rapid taps and don't clobber a stronger pulse that just fired
      if (now - Haptics._lastTapMs < cooldownMs || now - Haptics._lastPatternMs < 60) {
        return false;
      }
      Haptics._lastTapMs = now;
    } else {
      if (now - Haptics._lastPatternMs < cooldownMs) {
        return false;
      }
      Haptics._lastPatternMs = now;
    }

    try {
      return Boolean(navigator.vibrate(pattern));
    } catch (_) {
      return false;
    }
  }

  /** Crisp micro-tap for UI buttons, surface touches, and light ticks (>= 35ms cooldown). */
  static tap() {
    return Haptics._trigger(8, 38, true);
  }

  /** Resonant double-thump for radial ripple / shockwave impacts. */
  static shockwave() {
    return Haptics._trigger([16, 22, 32], 90);
  }

  /** Multi-stage shatter-and-reform cadence for sculpture regeneration. */
  static reform() {
    return Haptics._trigger([14, 26, 22, 28, 40], 180);
  }

  /** Quick elastic snap when a liquid mercury droplet detaches. */
  static dropDetach() {
    return Haptics._trigger([10, 16, 12], 60);
  }

  /** Solid crystalline lock-in pulse for freeze / pause toggles. */
  static freeze() {
    return Haptics._trigger([22, 16, 10], 80);
  }
}

// ============================================================================
// 2. CAMERA REFLECTOR (AR Mirror Chrome)
// ============================================================================

export class CameraReflector {
  /**
   * @param {WebGL2RenderingContext} gl
   */
  constructor(gl) {
    this.gl = gl || null;
    this.texture = null;

    this.active = false;
    this.facingMode = 'user';
    this.mix = 0.0;
    this.error = null;

    this.video = null;
    this.stream = null;

    this._reqId = 0;
    this._hasFrame = false;
    this._trackEndedHandlers = [];

    if (this.gl) {
      this._initTexture();
    }
  }

  _initTexture() {
    const gl = this.gl;
    const tex = gl.createTexture();
    if (!tex) return;

    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);

    const blackPixel = new Uint8Array([0, 0, 0, 255]);
    gl.texImage2D(
      gl.TEXTURE_2D,
      0,
      gl.RGBA,
      1,
      1,
      0,
      gl.RGBA,
      gl.UNSIGNED_BYTE,
      blackPixel
    );
    gl.bindTexture(gl.TEXTURE_2D, null);

    this.texture = tex;
  }

  _teardownMedia() {
    for (const { track, handler } of this._trackEndedHandlers) {
      try {
        track.removeEventListener('ended', handler);
      } catch (_) {
        // Ignore cleanup errors on already-disposed tracks
      }
    }
    this._trackEndedHandlers.length = 0;

    if (this.stream) {
      const tracks = this.stream.getTracks();
      for (let i = 0; i < tracks.length; i++) {
        try {
          tracks[i].stop();
        } catch (_) {
          // Ignore track stop errors
        }
      }
      this.stream = null;
    }

    if (this.video) {
      try {
        this.video.pause();
        this.video.srcObject = null;
        this.video.removeAttribute('src');
      } catch (_) {
        // Ignore video teardown errors
      }
      this.video = null;
    }
  }

  _stopStreamTracks(stream) {
    if (!stream) return;
    const tracks = stream.getTracks();
    for (let i = 0; i < tracks.length; i++) {
      try {
        tracks[i].stop();
      } catch (_) {
        // Ignore
      }
    }
  }

  _formatMediaError(err) {
    const name = err && err.name ? err.name : '';
    switch (name) {
      case 'NotAllowedError':
      case 'PermissionDeniedError':
        return 'Camera permission denied';
      case 'NotFoundError':
      case 'DevicesNotFoundError':
        return 'No camera device found';
      case 'NotReadableError':
      case 'TrackStartError':
        return 'Camera is busy or unreadable';
      case 'OverconstrainedError':
      case 'ConstraintNotSatisfiedError':
        return 'Requested camera mode unavailable';
      case 'SecurityError':
        return 'Camera blocked by browser security policy';
      case 'AbortError':
        return 'Camera startup interrupted';
      default:
        return (err && err.message) ? String(err.message) : 'Camera unavailable';
    }
  }

  /**
   * Toggle live camera reflection on or off.
   * @returns {Promise<boolean>} New active state
   */
  async toggle() {
    if (this.active) {
      this.stop();
      return false;
    }
    return this.start(this.facingMode);
  }

  /**
   * Start live camera capture for reflection mapping.
   * Never throws unhandled rejections; sets `this.error` and returns `false` on failure.
   * @param {'user'|'environment'} [facingMode='user']
   * @returns {Promise<boolean>}
   */
  async start(facingMode = 'user') {
    const targetFacing = facingMode === 'environment' ? 'environment' : 'user';
    const reqId = ++this._reqId;

    this.error = null;
    this.facingMode = targetFacing;

    if (
      typeof navigator === 'undefined' ||
      !navigator.mediaDevices ||
      typeof navigator.mediaDevices.getUserMedia !== 'function'
    ) {
      this.active = false;
      this.error = 'Camera API unavailable (HTTPS required)';
      return false;
    }

    // Release any existing camera before acquiring a new one (critical on iOS/Android)
    this._teardownMedia();

    const constraints = {
      video: {
        facingMode: { ideal: targetFacing },
        width: { ideal: 640 },
        height: { ideal: 480 },
      },
      audio: false,
    };

    let stream = null;
    try {
      stream = await navigator.mediaDevices.getUserMedia(constraints);

      // Guard against stop() or another start() called while getUserMedia was pending
      if (reqId !== this._reqId) {
        this._stopStreamTracks(stream);
        return false;
      }

      const video = document.createElement('video');
      video.setAttribute('playsinline', '');
      video.setAttribute('webkit-playsinline', '');
      video.setAttribute('muted', '');
      video.setAttribute('autoplay', '');
      video.playsInline = true;
      video.muted = true;
      video.autoplay = true;
      video.srcObject = stream;

      try {
        await video.play();
      } catch (playErr) {
        // If aborted by a subsequent stop()/start(), exit cleanly
        if (reqId !== this._reqId) {
          this._stopStreamTracks(stream);
          video.srcObject = null;
          return false;
        }
        throw playErr;
      }

      if (reqId !== this._reqId) {
        try {
          video.pause();
          video.srcObject = null;
        } catch (_) {
          // Ignore
        }
        this._stopStreamTracks(stream);
        return false;
      }

      // Listen for OS-initiated track termination (e.g., backgrounding / phone call)
      const videoTracks = stream.getVideoTracks();
      for (let i = 0; i < videoTracks.length; i++) {
        const track = videoTracks[i];
        const onEnded = () => {
          if (this.stream === stream) {
            this.stop();
          }
        };
        track.addEventListener('ended', onEnded, { once: true });
        this._trackEndedHandlers.push({ track, handler: onEnded });
      }

      this.stream = stream;
      this.video = video;
      this.active = true;
      this.error = null;
      return true;
    } catch (err) {
      if (stream) {
        this._stopStreamTracks(stream);
      }
      if (reqId === this._reqId) {
        this._teardownMedia();
        this.active = false;
        this.error = this._formatMediaError(err);
      }
      return false;
    }
  }

  /**
   * Stop camera capture and release all media tracks and video references.
   * `this.mix` smoothly crossfades back to 0 in `update(dt)`.
   */
  stop() {
    this._reqId++;
    this._teardownMedia();
    this.active = false;
  }

  /**
   * Flip between front ('user') and rear ('environment') cameras.
   * Restarts capture immediately if active; otherwise stores preference.
   * @returns {Promise<boolean>}
   */
  async flipFacing() {
    const nextFacing = this.facingMode === 'user' ? 'environment' : 'user';
    if (this.active) {
      return this.start(nextFacing);
    }
    this.facingMode = nextFacing;
    return false;
  }

  /**
   * Smoothly update reflection blend factor and upload latest video frame into WebGL2 texture.
   * @param {number} dt Frame delta in seconds
   * @returns {number} Current smoothed mix value in [0, 1]
   */
  update(dt) {
    const safeDt = Number.isFinite(dt) && dt > 0 ? Math.min(dt, 0.1) : 1 / 60;

    if (
      this.active &&
      this.video &&
      this.video.readyState >= 2 &&
      this.video.videoWidth > 0 &&
      this.video.videoHeight > 0 &&
      this.gl &&
      this.texture
    ) {
      try {
        const gl = this.gl;
        gl.bindTexture(gl.TEXTURE_2D, this.texture);
        gl.texImage2D(
          gl.TEXTURE_2D,
          0,
          gl.RGBA,
          gl.RGBA,
          gl.UNSIGNED_BYTE,
          this.video
        );
        this._hasFrame = true;
      } catch (_) {
        // Ignore transient decode errors while camera stream settles
      }
    }

    const target = this.active && (!this.video || this._hasFrame) ? 1.0 : 0.0;
    const alpha = 1.0 - Math.exp(-7.5 * safeDt);
    this.mix += (target - this.mix) * alpha;

    if (Math.abs(target - this.mix) < 0.001) {
      this.mix = target;
      if (target === 0.0) {
        this._hasFrame = false;
      }
    }

    this.mix = clamp(this.mix, 0.0, 1.0);
    return this.mix;
  }

  /**
   * Fully release camera stream and GPU texture.
   */
  dispose() {
    this.stop();
    if (this.gl && this.texture) {
      try {
        this.gl.deleteTexture(this.texture);
      } catch (_) {
        // Ignore if context is already lost
      }
      this.texture = null;
    }
  }
}

// ============================================================================
// 3. MOTION CONTROLLER (Gyroscope Tilt Slosh + Shake-to-Reform)
// ============================================================================

export class MotionController {
  /**
   * @param {{ onShake?: () => void }} [options]
   */
  constructor({ onShake } = {}) {
    this._onShake = typeof onShake === 'function' ? onShake : null;

    this.enabled = false;
    this.supported =
      typeof window !== 'undefined' &&
      ('DeviceOrientationEvent' in window || 'DeviceMotionEvent' in window);

    this.tiltX = 0.0;
    this.tiltY = 0.0;
    this.shakeCooldown = 0.0;

    // Internal tilt targets & baseline calibration state
    this._targetX = 0.0;
    this._targetY = 0.0;
    this._calibrated = false;
    this._baseX = 0.0;
    this._baseY = 0.0;
    this._lastScreenAngle = 0;

    // High-pass filter state for shake detection
    this._hasAccel = false;
    this._lpAx = 0.0;
    this._lpAy = 0.0;
    this._lpAz = 0.0;

    this._orientationAttached = false;
    this._motionAttached = false;
    this._reqId = 0;

    this._handleOrientation = this._handleOrientation.bind(this);
    this._handleMotion = this._handleMotion.bind(this);
  }

  /**
   * Re-zero the neutral tilt baseline on the next valid orientation sample.
   */
  recalibrate() {
    this._calibrated = false;
  }

  /**
   * Request iOS 13+ sensor permissions (must be called inside a user gesture)
   * and attach gyroscope + accelerometer listeners.
   * @returns {Promise<boolean>} Whether motion tracking is now enabled
   */
  async enable() {
    if (!this.supported) return false;
    if (this.enabled) return true;

    const reqId = ++this._reqId;

    let orientationAllowed = 'DeviceOrientationEvent' in window;
    let motionAllowed = 'DeviceMotionEvent' in window;

    const needsOriPerm =
      typeof DeviceOrientationEvent !== 'undefined' &&
      typeof DeviceOrientationEvent.requestPermission === 'function';
    const needsMotPerm =
      typeof DeviceMotionEvent !== 'undefined' &&
      typeof DeviceMotionEvent.requestPermission === 'function';

    if (needsOriPerm || needsMotPerm) {
      // Invoke both permission requests synchronously inside the active user gesture
      const safeRequest = (EventCtor) => {
        try {
          return Promise.resolve(EventCtor.requestPermission()).catch(() => 'denied');
        } catch (_) {
          return Promise.resolve('denied');
        }
      };

      const oriPromise = needsOriPerm
        ? safeRequest(DeviceOrientationEvent)
        : Promise.resolve(orientationAllowed ? 'granted' : 'denied');

      const motPromise = needsMotPerm
        ? safeRequest(DeviceMotionEvent)
        : Promise.resolve(motionAllowed ? 'granted' : 'denied');

      try {
        const [oriResult, motResult] = await Promise.all([oriPromise, motPromise]);
        if (reqId !== this._reqId) return false;
        orientationAllowed = oriResult === 'granted';
        motionAllowed = motResult === 'granted';
      } catch (_) {
        return false;
      }

      if (!orientationAllowed && !motionAllowed) {
        return false;
      }
    }

    if (reqId !== this._reqId) return false;

    this._calibrated = false;
    this._targetX = 0.0;
    this._targetY = 0.0;
    this._hasAccel = false;
    this._lpAx = 0.0;
    this._lpAy = 0.0;
    this._lpAz = 0.0;
    this._lastScreenAngle = getScreenAngle();

    if (orientationAllowed && !this._orientationAttached) {
      window.addEventListener('deviceorientation', this._handleOrientation, { passive: true });
      this._orientationAttached = true;
    }

    if (motionAllowed && !this._motionAttached) {
      window.addEventListener('devicemotion', this._handleMotion, { passive: true });
      this._motionAttached = true;
    }

    this.enabled = this._orientationAttached || this._motionAttached;
    return this.enabled;
  }

  /**
   * Detach all motion listeners and reset tilt targets to neutral (0, 0).
   */
  disable() {
    this._reqId++;
    if (typeof window !== 'undefined') {
      if (this._orientationAttached) {
        window.removeEventListener('deviceorientation', this._handleOrientation);
        this._orientationAttached = false;
      }
      if (this._motionAttached) {
        window.removeEventListener('devicemotion', this._handleMotion);
        this._motionAttached = false;
      }
    }

    this.enabled = false;
    this._targetX = 0.0;
    this._targetY = 0.0;
    this._calibrated = false;
    this._hasAccel = false;
  }

  /**
   * Toggle gyroscope + shake sensing on or off.
   * @returns {Promise<boolean>} New enabled state
   */
  async toggle() {
    if (this.enabled) {
      this.disable();
      return false;
    }
    return this.enable();
  }

  _handleOrientation(e) {
    if (!this.enabled) return;
    if (e.beta == null || e.gamma == null) return;

    const beta = Number(e.beta);
    const gamma = Number(e.gamma);
    if (!Number.isFinite(beta) || !Number.isFinite(gamma)) return;

    // Remap pitch/roll axes cleanly according to current screen orientation
    const angle = getScreenAngle();
    let rawX = gamma;
    let rawY = beta;

    if (angle === 90) {
      rawX = beta;
      rawY = -gamma;
    } else if (angle === -90 || angle === 270) {
      rawX = -beta;
      rawY = gamma;
    } else if (angle === 180) {
      rawX = -gamma;
      rawY = -beta;
    }

    // Calibrate neutral baseline on first valid reading (or after screen rotation)
    // so holding the phone naturally (~45deg) yields zero tilt.
    if (!this._calibrated || angle !== this._lastScreenAngle) {
      this._baseX = rawX;
      this._baseY = rawY;
      this._lastScreenAngle = angle;
      this._calibrated = true;
      this._targetX = 0.0;
      this._targetY = 0.0;
      return;
    }

    const dx = angleDeltaDeg(rawX, this._baseX);
    const dy = angleDeltaDeg(rawY, this._baseY);

    const maxTiltDeg = 32.0;
    this._targetX = clamp(dx / maxTiltDeg, -1.0, 1.0);
    this._targetY = clamp(dy / maxTiltDeg, -1.0, 1.0);
  }

  _handleMotion(e) {
    if (!this.enabled) return;

    const lin = e.acceleration;
    const grav = e.accelerationIncludingGravity;

    let ax = null;
    let ay = null;
    let az = null;
    let includesGravity = false;

    if (lin && lin.x != null && lin.y != null && lin.z != null) {
      ax = Number(lin.x);
      ay = Number(lin.y);
      az = Number(lin.z);
    } else if (grav && grav.x != null && grav.y != null && grav.z != null) {
      ax = Number(grav.x);
      ay = Number(grav.y);
      az = Number(grav.z);
      includesGravity = true;
    } else {
      return;
    }

    if (!Number.isFinite(ax) || !Number.isFinite(ay) || !Number.isFinite(az)) {
      return;
    }

    // Prime low-pass state on first sample to prevent initial gravity spike
    if (!this._hasAccel) {
      this._lpAx = ax;
      this._lpAy = ay;
      this._lpAz = az;
      this._hasAccel = true;
      return;
    }

    // High-pass linear acceleration: strips gravity (when present) and sensor DC bias
    const lpAlpha = includesGravity ? 0.82 : 0.92;
    this._lpAx = lpAlpha * this._lpAx + (1.0 - lpAlpha) * ax;
    this._lpAy = lpAlpha * this._lpAy + (1.0 - lpAlpha) * ay;
    this._lpAz = lpAlpha * this._lpAz + (1.0 - lpAlpha) * az;

    const hx = ax - this._lpAx;
    const hy = ay - this._lpAy;
    const hz = az - this._lpAz;
    const magnitude = Math.hypot(hx, hy, hz);

    if (magnitude > 17.5 && this.shakeCooldown <= 0.0) {
      this.shakeCooldown = 1.1;
      Haptics.reform();
      if (this._onShake) {
        try {
          this._onShake();
        } catch (err) {
          console.error('[MotionController] onShake callback error:', err);
        }
      }
    }
  }

  /**
   * Smoothly damp `tiltX`/`tiltY` toward calibrated orientation (or 0 when disabled)
   * and advance the shake cooldown timer.
   * @param {number} dt Frame delta in seconds
   * @returns {{ tiltX: number, tiltY: number }}
   */
  update(dt) {
    const safeDt = Number.isFinite(dt) && dt > 0 ? Math.min(dt, 0.1) : 1 / 60;

    if (this.shakeCooldown > 0.0) {
      this.shakeCooldown = Math.max(0.0, this.shakeCooldown - safeDt);
    }

    const tx = this.enabled ? this._targetX : 0.0;
    const ty = this.enabled ? this._targetY : 0.0;

    const alpha = 1.0 - Math.exp(-8.5 * safeDt);
    this.tiltX += (tx - this.tiltX) * alpha;
    this.tiltY += (ty - this.tiltY) * alpha;

    if (tx === 0.0 && Math.abs(this.tiltX) < 1e-4) this.tiltX = 0.0;
    if (ty === 0.0 && Math.abs(this.tiltY) < 1e-4) this.tiltY = 0.0;

    this.tiltX = clamp(this.tiltX, -1.0, 1.0);
    this.tiltY = clamp(this.tiltY, -1.0, 1.0);

    return { tiltX: this.tiltX, tiltY: this.tiltY };
  }
}
