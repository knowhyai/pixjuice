import { gameViews } from "../lib/assets/game-views.mjs";

const copyKeys = [
  "title", "orbit", "style", "semi", "pixel", "direction", "projection", "orthographic", "perspective",
  "azimuth", "elevation", "png", "sheet4", "sheet8", "zip", "reference", "copy", "copyEn", "copyZh",
  "copied", "copyError", "loading", "error", "downloading", "ready", "format", "all", "views", "model", "modelDownload",
  "pick", "summary", "prop", "building", "character", "allKinds", "kind", "front", "right", "back", "left",
  "drag", "fov",
];
const labels = {
  en: [
    "2D Game Views", "3D Free Orbit", "Output style", "Semi-real PNG", "Pixel Art", "Direction", "Projection", "Orthographic", "Perspective",
    "Azimuth", "Elevation", "Download current view PNG", "Export 4-dir sheet", "Export 8-dir sheet", "Download all 6 views ZIP", "Camera settings & AI reference prompt", "Copy prompt", "Copy English", "Copy Chinese",
    "Prompt copied.", "Select the prompt text to copy it.", "Loading 3D model…", "3D rendering is unavailable. Preset PNGs and the ZIP are still available.", "Preparing PNG…", "PNG ready.", "Delivery format", "All Formats", "2D Sprites & 6 Views", "3D GLB Models", "3D GLB Model",
    "Pick 2D view / 3D", "Each prop includes a 3D GLB and six standard 2D views. Open the workbench to orbit the model and export a transparent PNG from any angle.", "Props", "Buildings", "Characters", "All types", "Asset type", "Front", "Right", "Back", "Left",
    "Drag to orbit · scroll to zoom · arrow keys and +/−", "Vertical FOV",
  ],
  zh: [
    "2D 游戏视角", "3D 自由旋转", "输出风格", "半写实 PNG", "像素风", "朝向", "投影", "正交", "透视",
    "方位角", "俯仰角", "下载当前视角 PNG", "导出 4 向精灵表", "导出 8 向精灵表", "下载六视角 ZIP", "相机参数与 AI 参考提示词", "复制提示词", "复制英文", "复制中文",
    "已复制提示词。", "可选中提示词文本手动复制。", "正在加载 3D 模型…", "当前无法进行 3D 渲染。预设 PNG 和 ZIP 仍可下载。", "正在生成 PNG…", "PNG 已生成。", "交付形态", "全部形态", "2D 精灵与六视角", "3D GLB 模型", "3D GLB 模型",
    "选择 2D 视角 / 3D", "每件道具都提供 3D GLB 和 2D 六大标准视角。打开工作台即可旋转 3D 模型，从任意角度导出透明 PNG。", "道具", "建筑", "角色", "全部类型", "素材类型", "正面", "右侧", "背面", "左侧",
    "拖动旋转 · 滚动缩放 · 支持方向键和 +/−", "垂直视场角",
  ],
  ja: [
    "2D ゲーム視点", "3D 自由回転", "出力スタイル", "セミリアル PNG", "ドット絵", "向き", "投影方式", "正投影", "透視投影",
    "方位角", "仰俯角", "現在の視点を PNG で保存", "4 方向シートを出力", "8 方向シートを出力", "全 6 視点の ZIP を保存", "カメラ設定と AI 用プロンプト", "プロンプトをコピー", "英語版をコピー", "中国語版をコピー",
    "プロンプトをコピーしました。", "プロンプト本文を選択してコピーしてください。", "3D モデルを読み込み中…", "3D 描画を利用できません。視点別の PNG と ZIP はダウンロードできます。", "PNG を生成中…", "PNG を生成しました。", "収録形式", "すべての形式", "2D スプライトと 6 視点", "3D GLB モデル", "3D GLB モデル",
    "2D 視点・3D を選ぶ", "各小物に 3D GLB と標準の 2D 視点を 6 種類収録。ワークベンチでモデルを回せば、好きな角度から透明 PNG を出力できます。", "小物", "建物", "キャラクター", "すべての種類", "素材の種類", "正面", "右", "背面", "左",
    "ドラッグで回転、スクロールで拡大縮小。矢印キーと +/− に対応", "垂直画角",
  ],
  ko: [
    "2D 게임 시점", "3D 자유 회전", "출력 스타일", "반실사 PNG", "픽셀 아트", "방향", "투영 방식", "직교 투영", "원근 투영",
    "방위각", "고도각", "현재 시점 PNG 다운로드", "4방향 시트 내보내기", "8방향 시트 내보내기", "6개 시점 ZIP 다운로드", "카메라 설정과 AI 참고 프롬프트", "프롬프트 복사", "영어로 복사", "중국어로 복사",
    "프롬프트를 복사했습니다.", "프롬프트 텍스트를 선택해 복사해 주세요.", "3D 모델을 불러오는 중…", "3D 렌더링을 사용할 수 없습니다. 기본 시점 PNG와 ZIP은 다운로드할 수 있습니다.", "PNG 생성 중…", "PNG를 생성했습니다.", "제공 형식", "모든 형식", "2D 스프라이트와 6개 시점", "3D GLB 모델", "3D GLB 모델",
    "2D 시점·3D 선택", "각 소품은 3D GLB와 6개의 표준 2D 시점을 제공합니다. 작업대에서 모델을 돌려 원하는 각도를 투명 PNG로 내보낼 수 있습니다.", "소품", "건물", "캐릭터", "모든 유형", "에셋 유형", "정면", "오른쪽", "뒷면", "왼쪽",
    "드래그로 회전, 스크롤로 확대·축소. 방향키와 +/− 지원", "수직 시야각",
  ],
  es: [
    "Vistas 2D para juegos", "Órbita libre en 3D", "Estilo de salida", "PNG semirrealista", "Arte píxel", "Orientación", "Proyección", "Ortográfica", "Perspectiva",
    "Azimut", "Elevación", "Descargar vista actual en PNG", "Exportar tira de 4 direcciones", "Exportar tira de 8 direcciones", "Descargar ZIP con las 6 vistas", "Parámetros de cámara y prompt para IA", "Copiar prompt", "Copiar en inglés", "Copiar en chino",
    "Prompt copiado.", "Selecciona el texto del prompt para copiarlo.", "Cargando modelo 3D…", "El renderizado 3D no está disponible. Puedes descargar los PNG predefinidos y el ZIP.", "Preparando PNG…", "PNG listo.", "Formato de entrega", "Todos los formatos", "Sprites 2D y 6 vistas", "Modelos GLB 3D", "Modelo GLB 3D",
    "Elegir vista 2D o 3D", "Cada objeto incluye un GLB 3D y seis vistas 2D estándar. Gira el modelo en el visor y exporta un PNG transparente desde cualquier ángulo.", "Objetos", "Edificios", "Personajes", "Todos los tipos", "Tipo de recurso", "Frente", "Derecha", "Atrás", "Izquierda",
    "Arrastra para girar o desplaza para acercar. También puedes usar las flechas y +/−", "Campo visual vertical",
  ],
};

const viewText = {
  en: [
    ["Front Orthographic", "Platformers · side-scrollers", "front orthographic view, camera straight-on 0° azimuth 0° elevation, flat elevation showing front facade only, no side walls or roof top"],
    ["Low-Angle Perspective", "Bosses · landmarks", "low-angle hero perspective shot looking upward from ground level, dramatic perspective emphasizing height and grandeur"],
    ["Front Top-Down 30°", "Top-down RPGs", "front top-down orthographic view, 0° azimuth, 30° downward pitch, showing front face and roof top surface without side walls"],
    ["Standard Isometric 2:1", "Tactical RPGs · strategy", "true isometric orthographic projection, 45° azimuth, 35.264° downward pitch, vertical edges strictly parallel, 2:1 ground grid, zero perspective foreshortening"],
    ["Low Isometric 20°", "City builders · sims", "low-angle isometric orthographic view, 45° azimuth, 20° downward pitch, emphasizing front and side facades with minimal roof area"],
    ["High Isometric 60°", "RTS · tower defense", "high-angle isometric orthographic view, 45° azimuth, 60° downward pitch, roof top surface dominates with compact side walls"],
  ],
  zh: [
    ["正面平视角", "平台跳跃 · 横版卷轴", "建筑/物体正面平视，正交投影，镜头正对正面，不显示左右侧面和屋顶上表面"],
    ["低机位仰视角", "首领特写 · 地标", "低机位仰视角，从下方向上观察，突出高度、宏伟感与压迫感，具有明显透视关系"],
    ["正面斜俯视角", "俯视角 RPG", "正面斜俯视，水平旋转角度为 0 度，镜头向下俯视 30 度，同时展示正面和屋顶上表面，不显示左右侧面，正交投影"],
    ["标准等距视角 2:1", "战棋 · 策略", "正交投影，右前方 45 度，向下俯视约 35.3 度，竖直边保持垂直，地面两组轴线分别与水平线呈 30 度夹角，无透视收缩"],
    ["斜 45° 低俯视角", "城镇建造 · 模拟经营", "右前方 45 度视角，向下俯视 20 度，正面和右侧面展示充分，少量展示屋顶上表面，正交投影"],
    ["斜 45° 高俯视角", "即时战略 · 塔防", "右前方 45 度视角，向下俯视 60 度，正交投影，屋顶上表面占主要视觉面积，正面和侧面墙体可见面积较小"],
  ],
  ja: [
    ["正面の正投影", "横スクロール · アクション", "方位角 0°・仰俯角 0°の正投影。真正面から構え、正面だけを平面的に描き、側面や屋根の上面は見せない。"],
    ["ローアングル", "ボス演出 · ランドマーク", "地面近くから見上げる透視投影。遠近感を強調し、建物や物体の高さと迫力を出す。"],
    ["正面斜め俯瞰 30°", "見下ろし型 RPG", "方位角 0°、俯角 30°の正投影。正面と屋根の上面を見せ、左右の側面は見せない。"],
    ["標準等角投影 2:1", "タクティカル RPG · 戦略", "方位角 45°、俯角 35.264°の等角投影。垂直線は平行に保ち、地面は 2:1 のグリッドで、遠近による縮小は加えない。"],
    ["低めの斜め俯瞰 20°", "街づくり · 経営シム", "右前方 45°、俯角 20°の正投影。正面と右側面を広く見せ、屋根の上面はわずかに見せる。"],
    ["高めの斜め俯瞰 60°", "RTS · タワーディフェンス", "右前方 45°、俯角 60°の正投影。屋根の上面を大きく見せ、正面と側面はコンパクトに描く。"],
  ],
  ko: [
    ["정면 직교 시점", "플랫포머 · 횡스크롤", "방위각 0°, 고도각 0°의 직교 투영. 카메라를 정면에 두고 전면만 평평하게 보여 주며 옆면과 지붕 윗면은 보이지 않게 한다."],
    ["로 앵글 원근 시점", "보스 연출 · 랜드마크", "지면 가까이에서 올려다보는 원근 시점. 높이와 웅장함이 드러나도록 뚜렷한 원근감을 준다."],
    ["정면 내려보기 30°", "탑다운 RPG", "방위각 0°, 하향 30°의 직교 투영. 정면과 지붕 윗면을 함께 보여 주고 양쪽 옆면은 가린다."],
    ["표준 등각 시점 2:1", "전술 RPG · 전략", "방위각 45°, 하향 35.264°의 정등각 직교 투영. 수직선은 평행하게 유지하고 바닥은 2:1 격자로 표현하며 원근에 따른 축소는 없앤다."],
    ["낮은 사선 내려보기 20°", "도시 건설 · 경영", "오른쪽 앞 45°, 하향 20°의 직교 투영. 정면과 오른쪽 벽면을 강조하고 지붕 윗면은 조금만 보이게 한다."],
    ["높은 사선 내려보기 60°", "RTS · 타워 디펜스", "오른쪽 앞 45°, 하향 60°의 직교 투영. 지붕 윗면이 화면에서 가장 큰 면을 차지하고 전면과 측면은 작게 보이게 한다."],
  ],
  es: [
    ["Frontal ortográfica", "Plataformas · desplazamiento lateral", "Vista frontal ortográfica a 0° de azimut y 0° de elevación. Cámara perpendicular a la fachada, con solo el frente visible y sin mostrar laterales ni tejado."],
    ["Contrapicado en perspectiva", "Jefes · monumentos", "Contrapicado en perspectiva desde el nivel del suelo. Acentúa la altura y la monumentalidad con una perspectiva marcada."],
    ["Frontal picada 30°", "RPG de vista superior", "Proyección ortográfica frontal con azimut de 0° e inclinación de 30° hacia abajo. Muestra el frente y la parte superior del tejado, sin paredes laterales."],
    ["Isométrica estándar 2:1", "RPG táctico · estrategia", "Proyección ortográfica isométrica con azimut de 45° e inclinación de 35,264° hacia abajo. Mantén las aristas verticales paralelas y la cuadrícula del suelo 2:1, sin reducción por perspectiva."],
    ["Isométrica baja 20°", "Construcción · gestión", "Proyección ortográfica desde 45° a la derecha e inclinada 20° hacia abajo. Destaca las fachadas frontal y derecha y deja ver una pequeña parte del tejado."],
    ["Isométrica alta 60°", "Estrategia en tiempo real · defensa de torres", "Proyección ortográfica desde 45° a la derecha e inclinada 60° hacia abajo. El tejado ocupa la mayor parte de la vista y las paredes quedan reducidas."],
  ],
};

export const gameViewCopy = Object.fromEntries(Object.entries(labels).map(([lang, strings]) => [lang, {
  ...Object.fromEntries(copyKeys.map((key, index) => [key, strings[index]])),
  presets: Object.fromEntries(gameViews.map(({ id }, index) => [id, viewText[lang][index]])),
}]));
