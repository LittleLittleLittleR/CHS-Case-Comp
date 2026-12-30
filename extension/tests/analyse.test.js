/** Tests for the check itself. Run with: npm test (needs only Node 20 or newer). */
const test = require('node:test');
const assert = require('node:assert/strict');

require('../src/domains.js');
require('../src/rules.js');
require('../src/analyse.js');
const samples = require('./samples.js');

const { analyse, findImitation, ownerDomain, parseLink, shownHost } = globalThis.ScamCheck;

for (const { title, level, category = null, ...email } of samples) {
  test(`${level}: ${title}`, () => {
    const result = analyse(email);
    const detail = JSON.stringify(result.findings.map((f) => [f.id, f.weight]));
    assert.equal(result.level, level, detail);
    assert.equal(result.category, category, detail);
  });
}

test('every place points at the words that caused it', () => {
  const body = 'Hello.\nPlease send us your password today.';
  const { findings } = analyse({ body });
  const { start, end } = findings.find((f) => f.id === 'asks-for-secrets').places[0];
  assert.equal(body.slice(start, end), 'send us your password');
});

test('ordinary wording alone never says "likely a scam"', () => {
  const body = 'Dear customer, final notice: your account will be suspended within 24 hours. Verify your account.';
  const result = analyse({ sender: { email: 'billing@someshop.example' }, subject: 'Urgent', body });
  assert.equal(result.level, 'careful');
});

test('many links of one kind count once', () => {
  const links = Array.from({ length: 30 }, (_, i) => ({ text: 'Go', href: `https://bit.ly/${i}` }));
  assert.equal(analyse({ links }).score, 1);
});

test('finds addresses that imitate a brand', () => {
  for (const host of ['paypa1.com', 'paypal-login.com', 'paypal.com.check.example', 'arnazon.com', 'micros0ft-support.net', 'netfilx.com', 'dbs-verify.com', 'apple-id.support', 'singpassverify.com', 'appleid-login.com']) {
    assert.ok(findImitation(host)?.strong, host);
  }
});

test('leaves real and unrelated addresses alone', () => {
  for (const host of ['www.paypal.com', 'accounts.google.com', 'amazon.co.uk', 'm.facebook.com', 'apple-pie.com', 'grab-a-coffee.com', 'pineapple.com', 'paypay.ne.jp', 'signpost.com', 'learning.edu.sg', 'dbsomething.org', 'google.co.jp', 'amazon.com.be', '10.0.0.1']) {
    assert.ok(!findImitation(host)?.strong, host);
  }
});

test('reads addresses correctly', () => {
  assert.equal(ownerDomain('a.b.shop.com.sg'), 'shop.com.sg');
  assert.equal(ownerDomain('me.github.io'), 'me.github.io');
  assert.equal(shownHost(' https://www.dbs.com/login?x=1 '), 'www.dbs.com');
  assert.equal(shownHost('Click here'), null);
  assert.equal(parseLink('mailto:a@b.com'), null);
  assert.equal(parseLink('not a link'), null);
  assert.equal(parseLink('https://nam.safelinks.protection.outlook.com/?url=https%3A%2F%2Fevil.example%2F').hostname, 'evil.example');
});

test('a hidden host behind an @ sign is caught', () => {
  assert.equal(analyse({ links: [{ text: 'Log in', href: 'https://paypal.com@evil.example/' }] }).level, 'likely');
});

test('a very long email is still checked quickly', () => {
  for (const chunk of ['call 1 ', 'your account ', 'a'.repeat(50), 'send buy earn $1 ', 'paid $1,', '+1 (', 'а', 'aа']) {
    const started = performance.now();
    analyse({ body: chunk.repeat(60000 / chunk.length), sender: { email: 'a@b.example' } });
    const took = performance.now() - started;
    assert.ok(took < 500, `"${chunk}" took ${took} ms`);
  }
});
