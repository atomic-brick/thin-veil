// Fire Drill's training logic: each scenario's checklist, instructor tip and
// lesson, which SDK events tick which step, how a rejection is worded as a
// mistake, and what the report card says. Pure: time comes in with each call,
// so it is tested in Node. panel.js draws it, and main.js feeds it events.

/**
 * One step of a scenario's checklist.
 * @typedef {object} Step
 * @property {string} id
 * @property {string} key  The badge: P, A, S, S for an extinguisher, or a number.
 * @property {string} label
 */

/**
 * @typedef {object} Scenario
 * @property {string} title  What the checklist panel is called.
 * @property {Step[]} steps
 * @property {boolean} ordered  Whether the steps have a right order. Smothering a pan and turning off the heat may come in either.
 * @property {string} tip  The instructor tip.
 * @property {string} lesson  What the report card teaches.
 * @property {string | null} next  The id of the next scenario, or null after the last.
 * @property {{ held: string, base: string } | null} aim  The extinguisher to hold and the base of the fire to point it at.
 */

const PASS = [
  { id: 'pull', key: 'P', label: 'Pull the pin' },
  { id: 'aim', key: 'A', label: 'Aim at the base of the fire' },
  { id: 'squeeze', key: 'S', label: 'Squeeze the handle' },
  { id: 'sweep', key: 'S', label: 'Sweep side to side' },
];

/** @type {Record<string, Scenario>} */
export const SCENARIOS = {
  'small-fire': {
    title: 'PASS',
    steps: PASS,
    ordered: true,
    tip: 'Aim at the base of the fire, not at the flames.',
    lesson: 'PASS: Pull the pin, Aim at the base of the fire, Squeeze the handle and Sweep side to side. The fuel is at the base, so that is where the extinguisher works.',
    next: 'grease-fire',
    aim: { held: 'water-extinguisher', base: 'bin-fire-base' },
  },
  'grease-fire': {
    title: 'Checklist',
    steps: [
      { id: 'smother', key: '1', label: 'Smother the pan' },
      { id: 'heat', key: '2', label: 'Turn the heat off' },
    ],
    ordered: false,
    tip: 'Never use water on a grease fire. Smother it.',
    lesson: 'Water on burning oil makes it spread. Cover the pan with a lid or a fire blanket, and turn the heat off. A wet chemical extinguisher is made for cooking oil fires.',
    next: 'electrical-fire',
    aim: null,
  },
  'electrical-fire': {
    title: 'Checklist',
    steps: [{ id: 'power', key: '1', label: 'Cut the power first' }, ...PASS],
    ordered: true,
    tip: 'Cut the power first. Never use water on an electrical fire.',
    lesson: 'Water conducts electricity. Switch the power off at the breaker box first, then use a carbon dioxide extinguisher with PASS. Never use water.',
    next: null,
    aim: { held: 'carbon-dioxide-extinguisher', base: 'socket-fire-base' },
  },
};

/** How far through the fire the extinguisher must be for the sweep to count: when the first layer of flame goes. */
export const SWEEP_PROGRESS = 1 / 3;

/**
 * One checklist change: a step that is done, or, for a switch turned back on, no longer done.
 * @typedef {{ step: string, done: boolean }} StepChange
 */

/**
 * Which checklist steps an SDK event ticks.
 * @param {string} sceneId
 * @param {string} name  An event name, such as 'object:pulled'.
 * @param {{ id?: string, value?: number, progress?: number }} detail
 * @returns {StepChange[]}
 */
export function stepsFor(sceneId, name, detail = {}) {
  const scenario = SCENARIOS[sceneId];
  if (!scenario) return [];
  const has = (stepId) => scenario.steps.some((step) => step.id === stepId);
  const off = detail.value % 2 === 1;
  if (name === 'object:pulled' && detail.id === 'extinguisher-pin' && has('pull')) return [{ step: 'pull', done: true }];
  if (name === 'object:turned' && detail.id === 'breaker-switch' && has('power')) return [{ step: 'power', done: off }];
  if (name === 'object:accepted' && detail.id === 'pan' && has('smother')) return [{ step: 'smother', done: true }];
  if (name === 'object:turned' && detail.id === 'stove-knob' && has('heat')) return [{ step: 'heat', done: off }];
  if (name === 'object:used' && scenario.aim && detail.id === scenario.aim.base) {
    const changes = [];
    if (detail.progress > 0) changes.push({ step: 'squeeze', done: true });
    if (detail.progress >= SWEEP_PROGRESS) changes.push({ step: 'sweep', done: true });
    return changes;
  }
  return [];
}

/**
 * Whether the player is aiming the extinguisher at the base of the fire. The SDK has no event for aiming, so
 * main.js asks the space what the player holds and what they point at.
 * @param {string} sceneId
 * @param {string | null} held
 * @param {string | null} target
 * @returns {StepChange[]}
 */
export function aimStep(sceneId, held, target) {
  const aim = SCENARIOS[sceneId]?.aim;
  return aim && held === aim.held && target === aim.base ? [{ step: 'aim', done: true }] : [];
}

/**
 * How a rejection reads as a mistake on the report card.
 * @param {string} sceneId
 * @param {{ id?: string, item?: string }} detail  From object:rejected.
 * @returns {string}
 */
export function mistakeFor(sceneId, { item } = {}) {
  if (item === 'water-extinguisher') {
    if (sceneId === 'electrical-fire') return 'Used a water extinguisher on an electrical fire.';
    if (sceneId === 'grease-fire') return 'Used a water extinguisher on a grease fire.';
  }
  if (item === 'water-jug') {
    if (sceneId === 'electrical-fire') return 'Used water on an electrical fire.';
    if (sceneId === 'grease-fire') return 'Used water on a grease fire.';
    return 'Tried a jug of water instead of the extinguisher.';
  }
  return 'Chose the wrong item for the fire.';
}

/**
 * Seconds as minutes and seconds: 42 is 0:42, and 125 is 2:05.
 * @param {number} seconds
 */
export function formatTime(seconds) {
  const whole = Math.max(0, Math.round(seconds));
  return `${Math.floor(whole / 60)}:${String(whole % 60).padStart(2, '0')}`;
}

/** The report card's heading for how the game ended. */
export function cardTitle(result) {
  if (result === 'win') return 'Fire out';
  if (result === 'timeout') return "Time's up";
  return 'Drill ended';
}

/**
 * What a player did in one scenario: the steps done, in order and when, and the mistakes.
 * @param {string} sceneId
 * @param {number} startedAt  When the scenario began, in milliseconds, from the caller's clock.
 */
export function createTraining(sceneId, startedAt) {
  const scenario = SCENARIOS[sceneId];
  if (!scenario) {
    throw new Error(`createTraining("${sceneId}"): there's no scenario with that id. Scenarios: ${Object.keys(SCENARIOS).join(', ')}.`);
  }
  /** The steps done, in the order they were done, each with its time. */
  let done = [];
  /** @type {string[]} */
  const mistakes = [];
  const known = (stepId) => scenario.steps.some((step) => step.id === stepId);

  return {
    sceneId,
    scenario,

    /** Ticks a step, or unticks it. Returns true when something changed. */
    apply({ step, done: isDone }, now) {
      if (!known(step)) return false;
      const already = done.some((entry) => entry.step === step);
      if (isDone && !already) {
        done.push({ step, at: now });
        return true;
      }
      if (!isDone && already) {
        done = done.filter((entry) => entry.step !== step);
        return true;
      }
      return false;
    },

    isDone: (stepId) => done.some((entry) => entry.step === stepId),

    /** Records a mistake, such as the wrong extinguisher. */
    addMistake(text) {
      if (typeof text === 'string' && text !== '') mistakes.push(text);
    },

    /**
     * What the report card shows.
     * @param {number} now  When the game ended, in milliseconds.
     * @param {string} result  'win', 'lose' or 'timeout'.
     */
    summarise(now, result) {
      const total = scenario.steps.length;
      const order = done.map((entry) => scenario.steps.findIndex((step) => step.id === entry.step));
      const inOrder = scenario.ordered ? order.every((index, k) => k === 0 || index > order[k - 1]) : null;
      return {
        sceneId,
        result,
        title: cardTitle(result),
        seconds: Math.max(0, (now - startedAt) / 1000),
        stepsDone: done.length,
        stepsTotal: total,
        inOrder,
        mistakes: [...mistakes],
        tip: scenario.tip,
        lesson: scenario.lesson,
        next: result === 'win' ? scenario.next : null,
      };
    },
  };
}

/**
 * The report card's rows, as [label, value] pairs.
 * @param {ReturnType<ReturnType<typeof createTraining>['summarise']>} summary
 * @returns {Array<[string, string]>}
 */
export function cardRows(summary) {
  let order = 'Either order is fine';
  if (summary.inOrder === true) order = summary.stepsDone > 0 ? 'Yes' : 'No steps done';
  if (summary.inOrder === false) order = 'No';
  return [
    ['Time taken', formatTime(summary.seconds)],
    ['Steps done', `${summary.stepsDone} of ${summary.stepsTotal}`],
    ['Steps in the right order', order],
    ['Mistakes', String(summary.mistakes.length)],
  ];
}
