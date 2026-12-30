/**
 * Reads the open emails from the Gmail page.
 *
 * Gmail has no official way to do this, so the class names below are Gmail's own and may
 * change. They are all kept here so that there is only one place to fix.
 */
globalThis.ScamCheck = globalThis.ScamCheck || {};

(() => {
  const { MAX_TEXT } = globalThis.ScamCheck;

  const SELECTORS = {
    message: 'div.adn',
    body: 'div.a3s',
    sender: 'span.gD[email]',
    subject: 'h2.hP',
    attachment: 'span.aV3',
  };

  /** Invisible characters that scammers put inside words to get past filters. */
  const INVISIBLE = /[\u00ad\u200b-\u200d\u2060\ufeff]/;
  const BLOCK_TAGS = new Set(['P', 'DIV', 'BR', 'LI', 'TR', 'TD', 'TH', 'TABLE', 'UL', 'OL', 'H1', 'H2', 'H3', 'H4', 'H5', 'H6', 'BLOCKQUOTE', 'HR']);

  /**
   * Collects the text the reader can see and remembers which page node each part came from.
   * That lets a position in the text be turned back into a place on the page.
   */
  function readText(root) {
    let text = '';
    const pieces = [];
    const addBreak = () => { if (text && !text.endsWith('\n')) text += '\n'; };

    const visible = new Map();
    /** Hidden or zero-size text is a trick to break up words, so it is left out. */
    const isReadable = (element) => {
      if (!visible.has(element)) {
        visible.set(element, element.checkVisibility({ checkOpacity: true, checkVisibilityCSS: true })
          && parseFloat(getComputedStyle(element).fontSize) >= 2);
      }
      return visible.get(element);
    };

    const visit = (node) => {
      if (text.length >= MAX_TEXT) return;
      if (node.nodeType === Node.TEXT_NODE) {
        if (!node.data || !isReadable(node.parentElement)) return;
        let from = 0;
        for (let i = 0; i <= node.data.length; i++) {
          if (i < node.data.length && !INVISIBLE.test(node.data[i])) continue;
          if (i > from) {
            pieces.push({ node, nodeStart: from, start: text.length, length: i - from });
            // A line break in the HTML source shows as a space.
            text += node.data.slice(from, i).replace(/\s/g, ' ');
          }
          from = i + 1;
        }
        return;
      }
      if (node.nodeType !== Node.ELEMENT_NODE || node.matches('style, script')) return;
      const isBlock = BLOCK_TAGS.has(node.tagName);
      if (isBlock) addBreak();
      node.childNodes.forEach(visit);
      if (isBlock) addBreak();
    };
    visit(root);
    return { text, pieces };
  }

  /** Turns a start and end in the collected text into a range on the page. */
  function toRange(pieces, start, end) {
    const first = pieces.find((piece) => start < piece.start + piece.length);
    const last = pieces.findLast((piece) => piece.start < end);
    if (!first || !last) return null;
    const range = document.createRange();
    range.setStart(first.node, first.nodeStart + Math.max(0, start - first.start));
    range.setEnd(last.node, last.nodeStart + Math.min(last.length, end - last.start));
    return range;
  }

  /** The emails that are open on the page now. A conversation can have several. */
  function findOpenEmails() {
    const messages = [...document.querySelectorAll(SELECTORS.message)]
      .map((element) => ({ element, bodyElement: element.querySelector(SELECTORS.body) }))
      .filter(({ bodyElement }) => bodyElement && bodyElement.checkVisibility());

    return messages.map(({ element, bodyElement }, position) => {
      const senderElement = element.querySelector(SELECTORS.sender);
      // The whole conversation shares one subject, so count it for its first open email only.
      const subjectElement = position === 0 ? [...document.querySelectorAll(SELECTORS.subject)].find((e) => e.checkVisibility()) : null;
      const body = readText(bodyElement);
      const subject = subjectElement ? readText(subjectElement) : { text: '', pieces: [] };
      const linkElements = [...bodyElement.querySelectorAll('a[href]')].filter((a) => a.checkVisibility());
      // Gmail can list one attachment twice, so keep the first element for each name.
      const attachments = new Map();
      for (const e of element.querySelectorAll(SELECTORS.attachment)) {
        const name = e.textContent.trim();
        if (name && !attachments.has(name)) attachments.set(name, e);
      }
      return {
        bodyElement,
        email: {
          sender: senderElement ? { name: senderElement.getAttribute('name') || senderElement.textContent, email: senderElement.getAttribute('email') } : {},
          subject: subject.text,
          body: body.text,
          links: linkElements.map((a) => ({ text: a.textContent, href: a.href })),
          attachments: [...attachments.keys()],
        },
        /** Finds the page element or text range for a place named by the check. */
        locate(place) {
          if (place.type === 'body') return toRange(body.pieces, place.start, place.end);
          if (place.type === 'subject') return toRange(subject.pieces, place.start, place.end);
          if (place.type === 'link') return linkElements[place.index];
          if (place.type === 'attachment') return [...attachments.values()][place.index];
          return senderElement;
        },
      };
    });
  }

  const PARTS = `${SELECTORS.message}, ${SELECTORS.subject}`;

  /** True when a page change touches an email. Gmail changes other parts all the time. */
  function touchesEmail({ target, addedNodes, removedNodes }) {
    if (target.closest?.(PARTS)) return true;
    return [...addedNodes, ...removedNodes].some((node) => node.nodeType === Node.ELEMENT_NODE && (node.matches(PARTS) || node.querySelector(PARTS)));
  }

  Object.assign(globalThis.ScamCheck, { findOpenEmails, touchesEmail });
})();
