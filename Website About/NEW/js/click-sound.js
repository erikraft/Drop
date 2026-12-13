(() => {
  let audioContext = null;
  let soundEffectsBus = null;
  function playSyntheticClick() {
    const AudioContextConstructor = window.AudioContext || window.webkitAudioContext;
    if (!AudioContextConstructor) return;
    try {
      if (!audioContext) {
        audioContext = new AudioContextConstructor();
        soundEffectsBus = audioContext.createGain();
        soundEffectsBus.gain.value = 0.7;
        soundEffectsBus.connect(audioContext.destination);
      }
      if (audioContext.state === "suspended") void audioContext.resume().catch(() => {});
      const oscillator = audioContext.createOscillator();
      const gain = audioContext.createGain();
      const now = audioContext.currentTime;
      oscillator.type = "square";
      oscillator.frequency.setValueAtTime(440, now);
      oscillator.frequency.exponentialRampToValueAtTime(220, now + 0.07);
      gain.gain.setValueAtTime(0.075, now);
      gain.gain.exponentialRampToValueAtTime(0.006, now + 0.07);
      oscillator.connect(gain);
      gain.connect(soundEffectsBus);
      oscillator.start(now);
      oscillator.stop(now + 0.085);
    } catch (error) {
      // Optional audio must never interrupt the page.
    }
  }
  document.addEventListener("click", (event) => {
    const target = event.target instanceof Element
      ? event.target.closest('button, a.button, [role="button"], [role="option"], input[type="button"], input[type="submit"]')
      : null;
    if (!target || target.disabled || target.getAttribute("aria-disabled") === "true") return;
    playSyntheticClick();
  }, true);
})();
