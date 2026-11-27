/**
 * Lucky Draw CP Calculator
 * Calculates the CP cost of a Lucky Draw, with per-draw discounts and an
 * optional "1 CP coupon" for the first pull. Numbers are localized via window.i18n.
 */

// Shape: DRAW_COST[drawType][firstDrawPrice] => cumulative cost per pull index.
// A `null` table means that combination is not offered for that draw type.
const DRAW_COST = {
  1: {
    20: [20, 50, 90, 160, 280, 440, 680, 1100, 1700, 2700],
    35: [35, 90, 155, 280, 490, 770, 1200, 2000, 2900, 4700],
    50: [50, 130, 220, 400, 700, 1100, 1700, 2800, 4200, 6700],
  },
  2: {
    10: [10, 30, 50, 120, 200, 320, 520, 960, 1300, 2300],
    20: [20, 55, 80, 210, 350, 560, 900, 1600, 2300, 4000],
    30: [30, 80, 120, 300, 500, 800, 1300, 2400, 3400, 5800],
  },
  3: {
    10: [10, 30, 50, 120, 200, 320, 520, 800, 1500, 2200],
    20: [20, 55, 80, 210, 350, 560, 900, 1400, 2700, 3800],
    30: [30, 80, 120, 300, 500, 800, 1300, 2400, 3400, 5800],
  },
  4: {
    10: [10, 30, 50, 120, 200, 320, 520, 800, 1110, 1800],
    20: [20, 55, 80, 210, 350, 560, 900, 1400, 1900, 3200],
    30: [30, 80, 120, 300, 500, 800, 1300, 2000, 2800, 4700],
  },
  5: {
    10: [10, 30, 50, 120, 200, 320, 520, 800, 1100, 1400],
    20: [20, 55, 80, 210, 350, 560, 900, 1400, 1900, 2400],
    30: [30, 80, 120, 300, 500, 800, 1300, 2000, 2800, 3900],
  },
  6: {
    10: [10, 50, 140, 300, 600, 1100, 1600],
    20: null,
    30: null,
  },
};

// Draw types that never offer a discount: lock the discount select to 0%
// and hide the "1 CP coupon" option.
const NO_DISCOUNT_DRAWS = ["0", "1", "2", "3"];

(() => {
  const { t, fmt } = window.i18n;

  // DOM references
  const formEl = document.getElementById("calcForm");
  const resultsEl = document.getElementById("results");

  const drawSelect = document.getElementById("draw");
  const priceSelect = document.getElementById("price");
  const discountSelect = document.getElementById("discount");
  const zeroDiscountOption = document.getElementById("zeroDiscount");

  const clearBtn = document.getElementById("clear");

  const resultEl = document.getElementById("result");
  const totalEl = document.getElementById("total");

  const inputCP = document.getElementById("inputCP");
  const oneCpCheckbox = document.getElementById("onecp");
  const oneCpWrapper = document.getElementById("onecpdiv");

  const doneEl = document.getElementById("doneSpins");
  const doneValueEl = document.getElementById("doneSpinsValue");

  const numberOfSpinsEl = document.getElementById("numberOfSpins");
  const spinsNoteEl = document.getElementById("spinsNote");
  const spinsBarEl = document.getElementById("spinsBar");
  const remainingCpEl = document.getElementById("remainingCP");
  const nextMissingEl = document.getElementById("nextSpinMissing");
  const completeMissingEl = document.getElementById("completeMissing");

  const EMPTY_STATS = {
    spins: 0,
    total: 0, // pulls still ahead of the user (wheel size minus done)
    remaining: 0,
    nextMissing: 0,
    completeMissing: 0,
  };

  const mobileMq = window.matchMedia("(max-width: 991.98px)");
  const reduceMotionMq = window.matchMedia("(prefers-reduced-motion: reduce)");

  // Becomes true after the first "Calculate", so later changes live-refresh.
  let hasCalculated = false;
  // Last computed summary, kept so it can be re-rendered on language change.
  let stats = { ...EMPTY_STATS };

  /** Applies a percentage discount and truncates to a whole number. */
  const applyDiscount = (cost, discountPercent) =>
    parseInt((cost * (100 - discountPercent)) / 100, 10);

  /** The 1 CP coupon only applies while no pull has been done yet. */
  const isCouponActive = (done) => oneCpCheckbox.checked && done === 0;

  /** Cost of pull i (index-based). The coupon replaces only the very first pull. */
  const pullCost = (drawPrice, i, discountPercent, useCoupon) =>
    useCoupon && i === 0 ? 1 : applyDiscount(drawPrice[i], discountPercent);

  /** Toggles Bootstrap's is-invalid class. */
  const setInvalid = (el, isInvalid) =>
    el.classList.toggle("is-invalid", isInvalid);

  /** Writes the summary using the current language's digits ("–" until calculated). */
  function paintStats() {
    const show = (n) => (hasCalculated ? fmt(n) : "–");

    numberOfSpinsEl.textContent = show(stats.spins);
    remainingCpEl.textContent = show(stats.remaining);
    nextMissingEl.textContent = show(stats.nextMissing);
    completeMissingEl.textContent = show(stats.completeMissing);

    spinsNoteEl.textContent = hasCalculated
      ? t("codm.spinsOf", { total: fmt(stats.total) })
      : t("codm.resultEmpty");

    const share = hasCalculated && stats.total ? stats.spins / stats.total : 0;
    spinsBarEl.style.width = `${share * 100}%`;
  }

  /** Re-labels price options (their values are numbers, labels are localized). */
  function refreshPriceOptions() {
    [...priceSelect.options].forEach((opt) => {
      if (opt.value !== "0") opt.textContent = fmt(opt.value);
    });
  }

  /** Rebuilds price options and the done-spins range when the Draw type changes. */
  function handleDrawChange() {
    const selectedDraw = drawSelect.value;

    resultEl.textContent = "";
    totalEl.textContent = "";
    priceSelect.innerHTML = "";

    // Remove the "Choose..." placeholder once a real draw is picked.
    if (drawSelect.firstElementChild.value === "0") {
      drawSelect.removeChild(drawSelect.firstElementChild);
    }

    // The done-spins range goes from 0 to (pull count - 1).
    const pullCount =
      selectedDraw === "0"
        ? 0
        : Object.values(DRAW_COST[selectedDraw])[0].length;
    doneEl.max = Math.max(pullCount - 1, 0);
    doneEl.value = 0;
    doneEl.disabled = pullCount === 0;
    doneValueEl.textContent = fmt(0);

    if (NO_DISCOUNT_DRAWS.includes(selectedDraw)) {
      discountSelect.disabled = true;
      zeroDiscountOption.selected = true;
      oneCpWrapper.classList.add("d-none");
      oneCpCheckbox.checked = false;
    } else {
      discountSelect.disabled = false;
      oneCpWrapper.classList.remove("d-none");
    }

    if (selectedDraw === "0") return;

    Object.keys(DRAW_COST[selectedDraw]).forEach((cost, index) => {
      const option = document.createElement("option");
      option.value = cost;
      option.textContent = fmt(cost);
      option.id = `opt${cost}`;
      option.disabled = DRAW_COST[selectedDraw][cost] == null;
      option.selected = index === 0;
      priceSelect.appendChild(option);
    });

    renderCostBreakdown();
  }

  /** Renders the costs of the pulls still ahead and their total. */
  function renderCostBreakdown() {
    const selectedDraw = drawSelect.value;
    if (selectedDraw === "0") return;

    const drawPrice = DRAW_COST[selectedDraw][priceSelect.value];
    if (!drawPrice) return;

    const discountPercent = discountSelect.value || 0;
    const done = Number(doneEl.value);
    const useCoupon = isCouponActive(done);

    resultEl.textContent = "";
    let sum = 0;

    // Only pulls that are still ahead; numbering continues from the done count.
    for (let i = done; i < drawPrice.length; i += 1) {
      const cost = pullCost(drawPrice, i, discountPercent, useCoupon);
      const span = document.createElement("span");

      sum += cost;
      span.id = `cost-${i}`;
      span.dataset.pull = fmt(i + 1);
      span.textContent = fmt(cost);
      resultEl.appendChild(span);
    }

    totalEl.textContent = fmt(sum);

    if (hasCalculated) calculateSpins();
  }

  /** Validates CP, draw and price; flags invalid fields. */
  function isFormValid() {
    const cpIsInvalid = Number(inputCP.value) <= 0;
    const drawIsInvalid = drawSelect.value === "0";
    const priceIsInvalid = priceSelect.value === "0";

    setInvalid(inputCP, cpIsInvalid);
    setInvalid(drawSelect, drawIsInvalid);
    setInvalid(priceSelect, priceIsInvalid);

    return !(cpIsInvalid || drawIsInvalid || priceIsInvalid);
  }

  /**
   * Works out the new pulls the CP covers and the two "CP missing" figures.
   * Returns false when the form is invalid.
   */
  function calculateSpins() {
    if (!isFormValid()) return false;

    const drawPrice = DRAW_COST[drawSelect.value][priceSelect.value];
    const discountPercent = discountSelect.value;
    const done = Number(doneEl.value);
    const useCoupon = isCouponActive(done);
    const startCp = Number(inputCP.value);
    const cost = (i) => pullCost(drawPrice, i, discountPercent, useCoupon);

    let remainingCp = startCp;
    let spinIndex = done;

    // Buy pulls in order while the CP covers them.
    while (spinIndex < drawPrice.length && remainingCp >= cost(spinIndex)) {
      remainingCp -= cost(spinIndex);
      spinIndex += 1;
    }

    // CP short for the next pull (0 if nothing is left to pull).
    const nextMissing =
      spinIndex < drawPrice.length
        ? Math.max(0, cost(spinIndex) - remainingCp)
        : 0;

    // CP short for completing the wheel: all remaining pulls minus what is left.
    let remainingTotal = 0;
    for (let i = spinIndex; i < drawPrice.length; i += 1) {
      remainingTotal += cost(i);
    }
    const completeMissing = Math.max(0, remainingTotal - remainingCp);

    hasCalculated = true;
    stats = {
      spins: spinIndex - done,
      total: drawPrice.length - done,
      remaining: remainingCp,
      nextMissing,
      completeMissing,
    };
    paintStats();

    // Mark affordable pulls, and the next one to save for.
    for (let i = done; i < drawPrice.length; i += 1) {
      const pill = document.getElementById(`cost-${i}`);
      if (!pill) continue;
      pill.classList.toggle("affordable", i < spinIndex);
      pill.classList.toggle("next", i === spinIndex);
    }

    return true;
  }

  /** Form submit (button click or Enter): calculate, then show the answer on small screens. */
  function handleSubmit(event) {
    event.preventDefault();
    if (!calculateSpins() || !mobileMq.matches) return;

    resultsEl.scrollIntoView({
      behavior: reduceMotionMq.matches ? "auto" : "smooth",
      block: "start",
    });
  }

  /** Updates the range label and re-renders while the slider moves. */
  function handleDoneChange() {
    doneValueEl.textContent = fmt(doneEl.value);
    renderCostBreakdown();
  }

  /** Resets the calculator to its initial state. */
  function resetCalculator() {
    hasCalculated = false;
    stats = { ...EMPTY_STATS };
    paintStats();
    inputCP.value = "";
    setInvalid(inputCP, false);
    setInvalid(drawSelect, false);
    setInvalid(priceSelect, false);
    doneEl.value = 0;
    doneValueEl.textContent = fmt(0);
    renderCostBreakdown();
  }

  // Event bindings
  formEl.addEventListener("submit", handleSubmit);
  drawSelect.addEventListener("change", () => {
    handleDrawChange();
    if (hasCalculated) calculateSpins();
  });
  priceSelect.addEventListener("change", renderCostBreakdown);
  discountSelect.addEventListener("change", renderCostBreakdown);
  oneCpCheckbox.addEventListener("change", renderCostBreakdown);
  doneEl.addEventListener("input", handleDoneChange);
  inputCP.addEventListener("input", () => {
    if (hasCalculated) calculateSpins();
  });
  clearBtn.addEventListener("click", resetCalculator);

  window.addEventListener("langchange", () => {
    refreshPriceOptions();
    doneValueEl.textContent = fmt(doneEl.value);
    renderCostBreakdown();
    paintStats();
  });

  // Browsers may restore a previous selection on reload: sync the UI with it.
  if (drawSelect.value !== "0") handleDrawChange();

  paintStats();
})();
