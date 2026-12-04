interface Guide {
  heading: string;
  cards: readonly {
    title: string;
    intro: string;
    points: readonly (readonly [label: string, body: string])[];
  }[];
  notes: readonly (readonly [title: string, body: string])[];
  faq: readonly (readonly [question: string, answer: string])[];
}

export const guides: Record<string, Guide> = {
  en: {
    heading: "How to make pixel effects for your game",
    cards: [
      {
        title: "Choose a motion template",
        intro: "Start with the motion you need in the scene.",
        points: [
          ["Short bursts", "Dash Dust throws grit behind a character and curls it above the ground, while Hit Ring sends a brief shockwave and sharp sparks in four directions. Coin Burst gives coins and gems a bounce for chest rewards."],
          ["Sustained effects", "Loot Beam marks an item on the floor with a rising column and stars. For sustained effects, try the rotating runes in Summon Circle, the expanding Shield Pulse, the bubbles in Poison Cloud, or the rising sparks in Ember Fire."],
          ["Compare motion", "Compare a few templates before tuning the details."],
        ],
      },
      {
        title: "Match your game's grid and timing",
        intro: "Match the canvas and animation to the scene.",
        points: [
          ["Pixel grid", "Choose a 48 × 48 canvas for small sprites and tighter silhouettes, 64 × 64 for a general effect, or 96 × 96 when a larger mark needs room around its edges. Preview with both checkerboards to catch colors that disappear against a scene."],
          ["Duration", "A hit can feel sharp at 8 frames and 24 FPS, while a 24-frame cloud at 12 FPS lasts two seconds. A higher frame rate plays the selected sequence faster."],
          ["Silhouette", "If an effect feels too busy, reduce particle count before increasing canvas size. A smaller particle size also leaves more breathing room around the main shape."],
        ],
      },
      {
        title: "Tune movement, color, and the seed",
        intro: "Tune the motion before checking the palette and seed.",
        points: [
          ["Spread and gravity", "Spread speed controls how quickly a burst travels or how fast particles cycle in an ambient effect. Positive gravity pulls particles down, while negative values help smoke or sparks rise."],
          ["Three colors", "Start with a palette and pick a core color for highlights, a mid color for the visible body, and an edge color for contrast. Pause or drag the frame slider to inspect a single frame."],
          ["Repeatable settings", "Keep the seed fixed while comparing settings so the same particles remain easy to track. Use a new seed to make a variant, and copy the settings link to reopen or share the same setup."],
        ],
      },
      {
        title: "Import the sprite sheet or use an engine pack",
        intro: "Slice the transparent PNG by cell size.",
        points: [
          ["Godot 4", "In Godot 4, copy the ZIP’s vfx folder next to project.godot and assign the supplied .tres SpriteFrames resource to an AnimatedSprite2D."],
          ["Unity", "In Unity, import the sheet in Multiple sprite mode, slice by cell size, and assign the sprites in order to the included C# player."],
          ["Phaser 3", "In Phaser 3, load the PNG and atlas JSON together and use the included scene snippet to play the numbered frames."],
        ],
      },
    ],
    notes: [
      ["PNG sheets and GIF previews", "The PNG holds every frame from left to right in one transparent row. Use the displayed cell dimensions to slice it and sample the texture with point or nearest filtering. A transparent GIF works for a preview on a light page, and the dark GIF has an opaque background."],
      ["Use the assets under CC0", "The generated frames and engine examples are available under CC0 1.0 Universal. You can use, edit, and redistribute them in commercial or personal games without attribution. Each engine ZIP carries the full legal text. Rendering and encoding happen on your device, and the settings link carries the parameters needed to recreate the effect."],
    ],
    faq: [
      ["Does the same seed always produce the same effect?", "Yes. The same template, seed, and settings produce the same pixel frames in the same order. A seed on its own does not fix the other settings."],
      ["Which download keeps a transparent background?", "The sprite sheet PNG, all engine sheets, and the default GIF preserve transparency. The dark GIF option fills the background with a solid color."],
      ["Can I use these effects in a commercial game?", "Yes. The generated assets and included engine examples are dedicated under CC0 1.0 Universal. Attribution is optional."],
      ["How do I bring an effect into my game engine?", "Download the Godot 4, Unity, or Phaser 3 ZIP and follow its README. The pack includes the same horizontal PNG sheet and engine-specific frame data or playback examples."],
    ],
  },
  zh: {
    heading: "如何为游戏制作像素特效",
    cards: [
      {
        title: "按游戏场景选择运动模板",
        intro: "先想想玩家应该从画面上读出什么。",
        points: [
          ["短促爆发", "角色冲刺时，尘团会横向甩开并在近地面翻卷。受击冲击环向外迅速展开，并往四个方向甩出锐利碎片，适合短促的命中确认。开箱奖励可以用金币迸溅，让金币与宝石跳起后落回地面。"],
          ["持续状态", "掉落光柱则适合标记停在地上的稀有物品，星点会沿光柱上升。法阵、护盾、毒雾和火焰侧重持续状态，分别用旋转符文、六边形波纹、破裂的气泡和上升的火星表现。"],
          ["选型建议", "在调整颜色之前，可以先比较两三套动势。"],
        ],
      },
      {
        title: "匹配游戏中的像素密度和播放时长",
        intro: "跟着角色和地图的像素比例选画布。",
        points: [
          ["像素比例", "小角色脚边的灰尘可从 48 × 48 起步。64 × 64 适合一般用途，96 × 96 则能给大的法阵或光柱留出更多空白。交替检查亮、暗棋盘格，看看轮廓是否会被游戏背景吞没。"],
          ["播放时长", "帧数和帧率共同决定动画时长。8 帧、24 FPS 约三分之一秒，可以做短促命中。24 帧、12 FPS 会播放两秒，适合慢慢翻涌的气泡。"],
          ["粒子数量", "先降低粒子数量，再决定是否增大画布，以免效果遮住角色。"],
        ],
      },
      {
        title: "调节扩散速度、重力和三段配色",
        intro: "先调动势，再用配色和种子做对比。",
        points: [
          ["扩散与重力", "扩散速度会改变爆发的距离或持续粒子的循环速度。正重力让粒子下落，负值能加强烟雾和火星的向上运动。逐帧查看金币过弧顶和落地的姿态，用较小的粒子尺寸给剪影留出空隙。"],
          ["三段配色", "可以先套用色板，再用核心色做高光、中段色做主体、边缘色划出轮廓。选择亮色背景时也看一遍核心色，别让高光与背景融在一起。"],
          ["复用参数", "对比参数时先固定种子，想要新的分布再点随机种子。复制参数链接即可在另一台设备还原画面。"],
        ],
      },
      {
        title: "导出横向精灵表并导入引擎",
        intro: "按单格尺寸切开横向透明精灵表。",
        points: [
          ["Godot 4", "Godot 4 用户可以把 ZIP 的 vfx 目录放到 project.godot 同级，然后把 .tres 加载到 AnimatedSprite2D 的 Sprite Frames。"],
          ["Unity", "Unity 中将 PNG 导入为 Multiple 精灵，按单格尺寸切片，按顺序将精灵赋给附带的 C# 播放脚本。"],
          ["Phaser 3", "Phaser 3 中同时加载 PNG 和图集 JSON，再用示例代码播放编号帧。"],
        ],
      },
    ],
    notes: [
      ["PNG 精灵表和 GIF 预览", "PNG 将每帧透明图像从左到右排成一行。以单格尺寸切片，并使用最近邻采样。 要给同伴展示动画，可导出透明 GIF，也可给 GIF 加纯深色背景。"],
      ["CC0 许可和本机生成", "生成的画面及引擎示例采用 CC0 1.0 Universal，可在个人或商业项目中使用、修改及再分发，无需署名。完整许可文本随引擎 ZIP 提供。绘制和编码都在当前浏览器内完成。分享链接仅含恢复效果所需的参数，可以直接存到项目笔记中。"],
    ],
    faq: [
      ["相同种子一定会得到相同结果吗？", "相同的模板、种子和设置会逐帧生成相同的像素画面。只保留种子不能还原对其他参数的修改。"],
      ["哪个格式能保留透明背景？", "精灵表 PNG、三个引擎包中的 PNG 和默认 GIF 都保留透明。勾选 GIF 深色背景时，背景为不透明纯色。"],
      ["我能在商业游戏中使用吗？", "可以。生成素材及引擎示例采用 CC0 1.0 Universal，无需署名。"],
      ["如何导入游戏引擎？", "下载 Godot 4、Unity 或 Phaser 3 ZIP 并按 README 操作。每个包都包含横向精灵表以及对应的帧定义或播放示例。"],
    ],
  },
  ja: {
    heading: "ゲーム用のピクセルエフェクトを作る",
    cards: [
      {
        title: "伝えたい動きからテンプレートを選ぶ",
        intro: "プレイヤーに伝えたい動きから選びます。",
        points: [
          ["瞬間の反応", "キャラクターが勢いよく移動する場面では、地面に沿って広がる砂煙を試してください。攻撃が当たった瞬間には、衝撃波と四方向の火花で短く強い反応を作れます。宝箱を開けた直後の報酬には、コインと宝石が弾むテンプレートが向いています。"],
          ["継続する効果", "フィールドに落ちたレアアイテムには、星が上る光柱を使うと位置が伝わります。状態を見せる場合は、回転する召喚陣、広がるシールド、泡立つ毒の雲、上昇する火の粉を選んでください。"],
          ["動きの比較", "まず動きを決めてから色を調整すると、その場面に合う見え方を見つけやすくなります。"],
        ],
      },
      {
        title: "素材と同じ解像度・尺にそろえる",
        intro: "使う画面に合わせて解像度と尺を調整します。",
        points: [
          ["ピクセルの大きさ", "小さいキャラクターの足元には 48 × 48、汎用エフェクトには 64 × 64、広がる光や輪に余白が必要なら 96 × 96 を試します。明暗の市松模様を切り替え、背景によって読みにくい輪郭がないか確かめましょう。"],
          ["再生時間", "8フレームを24 FPSで再生すると約3分の1秒です。24フレームを12 FPSで再生すると2秒になり、泡や火の粉が上る様子を見せられます。"],
          ["粒子の数", "形が読みにくいときはキャンバスを大きくする前に粒子数を減らすと調整しやすくなります。"],
        ],
      },
      {
        title: "動きと配色を見比べる",
        intro: "動き、配色、シードの順に調整します。",
        points: [
          ["拡散と重力", "拡散速度は飛び散る距離や粒子が巡る速さに影響します。重力を正にすると下に落ちやすく、負にすると上昇しやすくなります。"],
          ["3色の配色", "3色のコア、中間色、輪郭色を使い、中心の光と影を描き分けます。一時停止やフレーム送りで、最も密なフレームを確認してください。"],
          ["設定の再現", "シードを固定すると同じ粒子で変更前後を比べられます。配置を変えたいときはランダムシードを使い、気に入った状態は設定リンクとして保存します。"],
        ],
      },
      {
        title: "スプライトシートをエンジンで使う",
        intro: "透明 PNG をセルのサイズで分割します。",
        points: [
          ["Godot 4", "Godot 4 では vfx フォルダーを project.godot と同じ階層に置き、AnimatedSprite2D の Sprite Frames に .tres を指定します。"],
          ["Unity", "Unity では Multiple として読み込み、セルサイズで切り出して同梱の C# の配列に順に登録します。"],
          ["Phaser 3", "Phaser 3 では PNG とアトラス JSON をセットにして読み込み、サンプルのコードで連番のフレームを再生します。"],
        ],
      },
    ],
    notes: [
      ["PNG シートと GIF プレビュー", "透明 PNG は左から右に並ぶ一列のスプライトシートです。セルと同じ幅と高さで分割し、補間は最近傍にします。 共有用には透明 GIF、暗い下地が必要なら暗色背景付き GIF を選べます。"],
      ["CC0 と端末内生成", "生成された素材とエンジン例は CC0 1.0 Universal です。クレジット表記なしで商用利用、編集、再配布ができます。ZIP に正式なライセンス文書を同梱しています。描画とエンコードはブラウザー内で完結し、設定リンクには再生成に必要な値が入ります。"],
    ],
    faq: [
      ["同じシードで同じエフェクトを再現できますか？", "テンプレート、シード、設定がすべて同じなら、各フレームのピクセルも順序も同じになります。"],
      ["透過に対応する形式はどれですか？", "PNG、各エンジンパックのシート、既定の GIF が透過に対応します。GIF の暗い背景を有効にすると背景が単色になります。"],
      ["商用ゲームで使えますか？", "はい。生成素材と同梱例は CC0 1.0 Universal で、クレジット表記は任意です。"],
      ["ゲームエンジンに取り込むには？", "対応する ZIP の README を参照してください。Godot 4、Unity、Phaser 3 の各セットに PNG とフレーム定義または再生例が入っています。"],
    ],
  },
  ko: {
    heading: "게임에 쓸 픽셀 효과 만들기",
    cards: [
      {
        title: "장면에 맞는 움직임 고르기",
        intro: "플레이어에게 어떤 정보를 보여줄지부터 정하세요.",
        points: [
          ["짧게 터지는 효과", "발이 지면을 스치는 대시에는 뒤로 퍼진 뒤 위로 말리는 먼지가 어울립니다. 타격에는 짧은 충격파와 네 방향의 불티를 더할 수 있습니다."],
          ["보상과 지속 효과", "상자를 열 때는 동전과 보석이 튀어 오르게 하고, 필드에 남아 있는 희귀 아이템은 빛기둥과 올라가는 별로 표시하세요. 지속 효과에는 회전하는 소환진, 퍼지는 보호막, 기포가 올라오는 독 구름, 위로 흩날리는 잔불을 활용할 수 있습니다."],
          ["움직임 비교", "먼저 템플릿의 움직임을 비교하고 나서 속도와 색을 조절하면 장면에 맞추기 쉽습니다."],
        ],
      },
      {
        title: "게임의 픽셀 크기와 재생 시간 맞추기",
        intro: "캐릭터와 배경에 맞춰 크기와 재생 시간을 정하세요.",
        points: [
          ["픽셀 크기", "작은 캐릭터 곁에는 48 × 48, 일반적인 효과에는 64 × 64를 써 보세요. 넓은 고리나 빛기둥에 여백이 필요하면 96 × 96을 쓰면 됩니다. 밝고 어두운 체크 배경을 번갈아 켜서 장면 속에서도 윤곽이 살아 있는지 확인하세요."],
          ["재생 시간", "8프레임을 24 FPS로 틀면 약 3분의 1초라 강한 한 번의 타격에 적합합니다. 24프레임을 12 FPS로 틀면 2초가 되므로 천천히 요동하는 구름을 보여 주기 좋습니다."],
          ["윤곽 확인", "효과가 너무 복잡해 보이면 먼저 입자 수와 크기를 줄여 보세요."],
        ],
      },
      {
        title: "움직임과 색상 조정하기",
        intro: "움직임을 조절한 뒤 색과 시드를 비교하세요.",
        points: [
          ["확산과 중력", "확산 속도를 올리면 충격파나 먼지가 더 빠르게 퍼지고 지속 입자는 더 빠르게 순환합니다. 양수 중력은 아래로, 음수 중력은 위로 움직이는 경향을 강화합니다."],
          ["세 가지 색상", "팔레트의 중심색으로 반짝임을, 중간색으로 몸체를, 가장자리색으로 윤곽을 잡으세요. 재생을 멈추고 프레임을 넘기면 입자가 서로 겹치는 부분도 확인할 수 있습니다."],
          ["설정 재현", "비교 중에는 시드를 고정해 같은 입자를 추적하고, 새로운 배치가 필요할 때 무작위 시드를 선택하세요. 설정 링크를 복사하면 다른 기기에서도 같은 화면을 재현할 수 있습니다."],
        ],
      },
      {
        title: "스프라이트 시트와 엔진 팩 가져오기",
        intro: "투명 PNG를 셀 크기에 맞춰 자르세요.",
        points: [
          ["Godot 4", "Godot 4에서는 vfx 폴더를 project.godot 옆에 복사하고 AnimatedSprite2D에 .tres SpriteFrames를 지정합니다."],
          ["Unity", "Unity에서는 Multiple로 가져온 뒤 Sprite Editor에서 셀 크기로 잘라 C# 컴포넌트에 순서대로 등록합니다."],
          ["Phaser 3", "Phaser 3에서는 PNG와 아틀라스 JSON을 함께 읽고 제공된 코드로 번호가 붙은 프레임을 재생합니다."],
        ],
      },
    ],
    notes: [
      ["PNG 시트와 GIF 미리보기", "투명 PNG는 왼쪽에서 오른쪽으로 한 줄에 프레임을 배치합니다. 표시된 셀 크기로 잘라서 포인트 또는 최근접 필터로 표시하세요. 예를 들어 캐릭터가 여러 번 연속으로 달리는 장면이라면 먼지를 크게 키우기보다 발밑에 남는 짧은 프레임을 골라 보세요. 반대로 멀리 있는 보상은 빛기둥이 주변 오브젝트와 겹쳐도 위치를 알 수 있도록 중심색과 테두리의 대비를 확인하는 편이 좋습니다. 실제 게임에서 쓸 배율로 시트를 표시한 뒤 카메라를 움직여 보면 작은 점이 지형의 디테일 속에서도 읽히는지 알 수 있습니다."],
      ["GIF 미리보기", "애니메이션 미리보기를 공유할 때는 투명 GIF 또는 단색 어두운 GIF를 고를 수 있습니다."],
      ["CC0 라이선스와 기기 내 생성", "생성된 프레임과 엔진 예제는 CC0 1.0 Universal로 제공됩니다. 출처 표기 없이 개인 또는 상업용 게임에서 사용하고, 수정하고, 재배포할 수 있습니다. 엔진 ZIP에는 라이선스 전문이 들어 있습니다. 렌더링과 인코딩은 브라우저에서 이루어지며, 공유 링크에 효과를 다시 만드는 데 필요한 값이 담깁니다."],
    ],
    faq: [
      ["같은 시드로 같은 효과를 만들 수 있나요?", "템플릿, 시드, 설정이 같으면 픽셀과 프레임 순서도 같습니다. 시드만으로 다른 설정까지 복원할 수는 없습니다."],
      ["어떤 형식이 투명 배경을 유지하나요?", "PNG, 엔진 팩의 시트, 기본 GIF가 투명 배경을 지원합니다. GIF에 어두운 배경을 선택하면 단색으로 채워집니다."],
      ["상업용 게임에 사용할 수 있나요?", "네. 생성된 에셋과 엔진 예제는 CC0 1.0 Universal이며 표기는 선택 사항입니다."],
      ["게임 엔진에 어떻게 가져오나요?", "Godot 4, Unity, Phaser 3 중 원하는 ZIP을 내려받아 README를 따르세요. 시트와 프레임 데이터 또는 재생 예제가 들어 있습니다."],
    ],
  },
  es: {
    heading: "Cómo crear efectos pixel art para tu juego",
    cards: [
      {
        title: "Elige un movimiento que encaje con la escena",
        intro: "Empieza por la señal que quieres dar al jugador.",
        points: [
          ["Ráfagas breves", "El polvo de carrera se proyecta hacia atrás y se curva al subir. El anillo de impacto abre una onda rápida con chispas en cuatro direcciones."],
          ["Recompensas", "Para el premio de un cofre, la lluvia de monedas hace rebotar monedas y gemas con diferentes trayectorias. Si el objeto queda en el escenario, márcalo con un haz de botín y estrellas ascendentes."],
          ["Efectos sostenidos", "Para efectos sostenidos, prueba las runas giratorias del círculo de invocación, el pulso de escudo, las burbujas de la nube tóxica o las brasas que suben sobre el fuego."],
        ],
      },
      {
        title: "Ajusta la resolución y la duración a tu juego",
        intro: "Adapta el lienzo y la duración a la escena.",
        points: [
          ["Tamaño de píxel", "Un lienzo de 48 × 48 suele bastar para efectos junto a personajes pequeños. Prueba 64 × 64 como punto de partida general y 96 × 96 cuando un anillo amplio necesite espacio alrededor. Alterna entre las dos cuadrículas para comprobar qué colores se pierden contra el fondo."],
          ["Duración", "Ocho fotogramas a 24 FPS duran aproximadamente un tercio de segundo, apropiado para un golpe breve. Veinticuatro fotogramas a 12 FPS duran dos segundos, con margen para que una nube se agite con calma."],
          ["Silueta", "Si la silueta se vuelve confusa, reduce la cantidad o el tamaño de las partículas antes de ampliar el lienzo."],
        ],
      },
      {
        title: "Ajusta el movimiento, el color y la semilla",
        intro: "Ajusta el movimiento antes de comparar el color y la semilla.",
        points: [
          ["Dispersión y gravedad", "La velocidad controla cuánto se dispersa una ráfaga o la rapidez con que se renuevan las partículas de un efecto ambiental. La gravedad positiva favorece la caída y la negativa ayuda a subir al humo y las chispas."],
          ["Tres colores", "Usa el color de núcleo para los brillos, el intermedio para el cuerpo y el de borde para separar la silueta. Pausa o arrastra el control de fotograma para revisar los detalles."],
          ["Reutilizar ajustes", "Mantén la semilla al comparar parámetros para seguir las mismas partículas. Genera otra semilla si quieres una distribución diferente. Copia el enlace de ajustes para volver después a la misma configuración."],
        ],
      },
      {
        title: "Importa la hoja o usa un paquete para tu motor",
        intro: "Corta la hoja transparente por tamaño de celda.",
        points: [
          ["Godot 4", "En Godot 4, coloca la carpeta vfx junto a project.godot y asigna el recurso .tres SpriteFrames a un AnimatedSprite2D."],
          ["Unity", "En Unity, importa el PNG en modo Multiple, corta por tamaño de celda y asigna los sprites ordenados al reproductor C# incluido."],
          ["Phaser 3", "En Phaser 3, carga juntos el PNG y el atlas JSON y reproduce los nombres numerados con el ejemplo de escena."],
        ],
      },
    ],
    notes: [
      ["Hojas PNG y vistas previas GIF", "El PNG contiene todos los fotogramas de izquierda a derecha en una fila transparente. Corta la hoja en celdas del tamaño indicado y usa filtrado de vecino más cercano. Para compartir una vista previa, exporta un GIF transparente o añade un fondo oscuro sólido."],
      ["Usa los recursos con CC0", "Los fotogramas generados y los ejemplos para motores se ofrecen con CC0 1.0 Universal. Puedes usarlos, modificarlos y redistribuirlos en juegos comerciales o personales sin atribución obligatoria. Los ZIP incluyen el texto legal completo. El navegador dibuja y codifica en tu dispositivo y el enlace lleva los parámetros para recrear el efecto."],
    ],
    faq: [
      ["¿Una misma semilla siempre produce el mismo efecto?", "Sí, si utilizas la misma plantilla y los mismos ajustes. La semilla por sí sola no recupera el resto de parámetros."],
      ["¿Qué descargas conservan la transparencia?", "La hoja PNG, los paquetes para motores y el GIF predeterminado conservan la transparencia. La opción de GIF oscuro rellena el fondo con un color sólido."],
      ["¿Puedo usar estos efectos en un juego comercial?", "Sí. Los recursos generados y los ejemplos se publican con CC0 1.0 Universal. La atribución es opcional."],
      ["¿Cómo incorporo un efecto a mi motor?", "Descarga el ZIP de Godot 4, Unity o Phaser 3 y sigue su README. Incluye la hoja horizontal y los datos o ejemplos de reproducción propios del motor."],
    ],
  },
};
