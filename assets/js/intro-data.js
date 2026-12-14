/* Home intro content. The intro says who you are, then one beat per capability: what it is, what you owned,
   and the strongest thing it produced (one number). Projects appear only as the proof behind a number.
   Each beat claims a tile of assets/img/hero-graphic.svg ([col, row] on its 200-unit grid): its tile blooms
   into a small artifact that shows the work, then folds back, so the landed graphic is a map of the
   capabilities. Tiles no beat claims bloom in the finale. Every figure comes from the resume or the case page
   it stands for (tests/portfolio-intro.test.tsx checks them). beats is the beat's length (1 beat = 0.5 s).
   claim: label (the capability), role (what you owned), value (the number), sub (what the number is);
   count: [from, to] counts the value's last number up. */
window.ZijiezIntro = {
  bpm: 120,
  chapters: [
    {
      id: 'who', cell: [1, 0], scene: 'who', beats: 4,
      claim: {
        // Reads top to bottom as the hero's first line: 你好。我是周子杰 / Hi. This is Zijie Zhou.
        label: { en: 'Hi', zh: '你好' },
        role: { en: 'This is', zh: '我是' },
        value: { en: 'Zijie Zhou', zh: '周子杰' },
        sub: { en: 'Product + design at TikTok · Cornell MS', zh: 'TikTok 产品 + 设计师 · 康奈尔硕士' },
      },
      copy: {
        // Where you work, where you studied, where you published. scale evens out their visual weight.
        logos: [
          { src: 'assets/img/intro/tiktok-wordmark.png?v=c0ca2dcbd5', ratio: 1209 / 354, scale: 1 },
          { src: 'assets/img/intro/cornell.svg?v=ad84b720c4', ratio: 539.1 / 137.2, scale: 1.06 },
          { src: 'assets/img/intro/neurips.svg?v=f7a107dd06', ratio: 59.67 / 26.74, scale: 1.3 },
        ],
      },
    },
    {
      id: 'design', cell: [1, 1], scene: 'token', beats: 4,
      claim: {
        label: { en: 'Design', zh: '设计' },
        role: { en: 'Co-built the Element design system from 0 to 1', zh: 'Element 设计系统，从 0 到 1 共建' },
        value: '$800K+',
        sub: { en: 'saved · adopted by 35+ teams', zh: '节省成本 · 35+ 团队采用' },
      },
      copy: { tokenFrom: ['radius-md', 12], tokenTo: ['radius-lg', 16] },
    },
    {
      id: 'engineering', cell: [0, 1], scene: 'code', beats: 4,
      claim: {
        label: { en: 'Engineering', zh: '工程' },
        role: { en: 'Owner of an AI-native design-to-code workflow', zh: 'AI 原生 Design-to-Code 交付体系 Owner' },
        value: '−34%',
        sub: { en: 'dev cycle · design QA under 1 round', zh: '开发周期 · 设计走查 < 1 轮' },
      },
      // Two of the Agentic Commerce fixes (preselected method, failure recovery), as code.
      copy: { file: 'Checkout.tsx', code: ['<Checkout', '  defaultMethod="saved"', '  onFail="retry" />'] },
    },
    {
      id: 'ai', cell: [2, 0], scene: 'agent', beats: 4,
      claim: {
        label: 'AI',
        role: { en: 'Built Design Agent and a Figma canvas search agent', zh: '研发 Design Agent 与 Figma 画布搜索 Agent' },
        value: '83–91%',
        sub: { en: 'search agent hit rate', zh: '搜索 Agent 回答命中率' },
      },
      copy: { title: 'Design Agent', steps: [{ en: 'Plan', zh: '计划' }, { en: 'Act', zh: '执行' }, { en: 'Check', zh: '检查' }] },
    },
    {
      id: 'research', cell: [3, 0], scene: 'paper', beats: 4,
      claim: {
        label: { en: 'Research', zh: '研究' },
        role: { en: 'Cornell: LLMs and embodied interaction for behavior intervention', zh: '康奈尔：LLM 与具身交互的智能行为干预' },
        value: 'NeurIPS 2025',
        sub: { en: '1 paper', zh: '论文 ×1' },
      },
      copy: {
        mark: 'assets/img/intro/neurips.svg?v=f7a107dd06',
        title: { en: 'Paper accepted', zh: '论文被接收' },
        sub: { en: 'Cornell University', zh: '康奈尔大学' },
      },
    },
    {
      // Last, so the final number flies into the hero line's "measurable product growth".
      id: 'product', cell: [2, 1], scene: 'lines', beats: 5,
      claim: {
        label: { en: 'Product', zh: '产品' },
        role: { en: 'Sole owner of both user and platform products', zh: '同时独立 Own 用户产品 + 平台产品' },
        value: '70% → 80%', count: [70, 80],
        sub: { en: 'Agentic Commerce payment conversion', zh: 'Agentic Commerce 支付转化率' },
      },
      // The lines owned (the user's list, 2026-12-12), every one by name. Kept easy to remember by chunking: two groups
      // that arrive as two beats, the count in the platform label, one highlight. focus: the line the number comes from.
      copy: {
        groups: [
          { label: { en: 'User products', zh: '用户产品' }, items: [{ en: 'Creator withdrawal', zh: '达人提现' }, { en: 'Insurance', zh: '保险' }] },
          {
            label: { en: 'Platform products · 5 checkouts', zh: '平台产品 · 5 个收银台' },
            items: [{ en: 'Payment', zh: '正向' }, 'Agentic Commerce', { en: 'Aggregated', zh: '聚合' }, { en: 'Withdrawal', zh: '提现' }, { en: 'Refund', zh: '退款' }],
          },
        ],
        focus: 'Agentic Commerce',
      },
    },
  ],
  // Tiles that bloom in the finale, in order (unclaimed tiles only).
  finale: [[3, 1], [2, 2], [1, 2]],
  // Peripheral text around the stage. Off; set to true to bring it back.
  //   caption: the beat's label (top-left) · timeline: a ruler of the beats (bottom)
  //   skipText: "Click anywhere to skip" (the Esc hint and the sound toggle always show)
  hud: { caption: false, timeline: false, skipText: false },
  now: { en: 'Now — zijiez.me', zh: '现在 — zijiez.me' },
  ui: {
    skip: { en: 'Click anywhere to skip', zh: '点击任意处快进' },
    skipTouch: { en: 'Tap to skip', zh: '轻点跳过' },
    esc: { en: 'Esc to skip', zh: 'Esc 直接进入' },
    sound: { en: 'Sound', zh: '声音' },
  },
};
