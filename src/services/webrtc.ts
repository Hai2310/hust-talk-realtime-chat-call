// Thin WebRTC helpers. Every connection always negotiates one audio and one video
// transceiver, so turning the camera on or sharing the screen later is just
// replaceTrack() and never needs a second offer.
import type { SignalData } from '../types';

export interface LocalTracks {
  audio: MediaStreamTrack | null;
  video: MediaStreamTrack | null;
}

export class Peer {
  readonly stream = new MediaStream();
  private pc: RTCPeerConnection;
  private pending: RTCIceCandidateInit[] = [];
  private queue: Promise<void> = Promise.resolve();
  private offered = false;
  private recover?: ReturnType<typeof setTimeout>;

  constructor(
    iceServers: RTCIceServer[],
    private local: () => LocalTracks,
    private send: (data: SignalData) => void,
    onState: (state: RTCPeerConnectionState) => void
  ) {
    this.pc = new RTCPeerConnection({ iceServers });
    this.pc.onicecandidate = (e) => e.candidate && this.send({ candidate: e.candidate.toJSON() });
    this.pc.onconnectionstatechange = () => {
      const state = this.pc.connectionState;
      onState(state);
      // The side that made the offer retries the network path (wifi to 4G, brief drops)
      clearTimeout(this.recover);
      if (this.offered && (state === 'disconnected' || state === 'failed')) {
        this.recover = setTimeout(() => this.restartIce(), state === 'failed' ? 0 : 3000);
      }
    };
    this.pc.ontrack = (e) => this.stream.addTrack(e.track);
  }

  /** Called by the side that starts the negotiation. */
  offer() {
    this.offered = true;
    return this.run(async () => {
      const tracks = this.local();
      this.pc.addTransceiver(tracks.audio ?? 'audio', { direction: 'sendrecv' });
      this.pc.addTransceiver(tracks.video ?? 'video', { direction: 'sendrecv' });
      await this.pc.setLocalDescription(await this.pc.createOffer());
      this.send({ description: this.pc.localDescription!.toJSON() });
    });
  }

  private restartIce() {
    return this.run(async () => {
      if (this.pc.signalingState === 'closed' || this.pc.connectionState === 'connected') return;
      await this.pc.setLocalDescription(await this.pc.createOffer({ iceRestart: true }));
      this.send({ description: this.pc.localDescription!.toJSON() });
    });
  }

  receive(data: SignalData) {
    return this.run(async () => {
      if (data.description) {
        await this.pc.setRemoteDescription(data.description);
        if (data.description.type === 'offer') {
          const tracks = this.local();
          for (const t of this.pc.getTransceivers()) {
            t.direction = 'sendrecv';
            await t.sender.replaceTrack(tracks[t.receiver.track.kind as keyof LocalTracks]);
          }
          await this.pc.setLocalDescription(await this.pc.createAnswer());
          this.send({ description: this.pc.localDescription!.toJSON() });
        }
        for (const c of this.pending.splice(0)) await this.pc.addIceCandidate(c);
      } else if (data.candidate) {
        if (this.pc.remoteDescription) await this.pc.addIceCandidate(data.candidate);
        else this.pending.push(data.candidate);
      }
    });
  }

  setTrack(kind: 'audio' | 'video', track: MediaStreamTrack | null) {
    const t = this.pc.getTransceivers().find((x) => x.receiver.track.kind === kind);
    t?.sender.replaceTrack(track).catch(console.warn);
  }

  async roundTripMs(): Promise<number | null> {
    const stats = await this.pc.getStats();
    let value: number | null = null;
    stats.forEach((r) => {
      if (r.type === 'candidate-pair' && r.nominated && typeof r.currentRoundTripTime === 'number') {
        value = Math.round(r.currentRoundTripTime * 1000);
      }
    });
    return value;
  }

  close() {
    clearTimeout(this.recover);
    this.pc.close();
  }

  private run(task: () => Promise<void>) {
    this.queue = this.queue.then(task).catch((err) => console.warn('[webrtc]', err));
    return this.queue;
  }
}

const AUDIO: MediaTrackConstraints = { echoCancellation: true, noiseSuppression: true, autoGainControl: true };
export const VIDEO: MediaTrackConstraints = { width: { ideal: 1280 }, height: { ideal: 720 }, facingMode: 'user' };

/** Gets what it can: mic + camera, then mic only, then nothing (listen only). */
export async function getLocalTracks(wantVideo: boolean): Promise<LocalTracks> {
  const devices = navigator.mediaDevices;
  if (!devices?.getUserMedia) return { audio: null, video: null };
  const attempts: MediaStreamConstraints[] = wantVideo
    ? [{ audio: AUDIO, video: VIDEO }, { audio: AUDIO }, { video: VIDEO }]
    : [{ audio: AUDIO }];
  for (const constraints of attempts) {
    try {
      const stream = await devices.getUserMedia(constraints);
      return { audio: stream.getAudioTracks()[0] || null, video: stream.getVideoTracks()[0] || null };
    } catch {
      // try the next, smaller request
    }
  }
  return { audio: null, video: null };
}

/** Reports loudness (0..1) of a stream about ten times a second. */
export function watchVolume(stream: MediaStream, onLevel: (level: number) => void): () => void {
  if (stream.getAudioTracks().length === 0) return () => {};
  const context = new AudioContext();
  const analyser = context.createAnalyser();
  analyser.fftSize = 256;
  context.createMediaStreamSource(stream).connect(analyser);
  const data = new Uint8Array(analyser.fftSize);
  const timer = setInterval(() => {
    analyser.getByteTimeDomainData(data);
    let sum = 0;
    for (const v of data) sum += (v - 128) ** 2;
    onLevel(Math.min(1, Math.sqrt(sum / data.length) / 40));
  }, 100);
  return () => {
    clearInterval(timer);
    context.close().catch(() => {});
  };
}
