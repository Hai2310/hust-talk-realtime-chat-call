// WebRTC Peer Connection Manager for HustMess

const RTC_CONFIG: RTCConfiguration = {
  iceCandidatePoolSize: 10,
  bundlePolicy: 'max-bundle',
  rtcpMuxPolicy: 'require',
};

export class WebRTCManager {
  peerConnection: RTCPeerConnection | null = null;
  localStream: MediaStream | null = null;
  remoteStream: MediaStream | null = null;
  screenStream: MediaStream | null = null;
  originalVideoTrack: MediaStreamTrack | null = null;
  iceServers: RTCIceServer[] = [];

  // ICE candidates buffer queue to prevent dropping candidates before remote description is set
  private iceCandidatesQueue: RTCIceCandidateInit[] = [];

  // Audio level analysis
  private audioContext: AudioContext | null = null;
  private localAnalyser: AnalyserNode | null = null;
  private remoteAnalyser: AnalyserNode | null = null;
  private audioLevelInterval: any = null;

  onRemoteStream?: (stream: MediaStream) => void;
  onConnectionStateChange?: (state: RTCPeerConnectionState) => void;
  onIceCandidate?: (candidate: RTCIceCandidate) => void;
  onAudioLevels?: (localLevel: number, remoteLevel: number) => void;

  async initLocalStream(video = true, audio = true): Promise<MediaStream> {
    if (!navigator.mediaDevices?.getUserMedia) {
      throw new Error('Trình duyệt cần HTTPS hoặc localhost để dùng mic và camera');
    }
    this.localStream = await navigator.mediaDevices.getUserMedia({
      video: video ? { width: { ideal: 1280 }, height: { ideal: 720 }, facingMode: 'user' } : false,
      audio: audio ? { echoCancellation: true, noiseSuppression: true } : false,
    });

    for (const track of this.localStream.getAudioTracks()) track.contentHint = 'speech';
    this.originalVideoTrack = this.localStream.getVideoTracks()[0] ?? null;
    if (this.originalVideoTrack) this.originalVideoTrack.contentHint = 'motion';
    this.setupAudioAnalyser();
    return this.localStream;
  }

  /**
   * Set up real-time audio analyzers to measure voice activity
   */
  private setupAudioAnalyser() {
    try {
      const AudioCtx = window.AudioContext || (window as any).webkitAudioContext;
      if (!AudioCtx) return;

      if (!this.audioContext || this.audioContext.state === 'closed') {
        this.audioContext = new AudioCtx();
      }
      if (this.audioContext.state === 'suspended') {
        this.audioContext.resume();
      }

      // Local stream analyzer
      if (this.localStream && this.localStream.getAudioTracks().length > 0) {
        const localSource = this.audioContext.createMediaStreamSource(this.localStream);
        this.localAnalyser = this.audioContext.createAnalyser();
        this.localAnalyser.fftSize = 64;
        localSource.connect(this.localAnalyser);
      }

      // Start level polling timer
      if (!this.audioLevelInterval) {
        const localBuf = new Uint8Array(32);
        const remoteBuf = new Uint8Array(32);

        this.audioLevelInterval = setInterval(() => {
          if (!this.onAudioLevels) return;

          let localLevel = 0;
          if (this.localAnalyser) {
            this.localAnalyser.getByteFrequencyData(localBuf);
            let sum = 0;
            for (let i = 0; i < localBuf.length; i++) sum += localBuf[i];
            localLevel = Math.min(100, Math.round((sum / (localBuf.length * 255)) * 100 * 2.5));
          }

          let remoteLevel = 0;
          if (this.remoteAnalyser) {
            this.remoteAnalyser.getByteFrequencyData(remoteBuf);
            let sum = 0;
            for (let i = 0; i < remoteBuf.length; i++) sum += remoteBuf[i];
            remoteLevel = Math.min(100, Math.round((sum / (remoteBuf.length * 255)) * 100 * 2.5));
          }

          this.onAudioLevels(localLevel, remoteLevel);
        }, 100);
      }
    } catch (e) {
      console.warn('[WebRTC] Audio analyser setup notice:', e);
    }
  }

  createPeerConnection(): RTCPeerConnection {
    if (this.peerConnection) {
      this.close();
    }

    this.peerConnection = new RTCPeerConnection({ ...RTC_CONFIG, iceServers: this.iceServers });
    this.remoteStream = new MediaStream();

    // Add local tracks to peer connection
    if (this.localStream) {
      this.localStream.getTracks().forEach((track) => {
        if (this.peerConnection && this.localStream) {
          this.peerConnection.addTrack(track, this.localStream);
        }
      });
    }

    // Handle incoming remote tracks
    this.peerConnection.ontrack = (event) => {
      if (event.streams && event.streams[0]) {
        this.remoteStream = event.streams[0];
      } else if (this.remoteStream) {
        this.remoteStream.addTrack(event.track);
      }

      if (this.remoteStream) {
        this.onRemoteStream?.(this.remoteStream);

        // Attach remote audio analyzer
        if (this.audioContext && this.remoteStream.getAudioTracks().length > 0) {
          try {
            const remoteSource = this.audioContext.createMediaStreamSource(this.remoteStream);
            this.remoteAnalyser = this.audioContext.createAnalyser();
            this.remoteAnalyser.fftSize = 64;
            remoteSource.connect(this.remoteAnalyser);
          } catch (e) {
            console.warn('[WebRTC] Remote analyser hook notice:', e);
          }
        }
      }
    };

    // Handle ICE candidates
    this.peerConnection.onicecandidate = (event) => {
      if (event.candidate && this.onIceCandidate) {
        this.onIceCandidate(event.candidate);
      }
    };

    // Connection state changes
    this.peerConnection.onconnectionstatechange = () => {
      if (this.peerConnection) {
        this.onConnectionStateChange?.(this.peerConnection.connectionState);
      }
    };

    return this.peerConnection;
  }

  async createOffer(): Promise<RTCSessionDescriptionInit> {
    if (!this.peerConnection) this.createPeerConnection();
    const offer = await this.peerConnection!.createOffer({
      offerToReceiveAudio: true,
      offerToReceiveVideo: true,
    });
    await this.peerConnection!.setLocalDescription(offer);
    return offer;
  }

  async handleOffer(offer: RTCSessionDescriptionInit): Promise<RTCSessionDescriptionInit> {
    if (!this.peerConnection) this.createPeerConnection();
    await this.peerConnection!.setRemoteDescription(new RTCSessionDescription(offer));
    await this.drainIceCandidates();

    const answer = await this.peerConnection!.createAnswer();
    await this.peerConnection!.setLocalDescription(answer);
    return answer;
  }

  async handleAnswer(answer: RTCSessionDescriptionInit): Promise<void> {
    if (this.peerConnection && this.peerConnection.signalingState !== 'stable') {
      await this.peerConnection.setRemoteDescription(new RTCSessionDescription(answer));
      await this.drainIceCandidates();
    }
  }

  async addIceCandidate(candidate: RTCIceCandidateInit): Promise<void> {
    if (!this.peerConnection || !this.peerConnection.remoteDescription) {
      // Buffer until remote description is set
      this.iceCandidatesQueue.push(candidate);
      return;
    }

    try {
      await this.peerConnection.addIceCandidate(new RTCIceCandidate(candidate));
    } catch (err) {
      console.warn('[WebRTC] Error adding ICE candidate:', err);
    }
  }

  private async drainIceCandidates(): Promise<void> {
    if (!this.peerConnection || !this.peerConnection.remoteDescription) return;

    while (this.iceCandidatesQueue.length > 0) {
      const candidate = this.iceCandidatesQueue.shift();
      if (candidate) {
        try {
          await this.peerConnection.addIceCandidate(new RTCIceCandidate(candidate));
        } catch (err) {
          console.warn('[WebRTC] Error draining queued ICE candidate:', err);
        }
      }
    }
  }

  /** Current round-trip time (ms) of the selected ICE candidate pair, if known. */
  async getRoundTripTimeMs(): Promise<number | null> {
    if (!this.peerConnection) return null;
    try {
      const stats = await this.peerConnection.getStats();
      let rtt: number | null = null;
      stats.forEach((report) => {
        if (
          report.type === 'candidate-pair' &&
          report.state === 'succeeded' &&
          (report.nominated || report.selected) &&
          typeof report.currentRoundTripTime === 'number'
        ) {
          rtt = Math.round(report.currentRoundTripTime * 1000);
        }
      });
      return rtt;
    } catch {
      return null;
    }
  }

  toggleAudio(enabled?: boolean): boolean {
    if (!this.localStream) return false;
    const audioTrack = this.localStream.getAudioTracks()[0];
    if (audioTrack) {
      audioTrack.enabled = enabled !== undefined ? enabled : !audioTrack.enabled;
      return audioTrack.enabled;
    }
    return false;
  }

  toggleVideo(enabled?: boolean): boolean {
    if (!this.localStream) return false;
    const videoTrack = this.localStream.getVideoTracks()[0];
    if (videoTrack) {
      videoTrack.enabled = enabled !== undefined ? enabled : !videoTrack.enabled;
      return videoTrack.enabled;
    }
    return false;
  }

  async startScreenShare(): Promise<MediaStream | null> {
    try {
      this.screenStream = await navigator.mediaDevices.getDisplayMedia({
        video: true,
        audio: true,
      });

      const screenVideoTrack = this.screenStream.getVideoTracks()[0];
      if (screenVideoTrack && this.peerConnection) {
        const senders = this.peerConnection.getSenders();
        const videoSender = senders.find((s) => s.track && s.track.kind === 'video');
        if (videoSender) {
          await videoSender.replaceTrack(screenVideoTrack);
        }

        screenVideoTrack.onended = () => {
          this.stopScreenShare();
        };
      }
      return this.screenStream;
    } catch (err) {
      console.warn('[WebRTC] getDisplayMedia error:', err);
      return null;
    }
  }

  async stopScreenShare() {
    if (this.screenStream) {
      this.screenStream.getTracks().forEach((t) => t.stop());
      this.screenStream = null;
    }

    if (this.originalVideoTrack && this.peerConnection) {
      const senders = this.peerConnection.getSenders();
      const videoSender = senders.find((s) => s.track && s.track.kind === 'video');
      if (videoSender) {
        await videoSender.replaceTrack(this.originalVideoTrack);
      }
    }
  }

  close() {
    if (this.audioLevelInterval) {
      clearInterval(this.audioLevelInterval);
      this.audioLevelInterval = null;
    }

    this.stopScreenShare();

    if (this.localStream) {
      this.localStream.getTracks().forEach((track) => track.stop());
      this.localStream = null;
    }

    if (this.peerConnection) {
      this.peerConnection.close();
      this.peerConnection = null;
    }

    this.remoteStream = null;
    this.originalVideoTrack = null;
    this.iceCandidatesQueue = [];

    if (this.audioContext && this.audioContext.state !== 'closed') {
      try {
        this.audioContext.close();
      } catch {
        // ignore
      }
      this.audioContext = null;
    }
  }
}
