(() => {
  const CLICKABLE_SELECTOR = 'button, a.button, [role="button"], [role="option"][data-lang], input[type="button"], input[type="submit"]';
  let audioContext = null;
  let soundEffectsBus = null;

  function getAudioContext() {
    if (audioContext) return audioContext;
    const AudioContextConstructor = window.AudioContext || window.webkitAudioContext;
    if (!AudioContextConstructor) return null;

    try {
      audioContext = new AudioContextConstructor();
      soundEffectsBus = audioContext.createGain();
      soundEffectsBus.gain.value = 0.7;
      soundEffectsBus.connect(audioContext.destination);
      return audioContext;
    } catch (error) {
      audioContext = null;
      soundEffectsBus = null;
      return null;
    }
  }

  function playSyntheticClick() {
    const context = getAudioContext();
    if (!context || !soundEffectsBus) return;

    if (context.state === "suspended") {
      context.resume().catch(() => {});
    }

    try {
      const oscillator = context.createOscillator();
      const gain = context.createGain();
      const now = context.currentTime;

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
      // Efeitos sonoros são opcionais e nunca devem interromper a interface.
    }
  }

  document.addEventListener("click", (event) => {
    const target = event.target instanceof Element ? event.target.closest(CLICKABLE_SELECTOR) : null;
    if (!target || target.disabled || target.getAttribute("aria-disabled") === "true") return;
    playSyntheticClick();
  }, true);
})();
