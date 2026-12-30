/**
 * Wording rules: phrases that scams use.
 *
 * Fields of a rule:
 * - weight: how strong a sign it is. A total of 3 means "be careful", 5 "likely a scam".
 * - soft: honest companies write this too. Soft signs alone never reach "likely a scam",
 *   and they are ignored when a known company writes from its own address.
 * - also: patterns that must appear somewhere in the email as well.
 * - negatable: ignored after "never", "do not" and so on ("Never share your PIN").
 *
 * Gaps such as [^.\n]{0,60} have a limit on purpose, so a long email can't slow Gmail down.
 */
globalThis.ScamCheck = globalThis.ScamCheck || {};

/** The kinds of scam, worded for the reader. */
globalThis.ScamCheck.CATEGORIES = {
  login: { name: 'Trying to get your login or personal details', advice: "Don't use the links here. Open the company's own app or type its address yourself." },
  impersonation: { name: 'Pretending to be someone else', advice: 'Contact the real person or company using details you already have, not the ones in this email.' },
  payment: { name: 'Trying to get a payment', advice: "Don't pay yet. Check with the person or company using a number you already have." },
  prize: { name: 'Promise of money or a prize', advice: "Don't pay a fee or share bank details to receive money." },
  blackmail: { name: 'Blackmail', advice: "Don't pay or reply. These messages are usually sent in bulk and the claims are made up." },
  job: { name: 'Fake job offer', advice: "Don't pay to start work, and look the company up yourself." },
  file: { name: 'Harmful file', advice: "Don't open the attachment unless you expected it from this person." },
};

globalThis.ScamCheck.TEXT_RULES = [
  {
    id: 'asks-for-secrets', category: 'login', weight: 3, negatable: true,
    reason: 'It asks you to hand over a password, code or card number. Real companies do not ask for these by email.',
    patterns: [
      /\b(send|share|provide|reply with|give|tell|submit)\s+((us|me|back|with)\s+)?(your|the)\s+(\w+\s+){0,3}(passwords?|passcode|pin( number)?|otp|one[- ]time (password|code)|cvv|card (number|details)|banking login|login (details|credentials)|(recovery|seed) phrase)\b/gi,
    ],
  },
  {
    id: 'confirm-secrets', category: 'login', weight: 2, soft: true, negatable: true,
    reason: 'It asks you to enter a password or bank details.',
    patterns: [
      /\b(confirm|verify|validate|key in)\s+your\s+(\w+\s+){0,2}(password|passcode|pin|otp|nric)\b/gi,
      /\b(send|provide|submit|confirm|verify|reply with)\s+((us|me|with)\s+)?your\s+(\w+\s+){0,2}bank(ing)? (details|account( number)?|information)\b/gi,
    ],
  },
  {
    id: 'password-expiry', category: 'login', weight: 2, soft: true, negatable: true,
    reason: 'It says your password is running out, a common excuse to send you to a fake login page.',
    patterns: [/\bpassword\b[^.!?\n]{0,30}\b(expires?|expired|expiring|will expire)\b/gi, /\bkeep (your |the )?(current|same|existing) password\b/gi],
  },
  {
    id: 'account-threat', category: 'login', weight: 2, soft: true, negatable: true,
    reason: 'It threatens that you will lose an account, a service or a parcel. Fear makes people act before checking.',
    patterns: [
      /\b(account|access|card|mailbox|profile|membership|parcel|package)\b[^.!?\n]{0,60}\b(suspended|suspension|locked|restricted|limited|disabled|deactivated|terminated|blocked|on hold|be (closed|deleted)|returned to (the )?sender)\b/gi,
      /\b(suspend|lock|restrict|disable|deactivate|terminate|block)\b[^.!?\n]{0,30}\byour (account|access|card|mailbox)\b/gi,
    ],
  },
  {
    id: 'verify-account', category: 'login', weight: 1, soft: true, negatable: true,
    reason: 'It asks you to confirm or update account details.',
    patterns: [/\b(verify|confirm|validate|update|restore|unlock)\s+(your|the)\s+(\w+\s+)?(account|identity|billing|payment|information|details|mailbox|card)\b/gi],
  },
  {
    id: 'urgency', category: 'login', weight: 1, soft: true,
    reason: 'It rushes you with a short deadline.',
    patterns: [/\b(within|in) (the next )?(\d{1,2}|twenty[- ]four|forty[- ]eight) ?(hours?|hrs?|minutes?)\b/gi, /\b(immediate (action|attention)|act (now|immediately|fast)|respond immediately|final (notice|warning)|urgent(ly)?|expires? (today|tonight))\b/gi],
  },
  {
    id: 'generic-greeting', category: 'login', weight: 1, soft: true,
    reason: 'It does not use your name.',
    patterns: [/\b(dear|hello|attention:?)\s+(valued\s+)?(customer|client|user|member|account (holder|owner)|sir\s?(\/|or)\s?madam|beneficiary|friend)\b/gi],
  },
  {
    id: 'delivery-fee', category: 'payment', weight: 2,
    reason: 'It asks for a small fee before you can receive something. The real aim is often your card details.',
    patterns: [/\b(pay|payment of|settle|pending|outstanding|unpaid)\b[^.!?\n]{0,50}\b(re-?delivery|customs|clearance|release|processing|activation|shipping) (fees?|charges?|duty)\b/gi],
  },
  {
    id: 'gift-cards', category: 'payment', weight: 5,
    reason: 'It asks you to buy gift cards and send the codes. No real boss, company or agency takes payment this way.',
    patterns: [/\b(buy|purchase|pick up|need)\b[^.!?\n]{0,60}\bgift ?cards?\b/gi],
    also: [/\b(send|text|share|email|forward)\s+(me|us)\b[^.!?\n]{0,60}\b(codes?|photos?|pictures?|pins?)\b|\b(codes?|photos?|pictures?)\b[^.!?\n]{0,20}\bto (me|us)\b|\bscratch (them|the|off)\b/i],
  },
  {
    id: 'changed-bank-details', category: 'payment', weight: 3, negatable: true,
    reason: 'It says bank details for a payment have changed. Call the person on a number you already have before you pay.',
    patterns: [
      /\b(new|updated|changed)\b[^.!?\n]{0,20}\b(bank|banking|remittance|beneficiary) (details|information|instructions)\b/gi,
      /\b(bank|banking|remittance|beneficiary) (details|account|information|instructions)\b[^.!?\n]{0,30}\b(has|have) (been )?(changed|updated)\b/gi,
    ],
  },
  {
    id: 'secret-request', category: 'impersonation', weight: 2,
    reason: 'It asks you to keep the request quiet, which stops you from checking with others.',
    patterns: [/\bkeep (this|it) (strictly )?(confidential|between us|quiet|discreet|a secret)\b/gi, /\b(can'?t|cannot|unable to) (talk|take calls?|speak)( right now| now)?\b[^.!?\n]{0,60}\b(meeting|conference)\b/gi],
  },
  {
    id: 'call-about-charge', category: 'payment', weight: 3,
    reason: 'It reports a charge and wants you to call a number to cancel it. The number usually leads to the scammer.',
    patterns: [/\b(call|dial|phone|contact)\b[^\n!?]{0,60}?\+?\(?\d[\d ().-]{6,}\d/gi],
    // All three together, because banks and hotels also write "call us" in honest emails.
    also: [/\b(renew(al|ed)?|invoice|subscription)\b/i, /\b(cancel|refund|dispute|authori[sz]e)\b/i, /(\$|£|€|\b(usd|sgd|eur|gbp))\s?\d/i],
  },
  {
    id: 'remote-access', category: 'payment', weight: 3, negatable: true,
    reason: 'It asks you to install a program that lets someone else control your computer.',
    patterns: [/\b(install|download|open|run|launch)\b[^.!?\n]{0,40}\b(anydesk|teamviewer|ultraviewer|rustdesk|quick assist|screenconnect)\b/gi],
  },
  {
    id: 'prize', category: 'prize', weight: 3,
    reason: 'It promises a prize or money you did not expect.',
    patterns: [
      /\byou('ve| have)? (just )?won\b[^.!?\n]{0,60}(\$|£|€|\busd\b|\bprize\b|\biphone\b|\blottery\b|\bvoucher\b)/gi,
      /\b(selected|chosen) (as (a|the|our) (lucky )?winner|to receive (a|the|an)\b[^.!?\n]{0,30}(prize|donation|grant|\$))/gi,
      /\blottery (winner|winnings?|prize|board)\b/gi,
      /\b(claim|collect) your (prize|winnings)\b/gi,
      /\bunclaimed (funds?|prize|inheritance|estate)\b/gi,
      /\b(inheritance|next of kin)\b[^!?]{0,100}\b(funds?|million|deceased|estate|usd)\b/gi,
    ],
  },
  {
    id: 'large-transfer', category: 'prize', weight: 3,
    reason: 'It offers to send or share a very large sum of money.',
    patterns: [/\b(transfer|release|share|donate|donation|sum)\b[^!?]{0,60}(\$|£|€|\busd|\beur|\bgbp)\s?\d[\d.,]*\s?(million|m\b|,000,000)/gi],
    also: [/\b(to|with) you\b|\binto your\b|\byour share\b|\byou (will|shall) receive\b/i],
  },
  {
    id: 'guaranteed-profit', category: 'prize', weight: 4, negatable: true,
    reason: 'It promises a certain profit. No real investment can.',
    patterns: [/\bguaranteed (daily |weekly |monthly )?(returns?|profits?|income)\b/gi, /\bdouble your (money|bitcoin|crypto|investment)\b/gi, /\brisk[- ]free (investment|profits?|returns?)\b/gi],
  },
  {
    id: 'blackmail', category: 'blackmail', weight: 5,
    reason: 'It claims to have private recordings or data and demands money.',
    patterns: [
      /\b(i|we)(\s+have|'ve)?\s+(\w+\s+)?(recorded|filmed|hacked|infected)\s+(you|your)\b/gi,
      /\b(i|we)\b[^.!?\n]{0,30}\baccess to your (webcam|camera|device|computer|phone)\b/gi,
      /\b(videos?|footage|recordings?|photos?) of you\b/gi,
      /\b(compromising|intimate) (photos?|videos?|images?|pictures?|footage)\b/gi,
    ],
    also: [/\b(bitcoin|btc|usdt|crypto wallet|wallet address)\b/i, /\b(send|pay|transfer|payment)\b/i],
  },
  {
    id: 'stranded-friend', category: 'impersonation', weight: 3,
    reason: 'It says someone lost their phone or wallet and needs money. Call them on their usual number first.',
    patterns: [/\b(lost|stole|stolen|broke|dropped) my (wallet|phone|passport|purse|bag)\b/gi, /\bthis is my new number\b/gi],
    also: [/\b(transfer|paynow|send|lend|wire)\b[^.!?\n]{0,40}(\$|\bsgd|\busd|\bmoney\b|\bcash\b)/i],
  },
  {
    id: 'easy-job', category: 'job', weight: 3,
    reason: 'It offers high pay for easy work and moves you to a chat app or skips checks on experience.',
    patterns: [/\b(earn|make|income|salary|paid|pay)\b[^!?\n]{0,50}(\$|\busd|\bsgd)\s?\d[\d.,]*[^!?\n]{0,40}(per|a|an|\/|every|each) ?(day|hour|week)\b/gi, /\b(daily|weekly) (pay|salary|income|commission)\b[^!?\n]{0,30}\$?\d+/gi],
    also: [/\b(whatsapp|telegram|simple (online )?tasks?|no experience)\b/i],
  },
  {
    id: 'chat-app', category: 'job', weight: 1,
    reason: 'It moves the conversation to a chat app, away from email protections.',
    patterns: [/\b(message|contact|text|add|reach|chat with)\b[^.!?\n]{0,40}\b(on|via|through) (whatsapp|telegram|wechat|signal)\b/gi],
  },
  {
    id: 'disguised-letters', category: 'impersonation', weight: 3, raw: true,
    reason: 'A word mixes letters from two alphabets, a trick to get past spam filters.',
    // Latin and Cyrillic letters next to each other inside one word.
    patterns: [/[a-z]{1,20}[\u0400-\u04ff]{1,3}[a-z]{1,20}/gi, /(?<![\u0400-\u04ff])[\u0400-\u04ff]{1,3}[a-z]{2,20}/gi],
  },
];
