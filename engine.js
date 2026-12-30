/* Flora — chat engine.
   Works fully in the browser from the official catalogue in data.js. No API key, no server. */
(function () {
  'use strict';

  const STARTER_CHIPS = [
    'I feel stuck',
    'I need a calmer mind',
    'AI and my career',
    'Books in Tamil',
    'A short read',
    'Meet the author'
  ];

  const CARE_NOTE = "I'm sorry today feels heavy. A book can be gentle company, but it is not a substitute for support from a person you trust or a health professional. ";

  const TAMIL_RE = /[\u0B80-\u0BFF]/;

  const STOP = new Set(('a an the and or but if then so of to in on at by for with from into onto about as is are was were be been being am do does did done have has had i me my mine we us our you your yours he she it its they them their this that these those what which who whom whose when where why how can could should would will just very really quite too also than there here not no yes ok okay please pls plz hi hello hey hai flora book books something anything thing things want need looking look find show give tell recommend suggestion suggestions read reading good best nice great more another different else one some any').split(' '));

  const TITLE_STOP = new Set(('the a an of to in on for and or is are be being been am you your yours my we our it its this that will never come again more how what why who do does can not no with from at as by into up out all always before').split(' '));

  function norm(value) {
    return String(value == null ? '' : value)
      .toLowerCase()
      .normalize('NFC')
      .replace(/[\u2018\u2019']/g, '')
      .replace(/[^\p{L}\p{M}\p{N}\s]/gu, ' ')
      .replace(/\s+/g, ' ')
      .trim();
  }

  function tokenize(value) {
    return norm(value).split(' ').filter(function (t) { return t.length > 1; });
  }

  function joinList(items) {
    if (!items.length) return '';
    if (items.length === 1) return items[0];
    if (items.length === 2) return items[0] + ' and ' + items[1];
    return items.slice(0, -1).join(', ') + ', and ' + items[items.length - 1];
  }

  function uniqueBy(items, keyFn) {
    const seen = new Set();
    return items.filter(function (item) {
      const k = keyFn(item);
      if (seen.has(k)) return false;
      seen.add(k);
      return true;
    });
  }

  /* ---------------------------------------------------------------- data */

  const ALL_TOPICS = [
    'calm', 'stuck', 'purpose', 'ai', 'relationships', 'wealth',
    'nature', 'faith', 'time', 'law', 'short', 'tamilShelf', 'englishShelf', 'recommend'
  ];

  function createEngine(D) {
    const books = D.books || [];
    const bySlug = {};
    books.forEach(function (b) { bySlug[b.slug] = b; });

    /* Friendly names for slugs, so the threads below stay readable. */
    const B = {
      mind: 'the-mind-that-builds-your-future',
      right: 'the-price-of-always-being-right',
      late: 'you-are-not-too-late',
      youthWorld: 'the-youth-of-the-world',
      war: 'the-war-inside-your-mind',
      nextHuman: 'the-next-human',
      become: 'become-before-you-achieve',
      job: 'the-job-you-don-t-know-exists',
      worldChange: 'the-world-is-changing-are-you-ready',
      forget: 'why-do-people-want-to-forget-themselves',
      step: 'one-more-step',
      successLife: 'how-to-be-successful-in-life',
      today: 'this-day-will-never-come-again',
      whoElder: 'book',
      loyalty: 'book-2',
      winner: 'book-3',
      sky: 'book-4',
      humble: 'book-5',
      joseph: 'book-6',
      callings: 'book-7',
      morning: 'book-8',
      natureTa: 'book-9',
      david: 'book-10',
      andaman: 'book-11',
      market: 'book-12',
      aiTa: 'ai',
      holy: 'book-13',
      millionaire: 'the-multimillionaire-blueprint',
      fire: 'the-fire-within-you',
      ocean: 'the-ocean-is-our-responsibility',
      lawTa: 'wild-life-protection-act-1972-tamil-commentary'
    };

    function step(slug, label, note) {
      return { slug: slug, label: label, note: note };
    }

    function thread(name, text, steps) {
      return { name: name, text: text, steps: steps };
    }

    /* ------------------------------------------------------------ threads */

    const TOPICS = {
      calm: {
        words: ['overthinking', 'overthink', 'anxious', 'anxiety', 'stressed', 'stress', 'worried', 'worry', 'worrying', 'fear', 'fearful', 'afraid', 'panic', 'panicking', 'calm', 'calmer', 'calming', 'peace', 'peaceful', 'quiet mind', 'burnout', 'burned out', 'sad', 'unhappy', 'low mood', 'overwhelmed', 'overwhelming', 'mind wont stop', 'cant sleep', 'sleep', 'rest', 'relax', 'mental', 'heavy heart', 'depressed', 'depression', 'empty inside', 'numb', 'worthless'],
        primary: thread('The Quiet Mind Thread', 'When the mind is loud, begin with one honest page. This thread moves from understanding the noise to returning to today.', [
          step(B.war, 'Start here', 'For the thoughts that will not sit still.'),
          step(B.forget, 'Go gently', 'On the urge to escape, and the road back to yourself.'),
          step(B.today, 'Return to today', 'For the life that is happening right now.')
        ]),
        alts: [
          thread('The Gentle Restart Thread', 'A calm mind is often built one small step at a time. These three books are gentle company for a heavy day.', [
            step(B.step, 'Start here', 'For the day you can only take one step.'),
            step(B.forget, 'Breathe first', 'A kinder look at why we want to disappear for a while.'),
            step(B.late, 'Begin again', 'For the fear that you have fallen behind.')
          ])
        ],
        tamilThread: thread('The Tamil Quiet Thread', 'These Tamil titles carry quiet voices: a morning walk, a patient journey, and a story of resilience.', [
          step(B.morning, 'Begin at dawn', 'A morning walk and the quiet voice that meets you there.'),
          step(B.sky, 'Look ahead', 'For the courage to begin when the sky feels far away.'),
          step(B.joseph, 'Stay steady', 'A story of resilience for the days that feel heavy.')
        ])
      },

      stuck: {
        words: ['stuck', 'lost', 'unmotivated', 'no motivation', 'demotivated', 'lazy', 'procrastinate', 'procrastinating', 'procrastination', 'give up', 'giving up', 'restart', 'start', 'starting', 'late', 'regret', 'failure', 'failed', 'fail', 'direction', 'confused', 'dont know what to do', 'what should i do', 'cant move', 'change my life', 'stagnant', 'stuck in life', 'no progress', 'behind'],
        primary: thread('The Unstuck Thread', 'Being stuck is not a dead end. It is a page waiting for one small mark. Start with permission, then add motion.', [
          step(B.step, 'Start here', 'For the day you can only take one step.'),
          step(B.late, 'Begin small', 'A short wake-up call for the mind that thinks it has missed its moment.'),
          step(B.fire, 'Keep climbing', 'For ambition that needs to become a daily habit.')
        ]),
        alts: [
          thread('The Momentum Thread', 'Momentum rarely arrives as a mood. It usually follows one clear thought, one small action, and an honest look at your direction.', [
            step(B.mind, 'Clear the fog', 'Start with your thoughts, the quiet engine behind your habits.'),
            step(B.become, 'Build the roots', 'Character before achievement, and values before applause.'),
            step(B.fire, 'Keep going', 'For the fire that has to outlast the mood.')
          ])
        ],
        tamilThread: thread('The Tamil Momentum Thread', 'Three Tamil titles for the road back to motion: a beginning, a lasting win, and a steady heart.', [
          step(B.sky, 'Start here', 'For the courage to begin even when the sky feels far away.'),
          step(B.winner, 'Keep going', 'About winning in a way you can sustain.'),
          step(B.joseph, 'Stay steady', 'A story of resilience for hard seasons.')
        ])
      },

      purpose: {
        words: ['student', 'students', 'exam', 'exams', 'study', 'studying', 'school', 'college', 'teenager', 'teen', 'young', 'youth', 'purpose', 'habit', 'habits', 'focus', 'concentration', 'discipline', 'character', 'values', 'growing up', 'grow up', 'life skills', 'what to do with my life', 'future', 'career confusion', 'after graduation', 'graduation'],
        primary: thread('The Future Builder Thread', 'You do not need the whole map. You need the next honest habit. This thread is for building a life from the inside out.', [
          step(B.mind, 'Start here', 'Understand your thoughts and build habits that serve you.'),
          step(B.become, 'Build the roots', 'Character before achievement.'),
          step(B.late, 'Begin now', 'A short push for the mind that thinks it is behind.')
        ]),
        alts: [
          thread('The Student’s Thread', 'For the season of exams, choices, and becoming. These books speak to the mind you are still building.', [
            step(B.mind, 'Start here', 'A practical guide to thoughts, habits, and purpose.'),
            step(B.late, 'Take the pressure off', 'It is not too late to begin.'),
            step(B.become, 'Look further ahead', 'Build a life that matters, not only a result.')
          ])
        ],
        tamilThread: thread('The Tamil Future Builder Thread', 'Three Tamil titles for the young person building a life: lasting success, a far horizon, and a steady heart.', [
          step(B.winner, 'Start here', 'Success is not only a win; it is staying true after it.'),
          step(B.sky, 'Look ahead', 'The sky is not as far as it feels.'),
          step(B.joseph, 'Stay grounded', 'Resilience for the climb.')
        ])
      },

      ai: {
        words: ['ai', 'artificial intelligence', 'career', 'job', 'jobs', 'work', 'skills', 'skill', 'technology', 'tech', 'profession', 'interview', 'interviews', 'resume', 'future of work', 'machine', 'robot', 'robots', 'chatgpt', 'automation', 'engineering'],
        primary: thread('The Future-Proof Thread', 'The future of work is not one job. It is a set of habits: learn, adapt, and stay human. Open these in order.', [
          step(B.nextHuman, 'Start here', 'Life in the age of artificial intelligence.'),
          step(B.worldChange, 'Build your skills', 'How young people can find opportunities in the age of AI.'),
          step(B.job, 'Find the opening', 'A title about the jobs of tomorrow, including the ones that do not exist yet.')
        ]),
        alts: [
          thread('The Human Advantage Thread', 'Before you ask what a machine can do, ask what only a person can. This thread starts with character, then looks at the work ahead.', [
            step(B.become, 'Start here', 'The roots of a life that matters.'),
            step(B.nextHuman, 'Understand the shift', 'Life in the age of artificial intelligence.'),
            step(B.job, 'Stay curious', 'The work that has not been named yet.')
          ])
        ],
        tamilThread: thread('The Tamil Future Thread', 'Three Tamil titles for a changing world: technology, courage, and staying power.', [
          step(B.aiTa, 'Start here', 'A question for the age of AI: gift or curse?'),
          step(B.sky, 'Look ahead', 'For the courage to begin in a changing world.'),
          step(B.winner, 'Stay ready', 'For success that lasts beyond the first win.')
        ])
      },

      relationships: {
        words: ['relationship', 'relationships', 'argument', 'arguments', 'argue', 'arguing', 'ego', 'always right', 'being right', 'prove right', 'marriage', 'married', 'spouse', 'wife', 'husband', 'partner', 'family', 'friend', 'friends', 'friendship', 'forgive', 'conflict', 'fight', 'fights', 'communication', 'listening', 'listen', 'trust', 'loyalty', 'love', 'breakup', 'break up', 'உறவு', 'குடும்பம்'],
        primary: thread('The Softer Argument Thread', 'Winning every argument can cost you the room. This thread is about listening, loyalty, and the strength to soften.', [
          step(B.right, 'Start here', 'When winning arguments means losing what matters.'),
          step(B.whoElder, 'Next (Tamil)', 'The same question in Tamil: who is really the elder here?'),
          step(B.loyalty, 'Go deeper (Tamil)', 'On keeping faith with the people who trust you.')
        ]),
        alts: [
          thread('The Listen First Thread', 'Most arguments are two people asking to be heard. Begin with the cost of being right, then look inward.', [
            step(B.right, 'Start here', 'When winning arguments means losing what matters.'),
            step(B.war, 'Look inward', 'A calmer mind makes room for a softer answer.'),
            step(B.become, 'Grow through it', 'The young person’s guide to becoming before achieving.')
          ])
        ],
        tamilThread: thread('The Tamil Relationship Thread', 'Three Tamil titles for the people we love: humility, loyalty, and forgiveness.', [
          step(B.whoElder, 'Start here', 'Who is really the elder? A book about arguments and relationships.'),
          step(B.loyalty, 'Next', 'On keeping faith with the people who trust you.'),
          step(B.joseph, 'Go deeper', 'A story of forgiveness for the long road.')
        ])
      },

      wealth: {
        words: ['money', 'wealth', 'wealthy', 'rich', 'millionaire', 'multimillionaire', 'business', 'entrepreneur', 'startup', 'finance', 'financial', 'success', 'successful', 'succeed', 'ambition', 'ambitious', 'goal', 'goals', 'achieve', 'achievement', 'growth', 'income', 'passive income', 'invest', 'investing', 'investment', 'பணம்', 'வெற்றி'],
        primary: thread('The Wealth & Work Thread', 'Wealth is not only what you collect. It is how you think, how you work, and how long you keep going.', [
          step(B.millionaire, 'Start here', 'From ordinary thinking to extraordinary wealth.'),
          step(B.successLife, 'Build the base', 'A short, direct guide to a successful life.'),
          step(B.fire, 'Keep the fire', 'For ambition that lasts longer than a mood.')
        ]),
        alts: [
          thread('The Rooted Success Thread', 'Success that lasts is built from the inside out: thought, character, and the willingness to keep moving.', [
            step(B.become, 'Start with character', 'Become before you achieve.'),
            step(B.mind, 'Train your thoughts', 'The mind is the first place a goal is won or lost.'),
            step(B.successLife, 'Practise success daily', 'A short guide to the habits behind a successful life.')
          ])
        ],
        tamilThread: thread('The Tamil Success Thread', 'Two Tamil titles and one English guide for building success that stays.', [
          step(B.winner, 'Start here', 'For winning, and then staying true after the win.'),
          step(B.sky, 'Next', 'For the courage to begin.'),
          step(B.millionaire, 'Go deeper (English)', 'From ordinary thinking to extraordinary wealth.')
        ])
      },

      nature: {
        words: ['nature', 'environment', 'environmental', 'climate', 'ocean', 'marine', 'sea', 'forest', 'forests', 'wildlife', 'planet', 'earth', 'conservation', 'pollution', 'plastic', 'global warming', 'animal', 'animals', 'birds', 'wild', 'andaman', 'இயற்கை', 'சுற்றுச்சூழல்'],
        primary: thread('The Blue Planet Thread', 'The planet does not need one perfect hero. It needs many people who care in ordinary ways. Begin with wonder, then learn what you can protect.', [
          step(B.youthWorld, 'Start here', 'Rise to protect our planet.'),
          step(B.ocean, 'Go deeper', 'A global call to protect marine biodiversity.'),
          step(B.natureTa, 'A forest voice (Tamil)', 'One forest officer’s view of what we have forgotten.')
        ]),
        alts: [
          thread('The Wild Earth Thread', 'From the shore to the forest, these books ask the same question: what will we protect?', [
            step(B.youthWorld, 'Start here', 'Rise to protect our planet.'),
            step(B.ocean, 'Next', 'A global call to protect marine biodiversity.'),
            step(B.andaman, 'Go deeper (Tamil)', 'The Jarawa people and the empire of nature.')
          ])
        ],
        tamilThread: thread('The Tamil Wild Earth Thread', 'Three Tamil titles for the natural world: a forest officer’s warning, the Jarawa and their islands, and a guide to the wildlife law.', [
          step(B.natureTa, 'Start here', 'One forest officer’s view of what we have forgotten.'),
          step(B.andaman, 'Next', 'The Jarawa people and the empire of nature.'),
          step(B.lawTa, 'Go deeper', 'The Wild Life (Protection) Act, 1972, explained in Tamil.')
        ])
      },

      faith: {
        words: ['god', 'jesus', 'christ', 'christian', 'bible', 'faith', 'prayer', 'pray', 'spiritual', 'spirituality', 'church', 'worship', 'holy', 'holiness', 'gospel', 'scripture', 'forgiveness', 'devotion', 'தேவன்', 'இயேசு', 'வேதாகமம்', 'ஆவிக்குரிய', 'விசுவாசம்', 'ஜெபம்', 'தேவனுடைய'],
        primary: thread('The Faith & Resilience Thread', 'These are Tamil titles for the inner journey: forgiveness, humble leadership, and strength that does not need applause.', [
          step(B.joseph, 'Start here', 'Broken but not destroyed: a story of resilience.'),
          step(B.david, 'Next', 'From shepherd to king: a journey of purpose.'),
          step(B.humble, 'Go deeper', 'On humility as the shape of true greatness.')
        ]),
        alts: [
          thread('The Faithful Everyday Thread', 'Faith is also a daily practice: a morning walk, a shared calling, and the courage to ask hard questions.', [
            step(B.morning, 'Start here', 'A morning walk and the quiet voice that meets you there.'),
            step(B.callings, 'Next', 'Five callings: not position, but responsibility.'),
            step(B.market, 'Go deeper', 'When the market entered the house of God.')
          ]),
          thread('The Quiet Devotion Thread', 'Three Tamil titles for the interior life: reverence, listening, and a heart that stays awake.', [
            step(B.holy, 'Start here', 'Reverence, holiness, and true worship.'),
            step(B.morning, 'Next', 'A morning walk and the quiet voice that meets you there.'),
            step(B.david, 'Go deeper', 'A spiritual journey from shepherd to king.')
          ])
        ],
        tamilThread: null
      },

      time: {
        words: ['time', 'busy', 'no time', 'present', 'today', 'priorities', 'priority', 'life passing', 'days pass', 'gratitude', 'grateful', 'someday', 'ageing', 'aging', 'clock', 'நேரம்'],
        primary: thread('The Present Tense Thread', 'Today is the only page you can edit. This thread is about time, attention, and beginning before someday.', [
          step(B.today, 'Start here', 'Learning to live before today becomes yesterday.'),
          step(B.step, 'Next', 'For the day you can only take one step.'),
          step(B.late, 'Begin now', 'A short wake-up call for the mind that thinks it is too late.')
        ]),
        alts: [
          thread('The Slow Down Thread', 'A busy life can hide a quiet question: what am I actually giving my attention to?', [
            step(B.war, 'Start here', 'A calmer mind makes room for a clearer choice.'),
            step(B.today, 'Next', 'Learning to live before today becomes yesterday.'),
            step(B.become, 'Look ahead', 'Build a life that matters, one value at a time.')
          ])
        ],
        tamilThread: thread('The Tamil Time Thread', 'Three Tamil titles for the life in front of you: a new beginning, a lasting win, and a steady heart.', [
          step(B.sky, 'Start here', 'The sky is not as far as it feels.'),
          step(B.winner, 'Next', 'For success you can sustain.'),
          step(B.morning, 'Begin at dawn', 'A morning walk and the quiet voice that meets you there.')
        ])
      },

      law: {
        words: ['law', 'legal', 'advocate', 'lawyer', 'court', 'act', 'section', '1972', 'wildlife act', 'wildlife law', 'wild life', 'சட்டம்', 'சட்ட விளக்கவுரை'],
        primary: thread('The Wildlife Law Thread', 'If you need the law itself, start with the Tamil commentary. Then widen the lens to the field and the sea.', [
          step(B.lawTa, 'Start here', 'The Wild Life (Protection) Act, 1972, explained in Tamil.'),
          step(B.natureTa, 'The field view (Tamil)', 'What one forest officer saw beyond the sections.'),
          step(B.ocean, 'The wider web (English)', 'Marine biodiversity and the duty to protect it.')
        ]),
        alts: [
          thread('The Conservation Thread', 'Three books for the protector’s shelf: law, forest, and sea.', [
            step(B.lawTa, 'Start here', 'The Wild Life (Protection) Act, 1972, explained in Tamil.'),
            step(B.andaman, 'Next', 'The Jarawa people and the empire of nature.'),
            step(B.ocean, 'Then', 'A global call to protect marine biodiversity.')
          ])
        ],
        tamilThread: thread('The Tamil Conservation Thread', 'Three Tamil titles for the protector’s shelf: the law, the forest, and the islands.', [
          step(B.lawTa, 'Start here', 'The Wild Life (Protection) Act, 1972, explained in Tamil.'),
          step(B.natureTa, 'Next', 'One forest officer’s view of what we have forgotten.'),
          step(B.andaman, 'Then', 'The Jarawa people and the empire of nature.')
        ])
      },

      short: {
        words: ['short', 'short book', 'short read', 'quick read', 'quick', 'one sitting', 'one sitting read', 'small book', 'under 100', 'few pages', 'less pages', 'light read', 'light reading', 'சிறிய புத்தகம்'],
        primary: thread('The One-Sitting Thread', 'Short books can still move a life. Each of these can be read in one quiet sitting.', [
          step(B.war, '73 pages', 'A calmer mind, stronger choices, and a brighter you.'),
          step(B.successLife, '73 pages', 'A short, direct guide to a successful life.'),
          step(B.late, '75 pages', 'A short wake-up call for the young mind.')
        ]),
        alts: [
          thread('The Short & Steady Thread', 'Three more short reads for a busy week: one on time, one on a changing world, and one on the urge to escape.', [
            step(B.today, '104 pages', 'Learning to live before today becomes yesterday.'),
            step(B.worldChange, '123 pages', 'Skills and opportunities in the age of AI.'),
            step(B.forget, '155 pages', 'On the human need to escape, and the journey back.')
          ])
        ],
        tamilThread: thread('The Tamil Short Read Thread', 'Three Tamil titles that do not ask for much time: a morning walk, a forest warning, and Joseph’s story.', [
          step(B.morning, '92 pages', 'A morning walk and the quiet voice that meets you there.'),
          step(B.natureTa, '110 pages', 'One forest officer’s view of what we have forgotten.'),
          step(B.joseph, '166 pages', 'Broken but not destroyed: a story of resilience.')
        ])
      },

      tamilShelf: {
        words: [],
        primary: thread('The Tamil Shelf Thread', 'Fifteen of the thirty-one titles are in Tamil. Here are three different doors into the shelf: relationships, beginnings, and staying power.', [
          step(B.whoElder, 'Start here', 'Who is really the elder? A book about arguments and relationships.'),
          step(B.sky, 'Next', 'The sky is not far: a book about beginning.'),
          step(B.winner, 'Go deeper', 'On winning, and then staying true.')
        ]),
        alts: [
          thread('The Tamil Voices Thread', 'Three more Tamil titles that look outward: technology, nature, and faith.', [
            step(B.aiTa, 'Start here', 'AI: gift or curse?'),
            step(B.andaman, 'Next', 'The Jarawa people and the empire of nature.'),
            step(B.joseph, 'Go deeper', 'Broken but not destroyed.')
          ]),
          thread('The Tamil Wisdom Thread', 'Three Tamil titles for the inner life: humility, faithful service, and the courage to be led.', [
            step(B.humble, 'Start here', 'On humility as the shape of true greatness.'),
            step(B.callings, 'Next', 'Five callings: not position, but responsibility.'),
            step(B.david, 'Go deeper', 'A spiritual journey from shepherd to king.')
          ])
        ],
        tamilThread: null
      },

      englishShelf: {
        words: ['english', 'english books'],
        primary: thread('The English Shelf Thread', 'Sixteen of the thirty-one titles are in English. These three look at the mind, the future, and the world we share.', [
          step(B.mind, 'Start here', 'A practical guide to thoughts, habits, and purpose.'),
          step(B.nextHuman, 'Next', 'Life in the age of artificial intelligence.'),
          step(B.ocean, 'Go deeper', 'A call to protect our blue planet.')
        ]),
        alts: [
          thread('The English Essentials Thread', 'Three more English titles: one about earning, one about being right, and one about taking the next step.', [
            step(B.millionaire, 'Start here', 'From ordinary thinking to extraordinary wealth.'),
            step(B.right, 'Next', 'When winning arguments means losing what matters.'),
            step(B.step, 'Go deeper', 'The psychology of moving forward when you feel stuck.')
          ])
        ],
        tamilThread: null
      },

      recommend: {
        words: [],
        primary: thread('The Bookshelf Door Thread', 'Here are three good doors into the shelf: the mind, relationships, and the next step. Tell me how you feel or what you hope for, and I will pull a tighter thread.', [
          step(B.mind, 'Start here', 'For young people building a life of purpose.'),
          step(B.right, 'Next', 'When winning arguments means losing what matters.'),
          step(B.step, 'Go deeper', 'The psychology of moving forward when you feel stuck.')
        ]),
        alts: [
          thread('The Big Questions Thread', 'Three books for the big questions: who am I becoming, what is work for, and what do we owe the earth?', [
            step(B.become, 'Start here', 'The young person’s guide to building a life that matters.'),
            step(B.nextHuman, 'Next', 'Life in the age of artificial intelligence.'),
            step(B.ocean, 'Go deeper', 'A call to protect our blue planet.')
          ]),
          thread('The Tamil Starter Thread', 'Three Tamil titles to begin with: a question about relationships, a sky within reach, and a story of resilience.', [
            step(B.whoElder, 'Start here', 'A book about arguments and relationships.'),
            step(B.sky, 'Next', 'The sky is not far: a book about beginning.'),
            step(B.joseph, 'Go deeper', 'Broken but not destroyed.')
          ])
        ],
        tamilThread: null
      }
    };

    /* ------------------------------------------------------------- state */

    let state = emptyState();

    function emptyState() {
      return {
        queueKey: null,
        queueIndex: 0,
        currentQueue: null,
        lastBookSlug: null,
        lastTopicKey: null
      };
    }

    function queueOptionsFromKey(key) {
      if (!key) return {};
      if (key.endsWith(':ta')) return { tamil: true };
      if (key.endsWith(':en')) return { english: true };
      return {};
    }

    function baseKey(key) {
      return key ? key.replace(/:(ta|en)$/, '') : '';
    }

    function buildQueue(topicKey, opts) {
      opts = opts || {};
      const topic = TOPICS[topicKey];
      if (!topic) return null;
      let variants = [topic.primary].concat(topic.alts || []);
      if (topic.tamilThread) variants.push(topic.tamilThread);
      variants = uniqueBy(variants, function (t) { return t.name; });

      const tamilCount = function (t) {
        return t.steps.filter(function (s) { return bySlug[s.slug] && bySlug[s.slug].language === 'ta'; }).length;
      };
      const englishCount = function (t) {
        return t.steps.filter(function (s) { return bySlug[s.slug] && bySlug[s.slug].language === 'en'; }).length;
      };

      let suffix = '';
      if (opts.tamil) {
        suffix = ':ta';
        variants = variants.slice().sort(function (a, b) { return tamilCount(b) - tamilCount(a); });
      } else if (opts.english) {
        suffix = ':en';
        variants = variants.slice().sort(function (a, b) { return englishCount(b) - englishCount(a); });
      }

      return { key: topicKey + suffix, topicKey: topicKey, opts: opts, variants: variants };
    }

    function restoreQueue() {
      if (!state.queueKey) { state.currentQueue = null; return null; }
      const q = buildQueue(baseKey(state.queueKey), queueOptionsFromKey(state.queueKey));
      if (!q || !q.variants.length) { state.currentQueue = null; return null; }
      q.key = state.queueKey;
      state.currentQueue = q;
      if (state.queueIndex >= q.variants.length) state.queueIndex = 0;
      return q;
    }

    function setQueue(topicKey, opts) {
      const q = buildQueue(topicKey, opts);
      if (!q) return null;
      state.currentQueue = q;
      state.queueKey = q.key;
      state.queueIndex = 0;
      state.lastTopicKey = topicKey;
      return q;
    }

    function advanceQueue() {
      const q = state.currentQueue || restoreQueue();
      if (!q) return null;
      state.queueIndex = (state.queueIndex + 1) % q.variants.length;
      return q;
    }

    /* ----------------------------------------------------------- helpers */

    function wordHit(normText, tokens, word) {
      const w = norm(word);
      if (!w) return false;
      if (TAMIL_RE.test(w)) return normText.indexOf(w) !== -1;
      if (w.indexOf(' ') !== -1) return (' ' + normText + ' ').indexOf(' ' + w + ' ') !== -1;
      const forms = [w, w + 's', w + 'es', w + 'ed', w + 'd', w + 'ing'];
      if (w.endsWith('y')) forms.push(w.slice(0, -1) + 'ies', w.slice(0, -1) + 'ied');
      if (w.endsWith('e')) forms.push(w.slice(0, -1) + 'ing');
      for (let i = 0; i < forms.length; i += 1) {
        if (tokens.indexOf(forms[i]) !== -1) return true;
      }
      return false;
    }

    function scoreWords(normText, tokens, words) {
      let score = 0;
      let hits = 0;
      for (let i = 0; i < words.length; i += 1) {
        if (wordHit(normText, tokens, words[i])) {
          hits += 1;
          score += words[i].indexOf(' ') !== -1 ? 3 : 1;
        }
      }
      return { score: score, hits: hits };
    }

    function bestTopic(normText, tokens) {
      let best = null;
      ALL_TOPICS.forEach(function (key) {
        const topic = TOPICS[key];
        if (!topic.words.length) return;
        const m = scoreWords(normText, tokens, topic.words);
        if (m.score > 0 && (!best || m.score > best.score)) {
          best = { key: key, score: m.score, hits: m.hits };
        }
      });
      return best;
    }

    function hasExplicitBookMarker(normText, raw) {
      return /\b(book|books|title|read|reading|about|summary|review|do you have|is there|tell me about|look for|looking for|find|written|wrote)\b/.test(normText)
        || /புத்தகம்|நூல்|பற்றி/.test(raw || '');
    }

    function findNamedBook(normText, tokens) {
      const padded = ' ' + normText + ' ';
      let best = null;

      books.forEach(function (b) {
        const nt = norm(b.title);
        if (!nt) return;
        const titleTokens = nt.split(' ').filter(function (t) {
          return t.length >= 3 && !TITLE_STOP.has(t);
        });
        let hits = 0;
        titleTokens.forEach(function (tt) {
          if (TAMIL_RE.test(tt) ? normText.indexOf(tt) !== -1 : tokens.indexOf(tt) !== -1) hits += 1;
        });
        const exact = nt.length >= 3 && padded.indexOf(' ' + nt + ' ') !== -1;
        const single = titleTokens.length === 1 && hits === 1 && (TAMIL_RE.test(titleTokens[0]) || titleTokens[0].length >= 8);
        const allHit = titleTokens.length >= 2 && hits === titleTokens.length;

        let score = 0;
        if (exact) score += 100;
        score += hits * 3;
        if (single) score += 3;
        if (allHit) score += 2;

        if (score > 0 && (!best || score > best.score)) {
          best = {
            book: b,
            score: score,
            exact: exact,
            hits: hits,
            tokenCount: titleTokens.length,
            allHit: allHit,
            singleOne: single
          };
        }
      });

      if (!best) return null;
      return best;
    }

    function langLabel(book) {
      return book.language === 'ta' ? 'தமிழ்' : 'English';
    }

    function priceParts(book) {
      const p = [];
      const sym = D.site.currencySymbol || '₹';
      if (book.hasEbook && book.ebookPrice) p.push(sym + book.ebookPrice + ' e-book');
      if (book.hasPaperback && book.paperbackPrice) p.push(sym + book.paperbackPrice + ' paperback');
      return p;
    }

    function stepFromSlug(s, index) {
      const book = bySlug[s.slug];
      if (!book) return null;
      return {
        book: book,
        label: s.label || (index === 0 ? 'Start here' : index === 1 ? 'Next' : 'Go deeper'),
        note: s.note || book.subtitle || 'A title from the shelf.'
      };
    }

    function buildThreadPayload(th) {
      const steps = (th.steps || []).map(stepFromSlug).filter(Boolean);
      const pages = steps.reduce(function (sum, s) { return sum + (s.book.ebookPages || 0); }, 0);
      const langs = new Set(steps.map(function (s) { return s.book.language; }));
      const langText = langs.size > 1 ? 'English + Tamil' : steps.length ? langLabel(steps[0].book) : '';
      const parts = [steps.length + (steps.length === 1 ? ' stop' : ' stops')];
      if (pages) parts.push(pages.toLocaleString('en-IN') + ' pages in all');
      if (langText) parts.push(langText);
      return {
        title: th.name,
        kind: steps.length === 1 ? 'single' : 'multi',
        meta: parts.join(' · '),
        steps: steps
      };
    }

    function sendThread(th, opts) {
      opts = opts || {};
      let text = th.text;
      if (opts.preface) text = opts.preface + text;

      const payload = buildThreadPayload(th);
      let chips;
      if (payload.kind === 'single') {
        state.lastBookSlug = payload.steps[0].book.slug;
        chips = ['More like this', 'How much is it?', 'How do I buy it?'];
      } else {
        state.lastBookSlug = null;
        const isTamilQueue = state.queueKey && state.queueKey.endsWith(':ta');
        const isTamilShelf = state.queueKey === 'tamilShelf' || state.queueKey === 'tamilShelf:ta';
        chips = isTamilQueue || isTamilShelf
          ? ['Another Tamil thread', 'English books', 'How do I buy?']
          : ['Another thread', 'Books in Tamil', 'How do I buy?'];
      }
      return { text: text, thread: payload, chips: chips };
    }

    function topicResponse(key, opts) {
      opts = opts || {};
      let q;
      if (opts.tamil && (key === 'faith' || key === 'law')) {
        /* These corners of the shelf are already Tamil. Keep the topic and sort Tamil-first. */
        q = buildQueue(key, { tamil: true });
      } else {
        q = buildQueue(key, opts);
      }
      if (!q) return null;
      state.currentQueue = q;
      state.queueKey = q.key;
      state.queueIndex = 0;
      state.lastTopicKey = key;
      return sendQueueResponse(q, opts);
    }

    function sendQueueResponse(q, opts) {
      opts = opts || {};
      const th = q.variants[state.queueIndex % q.variants.length];
      const tamilCount = th.steps.filter(function (s) { return bySlug[s.slug] && bySlug[s.slug].language === 'ta'; }).length;
      const englishCount = th.steps.length - tamilCount;
      let preface = opts.preface || '';
      if (opts.english && englishCount === 0) {
        preface += 'This corner of the shelf is in Tamil only for now. ';
      }
      if (opts.tamil && tamilCount === 0) {
        preface += 'I do not have a Tamil title for that exact theme yet, so here is a Tamil door into the shelf. ';
      }
      return sendThread(th, { preface: preface });
    }

    function specificBookResponse(book, opts) {
      opts = opts || {};
      const sym = D.site.currencySymbol || '₹';
      const priceList = [];
      if (book.hasEbook && book.ebookPrice) priceList.push(sym + book.ebookPrice + ' for the e-book');
      if (book.hasPaperback && book.paperbackPrice) priceList.push(sym + book.paperbackPrice + ' for the paperback');

      let text;
      if (opts.price) {
        text = priceList.length
          ? 'On the publisher’s book page, ' + book.title + ' is listed at ' + joinList(priceList) + '. An Amazon listing can show a different price. Tap “View book” to see the current options.'
          : 'The official book page has the latest price for ' + book.title + '. Tap “View book” to open it.';
      } else if (opts.buy) {
        text = 'You can buy ' + book.title + ' on its official book page. That page has the Amazon link and any direct purchase options that are open now.';
      } else {
        text = book.title + (book.subtitle ? '\n' + book.subtitle : '') + '\n\nI have set it on the desk for you.';
      }

      const th = thread('From the shelf', text, [
        step(book.slug, book.language === 'ta' ? 'Tamil title · on the shelf' : 'On the shelf', book.subtitle || 'A title by Dr. S. Davidraj.')
      ]);
      state.currentQueue = null;
      state.queueKey = null;
      state.queueIndex = 0;
      state.lastTopicKey = null;
      return sendThread(th);
    }

    function relatedThread(book, excludeSlug) {
      const ignore = new Set(['tamil', 'short read']);
      const myTags = (book.tags || []).filter(function (t) { return !ignore.has(t); });
      const scored = [];
      books.forEach(function (b) {
        if (b.slug === excludeSlug || b.slug === book.slug) return;
        let score = 0;
        myTags.forEach(function (t) {
          if ((b.tags || []).indexOf(t) !== -1) score += 3;
        });
        if (b.language === book.language) score += 1;
        if (score > 0) scored.push({ book: b, score: score });
      });
      scored.sort(function (a, b) { return b.score - a.score || (a.book.ebookPages || 9999) - (b.book.ebookPages || 9999); });
      const picks = scored.slice(0, 3).map(function (x) { return x.book; });
      if (!picks.length) return null;
      const labels = ['Next step', 'Another angle', 'Go further'];
      const th = thread(
        'More Like This',
        'If “' + book.title + '” spoke to you, try ' + (picks.length === 1 ? 'this next title' : 'these next titles') + '. ' + (picks.length === 1 ? 'It shares' : 'They share') + ' its themes but open a different door.',
        picks.map(function (b, i) { return step(b.slug, labels[i] || 'Further reading', b.subtitle || 'A connected title from the shelf.'); })
      );
      state.currentQueue = null;
      state.queueKey = null;
      state.queueIndex = 0;
      state.lastTopicKey = null;
      return sendThread(th);
    }

    function tagThread(normText, tokens) {
      const meaningful = tokens.filter(function (t) { return !STOP.has(t); });
      if (!meaningful.length) return null;

      const scored = books.map(function (b) {
        let score = 0;
        const tagList = b.tags || [];
        meaningful.forEach(function (tok) {
          tagList.forEach(function (tag) {
            const nt = norm(tag);
            if (nt.indexOf(' ') !== -1) {
              if ((' ' + normText + ' ').indexOf(' ' + nt + ' ') !== -1) score += 4;
            } else if (wordHit(normText, tokens, nt)) {
              score += 3;
            }
          });
          if (TAMIL_RE.test(tok)) {
            if (norm(b.title).indexOf(tok) !== -1) score += 1;
          } else if (norm(b.title).split(' ').indexOf(tok) !== -1 || norm(b.subtitle).split(' ').indexOf(tok) !== -1) {
            score += 1;
          }
        });
        return { book: b, score: score };
      }).filter(function (x) { return x.score > 0; });

      scored.sort(function (a, b) { return b.score - a.score || (a.book.ebookPages || 9999) - (b.book.ebookPages || 9999); });
      const top = scored.slice(0, 3);
      if (!top.length || top[0].score < 2) return null;

      if (top.length === 1) {
        const b = top[0].book;
        return specificBookResponse(b);
      }

      const labels = ['Start here', 'Next', 'Go deeper'];
      const th = thread(
        'A Thread from the Shelves',
        'I found ' + top.length + ' titles that touch on that. ' + (top.length === 2 ? 'They are' : 'They are') + ' linked below, with the lightest read first.',
        top.map(function (x, i) { return step(x.book.slug, labels[i] || 'Further reading', x.book.subtitle || 'A connected title from the shelf.'); })
      );
      state.currentQueue = null;
      state.queueKey = null;
      state.queueIndex = 0;
      state.lastTopicKey = null;
      return sendThread(th);
    }

    /* -------------------------------------------------------- answer types */

    function welcome() {
      const h = new Date().getHours();
      const greet = h < 12 ? 'Good morning' : (h < 17 ? 'Good afternoon' : 'Good evening');
      return {
        text: greet + ", reader. I'm Flora. Tell me how you feel, what you want to learn, or who you are reading for. I will pull a small reading thread from the shelves of Davidraj International Publications.",
        chips: STARTER_CHIPS.slice()
      };
    }

    function aboutFlora() {
      return {
        text: "I'm Flora Veyl of Davidraj International Publications. I was born from the margin notes of a forgotten manuscript, and I now help readers find their next page.\n\nI work only from the official catalogue, so I will never invent a title, a price, or a policy.",
        chips: ['Show me a thread', 'Meet the author', 'How do I buy?']
      };
    }

    function capabilities() {
      return {
        text: 'Here is how I can help:\n• Pull a reading thread: connected books for a mood, goal, or question.\n• Find a title: tell me a book name and I will place it on the desk.\n• Explain the practical bits: prices, e-books, delivery, refunds, and contact details.\n• Keep a personal thread: pin any book and return to it later.\n\nI do not take payments or change orders. For those, I will point you to a person.',
        chips: STARTER_CHIPS.slice()
      };
    }

    function authorResponse() {
      const a = D.author || {};
      return {
        text: a.bio + '\n\nThe shelf holds ' + (D.site.counts.all || books.length) + ' titles in English and Tamil.',
        cta: { label: 'Meet the author on the site', url: a.aboutUrl || D.site.aboutUrl },
        chips: ['Recommend a book for me', 'Books in Tamil', 'Contact the publisher']
      };
    }

    function contactResponse() {
      const s = D.site;
      return {
        text: 'You can reach the publisher directly:\nPhone / WhatsApp: ' + s.supportPhone + '\nEmail: ' + s.supportEmail + '\n\nFor an existing order, keep your order number ready. The team replies to refund requests within 2 working days.',
        cta: { label: 'Open the contact page', url: s.contactUrl },
        chips: ['Shipping and delivery', 'Refund policy', 'Back to books']
      };
    }

    function shippingResponse() {
      return {
        text: 'Paperbacks are sent by courier within India. Orders are packed in 1–3 working days after payment is confirmed. Delivery usually takes 3–7 working days after dispatch. Remote areas can take longer.\n\nFor delivery outside India, contact the publisher first. E-books are delivered instantly online. Courier charges, if any, are shown at checkout.',
        cta: { label: 'Read the delivery policy', url: 'https://www.davidrajpublications.com/page/shipping-and-delivery' },
        chips: ['Refund policy', 'How do I buy a book?', 'Contact the publisher']
      };
    }

    function refundResponse() {
      return {
        text: 'E-books are not refundable once opened. If you were charged but could not open one, or paid twice, contact the publisher. They will fix it or refund you in full.\n\nPaperbacks can be cancelled before shipping. If a paperback arrives damaged or wrong, tell the team within 7 days of delivery with a photo. They will send a replacement or a refund.\n\nApproved refunds usually reach your account in 5–7 working days.',
        cta: { label: 'Read the refund policy', url: 'https://www.davidrajpublications.com/page/refund-and-cancellation' },
        chips: ['Contact the publisher', 'Shipping and delivery', 'Back to books']
      };
    }

    function privacyResponse() {
      return {
        text: 'This chat runs inside your browser. Flora does not send your messages to a server. Your conversation and pinned books are saved only in this browser’s storage.\n\n“New thread” clears the conversation. “Clear thread” in My thread removes the pinned books. The main bookshop has its own privacy policy for orders and payments.',
        cta: { label: 'Read the bookshop privacy policy', url: 'https://www.davidrajpublications.com/page/privacy-policy' },
        chips: ['Who are you?', 'Show me a thread', 'Contact the publisher']
      };
    }

    function genericPriceResponse() {
      const sym = D.site.currencySymbol || '₹';
      const ebooks = books.filter(function (b) { return b.hasEbook && b.ebookPrice; }).map(function (b) { return b.ebookPrice; });
      const papers = books.filter(function (b) { return b.hasPaperback && b.paperbackPrice; }).map(function (b) { return b.paperbackPrice; });
      const minE = ebooks.length ? Math.min.apply(null, ebooks) : 0;
      const maxE = ebooks.length ? Math.max.apply(null, ebooks) : 0;
      const minP = papers.length ? Math.min.apply(null, papers) : 0;
      const maxP = papers.length ? Math.max.apply(null, papers) : 0;
      const range = function (a, b) { return a === b ? sym + a : sym + a + '–' + sym + b.toLocaleString('en-IN'); };
      let text = 'On the publisher’s book pages, e-books run from ' + range(minE, maxE);
      if (papers.length) text += ' and paperbacks from ' + range(minP, maxP);
      text += '. Every reading thread lists the price of each book. An Amazon listing can show a different price, and courier charges, if any, are shown at checkout.';
      return {
        text: text,
        chips: ['Show me a short thread', 'How do I buy a book?', 'Shipping and delivery']
      };
    }

    function genericBuyResponse() {
      return {
        text: 'Open any book from a thread, or browse the bookshop. Each official book page has the Amazon link and any direct purchase options that are open now.\n\nE-books open in your browser after payment. Paperbacks are sent by courier within India. For help with a specific order, contact the publisher with your order number.',
        cta: { label: 'Browse all books on the site', url: (D.site.url || '').replace(/\/$/, '') + '/#books' },
        chips: ['How much do books cost?', 'Shipping and delivery', 'Contact the publisher']
      };
    }

    function ebookInfoResponse() {
      return {
        text: 'E-books open in your browser after payment. They cannot be downloaded. Each page carries your email address as a watermark, and one purchase can be opened on a limited number of devices.\n\nPaperbacks are sent by courier within India. Open any book page to see its e-book and paperback prices.',
        cta: { label: 'Read the e-book terms', url: 'https://www.davidrajpublications.com/page/terms-and-conditions' },
        chips: ['How do I buy a book?', 'How much do books cost?', 'Contact the publisher']
      };
    }

    function catalogResponse() {
      const s = D.site;
      const siteUrl = s.url || 'https://www.davidrajpublications.com/';
      const ordered = books.slice().sort(function (a, b) {
        if (a.language !== b.language) return a.language === 'en' ? -1 : 1;
        return 0;
      });
      const th = thread(
        'All ' + ordered.length + ' books',
        'The shelf holds ' + ordered.length + ' titles: ' + s.counts.en + ' in English and ' + s.counts.ta + ' in Tamil. Here are all ' + ordered.length + ' books. Open the bookshop at ' + siteUrl + ' or tap “View book” on any title.',
        ordered.map(function (b) {
          return step(b.slug, (b.language === 'ta' ? 'Tamil' : 'English') + ' title', b.subtitle || 'A title by Dr. S. Davidraj.');
        })
      );
      state.currentQueue = null;
      state.queueKey = null;
      state.queueIndex = 0;
      state.lastTopicKey = null;
      const res = sendThread(th);
      res.cta = { label: 'Open the bookshop', url: siteUrl };
      return res;
    }

    function crisisResponse() {
      return {
        text: "I'm really sorry you are feeling this way. I am only a book guide, so I cannot give you the support you need right now. Please contact local emergency services or a crisis helpline now, and ask a person you trust to stay with you. If you can, move away from anything you could use to hurt yourself.\n\nWhen you are safe, I am still here for a gentle book thread.",
        chips: ['I am safe. Show me a calm thread', 'Back to books']
      };
    }

    function fallbackResponse() {
      const siteUrl = D.site.url || 'https://www.davidrajpublications.com/';
      return {
        text: 'I only help with the books website of Davidraj International Publications. Please open ' + siteUrl + ' to see all ' + (D.site.counts.all || books.length) + ' books, or ask me about a book, a price, delivery, refunds, the author, or contact details.',
        cta: { label: 'Open the bookshop', url: siteUrl },
        chips: STARTER_CHIPS.slice()
      };
    }

    /* ---------------------------------------------------------- detection */

    const GREETING_RE = /^(good morning|good afternoon|good evening|vanakkam|vanakam|namaste|hello|hiya|hi|hey|hai)\b[\s,!.]*/;

    function isMoreRequest(n) {
      if (/^more (about|on|info|information|details)/.test(n)) return false;
      if (/^(another|more|next|different|something else|something different|surprise me)\b/.test(n)) return true;
      return /(another (thread|one|book|option|choice|idea)|one more thread|more (threads|books|options|choices|like this|like that|like it)|something (else|different)|different (thread|book|one)|next thread|any other (thread|book)|similar (book|books|title|titles)|show me more|surprise me)/.test(n);
    }

    function priceQuestion(raw, n) {
      return /\b(price|prices|cost|costs|inr|rupees)\b/.test(n)
        || /how much (is|are|does|do|for)\b/.test(n)
        || /₹/.test(raw)
        || /விலை|எவ்வளவு/.test(raw);
    }

    function buyQuestion(n) {
      return /(how (do|can|should) i (buy|order|pay)|how to (buy|order|pay)|where (can|do|should|to) i? ?(buy|order|get)|buy (a |the |this )?(book|it|now)|amazon|payment|pay online|upi|cash on delivery|order online|place an order)/.test(n)
        || /ஆர்டர்|வாங்க/.test(n);
    }

    function ebookQuestion(n) {
      return /(download|pdf|kindle|read online|read .* online|offline|devices?|soft copy|e-?book.*(work|read|open)|how .* (read|open) .*e-?book)/.test(n);
    }

    /* ------------------------------------------------------------- respond */

    function respond(rawInput) {
      const raw = String(rawInput == null ? '' : rawInput).trim();
      if (!raw) {
        return { text: 'Write a few words, and I will take it from there.', chips: STARTER_CHIPS.slice() };
      }

      let n = norm(raw);
      let tokens = tokenize(raw);
      const wantsTamil = TAMIL_RE.test(raw) || wordHit(n, tokens, 'tamil');
      const wantsEnglish = wordHit(n, tokens, 'english');
      const sym = D.site.currencySymbol || '₹';

      /* 1. Safety first. */
      if (/(suicid|kill myself|kill my self|end my life|want to die|self harm|self-harm|hurt myself|no reason to live)/.test(n)) {
        return crisisResponse();
      }

      /* 2. Greetings. Strip a leading greeting so "hi, I feel stuck" still works. */
      if (GREETING_RE.test(n)) {
        let rest = n.replace(GREETING_RE, '').trim();
        rest = rest.replace(/^(flora|there|dear|friend)\b[\s,!.]*/, '').trim();
        if (!rest || /^(how are you|how r u|how are things|nice to meet you|good to see you|whats up|what is up)$/.test(rest)) {
          return {
            text: "Hello, reader. I'm Flora. I can pull a reading thread from the shelf, find a title, or help with prices, delivery, and the author. What shall we open today?",
            chips: STARTER_CHIPS.slice()
          };
        }
        n = rest;
        tokens = n.split(' ').filter(function (t) { return t.length > 1; });
      }

      /* 3. Thanks, goodbyes, and small acknowledgements. */
      if (/^(thanks|thank you|thankyou|nandri)\b/.test(n)) {
        const rest = n.replace(/^(thanks|thank you|thankyou|nandri)\b[\s,!.]*/, '').replace(/^(a lot|so much|very much|again|bye|goodbye)\b[\s,!.]*/, '').trim();
        if (!rest) {
          return { text: 'You are welcome, reader. May your next page be a good one.', chips: ['Recommend a book for me', 'Books in Tamil', 'Meet the author'] };
        }
      }
      if (/^(bye|goodbye|see you|see ya|good night|goodnight)\b/.test(n)) {
        return { text: 'Goodbye for now. Your thread will wait for you here.', chips: ['Recommend a book before I go', 'Books in Tamil'] };
      }
      if (/^(ok|okay|alright|all right|fine|got it|cool|nice|great|good|hmm|oh|wow|i see)$/.test(n)) {
        return { text: 'Good. I am here when you want to turn the next page.', chips: ['Recommend a book for me', 'Books in Tamil', 'Meet the author'] };
      }

      /* 4. About Flora and what she can do. */
      if (/(who are you|what are you|your name|about flora|who is flora|what is flora|tell me about yourself)/.test(n)) {
        return aboutFlora();
      }
      if (/^(what can you do|how can you help|what do you do|what should i ask|how does this work|how do (reading )?threads work|how do you work|^help$)/.test(n)) {
        return capabilities();
      }

      /* 5. People and policies: these win over book topics. */
      if (/(who (wrote|is the author|authored|is dr|is david)|author|writer|biography|about dr|about david|david ?raj|ஆசிரியர்|யார் எழுதியது)/.test(n)) {
        return authorResponse();
      }
      if (/(contact|phone|whatsapp|email|e-mail|call you|reach (you|the publisher)|support number|order status|my order|track (my |an )?order|existing order|bulk (purchase|order)|தொடர்பு|மின்னஞ்சல்|ஃபோன்)/.test(n)) {
        return contactResponse();
      }
      if (/(ship|shipping|deliver|delivery|courier|abroad|international|outside india|tracking|parcel|dispatch|டெலிவரி)/.test(n)) {
        return shippingResponse();
      }
      if (/(refund|return|returns|cancel|cancellation|damaged|damage|replace|replacement|wrong book|திரும்ப|பணம் திரும்ப)/.test(n)) {
        return refundResponse();
      }
      if (/(privacy|my data|stored|save my chat|do you track|personal data|data safe)/.test(n)) {
        return privacyResponse();
      }

      /* 6. Signals about the request itself. */
      const more = isMoreRequest(n);
      const topicHit = bestTopic(n, tokens);
      const named = findNamedBook(n, tokens);
      const explicit = hasExplicitBookMarker(n, raw);
      const asksPrice = priceQuestion(raw, n) || /\b(price|cost)\b/.test(n);
      const asksBuy = buyQuestion(n);
      const asksEbook = ebookQuestion(n);

      /* 7. "Another thread", "more like this", and similar follow-ups. */
      if (more) {
        const related = /(like (this|that|it)|similar)/.test(n);
        if (related && state.lastBookSlug && bySlug[state.lastBookSlug] && !topicHit) {
          const r = relatedThread(bySlug[state.lastBookSlug], state.lastBookSlug);
          if (r) return r;
        }
        if (topicHit && !related) {
          const langOpts = wantsTamil ? { tamil: true } : wantsEnglish ? { english: true } : {};
          const qKey = topicHit.key + (langOpts.tamil ? ':ta' : langOpts.english ? ':en' : '');
          if (state.queueKey === qKey && state.currentQueue) {
            advanceQueue();
          } else {
            setQueue(topicHit.key, langOpts);
          }
          return sendQueueResponse(state.currentQueue, langOpts);
        }
        if (wantsTamil) {
          const qKey = 'tamilShelf';
          if (state.queueKey === qKey && state.currentQueue) advanceQueue();
          else setQueue('tamilShelf', {});
          return sendQueueResponse(state.currentQueue, { tamil: true });
        }
        if (wantsEnglish) {
          const qKey = 'englishShelf:en';
          if (state.queueKey === qKey && state.currentQueue) advanceQueue();
          else setQueue('englishShelf', { english: true });
          return sendQueueResponse(state.currentQueue, { english: true });
        }
        if (state.currentQueue) {
          const wasTamil = state.queueKey && state.queueKey.endsWith(':ta');
          advanceQueue();
          return sendQueueResponse(state.currentQueue, wasTamil ? { tamil: true } : {});
        }
        setQueue('recommend', {});
        return sendQueueResponse(state.currentQueue, {});
      }

      /* 8. Prices, buying, and e-book format. A named title or the last single book gets a specific answer. */
      const namedForService = named && (named.exact || named.hits >= 2 || named.singleOne) ? named.book : null;
      if (namedForService && (asksPrice || asksBuy)) {
        return specificBookResponse(namedForService, { price: asksPrice, buy: asksBuy && !asksPrice });
      }

      const lastBook = state.lastBookSlug ? bySlug[state.lastBookSlug] : null;
      const refersToLast = lastBook && (/\b(it|this|that|this one|that one|the book)\b/.test(n) || /^(price|cost|how much|what is the price|what does it cost)$/.test(n));

      if (asksPrice) {
        if (refersToLast && !topicHit) {
          const p = priceParts(lastBook);
          const list = [];
          if (lastBook.hasEbook && lastBook.ebookPrice) list.push(sym + lastBook.ebookPrice + ' for the e-book');
          if (lastBook.hasPaperback && lastBook.paperbackPrice) list.push(sym + lastBook.paperbackPrice + ' for the paperback');
          const text = list.length
            ? 'On the publisher’s book page, ' + lastBook.title + ' is listed at ' + joinList(list) + '. An Amazon listing can show a different price.'
            : 'The official book page has the latest price for ' + lastBook.title + '.';
          return {
            text: text,
            cta: { label: 'Open the book page', url: lastBook.bookUrl },
            chips: ['How do I buy it?', 'More like this', 'Show me another thread']
          };
        }
        return genericPriceResponse();
      }

      if (asksBuy) {
        if (refersToLast && !topicHit) {
          return {
            text: 'You can buy ' + lastBook.title + ' on its official book page. That page has the Amazon link and any direct purchase options that are open now.',
            cta: { label: 'Open the book page', url: lastBook.bookUrl },
            chips: ['More like this', 'Shipping and delivery', 'Show me another thread']
          };
        }
        return genericBuyResponse();
      }

      if (asksEbook) {
        return ebookInfoResponse();
      }

      /* 9. Named title. A strong title hit wins over a topic, unless the topic is clearly stronger. */
      const strongNamed = named && (named.exact || named.hits >= 3 || (named.allHit && explicit));
      const weakTopicWins = topicHit && topicHit.score >= 3 && named && !named.exact && !explicit;
      if (strongNamed && !weakTopicWins) {
        return specificBookResponse(named.book);
      }

      /* 10. A clear topic gets a Reading Thread. */
      const heavy = /(depress|hopeless|worthless|empty inside|numb|breaking down|cant cope|cannot cope)/.test(n);
      if (topicHit || heavy) {
        const key = heavy && (!topicHit || topicHit.key !== 'calm') ? 'calm' : topicHit.key;
        const opts = { preface: heavy ? CARE_NOTE : '' };
        if (wantsTamil && !wantsEnglish) opts.tamil = true;
        if (wantsEnglish && !wantsTamil) opts.english = true;
        const res = topicResponse(key, opts);
        if (res) return res;
      }

      /* 11. A named title when no topic was found. */
      if (named && (named.hits >= 2 || named.singleOne || named.exact)) {
        return specificBookResponse(named.book);
      }

      /* 12. Language-only and catalogue requests. */
      if (wantsTamil && wantsEnglish) {
        return catalogResponse();
      }
      if (wantsTamil) {
        setQueue('tamilShelf', {});
        return sendQueueResponse(state.currentQueue, { tamil: true });
      }
      if (wantsEnglish) {
        setQueue('englishShelf', { english: true });
        return sendQueueResponse(state.currentQueue, { english: true });
      }
      if (/(^books?$|all (the |your )?\d* ?books|list (of |all |the |your |\d+ )*(books?|titles)|books? list|every book|how many books|total books|catalogue|catalog|browse|full list|show (me )?(all )?(the |your )?\d* ?books|what books|which books|your books|available books|all titles|title list|எல்லா புத்தகங்கள்)/.test(n)) {
        return catalogResponse();
      }

      /* 13. A broad request for a recommendation. */
      if (/(recommend|suggest|something to read|what should i read|surprise me|any (good )?book|good read)/.test(n)) {
        setQueue('recommend', {});
        return sendQueueResponse(state.currentQueue, {});
      }

      /* 14. A few loose words can still find a thread by tags. */
      const tagRes = tagThread(n, tokens);
      if (tagRes) return tagRes;

      return fallbackResponse();
    }

    function reset() {
      state = emptyState();
    }

    function exportState() {
      return {
        queueKey: state.queueKey,
        queueIndex: state.queueIndex,
        lastBookSlug: state.lastBookSlug,
        lastTopicKey: state.lastTopicKey
      };
    }

    function importState(saved) {
      reset();
      if (!saved || typeof saved !== 'object') return;
      state.queueKey = typeof saved.queueKey === 'string' ? saved.queueKey : null;
      state.queueIndex = Number.isInteger(saved.queueIndex) ? saved.queueIndex : 0;
      state.lastBookSlug = saved.lastBookSlug && bySlug[saved.lastBookSlug] ? saved.lastBookSlug : null;
      state.lastTopicKey = saved.lastTopicKey || null;
      if (state.queueKey) restoreQueue();
    }

    return {
      respond: respond,
      welcome: welcome,
      reset: reset,
      exportState: exportState,
      importState: importState
    };
  }

  window.FloraEngine = { create: createEngine };
})();
