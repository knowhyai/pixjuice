import { escapeHtml as esc } from "./site-copy.mjs";
import { guideChunks, renderGuideBento } from "./guide-cards.mjs";

const sheetTools = new Map([
  ["image-to-pixel-art/", "pa"], ["sprite-sheet/", "sheet"],
  ["pixel-art-upscaler/", "up"], ["normal-map/", "nm"],
]);

const headings = {
  en: ["Tuning workflow", "Readability", "Timing and motion", "Integration"],
  zh: ["调校流程", "画面可读性", "时序与动势", "接入游戏"],
  ja: ["調整の流れ", "見やすさ", "時間と動き", "ゲームへの組み込み"],
  ko: ["조정 순서", "화면 가독성", "타이밍과 움직임", "게임에 적용"],
  es: ["Flujo de ajuste", "Legibilidad", "Ritmo y movimiento", "Integración"],
};

const motionCopy = {
  en: {
    damage: [
      ["Compare a normal hit with a critical hit.", ["Contrast|Give critical numbers a distinct color and a larger pop.", "Overlap|Trigger several hits in a row and adjust spread so values stay readable."]],
      ["Tune the rise, fall and fade together.", ["Gravity|Set how quickly the number returns after its initial rise.", "Emphasis|Use punch for scale and jitter for critical hits. Set fade long enough to read the value at game speed."]],
      ["Test the copied snippet at the damage event.", ["Placement|Spawn at the struck target and keep HUD coordinates separate from world coordinates.", "Playback|Check the rule in your engine and remove the number after the fade."]],
    ],
    dash: [
      ["Test a dash in both directions.", ["Distance and duration|Match travel to the space the player can cross.", "Curve|Adjust how much movement happens at the start of the dash."]],
      ["Make the afterimages readable against the level.", ["Spacing|Use the interval and count to control how crowded the trail becomes.", "Feedback|Tune lifetime, color and dust at takeoff and landing."]],
      ["Check the game rules at the start of the dash.", ["Invulnerability|Test the configured time window and blink frequency separately from travel.", "Engine code|Try the copied snippet in context and check that afterimages fade when the character moves away."]],
    ],
  },
  zh: {
    damage: [
      ["先对比普通命中和暴击。", ["区分伤害|用独立的颜色和更明显的弹出动势标记暴击。", "连续受击|短时间内多打几次，通过横向散布避免多个数字叠在一起。"]],
      ["一起调整上飘、回落和淡出。", ["重力|控制数字上飘后回落的速度。", "强调反馈|用弹出幅度调整大小，用抖动突出暴击。按实际游戏速度给数值留足阅读时间。"]],
      ["在伤害事件里试用复制的代码。", ["生成位置|在受击目标处生成数字，分别处理世界坐标和 HUD 坐标。", "播放结束|在目标引擎中测试规则，淡出后回收对应节点。"]],
    ],
    dash: [
      ["先向两个方向各试一次冲刺。", ["距离与时长|按玩家需要跨过的空间调整位移。", "动势曲线|调节冲刺起步阶段占总位移的比例。"]],
      ["让残影在实际场景里仍然清楚。", ["间距与数量|用生成间隔和数量限制控制残影的疏密。", "起终点反馈|调节颜色、淡出时间与起步和落点的尘团。"]],
      ["从冲刺开始的一帧检查规则。", ["无敌窗口|将无敌时长、闪烁频率和位移分别测试。", "引擎代码|把示例放进实际场景，确认角色离开后残影按时消退。"]],
    ],
  },
  ja: {
    damage: [
      ["通常ヒットとクリティカルを見比べます。", ["強調|クリティカルは色を変え、表示直後の拡大を強くします。", "重なり|連続でヒットさせ、数値が読めるように横のばらつきを調整します。"]],
      ["上昇、落下、フェードを一緒に調整します。", ["重力|数値が跳ね上がった後に落ちる速さを決めます。", "弾みと揺れ|拡大率とクリティカル時の揺れを設定し、数値を読める時間を残します。"]],
      ["ダメージを処理する箇所でサンプルを試します。", ["表示位置|ヒットした相手の位置から出し、ワールド座標と HUD 座標を分けます。", "再生後|エンジン内で確認し、フェード後に数値を取り除きます。"]],
    ],
    dash: [
      ["左右にダッシュして動きを比べます。", ["距離と時間|キャラクターが越える範囲に合わせます。", "加速感|移動のうち開始直後に進む割合をカーブで変えます。"]],
      ["ステージの背景でも残像が読めるようにします。", ["間隔|生成間隔と上限で残像の密度を整えます。", "見た目|残像の色と寿命、開始地点と終了地点の砂煙を調整します。"]],
      ["ダッシュ開始のフレームで挙動を確認します。", ["無敵時間|移動とは別に無敵と明滅の時間をテストします。", "サンプルコード|ゲーム内で再生し、キャラクターが離れた後も残像が消えるか確認します。"]],
    ],
  },
  ko: {
    damage: [
      ["일반 타격과 치명타를 비교하세요.", ["표시 구분|치명타에는 다른 색과 더 강한 확대 효과를 주세요.", "겹침|연속으로 타격하고 가로 간격을 조절해 숫자가 겹치지 않게 하세요."]],
      ["숫자가 뜨고 떨어지고 사라지는 움직임을 맞추세요.", ["중력|숫자가 올라간 뒤 얼마나 빨리 내려오는지 정하세요.", "강조|확대는 크기를, 흔들림은 치명타를 강조합니다. 실제 게임 속도에서도 숫자를 읽을 시간을 남기세요."]],
      ["피해 이벤트에서 복사한 코드를 실행하세요.", ["배치|맞은 대상 위치에서 숫자를 띄우고 월드 좌표와 HUD 좌표를 분리하세요.", "종료|엔진에서 동작을 확인하고 숫자가 사라지면 제거하세요."]],
    ],
    dash: [
      ["양쪽 방향으로 대시해 보세요.", ["거리와 시간|캐릭터가 건너야 할 공간에 맞춰 이동량을 조절하세요.", "곡선|대시 초반에 얼마나 빠르게 이동할지 정하세요."]],
      ["실제 스테이지에서 잔상이 잘 보이게 하세요.", ["간격과 개수|생성 간격과 최대 개수로 잔상 밀도를 조절하세요.", "시각 효과|잔상의 색과 수명, 출발과 도착 지점의 먼지를 조정하세요."]],
      ["대시를 시작하는 프레임에서 규칙을 확인하세요.", ["무적 시간|이동과 별도로 무적 시간과 깜박임을 테스트하세요.", "엔진 코드|코드를 실제 장면에 적용해 캐릭터가 떠난 뒤 잔상이 사라지는지 확인하세요."]],
    ],
  },
  es: {
    damage: [
      ["Compara un golpe normal con uno crítico.", ["Contraste|Da al crítico un color propio y una ampliación inicial más marcada.", "Superposición|Encadena golpes y ajusta la dispersión para que se lean las cifras."]],
      ["Ajusta el ascenso, la caída y la desaparición.", ["Gravedad|Define la velocidad de caída tras el impulso inicial.", "Énfasis|Ajusta la escala inicial y la vibración del crítico. Deja tiempo para leer la cifra al ritmo del juego."]],
      ["Prueba el código al aplicar el daño.", ["Posición|Haz aparecer la cifra sobre el objetivo y separa las coordenadas del mundo de las del HUD.", "Fin|Comprueba el resultado en el motor y retira la cifra al terminar el fundido."]],
    ],
    dash: [
      ["Prueba el impulso en ambas direcciones.", ["Distancia y duración|Ajusta el recorrido al espacio que necesita cruzar el personaje.", "Curva|Decide qué parte del desplazamiento ocurre al inicio."]],
      ["Comprueba que la estela destaque sobre el nivel.", ["Separación|Ajusta el intervalo y la cantidad para controlar la densidad de las siluetas.", "Efectos|Ajusta el color y la duración de la estela, y el polvo del inicio y el final."]],
      ["Revisa las reglas en el primer fotograma.", ["Invulnerabilidad|Prueba por separado su duración, el parpadeo y el desplazamiento.", "Código|Integra el ejemplo y confirma que la estela desaparece cuando el personaje se aleja."]],
    ],
  },
};

export function renderMotionGuide(mode, lang) {
  const [title, ...labels] = headings[lang];
  const cards = motionCopy[lang][mode].map(([intro, points], index) => ({
    title: esc(labels[index]),
    intro: esc(intro),
    points: points.map(point => {
      const [label, body] = point.split("|");
      return `<strong>${esc(label)}</strong> <span class="guide-point">${esc(body)}</span>`;
    }),
  }));
  return `<section class="guide-copy" data-motion-guide><h2>${esc(title)}</h2>${renderGuideBento(cards)}</section>`;
}

export function renderPageGuides(html, path, lang, t) {
  if (sheetTools.has(path)) {
    const key = sheetTools.get(path);
    return html.replace(/(<section class="sheet-doc">\s*<h2[^>]*>[^<]+<\/h2>)\s*<ol>[\s\S]*?<\/ol>/, (_, heading) => {
      const cards = [1, 2, 3].map(index => {
        const body = t(`${key}.howto${index}`);
        const [, prefix, title, suffix] = body.match(/^(.*?)<(?:b|strong)>(.*?)<\/(?:b|strong)>(.*)$/s) ?? ["", "", "", body];
        const rest = prefix ? body : suffix;
        if (!title) throw new Error(`Missing localized workflow heading: ${lang}/${key}.howto${index}`);
        return { title, ...guideChunks([rest.replace(/^\s*[:：—]?\s*/, "")], lang, { splitClauses: true }) };
      });
      return heading + renderGuideBento(cards);
    });
  }

  if (["about/", "privacy/", "terms/", "contact/", "credits/"].includes(path)) {
    return html.replace(/(<main class="prose[^"]*">[\s\S]*?<p class="lede"[^>]*>[\s\S]*?<\/p>)([\s\S]*?)(<\/main>)/,
      (_, opening, content, closing) => {
        const items = [...content.matchAll(/<h2[^>]*>([\s\S]*?)<\/h2>([\s\S]*?)(?=<h2|$)/g)];
        const sections = [];
        let cards = [];
        let number = 0;
        const flush = () => {
          if (!cards.length) return;
          sections.push(renderGuideBento(cards, { heading: "h2", offset: number }));
          number += cards.length;
          cards = [];
        };
        for (const [, title, body] of items) {
          const paragraphs = [...body.matchAll(/<p\b[^>]*>([\s\S]*?)<\/p>/g)].map(([, text]) => text.trim());
          if (body.trimStart().startsWith("<pre>")) {
            flush();
            sections.push(`<details class="guide-disclosure"><summary>${title}</summary>${body.trim()}</details>`);
          } else {
            const points = [...body.matchAll(/<li\b[^>]*>([\s\S]*?)<\/li>/g)].map(([, text]) => text.trim());
            const copy = guideChunks(paragraphs, lang);
            cards.push({ title, intro: copy.intro, points: [...copy.points, ...points] });
          }
        }
        flush();
        return opening + '<div class="legal-guide">' + sections.join("") + "</div>" + closing;
      });
  }

  if (path === "game-feel/") {
    return html.replace(/(<section class="gf-guide"[^>]*>)[\s\S]*?<\/section>/, (_, open) => {
      const cards = Array.from({ length: 7 }, (_, index) => ({
        title: esc(t(`gf.guide.h${index + 1}`)),
        ...guideChunks([esc(t(`gf.guide.p${index + 2}`))], lang),
      }));
      return `${open}<h2 id="gf-guide-h">${esc(t("gf.guide.h"))}</h2>
        <div class="gf-guide-intro"><ul class="guide-list">${guideChunks([esc(t("gf.guide.p1"))], lang, { intro: "" }).points.map(point => `<li>${point}</li>`).join("")}</ul></div>
        ${renderGuideBento(cards.slice(0, 4))}${renderGuideBento(cards.slice(4), { offset: 4 })}</section>`;
    });
  }

  if (["damage-numbers/", "dash-ghost/"].includes(path)) {
    return html.replace("</main>", () => renderMotionGuide(path === "damage-numbers/" ? "damage" : "dash", lang) + "</main>");
  }
  return html;
}
