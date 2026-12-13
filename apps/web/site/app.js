/* Pencil in a year: a product concept for Diagnostic Odyssey.
   The visitor makes six guesses in pencil. Reviewed estimates are printed over them in ink.
   Every printed figure is read from evidence.js, which a script copies from the reviewed artifact. */
(function () {
  "use strict";

  const EVIDENCE = window.REVIEWED_EVIDENCE;
  const estimate = id => EVIDENCE.estimates[id];
  const SVG_NS = "http://www.w3.org/2000/svg";
  const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  // ── Small helpers ──────────────────────────────────────────────────────────
  function el(tag, attrs, html) {
    const node = document.createElement(tag);
    for (const key in attrs || {}) node.setAttribute(key, attrs[key]);
    if (html !== undefined) node.innerHTML = html;
    return node;
  }
  function svgEl(tag, attrs) {
    const node = document.createElementNS(SVG_NS, tag);
    for (const key in attrs || {}) node.setAttribute(key, attrs[key]);
    return node;
  }
  function seeded(seed) {
    let a = seed >>> 0;
    return function () {
      a = (a + 0x6d2b79f5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  const whole = value => Math.round(value).toLocaleString("en-US");
  const dollars = value => "$" + Math.round(value).toLocaleString("en-US");
  const millions = value => (value / 1e6).toFixed(1) + " million";
  const r1 = value => Math.round(value * 10) / 10;

  // ── Pencil strokes ─────────────────────────────────────────────────────────
  // A ring drawn the way a hand circles a date: nearly two turns, never quite closed.
  function pencilRing(cx, cy, radius, random) {
    const turns = 1.7 + random() * 0.25;
    const start = random() * Math.PI * 2;
    const steps = 34;
    const squash = 0.86 + random() * 0.12;
    const p1 = random() * 6.28;
    const p2 = random() * 6.28;
    let d = "";
    for (let i = 0; i <= steps; i += 1) {
      const t = start + (i / steps) * turns * Math.PI * 2;
      const r = radius * (1 + 0.07 * Math.sin(t * 2 + p1) + 0.05 * Math.sin(t * 3 + p2)) + (i / steps - 0.5) * 1.3;
      d += (i ? "L" : "M") + r1(cx + r * Math.cos(t)) + " " + r1(cy + r * squash * Math.sin(t));
    }
    return d;
  }
  // A box hatched the way a right hand shades it: a few slanted strokes that overshoot the edges.
  function pencilFill(x, y, w, h, random) {
    const strokes = Math.max(3, Math.round((w + h) / 5.6));
    let d = "";
    for (let i = 0; i < strokes; i += 1) {
      const along = ((i + 0.5) / strokes) * (w + h);
      const j = () => (random() - 0.5) * 1.3;
      const sx = along <= h ? x : x + (along - h);
      const sy = along <= h ? y + along : y + h;
      const ex = along <= w ? x + along : x + w;
      const ey = along <= w ? y : y + (along - w);
      d += "M" + r1(sx - 0.9 + j()) + " " + r1(sy + 0.9 + j()) + "L" + r1(ex + 0.9 + j()) + " " + r1(ey - 0.9 + j());
    }
    return d;
  }

  // ── Figures ────────────────────────────────────────────────────────────────
  const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  const YEAR = 2024;
  const WEEKDAYS = [];
  for (let month = 0; month < 12; month += 1) {
    const days = new Date(YEAR, month + 1, 0).getDate();
    for (let day = 1; day <= days; day += 1) {
      const weekday = new Date(YEAR, month, day).getDay();
      if (weekday !== 0 && weekday !== 6) WEEKDAYS.push([month, day]);
    }
  }
  // Illustrative placement: a low-discrepancy walk over the year's weekdays, so any number of visits
  // looks evenly scattered. Only the count is evidence.
  const VISIT_DATES = (function () {
    const taken = new Set();
    const list = [];
    for (let k = 0; list.length < 60; k += 1) {
      let index = Math.floor((((k + 0.37) * 0.6180339887) % 1) * WEEKDAYS.length);
      while (taken.has(index)) index = (index + 1) % WEEKDAYS.length;
      taken.add(index);
      list.push(WEEKDAYS[index]);
    }
    return list;
  })();

  function drawCalendar(host, opts) {
    const width = Math.max(260, Math.floor(host.clientWidth));
    const compact = width < 520;
    const labelW = compact ? 15 : 30;
    const headH = compact ? 0 : 13;
    const cellW = (width - labelW - 1) / 31;
    const cellH = compact ? 14 : 17;
    const height = headH + cellH * 12 + 2;
    const svg = svgEl("svg", { width, height, viewBox: `0 0 ${width} ${height}`, role: "img", "aria-label": opts.label });
    const cx = day => labelW + (day - 0.5) * cellW;
    const cy = month => headH + (month + 0.5) * cellH;

    if (!compact) {
      for (let day = 1; day <= 31; day += 1) {
        const t = svgEl("text", { x: r1(cx(day)), y: 8.5, class: "cal-day" });
        t.textContent = day;
        svg.appendChild(t);
      }
    }
    let rules = "";
    for (let month = 0; month < 12; month += 1) {
      const days = new Date(YEAR, month + 1, 0).getDate();
      const top = headH + month * cellH;
      for (let day = 1; day <= days; day += 1) {
        const weekday = new Date(YEAR, month, day).getDay();
        if (weekday === 0 || weekday === 6) {
          svg.appendChild(svgEl("rect", { x: r1(labelW + (day - 1) * cellW), y: top, width: r1(cellW), height: cellH, class: "weekend" }));
        }
        rules += `M${r1(labelW + day * cellW)} ${top}v${cellH}`;
      }
      rules += `M${labelW} ${top}h${r1(days * cellW)}M${labelW} ${top}v${cellH}`;
      if (month === 11) rules += `M${labelW} ${top + cellH}h${r1(days * cellW)}`;
      const label = svgEl("text", { x: 0, y: top + cellH / 2 + 3.6, class: "cal-month" });
      label.textContent = compact ? MONTHS[month][0] : MONTHS[month];
      svg.appendChild(label);
    }
    // Close the short months' bottom edges where the next month is longer or shorter.
    for (let month = 0; month < 11; month += 1) {
      const days = new Date(YEAR, month + 1, 0).getDate();
      const next = new Date(YEAR, month + 2, 0).getDate();
      if (days > next) rules += `M${r1(labelW + next * cellW)} ${headH + (month + 1) * cellH}h${r1((days - next) * cellW)}`;
    }
    svg.appendChild(svgEl("path", { d: rules, class: "cal-rule" }));

    const inkRadius = Math.min(cellH * 0.44, cellW * 0.6);
    const pencilRadius = inkRadius + (compact ? 2.6 : 3.6);
    if (opts.guess) {
      const random = seeded(11);
      let d = "";
      for (let k = 0; k < opts.guess; k += 1) {
        const [month, day] = VISIT_DATES[k];
        d += pencilRing(cx(day), cy(month), pencilRadius, random);
      }
      svg.appendChild(svgEl("path", { d, class: "pencil heavy" }));
    }
    if (opts.revealed && opts.high !== null) {
      for (let k = 0; k < opts.high; k += 1) {
        const [month, day] = VISIT_DATES[k];
        const disc = svgEl("circle", { cx: r1(cx(day)), cy: r1(cy(month)), r: r1(inkRadius), class: (k === opts.point - 1 ? "ink-point" : k >= opts.low ? "ink-range" : "ink-solid") + (opts.animate ? " inked" : "") });
        if (opts.animate) disc.style.animationDelay = k * 45 + "ms";
        svg.appendChild(disc);
      }
    }
    host.replaceChildren(svg);
  }

  // A grid of unit marks: squares for hours and days, slips for $100, dots for people.
  function drawTally(host, opts) {
    const { cols, rows, w, h, pitchX, pitchY, shape } = opts;
    const pad = 3;
    const width = cols * pitchX - (pitchX - w) + pad * 2;
    const height = rows * pitchY - (pitchY - h) + pad * 2;
    const svg = svgEl("svg", { width, height, viewBox: `0 0 ${width} ${height}`, role: "img", "aria-label": opts.label });
    const position = index => {
      const col = opts.byColumn ? Math.floor(index / rows) : index % cols;
      const row = opts.byColumn ? index % rows : Math.floor(index / cols);
      return [pad + col * pitchX, pad + row * pitchY];
    };
    const total = cols * rows;
    const low = opts.revealed && opts.low !== null ? Math.min(total, opts.low) : 0;
    const high = opts.revealed && opts.high !== null ? Math.min(total, opts.high) : 0;
    const make = (index, cls) => {
      const [x, y] = position(index);
      if (shape === "dot") return svgEl("circle", { cx: x + w / 2, cy: y + h / 2, r: w / 2, class: cls });
      return svgEl("rect", { x, y, width: w, height: h, rx: shape === "slip" ? 1 : 0.5, class: cls });
    };
    for (let index = high; index < total; index += 1) svg.appendChild(make(index, "scaffold"));
    const guess = Math.min(total, opts.guess || 0);
    if (guess > 0) {
      const random = seeded(opts.seed || 5);
      let d = "";
      for (let index = 0; index < guess; index += 1) {
        const [x, y] = position(index);
        d += shape === "dot" ? pencilRing(x + w / 2, y + h / 2, w / 2 + 1.7, random) : pencilFill(x, y, w, h, random);
      }
      svg.appendChild(svgEl("path", { d, class: "pencil" }));
    }
    for (let index = 0; index < high; index += 1) {
      const node = make(index, opts.revealed && index === opts.point - 1 ? "ink-point" : index < low ? "ink-solid" : "ink-range");
      if (opts.animate) {
        node.classList.add("inked");
        node.style.animationDelay = Math.round((index / Math.max(1, high)) * 620) + "ms";
      }
      svg.appendChild(node);
    }
    host.replaceChildren(svg);
    return svg;
  }

  // ── The six guesses ────────────────────────────────────────────────────────
  const paperwork = estimate("meps24-healthcare-paperwork-time-mean");
  const bills = estimate("meps24-medical-bills-insurance-time-mean");
  const ownVisits = estimate("meps24-own-medical-visit-time-mean");
  const pocket = estimate("meps24-out-of-pocket-spending-mean");
  const spending = estimate("meps24-gross-all-cause-spending-mean");
  const denied = estimate("meps24-prior-approval-denied-delayed");
  const visits = estimate("meps24-office-based-provider-visits-mean");
  const population = estimate("meps24-current-long-covid-population");
  const span = (item, format) => `${format(item.low)} to ${format(item.high)}`;
  const percent = value => whole(value * 100);

  const QUESTIONS = [
    {
      id: "visits",
      name: "Office visits",
      unitKey: "one mark, one visit; no real patient or dates",
      next: "the visits",
      ask: "On average, how many office visits did an adult with Long COVID make in 2024?",
      aside: "A mean across adults who had Long COVID symptoms when interviewed, not a typical person. Office visits for any reason in calendar year 2024; emergency rooms and hospital clinics are counted separately.",
      max: 30, step: 1, major: 5, per: 1,
      item: visits,
      hand: g => whole(g),
      handLong: g => `${whole(g)} ${g === 1 ? "visit" : "visits"}`,
      num: whole,
      kind: "mean",
      long: v => `a mean of ${whole(v)} visits in 2024`,
      scale: v => v,
      can: "The mean number of office visits, for any reason, during calendar year 2024 among adults who had Long COVID symptoms when interviewed that year.",
      cannot: "What a typical or individual patient's year looks like, how long anyone has had Long COVID, or that Long COVID caused the visits or any could have been avoided."
    },
    {
      id: "hours",
      name: "Hours",
      unitKey: "one square, one hour",
      next: "the hours",
      ask: "On average, how many hours a year go on health paperwork: forms, finding doctors, checking plan rules, getting approvals?",
      aside: "A mean across adults who answered a later questionnaire, not a typical person. The survey agency scales the reported time to a year, so these are not hours observed during 2024.",
      max: 100, step: 1, major: 20, per: 1,
      item: paperwork,
      hand: g => whole(g),
      handLong: g => `${whole(g)} ${g === 1 ? "hour" : "hours"}`,
      num: whole,
      kind: "mean",
      long: v => `a mean of ${whole(v)} hours a year`,
      scale: v => v,
      more: `The same questionnaire gives two more means, drawn beside it: ${whole(bills.value)} hours (95% confidence interval ${span(bills, whole)}) managing medical bills and insurance, and ${whole(ownVisits.value)} hours (${span(ownVisits, whole)}) on their own medical visits and filling prescriptions.`,
      can: "The mean annualized time for paperwork, finding doctors, plan information and approvals, among respondents to a later questionnaire who had Long COVID symptoms at their earlier 2024 interview.",
      cannot: "A typical person's hours, or a total. The three time questions are reported separately and are never added up. Nor can it say Long COVID caused the hours, or put a price on them."
    },
    {
      id: "pocket",
      name: "Out of pocket",
      unitKey: "one slip, $100",
      next: "the money",
      ask: "On average, how much did an adult with Long COVID pay out of pocket for care in 2024?",
      aside: "A mean across adults, not a typical bill: a few large amounts can pull a mean upward. What the person or their family paid directly, for all of their care in calendar year 2024.",
      max: 6000, step: 100, major: 1000, per: 100,
      item: pocket,
      hand: g => dollars(g),
      handLong: g => dollars(g),
      num: dollars,
      kind: "mean",
      long: v => `a mean of ${dollars(v)} in 2024`,
      scale: v => v,
      more: `It is one part of mean spending of ${dollars(spending.value)} per person from every payer (95% confidence interval ${span(spending, dollars)}).`,
      can: "The mean amount these adults and their families paid themselves for all of their care in calendar year 2024.",
      cannot: "What a typical person pays, the cost of Long COVID, a saving waiting to be made, or an extra on top of total spending: it is already inside that total."
    },
    {
      id: "denied",
      name: "Denied or delayed",
      unitKey: "one dot, one person in 100",
      next: "the approvals",
      ask: "Of 100 adults with Long COVID who gave a yes-or-no answer, how many said their insurer denied or delayed a prior approval?",
      aside: "A proportion among respondents to a later questionnaire who answered yes or no. Anyone who gave no yes-or-no answer is outside the count.",
      max: 100, step: 1, major: 20, per: 1,
      item: denied,
      hand: g => whole(g),
      handLong: g => `${whole(g)} in 100`,
      num: percent,
      kind: "proportion",
      long: v => `${percent(v)} in 100`,
      scale: v => v * 100,
      can: "The proportion who said yes, among later-questionnaire respondents who gave a yes-or-no answer and had Long COVID symptoms at their earlier 2024 interview.",
      cannot: "A share of everyone with Long COVID: only people who gave a yes-or-no answer are counted. Nor that Long COVID caused the denial or delay."
    },
    {
      id: "work",
      name: "Working days lost",
      unitKey: "one square, one day",
      next: "work",
      ask: "On average, how many working days did an adult with Long COVID lose in 2024?",
      aside: "Days of paid work missed because of illness or care.",
      max: 120, step: 1, major: 20, per: 1,
      item: null,
      hand: g => whole(g),
      handLong: g => `${whole(g)} ${g === 1 ? "day" : "days"}`,
      blank: "This edition has no reviewed estimate for work or daily function. That part of the sheet is empty on purpose, and nothing has been borrowed to fill it.",
      blankShort: "No reviewed estimate in this edition."
    },
    {
      id: "state",
      name: "Living in West Virginia",
      unitKey: "one dot, 1,000 people",
      next: "one state",
      ask: `The survey counts about ${millions(population.value)} U.S. adults with current Long COVID. How many of them live in West Virginia?`,
      aside: `Adults aged 18 to 64. The national count is itself an estimate, with a 95% confidence interval of ${millions(population.low).replace(" million", "")} to ${millions(population.high)}.`,
      max: 100000, step: 1000, major: 20000, per: 1000,
      item: null,
      hand: g => whole(g),
      handLong: g => `${whole(g)} people`,
      blank: "The survey is national and cannot be cut down to a state. Multiplying the national count by West Virginia's share of the population would be a guess with arithmetic attached. Edition 01 holds 34 reviewed West Virginia indicators about services and local conditions; none of them counts people with Long COVID.",
      blankShort: "No reviewed state estimate in this edition."
    }
  ];
  const byId = Object.fromEntries(QUESTIONS.map(q => [q.id, q]));

  function units(q, value) {
    return Math.round(value / q.per);
  }
  function bounds(q) {
    if (!q.item) return { low: null, high: null };
    return { low: units(q, q.scale(q.item.low)), high: units(q, q.scale(q.item.high)) };
  }
  function position(q, guess) {
    if (!q.item || guess === null || guess === undefined) return null;
    // A neutral comparison with the point estimate as the page prints it. The interval is not a pass mark.
    const shown = Math.round(q.scale(q.item.value));
    const mine = Math.round(guess);
    if (mine < shown) return "lower than";
    if (mine > shown) return "higher than";
    return "the same as";
  }

  // ── State ──────────────────────────────────────────────────────────────────
  const state = {
    index: 0,
    phase: "guess", // guess | reveal | summary | inspect
    guesses: {}, // id → number, or null when skipped
    touched: false,
    draft: 0,
    inspecting: null,
    justRevealed: null
  };
  const isRevealed = q => {
    const i = QUESTIONS.indexOf(q);
    if (state.phase === "summary" || state.phase === "inspect") return true;
    return i < state.index || (i === state.index && state.phase === "reveal");
  };
  const guessFor = q => {
    const i = QUESTIONS.indexOf(q);
    if (state.phase === "guess" && i === state.index) return state.touched || demo.running ? state.draft : null;
    const stored = state.guesses[q.id];
    return stored === undefined ? null : stored;
  };

  // ── The sheet ──────────────────────────────────────────────────────────────
  const sheet = document.getElementById("sheet");
  const slotNodes = {};

  function buildSheet() {
    const head = el("header", { class: "sheet-head" });
    head.appendChild(el("p", { class: "sheet-title" }, "2024"));
    head.appendChild(el("p", { class: "sheet-who" }, "across U.S. adults aged 18 to 64 with current Long COVID, not one person's year"));
    const key = el("p", { class: "sheet-key", "aria-hidden": "true" });
    key.innerHTML =
      '<span><svg width="20" height="14" viewBox="0 0 20 14"><path class="pencil heavy" d="M2 9c1-6 6-8 10-6s5 7 0 9-9-1-8-5 5-6 9-4"/></svg>your guess</span>' +
      '<span><svg width="14" height="14" viewBox="0 0 14 14"><rect x="2" y="2" width="10" height="10" class="ink-solid"/></svg>up to the lower limit</span>' +
      '<span><svg width="14" height="14" viewBox="0 0 14 14"><rect x="2" y="2" width="10" height="10" class="ink-range"/></svg>95% confidence interval</span>' +
      '<span><svg width="14" height="14" viewBox="0 0 14 14"><rect x="2" y="2" width="10" height="10" class="ink-point"/></svg>estimate</span>';
    head.appendChild(key);
    sheet.appendChild(head);

    const slots = el("div", { class: "slots" });
    for (const q of QUESTIONS) {
      const slot = el("section", { class: "slot", "data-slot": q.id });
      const slotHead = el("div", { class: "slot-head" });
      slotHead.appendChild(el("h2", { class: "slot-name" }, q.name));
      slotHead.appendChild(el("span", { class: "slot-unit" }, q.unitKey));
      const result = el("span", { class: "slot-result" });
      slotHead.appendChild(result);
      const art = el("div", { class: "slot-art" });
      const foot = el("p", { class: "slot-foot" });
      foot.hidden = true;
      slot.append(slotHead, art, foot);
      slots.appendChild(slot);
      slotNodes[q.id] = { slot, art, result, foot };
      slot.addEventListener("click", () => openSlot(q));
      slot.addEventListener("keydown", event => {
        if (event.key === "Enter" || event.key === " ") {
          event.preventDefault();
          openSlot(q);
        }
      });
    }
    sheet.appendChild(slots);

    // The hours slot holds three stacks; only the first is guessed.
    const hoursArt = slotNodes.hours.art;
    const stacks = [
      { key: "paperwork", item: paperwork, caption: "Paperwork and finding care" },
      { key: "bills", item: bills, caption: "Bills and insurance" },
      { key: "ownVisits", item: ownVisits, caption: "Visits and prescriptions" }
    ];
    slotNodes.hours.stacks = stacks.map(stack => {
      const figure = el("figure", { class: "stack" });
      const result = el("span", { class: "stack-result" });
      const grid = el("div", {});
      figure.append(result, grid, el("figcaption", {}, stack.caption));
      hoursArt.appendChild(figure);
      return { ...stack, result, grid };
    });
  }

  function resultMarkup(q, guess, revealed) {
    if (!revealed || q.id === "hours") return guess === null ? "" : `<span class="hand">${revealed ? "you " : ""}${q.hand(guess)}</span>`;
    const yours = guess === null ? "" : `<span class="hand">you ${q.hand(guess)}</span>`;
    if (!q.item) return guess === null ? '<span class="still">left blank</span>' : `<span class="hand">${q.hand(guess)}</span><span class="still">still pencil</span>`;
    return `<span class="printed">${q.num(q.item.value)}</span><span class="range"><span class="ci">95% CI </span>${span(q.item, q.num)}</span>${yours}`;
  }

  function drawSlot(q) {
    const nodes = slotNodes[q.id];
    const revealed = isRevealed(q);
    const guess = guessFor(q);
    const animate = state.justRevealed === q.id && !reduceMotion;
    const { low, high } = bounds(q);
    const point = q.item ? units(q, q.scale(q.item.value)) : null;
    const guessUnits = guess === null ? 0 : units(q, guess);
    const i = QUESTIONS.indexOf(q);
    const playing = state.phase === "guess" || state.phase === "reveal";

    nodes.slot.classList.toggle("is-active", playing && i === state.index);
    nodes.slot.classList.toggle("is-waiting", playing && i > state.index);
    nodes.slot.classList.toggle("is-blank", revealed && !q.item);
    const open = state.phase === "summary" || state.phase === "inspect";
    if (open) {
      nodes.slot.setAttribute("data-open", "true");
      nodes.slot.setAttribute("tabindex", "0");
      nodes.slot.setAttribute("role", "button");
      nodes.slot.setAttribute("aria-label", `${q.name}: read the fine print`);
    } else {
      nodes.slot.removeAttribute("data-open");
      nodes.slot.removeAttribute("tabindex");
      nodes.slot.removeAttribute("role");
      nodes.slot.removeAttribute("aria-label");
    }
    nodes.slot.toggleAttribute("data-selected", false);
    if (state.phase === "inspect" && state.inspecting === q.id) nodes.slot.setAttribute("data-selected", "true");

    const label = q.item && revealed ? `${q.name}: ${q.long(q.item.value)}, 95% confidence interval ${span(q.item, q.num)}` : `${q.name}${guess === null ? "" : ": your guess " + q.handLong(guess)}`;
    const common = { guess: guessUnits, low, high, point, revealed, animate, label };
    const stacked = sheet.getAttribute("data-layout") === "stack";
    const room = nodes.art.clientWidth;

    if (q.id === "visits") {
      drawCalendar(nodes.art, common);
    } else if (q.id === "hours") {
      const pitch = stacked ? Math.max(9.5, Math.min(11.5, Math.floor((((room - 28) / 3 - 6) / 8) * 2) / 2)) : 10;
      for (const stack of nodes.stacks) {
        const mine = stack.key === "paperwork";
        stack.grid.parentNode.style.width = Math.ceil(8 * pitch + 4) + "px";
        drawTally(stack.grid, {
          cols: 8, rows: 14, w: pitch - 2, h: pitch - 2, pitchX: pitch, pitchY: pitch, shape: "square", seed: 21,
          guess: mine ? guessUnits : 0,
          low: Math.round(stack.item.low), high: Math.round(stack.item.high), point: Math.round(stack.item.value), revealed, animate,
          label: revealed ? `${stack.caption}: mean ${whole(stack.item.value)} hours, 95% confidence interval ${span(stack.item, whole)}` : stack.caption
        });
        stack.result.innerHTML = revealed ? `<b>${whole(stack.item.value)}</b>${span(stack.item, whole)}` : "";
      }
    } else if (q.id === "pocket") {
      const size = stacked ? { w: 26, h: 11, pitchX: 31, pitchY: 15 } : { w: 19, h: 9, pitchX: 22.5, pitchY: 12.5 };
      drawTally(nodes.art, { ...common, ...size, cols: 10, rows: 6, shape: "slip", seed: 31 });
    } else if (q.id === "denied") {
      const size = stacked ? { cols: 20, rows: 5, w: 11, h: 11, pitchX: 15.5, pitchY: 15.5 } : { cols: 10, rows: 10, w: 9, h: 9, pitchX: 13, pitchY: 13 };
      drawTally(nodes.art, { ...common, ...size, shape: "dot", seed: 41 });
    } else if (q.id === "work") {
      const size = stacked ? { w: 10, h: 10, pitchX: 13.2, pitchY: 13.2 } : { w: 9, h: 9, pitchX: 12, pitchY: 12 };
      drawTally(nodes.art, { ...common, ...size, cols: 24, rows: 5, shape: "square", byColumn: true, seed: 51 });
    } else if (q.id === "state") {
      const size = stacked ? { w: 9, h: 9, pitchX: 12.8, pitchY: 12.8 } : { w: 8, h: 8, pitchX: 12, pitchY: 12 };
      drawTally(nodes.art, { ...common, ...size, cols: 25, rows: 4, shape: "dot", seed: 61 });
    }

    nodes.result.innerHTML = resultMarkup(q, guess, revealed);
    const footText = revealed ? q.foot || (q.item ? "" : q.blankShort) : "";
    nodes.foot.textContent = footText;
    nodes.foot.hidden = !footText;
  }

  const wide = window.matchMedia("(min-width: 1220px)");
  function drawSheet() {
    const whole = state.phase === "summary" || state.phase === "inspect";
    sheet.setAttribute("data-mode", whole ? "whole" : "play");
    // All six parts side by side when there is room; otherwise one part at a time while guessing.
    sheet.setAttribute("data-layout", wide.matches || (whole && sheet.parentNode.clientWidth >= 700) ? "grid" : "stack");
    for (const q of QUESTIONS) drawSlot(q);
    state.justRevealed = null;
  }

  // ── The guessing strip ─────────────────────────────────────────────────────
  const PENCIL_ICON =
    '<g class="pencil-body">' +
    '<path d="M0 0 L-4.200 -11 L4.200 -11 Z" fill="#e7c9a2"/>' +
    '<path d="M0 0 L-1.500 -4 L1.500 -4 Z" fill="#3d3f46"/>' +
    '<rect x="-4.200" y="-47" width="8.400" height="36" fill="#f6c945"/>' +
    '<rect x="-1.200" y="-47" width="2.400" height="36" fill="#e2b22a"/>' +
    '<rect x="-4.200" y="-52" width="8.400" height="5" fill="#b9bfd0"/>' +
    '<rect x="-4.200" y="-58" width="8.400" height="6" rx="2" fill="#e58f8f"/>' +
    "</g>";

  function drawStrip(strip, q, opts) {
    const width = Math.floor(strip.clientWidth);
    const height = 104;
    const padX = 24;
    const baseY = 66;
    const x = value => padX + (value / q.max) * (width - padX * 2);
    let svg = strip.querySelector("svg");
    if (!svg) {
      svg = svgEl("svg", { "aria-hidden": "true" });
      strip.prepend(svg);
    }
    svg.setAttribute("viewBox", `0 0 ${width} ${height}`);
    let out = `<line class="base" x1="${padX}" x2="${width - padX}" y1="${baseY}" y2="${baseY}"/>`;
    const minor = q.major / 5;
    const revealedKnown = opts.revealed && q.item;
    for (let value = 0; value <= q.max + 1e-9; value += minor) {
      const isMajor = Math.abs(value / q.major - Math.round(value / q.major)) < 1e-6;
      out += `<line class="tick" x1="${r1(x(value))}" x2="${r1(x(value))}" y1="${baseY}" y2="${baseY + (isMajor ? 9 : 5)}"/>`;
      if (isMajor && (!revealedKnown || value === 0 || value === q.max)) {
        const text = q.id === "pocket" ? dollars(value) : q.id === "state" ? (value === 0 ? "0" : value / 1000 + "k") : whole(value);
        out += `<text class="tick-label" x="${r1(x(value))}" y="${baseY + 24}">${text}</text>`;
      }
    }
    if (revealedKnown) {
      const low = q.scale(q.item.low);
      const high = q.scale(q.item.high);
      const mid = q.scale(q.item.value);
      out += `<rect class="ink-band" x="${r1(x(low))}" y="${baseY - 6}" width="${r1(x(high) - x(low))}" height="12"/>`;
      out += `<line class="ink-tick" x1="${r1(x(mid))}" x2="${r1(x(mid))}" y1="${baseY - 11}" y2="${baseY + 11}"/>`;
      out += `<text class="ink-label" x="${r1(x(mid))}" y="${baseY + 26}">${q.num(q.item.value)}</text>`;
      const gapLow = x(mid) - x(low);
      const gapHigh = x(high) - x(mid);
      if (gapLow > 30) out += `<text class="ink-range-label" text-anchor="middle" x="${r1(x(low))}" y="${baseY + 25}">${q.num(q.item.low)}</text>`;
      if (gapHigh > 30) out += `<text class="ink-range-label" text-anchor="middle" x="${r1(x(high))}" y="${baseY + 25}">${q.num(q.item.high)}</text>`;
    } else if (opts.revealed) {
      out += `<text class="no-print" text-anchor="end" x="${width - padX}" y="20">Nothing printed: no reviewed estimate in this edition</text>`;
    }
    if (opts.guess !== null) {
      const gx = x(opts.guess);
      const random = seeded(3);
      const wobble = () => r1((random() - 0.5) * 1.6);
      out += `<path class="guess-line" filter="url(#graphite)" d="M${r1(gx + wobble())} 31 L${r1(gx + wobble())} 45 L${r1(gx + wobble())} ${baseY - (revealedKnown ? 13 : 2)}"/>`;
      const label = q.hand(opts.guess);
      const roomLeft = gx - padX > label.length * 13 + 16;
      out += `<text class="guess-label" x="${r1(roomLeft ? gx - 10 : gx + 12)}" y="${roomLeft ? 52 : 58}" text-anchor="${roomLeft ? "end" : "start"}">${label}</text>`;
      if (!opts.revealed) out += `<g transform="translate(${r1(gx)} 31) rotate(24)">${PENCIL_ICON}</g>`;
    } else if (!opts.revealed) {
      out += `<g transform="translate(${padX} 31) rotate(24)" opacity="0.92">${PENCIL_ICON}</g>`;
    }
    svg.innerHTML = out;
  }

  // ── Copy for the left-hand column ──────────────────────────────────────────
  const ask = document.getElementById("ask");
  const answer = document.getElementById("answer");
  const headline = document.getElementById("headline");
  const lede = document.getElementById("lede");
  const HEADLINE = headline.textContent;
  const LEDE = lede.textContent;

  function stepsMarkup() {
    let items = "";
    QUESTIONS.forEach((q, i) => {
      let stateName = "";
      if (i < state.index || (i === state.index && state.phase === "reveal")) stateName = q.item ? "ink" : "pencil";
      else if (i === state.index) stateName = "now";
      items += `<li data-state="${stateName}"></li>`;
    });
    return `<div class="steps"><ol aria-hidden="true">${items}</ol><span>Guess ${state.index + 1} of ${QUESTIONS.length}</span></div>`;
  }

  function verdictMarkup(q, guess) {
    let line;
    let more = "";
    if (q.item) {
      const where = position(q, guess);
      const interval = `95% confidence interval for the ${q.kind}, ${span(q.item, q.num)}`;
      const meaning = q.kind === "mean" ? ": uncertainty about the average, not the spread between people." : ": uncertainty about the estimated share.";
      if (guess === null) {
        line = `The survey estimates <span class="printed">${q.long(q.item.value)}</span>.`;
        more = interval.replace("95%", "Its 95%") + meaning;
      } else {
        line = `You pencilled <span class="hand">${q.handLong(guess)}</span>. The survey estimates <span class="printed">${q.long(q.item.value)}</span>.`;
        more = `Your guess is ${where} the estimate. Its ${interval}${meaning}`;
      }
      if (q.more) more += " " + q.more;
      return (
        `<p class="verdict-line">${line}</p><p class="verdict-more">${more}</p>` +
        `<dl class="licence"><div class="can"><dt>What this figure can say</dt><dd>${q.can}</dd></div>` +
        `<div><dt>What it cannot</dt><dd>${q.cannot}</dd></div></dl>`
      );
    }
    line =
      guess === null
        ? `<span class="unresolved">Nothing is printed here.</span>`
        : `You pencilled <span class="hand">${q.handLong(guess)}</span>. <span class="unresolved">This edition has no reviewed estimate to set beside it.</span>`;
    more = q.blank + (guess === null ? "" : " Your number stays in pencil. A plan that leans on it is leaning on an assumption.");
    return `<p class="verdict-line">${line}</p><p class="verdict-more">${more}</p>`;
  }

  function renderCopy() {
    const q = QUESTIONS[state.index];
    if (state.phase === "guess" || state.phase === "reveal") {
      headline.textContent = HEADLINE;
      lede.textContent = LEDE;
      ask.innerHTML = stepsMarkup() + `<h2 class="question">${q.ask}</h2><p class="aside">${q.aside}</p>`;
      answer.innerHTML = "";
      const strip = el("div", { class: "strip", "data-touched": String(state.touched || state.phase === "reveal") });
      if (state.phase === "guess") {
        strip.appendChild(el("span", { class: "strip-hint" }, "drag to pencil in your guess"));
        const input = el("input", { type: "range", min: 0, max: q.max, step: q.step, value: state.draft, "aria-label": q.ask });
        strip.appendChild(input);
        attachStrip(strip, input, q);
      }
      answer.appendChild(strip);
      const guess = state.phase === "reveal" ? state.guesses[q.id] : state.touched ? state.draft : null;
      drawStrip(strip, q, { guess, revealed: state.phase === "reveal" });

      if (state.phase === "guess") {
        const actions = el("div", { class: "actions" });
        const check = el("button", { class: "btn", type: "button", id: "check" }, "Print the survey's estimate");
        check.disabled = !state.touched;
        check.addEventListener("click", reveal);
        const skip = el("button", { class: "link-btn", type: "button" }, "Skip the guessing and show the sheet");
        skip.addEventListener("click", skipAll);
        actions.append(check, skip);
        answer.appendChild(actions);
        answer.appendChild(el("p", { class: "aside aside-after" }, q.aside));
      } else {
        answer.appendChild(el("div", { class: "verdict" }, verdictMarkup(q, state.guesses[q.id])));
        const actions = el("div", { class: "actions" });
        const last = state.index === QUESTIONS.length - 1;
        const next = el("button", { class: "btn", type: "button", id: "next" }, last ? "See the whole sheet" : `Next guess: ${QUESTIONS[state.index + 1].next}`);
        next.addEventListener("click", advance);
        actions.appendChild(next);
        answer.appendChild(actions);
      }
      return;
    }

    const made = QUESTIONS.filter(item => state.guesses[item.id] !== null && state.guesses[item.id] !== undefined);
    headline.textContent = made.length ? "Four in ink. Two still in pencil." : "Four in ink. Two left blank.";
    lede.textContent = made.length
      ? "The survey has an estimate to set beside four of your six guesses. This edition has no reviewed estimate for the other two, so they are still yours. That is where a plan would be leaning on an assumption."
      : "A reviewed national survey gives estimates for four parts of this sheet. This edition has no reviewed estimate for the other two, so nothing is printed there.";

    if (state.phase === "inspect") {
      const item = byId[state.inspecting];
      ask.innerHTML = `<h2 class="question">${item.name}</h2><p class="aside">${item.ask}</p>`;
      answer.innerHTML = "";
      answer.appendChild(el("div", { class: "verdict" }, verdictMarkup(item, guessFor(item))));
      const actions = el("div", { class: "actions" });
      const back = el("button", { class: "btn", type: "button" }, "Back to all six");
      back.addEventListener("click", () => {
        state.phase = "summary";
        render();
      });
      actions.appendChild(back);
      answer.appendChild(actions);
      return;
    }

    ask.innerHTML = "";
    let rows = "";
    for (const item of QUESTIONS) {
      const guess = guessFor(item);
      const where = item.item ? (guess === null ? "survey estimate" : "your guess is " + position(item, guess) + " the estimate") : guess === null ? "no reviewed estimate in this edition" : "still pencil";
      rows +=
        `<li><span>${item.name}<span class="where">${where}</span></span>` +
        `<span class="hand">${guess === null ? "" : item.hand(guess)}</span>` +
        (item.item ? `<span class="printed">${item.num(item.item.value)}</span>` : `<span class="printed none">no estimate</span>`) +
        `</li>`;
    }
    answer.innerHTML = `<ul class="tally">${rows}</ul>`;
    const actions = el("div", { class: "actions" });
    const again = el("button", { class: "btn", type: "button" }, made.length ? "Start again" : "Make the six guesses");
    again.addEventListener("click", restart);
    actions.appendChild(again);
    actions.appendChild(el("span", { class: "aside aside-inline" }, "Select any part of the sheet for its fine print."));
    answer.appendChild(actions);
  }

  // ── Interaction ────────────────────────────────────────────────────────────
  const demo = { running: false, frame: 0 };

  function attachStrip(strip, input, q) {
    const padX = 24;
    const fromPointer = event => {
      const box = strip.getBoundingClientRect();
      const ratio = Math.min(1, Math.max(0, (event.clientX - box.left - padX) / (box.width - padX * 2)));
      return Math.round((ratio * q.max) / q.step) * q.step;
    };
    const set = value => {
      stopDemo();
      state.touched = true;
      state.draft = value;
      input.value = value;
      strip.setAttribute("data-touched", "true");
      drawStrip(strip, q, { guess: value, revealed: false });
      drawSlot(q);
      const check = document.getElementById("check");
      if (check) check.disabled = false;
    };
    let dragging = false;
    strip.addEventListener("pointerdown", event => {
      dragging = true;
      strip.setPointerCapture(event.pointerId);
      set(fromPointer(event));
    });
    strip.addEventListener("pointermove", event => {
      if (dragging) set(fromPointer(event));
    });
    const stop = () => {
      dragging = false;
    };
    strip.addEventListener("pointerup", stop);
    strip.addEventListener("pointercancel", stop);
    input.addEventListener("input", () => set(Number(input.value)));
    input.addEventListener("keydown", event => {
      if (event.key === "Enter" && state.touched) {
        // Stop the same key press from also pressing the button that takes focus next.
        event.preventDefault();
        reveal();
      }
    });
  }

  function reveal() {
    const q = QUESTIONS[state.index];
    state.guesses[q.id] = state.draft;
    state.phase = "reveal";
    state.justRevealed = q.id;
    render();
    const next = document.getElementById("next");
    if (next) next.focus({ preventScroll: true });
  }
  function advance() {
    if (state.index === QUESTIONS.length - 1) {
      state.phase = "summary";
      render();
      scrollToStage();
      return;
    }
    state.index += 1;
    state.phase = "guess";
    state.touched = false;
    state.draft = 0;
    render();
    if (!wide.matches) ask.scrollIntoView({ behavior: reduceMotion ? "auto" : "smooth", block: "start" });
  }
  function skipAll() {
    stopDemo();
    for (const q of QUESTIONS) if (state.guesses[q.id] === undefined) state.guesses[q.id] = null;
    state.phase = "summary";
    render();
    scrollToStage();
  }
  function restart() {
    state.index = 0;
    state.phase = "guess";
    state.guesses = {};
    state.touched = false;
    state.draft = 0;
    render();
    scrollToStage();
  }
  function openSlot(q) {
    if (state.phase !== "summary" && state.phase !== "inspect") return;
    state.phase = "inspect";
    state.inspecting = q.id;
    render();
    if (!wide.matches) ask.scrollIntoView({ behavior: reduceMotion ? "auto" : "smooth", block: "start" });
  }
  function scrollToStage() {
    document.getElementById("stage").scrollIntoView({ behavior: reduceMotion ? "auto" : "smooth", block: "start" });
  }
  function render() {
    document.getElementById("stage").setAttribute("data-phase", state.phase);
    renderCopy();
    drawSheet();
  }

  // One orchestrated moment on arrival: the pencil sketches a few rings, then rubs them out,
  // so the sheet shows what a guess will look like without planting a number.
  function startDemo() {
    if (reduceMotion) return;
    demo.running = true;
    const began = performance.now();
    const q = QUESTIONS[0];
    const tick = now => {
      if (!demo.running) return;
      const t = (now - began - 500) / 2600;
      if (t >= 1) {
        stopDemo();
        return;
      }
      const shape = t < 0 ? 0 : t < 0.45 ? t / 0.45 : t < 0.6 ? 1 : 1 - (t - 0.6) / 0.4;
      const value = Math.round(shape * shape * (3 - 2 * shape) * 8);
      if (value !== state.draft) {
        state.draft = value;
        drawSlot(q);
        const strip = document.querySelector(".strip");
        if (strip) {
          strip.setAttribute("data-demo", "true");
          drawStrip(strip, q, { guess: value > 0 ? value : null, revealed: false });
        }
      }
      demo.frame = requestAnimationFrame(tick);
    };
    demo.frame = requestAnimationFrame(tick);
  }
  function stopDemo() {
    if (!demo.running) return;
    demo.running = false;
    cancelAnimationFrame(demo.frame);
    const shown = document.querySelector(".strip[data-demo]");
    if (shown) shown.removeAttribute("data-demo");
    if (!state.touched) {
      state.draft = 0;
      drawSlot(QUESTIONS[0]);
      const strip = document.querySelector(".strip");
      if (strip) drawStrip(strip, QUESTIONS[0], { guess: null, revealed: false });
    }
  }

  // ── Static parts of the page ───────────────────────────────────────────────
  function fillFigures() {
    const fills = {
      count: whole(EVIDENCE.reviewedEstimateCount),
      used: whole(Object.keys(EVIDENCE.estimates).length),
      artifact: "Evidence file " + EVIDENCE.artifact + ", " + EVIDENCE.release.replace("_", " and "),
      dataset: EVIDENCE.dataset,
      population: millions(population.value),
      "population-range": `${millions(population.low).replace(" million", "")} to ${millions(population.high)}`,
      "n-core": whole(visits.respondents),
      "n-later-low": whole(Math.min(denied.respondents, paperwork.respondents, bills.respondents, ownVisits.respondents)),
      "n-later-high": whole(Math.max(denied.respondents, paperwork.respondents, bills.respondents, ownVisits.respondents))
    };
    document.querySelectorAll("[data-fill]").forEach(node => {
      node.textContent = fills[node.getAttribute("data-fill")] || "";
    });
  }
  function drawKey() {
    const base = { cols: 12, rows: 4, w: 17, h: 17, pitchX: 22, pitchY: 22, shape: "square" };
    drawTally(document.getElementById("art-pencil"), { ...base, guess: 29, low: null, high: null, revealed: false, seed: 71, label: "Twenty-nine squares hatched in pencil" });
    drawTally(document.getElementById("art-ink"), { ...base, guess: 0, low: 19, high: 34, point: 27, revealed: true, seed: 72, label: "Nineteen solid squares, then fifteen hatched, with one dark square for the estimate" });
    drawTally(document.getElementById("art-blank"), { ...base, guess: 0, low: null, high: null, revealed: true, seed: 73, label: "An empty grid" });
  }

  // ── Start ──────────────────────────────────────────────────────────────────
  buildSheet();
  fillFigures();
  render();
  drawKey();
  startDemo();

  let lastWidth = window.innerWidth;
  let resizeTimer = 0;
  window.addEventListener("resize", () => {
    clearTimeout(resizeTimer);
    resizeTimer = setTimeout(() => {
      if (window.innerWidth === lastWidth) return;
      lastWidth = window.innerWidth;
      render();
    }, 120);
  });

  // A small hook for scripted screenshots of this concept; it has no other use.
  window.pencilYear = {
    draft(value) {
      stopDemo();
      state.touched = true;
      state.draft = value;
      render();
    }
  };
})();
