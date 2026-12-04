const en = {
  cards: [
    ["Choose a species and style", "Start with Oak, Pine or Weeping willow. Adjust Growth and use the seed to keep a shape you like."],
    ["Give the tree four seasons", "Try all four season shortcuts. Export the strip to get spring, summer, autumn and winter side by side."],
    ["Pick a camera for your game", "Use front view for a platformer or Standard Isometric for a tactical map. Choose 64 px or 128 px for a crisp pixel sprite."],
    ["Import into your engine", "Import GLB as a scene in Godot 4 or through a glTF importer in Unity. Load transparent PNGs as images or spritesheets in Phaser 3."],
  ],
  faq: [
    ["Can I use these trees in a commercial game?", "Yes. You can use the rendered PNGs and baked GLB models in commercial games. The generator uses @casmo/tree.js under the MIT License."],
    ["Does the GLB include wind and seasonal animation?", "The GLB contains a static tree with the selected growth and season baked into its geometry and materials. Wind is available in the preview."],
    ["How are the four seasons arranged?", "The transparent PNG contains one row of four equally sized frames in this order: spring, summer, autumn, winter. Each frame uses the current camera and resolution."],
    ["Can someone reopen the exact same tree?", "Yes. Copy the settings link to share the species, style, seed, growth, season and camera settings. Opening it rebuilds the tree in the browser."],
  ],
};
const zh = {
  cards: [
    ["选定树种、画风与生长阶段", "从橡树、松树或垂柳开始。调整生长阶段，再记下随机种子，随时复现喜欢的形态。"],
    ["用四季精灵条表现环境变化", "点击四季快捷点预览换叶。导出四季条，把春夏秋冬排在同一张透明图里。"],
    ["匹配游戏相机与精灵分辨率", "横版游戏可选正面平视角，战棋地图可选标准等距视角。选择 64 或 128 像素保留清晰轮廓。"],
    ["导入 Godot、Unity 或 Phaser", "将 GLB 导入 Godot 4 场景，或在 Unity 中使用 glTF 导入器。Phaser 3 可直接加载透明 PNG 与精灵表。"],
  ],
  faq: [
    ["导出的树木可以用于商业游戏吗？", "可以。透明 PNG 和烘焙 GLB 都可用于商业游戏。生成器使用 MIT 协议的 @casmo/tree.js。"],
    ["GLB 是否带有风吹和换季动画？", "GLB 将所选生长阶段与季节烘焙到静态几何和材质中。可在预览中开启风吹效果。"],
    ["四季精灵条如何排列？", "透明 PNG 从左到右依次为春、夏、秋、冬，四帧使用相同尺寸和当前相机视角。"],
    ["别人打开参数链接能复现同一棵树吗？", "可以。参数链接包含树种、画风、随机种子、生长阶段、季节和相机设置。浏览器会根据这些参数生成同一棵树。"],
  ],
};
const ja = {
  cards: [
    ["樹種と画風を選ぶ", "ナラ、マツ、シダレヤナギから試してみましょう。成長段階を調整し、気に入った形のシードを控えます。"],
    ["四季をスプライトシートにする", "季節ボタンで葉の変化を確認し、春夏秋冬を一列に並べた透過 PNG を書き出します。"],
    ["ゲームに合うカメラを選ぶ", "横スクロールには正面、戦術マップには標準アイソメが適しています。ドット絵は 64 px または 128 px で書き出せます。"],
    ["ゲームエンジンに取り込む", "GLB を Godot 4 のシーンや Unity の glTF インポーターで読み込みます。Phaser 3 は透過 PNG を画像やスプライトシートに使えます。"],
  ],
  faq: [
    ["商用ゲームで使えますか？", "はい。出力した PNG とベイク済み GLB は商用ゲームに利用できます。生成器は MIT ライセンスの @casmo/tree.js を使用しています。"],
    ["GLB に風や季節のアニメーションは含まれますか？", "GLB は指定した成長と季節を形状とマテリアルに焼き込んだ静的モデルです。風による揺れはプレビューで確認できます。"],
    ["四季のフレームはどう並びますか？", "透過 PNG の左から春、夏、秋、冬の順です。4 フレームとも同じサイズで、現在のカメラ視点を使います。"],
    ["同じ樹木を共有できますか？", "設定リンクには樹種、画風、シード、成長、季節、カメラ設定が含まれます。開くとブラウザーで同じ樹木を再生成します。"],
  ],
};
const ko = {
  cards: [
    ["수종과 화풍 고르기", "참나무, 소나무, 수양버들부터 골라 보세요. 성장 단계를 조절하고 마음에 드는 모양의 시드를 기록하세요."],
    ["사계절을 스프라이트 스트립으로 만들기", "계절 버튼으로 잎의 변화를 확인하세요. 사계절 스트립을 내보내면 봄, 여름, 가을, 겨울이 한 줄에 담깁니다."],
    ["게임에 맞는 카메라 선택하기", "횡스크롤에는 정면, 전술 맵에는 표준 아이소메트릭 시점을 써 보세요. 픽셀 스프라이트는 64 px 또는 128 px로 내보냅니다."],
    ["게임 엔진에 가져오기", "GLB를 Godot 4 씬으로 가져오거나 Unity의 glTF 임포터에서 여세요. Phaser 3에서는 투명 PNG를 이미지나 스프라이트시트로 사용할 수 있습니다."],
  ],
  faq: [
    ["상업 게임에 써도 되나요?", "네. 투명 PNG와 베이크된 GLB를 상업 게임에 사용할 수 있습니다. 생성기는 MIT 라이선스의 @casmo/tree.js를 사용합니다."],
    ["GLB에 바람과 계절 애니메이션이 있나요?", "GLB는 선택한 성장 단계와 계절을 메시와 재질에 굽는 정적 모델입니다. 바람의 효과는 미리보기에서 확인할 수 있습니다."],
    ["사계절 프레임은 어떻게 배치되나요?", "투명 PNG에 봄, 여름, 가을, 겨울이 왼쪽부터 한 줄로 배치됩니다. 네 프레임에 현재 카메라와 해상도가 적용됩니다."],
    ["같은 나무를 공유할 수 있나요?", "설정 링크에 수종, 화풍, 시드, 성장, 계절, 카메라 정보가 들어갑니다. 브라우저에서 열면 같은 나무를 다시 생성합니다."],
  ],
};
const es = {
  cards: [
    ["Elige especie y estilo", "Prueba con roble, pino o sauce llorón. Ajusta el crecimiento y guarda la semilla para repetir la forma que prefieras."],
    ["Crea una tira con las cuatro estaciones", "Prueba los accesos de estación para observar el follaje. Exporta la tira para reunir primavera, verano, otoño e invierno."],
    ["Escoge la cámara de tu juego", "Prueba la frontal en plataformas y la isométrica estándar en mapas tácticos. Elige 64 px o 128 px para un sprite de píxel nítido."],
    ["Importa en tu motor", "Abre el GLB como escena en Godot 4 o con un importador glTF en Unity. Usa los PNG transparentes como imágenes u hojas de sprites en Phaser 3."],
  ],
  faq: [
    ["¿Puedo usar los árboles en un juego comercial?", "Sí. Puedes usar los PNG y GLB horneados en juegos comerciales. El generador usa @casmo/tree.js con licencia MIT."],
    ["¿Incluye el GLB animaciones de viento y estaciones?", "El GLB es un modelo estático con el crecimiento y la estación aplicados a su geometría y materiales. El viento se puede activar en la vista previa."],
    ["¿Cómo se ordenan las cuatro estaciones?", "El PNG transparente tiene cuatro fotogramas iguales en una fila: primavera, verano, otoño e invierno. Cada uno usa la cámara y la resolución actuales."],
    ["¿Puedo compartir el mismo árbol?", "El enlace de ajustes incluye especie, estilo, semilla, crecimiento, estación y cámara. Al abrirlo, el navegador reconstruye el mismo árbol."],
  ],
};
export const treeGuides = { en, zh, ja, ko, es };
