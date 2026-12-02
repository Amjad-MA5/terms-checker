/*
 * Example sentences for meaning-based (vector) matching. See src/shared/vectors.js.
 *
 * For each rule:
 *   examples   varied paraphrases of the clause. A sentence matches when its meaning is close to one.
 *   semantic   { threshold?, guard?, require?, rivals? }
 *     guard:false       the red flag is usually worded negatively ("you may NOT join a class action"),
 *                       so a negation in the sentence must not cancel the match
 *     require           a RegExp the sentence must contain (e.g. a negation for "doesn't sell your data")
 *     rivals            rule ids that compete for the same sentence; the closer one wins
 *                       (e.g. "Hard to cancel" vs "Cancel anytime")
 *
 * NEUTRAL_EXAMPLES are ordinary sentences that should match nothing. A sentence must be closer to a
 * rule's example than to every neutral one, which keeps everyday boilerplate from being flagged.
 *
 * Tips for editing: write examples the way real terms are worded, vary the vocabulary, and add a test
 * case in tests/semantic.test.mjs for anything new.
 */
(function (root) {
  'use strict';
  const TCRF = root.TCRF || (root.TCRF = {});

  const NEG = /\b(?:not|never|no|none|neither|nor|without|cannot)\b|n't\b/i;

  const EXAMPLES = {
    // ── Money ──
    'auto-renewal': {
      examples: [
        'Your subscription will automatically renew at the end of each billing period.',
        'We will keep charging your payment method every month until you cancel.',
        'Your plan continues and you will be billed each year unless you turn it off.',
        'The membership rolls over into a new term and your card is charged again.',
        'Billing recurs monthly and continues until you end the subscription.',
        'Your account will be charged the subscription fee at the start of every renewal period.',
        'Unless you cancel, the service extends for successive periods and we charge you for each one.',
        'Payments will be taken from your card on a recurring basis.',
        'Your card on file will be debited automatically each month.',
        'The subscription keeps renewing and billing you until you switch it off.'
      ],
      semantic: { rivals: ['cancel-anytime'] }
    },
    'trial-converts': {
      examples: [
        'When your free trial ends, you will automatically be charged for a paid subscription.',
        'After the trial period, your card will be billed the monthly fee unless you cancel.',
        'Your free trial converts into a paid membership at the end of the trial.',
        'We will start charging you once the trial period is over.',
        'At the end of the introductory period the regular price will be charged to your card.',
        'If you do not cancel before the trial expires, you will be billed automatically.',
        'Your payment method will be charged automatically on the day the free trial finishes.'
      ]
    },
    'hard-to-cancel': {
      examples: [
        'To cancel your subscription you must call our customer service team.',
        'Cancellation requests must be sent to us in writing by post.',
        'An early termination fee applies if you cancel before the end of your contract.',
        'You cannot cancel online and must contact us by phone to end your plan.',
        'If you end the plan early, you must still pay the remaining months of the commitment.',
        'Cancelling before the minimum term ends will incur a penalty charge.',
        'This plan requires a twelve month minimum commitment.',
        'You can only cancel by speaking to an agent on the phone.',
        'Ending the contract early costs you the fees for the rest of the term.'
      ],
      semantic: { guard: false, rivals: ['cancel-anytime'] }
    },
    'cancel-deadline': {
      examples: [
        'You must cancel at least 24 hours before the end of the current period to avoid being charged.',
        'To avoid renewal charges, turn off automatic renewal no later than seven days before your billing date.',
        'Your cancellation must reach us before the renewal date or you will be charged for the next term.',
        'Notice of cancellation must be given thirty days before the renewal.'
      ],
      semantic: { guard: false }
    },
    'no-refunds': {
      examples: [
        'All payments are non-refundable.',
        'We do not offer refunds for any reason.',
        'No refunds will be given for partially used periods.',
        'Once paid, fees cannot be returned to you.',
        'You will not receive a refund if you cancel during a billing period.',
        'All sales are final and cannot be refunded.',
        'We will not return any money already paid.',
        'Payments are final and we do not give money back.'
      ],
      semantic: { require: /\b(?:no|not|non|never|cannot|final|without|forfeit\w*)\b|n't\b|non-?refundable/i, rivals: ['refund-promise'] }
    },
    'price-changes': {
      examples: [
        'We may increase the subscription price at any time.',
        'Prices may change from time to time at our discretion.',
        'After the promotional period, the price will go up to the standard rate.',
        'Your plan will renew at the then-current price, which may be higher.',
        'We reserve the right to adjust our fees without notice.',
        'The discounted rate only applies to your first year.',
        'We can raise the cost of your membership and will let you know by email.',
        'The price you pay may rise in the future.',
        'Our fees can increase at each renewal.'
      ]
    },
    'extra-fees': {
      examples: [
        'A service fee will be added to your order at checkout.',
        'Additional processing charges apply to card payments.',
        'Returned items are subject to a restocking fee.',
        'A convenience charge is applied to each ticket.',
        'Late payments will incur an additional charge.',
        'Booking fees and surcharges are added to the displayed price.',
        'A small booking charge is added to every reservation.',
        'Shipping and handling fees are added at checkout.'
      ]
    },
    forfeit: {
      examples: [
        'Unused credits will expire at the end of the billing period.',
        'Any remaining balance is forfeited when your account is closed.',
        'Points have no cash value and will be lost if you cancel.',
        'Prepaid minutes do not roll over to the next month.'
      ],
      semantic: { guard: false }
    },

    // ── Your rights ──
    arbitration: {
      examples: [
        'Any dispute between you and us will be resolved through binding arbitration rather than in court.',
        'You agree to settle all claims by individual arbitration.',
        'You give up your right to sue us in court.',
        'Disputes will be decided by an arbitrator, not a judge or jury.',
        'You waive any right to have claims heard in a court of law.',
        'All claims must be submitted to final and binding arbitration.',
        'Legal disagreements will be handled by a private arbitrator instead of the courts.'
      ],
      semantic: { guard: false }
    },
    'class-action-waiver': {
      examples: [
        'You may only bring claims against us individually and not as part of a class action.',
        'You waive your right to participate in a class action lawsuit.',
        'You agree not to join with other customers in a group lawsuit against us.',
        'Claims may not be brought as a class, collective or representative action.',
        'No class actions or class arbitrations are permitted.',
        'You cannot sue us together with other people as a group.',
        'Each customer has to bring their own case separately.'
      ],
      semantic: { guard: false }
    },
    'jury-waiver': {
      examples: [
        'You waive your right to a trial by jury.',
        'Both parties give up the right to have a jury decide any dispute.',
        'Any trial will be decided by a judge without a jury.'
      ],
      semantic: { guard: false }
    },
    'claim-deadline': {
      examples: [
        'Any claim must be filed within one year after it arises or it is permanently barred.',
        'You must bring any legal action within six months, otherwise you lose the right to do so.',
        'Claims that are not brought within one year are waived.'
      ],
      semantic: { guard: false }
    },
    indemnify: {
      examples: [
        'You agree to indemnify and hold us harmless from any claims arising from your use of the service.',
        'You will pay our legal costs if your actions lead to a claim against us.',
        'You agree to defend and compensate the company for any losses caused by your conduct.',
        'If a third party takes legal action against us because of your actions, you must pay our costs.',
        'You will reimburse us for any damages and legal fees caused by your use of the service.'
      ]
    },
    'liability-limit': {
      examples: [
        'Our total liability to you will not exceed the amount you paid us in the last twelve months.',
        'In no event will we be liable for any indirect or consequential damages.',
        'Our maximum liability is limited to one hundred dollars.'
      ],
      semantic: { guard: false }
    },
    'terms-can-change': {
      examples: [
        'We may modify these terms at any time without notice.',
        'We can change this agreement whenever we want, and your continued use means you accept the changes.',
        'Updated terms take effect as soon as they are posted on our website.',
        'By continuing to use the service after changes, you agree to the revised terms.'
      ]
    },
    'account-termination': {
      examples: [
        'We may suspend or terminate your account at any time for any reason.',
        'We can close your account without notice and at our sole discretion.',
        'We reserve the right to delete your account and content without warning.',
        'Your access to the service may be revoked at any time without explanation.',
        'We may ban you from the service at any time and for any reason.',
        'Accounts can be shut down at our discretion with or without notice.'
      ]
    },
    'content-license': {
      examples: [
        'You grant us a perpetual, irrevocable, worldwide license to use your content.',
        'By uploading photos, you allow us to copy, modify and distribute them for any purpose without paying you.',
        'We may use anything you post in our advertising without compensation.',
        'You give the company the right to reproduce and publish your submissions forever.'
      ]
    },

    // ── Your data ──
    'sells-data': {
      examples: [
        'We may sell your personal information to third parties.',
        'We share your data with partners in exchange for payment.',
        'Your contact details may be sold to marketing companies.',
        'We may rent or trade our customer lists with other businesses.',
        'We disclose personal information to data brokers for money.',
        'We monetize user data by licensing it to other companies.',
        'We provide your personal information to other companies who pay us for it.',
        'Your details may be passed on to other businesses for commercial gain.'
      ],
      semantic: { rivals: ['no-sell'] }
    },
    'shares-data': {
      examples: [
        'We share your information with advertising partners to show you personalised ads.',
        'Third-party advertisers may collect data about your activity across websites.',
        'We use cookies and tracking pixels for targeted advertising.',
        'Your browsing activity is shared with ad networks to build an interest profile.',
        'We may disclose your information to our affiliates for their own marketing purposes.'
      ]
    },
    'ai-training': {
      examples: [
        'We may use your content to train our artificial intelligence models.',
        'Your conversations may be used to improve our machine learning systems.',
        'Data you upload can be used to develop and train our AI.',
        'We use customer inputs to fine-tune our language models.',
        'Your inputs help us improve and train our AI features.',
        'We may use what you write to teach our models.'
      ],
      semantic: { rivals: ['no-ai-training'] }
    },
    'sensitive-data': {
      examples: [
        'We collect your precise geolocation.',
        'We may collect biometric information such as face scans or fingerprints.',
        'The app accesses your contacts and photos.',
        'We record your mouse movements and keystrokes on our website.',
        'We collect information about your health and medical conditions.',
        'We track you across your devices and apps.',
        'The app uses GPS to track your exact location, including in the background.',
        'We collect voice recordings and images of your face.'
      ]
    },
    'marketing-consent': {
      examples: [
        'By signing up you agree to receive marketing emails and promotional offers.',
        'You consent to receive recurring automated marketing text messages.',
        'We may contact you by phone, including with automated calls, about special offers.',
        'You will be subscribed to our newsletter and partner promotions.'
      ]
    },
    'data-retention': {
      examples: [
        'We may keep your information even after you delete your account.',
        'Your data is retained indefinitely.',
        'We store your personal information for as long as we see fit.',
        'Deleted content may remain in our backups and records.'
      ]
    },

    // ── Good signs ──
    'no-sell': {
      examples: [
        'We do not sell your personal information.',
        'We never sell or rent your data to anyone.',
        'Your information is never sold to third parties.'
      ],
      semantic: { require: NEG, rivals: ['sells-data'] }
    },
    'arbitration-opt-out': {
      examples: [
        'You may opt out of this arbitration agreement by notifying us within 30 days.',
        'You can reject the arbitration provision by sending us written notice.',
        'To opt out of arbitration, email us within thirty days of accepting these terms.'
      ]
    },
    'cancel-anytime': {
      examples: [
        'You can cancel your subscription at any time from your account settings.',
        'Cancel anytime online in just a few clicks.',
        'You are free to end your membership whenever you like.',
        'You can turn off your subscription whenever you choose, online.'
      ],
      semantic: { rivals: ['hard-to-cancel', 'auto-renewal'] }
    },
    'refund-promise': {
      examples: [
        'We offer a full refund within 30 days of purchase.',
        'If you are not satisfied, we will give you your money back.',
        'Our money-back guarantee lets you request a refund for any reason within 60 days.',
        'Request a refund within 30 days and we will return your money.'
      ],
      semantic: { rivals: ['no-refunds'] }
    },
    'no-ai-training': {
      examples: [
        'We do not use your content to train our AI models.',
        'Your data is never used to train machine learning models.',
        'We will not use customer data for model training.'
      ],
      semantic: { require: NEG, rivals: ['ai-training'] }
    }
  };

  for (const [id, cfg] of Object.entries(EXAMPLES)) {
    const rule = TCRF.RULES_BY_ID && TCRF.RULES_BY_ID[id];
    if (rule) Object.assign(rule, cfg);
  }

  /*
   * Topic gates: broad word families a sentence must mention before meaning-matching is even tried
   * (every regex in the list must match). They are deliberately much looser than the patterns in
   * rules.js. Their job is to stop sentences that are merely *about* the same subject, like
   * "If you lose your phone" or "the Paid Subscription Terms", from being flagged.
   * `reject`: wording that looks related but means something else.
   */
  const DATA = /\b(?:data|information|info|details|personal|contact|e-?mail|profile|customer lists?|activity|history)\b/i;
  // Consumer rights ("you have the right to cancel and get a refund within 14 days") look like
  // cancellation/refund clauses but are good news.
  const CONSUMER_RIGHT = /\bright to (?:cancel|withdraw|a refund|obtain a refund|a full refund)|cooling[- ]off|statutory right/i;
  // Powers that belong to the user, not the company ("The Account Owner may, at any time…").
  const USER_SUBJECT = /(?:^|[.;:]\s*|\b(?:the|an|each)\s+)(?:account owner|you|users?|members?|subscribers?|customers?)\s+(?:may|can|could|are (?:able|free|entitled) to|have the right to)\b/i;
  const GATES = {
    'auto-renewal': {
      gate: /auto(?:matic(?:ally)?)?[- ]?(?:renew|bill|charg|debit)|recurr|until (?:you |it is )?(?:cancel|end|stop|turn|tell)|until cancel|(?:each|every|per) (?:month|year|week|period|cycle|billing|term)|ongoing basis|rolls? over|card on file|keep (?:charging|billing)|continue[sd]? (?:to (?:bill|charge)|until)|renews? (?:itself|each|every|automatically)/i,
      reject: CONSUMER_RIGHT
    },
    'trial-converts': { gate: /trial|free for|free (?:period|days?|month|week)|introductory|intro (?:period|offer)|promotional period/i },
    'hard-to-cancel': {
      gate: [
        /cancel|terminat|\bend(?:ing)? (?:the|your|this|a)\b|\bleav|\bquit/i,
        /fee|penalt|charge|\bpay|cost|minimum|commitment|contract|lock-?in|remaining|phon|\bcall|in writing|by (?:mail|post|letter)|in person|agent/i
      ],
      // Plans that simply end on their own are good news, not a cancellation hurdle.
      reject: new RegExp(CONSUMER_RIGHT.source + '|automatically (?:terminate|end|expire|stop)|will (?:terminate|end|expire) at the end of', 'i')
    },
    'cancel-deadline': {
      gate: [/cancel|renew|turn(?:ed)? off|terminat/i, /before|prior|in advance|no later|less than|at least|\d+\s*(?:hours?|days?)/i],
      // "X may cancel your account with notice", reminder emails, and terms-update notices aren't deadlines.
      reject: /\bmay (?:cancel|terminate|suspend|close) your\b|\b(?:send|email|remind|notify)(?:s|ing)? you\b|updated terms|new terms|terms (?:become|take) effect/i
    },
    'no-refunds': {
      gate: /refund|money back|final|reimburs|return(?:ed)? (?:any |the |your )?(?:money|payment|fees?|funds)|give (?:your |any )?money back/i,
      reject: CONSUMER_RIGHT
    },
    'price-changes': {
      gate: [/pric|fee|rate|cost|charge|subscription|membership|plan/i, /chang|increas|rais|go(?:es)? up|higher|adjust|revis|then[- ]current|introductory|promo|discount|special|first (?:year|month)|after|regular|standard|normal/i],
      reject: USER_SUBJECT
    },
    'extra-fees': { gate: /\bfees?\b|charge|surcharge|\bcost/i },
    forfeit: {
      gate: [/credit|balance|point|reward|token|minute|prepaid|gift|unused|remaining|top-?up/i, /expir|forfeit|lost|lose|disappear|roll over|rollover|no (?:cash )?value|void|cancel/i]
    },
    arbitration: {
      gate: /arbitrat|court|judge|jury|lawsuit|\bsue\b|litigat|tribunal/i,
      reject: /\bjurisdiction\b|whether in court or (?:in )?arbitration|small claims/i
    },
    'class-action-waiver': {
      gate: [
        /class|group|collective|representative|consolidat|mass action|individual(?:ly| basis| capacity)|team up|jointly|with other (?:users|customers|people|members|consumers)/i,
        /claim|action|lawsuit|\bsue\b|case|proceeding|arbitrat|dispute/i
      ]
    },
    'jury-waiver': { gate: /jury/i },
    'claim-deadline': {
      gate: [/claim|cause of action|lawsuit|legal action|\bsuit\b|dispute|proceeding/i, /within|year|month|days|barred|time limit|limitation|lose/i],
      reject: /tolled|statute of limitations will/i
    },
    indemnify: {
      gate: /indemnif|harmless|reimburs|compensat|(?:cover|pay) (?:our|any|the|all) (?:legal |)?(?:costs?|loss|losses|damages|fees|expenses)|legal (?:fees|costs)|\bdefend\b/i
    },
    'liability-limit': { gate: /liab|damages|responsib|maximum|exceed|limited to|pay you|compensat/i },
    'terms-can-change': {
      gate: [/terms|agreement|polic|conditions|rules|contract/i, /chang|modif|updat|amend|revis|alter|replace/i]
    },
    'account-termination': {
      gate: [
        /account|access|profile|membership|ban|suspend|terminat|delet|disabl|block|shut|clos|revok|remov/i,
        /any time|anytime|any reason|discretion|without (?:prior )?(?:notice|warning|reason|explanation|cause)|whenever|for any|at will|with or without/i
      ],
      reject: USER_SUBJECT
    },
    'content-license': {
      // Must describe the company getting rights (not, say, a list of things you're not allowed to do).
      gate: [
        /\byou (?:hereby )?(?:grant|give|allow|authori[sz]e|license)|\bwe (?:may|can|will) (?:use|reuse|re-use|copy|reproduce|publish|display|distribute|modify|share)|(?:right|licen[cs]e) to (?:use|copy|reproduce|publish|modify|distribute|display)|by us\b|\bto us\b/i,
        /content|upload|post|photo|video|image|submi|material|review|comment|creat|work|feedback/i
      ]
    },
    'sells-data': {
      gate: [
        /\bsell|\bsold\b|\bsale\b|\brent|\btrade|monetiz|pay(?:s|ing)? us|for (?:a fee|money|payment|value|compensation|consideration|profit)|commercial (?:gain|purposes)|in exchange/i,
        DATA
      ],
      reject: /merger|acquisition|bankruptcy|sale of (?:all|substantially|our|the) (?:or part of )?(?:our |its )?(?:assets|business|company)/i
    },
    'shares-data': {
      gate: [
        /advertis|\bads?\b|ad network|track|pixel|cookie|interest[- ]based|profil|broker|personali[sz]ed|target/i,
        /shar|disclos|pass(?:es|ed)? (?:on|to|along)|transfer|third[- ]part|partners?\b|advertisers|ad networks?|brokers?|affiliates/i
      ]
    },
    'ai-training': {
      gate: [/\bAI\b|artificial intelligence|machine[- ]learning|\bmodels?\b|algorithm|neural|\bLLMs?\b|language model/i, /train|teach|learn|improv|develop|fine-?tun|build/i]
    },
    'sensitive-data': {
      gate: /locat|\bgps\b|geo|biometric|\bface|facial|fingerprint|voice|keystroke|mouse|contacts|address book|health|medical|genetic|camera|microphone|session (?:replay|recording)|across (?:devices|sites|apps|websites)|cross-(?:device|site|app)/i
    },
    'marketing-consent': {
      gate: [/market|promot|offers|deals|newsletter|advertis|text messages?|\bsms\b|\bcalls?\b|autodial/i, /receive|send|contact|subscri|agree|consent|sign(?:ing)? up|opt/i],
      reject: /if you (?:choose|decide|elect|want) to (?:subscribe|sign up|opt in|receive)|if you subscribe|unsubscribe|opt out/i
    },
    'data-retention': {
      gate: [/retain|retention|\bkeep|\bstore|preserv|remain|backup|archive|copies|\bstay/i, /delet|clos|terminat|cancel|after|indefinite|forever|as long as|leave/i]
    },
    'no-sell': { gate: /\bsell|\bsold\b|\bsale\b|\brent|monetiz|\btrade/i },
    'arbitration-opt-out': { gate: [/opt[- ]?out|reject|decline/i, /arbitrat/i] },
    'cancel-anytime': {
      gate: [/cancel|\bstop|\bend\b|turn off|pause|quit/i, /any ?time|whenever|online|easily|click|in the app|settings|your account|no questions/i]
    },
    'refund-promise': { gate: /refund|money back|money-back|guarantee/i },
    'no-ai-training': {
      gate: [/\bAI\b|artificial intelligence|machine[- ]learning|\bmodels?\b|algorithm|neural|\bLLMs?\b|language model/i, /train|teach|learn|improv|develop|fine-?tun/i]
    }
  };
  for (const [id, g] of Object.entries(GATES)) {
    const rule = TCRF.RULES_BY_ID && TCRF.RULES_BY_ID[id];
    if (rule) rule.semantic = { ...(rule.semantic || {}), ...g };
  }

  /** Everyday sentences from websites and policies that should NOT be flagged. */
  TCRF.NEUTRAL_EXAMPLES = [
    'These terms are governed by the laws of the State of California.',
    'Please read these terms carefully before using our services.',
    'If you have any questions about this policy, please contact us.',
    'We use industry-standard security measures to protect your information.',
    'Our services are not intended for children under the age of 13.',
    'You are responsible for keeping your password confidential.',
    'You must be at least 18 years old to create an account.',
    'We will send you service announcements and important account notifications.',
    'We collect your name, email address and payment details when you register.',
    'We use cookies to keep you signed in and remember your preferences.',
    'We use your information to process your orders and provide customer support.',
    'Our website may contain links to third-party websites.',
    'All content on this site is owned by the company and protected by copyright.',
    'You may not use the service for any unlawful purpose.',
    'You agree not to upload viruses or malicious code.',
    'Orders usually ship within two business days.',
    'Taxes are calculated at checkout based on your shipping address.',
    'We accept Visa, Mastercard, American Express and PayPal.',
    'You can update your account information at any time in your profile settings.',
    'You can access, correct or delete your personal information by contacting us.',
    'We will notify you by email if we make material changes to this policy.',
    'This privacy policy explains how we collect and use your information.',
    'We share information with service providers who help us run our business, such as payment processors.',
    'Service providers may only use your information to perform services on our behalf.',
    'We may disclose information if required by law or to respond to legal process.',
    'You can unsubscribe from our emails at any time by clicking the link at the bottom.',
    'We keep your information only as long as necessary to provide the services.',
    'When you delete your account, we delete your personal information within 30 days.',
    'Your payment information is processed securely by our payment provider.',
    'If any provision of these terms is found unenforceable, the remaining provisions stay in effect.',
    'These terms are the entire agreement between you and us.',
    'Our failure to enforce any right does not waive that right.',
    'You may not transfer these terms to anyone else without our written consent.',
    'Your order confirmation will be sent to your email address.',
    'Delivery times are estimates and may vary.',
    'Sign in with your email address and password.',
    'Create an account to save your favourites and check out faster.',
    'Join millions of people who use our app every day.',
    'Download our app for iPhone and Android.',
    'Contact our support team at any time by chat or email.',
    'Nothing in these terms affects your statutory rights as a consumer.',
    'You may bring a claim in your local small claims court.',
    'We will respond to your request within 30 days.',
    'We use analytics to understand how visitors use our website so we can improve it.',
    'You can choose which cookies to accept in your browser settings.',
    'Gift cards can be used for purchases on our website.',
    'Prices are shown in US dollars and include tax where applicable.',
    'Your subscription gives you access to all premium features.',
    'You can switch between plans whenever you like.',
    'Students get half price with a valid school email address.',
    'Our team works hard to give you the best possible experience.',
    'We may update the features of the service to improve it.',
    'Your feedback helps us make the product better.',
    'Passwords must contain at least eight characters.',
    'We protect your data with encryption in transit and at rest.',
        'Approved refunds go back to the card you paid with.',
        'Export your data whenever you like from the privacy page.',
        'Past invoices are available in the billing section of your account.',
        'We may remove posts that break our community rules.',
        'You can change your plan or add more users later.'
  ];
})(globalThis);
