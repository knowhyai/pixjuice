export const synonyms: Record<string, string[]> = {
  打击感: ["hitstop", "shake"], 顿帧: ["hitstop"], 屏震: ["shake"], 像素: ["pixel"],
  剑: ["sword"], 斩击: ["slash"], 砍击: ["slash"], 劈砍: ["slash"], 命中: ["hit"], 打击: ["hit", "impact"],
  火把: ["torch"], 爆炸: ["explosion"], 火: ["fire", "flame"], 金币: ["coin", "gold"], 树: ["tree"],
  宝箱: ["chest", "treasure"], 脚步: ["footstep"], 音效: ["sfx", "audio"], 声音: ["sound"], 音频: ["audio"], 建筑: ["building", "structure"],
  图标: ["icon"], 背包: ["inventory", "icon"], 地牢: ["dungeon"], 冲刺: ["dash"],
  护盾: ["shield"], 拾取: ["pickup"], 粒子: ["particle"], 调色板: ["palette"],
  存档: ["save"], 教程: ["guide"], 模板: ["template"], 生成器: ["generator"],
  致命: ["critical"], 重击: ["heavy"], 轻击: ["subtle"],
};

export function briefConcepts(brief: string) {
  const words = new Set(brief.match(/[a-z0-9]+/g));
  for (const [term, alternatives] of Object.entries(synonyms)) {
    if (brief.includes(term)) alternatives.forEach(word => words.add(word));
  }
  return words;
}

// Preserve the original phrase for exact multilingual matches.
const soundAliases: [RegExp, string][] = [
  [/8[ -]?bit|8ビット|8비트|复古|レトロ|레트로/i, "chiptune 8bit"],
  [/首领|怪物|ボス|보스|jefes?/i, "boss"],
  [/激光|レーザー|레이저|láser/i, "laser"],
  [/宝箱|보물상자|cofre/i, "rare chest"],
  [/升级|レベルアップ|레벨업|subir de nivel/i, "level up arpeggio"],
  [/对话|会話|セリフ|대화|diálogo/i, "dialogue"],
  [/雨|빗소리|lluvia/i, "rain"],
  [/篝火|焚き火|모닥불|fogata|hoguera/i, "campfire"],
];
export function soundTerms(value: string) {
  return [value, ...soundAliases.filter(([pattern]) => pattern.test(value)).map(([, words]) => words)].join(" ");
}
