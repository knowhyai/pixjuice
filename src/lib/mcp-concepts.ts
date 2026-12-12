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
