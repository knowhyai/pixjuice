// Static, crawlable policy and technical disclosures, shared by all five locales.
const copy = {
 en: {
  standards:'Content Standards, Prohibited Uses, Reporting & Moderation', intro:'These rules apply to any content uploaded to, processed with, or distributed in connection with our tools or services. The following are prohibited:',
  categories:['Sexually explicit content, NSFW material or pornography','Graphic violence or gore','Hate speech or harassment','Child sexual abuse material (CSAM) or child endangerment','Non-consensual deepfakes or impersonation','Copyright or trademark infringement'],
  enforcement:'We may issue a warning, suspend or terminate access, revoke paid Studio Pack licenses or entitlements, and remove offending content or links.',
  reporting:'Report violations or infringement to support@pixelartvfx.com with the relevant URLs and details. Reports are acknowledged and reviewed within 2 business days.',
  moderation:'A human reviews every submitted report. Upon a confirmed violation, we immediately remove the offending content or links or revoke the relevant access or entitlements. To appeal, email support@pixelartvfx.com.',
  technology:'Underlying Technology & Model Disclosure',
  local:'Our interactive browser tools, including Pixel Upscaler, Image-to-Pixel Art, Normal Map Generator, Procedural VFX Generator and Sprite Recolor, execute 100% locally in your browser using deterministic classical algorithms. These include nearest-neighbor integer scaling, Scale2x/EPX, xBR-style edge interpolation, ordered Bayer dithering, Sobel normal-map filtering and Canvas2D procedural particle math. They do not call third-party generative AI models or upload user images to external cloud APIs.',
  props:'Separately, select static pre-rendered 3D prop meshes in the catalog were assisted offline with Tripo 3D and processed and re-rendered locally using deterministic Blender/Three.js pipelines before human curation and publication.'
 },
 zh: {
  standards:'内容标准、禁止用途、举报与审核', intro:'以下规则适用于上传至我们的工具或服务、由其处理或与其相关联分发的任何内容。禁止以下内容：',
  categories:['色情、露骨性内容或不适合工作场所（NSFW）的内容','血腥暴力或肢解画面','仇恨言论或骚扰','儿童性虐待材料（CSAM）或危害儿童安全的内容','未经同意的深度伪造或冒充','侵犯版权或商标权'],
  enforcement:'我们可发出警告、暂停或终止访问、撤销付费 Studio Pack 许可或权益，并移除违规内容或链接。',
  reporting:'请将相关网址和详情发送至 support@pixelartvfx.com，举报违规或侵权。我们将在 2 个工作日内确认收到并审核举报。',
  moderation:'每份举报均由人工审核。确认违规后，我们立即移除违规内容或链接，或撤销相关访问权或权益。如需申诉，请发送邮件至 support@pixelartvfx.com。',
  technology:'底层算法与模型说明',
  local:'我们的交互式浏览器工具，包括像素放大、图像转像素画、法线贴图生成器、程序化 VFX 生成器及精灵调色，均在您的浏览器中 100% 本地运行，使用确定性的传统算法，包括最近邻整数缩放、Scale2x/EPX、xBR 风格边缘插值、有序 Bayer 抖动、Sobel 法线贴图滤波及 Canvas2D 程序化粒子计算。它们不会调用第三方生成式 AI 模型，也不会将用户图像上传至外部云 API。',
  props:'另有部分目录中的静态预渲染 3D 道具网格在离线制作阶段借助 Tripo 3D，随后通过确定性的 Blender/Three.js 流程在本地处理和重新渲染，并经人工精选后发布。'
 },
 ja: {
  standards:'コンテンツ基準、禁止用途、通報とモデレーション', intro:'この規則は、ツールやサービスにアップロード、処理、またはそれらに関連して配布されるすべてのコンテンツに適用されます。以下は禁止です。',
  categories:['性的に露骨な内容、NSFW またはポルノ','残虐な暴力や流血表現','ヘイトスピーチや嫌がらせ','児童性的虐待資料（CSAM）または児童を危険にさらす内容','同意のないディープフェイクやなりすまし','著作権または商標権の侵害'],
  enforcement:'警告、アクセスの停止または終了、有料 Studio Pack のライセンスや権利の取り消し、違反コンテンツやリンクの削除を行う場合があります。',
  reporting:'違反や権利侵害は、該当 URL と詳細を添えて support@pixelartvfx.com に通報してください。2営業日以内に受領を通知し、審査します。',
  moderation:'提出された通報はすべて人が審査します。違反が確認された場合、違反コンテンツやリンクを直ちに削除するか、関連するアクセスや権利を取り消します。異議申し立ては support@pixelartvfx.com へお送りください。',
  technology:'基盤技術とモデルの開示',
  local:'Pixel Upscaler、画像のピクセルアート変換、法線マップ生成、プロシージャル VFX 生成、スプライト色変更を含む対話型ツールは、決定論的な古典アルゴリズムを用いてブラウザ内で100%ローカルに実行されます。最近傍の整数拡大、Scale2x/EPX、xBR 方式のエッジ補間、Bayer 順序ディザ、Sobel 法線マップフィルタ、Canvas2D のプロシージャル粒子計算を使用します。第三者の生成 AI モデルを呼び出さず、ユーザー画像を外部クラウド API にアップロードしません。',
  props:'一方、カタログの一部の静的な事前レンダリング済み 3D 小物メッシュは、オフライン制作で Tripo 3D の支援を受け、決定論的な Blender/Three.js パイプラインでローカル処理・再レンダリングした後、人が選定して公開しました。'
 },
 ko: {
  standards:'콘텐츠 기준, 금지된 사용, 신고 및 검토', intro:'이 규칙은 도구나 서비스에 업로드되거나 처리되거나 이와 관련하여 배포되는 모든 콘텐츠에 적용됩니다. 다음 콘텐츠는 금지됩니다.',
  categories:['노골적인 성적 콘텐츠, NSFW 또는 음란물','잔혹한 폭력 또는 유혈 콘텐츠','혐오 발언 또는 괴롭힘','아동 성착취물(CSAM) 또는 아동을 위험에 빠뜨리는 콘텐츠','동의 없는 딥페이크 또는 사칭','저작권 또는 상표권 침해'],
  enforcement:'경고, 접근 정지 또는 종료, 유료 Studio Pack 라이선스나 권한 철회, 위반 콘텐츠 또는 링크 삭제 조치를 취할 수 있습니다.',
  reporting:'위반이나 권리 침해는 관련 URL과 상세 내용을 첨부하여 support@pixelartvfx.com으로 신고하세요. 영업일 2일 이내에 접수를 알리고 검토합니다.',
  moderation:'제출된 모든 신고는 사람이 검토합니다. 위반이 확인되면 위반 콘텐츠나 링크를 즉시 삭제하거나 관련 접근 또는 권한을 철회합니다. 이의 제기는 support@pixelartvfx.com으로 보내 주세요.',
  technology:'기반 기술 및 모델 공개',
  local:'Pixel Upscaler, 이미지 픽셀 아트 변환, 노멀 맵 생성기, 절차적 VFX 생성기 및 스프라이트 색상 변경을 포함한 대화형 도구는 결정론적 고전 알고리즘으로 브라우저에서 100% 로컬 실행됩니다. 최근접 정수 확대, Scale2x/EPX, xBR 방식 경계 보간, 순서형 Bayer 디더링, Sobel 노멀 맵 필터 및 Canvas2D 절차적 입자 계산을 사용합니다. 제3자 생성형 AI 모델을 호출하거나 사용자 이미지를 외부 클라우드 API에 업로드하지 않습니다.',
  props:'별도로 카탈로그의 일부 정적 사전 렌더링 3D 소품 메시 제작에는 오프라인 제작 단계에서 Tripo 3D의 도움을 받았으며, 결정론적 Blender/Three.js 파이프라인으로 로컬 처리 및 재렌더링한 후 사람이 선별하여 공개했습니다.'
 },
 es: {
  standards:'Normas de contenido, usos prohibidos, denuncias y moderación', intro:'Estas reglas se aplican a todo contenido subido, procesado o distribuido en relación con nuestras herramientas o servicios. Se prohíben:',
  categories:['Contenido sexual explícito, NSFW o pornografía','Violencia gráfica o imágenes sangrientas','Discurso de odio o acoso','Material de abuso sexual infantil (CSAM) o puesta en peligro de menores','Ultrafalsificaciones sin consentimiento o suplantación de identidad','Infracción de derechos de autor o marcas'],
  enforcement:'Podemos advertir, suspender o terminar el acceso, revocar licencias o derechos del Studio Pack de pago y retirar contenido o enlaces infractores.',
  reporting:'Denuncia infracciones escribiendo a support@pixelartvfx.com con las URL y los detalles pertinentes. Acusamos recibo y revisamos las denuncias en un plazo de 2 días hábiles.',
  moderation:'Una persona revisa todas las denuncias recibidas. Cuando se confirma una infracción, retiramos inmediatamente el contenido o los enlaces infractores o revocamos el acceso o los derechos correspondientes. Para apelar, escribe a support@pixelartvfx.com.',
  technology:'Divulgación de tecnología y modelos subyacentes',
  local:'Nuestras herramientas interactivas, incluidas Pixel Upscaler, conversión de imagen a pixel art, generador de mapas normales, generador VFX procedural y recoloración de sprites, se ejecutan al 100% localmente en el navegador mediante algoritmos clásicos deterministas. Incluyen escalado entero por vecino más cercano, Scale2x/EPX, interpolación de bordes tipo xBR, tramado ordenado Bayer, filtrado Sobel de mapas normales y cálculos procedurales de partículas con Canvas2D. No llaman a modelos de IA generativa de terceros ni suben imágenes de usuarios a API externas en la nube.',
  props:'Por separado, algunas mallas 3D estáticas prerenderizadas del catálogo se crearon con ayuda de Tripo 3D durante la producción fuera del sitio y se procesaron y renderizaron de nuevo localmente mediante procesos deterministas de Blender/Three.js antes de la selección humana y publicación.'
 }
};
const email = s => s.replaceAll('support@pixelartvfx.com', '<a href="mailto:support@pixelartvfx.com">support@pixelartvfx.com</a>');
export function contentStandards(lang) { const c=copy[lang]; return `<section class="content-standards" aria-labelledby="content-standards"><h2 id="content-standards">${c.standards}</h2><p>${c.intro}</p><ul>${c.categories.map(item=>`<li>${item}</li>`).join('')}</ul><p>${c.enforcement}</p><p>${email(c.reporting)}</p><p>${email(c.moderation)}</p></section>`; }
export function technologyDisclosure(lang) { const c=copy[lang]; return `<section class="technology-disclosure" aria-labelledby="technology-disclosure"><h2 id="technology-disclosure">${c.technology}</h2><p>${c.local}</p><p>${c.props}</p></section>`; }
