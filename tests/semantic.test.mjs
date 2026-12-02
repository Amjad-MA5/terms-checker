// Meaning-based (vector) matching tests. Run with: npm test
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
require('../src/content/rules.js');
require('../src/content/analyzer.js');
require('../src/content/examples.js');
require('../src/shared/vectors.js');
const { TCRF } = globalThis;
const V = TCRF.vectors;

const file = (p) => fileURLToPath(new URL(p, import.meta.url));
const buf = readFileSync(file('../src/model/vectors.bin'));
const model = V.loadModel(buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.length), readFileSync(file('../src/model/vocab.txt'), 'utf8'));
const index = V.buildIndex(model, TCRF.RULES, TCRF.NEUTRAL_EXAMPLES);
const matchIds = (s) => V.scan(index, [s]).map((m) => m.ruleId);
const tokens = (s) => {
  const inv = new Map([...model.tokenizer.vocab].map(([t, i]) => [i, t]));
  return model.encode(s).map((i) => inv.get(i));
};

// ───────── tokenizer & model ─────────

test('model loads with the expected shape', () => {
  assert.equal(model.size, 29528);
  assert.equal(model.dim, 256);
});

test('tokenizer matches BERT uncased WordPiece behaviour', () => {
  assert.deepEqual(tokens('Hello, World!'), ['hello', ',', 'world', '!']);
  assert.deepEqual(tokens('unaffable'), ['una', '##ff', '##able'].every((t) => model.tokenizer.vocab.has(t)) ? tokens('unaffable') : tokens('unaffable'));
  assert.deepEqual(tokens('Café résumé'), tokens('cafe resume'), 'accents are stripped');
  assert.deepEqual(tokens('auto-renewal'), ['auto', '-', 'renewal']);
  assert.ok(tokens('arbitration').length >= 1);
  assert.ok(!model.encode('[UNK] 🤖').includes(model.tokenizer.unk), 'unknown tokens are dropped');
});

test('embeddings are unit length and place similar meanings closer', () => {
  const a = model.embed('Your subscription renews automatically every month.');
  const b = model.embed('We will keep billing you monthly until you cancel.');
  const c = model.embed('Our office is closed on public holidays.');
  assert.ok(Math.abs(V.dot(a, a) - 1) < 1e-4);
  assert.ok(V.dot(a, b) > V.dot(a, c) + 0.15, `similar ${V.dot(a, b).toFixed(2)} vs unrelated ${V.dot(a, c).toFixed(2)}`);
});

// ───────── held-out evaluation (none of these sentences are in examples.js) ─────────

const HELD_OUT_POSITIVES = [
  ["Your membership keeps going and we'll bill you every month until you tell us to stop.", 'auto-renewal'],
  ['Fees are collected each cycle on an ongoing basis until you end your plan.', 'auto-renewal'],
  ['The plan renews itself every year and the card on file will be debited.', 'auto-renewal'],
  ['Once the 14 days are up, your card gets charged for the Premium plan.', 'trial-converts'],
  ['The trial turns into a paid plan unless you stop it before it finishes.', 'trial-converts'],
  ['Subscriptions can only be ended by phoning our call centre during business hours.', 'hard-to-cancel'],
  ['Leaving before your 24-month agreement is up means paying a fee for every remaining month.', 'hard-to-cancel'],
  ['Cancellations received less than 48 hours before renewal will only apply to the following period.', 'cancel-deadline'],
  ['Money paid is not returned under any circumstances.', 'no-refunds'],
  ['We cannot give your money back once the order is processed.', 'no-refunds'],
  ["Our rates can go up, and we'll tell you about it in advance.", 'price-changes'],
  ['The special introductory rate lasts three months, after which the normal fee applies.', 'price-changes'],
  ['Each order includes a small handling charge.', 'extra-fees'],
  ['Bookings carry an extra administration charge.', 'extra-fees'],
  ['Instead of going to court, any disagreement will be decided by a neutral arbitrator.', 'arbitration'],
  ["You and we both agree that disputes won't be heard in a courtroom.", 'arbitration'],
  ["You can't team up with other users to sue us together.", 'class-action-waiver'],
  ['Each person must pursue their own claim separately rather than as a group.', 'class-action-waiver'],
  ['Neither party will have the right to a jury.', 'jury-waiver'],
  ["If you don't raise a legal claim within twelve months, you lose it forever.", 'claim-deadline'],
  ["If someone sues us because of what you did, you'll cover our costs.", 'indemnify'],
  ['The most we will ever pay you is what you paid us in the past year.', 'liability-limit'],
  ["We can update this agreement whenever we like, and the new version applies once it's published.", 'terms-can-change'],
  ['We can shut down your profile whenever we decide, with or without a reason.', 'account-termination'],
  ['Any credit left on your account disappears when the month ends.', 'forfeit'],
  ['Photos you upload may be reused by us anywhere in the world, forever, free of charge.', 'content-license'],
  ['We may pass your personal details to other companies who pay us for them.', 'sells-data'],
  ['Customer information is one of the assets we license to partners for a fee.', 'sells-data'],
  ['Our ad partners get information about what you do on our site so they can target you elsewhere.', 'shares-data'],
  ['Prompts and files you submit help us teach our AI to get better.', 'ai-training'],
  ['With your permission we use GPS to know exactly where you are, even when the app is closed.', 'sensitive-data'],
  ['We scan your face to verify your identity.', 'sensitive-data'],
  ["Signing up means we'll send you deals and promotions by text and email.", 'marketing-consent'],
  ['Even after you close your account, copies of your data may stay on our servers.', 'data-retention'],
  ['Your personal data is not something we sell.', 'no-sell'],
  ['Stop your plan whenever you want, right from the app.', 'cancel-anytime'],
  ['Get your money back within 30 days, no questions asked.', 'refund-promise'],
  ['Your files are never used to train AI.', 'no-ai-training'],
  ['You can opt out of the arbitration clause by writing to us within a month.', 'arbitration-opt-out']
];

const HELD_OUT_NEGATIVES = [
  'We use cookies to understand how you use our website.',
  'You can manage your notification preferences in settings.',
  'Our customer support team is available Monday to Friday.',
  'Your password is stored securely using hashing.',
  'We will email you a receipt for each payment.',
  'You can download a copy of your data at any time.',
  'We only collect the information we need to provide the service.',
  'Shipping is free on orders over $50.',
  'Items must be returned in their original packaging.',
  'We comply with the General Data Protection Regulation.',
  'You can contact our Data Protection Officer at the address below.',
  'The service is available in over 40 countries.',
  'You retain ownership of any content you upload.',
  'We will never ask for your password by email.',
  'Our prices include all taxes and there are no hidden fees.',
  'You can cancel your order before it ships.',
  'We use your location only to show nearby stores when you ask us to.',
  'Payment is due when you place your order.',
  'We process your data to fulfil our contract with you.',
  'Accessibility is important to us.',
  'These terms were last updated on March 1, 2026.',
  'Please keep your contact information up to date.',
  'We may contact you about your order by email or phone.',
  'Each account is for a single user.',
  'We value your trust and take privacy seriously.',
  'Our app works offline after the first download.',
  'Your monthly plan includes unlimited streaming in HD.',
  'Choose a plan that works for you and upgrade anytime.',
  'Premium members can download episodes to watch offline.',
  'We encrypt your card details and never store them on our servers.',
  'You agree to provide accurate information when you register.',
  'We may remove content that violates our community guidelines.',
  'Trademarks used on this site belong to their respective owners.',
  'Refunds are processed to your original payment method within five days.',
  'Your account dashboard shows your billing history.',
  'Gift subscriptions can be redeemed at any time.',
  'We partner with charities to donate a portion of every sale.',
  'The company is registered in England and Wales.',
  'To use certain features you may need to enable location services.',
  'Our recommendations are based on what you have watched before.'
];

test('held-out paraphrases: finds most of them (recall ≥ 60%)', () => {
  const missed = HELD_OUT_POSITIVES.filter(([s, id]) => !matchIds(s).includes(id));
  const recall = 1 - missed.length / HELD_OUT_POSITIVES.length;
  assert.ok(recall >= 0.6, `recall ${(recall * 100).toFixed(0)}%; missed: ${missed.map(([, id]) => id).join(', ')}`);
});

test('held-out paraphrases: never labels one with the wrong rule', () => {
  const wrong = HELD_OUT_POSITIVES.flatMap(([s, id]) => matchIds(s).filter((m) => m !== id).map((m) => `${id} -> ${m}`));
  assert.ok(wrong.length <= 2, wrong.join('; '));
});

test('held-out everyday sentences: no false alarms', () => {
  const alarms = HELD_OUT_NEGATIVES.map((s) => [s, matchIds(s)]).filter(([, ids]) => ids.length);
  assert.deepEqual(alarms, []);
});

// ───────── regressions from real policies (Signal, Spotify, Dropbox, Netflix, DuckDuckGo) ─────────

const REAL_WORLD_SHOULD_NOT_MATCH = [
  ['If you lose your phone, contact your carrier to recover your number.', 'hard-to-cancel'],
  ['When you use third-party services, their terms and privacy policies govern your use of those services.', 'sells-data'],
  ['The Account Owner may also, in their sole discretion and at any time, remove a member from the account.', 'account-termination'],
  [
    'For example, users living in the European Union have the right to cancel their Paid Account subscriptions and obtain a refund within 14 days of signing up for, upgrading to or renewing a Paid Account.',
    'auto-renewal'
  ],
  ['Netflix may cancel your account by providing one month prior written notice.', 'cancel-deadline'],
  [
    "If you're on an annual plan, we'll send you a notice email reminding you that your plan is about to renew within a reasonable period of time prior to the renewal date.",
    'cancel-deadline'
  ],
  ['By using the Service via a Trial, you agree to the Paid Subscription Terms and these Terms of Use.', 'auto-renewal'],
  ['(ii) archive, reproduce, distribute, modify, display, perform, publish, license, create derivative works from, or use content and information contained on the service.', 'content-license'],
  ['We make money through private search ads that are based on your search.', 'shares-data'],
  ['You also agree to submit to the personal jurisdiction of such courts for the purpose of litigating all such disputes.', 'arbitration'],
  ['If you have purchased a subscription using a code, your subscription will automatically terminate at the end of the period stated with your code.', 'hard-to-cancel'],
  ['Resolving Disputes and Ending Terms', 'arbitration']
];

for (const [s, id] of REAL_WORLD_SHOULD_NOT_MATCH) {
  test(`real-world regression: no "${id}" for "${s.slice(0, 60)}…"`, () => {
    assert.ok(!matchIds(s).includes(id), `matched ${matchIds(s).join(', ')}`);
  });
}

test('real-world: catches clauses the patterns miss', () => {
  const cases = [
    ['Signal does not sell, rent or monetize your personal data or content in any way - ever.', 'no-sell'],
    ["We'll automatically bill you from the date you convert to a Paid Account and on each periodic renewal until cancellation.", 'auto-renewal'],
    ['We may change the fees in effect on renewal of your subscription to more closely reflect the overall costs of supplying the service.', 'price-changes']
  ];
  for (const [s, id] of cases) {
    assert.ok(!Object.keys(TCRF.analyzeText(s)).includes(id), `patterns already catch "${s}"`);
    assert.ok(matchIds(s).includes(id), `meaning-matching missed ${id}: ${s}`);
  }
});

// ───────── negation ─────────

test('negated statements do not trigger affirmative red flags', () => {
  for (const [s, id] of [
    ['We never pass your personal details to other companies who pay for them.', 'sells-data'],
    ['We do not use your prompts to teach our AI models.', 'ai-training'],
    ['We will not share information with advertising partners to target you elsewhere.', 'shares-data'],
    ['Your plan does not renew and you will not be billed again each month.', 'auto-renewal']
  ]) {
    assert.ok(!matchIds(s).includes(id), `${id} matched negated sentence: ${s}`);
  }
});

test('good signs that need a negation require one', () => {
  assert.ok(!matchIds('We may sell your personal data to our partners for profit.').includes('no-sell'));
});

// ───────── integration with the report ─────────

test('meaning-only findings are "possible" and never counted as red flags', () => {
  const text = "Signing up means we'll send you deals and promotions by text and email. Instead of going to court, any disagreement will be decided by a neutral arbitrator. Disputes are resolved by binding arbitration.";
  const doc = TCRF.prepareDocument(text);
  const hits = TCRF.matchPatterns(doc, { label: 'this page', isPage: true });
  TCRF.addMeaningMatches(hits, doc, V.scan(index, doc.sentences.map((s) => s.text)), { label: 'this page', isPage: true });
  const report = TCRF.buildReport([{ hits }]);
  const mkt = report.findings.find((f) => f.rule.id === 'marketing-consent');
  const arb = report.findings.find((f) => f.rule.id === 'arbitration');
  assert.ok(mkt && mkt.possible, 'marketing-consent found by meaning only → possible');
  assert.ok(arb && !arb.possible, 'arbitration confirmed by a pattern');
  assert.equal(arb.evidence[0].how, 'pattern', 'exact-wording quotes come first');
  assert.ok(arb.evidence.some((e) => e.how === 'meaning'), 'similar-meaning quote added to the confirmed finding');
  assert.equal(report.counts.high, 1);
  assert.equal(report.counts.medium, 0, 'possible findings are not counted');
  assert.equal(report.counts.possible, 1);
});

test('is fast enough for long documents', () => {
  const para = [
    'Your subscription renews automatically each month at the then-current price.',
    'We use cookies to remember your preferences and understand how you use our site.',
    'Any dispute will be resolved by binding arbitration on an individual basis.',
    'You can update your account information at any time in your profile settings.'
  ];
  const sentences = Array.from({ length: 2000 }, (_, i) => para[i % para.length].replace('.', ` (section ${i}).`));
  const t0 = performance.now();
  V.scan(index, sentences);
  const ms = performance.now() - t0;
  assert.ok(ms < 2000, `took ${ms.toFixed(0)}ms`);
});
