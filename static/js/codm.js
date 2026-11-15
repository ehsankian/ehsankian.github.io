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
  const { fmt } = window.i18n;

  // DOM references
  const drawSelect = document.getElementById("draw");
  const priceSelect = document.getElementById("price");
  const discountSelect = document.getElementById("discount");
  const zeroDiscountOption = document.getElementById("zeroDiscount");

  const calculateBtn = document.getElementById("calculate");
  const clearBtn = document.getElementById("clear");

  const resultEl = document.getElementById("result");
  const totalEl = document.getElementById("total");

  const inputCP = document.getElementById("inputCP");
  const oneCpCheckbox = document.getElementById("onecp");
  const oneCpWrapper = document.getElementById("onecpdiv");

  const userCpEl = document.getElementById("userCP");
  const numberOfSpinsEl = document.getElementById("numberOfSpins");
  const remainingCpEl = document.getElementById("remainingCP");

  // Becomes true after the first "Calculate", so later changes live-refresh.
  let hasCalculated = false;
  // Last computed summary, kept so it can be re-rendered on language change.
  let stats = { cp: 0, spins: 0, remaining: 0 };

  /** Applies a percentage discount and truncates to a whole number. */
  const applyDiscount = (cost, discountPercent) =>
    parseInt((cost * (100 - discountPercent)) / 100, 10);

  /** Toggles Bootstrap's is-invalid class. */
  const setInvalid = (el, isInvalid) =>
    el.classList.toggle("is-invalid", isInvalid);

  /** Writes the summary numbers using the current language's digits. */
  function paintStats() {
    userCpEl.textContent = fmt(stats.cp);
    numberOfSpinsEl.textContent = fmt(stats.spins);
    remainingCpEl.textContent = fmt(stats.remaining);
  }

  /** Re-labels price options (their values are numbers, labels are localized). */
  function refreshPriceOptions() {
    [...priceSelect.options].forEach((opt) => {
      if (opt.value !== "0") opt.textContent = fmt(opt.value);
    });
  }

  /** Rebuilds price options when the Draw type changes. */
  function handleDrawChange() {
    const selectedDraw = drawSelect.value;

    resultEl.textContent = "";
    totalEl.textContent = "";
    priceSelect.innerHTML = "";

    // Remove the "Choose..." placeholder once a real draw is picked.
    if (drawSelect.firstElementChild.value === "0") {
      drawSelect.removeChild(drawSelect.firstElementChild);
    }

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
    if (hasCalculated) calculateSpins();
  }

  /** Renders the per-pull costs and the total for the current selection. */
  function renderCostBreakdown() {
    const selectedDraw = drawSelect.value;
    if (selectedDraw === "0") return;

    const drawPrice = DRAW_COST[selectedDraw][priceSelect.value];
    const discountPercent = discountSelect.value || 0;

    resultEl.textContent = "";
    let sum = 0;

    drawPrice.forEach((cost, index) => {
      const span = document.createElement("span");
      const isFirstPullWithCoupon = oneCpCheckbox.checked && index === 0;
      const displayCost = isFirstPullWithCoupon
        ? 1
        : applyDiscount(cost, discountPercent);

      sum += displayCost;
      span.id = `cost-${index}`;
      span.dataset.pull = fmt(index + 1);
      span.textContent = fmt(displayCost);
      resultEl.appendChild(span);
    });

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

  /** Works out how many pulls the CP covers and highlights the affordable ones. */
  function calculateSpins() {
    if (!isFormValid()) return;

    const drawPrice = DRAW_COST[drawSelect.value][priceSelect.value];
    const discountPercent = discountSelect.value;
    const startCp = Number(inputCP.value);
    let remainingCp = startCp;
    let spinIndex = 0;

    // The first pull costs a flat 1 CP with the coupon, otherwise the discounted price.
    let spinPrice = oneCpCheckbox.checked
      ? 1
      : applyDiscount(drawPrice[spinIndex], discountPercent);

    while (remainingCp >= spinPrice) {
      remainingCp -= spinPrice;
      spinIndex += 1;
      spinPrice = applyDiscount(drawPrice[spinIndex], discountPercent);
    }

    stats = { cp: startCp, spins: spinIndex, remaining: remainingCp };
    paintStats();

    drawPrice.forEach((_, i) =>
      document.getElementById(`cost-${i}`).classList.remove("red"),
    );
    for (let i = 0; i < spinIndex; i += 1) {
      document.getElementById(`cost-${i}`).classList.add("red");
    }

    hasCalculated = true;
  }

  /** Re-renders the breakdown when the coupon checkbox changes. */
  function handleOneCpToggle() {
    renderCostBreakdown();
    if (hasCalculated) calculateSpins();
  }

  /** Resets the calculator to its initial state. */
  function resetCalculator() {
    hasCalculated = false;
    stats = { cp: 0, spins: 0, remaining: 0 };
    paintStats();
    inputCP.value = "";
    setInvalid(inputCP, false);
    renderCostBreakdown();
  }

  // Event bindings
  drawSelect.addEventListener("change", handleDrawChange);
  priceSelect.addEventListener("change", renderCostBreakdown);
  discountSelect.addEventListener("change", renderCostBreakdown);
  calculateBtn.addEventListener("click", calculateSpins);
  oneCpCheckbox.addEventListener("change", handleOneCpToggle);
  clearBtn.addEventListener("click", resetCalculator);

  window.addEventListener("langchange", () => {
    refreshPriceOptions();
    renderCostBreakdown();
    paintStats();
  });

  paintStats();
})();
