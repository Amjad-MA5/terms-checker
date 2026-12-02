/*
 * The red-flag rule book.
 *
 * Each rule is matched sentence-by-sentence against the page text and any linked
 * Terms / Privacy documents. Text is normalised first (curly quotes -> straight,
 * dashes -> "-", whitespace collapsed), so patterns only need straight quotes.
 *
 *   kind        'bad' (default) or 'good'
 *   severity    'high'   – costs you money or legal rights   ("Watch out")
 *               'medium' – worth checking before you agree    ("Heads up")
 *               'low'    – common boilerplate, good to know   ("Good to know")
 *   chip        2–4 word label for the banner
 *   title       one-line plain-English headline
 *   explain     what it means for a normal person
 *   tip         what to do about it (optional)
 *   hint        cheap pre-filter: skip the sentence unless this matches
 *   patterns    RegExp, or { re, ignoreNegation } – first match wins.
 *               If a pattern has a capture group and the /d flag, group 1 is highlighted.
 *   negations   if any matches the sentence, the sentence doesn't count
 *               (e.g. "we do NOT sell your data")
 *   suppressedBy (good rules) hide this good sign if one of these bad rules was found
 */
(function (root) {
  'use strict';
  const TCRF = root.TCRF || (root.TCRF = {});

  /** "not / never / n't" followed by up to `words` words, then one of `verbs`. */
  const negated = (verbs, words = 3) =>
    new RegExp(String.raw`(?:\bnot|\bnever|n't|\bno longer)\s+(?:[\w-]+\s+){0,${words}}?(?:${verbs})\b`, 'i');

  // Bump whenever rules change, so cached results for linked documents are refreshed.
  TCRF.RULES_VERSION = 2;

  TCRF.SEVERITY_RANK = { high: 3, medium: 2, low: 1 };

  TCRF.RULES = [
    // ───────────────────────────── Money ─────────────────────────────
    {
      id: 'auto-renewal',
      severity: 'high',
      icon: '🔁',
      chip: 'Auto-renews',
      title: 'You’ll be charged again automatically',
      explain:
        'This is a subscription that renews by itself. Your card keeps getting charged every period until you cancel, even if you stop using it.',
      tip: 'Before you pay, find out how to cancel. Put a reminder in your calendar a few days before it renews.',
      hint: /renew|recurring|until (?:you )?cancel|negative option|continuous (?:subscription|membership)|will (?:continue to )?(?:be )?(?:charged|billed)/i,
      patterns: [
        /\bauto(?:matic(?:ally)?)?[\s-]?renew(?:s|ed|al|als|ing)?\b/i,
        /\brenew(?:s|ed|al)?\s+automatically\b/i,
        /\brenews?\s+(?:at|for)\s+(?:US|CA|AU)?[$€£]\s?\d/i,
        /\b(?:billed|charged|renews?|continues?)\b.{0,60}\buntil (?:you )?cancel/i,
        /\buntil (?:you |it is |it's )?cancell?ed\b/i,
        /\brecurring (?:billing|charges?|payments?|subscriptions?|fees?|basis|monthly|annual)\b/i,
        /\bcontinuous (?:subscription|membership|service)\b/i,
        /\bnegative option\b/i,
        /\bwill (?:continue to )?(?:be )?(?:charged|billed)\b.{0,60}\b(?:each|every|monthly|annually|yearly|weekly|per (?:month|year|week))\b/i
      ],
      negations: [
        /\b(?:will|does|do|shall|is)\s*(?:not|n't)\s+(?:be\s+)?(?:automatically\s+)?(?:auto-?)?renew/i,
        /\bno (?:automatic|auto-?)\s?renewals?\b/i,
        /\bnot (?:a )?(?:recurring|subscription)\b/i
      ]
    },
    {
      id: 'trial-converts',
      severity: 'high',
      icon: '⏳',
      chip: 'Trial turns paid',
      title: 'Your free trial turns into a paid plan',
      explain:
        'When the trial ends you’ll be charged automatically unless you cancel in time. Lots of people forget and end up paying for months.',
      tip: 'Note the exact day the trial ends and cancel at least a day before if you don’t want to pay.',
      hint: /trial|intro(?:ductory)? period|promotional period|free for/i,
      patterns: [
        /\b(?:after|when|once|at the end of|following)\s+(?:your|the|this|any)\s+(?:\d+[- ]day\s+)?(?:free\s+)?(?:trial|introductory period|promotional period|intro period)\b.{0,140}\b(?:charg|bill|renew|convert|automatically|paid)/i,
        /\b(?:charg|bill)\w*\b.{0,100}\b(?:after|when|once|at the end of)\s+(?:your|the|this)\s+(?:\d+[- ]day\s+)?(?:free\s+)?trial\b/i,
        /\btrial\b.{0,100}\b(?:automatically (?:convert|renew|become|roll|continue|upgrade)|converts? (?:in)?to a paid|then (?:US|CA|AU)?[$€£]|will be (?:charged|billed))/i,
        /\bfree for\b.{0,40}\bthen\s+(?:US|CA|AU)?[$€£]\s?\d/i,
        /\bunless (?:you )?cancel\w*\b.{0,80}\b(?:before|prior to)\b.{0,40}\btrial\b/i
      ]
    },
    {
      id: 'hard-to-cancel',
      severity: 'high',
      icon: '📞',
      chip: 'Hard to cancel',
      title: 'Cancelling could be difficult or cost you',
      explain:
        'There are hoops or penalties for leaving, such as a cancellation fee, a minimum contract, or having to phone or write a letter to cancel.',
      tip: 'Check the exact cancellation steps now, before you pay, and keep proof when you cancel.',
      hint: /cancel|terminat|minimum|commitment|lock-?in|remaining/i,
      patterns: [
        /\b(?:cancellation|early[- ]termination|termination|exit|cancel(?:l?ing)?)\s+(?:fees?|charges?|penalt(?:y|ies))\b/i,
        /\bcancel\w*\b.{0,120}\b(?:by (?:phone|telephone|calling|mail|post|postal mail|certified mail|registered mail|letter|fax)|in writing|written notice|in person)\b/i,
        /\b(?:to cancel|cancel\w*)\b.{0,60}\b(?:must|need to|required to|have to)\s+(?:call|contact|speak|visit|phone|write|mail)\b/i,
        /\bminimum (?:term|commitment|contract|subscription period|period)\b/i,
        /\b(?:annual|yearly|12[- ]month|twelve[- ]month|\d+[- ]month)\s+(?:commitment|contract|lock-?in)\b/i,
        /\bremaining (?:balance|payments|months|monthly payments)\b.{0,80}\b(?:due|owe|charged|payable)/i
      ],
      negations: [
        /\bno\s+(?:cancellation|early[- ]termination|termination|hidden|exit)\s+(?:fees?|charges?|penalt)/i,
        /\bwithout\s+(?:any\s+)?(?:cancellation\s+)?(?:fees?|penalt\w*|charges?)\b/i,
        /\b(?:no|without (?:a|any))\s+(?:minimum|long[- ]term|annual)\s+(?:term|commitment|contract)/i,
        /\bno (?:commitment|contract|lock-?in)s?\b/i
      ]
    },
    {
      id: 'cancel-deadline',
      severity: 'medium',
      icon: '📅',
      chip: 'Cancel-by deadline',
      title: 'There’s a deadline to cancel',
      explain:
        'You have to cancel a set time before the renewal or billing date. Miss it, and you’re charged for another period.',
      tip: 'Set your reminder earlier than the deadline, not on the renewal day itself.',
      hint: /before|prior to|no later than|at least/i,
      patterns: [
        /\b(?:at least|no later than|minimum of|a minimum of)\s+\d+\s+(?:\w+\s+)?(?:days?|hours?)\b.{0,80}\b(?:before|prior to)\b.{0,60}\b(?:renew|billing|next (?:payment|charge|billing)|end of)/i,
        /\bcancel\w*\b.{0,60}\b(?:at least|no later than)\s+\d+\s+(?:\w+\s+)?(?:days?|hours?)\b/i,
        /\b\d+\s+(?:\w+\s+)?(?:days?|hours?)\s+(?:before|prior to)\s+(?:the\s+)?(?:end of|your next|the next|renewal|billing)\b.{0,80}\b(?:cancel|turn(?:ed)? off|charged|renew)/i
      ]
    },
    {
      id: 'no-refunds',
      severity: 'medium',
      icon: '🚫',
      chip: 'No refunds',
      title: 'Payments may not be refundable',
      explain:
        'Once you pay you might not get your money back, even if you cancel early or never use the service.',
      tip: 'Only pay for the period you’re sure you need. Some countries give you a legal cooling-off period anyway.',
      hint: /refund|final|money[- ]back/i,
      patterns: [
        /\bnon[- ]?refundable\b/i,
        /\bno refunds?\b/i,
        /\ball (?:sales|purchases|payments|fees|charges|transactions)\b.{0,40}?\b(?:are|is|shall be|will be|are considered)\s+final\b/i,
        /\b(?:final sale|sales? (?:are|is) final)\b/i,
        /\b(?:not|no)\s+(?:be\s+)?(?:entitled|eligible)\s+(?:to|for)\s+(?:a\s+|any\s+)?(?:\w+\s+)?refund/i,
        /\b(?:(?:do|does|will|shall|can|may)\s*(?:not|n't)|cannot)\s+(?:\w+\s+){0,2}?(?:issue|provide|give|offer|grant|make)\s+(?:\w+\s+){0,2}?refunds?\b/i,
        /\brefunds?\s+(?:will|shall|are|is)\s*(?:not|n't)\s+(?:be\s+)?(?:issued|provided|given|available|granted|offered|possible)/i,
        /\bwithout (?:a |any )?refund\b/i,
        /\b(?:no|not)\s+(?:partial|prorated|pro[- ]rated|pro rata)\s+(?:refunds?|credits?)\b/i,
        /\b(?:not|never)\s+(?:be\s+)?refund(?:ed|able)\b/i
      ],
      negations: [/\b(?:full|100%|complete)\s+refund\b/i, /\bmoney[- ]back guarantee\b/i]
    },
    {
      id: 'price-changes',
      severity: 'medium',
      icon: '📈',
      chip: 'Price can go up',
      title: 'The price can go up later',
      explain:
        'The price you see today may not last. It can rise after an introductory period, or whenever the company decides, often with little notice.',
      tip: 'Look for the full regular price, not just the intro offer.',
      hint: /pric|fee|rate|then[- ]current|introductory|promotional|first (?:month|year)/i,
      patterns: [
        /\b(?:change|modify|increase|adjust|revise|raise)\w*\b.{0,60}\b(?:prices?|pricing|fees?|rates?|charges)\b.{0,80}\b(?:at any time|from time to time|without (?:prior |advance )?notice|(?:in|at) (?:our|its) (?:sole )?discretion)/i,
        /\b(?:at any time|from time to time)\b.{0,40}\b(?:change|modify|increase|adjust|revise|raise)\w*\b.{0,40}\b(?:prices?|pricing|fees?|rates?)\b/i,
        /\b(?:prices?|pricing|fees?|rates?)\b.{0,30}\b(?:are |is |may be |remain )?subject to change\b/i,
        /\bthen[- ]current (?:price|rate|fee|pricing|list price|subscription fee)s?\b/i,
        /\b(?:introductory|promotional|promo|intro|discounted|special)\s+(?:price|rate|pricing|offer|period)\b.{0,140}\b(?:then|thereafter|after(?:wards)?|ends?|expires?|regular|standard|full price|increase)/i,
        /\b(?:regular|standard|full)\s+(?:price|rate)\b.{0,40}\b(?:thereafter|after(?:wards)?|applies|will apply)\b/i,
        /\bfirst (?:month|year|\d+ months?)\b.{0,60}\bthen\s+(?:US|CA|AU)?[$€£]\s?\d/i
      ]
    },
    {
      id: 'extra-fees',
      severity: 'medium',
      icon: '🧾',
      chip: 'Extra fees',
      title: 'There may be extra fees',
      explain:
        'On top of the headline price, extra charges can apply, such as service, processing, booking or restocking fees.',
      tip: 'Check the final total on the last screen before you pay.',
      hint: /fee|surcharge/i,
      patterns: [
        /\b(?:service|processing|convenience|booking|resort|handling|restocking|administrati(?:ve|on)|admin|activation|set-?up|facility|platform|reinstatement|re-?activation|overage)\s+(?:fees?|charges?)\b/i,
        /\bsurcharges?\b/i
      ],
      negations: [
        /\bno\s+(?:hidden\s+|extra\s+|additional\s+)?(?:\w+\s+)?(?:fees?|charges?|surcharges?)\b/i,
        /\bwithout (?:any )?(?:\w+ )?(?:fees?|charges?)\b/i,
        /\bfree of charge\b/i,
        /\b(?:fees?|charges?)\s+(?:are\s+|is\s+)?waived\b/i
      ]
    },

    // ───────────────────────────── Your rights ─────────────────────────────
    {
      id: 'arbitration',
      severity: 'high',
      icon: '⚖️',
      chip: 'No court (arbitration)',
      title: 'You give up your right to go to court',
      explain:
        'If you have a dispute, it goes to private “binding arbitration” instead of a judge or jury. Arbitration is usually confidential, very hard to appeal, and tends to favour the company.',
      tip: 'Many terms let you opt out within about 30 days of signing up, usually by sending an email or letter. Search the terms for “opt out”.',
      hint: /arbitra|go to court|JAMS/i,
      patterns: [
        /\b(?:binding|mandatory|compulsory|individual|final and binding|confidential)\s+arbitration\b/i,
        /\barbitration (?:agreement|clause|provision)\b/i,
        /\bagree\w*\b.{0,80}\b(?:to arbitrate|by arbitration|to arbitration|through arbitration|in arbitration)\b/i,
        /\bresolved?\b.{0,40}\b(?:through|by|in|via)\s+(?:final\s+(?:and\s+)?)?(?:binding\s+)?arbitration\b/i,
        /\bsubmit(?:ted)?\s+to\s+(?:final\s+(?:and\s+)?)?(?:binding\s+)?arbitration\b/i,
        /\b(?:American Arbitration Association|JAMS|National Arbitration and Mediation)\b/,
        /\bgiv(?:e|ing) up\b.{0,40}\bright to (?:go to court|sue|a trial|bring (?:a )?(?:claim|lawsuit)s? in court)/i,
        /\bwaive\w*\b.{0,60}\bright to (?:go to court|sue|have (?:a|your) (?:dispute|claim)s? (?:heard|resolved) (?:by|in) (?:a )?(?:judge|court))/i
      ],
      negations: [/\bnot\s+(?:be\s+)?subject\s+to\s+(?:binding\s+)?arbitration\b/i, /\bno arbitration\b/i]
    },
    {
      id: 'class-action-waiver',
      severity: 'high',
      icon: '👥',
      chip: 'No group lawsuits',
      title: 'You can’t join a class action',
      explain:
        'Even if the company wrongs thousands of customers the same way, you’d have to fight it on your own. Small claims are rarely worth pursuing alone, which is the point.',
      tip: null,
      hint: /class|collective|representative|individual (?:basis|capacity)/i,
      patterns: [
        /\bclass[- ]action waiver\b/i,
        /\bwaiv\w*\b.{0,120}\b(?:class|collective|representative)[- ](?:action|wide|arbitration|proceeding|lawsuit|claim)s?\b/i,
        /\b(?:class|collective|representative)[- ](?:action|wide|arbitration|proceeding|lawsuit)s?\b.{0,80}\b(?:waive\w*|not (?:be )?(?:permitted|allowed|available)|prohibited|may not|will not|shall not)\b/i,
        /\b(?:not|never|no)\b.{0,40}\b(?:bring|participate|join|serve|proceed|act|pursue)\w*\b.{0,80}\b(?:class|collective|representative)[- ]?(?:action|proceeding|basis|arbitration|lawsuit|member|capacity)/i,
        /\b(?:only|solely|exclusively)\s+(?:on|in)\s+an?\s+individual\s+(?:basis|capacity)\b/i,
        /\bin (?:your|their|its) individual capacity,? and not as a (?:plaintiff|class member)/i,
        /\bno class (?:actions?|arbitrations?|proceedings?)\b/i
      ]
    },
    {
      id: 'jury-waiver',
      severity: 'medium',
      icon: '🏛️',
      chip: 'No jury trial',
      title: 'You give up a jury trial',
      explain: 'If a dispute does reach court, a judge alone decides it instead of a jury of ordinary people.',
      tip: null,
      hint: /jury/i,
      patterns: [
        /\bwaiv\w*\b.{0,100}\b(?:trial by jury|jury trial)/i,
        /\b(?:trial by jury|jury trial)\b.{0,60}\bwaive/i,
        /\bjury (?:trial )?waiver\b/i,
        /\bno right to (?:a )?(?:trial by )?jury\b/i
      ]
    },
    {
      id: 'claim-deadline',
      severity: 'medium',
      icon: '⏱️',
      chip: 'Short time to complain',
      title: 'You have limited time to bring a claim',
      explain:
        'Any legal claim must be raised within a short window (often one year). After that you lose the right, even if the law would normally give you longer.',
      tip: null,
      hint: /within|barred/i,
      patterns: [
        /\b(?:claims?|causes? of action|actions?|disputes?|proceedings?)\b.{0,160}\b(?:must be|shall be|is|are|be)\s+(?:filed|brought|commenced|initiated|asserted)\b.{0,40}\bwithin\s+(?:one|1|two|2|three|3|six|6|ninety|90|thirty|30|sixty|60|180|one hundred eighty)\b(?:\s*\(\d+\))?\s+(?:years?|months?|days?)/i,
        /\bwithin\s+(?:one|1)\s*(?:\(1\)\s*)?year\b.{0,160}\b(?:forever barred|permanently barred|barred|waived)/i,
        /\b(?:forever|permanently)\s+barred\b/i
      ]
    },
    {
      id: 'indemnify',
      severity: 'low',
      icon: '💼',
      chip: 'You cover their costs',
      title: 'You may have to pay their legal costs',
      explain:
        'If something you do on the service leads to a legal claim against the company, you agree to cover their costs and damages.',
      tip: null,
      hint: /indemnif|harmless/i,
      patterns: [
        /\byou\b.{0,60}\b(?:indemnify|hold (?:us|the company|\w+) harmless)\b/i,
        /\b(?:indemnify|defend),?\s+(?:and\s+)?hold harmless\b/i
      ]
    },
    {
      id: 'liability-limit',
      severity: 'low',
      icon: '🧯',
      chip: 'Caps what they owe you',
      title: 'What they owe you is capped',
      explain:
        'If something goes wrong because of them, the most you can get back is limited, often to what you paid or a small fixed amount.',
      tip: null,
      hint: /liab/i,
      patterns: [
        /\b(?:total|aggregate|maximum|entire|cumulative)\s+liability\b.{0,200}\b(?:not|never)\s+exceed\b/i,
        /\bliability\b.{0,120}\b(?:limited to|shall not exceed|will not exceed|capped at)\b/i,
        /\bin no event\b.{0,140}\bliable\b/i
      ]
    },
    {
      id: 'terms-can-change',
      severity: 'low',
      icon: '✏️',
      chip: 'Terms can change',
      title: 'They can change the rules later',
      explain:
        'The company can update these terms whenever it likes, and just carrying on using the service may count as accepting the new version.',
      tip: null,
      hint: /terms|agreement|conditions|continued use|continuing to use/i,
      patterns: [
        /\b(?:modify|change|amend|update|revise|alter)\w*\b.{0,60}\b(?:these|this|the)\s+(?:terms|agreement|conditions|policy)\b.{0,80}\b(?:at any time|from time to time|without (?:prior |advance )?notice|(?:in|at) (?:our|its) (?:sole )?discretion)/i,
        /\b(?:at any time|from time to time)\b.{0,60}\b(?:modify|change|amend|update|revise|alter)\w*\b.{0,40}\b(?:terms|agreement|conditions)\b/i,
        /\b(?:continued|continuing)\s+(?:to\s+)?use\b.{0,140}\b(?:constitute|mean|signif|deem|indicate|acceptance|agree|consent|accept)/i
      ]
    },
    {
      id: 'account-termination',
      severity: 'low',
      icon: '🔒',
      chip: 'Can close your account',
      title: 'They can shut your account at any time',
      explain: 'The company can suspend or delete your account whenever it chooses, sometimes without warning or a reason.',
      tip: 'Keep your own copies of anything important stored in your account.',
      hint: /terminat|suspend|disabl|clos|delet|revok|deactivat/i,
      patterns: [
        /\b(?:terminate|suspend|disable|close|delete|revoke|deactivate)\w*\b.{0,60}\b(?:your\s+)?(?:account|access|membership|subscription|use of)\b.{0,100}\b(?:for any (?:or no )?reason|without (?:prior |advance )?(?:notice|cause|reason|warning|liability)|(?:in|at) (?:our|its) (?:sole|absolute) discretion|at any time)\b/i,
        /\b(?:at any time|for any (?:or no )?reason|without (?:prior )?notice)\b.{0,80}\b(?:terminate|suspend|disable|close|deactivate)\w*\b.{0,40}\b(?:account|access|membership)\b/i
      ],
      negations: [/\byou\s+(?:may|can|are able to|have the right to|are free to)\s+(?:\w+\s+){0,2}?(?:terminate|close|delete|cancel|deactivate)/i]
    },
    {
      id: 'forfeit',
      severity: 'low',
      icon: '🪙',
      chip: 'Credits can expire',
      title: 'Unused credits or balances can be lost',
      explain:
        'Points, credits, gift balances or prepaid time may expire or be forfeited, for example if you cancel or your account is closed.',
      tip: null,
      hint: /forfeit|expire|no (?:cash )?value|lost/i,
      patterns: [
        /\bforfeit\w*\b/i,
        /\b(?:points|credits?|balances?|tokens|rewards|minutes|gift cards?)\b.{0,80}\b(?:expire|will be lost|have no (?:cash )?value|are lost)\b/i,
        /\bunused\b.{0,60}\b(?:expire|lost|forfeit)/i
      ]
    },
    {
      id: 'content-license',
      severity: 'medium',
      icon: '📸',
      chip: 'Can use your content',
      title: 'They get broad rights to your content',
      explain:
        'Anything you upload or post (photos, writing, videos) can be used, copied or shared by the company, sometimes forever and without paying you.',
      tip: 'Don’t upload anything you’d mind them reusing.',
      hint: /licen[cs]e/i,
      patterns: [
        /\b(?:perpetual|irrevocable)\b.{0,140}\blicen[cs]e/i,
        /\blicen[cs]e\b.{0,30}\b(?:perpetual|irrevocable)\b/i,
        /\b(?:royalty[- ]free|worldwide|sub-?licensable)\b.{0,100}\blicen[cs]e\b.{0,160}\b(?:your|user|any|such)\s+(?:content|submissions?|materials?|posts?|photos?|images?|videos?|uploads?|feedback|works?)/i,
        /\b(?:you|user)\s+(?:hereby\s+)?(?:grant|give)s?\b.{0,60}\b(?:royalty[- ]free|worldwide|sub-?licensable)\b.{0,60}\blicen[cs]e/i
      ]
    },

    // ───────────────────────────── Your data ─────────────────────────────
    {
      id: 'sells-data',
      severity: 'high',
      icon: '💸',
      chip: 'May sell your data',
      title: 'They may sell your personal information',
      explain:
        'Your details (like your email, purchases or browsing activity) can be sold to or traded with other companies, often advertisers or data brokers.',
      tip: 'Look for a “Do Not Sell or Share My Personal Information” link or your privacy settings to opt out.',
      hint: /\bs[eo]l(?:l|d|ls|ling)\b|\brent\b|\btrade\b/i,
      patterns: [
        /\b(?:may|might|can|could|will|we|also|to)\s+(?:\w+\s+){0,3}?(?:sell|rent|trade)s?\b.{0,50}\b(?:personal (?:information|data)|your (?:personal |contact )?(?:information|data|details|email)|(?:user|customer|consumer) (?:information|data)|e-?mail address(?:es)?|contact (?:information|details|lists?))/i,
        /\b(?:have|has)\s+(?:\w+\s+){0,2}?(?:sold|rented)\b.{0,80}\b(?:personal|information|data|categories)/i,
        /\bsell(?:s|ing)? (?:or|and|\/) shar(?:e|es|ing)\b.{0,40}\b(?:personal|information|data)/i,
        /\b(?:personal (?:information|data)|your (?:information|data))\b.{0,40}\b(?:may|might|will|can|could) be (?:sold|rented|traded)\b/i
      ],
      negations: [
        negated('sell|sold|rent|rented|trade|sale', 4),
        /\bno (?:sale|selling)\b/i,
        /\bwithout (?:selling|sale)\b/i,
        /\b(?:merger|acquisition|bankruptcy|reorgani[sz]ation|insolvency|sale of (?:all |substantially all |some |part |a portion )?(?:or (?:a portion|part|some) of )?(?:our |its |the )?(?:assets|business|company|stock))\b/i
      ]
    },
    {
      id: 'shares-data',
      severity: 'medium',
      icon: '📢',
      chip: 'Shares data for ads',
      title: 'Your data is shared for advertising',
      explain:
        'Information about you is passed to advertising partners so you can be tracked and shown targeted ads on other sites and apps.',
      tip: 'Use the site’s privacy or cookie settings to opt out, or turn on Global Privacy Control in your browser.',
      hint: /advertis|marketing|broker|shar|do not sell/i,
      patterns: [
        { re: /\bdo not sell(?: or share)? my (?:personal )?(?:information|info|data)\b/i, ignoreNegation: true },
        { re: /\bdo not share my (?:personal )?(?:information|info|data)\b/i, ignoreNegation: true },
        /\b(?:targeted|interest[- ]based|personali[sz]ed|behaviou?ral|cross[- ]context(?:ual)?(?:\s+behaviou?ral)?)\s+(?:advertising|ads)\b/i,
        /\bshar(?:e|es|ed|ing)\b.{0,100}\b(?:advertis\w*|ad networks?|marketing partners|data brokers?)\b/i,
        /\b(?:advertising|marketing|ad) (?:partners|networks)\b.{0,80}\b(?:collect|receive|use|access)/i,
        /\bthird[- ]part(?:y|ies)\b.{0,60}\bfor (?:their own )?(?:marketing|advertising|promotional) purposes\b/i
      ],
      negations: [negated('share|shared|sharing|disclose|disclosed|use|engage in|serve|show|display|provide', 3)]
    },
    {
      id: 'ai-training',
      severity: 'medium',
      icon: '🤖',
      chip: 'Trains AI on your data',
      title: 'Your data may be used to train AI',
      explain:
        'What you type, upload or do on the service can be used to build and improve the company’s AI or machine-learning systems.',
      tip: 'Look in your account or privacy settings for an option to opt out of AI or model training.',
      hint: /train/i,
      patterns: [
        /^(?=.*?\b(?:your|user|users'|customer|personal|member)\s+(?:[\w-]+\s+){0,2}?(?:content|data|inputs?|information|conversations?|chats?|prompts?|files|messages|uploads?|interactions|photos|images|voice|recordings|activity|history|reviews|posts|usage))(?=.*?\b(?:AI|artificial intelligence|machine[- ]learning|models?|LLMs?|algorithms?|generative)\b).*?\b(train(?:s|ed|ing)?|fine-?tun\w*)\b/di
      ],
      negations: [negated('use|used|train|trained|training|share|shared', 6)]
    },
    {
      id: 'sensitive-data',
      severity: 'medium',
      icon: '📍',
      chip: 'Collects sensitive data',
      title: 'They collect sensitive information',
      explain:
        'This goes beyond the basics: things like your precise location, face or fingerprint data, your contacts, health details, or a recording of everything you do on the site.',
      tip: 'Only allow location, contacts or camera access if you really need the feature.',
      hint: /locat|biometric|face|facial|fingerprint|voice|keystroke|mouse|contacts|address book|health|medical|genetic|session|cross-/i,
      patterns: [
        /\b(?:precise|exact|real[- ]time|background|gps)\s+(?:geo-?)?location\b/i,
        /\bbiometric\w*\b/i,
        /\b(?:face|facial|voice)\s?(?:prints?|geometry|scans?|recognition)\b/i,
        /\b(?:keystrokes?|mouse movements?|session (?:replay|recording)s?|screen recordings?)\b/i,
        /\b(?:access|collect|upload|import|sync)\w*\b.{0,40}\b(?:your |the )?(?:contacts|address book|contact list|phone ?book)\b/i,
        /\b(?:health|medical|genetic)\s+(?:information|data|records|conditions)\b/i,
        /\bcross[- ](?:device|site|app)\s+(?:tracking|identif\w*)\b/i,
        /\b(?:device|browser)\s+fingerprint\w*\b/i
      ],
      negations: [negated('collect|collected|process|use|track|store|record|access|sell|share|request|require|knowingly', 4)]
    },
    {
      id: 'marketing-consent',
      severity: 'medium',
      icon: '📬',
      chip: 'Marketing messages',
      title: 'You’re agreeing to marketing messages',
      explain: 'Signing up may opt you in to promotional emails, text messages or even automated phone calls.',
      tip: 'Untick any marketing boxes. You can reply STOP to unwanted texts.',
      hint: /marketing|promotion|advertis|autodial|auto-dial|automat|prerecorded|pre-recorded|text|sms|msg|condition of/i,
      patterns: [
        /\b(?:agree|consent)\w*\b.{0,80}\b(?:receive|receiving|to be contacted|contact you)\b.{0,80}\b(?:marketing|promotional|advertising|promotions|offers|newsletters?)\b/i,
        /\b(?:autodial\w*|auto-dial\w*|automatic telephone dialing|automated (?:technology|system|means|dialing)|pre-?recorded|artificial (?:or prerecorded )?voice)\b/i,
        /\b(?:recurring|automated)\s+(?:marketing\s+|promotional\s+)?(?:text|sms|mobile)\s+(?:messages?|alerts?|texts)\b/i,
        /\bmsg\s*(?:&|and)\s*data rates may apply\b/i,
        /\bconsent is not (?:a )?(?:condition|required) (?:of|to make) (?:any )?purchase\b/i
      ],
      negations: [negated('send|contact|email|text|call|message', 3)]
    },
    {
      id: 'data-retention',
      severity: 'low',
      icon: '🗄️',
      chip: 'Keeps your data',
      title: 'They keep your data after you leave',
      explain: 'Your information may be kept even after you delete your account, sometimes indefinitely.',
      tip: null,
      hint: /retain|retention|keep|store|preserv|maintain|indefinite/i,
      patterns: [
        /\b(?:retain|keep|store|preserve|maintain)\w*\b.{0,120}\b(?:after|even after|following|beyond)\b.{0,40}\b(?:you\s+)?(?:delete|close|terminate|cancel|deactivat)\w*\b.{0,30}\b(?:your\s+)?(?:account|subscription|membership|profile)\b/i,
        /\b(?:retain|keep|store)\w*\b.{0,100}\bindefinitely\b/i,
        /\bindefinitely\b.{0,60}\b(?:retain|keep|store)\w*/i
      ],
      negations: [negated('retain|keep|store', 3)]
    },

    // ───────────────────────────── On the page itself ─────────────────────────────
    {
      id: 'prechecked',
      severity: 'medium',
      icon: '☑️',
      chip: 'Pre-ticked box',
      title: 'A box has already been ticked for you',
      explain:
        'This page has an option switched on that you didn’t choose, such as marketing emails, sharing with partners, or a paid add-on.',
      tip: 'Untick it if you don’t want it. Use “Show me” to jump to it.',
      dom: true // detected from the form itself, see page-detect.js
    },

    // ───────────────────────────── Good signs ─────────────────────────────
    {
      id: 'no-sell',
      kind: 'good',
      icon: '✅',
      chip: 'Doesn’t sell your data',
      title: 'Says it doesn’t sell your personal information',
      hint: /\bs[eo]l(?:l|d)\b|\brent\b/i,
      patterns: [
        /\b(?:we|company|it)\b.{0,40}?(?:\bnot\b|\bnever\b|n't\b)\s+(?:and\s+will\s+not\s+|\w+\s+){0,3}?(?:sell|sold|rent)\b/i
      ],
      suppressedBy: ['sells-data']
    },
    {
      id: 'arbitration-opt-out',
      kind: 'good',
      icon: '✅',
      chip: 'Arbitration opt-out',
      title: 'You can opt out of arbitration',
      explain:
        'There’s a way to keep your right to go to court, usually by sending a notice within a set number of days after you sign up.',
      hint: /opt[- ]?out|reject/i,
      patterns: [
        /\bopt[- ]?out\b.{0,100}\barbitrat/i,
        /\barbitrat\w*\b.{0,140}\bopt[- ]?out\b/i,
        /\breject\b.{0,60}\barbitration (?:agreement|provision|clause)/i
      ]
    },
    {
      id: 'cancel-anytime',
      kind: 'good',
      icon: '✅',
      chip: 'Cancel anytime',
      title: 'Says you can cancel anytime',
      hint: /cancel/i,
      patterns: [
        /\byou\s+(?:can|may|are free to|are able to)\s+cancel\w*\b.{0,40}\b(?:any ?time|online|at any time|in (?:a few|two|2) clicks|from your account)/i,
        /\bcancel any ?time\b/i
      ],
      negations: [/\b(?:not|cannot|can't|unable to)\b.{0,20}\bcancel/i],
      suppressedBy: ['hard-to-cancel']
    },
    {
      id: 'refund-promise',
      kind: 'good',
      icon: '✅',
      chip: 'Refund guarantee',
      title: 'Offers a refund guarantee',
      hint: /refund|money[- ]back/i,
      patterns: [
        /\b(?:full|100%|complete)\s+refund\b/i,
        /\bmoney[- ]back guarantee\b/i,
        /\b(?:\d+|thirty|fourteen|sixty)[- ]day\s+(?:money[- ]back|refund)/i
      ],
      negations: [/\b(?:no|not|non|never|n't|without)\b.{0,40}\brefund/i]
    },
    {
      id: 'no-ai-training',
      kind: 'good',
      icon: '✅',
      chip: 'No AI training',
      title: 'Says it won’t train AI on your data',
      hint: /train/i,
      patterns: [
        /^(?=.*?\b(?:AI|artificial intelligence|machine[- ]learning|models?|LLMs?)\b).*?((?:\bnot\b|\bnever\b|n't\b)\s+(?:[\w-]+\s+){0,6}?train(?:ing|ed)?\b)/di
      ],
      suppressedBy: ['ai-training']
    }
  ];

  TCRF.RULES_BY_ID = Object.fromEntries(TCRF.RULES.map((r) => [r.id, r]));
})(globalThis);
