/**
 * Connects the parts: watches Gmail, checks each open email, then shows the card and
 * marks the suspicious places.
 */
(() => {
  const { findOpenEmails, touchesEmail, analyse, createPanel } = globalThis.ScamCheck;
  const WAIT_MS = 300;

  const textMarks = new Highlight();
  const currentMark = new Highlight();
  currentMark.priority = 1; // drawn on top of textMarks
  CSS.highlights.set('scam-check', textMarks);
  CSS.highlights.set('scam-check-current', currentMark);

  /** What is on the page for each email body: { key, panel, spots }. */
  const shown = new Map();

  function remove(bodyElement) {
    const { panel, spots } = shown.get(bodyElement);
    panel.remove();
    for (const spot of spots) {
      if (spot instanceof Range) textMarks.delete(spot);
      else spot.classList.remove('scam-check-mark', 'scam-check-mark-current');
    }
    currentMark.clear();
    shown.delete(bodyElement);
  }

  /** Scrolls to the first place behind a reason and makes all its places stand out. */
  function showPlaces(spots) {
    currentMark.clear();
    document.querySelectorAll('.scam-check-mark-current').forEach((e) => e.classList.remove('scam-check-mark-current'));
    for (const spot of spots) {
      if (spot instanceof Range) currentMark.add(spot);
      else spot.classList.add('scam-check-mark-current');
    }
    const first = spots[0];
    const target = first instanceof Range ? first.startContainer.parentElement : first;
    if (target) target.scrollIntoView({ behavior: 'smooth', block: 'center' });
  }

  function display({ bodyElement, email, locate }, key) {
    const result = analyse(email);
    const spotsOf = new Map();
    // Below "careful" there is no warning, so marking single words would only confuse.
    if (result.level !== 'none') {
      for (const finding of result.findings) spotsOf.set(finding, finding.places.map(locate).filter(Boolean));
    }
    const spots = [...spotsOf.values()].flat();
    for (const spot of spots) {
      if (spot instanceof Range) textMarks.add(spot);
      else spot.classList.add('scam-check-mark');
    }
    const panel = createPanel(result, (finding) => showPlaces(spotsOf.get(finding)));
    bodyElement.before(panel);
    shown.set(bodyElement, { key, panel, spots });
  }

  /** True when Gmail drew the email again, so our marks point at text that is gone. */
  const isStale = (spot) => (spot instanceof Range ? spot.collapsed || !spot.startContainer.isConnected : !spot.isConnected);

  /** Brings the page up to date. Emails that did not change are left alone. */
  function update() {
    const open = findOpenEmails();
    const openBodies = new Set(open.map(({ bodyElement }) => bodyElement));
    for (const bodyElement of [...shown.keys()]) {
      if (!openBodies.has(bodyElement)) remove(bodyElement);
    }
    for (const message of open) {
      const key = JSON.stringify(message.email);
      const before = shown.get(message.bodyElement);
      if (before && before.key === key && before.panel.isConnected && !before.spots.some(isStale)) continue;
      if (before) remove(message.bodyElement);
      display(message, key);
    }
  }

  // Gmail never reloads the page when you open an email, so watch for changes instead.
  // Waiting a moment groups the many small changes of one click into one check.
  let timer = null;
  function schedule() {
    if (timer) return;
    timer = setTimeout(() => {
      timer = null;
      try { update(); } catch (error) { console.error('Scam Check could not check this email:', error); }
    }, WAIT_MS);
  }
  new MutationObserver((changes) => { if (changes.some(touchesEmail)) schedule(); })
    .observe(document.body, { childList: true, subtree: true });
  // Some parts, such as trimmed quotes, are only shown or hidden, which is not a page change above.
  document.addEventListener('click', schedule, true);
  window.addEventListener('hashchange', schedule);
  schedule();
})();
