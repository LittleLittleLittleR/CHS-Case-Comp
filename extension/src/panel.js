/**
 * The card above an email: the label, the reasons and a button that shows each place.
 * It lives in a shadow root, so Gmail's styles and ours can't affect each other.
 */
globalThis.ScamCheck = globalThis.ScamCheck || {};

(() => {
  const LEVELS = {
    likely: { title: 'Likely a scam', icon: '!' },
    careful: { title: 'Be careful with this email', icon: '!' },
    none: { title: 'No common scam signs found', icon: 'i' },
  };

  const STYLE = `
    :host { all: initial; display: block; margin: 8px 0 12px; }
    .card { font: 14px/1.45 Roboto, Arial, sans-serif; color: #202124; background: #f6f8fa; border: 1px solid #c4c9cf; border-left-width: 5px; border-radius: 8px; padding: 12px 14px; max-width: 720px; box-sizing: border-box; }
    .likely { background: #fdf0ef; border-color: #b3261e; }
    .careful { background: #fff8e5; border-color: #b06f00; }
    .none { padding: 6px 12px; font-size: 13px; color: #444746; }
    .title { font-weight: 700; font-size: 16px; margin: 0; }
    .none .title { font-weight: 500; font-size: 13px; display: inline; }
    .icon { display: inline-block; width: 20px; height: 20px; line-height: 20px; margin-right: 8px; border-radius: 50%; text-align: center; font-size: 13px; font-weight: 700; color: #fff; background: #5f6368; }
    .likely .icon { background: #b3261e; }
    .careful .icon { background: #8a5700; }
    .category { margin: 2px 0 0 28px; }
    ul { list-style: none; margin: 10px 0; padding: 0; }
    li { display: flex; gap: 12px; align-items: flex-start; justify-content: space-between; padding: 6px 0; border-top: 1px solid rgba(0, 0, 0, .12); }
    li span { overflow-wrap: anywhere; min-width: 0; }
    button { font: inherit; font-size: 13px; color: #202124; background: #fff; border: 1px solid #747775; border-radius: 6px; padding: 2px 10px; cursor: pointer; white-space: nowrap; }
    button:hover { background: #eceff1; }
    button:focus-visible { outline: 2px solid #0b57d0; outline-offset: 2px; }
    .advice { margin: 0; font-weight: 500; }
    .note { margin: 6px 0 0; font-size: 12px; color: #444746; }
    .none .note { display: inline; margin-left: 6px; }
  `;

  /** Creates an element with text. Text is never treated as HTML, as it can come from the email. */
  function make(tag, className, text) {
    const element = document.createElement(tag);
    if (className) element.className = className;
    if (text) element.textContent = text;
    return element;
  }

  /**
   * @param result what `analyse` returned
   * @param {(finding: object) => void} onShow called when the reader wants to see a finding
   */
  function createPanel(result, onShow) {
    const host = make('div', 'scam-check-panel');
    const root = host.attachShadow({ mode: 'open' });
    const card = make('section', `card ${result.level}`);
    const { title, icon } = LEVELS[result.level];
    card.setAttribute('role', 'region');
    card.setAttribute('aria-label', 'Scam check');

    const heading = make('p', 'title');
    const badge = make('span', 'icon', icon);
    badge.setAttribute('aria-hidden', 'true');
    heading.append(badge, title);
    card.append(heading);

    if (result.level === 'none') {
      card.append(make('p', 'note', 'This is not a promise that it is safe.'));
    } else {
      const { name, advice } = globalThis.ScamCheck.CATEGORIES[result.category];
      card.append(make('p', 'category', name));
      const list = make('ul');
      for (const finding of result.findings) {
        const item = make('li');
        const button = make('button', '', 'Show');
        button.type = 'button';
        button.setAttribute('aria-label', `Show where: ${finding.reason}`);
        button.addEventListener('click', () => onShow(finding));
        item.append(make('span', '', finding.reason), button);
        list.append(item);
      }
      card.append(list, make('p', 'advice', advice), make('p', 'note', 'Checked on your device by fixed rules, which can be wrong.'));
    }
    root.append(make('style', '', STYLE), card);
    return host;
  }

  Object.assign(globalThis.ScamCheck, { createPanel });
})();
