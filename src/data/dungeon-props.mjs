export const MAX_PROP_BYTES = 2_000_000;

export const dungeonProps = [
  {
    id: "barrel-wood", palette: "wood", model: { size: 0.9 },
    tags: ["dungeon", "barrel", "wood", "storage"],
    name: { en: "Wooden Dungeon Barrel", zh: "铁箍木桶", ja: "鉄帯付き木樽", ko: "쇠테 나무통", es: "Barril de madera con aros de hierro" },
    summary: { en: "Iron-banded wood with weathered staves.", zh: "风化木板与铁箍。", ja: "使い込まれた木板と鉄の帯。", ko: "오래된 나무 판재와 쇠테.", es: "Duelas envejecidas con aros de hierro." },
  },
  {
    id: "gold-pile", palette: "gold", model: { size: 0.75 },
    tags: ["dungeon", "coins", "gems", "loot"],
    name: { en: "Dungeon Gold & Gem Pile", zh: "地牢金币与宝石堆", ja: "地下迷宮の金貨と宝石の山", ko: "던전 금화와 보석 더미", es: "Montón de oro y gemas de mazmorra" },
    summary: { en: "A low mound of dungeon loot.", zh: "适合放在地面的小堆战利品。", ja: "床に置ける低い戦利品の山。", ko: "바닥에 놓는 낮은 전리품 더미.", es: "Un montón bajo de botín para el suelo." },
  },
  {
    id: "torch-wall", palette: "iron", model: { size: 0.7 },
    tags: ["dungeon", "torch", "iron", "lighting"],
    name: { en: "Forged Iron Wall Torch", zh: "黑铁墙面火把", ja: "鍛鉄の壁掛け松明", ko: "단철 벽걸이 횃불", es: "Antorcha mural de hierro forjado" },
    summary: { en: "An unlit forged-iron wall fixture.", zh: "未点燃的黑铁壁挂火把。", ja: "火のついていない鍛鉄の壁掛け松明。", ko: "불이 붙지 않은 단철 벽걸이 횃불.", es: "Un soporte mural de hierro forjado sin encender." },
  },
  {
    id: "potion-health", palette: "red", model: { size: 0.25 },
    tags: ["dungeon", "potion", "health", "inventory"],
    name: { en: "Ruby Health Potion", zh: "红宝石生命药水瓶", ja: "ルビー色の回復薬", ko: "루비빛 체력 물약", es: "Poción de salud rubí" },
    summary: { en: "A ruby flask with a cork and metal collar.", zh: "带软木塞与金属瓶颈的红色药水。", ja: "コルク栓と金属の首飾りが付いた赤い薬瓶。", ko: "코르크 마개와 금속 띠가 있는 루비빛 병.", es: "Frasco rubí con tapón de corcho y cuello metálico." },
  },
  {
    id: "knight-shield", palette: "iron", model: { size: 0.8 },
    tags: ["dungeon", "shield", "oak", "equipment"],
    name: { en: "Oak & Iron Knight Shield", zh: "铁边橡木骑士盾", ja: "鉄縁のオーク製騎士盾", ko: "쇠테 참나무 기사 방패", es: "Escudo de caballero de roble y hierro" },
    summary: { en: "A pointed oak shield with a riveted iron rim.", zh: "铆接铁边的尖底橡木盾。", ja: "リベット留めの鉄縁を持つ尖ったオークの盾。", ko: "리벳을 박은 쇠테와 뾰족한 참나무 방패.", es: "Escudo de roble con punta y borde de hierro remachado." },
  },
];
