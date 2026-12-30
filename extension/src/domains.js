/**
 * Web address helpers: who really owns an address, and does it imitate a known company?
 *
 * Content scripts can't use `import`, so every file adds its functions to one shared
 * object, `ScamCheck`. The same files load in Node for the tests.
 */
globalThis.ScamCheck = globalThis.ScamCheck || {};

(() => {
  /**
   * Companies and agencies that scammers often imitate.
   * - names: how they appear in a sender's display name
   * - domains: addresses they really use (subdomains are included)
   * - word: the part of the address that imitators copy
   * - everyday: the word is also ordinary English, so it needs a second clue
   */
  const BRANDS = [
    { label: 'PayPal', word: 'paypal', names: ['paypal'], domains: ['paypal.com', 'paypal.me', 'paypalobjects.com', 'paypal-communication.com'] },
    { label: 'Apple', word: 'apple', everyday: true, names: ['apple', 'icloud', 'app store'], domains: ['apple.com', 'icloud.com', 'apple.news'] },
    { label: 'Microsoft', word: 'microsoft', names: ['microsoft', 'office 365', 'microsoft 365', 'outlook', 'onedrive'], domains: ['microsoft.com', 'microsoftonline.com', 'office.com', 'office365.com', 'live.com', 'outlook.com', 'sharepoint.com', 'onedrive.com', 'azure.com', 'microsoft365.com', 'cloud.microsoft'] },
    { label: 'Google', word: 'google', names: ['google', 'gmail'], domains: ['google.com', 'google.com.sg', 'gmail.com', 'youtube.com', 'goo.gl', 'g.co', 'withgoogle.com', 'googleblog.com', 'googlegroups.com', 'googleusercontent.com', 'googleapis.com', 'google-analytics.com'] },
    { label: 'Amazon', word: 'amazon', names: ['amazon', 'aws'], domains: ['amazon.com', 'amazon.sg', 'amazon.co.uk', 'amazon.co.jp', 'amazon.de', 'amazon.in', 'amazon.com.au', 'amazon.ca', 'amazonaws.com', 'awstrack.me', 'amazon-adsystem.com', 'a.co', 'aws', 'amazon.jobs', 'amazon.dev'] },
    { label: 'Netflix', word: 'netflix', names: ['netflix'], domains: ['netflix.com', 'netflix.net'] },
    { label: 'Facebook', word: 'facebook', names: ['facebook', 'meta'], domains: ['facebook.com', 'facebookmail.com', 'fb.com', 'fb.me', 'meta.com', 'metamail.com'] },
    { label: 'Instagram', word: 'instagram', names: ['instagram'], domains: ['instagram.com'] },
    { label: 'WhatsApp', word: 'whatsapp', names: ['whatsapp'], domains: ['whatsapp.com', 'whatsapp.net', 'wa.me'] },
    { label: 'LinkedIn', word: 'linkedin', names: ['linkedin'], domains: ['linkedin.com', 'lnkd.in'] },
    { label: 'DHL', word: 'dhl', names: ['dhl', 'dhl express'], domains: ['dhl.com', 'dhl.de', 'dhl.com.sg'] },
    { label: 'FedEx', word: 'fedex', names: ['fedex'], domains: ['fedex.com'] },
    { label: 'DocuSign', word: 'docusign', names: ['docusign'], domains: ['docusign.com', 'docusign.net'] },
    { label: 'Coinbase', word: 'coinbase', names: ['coinbase'], domains: ['coinbase.com'] },
    { label: 'Binance', word: 'binance', names: ['binance'], domains: ['binance.com'] },
    { label: 'DBS', word: 'dbs', names: ['dbs', 'dbs bank', 'posb', 'posb bank'], domains: ['dbs.com', 'dbs.com.sg', 'posb.com.sg'] },
    { label: 'OCBC', word: 'ocbc', names: ['ocbc', 'ocbc bank'], domains: ['ocbc.com', 'ocbc.com.sg'] },
    { label: 'UOB', word: 'uob', names: ['uob', 'uob bank'], domains: ['uob.com.sg', 'uobgroup.com'] },
    { label: 'Singpass', word: 'singpass', names: ['singpass'], domains: ['singpass.gov.sg'] },
    { label: 'IRAS', word: 'iras', names: ['iras', 'inland revenue authority of singapore'], domains: ['iras.gov.sg'] },
    { label: 'SingPost', word: 'singpost', names: ['singpost', 'singapore post'], domains: ['singpost.com', 'singpost.com.sg'] },
    { label: 'Singtel', word: 'singtel', names: ['singtel'], domains: ['singtel.com', 'singtel.com.sg'] },
    { label: 'Shopee', word: 'shopee', names: ['shopee'], domains: ['shopee.sg', 'shopee.com', 'shopee.com.my', 'shopeemobile.com', 'shope.ee'] },
    { label: 'Lazada', word: 'lazada', names: ['lazada'], domains: ['lazada.sg', 'lazada.com', 'lazada.com.my'] },
    { label: 'Grab', word: 'grab', everyday: true, names: ['grab', 'grabpay'], domains: ['grab.com'] },
  ];

  /** Anyone can open an address here, so a company would not write from one. */
  const FREE_MAIL = new Set(['gmail.com', 'googlemail.com', 'outlook.com', 'hotmail.com', 'live.com', 'msn.com', 'yahoo.com', 'yahoo.com.sg', 'ymail.com', 'icloud.com', 'me.com', 'aol.com', 'proton.me', 'protonmail.com', 'gmx.com', 'mail.com', 'yandex.com', 'mail.ru', 'qq.com', '163.com', 'zohomail.com']);

  const SHORTENERS = new Set(['bit.ly', 'tinyurl.com', 't.ly', 'is.gd', 'cutt.ly', 'rb.gy', 'ow.ly', 'shorturl.at', 'rebrand.ly', 's.id', 'tiny.cc', 'v.gd', 'qrco.de']);

  /** Endings where the owner's name comes one label earlier, such as shop.com.sg. */
  const LONG_ENDINGS = new Set(['com.sg', 'gov.sg', 'edu.sg', 'org.sg', 'net.sg', 'co.uk', 'org.uk', 'ac.uk', 'gov.uk', 'com.au', 'net.au', 'org.au', 'gov.au', 'edu.au', 'com.my', 'gov.my', 'edu.my', 'co.jp', 'co.kr', 'or.kr', 'co.in', 'co.id', 'co.th', 'co.nz', 'co.za', 'com.hk', 'com.cn', 'com.tw', 'com.br', 'com.ph', 'com.vn', 'com.mx', 'com.tr']);

  /** Free website hosts: each customer gets their own subdomain. */
  const FREE_HOSTS = new Set(['github.io', 'vercel.app', 'netlify.app', 'pages.dev', 'workers.dev', 'web.app', 'firebaseapp.com', 'blogspot.com', 'weebly.com', 'wixsite.com', 'herokuapp.com', 'glitch.me', 'r2.dev', 'webflow.io', 'framer.website']);

  const RISKY_ENDINGS = new Set(['zip', 'mov', 'top', 'xyz', 'icu', 'cyou', 'buzz', 'click', 'sbs', 'cfd', 'rest', 'monster', 'quest', 'tk', 'ml', 'ga', 'cf', 'gq']);

  const BAIT_WORDS = ['login', 'signin', 'secure', 'security', 'verify', 'verification', 'account', 'accounts', 'support', 'update', 'billing', 'payment', 'pay', 'alert', 'service', 'services', 'help', 'online', 'unlock', 'id', 'refund', 'reward', 'rewards', 'delivery', 'customer', 'center', 'centre', 'team', 'bank', 'wallet', 'sg'];

  /** Real words and companies that are one letter away from a brand. */
  const NOT_TYPOS = new Set(['shoppe', 'signpost', 'paypay', 'goggle']);

  /** True when `host` is `domain` or a subdomain of it. */
  const isUnder = (host, domain) => host === domain || host.endsWith(`.${domain}`);

  const isIpAddress = (host) => /^\d{1,3}(\.\d{1,3}){3}$/.test(host) || host.startsWith('[');

  /** The part somebody registered: "a.b.shop.com.sg" gives "shop.com.sg". */
  function ownerDomain(host) {
    if (isIpAddress(host)) return host;
    const labels = host.split('.');
    const lastTwo = labels.slice(-2).join('.');
    const keep = LONG_ENDINGS.has(lastTwo) || FREE_HOSTS.has(lastTwo) ? 3 : 2;
    return labels.slice(-keep).join('.');
  }

  const isOfficial = (host, brand) => brand.domains.some((domain) => isUnder(host, domain));

  /** The brand that really owns `host`, if it is one we know. */
  const officialBrand = (host) => BRANDS.find((brand) => isOfficial(host, brand));

  /** Reduces look-alike characters to one form, so "paypa1" and "paypal" match. */
  function skeleton(word) {
    return word.replace(/rn/g, 'm').replace(/vv/g, 'w').replace(/0/g, 'o').replace(/[1i]/g, 'l')
      .replace(/3/g, 'e').replace(/4/g, 'a').replace(/5/g, 's');
  }

  /** True when one added, missing, changed or swapped letter separates the two words. */
  function isOneTypoApart(a, b) {
    if (a === b || Math.abs(a.length - b.length) > 1) return false;
    let start = 0;
    while (start < a.length && a[start] === b[start]) start++;
    const restA = a.slice(start);
    const restB = b.slice(start);
    if (restA.length === restB.length) {
      const swapped = restA[0] === restB[1] && restA[1] === restB[0] && restA.slice(2) === restB.slice(2);
      return swapped || restA.slice(1) === restB.slice(1);
    }
    return restA.length > restB.length ? restA.slice(1) === restB : restA === restB.slice(1);
  }

  /**
   * Finds a brand that `host` seems to imitate.
   * @returns {{brand: object, strong: boolean} | null} strong is false when the address
   *   might be a real one that is missing from the list, such as dbs.com.hk.
   */
  function findImitation(host) {
    if (isIpAddress(host) || officialBrand(host)) return null;
    const owner = ownerDomain(host);
    const mainLabel = owner.split('.')[0];
    const subdomain = host.slice(0, -owner.length);
    const labels = [mainLabel, ...subdomain.split('.').filter(Boolean)];
    let weak = null;

    for (const brand of BRANDS) {
      const { word } = brand;
      // The real address used as decoration: paypal.com.example.net
      if (brand.domains.some((d) => d.startsWith(`${word}.`) && `.${subdomain}`.includes(`.${d}.`))) return { brand, strong: true };

      // Short or everyday words match by accident, so they need more proof.
      const matchesEasily = brand.everyday || word.length <= 4;
      for (const label of labels) {
        const parts = label.split('-').filter(Boolean);
        const hasBait = parts.some((part) => BAIT_WORDS.includes(part));
        for (const part of parts) {
          const altered = part !== word && skeleton(part) === skeleton(word) && (!matchesEasily || hasBait || /\d/.test(part));
          const typo = label === mainLabel && word.length >= 6 && part[0] === word[0] && !NOT_TYPOS.has(part) && isOneTypoApart(part, word);
          const joinedBait = part.startsWith(word) && BAIT_WORDS.includes(part.slice(word.length));
          if (altered || typo || joinedBait || (part === word && hasBait)) return { brand, strong: true };
          // The name without a bait word may be a real address that is not on our list.
          if (part === word && (label === mainLabel ? parts.length === 1 || !matchesEasily : !brand.everyday)) weak = weak || { brand, strong: false };
        }
      }
    }
    return weak;
  }

  /** Removes the wrappers that Google and Outlook put around links they check. */
  function parseLink(href) {
    let url;
    try { url = new URL(href); } catch { return null; }
    for (let i = 0; i < 3; i++) {
      const isGoogle = /^(www\.)?google\.com$/.test(url.hostname) && url.pathname === '/url';
      const isOutlook = url.hostname.endsWith('.safelinks.protection.outlook.com');
      if (!isGoogle && !isOutlook) break;
      const inner = url.searchParams.get('q') || url.searchParams.get('url');
      try { url = new URL(inner); } catch { break; }
    }
    return /^https?:$/.test(url.protocol) ? url : null;
  }

  /** The address a link shows to the reader, or null when its text is just words. */
  function shownHost(text) {
    // "report.pdf" and "README.md" are file names, not websites.
    if (/^\s*(?!www\.)[^/:]+\.(pdf|docx?|xlsx?|pptx?|md|txt|csv|zip|png|jpe?g|js|ts|py|java|html?|json)\s*$/i.test(text)) return null;
    const match = /^\s*(?:https?:\/\/)?((?:[a-z0-9-]+\.)+[a-z]{2,24})(?:[/:?#]\S*)?\s*$/i.exec(text);
    return match ? match[1].toLowerCase() : null;
  }

  Object.assign(globalThis.ScamCheck, {
    BRANDS, FREE_MAIL, SHORTENERS, FREE_HOSTS, RISKY_ENDINGS,
    isIpAddress, ownerDomain, isOfficial, officialBrand, findImitation, parseLink, shownHost,
  });
})();
