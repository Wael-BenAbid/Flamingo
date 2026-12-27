/** Plays short tones one after the other, without any audio file. */
export function chime(tones: number[], volume = 0.5) {
  try {
    const audio = new AudioContext();
    tones.forEach((frequency, i) => {
      const start = audio.currentTime + i * 0.38;
      const oscillator = audio.createOscillator();
      const gain = audio.createGain();
      oscillator.connect(gain);
      gain.connect(audio.destination);
      oscillator.type = 'sine';
      oscillator.frequency.setValueAtTime(frequency, start);
      gain.gain.setValueAtTime(volume, start);
      gain.gain.exponentialRampToValueAtTime(0.001, start + 0.35);
      oscillator.start(start);
      oscillator.stop(start + 0.35);
    });
    setTimeout(() => void audio.close(), tones.length * 380 + 300);
  } catch {
    /* no sound on this browser */
  }
}
