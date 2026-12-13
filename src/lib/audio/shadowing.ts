export class OptionalVoiceClipper {
  private recorder: MediaRecorder | null = null;
  private chunks: Blob[] = [];
  private stream: MediaStream | null = null;
  private lastUrl: string | null = null;

  public async startRecording(): Promise<boolean> {
    if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
      return false;
    }
    try {
      this.stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      this.chunks = [];
      this.recorder = new MediaRecorder(this.stream);
      this.recorder.ondataavailable = (e) => {
        if (e.data && e.data.size > 0) this.chunks.push(e.data);
      };
      this.recorder.start();
      return true;
    } catch {
      return false;
    }
  }

  public stopRecording(): Promise<string | null> {
    return new Promise((resolve) => {
      if (!this.recorder || this.recorder.state === 'inactive') {
        this.cleanupStream();
        resolve(this.lastUrl);
        return;
      }
      this.recorder.onstop = () => {
        if (this.lastUrl) URL.revokeObjectURL(this.lastUrl);
        const blob = new Blob(this.chunks, { type: 'audio/webm' });
        this.lastUrl = URL.createObjectURL(blob);
        this.cleanupStream();
        resolve(this.lastUrl);
      };
      try {
        this.recorder.stop();
      } catch {
        this.cleanupStream();
        resolve(null);
      }
    });
  }

  public playLastClip() {
    if (!this.lastUrl || typeof Audio === 'undefined') return;
    const audio = new Audio(this.lastUrl);
    audio.play().catch(() => {});
  }

  private cleanupStream() {
    if (this.stream) {
      this.stream.getTracks().forEach((t) => t.stop());
      this.stream = null;
    }
  }
}
