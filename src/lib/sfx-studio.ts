import { encodeWav } from "./sfx";
import { stopHiddenSfx } from "./sfx-player";

// Overlap triangular grains. Input centers advance at the chosen tempo,
// while the sample step inside each grain sets pitch independently.
function transform(input: AudioBuffer, pitch: number, speed: number, bits: number) {
  const length = Math.ceil(input.length / speed);
  const output = new AudioBuffer({ length, sampleRate: input.sampleRate, numberOfChannels: input.numberOfChannels });
  const step = 2 ** (pitch / 12);
  const hop = Math.min(1024, Math.floor(input.length / 6));
  const levels = 2 ** (bits - 1);
  for (let c = 0; c < input.numberOfChannels; c++) {
    const src = input.getChannelData(c);
    const dst = output.getChannelData(c);
    const sample = (at: number) => {
      if (at < 0 || at >= src.length) return 0;
      const i = Math.floor(at);
      return src[i] + ((src[i + 1] ?? 0) - src[i]) * (at - i);
    };
    for (let i = 0; i < length; i++) {
      const phase = i % hop;
      const pos = i * speed + phase * (step - speed);
      const mix = phase / hop;
      const value = sample(pos) * (1 - mix) + sample(pos + hop * (speed - step)) * mix;
      dst[i] = (bits ? Math.round(value * levels) / levels : value) * Math.min(1, i / 64, (length - i - 1) / 64);
    }
  }
  return output;
}

function render(input: AudioBuffer, pitch: number, speed: number, bits: number, space: number) {
  const clip = transform(input, pitch, speed, bits);
  const tail = Math.ceil(space * clip.sampleRate);
  const ctx = new OfflineAudioContext(clip.numberOfChannels, clip.length + tail, clip.sampleRate);
  const source = ctx.createBufferSource();
  source.buffer = clip;
  source.connect(ctx.destination);
  if (tail) {
    const impulse = ctx.createBuffer(1, tail, clip.sampleRate);
    const data = impulse.getChannelData(0);
    let seed = 71;
    for (let i = space < 1 ? 640 : 1700; i < tail; i++) {
      seed = Math.imul(seed, 16807) >>> 0;
      data[i] = (seed / 2 ** 31 - 1) * (1 - i / tail) ** 4;
    }
    const room = ctx.createConvolver();
    room.buffer = impulse;
    const wet = ctx.createGain();
    wet.gain.value = space < 1 ? .32 : .5;
    source.connect(room).connect(wet).connect(ctx.destination);
  }
  source.start();
  return ctx.startRendering();
}

export function mountStudio(library: HTMLElement) {
  const dialog = document.querySelector<HTMLDialogElement>("[data-studio]")!;
  const form = dialog.querySelector("form")!;
  const field = (name: string) => form.elements.namedItem(name) as HTMLInputElement | HTMLSelectElement;
  const save = form.querySelector<HTMLButtonElement>("[data-save]")!;
  const status = form.querySelector<HTMLElement>('[role="status"]')!;
  const [pitch, speed, bits, space] = ["pitch", "speed", "bits", "space"].map(field);
  let context: AudioContext | undefined;
  let current: AudioBufferSourceNode | undefined;
  let input: Promise<AudioBuffer>;
  let filename = "";
  let revision = 0;
  let pending = 0;

  function stop() {
    revision++;
    clearTimeout(pending);
    current?.stop();
    current = undefined;
  }

  async function update(download = false) {
    stop();
    const request = revision;
    pitch.parentElement!.querySelector("output")!.value = (+pitch.value > 0 ? "+" : "") + pitch.value;
    speed.parentElement!.querySelector("output")!.value = (+speed.value).toFixed(2) + "×";
    status.textContent = "";
    save.disabled = download;
    try {
      const audio = await input;
      if (request !== revision) return;
      const result = await render(audio, +pitch.value, +speed.value, +bits.value, +space.value);
      if (request !== revision) return;
      if (download) {
        const link = document.createElement("a");
        link.href = URL.createObjectURL(encodeWav(result));
        link.download = filename;
        link.click();
        setTimeout(() => URL.revokeObjectURL(link.href), 30000);
      } else {
        current = context!.createBufferSource();
        current.buffer = result;
        current.connect(context!.destination);
        current.start();
      }
    } catch {
      if (request === revision) status.textContent = dialog.dataset.failure!;
    } finally {
      if (request === revision) save.disabled = false;
    }
  }

  for (const button of library.querySelectorAll<HTMLButtonElement>("[data-tune]")) {
    button.disabled = !(window.AudioContext && window.OfflineAudioContext);
    button.onclick = () => {
      stopHiddenSfx(library);
      const card = button.closest("article")!;
      const url = card.querySelector<HTMLAnchorElement>('[data-sfx-format="wav"]')!.href;
      filename = url.split("/").pop()!.replace(".wav", "-mix.wav");
      dialog.querySelector("h2")!.textContent = card.querySelector("h3")!.textContent;
      form.reset();
      dialog.showModal();
      context ??= new AudioContext({ sampleRate: 44100 });
      input = Promise.all([context.resume(), fetch(url).then(r => r.arrayBuffer()).then(b => context!.decodeAudioData(b))])
        .then(([, audio]) => audio);
      void update();
    };
  }
  const demo = document.querySelector<HTMLButtonElement>("[data-demo]")!;
  const first = library.querySelector<HTMLButtonElement>("[data-tune]")!;
  demo.disabled = first.disabled;
  demo.onclick = () => first.click();
  form.oninput = () => {
    stop();
    pending = window.setTimeout(() => void update(), 30);
  };
  form.onreset = () => { if (dialog.open) queueMicrotask(() => void update()); };
  form.querySelector<HTMLButtonElement>("[data-random]")!.onclick = () => {
    pitch.value = String(Math.floor(Math.random() * 25) - 12);
    speed.value = String((10 + Math.floor(Math.random() * 31)) / 20);
    for (const select of form.querySelectorAll("select")) select.selectedIndex = Math.floor(Math.random() * select.length);
    void update();
  };
  form.querySelector<HTMLButtonElement>("[data-replay]")!.onclick = () => void update();
  save.onclick = () => void update(true);
  dialog.onkeydown = event => {
    if (event.code !== "Space" || event.target instanceof HTMLSelectElement) return;
    event.preventDefault();
    if (!event.repeat) void update();
  };
  dialog.onclose = stop;
  window.addEventListener("pagehide", stop);
}
