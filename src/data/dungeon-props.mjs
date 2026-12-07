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
  {
    id: "stone-watchtower", assetKind: "building", palette: "stone", model: { size: 8, yaw: -90, maxBytes: 1_800_000 }, source: "tripo-h3.5",
    tags: ["medieval", "building", "tower", "stone", "arrow slit"],
    name: { en: "Stone Watchtower", zh: "中世纪石制瞭望塔", ja: "中世の石造り見張り塔", ko: "중세 석조 망루", es: "Torre de vigilancia de piedra" },
    summary: { en: "A slate-roofed stone tower with an oak door and arrow slits.", zh: "石板尖顶下有橡木拱门和窄箭窗。", ja: "粘板岩の屋根、オークの扉、狭間を備えた石の見張り塔。", ko: "슬레이트 지붕과 참나무 문, 화살 구멍이 있는 석조 망루.", es: "Torre de piedra con tejado de pizarra, puerta de roble y saeteras." },
  },
  {
    id: "blacksmith-forge-hut", assetKind: "building", palette: "wood", model: { size: 5.5, yaw: 90, maxBytes: 1_800_000 }, source: "tripo-h3.5",
    tags: ["medieval", "building", "forge", "blacksmith", "workshop"],
    name: { en: "Blacksmith Forge Hut", zh: "中世纪铁匠小屋", ja: "中世の鍛冶小屋", ko: "중세 대장간", es: "Fragua medieval" },
    summary: { en: "A half-timbered forge with a stone chimney, glowing hearth and anvil.", zh: "半木结构的铁匠铺，前檐下摆着炭火炉膛与铁砧。", ja: "石の煙突、熾火の炉、金床を備えた木骨造りの鍛冶場。", ko: "돌 굴뚝과 잉걸불 화덕, 모루를 갖춘 목골 대장간.", es: "Fragua entramada con chimenea de piedra, brasas y yunque." },
  },
  {
    id: "dungeon-stone-arch", assetKind: "building", palette: "stone", model: { size: 4, yaw: -90, maxBytes: 1_800_000 }, source: "tripo-h3.5",
    tags: ["dungeon", "building", "gate", "portcullis", "stone"],
    name: { en: "Dungeon Stone Arch", zh: "地牢石拱门", ja: "地下迷宮の石造アーチ門", ko: "던전 석조 아치문", es: "Arco de piedra de mazmorra" },
    summary: { en: "A granite gateway with an iron portcullis and bronze crest.", zh: "花岗岩拱门配有黑铁吊闸和古铜盾徽。", ja: "鉄格子の落とし戸と青銅の紋章を備えた花崗岩の門。", ko: "철제 낙하문과 청동 문장이 달린 화강암 관문.", es: "Portal de granito con rastrillo de hierro y blasón de bronce." },
  },
  {
    id: "rune-altar-shrine", assetKind: "building", palette: "stone", model: { size: 2.5, yaw: -90, maxBytes: 1_800_000 }, source: "tripo-h3.5",
    tags: ["dungeon", "building", "rune", "shrine", "altar"],
    name: { en: "Rune Altar Shrine", zh: "符文祭坛神龛", ja: "ルーン祭壇の祠", ko: "룬 제단 성소", es: "Santuario con altar rúnico" },
    summary: { en: "A carved basalt altar beneath an ice-blue rune, flanked by iron braziers.", zh: "冰蓝符文石碑前立着玄武岩祭坛，两侧是黑铁火盆。", ja: "氷青色のルーンを刻んだ石碑の前に玄武岩の祭壇と鉄の火鉢が並ぶ。", ko: "얼음빛 룬 석비 앞에 현무암 제단과 철 화로 두 개가 놓인 성소.", es: "Altar de basalto tallado, con una runa azul hielo y dos braseros de hierro." },
  },
  {
    id: "potion-mana", palette: "blue", model: { size: 0.25, yaw: 90, maxBytes: 1_800_000 }, source: "tripo-h3.5",
    tags: ["dungeon", "potion", "mana", "magic", "inventory"],
    name: { en: "Sapphire Mana Potion", zh: "蓝宝石魔力药水瓶", ja: "サファイア色の魔力薬", ko: "사파이어빛 마나 물약", es: "Poción de maná zafiro" },
    summary: { en: "Sapphire potion in a corked glass flask with an iron cage and leather collar.", zh: "蓝宝石色药液装在软木塞玻璃瓶中，瓶外有铁箍和皮颈圈。", ja: "鉄枠と革帯をあしらったコルク栓付きの薬瓶。", ko: "철제 보호틀과 가죽 띠, 코르크 마개가 달린 유리 물약병.", es: "Frasco de vidrio con poción zafiro, jaula de hierro y collar de cuero." },
  },
  {
    id: "dungeon-iron-sword", palette: "iron", model: { size: 1.15, yaw: 90, maxBytes: 1_800_000 }, source: "tripo-h3.5",
    tags: ["dungeon", "sword", "broadsword", "iron", "equipment"],
    name: { en: "Forged Iron Dungeon Broadsword", zh: "锻铁地牢阔剑", ja: "鍛鉄の地下迷宮用幅広剣", ko: "단철 던전 브로드소드", es: "Espada ancha de hierro forjado" },
    summary: { en: "A worn straight blade with a leather grip and bronze guard stud.", zh: "带战损的直阔剑，配有皮缠剑柄和古铜剑格圆徽。", ja: "革巻きの柄と青銅の鋲を備えた、使い込まれた直剣。", ko: "가죽 손잡이와 청동 장식의 닳은 직선 양날검.", es: "Hoja recta desgastada con empuñadura de cuero y remache de bronce." },
  },
];
