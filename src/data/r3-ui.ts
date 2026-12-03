const copy = {
  en: ["Fireball", "Slash", "Lightning", "Explosion", "Default", "Arcane", "Cyan", "Venom", "Gold", "Choose effect", "Choose palette", "Open in editor →", "Pixel VFX guides", "Unity VFX", "Godot 4 VFX", "Phaser 3 VFX", "Explosion sprites", "Featured effects", "Recolor & export", "Read the effect guide", "Read the PixelArtVFX credits and license terms for MIT pixel effects, CC0 game assets and templates, synthesized audio, and bundled fonts.", "Read the walkthrough ↓"],
  zh: ["火球", "剑斩", "闪电", "爆炸", "默认", "奥术", "青蓝", "毒液", "金色", "选择特效", "选择色板", "前往编辑器细调 →", "像素特效指南", "Unity 特效", "Godot 4 特效", "Phaser 3 特效", "爆炸精灵图", "精选特效", "换色与导出", "查看特效指南", "查看 PixelArtVFX 的署名及授权说明，涵盖 MIT 像素特效、CC0 游戏素材与模板、合成音效和随附字体。", "查看实战指南 ↓"],
  ja: ["火球", "斬撃", "稲妻", "爆発", "既定", "秘術", "シアン", "猛毒", "黄金", "エフェクトを選ぶ", "パレットを選ぶ", "エディターで調整 →", "ピクセルエフェクトガイド", "Unity の VFX", "Godot 4 の VFX", "Phaser 3 の VFX", "爆発スプライト", "おすすめエフェクト", "色変更と書き出し", "エフェクトの解説を読む", "PixelArtVFX のクレジットと利用条件。MIT のピクセルエフェクト、CC0 素材とテンプレート、合成音、同梱フォントを掲載。", "手順を読む ↓"],
  ko: ["화염구", "검격", "번개", "폭발", "기본", "비전", "청록", "맹독", "금색", "이펙트 선택", "팔레트 선택", "편집기에서 조정 →", "픽셀 이펙트 가이드", "Unity 이펙트", "Godot 4 이펙트", "Phaser 3 이펙트", "폭발 스프라이트", "추천 이펙트", "색 변경 및 내보내기", "이펙트 가이드 보기", "PixelArtVFX의 MIT 픽셀 이펙트, CC0 게임 에셋과 템플릿, 합성 음원, 번들 글꼴의 저작자 및 라이선스 안내입니다.", "설정 가이드 읽기 ↓"],
  es: ["Bola de fuego", "Tajo", "Rayo", "Explosión", "Original", "Arcano", "Cian", "Veneno", "Oro", "Elegir efecto", "Elegir paleta", "Ajustar en el editor →", "Guías de VFX pixel art", "VFX para Unity", "VFX para Godot 4", "VFX para Phaser 3", "Sprites de explosión", "Efectos destacados", "Recolorear y exportar", "Leer la guía del efecto", "Consulta los créditos de PixelArtVFX y las licencias de los efectos MIT, los recursos y plantillas CC0, el audio sintetizado y las fuentes incluidas.", "Leer la guía práctica ↓"],
} as const;

const keys = ["fireball", "slash", "lightning", "explosion", "default", "arcane", "cyan", "venom", "gold", "effectsLabel", "palettesLabel", "editor", "guides", "unity", "godot", "phaser", "explosions", "featured", "export", "effectGuide", "creditsDesc", "walkthrough"];

export function r3Text(locale: string, key: string): string | undefined {
  return copy[locale as keyof typeof copy]?.[keys.indexOf(key)];
}
