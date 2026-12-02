// Run with: npm test   (Node 18+, no dependencies)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
require('../src/content/rules.js');
require('../src/content/analyzer.js');
const { TCRF } = globalThis;

const ruleIds = (text) => Object.keys(TCRF.analyzeText(text)).sort();
const flags = (text) => ruleIds(text).filter((id) => TCRF.RULES_BY_ID[id].kind !== 'good');

/** [sentence, rule id that MUST be found] */
const SHOULD_FLAG = [
  // auto-renewal
  ['Your subscription will automatically renew each month at the then-current rate.', 'auto-renewal'],
  ['Membership auto-renews annually unless cancelled.', 'auto-renewal'],
  ['Renews at $14.99/month.', 'auto-renewal'],
  ['You will be billed monthly until you cancel.', 'auto-renewal'],
  ['This is a continuous subscription with recurring charges.', 'auto-renewal'],
  ['YOUR MEMBERSHIP WILL CONTINUE AND RENEW AUTOMATICALLY.', 'auto-renewal'],
  // trial
  ['After your 30-day free trial, you will be charged $9.99 per month.', 'trial-converts'],
  ['Your free trial will automatically convert to a paid subscription.', 'trial-converts'],
  ['We will charge your card when your free trial ends.', 'trial-converts'],
  ['Free for 7 days, then $12.99/month.', 'trial-converts'],
  // cancellation
  ['An early termination fee of $50 applies.', 'hard-to-cancel'],
  ['To cancel, you must call our customer service team.', 'hard-to-cancel'],
  ['Cancellation requests must be submitted in writing.', 'hard-to-cancel'],
  ['This plan has a 12-month commitment, billed monthly.', 'hard-to-cancel'],
  ['You must cancel at least 7 days before your renewal date.', 'cancel-deadline'],
  ['Auto-renew may be turned off at least 24 hours before the end of the current period.', 'cancel-deadline'],
  // refunds
  ['All sales are final.', 'no-refunds'],
  ['All sales of clearance items are final.', 'no-refunds'],
  ['Subscription fees are non-refundable.', 'no-refunds'],
  ['We do not provide refunds or credits for partial months.', 'no-refunds'],
  ['You will not be entitled to a refund.', 'no-refunds'],
  // price
  ['We may change our prices at any time without notice.', 'price-changes'],
  ['Prices are subject to change.', 'price-changes'],
  ['Introductory price for the first year, then the regular rate applies.', 'price-changes'],
  // fees
  ['A service fee of 12% is added at checkout.', 'extra-fees'],
  ['A processing fee applies to all card payments.', 'extra-fees'],
  // arbitration & courts
  ['Any dispute will be resolved by binding arbitration.', 'arbitration'],
  ['You agree that disputes shall be resolved through final and binding arbitration administered by JAMS.', 'arbitration'],
  ['PLEASE READ THIS SECTION CAREFULLY. IT CONTAINS AN ARBITRATION AGREEMENT.', 'arbitration'],
  ['You and the Company agree to arbitrate all disputes.', 'arbitration'],
  ['YOU WAIVE ANY RIGHT TO PARTICIPATE IN A CLASS ACTION LAWSUIT OR CLASS-WIDE ARBITRATION.', 'class-action-waiver'],
  ['Claims may be brought only on an individual basis.', 'class-action-waiver'],
  ['You will not be able to bring or participate in a class action.', 'class-action-waiver'],
  ['EACH PARTY WAIVES ITS RIGHT TO A TRIAL BY JURY.', 'jury-waiver'],
  ['Any claim must be filed within one (1) year after it arose or be forever barred.', 'claim-deadline'],
  ['You agree to indemnify and hold harmless the Company from any claims.', 'indemnify'],
  ['In no event shall the Company be liable for indirect damages.', 'liability-limit'],
  ['We may modify these Terms at any time without notice.', 'terms-can-change'],
  ['Your continued use of the Service constitutes acceptance of the updated Terms.', 'terms-can-change'],
  ['We may suspend or terminate your account at any time for any reason.', 'account-termination'],
  ['Unused credits will be forfeited upon cancellation.', 'forfeit'],
  ['You grant us a worldwide, royalty-free, perpetual, irrevocable license to use your content.', 'content-license'],
  // data
  ['We may sell your personal information to third parties.', 'sells-data'],
  ['In the preceding 12 months, we have sold the following categories of personal information.', 'sells-data'],
  ['Your personal information may be sold to our partners.', 'sells-data'],
  ['We share information with advertising partners and data brokers.', 'shares-data'],
  ['We use cookies for targeted advertising.', 'shares-data'],
  ['Do Not Sell or Share My Personal Information', 'shares-data'],
  ['We may use your content to train our AI models.', 'ai-training'],
  ['Customer data may be used for training machine learning models.', 'ai-training'],
  ['We may use your viewing activity and reviews to train our machine learning models.', 'ai-training'],
  ['We collect your precise location when the app is in use.', 'sensitive-data'],
  ['We may collect biometric identifiers such as face geometry.', 'sensitive-data'],
  ['We use session replay tools to record mouse movements.', 'sensitive-data'],
  ['By signing up you agree to receive marketing emails and promotional offers.', 'marketing-consent'],
  ['You consent to receive recurring automated marketing text messages. Msg & data rates may apply.', 'marketing-consent'],
  ['We may retain your data even after you delete your account.', 'data-retention'],
  // good signs
  ['We do not sell your personal information.', 'no-sell'],
  ['We don’t sell your data, ever.', 'no-sell'],
  ['You may opt out of this arbitration agreement within 30 days.', 'arbitration-opt-out'],
  ['You can cancel anytime from your account settings.', 'cancel-anytime'],
  ['We offer a 30-day money-back guarantee.', 'refund-promise'],
  ['We do not use your content to train our AI models.', 'no-ai-training']
];

/** [sentence, rule id that must NOT be found] — negations and look-alikes. */
const SHOULD_NOT_FLAG = [
  ['We do not sell your personal information.', 'sells-data'],
  ['We don’t sell or rent your data.', 'sells-data'],
  ['We have not sold personal information in the past 12 months.', 'sells-data'],
  ['If we are involved in a merger or acquisition, your information may be sold as part of that transaction.', 'sells-data'],
  ['Do Not Sell or Share My Personal Information', 'sells-data'],
  ['We sell shoes, hats and accessories.', 'sells-data'],
  ['This plan does not auto-renew.', 'auto-renewal'],
  ['There is no automatic renewal — you pay once.', 'auto-renewal'],
  ['No cancellation fees, no contracts.', 'hard-to-cancel'],
  ['Cancel without any penalty.', 'hard-to-cancel'],
  ['We will provide refunds within 14 days.', 'no-refunds'],
  ['We offer a full refund within 30 days.', 'no-refunds'],
  ['This agreement is not subject to binding arbitration.', 'arbitration'],
  ['We do not use your content to train our AI models.', 'ai-training'],
  ['Our team trains staff to protect your data using industry models.', 'no-ai-training'],
  ['We do not collect biometric data.', 'sensitive-data'],
  ['We do not share your information with advertisers.', 'shares-data'],
  ['You may terminate your account at any time.', 'account-termination'],
  ['No hidden fees.', 'extra-fees'],
  ['All payments for the final month are due on the 1st.', 'no-refunds'],
  ['We will never send you marketing texts without permission.', 'marketing-consent'],
  ['Welcome back! Sign in to continue.', 'auto-renewal']
];

for (const [text, id] of SHOULD_FLAG) {
  test(`flags ${id}: ${text.slice(0, 70)}`, () => {
    assert.ok(ruleIds(text).includes(id), `expected "${id}", got [${ruleIds(text).join(', ')}]`);
  });
}

for (const [text, id] of SHOULD_NOT_FLAG) {
  test(`does not flag ${id}: ${text.slice(0, 70)}`, () => {
    assert.ok(!ruleIds(text).includes(id), `did not expect "${id}", got [${ruleIds(text).join(', ')}]`);
  });
}

test('ordinary marketing copy produces no red flags', () => {
  const text = `Build beautiful websites in minutes. Drag-and-drop editor, free SSL and 24/7 support.
    Join 2 million creators. Sign up with Google or email. Already have an account? Log in.`;
  assert.deepEqual(flags(text), []);
});

test('splits sentences and keeps highlight offsets aligned with original text', () => {
  const raw = 'Welcome. Your plan “automatically renews” each month. Thanks!';
  const hits = TCRF.analyzeText(raw);
  const ev = hits['auto-renewal'].evidence[0];
  assert.equal(ev.text, 'Your plan “automatically renews” each month.');
  assert.equal(ev.text.slice(ev.start, ev.end), 'automatically renews');
});

test('deduplicates repeated sentences and caps evidence', () => {
  const s = 'Your subscription will automatically renew. ';
  const hits = TCRF.analyzeText(s.repeat(10) + 'Membership auto-renews yearly. Plans auto-renew. Service auto-renews monthly. It auto-renews.');
  assert.equal(hits['auto-renewal'].evidence.length, TCRF.MAX_EVIDENCE);
  assert.equal(hits['auto-renewal'].mentions, 5);
});

test('buildReport ranks by severity, counts levels, and lets red flags suppress conflicting good signs', () => {
  const page = { label: 'this page', isPage: true };
  const terms = { label: 'Terms', url: 'https://example.com/terms' };
  const report = TCRF.buildReport([
    { source: page, hits: TCRF.analyzeText('Prices are subject to change. We do not sell your personal information.') },
    { source: terms, hits: TCRF.analyzeText('Any dispute will be resolved by binding arbitration. We may sell your personal information to partners.') }
  ]);
  assert.equal(report.level, 'high');
  assert.equal(report.findings[0].rule.severity, 'high');
  assert.ok(!report.goods.some((g) => g.rule.id === 'no-sell'), 'no-sell should be suppressed by sells-data');
  assert.equal(report.findings.find((f) => f.rule.id === 'arbitration').evidence[0].source, terms);
  assert.deepEqual(report.counts, { high: 2, medium: 1, low: 0, good: 0, possible: 0 });
});

test('buildReport can hide low-priority notes', () => {
  const hits = TCRF.analyzeText('In no event shall we be liable for anything. Prices are subject to change.');
  assert.equal(TCRF.buildReport([{ hits }], { showLow: true }).counts.low, 1);
  assert.equal(TCRF.buildReport([{ hits }], { showLow: false }).counts.low, 0);
  assert.equal(TCRF.buildReport([{ hits }], { showLow: false }).level, 'medium');
});

test('every rule is complete and every pattern is a RegExp', () => {
  for (const r of TCRF.RULES) {
    assert.ok(r.id && r.icon && r.chip && r.title, `rule ${r.id} missing display fields`);
    if (r.kind !== 'good') assert.ok(['high', 'medium', 'low'].includes(r.severity), `rule ${r.id} bad severity`);
    if (!r.dom) {
      assert.ok(Array.isArray(r.patterns) && r.patterns.length, `rule ${r.id} has no patterns`);
      for (const p of r.patterns) assert.ok((p instanceof RegExp ? p : p.re) instanceof RegExp);
      for (const p of r.patterns) assert.ok(!(p instanceof RegExp ? p : p.re).global, `rule ${r.id} must not use /g`);
    }
  }
});

test('large documents are analysed quickly', () => {
  const para =
    'The Company may update the Services from time to time. Users are responsible for keeping their password secure and for all activity on their account. ';
  const big = para.repeat(4000); // ~600 KB
  const t0 = performance.now();
  TCRF.analyzeText(big);
  const ms = performance.now() - t0;
  assert.ok(ms < 1500, `took ${ms.toFixed(0)}ms`);
});
