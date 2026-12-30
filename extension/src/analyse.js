/**
 * The scam check itself. It takes plain data and returns plain data, with no page access,
 * so it can be tested without a browser.
 */
globalThis.ScamCheck = globalThis.ScamCheck || {};

(() => {
  const SC = globalThis.ScamCheck;

  const CAREFUL_AT = 3;
  const LIKELY_AT = 5;
  /** Just below LIKELY_AT: ordinary wording alone can't call an email a scam. */
  const MOST_FROM_SOFT = 4;
  const MAX_TEXT = 60000;
  const MAX_PLACES = 5;

  const COMPANY_WORDS = /\b(bank|support|service|services|security|team|account|accounts|billing|customer|care|help|helpdesk|alert|alerts|notice|notification|admin|center|centre|delivery|refund|payment|payments|express|official|parcel|courier|membership|verification|rewards?)\b/;

  const LOOKALIKE_LETTERS = { а: 'a', е: 'e', о: 'o', р: 'p', с: 'c', у: 'y', х: 'x', і: 'i', ѕ: 's', ԁ: 'd', '\u2019': "'", '\u00a0': ' ' };

  /** Swaps look-alike letters one for one, so positions in the text stay the same. */
  const plainLetters = (text) => text.replace(/[аеорсухіѕԁ\u2019\u00a0]/g, (c) => LOOKALIKE_LETTERS[c]);

  /**
   * True when "never" or "do not" applies to the words at `index`. "If you do not verify…"
   * and "you can't log in until you verify…" are threats, so they don't count.
   */
  function isNegated(text, index) {
    const before = text.slice(Math.max(0, index - 70), index).split(/[.!?,;\n]/).pop();
    if (/\b(if|until|unless|once|before)\b/i.test(before)) return false;
    return /\b(never|not|don'?t|won'?t|cannot|can'?t|avoid|beware of)\b/i.test(before);
  }

  /** Runs the wording rules on the subject and the body. */
  function checkWording(parts, senderIsKnown) {
    const findings = [];
    const plain = parts.map((part) => ({ ...part, plain: plainLetters(part.text) }));
    const everything = plain.map((part) => part.plain).join('\n');

    for (const rule of SC.TEXT_RULES) {
      if (rule.soft && senderIsKnown) continue;
      if (rule.also && !rule.also.every((pattern) => pattern.test(everything))) continue;
      const places = [];
      for (const part of plain) {
        const text = rule.raw ? part.text : part.plain;
        for (const pattern of rule.patterns) {
          for (const match of text.matchAll(pattern)) {
            if (rule.negatable && isNegated(text, match.index)) continue;
            places.push({ type: part.name, start: match.index, end: match.index + match[0].length });
          }
        }
      }
      if (places.length) {
        findings.push({ id: rule.id, category: rule.category, weight: rule.weight, soft: !!rule.soft, reason: rule.reason, places: places.slice(0, MAX_PLACES) });
      }
    }
    return findings;
  }

  /** The brand a display name claims to be, such as "DBS Bank" or "PayPal Support". */
  function claimedBrand(name) {
    const clean = name.toLowerCase().replace(/[^\p{L}\p{N} ]/gu, ' ').replace(/\s+/g, ' ').trim();
    return SC.BRANDS.find((brand) => brand.names.some((known) => {
      if (clean === known) return true;
      // "Apple Tan" is a person, so a name with other words needs a company word too.
      const rest = ` ${clean} `.replace(` ${known} `, ' ');
      return rest !== ` ${clean} ` && COMPANY_WORDS.test(rest);
    }));
  }

  function checkSender(sender, wording) {
    const host = (sender.email || '').toLowerCase().split('@')[1];
    if (!host) return [];
    const findings = [];
    const add = (id, category, weight, reason) => findings.push({ id, category, weight, soft: false, reason, places: [{ type: 'sender' }] });
    const isFree = SC.FREE_MAIL.has(host);

    const imitation = isFree ? null : SC.findImitation(host);
    const claimed = claimedBrand(sender.name || '');
    if (imitation) {
      const { label } = imitation.brand;
      if (imitation.strong) add('sender-imitates', 'impersonation', 5, `The sender's address ends in “${host}”. It looks like ${label}, but it is not an address we know ${label} uses.`);
      else add('sender-unknown-brand', 'impersonation', 2, `The sender's address, “${host}”, uses the name ${label}, but it is not on our list of its real addresses.`);
    } else if (claimed && (isFree || !SC.isOfficial(host, claimed))) {
      add('name-does-not-match', 'impersonation', isFree ? 5 : 4,
        isFree ? `The sender is named “${sender.name}” but writes from a free ${host} address.` : `The sender is named “${sender.name}” but the address ends in “${host}”, which is not a known ${claimed.label} address.`);
    } else if (isFree && wording.some((f) => f.id === 'account-threat' || (f.id === 'generic-greeting' && wording.some((g) => g.id === 'verify-account')))) {
      add('company-on-free-mail', 'impersonation', 3, `It sounds like a company, but it comes from a free ${host} address.`);
    }
    return findings;
  }

  /** All the signs one link shows. The strongest one is enough, so stop at the first. */
  function checkLink(link, senderHost) {
    const url = SC.parseLink(link.href);
    if (!url) return null;
    const host = url.hostname.toLowerCase().replace(/\.$/, '');
    const owner = SC.ownerDomain(host);
    const shown = SC.shownHost(link.text || '');
    const ownsShown = shown && SC.officialBrand(shown);
    const mismatch = shown && SC.ownerDomain(shown) !== owner && !(ownsShown && SC.isOfficial(host, ownsShown));
    const isSendersOwn = senderHost && SC.ownerDomain(senderHost) === owner;

    if (url.username) return { id: 'link-hidden-host', weight: 5, reason: `A link starts with “${url.username}” to look familiar, but it really opens “${host}”.` };

    const imitation = SC.findImitation(host);
    if (imitation && imitation.strong) return { id: 'link-imitates', weight: 5, reason: `A link ${mismatch ? `shows “${shown}” but ` : ''}opens “${host}”. It looks like ${imitation.brand.label}, but it is not a known ${imitation.brand.label} site.` };
    if (SC.isIpAddress(host)) return { id: 'link-ip', weight: 4, reason: `A link opens a bare number address, “${host}”, instead of a named website.` };
    if (mismatch && ownsShown) return { id: 'link-mismatch-brand', weight: 4, reason: `A link shows “${shown}” but opens “${host}”.` };
    if (host.split('.').some((label) => label.startsWith('xn--'))) return { id: 'link-foreign-letters', weight: 3, reason: `A link opens “${host}”, an address with special letters that can imitate a known site.` };
    if (mismatch && !isSendersOwn) return { id: 'link-mismatch', weight: 2, reason: `A link shows “${shown}” but opens “${host}”. Newsletters do this to count clicks, and scams do it to mislead.` };
    if (imitation) return { id: 'link-unknown-brand', weight: 2, reason: `A link opens “${host}”, which uses the name ${imitation.brand.label} but is not on our list of its real sites.` };
    if (SC.SHORTENERS.has(host)) return { id: 'link-short', weight: 1, reason: `A short link (“${host}”) hides where it goes.` };
    if (SC.RISKY_ENDINGS.has(host.split('.').pop())) return { id: 'link-ending', weight: 1, reason: `A link opens “${host}”. Addresses with this ending are cheap and common in scams.` };
    if ([...SC.FREE_HOSTS].some((free) => host.endsWith(`.${free}`))) return { id: 'link-free-host', weight: 1, reason: `A link opens “${host}”, a free website that anyone can create.` };
    return null;
  }

  function checkLinks(links, senderHost) {
    const byReason = new Map();
    links.forEach((link, index) => {
      const sign = checkLink(link, senderHost);
      if (!sign) return;
      const found = byReason.get(sign.reason);
      if (found) found.places.push({ type: 'link', index });
      else byReason.set(sign.reason, { ...sign, category: 'login', soft: false, places: [{ type: 'link', index }] });
    });
    // Many links of one kind are one sign: list each, but only count the first.
    const counted = new Set();
    return [...byReason.values()].slice(0, MAX_PLACES).map((finding) => {
      const repeat = counted.has(finding.id);
      counted.add(finding.id);
      return repeat ? { ...finding, weight: 0 } : finding;
    });
  }

  function checkAttachments(names) {
    const findings = [];
    names.forEach((name, index) => {
      const add = (id, weight, reason) => findings.push({ id, category: 'file', weight, soft: false, reason, places: [{ type: 'attachment', index }] });
      if (/\.(pdf|docx?|xlsx?|jpe?g|png|txt)\s*\.(exe|scr|js|vbs|bat|cmd|com|html?|lnk|iso|jar)$/i.test(name)) add('file-double-ending', 5, `The attachment “${name}” hides its real type behind a second ending.`);
      else if (/\.(exe|scr|js|jse|vbs|bat|cmd|com|pif|lnk|iso|img|jar|msi|ps1|hta|apk)$/i.test(name)) add('file-program', 4, `The attachment “${name}” can run a program on your device.`);
      else if (/\.(s?html?|svg)$/i.test(name)) add('file-web-page', 4, `The attachment “${name}” is a web page. Scams use these to show a fake login form.`);
      else if (/\.(docm|xlsm|pptm|xlsb)$/i.test(name)) add('file-macro', 3, `The attachment “${name}” can contain small programs (macros).`);
    });
    return findings;
  }

  /** Adds up the weights by category and returns the heaviest category's key. */
  function mainCategory(findings) {
    const totals = {};
    for (const { category, weight } of findings) totals[category] = (totals[category] || 0) + weight;
    return Object.keys(totals).sort((a, b) => totals[b] - totals[a])[0] || null;
  }

  /**
   * Checks one email.
   * @param {{sender?: {name?: string, email?: string}, subject?: string, body?: string,
   *   links?: {text: string, href: string}[], attachments?: string[]}} email
   * @returns {{level: 'none'|'careful'|'likely', score: number, category: string|null, findings: object[]}}
   *   Each finding has a `reason` and the `places` in the email that caused it.
   */
  function analyse(email) {
    const sender = email.sender || {};
    const senderHost = (sender.email || '').toLowerCase().split('@')[1] || '';
    const senderIsKnown = !SC.FREE_MAIL.has(senderHost) && !!SC.officialBrand(senderHost);

    const wording = checkWording([
      { name: 'subject', text: email.subject || '' },
      { name: 'body', text: (email.body || '').slice(0, MAX_TEXT) },
    ], senderIsKnown);
    const findings = [
      ...checkSender(sender, wording),
      ...checkLinks(email.links || [], senderHost),
      ...checkAttachments(email.attachments || []),
      ...wording,
    ].sort((a, b) => b.weight - a.weight);

    const sum = (list) => list.reduce((total, finding) => total + finding.weight, 0);
    const score = sum(findings.filter((f) => !f.soft)) + Math.min(MOST_FROM_SOFT, sum(findings.filter((f) => f.soft)));
    const level = score >= LIKELY_AT ? 'likely' : score >= CAREFUL_AT ? 'careful' : 'none';
    return { level, score, category: level === 'none' ? null : mainCategory(findings), findings };
  }

  Object.assign(SC, { analyse, MAX_TEXT });
})();
