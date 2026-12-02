import { Injectable } from '@angular/core';

@Injectable({
  providedIn: 'root'
})
export class BgmService {
  private audio: HTMLAudioElement | null = null;
  private currentTrack = '';

  play(track: string) {
    if (this.currentTrack === track && this.audio && !this.audio.paused) return;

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
