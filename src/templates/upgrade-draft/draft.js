const [title, levelLabel, chooseLabel, attack, health, speed, common, rare, epic, legendary,
  blade, bulwark, fleet, moon, heart, comet, glass, titan, rerollLabel, banLabel, lockLabel,
  unlockLabel, nextLabel, resetLabel, applied, exhausted, lockedLabel, unlockedLabel] = copy;

const perks = [
  { name: blade, stat: 0, value: 3, tier: 0, sigil: "†" },
  { name: bulwark, stat: 1, value: 12, tier: 0, sigil: "⬟" },
  { name: fleet, stat: 2, value: 9, tier: 1, sigil: "»" },
  { name: moon, stat: 0, value: 8, tier: 2, sigil: "☾" },
  { name: heart, stat: 1, value: 25, tier: 2, sigil: "♥" },
  { name: comet, stat: 2, value: 18, tier: 3, sigil: "✦" },
  { name: glass, stat: 0, value: 13, tier: 3, sigil: "◇" },
  { name: titan, stat: 1, value: 18, tier: 1, sigil: "⬢" },
];
const tiers = [common, rare, epic, legendary];
const weights = [7, 5, 3, 1];
const statLabels = [attack, health, speed];
const find = id => document.getElementById(id);
const cardsNode = find("cards");
const reroll = find("reroll");
const next = find("next");
const status = find("status");
const reset = find("reset");
find("title").textContent = chooseLabel;
next.textContent = nextLabel;
reset.textContent = resetLabel;
document.title = title;

let stats, slots, level, rolls, bans, picked;
const banned = new Set();

function sample(exclude, distinctFrom = exclude) {
  const available = perks.filter(perk => !banned.has(perk) && !exclude.includes(perk));
  const uniqueTiers = available.filter(perk => !distinctFrom.some(existing => existing.tier === perk.tier));
  const entries = uniqueTiers.length ? uniqueTiers : available;
  const total = entries.reduce((sum, perk) => sum + weights[perk.tier], 0);
  let roll = Math.random() * total;
  return entries.find(perk => (roll -= weights[perk.tier]) < 0);
}

function startDraft() {
  banned.clear();
  slots = [];
  for (let i = 0; i < 3; i++) {
    const perk = sample(slots.map(slot => slot.perk));
    if (perk) slots.push({ perk, locked: false });
  }
  rolls = 2;
  bans = 1;
  picked = null;
  status.textContent = "";
  render();
}

function resetRun() {
  level = 1;
  stats = [10, 100, 100];
  startDraft();
}

function pick(index) {
  if (picked !== null || !slots[index]) return;
  const { perk } = slots[index];
  picked = index;
  stats[perk.stat] += perk.value;
  status.textContent = `${applied} · ${perk.name} · ${statLabels[perk.stat]} +${perk.value}`;
  render();
  next.focus();
}

function setLocked(index) {
  const slot = slots[index];
  slot.locked = !slot.locked;
  status.textContent = slot.locked ? lockedLabel : unlockedLabel;
  render();
  cardsNode.querySelectorAll(".lock")[index].focus();
}

function ban(index) {
  const replacement = sample(slots.map(slot => slot.perk), slots.filter((_, i) => i !== index).map(slot => slot.perk));
  if (!replacement) {
    status.textContent = exhausted;
    return;
  }
  banned.add(slots[index].perk);
  slots[index] = { perk: replacement, locked: false };
  bans--;
  render();
  cardsNode.querySelectorAll(".pick")[index].focus();
}

function button(label, className, handler) {
  const node = document.createElement("button");
  node.type = "button";
  node.className = className;
  node.textContent = label;
  node.addEventListener("click", handler);
  return node;
}

function text(tag, content, className = "") {
  const node = document.createElement(tag);
  node.className = className;
  node.textContent = content;
  return node;
}

function render() {
  find("stats").replaceChildren(...[levelLabel, ...statLabels].map((label, index) => {
    const cell = text("div", label, "stat");
    cell.append(text("strong", String([level, ...stats][index])));
    return cell;
  }));
  cardsNode.replaceChildren(...slots.map(({ perk, locked }, index) => {
    const card = document.createElement("article");
    card.className = "card";
    card.dataset.tier = perk.tier;
    card.classList.toggle("is-picked", index === picked);
    const select = button("", "pick", () => pick(index));
    select.disabled = picked !== null;
    select.append(text("kbd", index + 1), text("i", perk.sigil, "sigil"), text("small", tiers[perk.tier]),
      text("b", perk.name), text("span", `+${perk.value} ${statLabels[perk.stat]}`));
    const actions = text("div", "", "card-actions");
    const banCard = button(`${banLabel} (${bans})`, "ban", () => ban(index));
    banCard.disabled = picked !== null || bans === 0 || locked;
    banCard.setAttribute("aria-label", `${banCard.textContent} · ${perk.name}`);
    const lock = button(locked ? unlockLabel : lockLabel, "lock", () => setLocked(index));
    lock.disabled = picked !== null;
    lock.setAttribute("aria-pressed", String(locked));
    lock.setAttribute("aria-label", `${locked ? unlockLabel : lockLabel} · ${perk.name}`);
    actions.append(banCard, lock);
    card.append(select, actions);
    return card;
  }));
  reroll.textContent = `${rerollLabel} (${rolls})`;
  reroll.disabled = picked !== null || rolls === 0 || slots.every(slot => slot.locked);
  next.hidden = picked === null;
}

reroll.addEventListener("click", () => {
  const old = slots.slice();
  for (const [index, slot] of old.entries()) {
    if (slot.locked) continue;
    const replacement = sample(slots.map(entry => entry.perk), slots.filter((_, i) => i !== index).map(entry => entry.perk));
    if (replacement) slots[index] = { perk: replacement, locked: false };
  }
  if (slots.every((slot, index) => slot === old[index])) {
    status.textContent = exhausted;
    return;
  }
  rolls--;
  status.textContent = "";
  render();
});
next.addEventListener("click", () => {
  level++;
  startDraft();
  cardsNode.querySelector(".pick")?.focus();
});
reset.addEventListener("click", resetRun);
document.addEventListener("keydown", event => {
  if (!event.repeat && !event.altKey && !event.ctrlKey && !event.metaKey && /^[1-3]$/.test(event.key)) pick(Number(event.key) - 1);
});
resetRun();
