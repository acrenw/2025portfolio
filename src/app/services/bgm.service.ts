import { Injectable } from '@angular/core';

@Injectable({
  providedIn: 'root'
})
export class BgmService {
  private audio: HTMLAudioElement | null = null;
  private currentTrack = '';
  private pendingTrack = '';
  private unlocked = false;

  constructor() {
    if (typeof window !== 'undefined') {
      const unlock = () => {
        this.unlocked = true;
        if (this.pendingTrack) {
          this.play(this.pendingTrack);
          this.pendingTrack = '';
        }
        window.removeEventListener('click', unlock);
        window.removeEventListener('keydown', unlock);
      };
      window.addEventListener('click', unlock);
      window.addEventListener('keydown', unlock);
    }
  }

  play(track: string) {
    if (this.currentTrack === track && this.audio && !this.audio.paused) return;

    if (!this.unlocked) {
      this.pendingTrack = track;
      return;
    }

    this.stop();
    this.audio = new Audio(track);
    this.audio.loop = true;
    this.audio.volume = 0.3;
    this.audio.play().catch(() => {});
    this.currentTrack = track;
  }

  stop() {
    if (this.audio) {
      this.audio.pause();
      this.audio.src = '';
      this.audio = null;
    }
    this.currentTrack = '';
  }
}
