/* Events. Each choice: { label, cond?(run), go(run, r, A) -> message }.
   A = Run API helpers (gain gold, add card, start pick, start fight...). */
(function (G) {
  'use strict';
  const EV = [
    {
      id: 'altar', title: '古い祭壇', icon: '⛩', acts: [1, 2, 3],
      text: '苔むした祭壇に、かすかな灯がともっている。血を捧げれば、何かを授けてくれそうだ。',
      choices: [
        { label: 'HPを8捧げる', desc: 'ランダムなレリックを得る', cond: (run) => run.hp > 8, go: (run, r, A) => { A.loseHp(8); return A.gainRandomRelic(r) + 'を授かった。'; } },
        { label: '祈りを捧げる', desc: '呪いを1枚取り除く', cond: (run) => run.deck.some((c) => G.CARDS[c.id].type === 'curse'), go: (run, r, A) => A.removeCurse(r) },
        { label: '立ち去る', go: () => '何もせずに立ち去った。' },
      ],
    },
    {
      id: 'merchantGhost', title: '迷い商人の霊', icon: '👻', acts: [1, 2, 3],
      text: '半透明の商人が品物を広げている。「お代はゴールドで…生きている者のね」',
      choices: [
        { label: '45ゴールド払う', desc: 'アンコモンカード3枚から1枚選ぶ', cond: (run) => run.gold >= 45, go: (run, r, A) => { A.gold(-45); A.offerCards(r, 'uncommon', 3); return '商人は微笑んだ。'; } },
        { label: '立ち去る', go: () => '商人の姿は霧に溶けた。' },
      ],
    },
    {
      id: 'mirrorSpring', title: '鏡の泉', icon: '🪞', acts: [1, 2, 3],
      text: '水面に映ったあなたのデッキが、ゆらゆらと二重に見える。',
      choices: [
        { label: '覗き込む', desc: 'カード1枚を複製する', go: (run, r, A) => { A.pick('dup', 1); return '泉が輝いた。'; } },
        { label: '立ち去る', go: () => '泉をあとにした。' },
      ],
    },
    {
      id: 'voiceInFog', title: '霧の中の声', icon: '🌫', acts: [1, 2, 3],
      text: '「力が欲しいか？ 代わりに、少しだけ迷いをもらう」',
      choices: [
        { label: '受け入れる', desc: 'レアカード3枚から1枚選ぶ。呪い「疑念」を得る', go: (run, r, A) => { A.addCard('doubt'); A.offerCards(r, 'rare', 3); return '頭の奥に、冷たい声が残った。'; } },
        { label: '拒む', go: () => '声は笑いながら遠ざかった。' },
      ],
    },
    {
      id: 'trappedChest', title: '罠の宝箱', icon: '🧰', acts: [1, 2, 3],
      text: '豪華な宝箱。蓋の隙間に、鈍く光る針が見える。',
      choices: [
        { label: 'こじ開ける', desc: '75ゴールド。50%で10ダメージ', go: (run, r, A) => { A.gold(75); if (r.chance(0.5)) { A.loseHp(10); return '針が刺さった！ それでも75ゴールドを手に入れた。'; } return 'うまく開いた。75ゴールドを手に入れた。'; } },
        { label: '慎重に開ける', desc: '30ゴールド', go: (run, r, A) => { A.gold(30); return '中身の一部だけを取り出した。'; } },
      ],
    },
    {
      id: 'oldHermit', title: '焚き火の隠者', icon: '🔥', acts: [1, 2, 3],
      text: '老人が焚き火に当たっている。「座っていきなさい。話でもしよう」',
      choices: [
        { label: '休む', desc: 'HPを20回復', go: (run, r, A) => { A.heal(20); return '体が温まった。'; } },
        { label: '語らう', desc: 'ランダムなカード2枚を強化', go: (run, r, A) => { const n = A.upgradeRandom(r, null, 2); return n ? n + '枚のカードが強化された。' : '強化できるカードがなかった。'; } },
      ],
    },
    {
      id: 'rustyArmor', title: '錆びた鎧', icon: '🥋', acts: [1, 2],
      text: '戦士の亡骸のそばに、まだ使えそうな鎧が転がっている。',
      choices: [
        { label: '身に着ける', desc: '最大HP+7', go: (run, r, A) => { A.maxHp(7); return '体が少し頑丈になった気がする。'; } },
        { label: '売り物にする', desc: '55ゴールド', go: (run, r, A) => { A.gold(55); return '金具を外して懐にしまった。'; } },
      ],
    },
    {
      id: 'cursedTome', title: '呪いの書', icon: '📕', acts: [2, 3],
      text: '黒い表紙の本がひとりでに頁をめくっている。',
      choices: [
        { label: '読む', desc: 'カード1枚をランダムなカードに変化させる', go: (run, r, A) => { A.pick('transform', 1); return '頁の文字があなたのデッキに滲み込んだ。'; } },
        { label: '燃やす', desc: 'HPを5失い、カード1枚を削除', cond: (run) => run.hp > 5, go: (run, r, A) => { A.loseHp(5); A.pick('remove', 1); return '炎があなたの手を焦がした。'; } },
        { label: '無視する', go: () => '本を閉じて先へ進んだ。' },
      ],
    },
    {
      id: 'gambler', title: '賭博師', icon: '🎲', acts: [1, 2, 3],
      text: '「一勝負どうだい？ 勝てば倍以上にして返すぜ」',
      choices: [
        { label: '50ゴールド賭ける', desc: '50%で125ゴールド', cond: (run) => run.gold >= 50, go: (run, r, A) => { A.gold(-50); if (r.chance(0.5)) { A.gold(125); return '勝った！ 125ゴールドを手に入れた。'; } return '負けた…。'; } },
        { label: '断る', go: () => '賭博師は肩をすくめた。' },
      ],
    },
    {
      id: 'starDew', title: '星の雫', icon: '💧', acts: [2, 3],
      text: '天井から光る雫が滴っている。売人が瓶に集めていた。',
      choices: [
        { label: '70ゴールドで買う', desc: 'HP全回復', cond: (run) => run.gold >= 70, go: (run, r, A) => { A.gold(-70); A.heal(9999); return '全身に力がみなぎる。'; } },
        { label: '立ち去る', go: () => '先を急いだ。' },
      ],
    },
    {
      id: 'warriorGhost', title: '古の戦士の亡霊', icon: '⚔', acts: [1, 2, 3],
      text: '鎧の亡霊が剣を構える。「我に勝てば、この宝をやろう」',
      choices: [
        { label: '挑む', desc: 'エリートと戦う。勝てばレリック', go: (run, r, A) => { A.fightElite(); return '亡霊が襲いかかってきた！'; } },
        { label: '立ち去る', go: () => '亡霊は静かに消えた。' },
      ],
    },
    {
      id: 'trialOfFlame', title: '炎の試練', icon: '🕯', acts: [1, 2, 3],
      text: '燃え盛る輪をくぐれば、技が研ぎ澄まされるという。',
      choices: [
        { label: '輪をくぐる', desc: 'HPを7失い、ランダムなカード2枚を強化', cond: (run) => run.hp > 7, go: (run, r, A) => { A.loseHp(7); const n = A.upgradeRandom(r, null, 2); return '熱さに耐えた。' + n + '枚のカードが強化された。'; } },
        { label: '立ち去る', go: () => '炎を背に歩き出した。' },
      ],
    },
    {
      id: 'prayerHall', title: '祈りの間', icon: '🙏', acts: [1, 2, 3],
      text: '静かな祈りの間。心を整えれば、迷いが晴れるだろう。',
      choices: [
        { label: '瞑想する', desc: 'カード1枚を削除', go: (run, r, A) => { A.pick('remove', 1); return '心が軽くなった。'; } },
        { label: '休息する', desc: 'HPを最大の25%回復', go: (run, r, A) => { A.heal(Math.floor(run.maxHp * 0.25)); return 'しばし休んだ。'; } },
      ],
    },
    {
      id: 'wanderingSmith', title: '流れの鍛冶師', icon: '⚒', acts: [1, 2, 3],
      text: '「研ぎ直してやろうか。腕は確かだぜ」',
      choices: [
        { label: '頼む', desc: 'カード1枚を強化', go: (run, r, A) => { A.pick('upgrade', 1); return '鍛冶師は満足げに頷いた。'; } },
        { label: '35ゴールドで念入りに', desc: 'カード2枚を強化', cond: (run) => run.gold >= 35, go: (run, r, A) => { A.gold(-35); A.pick('upgrade', 2); return '鍛冶師は腕まくりをした。'; } },
      ],
    },
  ];
  G.EVENTS = {};
  for (const e of EV) G.EVENTS[e.id] = e;
  G.EVENT_LIST = EV;
})(globalThis.LS = globalThis.LS || {});
