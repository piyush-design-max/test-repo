"use strict";

const STARTING_CASH = 100;
const TOTAL_DAYS = 30;
const BAKE_COST = 4;
const REGISTER_VOLUME = 0.14;
const SAVE_KEY = "piyush-cookie-shop-v1";
const MUTE_KEY = "piyush-cookie-shop-muted";
const INITIAL_PLAN = { quantity: 12, price: 10, advertising: 10 };
const MARKET = {
  quiet: { label: "Quiet traffic", customers: 9 },
  steady: { label: "Steady traffic", customers: 14 },
  busy: { label: "Busy traffic", customers: 22 },
};
const WEEK = ["steady", "quiet", "steady", "quiet", "steady", "busy", "busy"];

const currency = new Intl.NumberFormat("en-IN", {
  style: "currency",
  currency: "INR",
  maximumFractionDigits: 0,
});
const number = new Intl.NumberFormat("en-IN");
const money = (amount) => currency.format(amount);
const dayNumber = (day) => String(day).padStart(2, "0");
const whole = (value, minimum = 0) => Number.isSafeInteger(value) && value >= minimum;
const byId = (id) => document.getElementById(id);

const form = byId("shop-form");
const fields = byId("plan-fields");
const planInputs = Object.fromEntries(Array.from(fields.querySelectorAll("input"), (input) => [input.id, input]));
const steppers = Array.from(fields.querySelectorAll("[data-field]"));
const cost = byId("cost");
const budgetError = byId("budget-error");
const mainAction = byId("main-action");
const resetDialog = byId("reset-dialog");
const shopTitle = byId("shop-title");
const salesStatus = byId("sales-status");
const salesScene = byId("sales-scene");
const customerLine = byId("customer-line");
const customerTemplate = byId("customer-template");
const showResultsButton = byId("show-results");
const soundButton = byId("toggle-sound");
const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");

let state = loadGame();
let salesPlayback = null;
let muted = readMuteSetting();
let audioContext;
let registerVolume;

function readMuteSetting() {
  try {
    return localStorage.getItem(MUTE_KEY) === "true";
  } catch {
    return false;
  }
}

function renderSoundButton() {
  soundButton.dataset.muted = String(muted);
  soundButton.setAttribute("aria-label", muted ? "Unmute sounds" : "Mute sounds");
  byId("sound-label").textContent = muted ? "Unmute" : "Mute";
}

function prepareRegisterSound() {
  if (muted || !window.AudioContext) return;

  // Start audio from the player's Open shop or Unmute gesture.
  try {
    if (!audioContext) {
      audioContext = new AudioContext();
      registerVolume = audioContext.createGain();
      registerVolume.gain.value = REGISTER_VOLUME;
      registerVolume.connect(audioContext.destination);
    }
    if (audioContext.state !== "running") audioContext.resume().catch(() => {});
  } catch {
    // Audio may be unavailable in the browser, so let the sale proceed silently.
  }
}

function playRegisterSound() {
  if (muted || !registerVolume || audioContext.state !== "running") return;

  const now = audioContext.currentTime;
  const notes = [
    { type: "triangle", frequency: 210, delay: 0, duration: 0.035, volume: 0.32 },
    { type: "sine", frequency: 1320, delay: 0.035, duration: 0.17, volume: 0.65 },
    { type: "sine", frequency: 1760, delay: 0.052, duration: 0.13, volume: 0.27 },
  ];

  for (const { type, frequency, delay, duration, volume } of notes) {
    const tone = audioContext.createOscillator();
    const envelope = audioContext.createGain();
    const start = now + delay;
    const end = start + duration;
    tone.type = type;
    tone.frequency.value = frequency;
    envelope.gain.setValueAtTime(0.001, start);
    envelope.gain.exponentialRampToValueAtTime(volume, start + 0.004);
    envelope.gain.exponentialRampToValueAtTime(0.001, end);
    tone.connect(envelope);
    envelope.connect(registerVolume);
    tone.start(start);
    tone.stop(end);
    tone.addEventListener("ended", () => {
      tone.disconnect();
      envelope.disconnect();
    }, { once: true });
  }
}

function newGame() {
  return { day: 1, result: null };
}

function validPlan(plan) {
  return plan && whole(plan.quantity) && whole(plan.price, 1) && whole(plan.advertising);
}

function loadGame() {
  let saved;
  try {
    saved = JSON.parse(localStorage.getItem(SAVE_KEY));
  } catch {
    return newGame();
  }

  if (!saved || !whole(saved.day, 1) || saved.day > TOTAL_DAYS) return newGame();

  const { day, result } = saved;
  if (day === 1 && result === null) return saved;
  if (!result || !whole(result.day, 1) || (result.day !== day && result.day !== day - 1)) return newGame();

  const { plan, sold, revenue, expenses, cash } = result;
  if (!validPlan(plan) || !whole(sold) || sold > plan.quantity || !whole(cash)) return newGame();
  if (!whole(revenue) || revenue !== sold * plan.price) return newGame();
  if (!whole(expenses) || expenses !== plan.quantity * BAKE_COST + plan.advertising) return newGame();
  return saved;
}

function saveGame() {
  try {
    localStorage.setItem(SAVE_KEY, JSON.stringify(state));
  } catch {
    byId("save-status").textContent = "Browser storage is unavailable. Keep this tab open to continue.";
  }
}

function cashOnHand() {
  return state.result?.cash ?? STARTING_CASH;
}

function marketToday() {
  return MARKET[WEEK[(state.day - 1) % WEEK.length]];
}

function dayIsClosed() {
  return state.result?.day === state.day;
}

function getPlan() {
  return Object.fromEntries(
    Object.entries(planInputs).map(([name, input]) => [name, input.valueAsNumber]),
  );
}

function startPlan() {
  const previous = state.result?.plan ?? INITIAL_PLAN;
  const budget = cashOnHand();

  if (dayIsClosed()) return previous;

  const quantity = Math.min(previous.quantity, Math.floor(budget / BAKE_COST));
  const advertising = Math.min(previous.advertising, budget - quantity * BAKE_COST);
  return { ...previous, quantity, advertising };
}

function setPlan(plan) {
  for (const [name, input] of Object.entries(planInputs)) input.value = plan[name];
}

function calculateDay(plan) {
  const priceFactor = Math.exp((10 - plan.price) / 7);
  const adReach = 2.8 * Math.sqrt(plan.advertising);
  const dailyVariation = Math.random() * 6 - 3;
  const demand = Math.round((marketToday().customers + adReach + dailyVariation) * priceFactor);
  const sold = Math.min(plan.quantity, demand);
  const revenue = sold * plan.price;
  const expenses = plan.quantity * BAKE_COST + plan.advertising;

  return {
    day: state.day,
    plan,
    sold,
    revenue,
    expenses,
    cash: cashOnHand() + revenue - expenses,
  };
}

function updatePlanControls() {
  const plan = getPlan();
  const estimated = plan.quantity * BAKE_COST + plan.advertising;
  const isValid = validPlan(plan) && whole(estimated);
  const closed = dayIsClosed();
  const overBudget = isValid && !closed && estimated > cashOnHand();
  let message = "";

  if (!closed && !isValid) {
    message = "Use whole numbers and set the price to at least ₹1.";
  } else if (overBudget) {
    message = `This plan is ${money(estimated - cashOnHand())} over your available cash.`;
  } else if (!closed && cashOnHand() < BAKE_COST) {
    message = "You need ₹4 to bake a cookie. Open with an empty batch to pass the day.";
  }

  for (const name of ["price", "advertising"]) {
    const input = planInputs[name];
    input.style.width = `calc(${Math.max(input.value.length, 1)}ch + 4px)`;
  }

  for (const button of steppers) {
    const input = planInputs[button.dataset.field];
    button.disabled = Number(button.dataset.delta) < 0 && input.valueAsNumber <= Number(input.min);
  }

  cost.value = whole(estimated) ? money(estimated) : "—";
  cost.parentElement.dataset.over = String(overBudget);
  budgetError.textContent = message;
  budgetError.hidden = !message;
  mainAction.disabled = !closed && (!isValid || overBudget);
}

function setProfit(element, amount) {
  element.textContent = money(amount);
  element.dataset.tone = amount < 0 ? "loss" : amount > 0 ? "gain" : "even";
}

function renderResults() {
  const { result } = state;
  const cash = cashOnHand();
  const receiptDay = byId("receipt-day");

  byId("current-day").textContent = dayNumber(state.day);
  byId("day-progress").value = state.day;
  byId("cash").textContent = money(cash);
  setProfit(byId("total-profit"), cash - STARTING_CASH);

  byId("receipt").dataset.empty = String(!result);
  receiptDay.hidden = !result;
  receiptDay.textContent = result ? `Day ${dayNumber(result.day)}` : "";

  if (!result) {
    for (const id of ["sold", "revenue", "expenses", "profit", "balance"]) byId(id).textContent = "—";
    delete byId("profit").dataset.tone;
    byId("result-note").textContent = "Open the shop to see your first day’s results.";
    return;
  }

  const remaining = result.plan.quantity - result.sold;
  byId("sold").textContent = `${number.format(result.sold)} of ${number.format(result.plan.quantity)}`;
  byId("revenue").textContent = money(result.revenue);
  byId("expenses").textContent = money(result.expenses);
  setProfit(byId("profit"), result.revenue - result.expenses);
  byId("balance").textContent = money(cash);

  let note = "Sold out! Every cookie in your batch found a buyer.";
  if (result.plan.quantity === 0) {
    note = "The shop opened without a batch today.";
  } else if (remaining > 0) {
    const cookies = remaining === 1 ? "cookie was" : "cookies were";
    note = `${number.format(remaining)} unsold ${cookies} cleared at closing.`;
  }
  byId("result-note").textContent = note;
}

function renderGame() {
  const closed = dayIsClosed();
  const finished = closed && state.day === TOTAL_DAYS;
  const traffic = byId("traffic");
  const market = marketToday();

  setPlan(startPlan());
  fields.disabled = closed;
  traffic.hidden = closed;
  traffic.dataset.level = WEEK[(state.day - 1) % WEEK.length];
  byId("traffic-text").textContent = market.label;

  const title = byId("plan-title");
  const description = byId("plan-description");
  const action = byId("action-label");

  (closed ? byId("results-panel") : form).append(mainAction);
  salesStatus.textContent = closed ? "Closed for the day." : "Ready to open.";
  updateShopCounters(closed ? 0 : null, closed ? state.result.revenue : null);

  if (finished) {
    title.textContent = "Challenge complete";
    description.textContent = `You finished 30 days with ${money(cashOnHand())} in cash.`;
    action.textContent = "Play again";
  } else if (closed) {
    title.textContent = `Day ${state.day} complete`;
    description.textContent = "Review your results before planning the next day.";
    action.textContent = "Next day";
  } else {
    title.textContent = "Plan your day";
    description.textContent = "Set up today’s batch before opening.";
    action.textContent = "Open shop";
  }

  renderResults();
  updatePlanControls();
}

function restart() {
  clearCustomerSales();
  state = newGame();
  saveGame();
  renderGame();
  byId("plan-title").focus();
}

function showResults() {
  renderGame();
  byId("results-title").focus();
}

function updateShopCounters(remaining, revenue) {
  byId("cookies-left").textContent = remaining === null ? "—" : number.format(remaining);
  byId("money-earned").textContent = revenue === null ? "—" : money(revenue);
}

function clearCustomerSales() {
  salesPlayback = null;
  salesScene.dataset.open = "false";
  showResultsButton.hidden = true;
  customerLine.replaceChildren();
}

function finishCustomerSales() {
  const focusResults = document.activeElement === shopTitle || document.activeElement === showResultsButton;
  clearCustomerSales();
  if (focusResults) showResults();
  else renderGame();
}

function showCustomerSales({ sold, plan: { quantity, price } }) {
  if (reducedMotion.matches) {
    showResults();
    return;
  }

  if (sold) prepareRegisterSound();

  let cookiesSold = 0;
  updateShopCounters(quantity, 0);

  // Group larger orders so even the busiest day takes only a few seconds to play.
  const customerCount = Math.min(9, Math.ceil(Math.sqrt(sold)));
  for (let index = 0; index < customerCount; index++) {
    const customer = customerTemplate.content.firstElementChild.cloneNode(true);
    const order = Math.floor(sold / customerCount) + (index < sold % customerCount ? 1 : 0);
    customer.style.setProperty("--arrival-delay", `${index * 270}ms`);
    const purchase = customer.querySelector(".customer-purchase");
    purchase.querySelector(".purchase-count").textContent = `×${number.format(order)}`;
    purchase.addEventListener("animationstart", () => {
      if (!salesPlayback || !purchase.isConnected) return;
      cookiesSold += order;
      updateShopCounters(quantity - cookiesSold, cookiesSold * price);
      playRegisterSound();
    }, { once: true });
    customerLine.append(customer);
  }

  salesStatus.textContent = sold ? "Serving fresh cookies…" : "No cookies sold today.";
  fields.disabled = true;
  mainAction.disabled = true;
  byId("action-label").textContent = "Shop open";
  salesScene.dataset.open = "true";
  showResultsButton.hidden = false;
  shopTitle.focus({ preventScroll: true });
  byId("shop-panel").scrollIntoView({ block: "nearest" });

  const animations = salesScene.getAnimations({ subtree: true });
  const playback = Promise.allSettled(animations.map((animation) => animation.finished));
  salesPlayback = playback;
  playback.then(() => {
    if (salesPlayback === playback) finishCustomerSales();
  });
}

showResultsButton.addEventListener("click", finishCustomerSales);

soundButton.addEventListener("click", () => {
  muted = !muted;
  if (!muted) prepareRegisterSound();
  if (registerVolume) {
    registerVolume.gain.setValueAtTime(muted ? 0 : REGISTER_VOLUME, audioContext.currentTime);
  }
  renderSoundButton();
  try {
    localStorage.setItem(MUTE_KEY, String(muted));
  } catch {
    // The mute button still works for the current session.
  }
});

reducedMotion.addEventListener("change", (event) => {
  if (event.matches && salesPlayback) finishCustomerSales();
});

form.addEventListener("input", updatePlanControls);
for (const button of steppers) {
  button.addEventListener("click", () => {
    const input = planInputs[button.dataset.field];
    const min = Number(input.min);
    const before = Number.isFinite(input.valueAsNumber) ? input.valueAsNumber : min;
    const next = Math.max(min, Math.floor(before) + Number(button.dataset.delta));
    if (whole(next, min)) input.value = next;
    updatePlanControls();
  });
}

form.addEventListener("submit", (event) => {
  event.preventDefault();
  if (salesPlayback) return;

  if (dayIsClosed()) {
    if (state.day === TOTAL_DAYS) {
      restart();
      return;
    }
    state.day += 1;
    saveGame();
    renderGame();
    byId("plan-title").focus();
    return;
  }

  const plan = getPlan();
  if (!validPlan(plan) || plan.quantity * BAKE_COST + plan.advertising > cashOnHand()) return;

  state.result = calculateDay(plan);
  saveGame();
  showCustomerSales(state.result);
});

byId("new-game").addEventListener("click", () => {
  resetDialog.returnValue = "";
  resetDialog.showModal();
});

resetDialog.addEventListener("close", () => {
  if (resetDialog.returnValue === "reset") restart();
});

renderSoundButton();
renderGame();
