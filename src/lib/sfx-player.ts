let context: AudioContext | undefined;
let active: HTMLAudioElement | undefined;
let playback = 0;
const connected = new WeakSet<HTMLAudioElement>();
const mounted = new WeakSet<HTMLAudioElement>();

function stop(audio: HTMLAudioElement): void {
  if (active === audio) {
    active = undefined;
    playback++;
  }
  audio.pause();
}

export function stopHiddenSfx(card: ParentNode): void {
  const audio = card.querySelector("audio");
  if (audio) stop(audio);
}

export function mountSfxPlayers(root: ParentNode = document): void {
  for (const player of root.querySelectorAll<HTMLElement>("[data-sfx-player]")) {
    const audio = player.querySelector("audio")!;
    if (mounted.has(audio)) continue;
    mounted.add(audio);
    const button = player.querySelector<HTMLButtonElement>("[data-sfx-play]")!;
    const status = player.querySelector<HTMLElement>("[data-error]")!;
    const loop = player.querySelector<HTMLButtonElement>("[data-sfx-loop]");
    const oggSupported = Boolean(audio.canPlayType('audio/ogg; codecs="vorbis"'));
    const aacSupported = Boolean(audio.canPlayType('audio/mp4; codecs="mp4a.40.2"'));
    const preferred = oggSupported || !aacSupported ? "ogg" : "m4a";
    const alternate = preferred === "ogg" ? "m4a" : "ogg";

    function state(playing = false, message = ""): void {
      button.setAttribute("aria-pressed", String(playing));
      status.textContent = message;
    }

    const reset = () => state();
    audio.addEventListener("playing", () => state(true));
    audio.addEventListener("pause", reset);
    audio.addEventListener("ended", reset);
    if (loop) {
      loop.disabled = false;
      loop.addEventListener("click", () => {
        audio.loop = !audio.loop;
        loop.setAttribute("aria-pressed", String(audio.loop));
      });
    }

    button.disabled = false;
    button.addEventListener("click", async () => {
      if (active === audio && (button.getAttribute("aria-busy") === "true" || !audio.paused)) {
        stop(audio);
        reset();
        button.removeAttribute("aria-busy");
        return;
      }
      if (active) stop(active);
      active = audio;
      const request = ++playback;
      button.setAttribute("aria-busy", "true");
      state(false, status.dataset.loading);
      const start = (format: "ogg" | "m4a") => {
        const src = audio.dataset[format]!;
        if (audio.getAttribute("src") !== src) audio.src = src;
        return audio.play();
      };
      try {
        if (typeof AudioContext !== "undefined") {
          context ??= new AudioContext();
          if (!connected.has(audio)) {
            context.createMediaElementSource(audio).connect(context.destination);
            connected.add(audio);
          }
        }
        // Invoke resume and the initial play in the same user gesture.
        const resume = context?.resume();
        const play = start(preferred).catch(error => {
          if (request !== playback || (error as DOMException).name === "AbortError") throw error;
          return start(alternate);
        });
        await Promise.all([resume, play]);
      } catch {
        if (request === playback) {
          stop(audio);
          state(false, status.dataset.error);
        }
      } finally {
        if (active !== audio || request === playback) button.removeAttribute("aria-busy");
      }
    });

    const variants = player.querySelector<HTMLSelectElement>("[data-sfx-variant]");
    if (!variants) continue;
    variants.disabled = false;
    variants.addEventListener("change", () => {
      stop(audio);
      reset();
      button.removeAttribute("aria-busy");
      const clip = JSON.parse(variants.selectedOptions[0].dataset.clip!);
      audio.removeAttribute("src");
      audio.load();
      audio.dataset.ogg = clip.ogg;
      audio.dataset.m4a = clip.m4a;
      player.querySelector<HTMLAnchorElement>("[data-sfx-format=ogg]")!.href = clip.ogg;
      player.querySelector<HTMLAnchorElement>("[data-sfx-format=wav]")!.href = clip.wav;
      player.querySelector("[data-sfx-duration]")!.textContent = clip.duration;
      player.querySelectorAll<HTMLElement>("[data-sfx-wave] i").forEach((bar, index) => {
        bar.style.setProperty("--peak", clip.peaks[index]);
      });
    });
  }
}

window.addEventListener("pagehide", () => {
  if (active) stop(active);
});
