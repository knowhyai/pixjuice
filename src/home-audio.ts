export function mountHomeAudio(root: ParentNode): void {
  let context: AudioContext | undefined;
  let current: { audio: HTMLAudioElement; button: HTMLButtonElement } | undefined;
  const sources = new WeakMap<HTMLAudioElement, MediaElementAudioSourceNode>();

  for (const clip of root.querySelectorAll<HTMLElement>("[data-home-sound]")) {
    const audio = clip.querySelector("audio")!;
    const button = clip.querySelector("button")!;
    const status = clip.querySelector<HTMLElement>("[role='status']")!;
    const sync = () => {
      button.setAttribute("aria-pressed", String(!audio.paused && !audio.ended));
    };
    audio.addEventListener("playing", sync);
    audio.addEventListener("pause", sync);
    audio.addEventListener("ended", sync);
    button.disabled = false;
    button.addEventListener("click", async () => {
      status.textContent = "";
      if (!audio.paused) {
        audio.pause();
        return;
      }
      current?.audio.pause();
      const request = { audio, button };
      current = request;
      try {
        if (typeof AudioContext !== "undefined") {
          context ??= new AudioContext();
          if (!sources.has(audio)) {
            const source = context.createMediaElementSource(audio);
            source.connect(context.destination);
            sources.set(audio, source);
          }
        }
        // Start both operations inside the gesture so WebKit can unlock audio.
        await Promise.all([context?.resume(), audio.play()]);
      } catch {
        if (current !== request) return;
        audio.pause();
        sync();
        status.textContent = status.dataset.error!;
      }
    });
  }
}
