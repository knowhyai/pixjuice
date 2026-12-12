import { sfxCopy } from "../../src/data/sfx-copy.mjs";

const labels = {
  en: ["Tune", "Pitch", "Speed", "Bitcrush", "Reverb", "Off", "Dry", "Dungeon", "Hall", "Randomize", "Replay", "Space", "Reset", "Close", "Export WAV", "Engine quick start", "All lossless masters and engine starter kits. Pay once, no subscription."],
  zh: ["调音", "音高", "速度", "位深压缩", "混响", "关", "干声", "地牢", "大厅", "随机变体", "重播", "空格", "重置", "关闭", "导出 WAV", "引擎接入速查", "全套无损母带与引擎入门包，一次买断，无订阅。"],
  ja: ["音を調整", "ピッチ", "速度", "ビットクラッシュ", "残響", "オフ", "原音", "地下室", "ホール", "ランダム", "再生", "スペース", "リセット", "閉じる", "WAV 保存", "エンジン導入例", "全ロスレス音源・原版とエンジン別スターターキット。買い切りで定期購入なし。"],
  ko: ["조절", "음높이", "속도", "비트 분쇄", "잔향", "끔", "원음", "던전", "홀", "무작위", "다시 재생", "스페이스", "초기화", "닫기", "WAV 저장", "엔진 연동 예제", "전체 무손실 원본과 엔진 시작 키트를 구독 없이 한 번에 구매하세요."],
  es: ["Ajustar", "Tono", "Velocidad", "Bitcrush", "Reverberación", "No", "Seco", "Mazmorra", "Sala", "Aleatorio", "Repetir", "Espacio", "Restablecer", "Cerrar", "Exportar WAV", "Inicio rápido por motor", "Todos los originales sin pérdida y kits para motores. Pago único, sin suscripción."],
};

export const tuneLabel = lang => labels[lang][0];

export function studioOffer(lang, extraClass = "") {
  const cls = extraClass ? `studio-offer ${extraClass}` : "studio-offer";
  return `<a href="/pricing/" class="${cls}"><strong>Studio Pack · $15 →</strong> ${labels[lang][16]}</a>`;
}

export function studio(lang, id) {
  const [, pitch, speed, crush, space, off, dry, dungeon, hall, random, replay, key, reset, close, save, engines] = labels[lang];
  return `<dialog class="studio" aria-labelledby="studio-title" data-studio data-failure="${sfxCopy[lang].failed}">
    <form method="dialog">
      <header><div><small>LIVE SFX STUDIO</small><h2 id="studio-title"></h2></div>
        <button aria-label="${close}">×</button></header>
      <div class="studio-fields">
        <label>${pitch} <output></output><input name="pitch" type="range" min="-12" max="12" value="0"></label>
        <label>${speed} <output></output><input name="speed" type="range" min=".5" max="2" step=".05" value="1"></label>
        <label>${crush}<select name="bits"><option value="0">${off}</option><option value="8">8-bit</option><option value="4">4-bit</option></select></label>
        <label>${space}<select name="space"><option value="0">${dry}</option><option value=".65">${dungeon}</option><option value="1.55">${hall}</option></select></label>
      </div>
      <div class="studio-actions">
        <button type="button" data-replay>▶ ${replay} <kbd>${key}</kbd></button>
        <button type="button" data-random>↻ ${random}</button>
        <button type="reset">${reset}</button>
        <button type="button" data-save>${save} ↓</button>
      </div>
      <div role="status"></div>
    </form>
  </dialog>
  <details class="studio-engines"><summary>${engines} · Godot / Unity / Phaser / RPG Maker</summary>
  <div>${Object.entries({
    "Godot 4 · res://WAV/": `$AudioStreamPlayer.stream = preload("res://WAV/${id}.wav")\n$AudioStreamPlayer.play()`,
    "Unity · Assets/Resources/WAV/": `GetComponent&lt;AudioSource&gt;().PlayOneShot(\n    Resources.Load&lt;AudioClip&gt;("WAV/${id}"));`,
    "Phaser 3": `preload() { this.load.audio('cue', ['OGG/${id}.ogg', 'M4A/${id}.m4a']); }\ncreate() { this.input.once('pointerdown', () =&gt; this.sound.play('cue')); }`,
    "RPG Maker MZ · audio/se/ · OGG": `AudioManager.playSe({ name: "${id}", volume: 80, pitch: 100, pan: 0 });`,
  }).map(([title, code]) => `<section><strong>${title}</strong><pre><code>${code}</code></pre></section>`).join("")}</div></details>
  ${studioOffer(lang)}`;
}
