export const synonyms: Record<string, string[]> = {
  打击感: ["hitstop", "shake"], 顿帧: ["hitstop"], 屏震: ["shake"], 像素: ["pixel"],
  剑: ["sword"], 斩击: ["slash"], 砍击: ["slash"], 劈砍: ["slash"], 命中: ["hit"], 打击: ["hit", "impact"],
  火把: ["torch"], 爆炸: ["explosion"], 火: ["fire", "flame"], 金币: ["coin", "gold"], 树: ["tree"],
  宝箱: ["chest", "treasure"], 脚步: ["footstep"], 音效: ["sfx", "audio"], 声音: ["sound"], 音频: ["audio"], 建筑: ["building", "structure"],
  图标: ["icon"], 背包: ["inventory", "slot", "icon"], 地牢: ["dungeon"], 冲刺: ["dash"],
  护盾: ["shield"], 拾取: ["pickup"], 粒子: ["particle"], 调色板: ["palette"],
  存档: ["save"], 教程: ["guide"], 模板: ["template"], 生成器: ["generator"],
  致命: ["critical"], 重击: ["heavy"], 轻击: ["subtle"],
  血条: ["hp", "health", "bar"], 蓝条: ["mp", "mana", "bar"], 经验条: ["xp", "bar"], 体力条: ["stamina", "bar"],
  弹窗: ["dialog", "panel", "9-slice"], 对话框: ["dialog", "panel", "9-slice"], 九宫格: ["9-slice", "panel"],
  按钮: ["button"], 徽章: ["badge"], 套件: ["ui-kit"], 格子: ["slot", "inventory"], 快捷栏: ["hotbar", "slot"],
  巨龙: ["dragon", "roar"], 吼叫: ["roar", "growl"], 咆哮: ["roar", "growl"],
  写实: ["realistic", "foley"], 铁甲: ["armor", "clank"], 铠甲: ["armor", "clank"],
  石门: ["stone", "door", "slide"], 药水瓶: ["potion", "glass", "break"], 破碎: ["break", "shatter"],
  壁炉: ["hearth", "campfire"], 冰晶: ["ice", "crystal", "shatter"], 雷电: ["thunder", "lightning"],
  石像: ["golem", "stone", "stomp"], 巫妖: ["lich", "whisper"], 恶魔: ["demon", "growl"],
  拉杆: ["lever", "mechanism"], 铁栅门: ["iron", "gate", "unlock"], 钱袋: ["coin", "pouch"],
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
  [/9[- ]?slice|九宫格|ナインスライス|나인슬라이스/i, "9-slice panel ui-kit"],
  [/health\s*bar|hp\s*bar|血条|体力バー|체력\s*바|barra\s*de\s*vida/i, "hp health bar ui-kit"],
  [/mana\s*bar|mp\s*bar|蓝条|魔力条|マナバー|마나\s*바/i, "mp mana bar ui-kit"],
  [/inventory\s*slot|背包格?|インベントリ|인벤토리|ranura/i, "inventory slot ui-kit"],
  [/ui\s*kit|ui\s*套件|uiキット|ui\s*키트|kit\s*ui/i, "ui-kit 9-slice panel"],
  [/dialog(?:ue)?\s*(?:box|panel)|弹窗|对话框|会話ウィンドウ|대화창/i, "dialog panel 9-slice ui-kit"],
  [/按钮|ボタン|버튼|bot[oó]n/i, "button ui-kit"],
  [/徽章|バッジ|배지|insignia/i, "badge ui-kit"],
  [/巨龙|龙吼|ドラゴン|드래곤|drag[oó]n/i, "dragon roar"],
  [/写实|リアル|리얼리스틱|realista/i, "realistic foley"],
  [/铁甲|铠甲|鉄鎧|갑옷|armadura/i, "iron armor clank"],
  [/石门|石扉|돌문|puerta de piedra/i, "heavy stone door slide"],
  [/药水瓶|ポーション瓶|물약병|frasco/i, "glass potion break"],
];
export function soundTerms(value: string) {
  return [value, ...soundAliases.filter(([pattern]) => pattern.test(value)).map(([, words]) => words)].join(" ");
}
