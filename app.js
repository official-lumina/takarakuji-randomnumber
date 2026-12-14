'use strict';

const $ = id => document.getElementById(id);

const games = {
  'ロト7': { count: 7, max: 37 },
  'ロト6': { count: 6, max: 43 },
  'ミニロト': { count: 5, max: 31 },
  'ビンゴ5': {
    ranges: [
      [1,5], [6,10], [11,15], [16,20],
      [21,25], [26,30], [31,35], [36,40]
    ]
  },
  'ナンバーズ4': { digits: 4 },
  'ナンバーズ3': { digits: 3 }
};

let selectedLottery = null;
let busy = false;

const savedLottery = localStorage.getItem('lumina-home-lottery');
const savedEffect = localStorage.getItem('lumina-effect');

$('effectMode').value = savedEffect || 'roulette';
$('fixedEffect').checked = !!savedEffect;

$('menuButton').addEventListener('click', () => {
  $('navigation').classList.toggle('open');
});

$('navigation').querySelectorAll('a').forEach(link => {
  link.addEventListener('click', () => {
    $('navigation').classList.remove('open');
  });
});

function randomInt(min, max) {
  return Math.floor(Math.random() * (max - min + 1)) + min;
}

function makeUniqueNumbers(count, max) {
  const values = new Set();

  while (values.size < count) {
    values.add(randomInt(1, max));
  }

  return [...values].sort((a, b) => a - b);
}

function generateNumbers(name) {
  const game = games[name];

  if (game.digits) {
    return String(randomInt(0, 10 ** game.digits - 1))
      .padStart(game.digits, '0')
      .split('');
  }

  if (game.ranges) {
    return game.ranges.map(([min, max]) => randomInt(min, max));
  }

  return makeUniqueNumbers(game.count, game.max);
}

function selectLottery(name, scroll = true) {
  if (!games[name]) return;

  selectedLottery = name;

  document.querySelectorAll('.lottery-card').forEach(card => {
    card.classList.toggle(
      'selected',
      card.dataset.lottery === name
    );
  });

  $('selectionMessage').textContent = `${name}を選択しました。`;
  $('generatorLotteryName').textContent = name;
  $('generatorMessage').textContent = '準備完了！生成ボタンを押してね。';
  $('generateButton').disabled = false;

  $('numberResult').innerHTML =
    '<span class="result-placeholder">✦ READY ✦</span>';

  if ($('fixedLottery').checked) {
    localStorage.setItem('lumina-home-lottery', name);
  }

  if (scroll) {
    $('generator').scrollIntoView({ behavior: 'smooth' });
  }
}

document.querySelectorAll('.lottery-card').forEach(card => {
  card.addEventListener('click', () => {
    selectLottery(card.dataset.lottery);
  });
});

$('fixedLottery').addEventListener('change', event => {
  if (event.target.checked && selectedLottery) {
    localStorage.setItem('lumina-home-lottery', selectedLottery);
  } else {
    localStorage.removeItem('lumina-home-lottery');
  }
});

$('fixedEffect').addEventListener('change', event => {
  if (event.target.checked) {
    localStorage.setItem('lumina-effect', $('effectMode').value);
  } else {
    localStorage.removeItem('lumina-effect');
  }
});

$('effectMode').addEventListener('change', () => {
  if ($('fixedEffect').checked) {
    localStorage.setItem('lumina-effect', $('effectMode').value);
  }
});

function displayNumbers(numbers, name) {
  const result = $('numberResult');
  result.innerHTML = '';

  if (name === 'ビンゴ5') {
    result.classList.add('bingo-result');
    numbers.forEach((number, index) => {
      const ball = document.createElement('span');
      ball.className = 'number-ball';
      ball.textContent = number;
      ball.style.setProperty('--ball-index', index);
      result.appendChild(ball);
    });
  } else {
    result.classList.remove('bingo-result');
    numbers.forEach((number, index) => {
      const ball = document.createElement('span');
      ball.className = 'number-ball';
      ball.textContent = number;
      ball.style.setProperty('--ball-index', index);
      result.appendChild(ball);
    });
  }
}


const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));

let activeAnimation = null;

const skipButton = document.createElement('button');
skipButton.type = 'button';
skipButton.textContent = '演出をスキップ ⏭';
skipButton.style.cssText = `
  display:none;
  margin:16px auto;
  padding:11px 24px;
  border:1px solid #d9b66f;
  border-radius:24px;
  background:linear-gradient(135deg,#3b245d,#8b477f);
  color:#fff;
  font-weight:bold;
  cursor:pointer;
`;
$('numberResult').insertAdjacentElement('afterend', skipButton);

async function generate() {
  if (!selectedLottery || busy) return;

  busy = true;
  $('generateButton').disabled = true;

  const name = selectedLottery;
  const mode = $('effectMode').value;
  const result = $('numberResult');

  $('generatorMessage').textContent =
    mode === 'roulette'
      ? '✦ ルーレットが回転中！'
      : '✦ スロットが回転中！';

  result.innerHTML = '';
  result.classList.remove('mode-slot', 'mode-roulette');
  result.classList.add(`mode-${mode}`);

  const count = name === 'ビンゴ5'
    ? 8
    : games[name].digits || games[name].count;

  const balls = [];

  for (let i = 0; i < count; i++) {
    const ball = document.createElement('span');
    ball.className = `number-ball ${mode}-rolling`;
    ball.textContent = '0';
    result.appendChild(ball);
    balls.push(ball);
  }

  const finalNumbers = generateNumbers(name);
  const intervals = [];
  const timeouts = [];
  let completed = false;

  function finish(skipped = false) {
    if (completed) return;
    completed = true;

    intervals.forEach(clearInterval);
    timeouts.forEach(clearTimeout);

    displayNumbers(finalNumbers, name);
    updateShareButtons(name, finalNumbers);
    saveGeneratedNumbers(name, finalNumbers);

    $('generatorMessage').textContent = skipped
      ? '✦ 演出をスキップ！数字が決まりました！'
      : mode === 'roulette'
        ? '✦ ルーレット停止！数字が決まりました！'
        : '✦ スロット停止！数字がそろいました！';

    skipButton.style.display = 'none';
    $('generateButton').disabled = false;
    busy = false;
    activeAnimation = null;
  }

  activeAnimation = finish;
  skipButton.style.display = 'block';
  skipButton.onclick = () => {
    if (activeAnimation) activeAnimation(true);
  };

  if (mode === 'roulette') {
    intervals.push(setInterval(() => {
      balls.forEach(ball => {
        ball.textContent = randomInt(0, 9);
      });
    }, 65));

    timeouts.push(setTimeout(() => finish(false), 2200));
  } else {
    balls.forEach((ball, index) => {
      intervals.push(setInterval(() => {
        ball.textContent = randomInt(0, 9);
      }, 55));

      timeouts.push(setTimeout(() => {
        ball.textContent = finalNumbers[index];
        ball.classList.remove('slot-rolling');
        ball.classList.add('slot-stopped');

        if (index === balls.length - 1) {
          finish(false);
        }
      }, 900 + index * 450));
    });
  }
}


const saveRecommendButton = $('saveRecommendNumber');

if (saveRecommendButton) {
  saveRecommendButton.addEventListener('click', () => {
    const result = $('recommendNumberResult');
    const numbers = result.textContent
      .split('・')
      .map(value => value.trim())
      .filter(Boolean);

    if (!selectedLottery || !numbers.length) {
      alert('先におすすめ数字を生成してください。');
      return;
    }

    saveGeneratedNumbers(selectedLottery, numbers);
    alert('おすすめ数字をマイ数字帳に保存しました！');
  });
}

$('generateButton').addEventListener('click', generate);

if (savedLottery && games[savedLottery]) {
  $('fixedLottery').checked = true;
  selectLottery(savedLottery, false);
} else {
  $('fixedLottery').checked = false;
}

/* ===== LUMINA MY NUMBER BOOK ===== */

const BOOK_KEY = 'lumina-number-book-v1';
let bookTab = 'history';

function readBook() {
  try {
    const data = JSON.parse(localStorage.getItem(BOOK_KEY) || '[]');
    return Array.isArray(data) ? data : [];
  } catch {
    return [];
  }
}

function writeBook(items) {
  localStorage.setItem(BOOK_KEY, JSON.stringify(items));
  renderBook();
}

function saveGeneratedNumbers(name, numbers) {
  const items = readBook();

  items.unshift({
    id: crypto.randomUUID(),
    lottery: name,
    numbers: numbers.map(String),
    createdAt: new Date().toISOString(),
    favorite: false
  });

  writeBook(items.slice(0, 200));
}

function checkBookWinning(item) {
  const records = window.LUMINA_WINNING_RESULTS?.lotteries?.[item.lottery] || [];

  if (!records.length) return '公式当せんデータがありません。';

  const selected = item.numbers.map(String);
  const results = [];

  for (const record of records) {
    const winning = (record.numbers || []).map(String);
    const bonus = (record.bonus || []).map(String);

    let matched = 0;
    let bonusMatched = 0;
    let rank = '当せんなし';

    if (item.lottery === 'ナンバーズ3' || item.lottery === 'ナンバーズ4') {
      const digits = selected.join('').padStart(
        item.lottery === 'ナンバーズ3' ? 3 : 4, '0'
      );
      const winningDigits = winning.join('');
      if (digits === winningDigits) rank = 'ストレート一致';
      matched = digits === winningDigits ? winning.length : 0;
    } else {
      matched = selected.filter(number => winning.includes(number)).length;
      bonusMatched = selected.filter(number => bonus.includes(number)).length;

      if (item.lottery === 'ロト7') {
        if (matched === 7) rank = '1等相当';
        else if (matched === 6 && bonusMatched) rank = '2等相当';
        else if (matched === 6) rank = '3等相当';
        else if (matched === 5) rank = '4等相当';
        else if (matched === 4) rank = '5等相当';
        else if (matched === 3 && bonusMatched) rank = '6等相当';
      } else if (item.lottery === 'ロト6') {
        if (matched === 6) rank = '1等相当';
        else if (matched === 5 && bonusMatched) rank = '2等相当';
        else if (matched === 5) rank = '3等相当';
        else if (matched === 4) rank = '4等相当';
        else if (matched === 3) rank = '5等相当';
      } else if (item.lottery === 'ミニロト') {
        if (matched === 5) rank = '1等相当';
        else if (matched === 4 && bonusMatched) rank = '2等相当';
        else if (matched === 4) rank = '3等相当';
        else if (matched === 3) rank = '4等相当';
      }
    }

    if (rank !== '当せんなし') {
      results.push(
        `第${record.issue}回（${record.date}）｜${rank}｜本数字 ${matched}個一致｜ボーナス ${bonusMatched}個一致`
      );
    }
  }

  if (!results.length) {
    return `全${records.length}回を照合しました。該当する一致はありませんでした。`;
  }

  return `全${records.length}回中 ${results.length}回で一致しました。\n\n${results.slice(0, 10).join('\n')}` +
    (results.length > 10 ? `\nほか ${results.length - 10}件` : '');
}

function renderBook() {
  const list = $('bookList');
  const empty = $('bookEmpty');
  const items = readBook();

  const filtered = items.filter(item =>
    bookTab === 'favorites' ? item.favorite : true
  );

  list.innerHTML = '';
  empty.hidden = filtered.length > 0;

  empty.textContent = bookTab === 'favorites'
    ? 'お気に入りはまだありません。'
    : '生成履歴はまだありません。';

  filtered.forEach(item => {
    const card = document.createElement('article');
    card.className = 'book-card';

    const info = document.createElement('div');
    info.className = 'book-info';

    const title = document.createElement('strong');
    title.textContent = item.lottery;

    const date = document.createElement('small');
    date.textContent = new Date(item.createdAt).toLocaleString('ja-JP');

    const numbers = document.createElement('div');
    numbers.className = 'book-numbers';

    item.numbers.forEach(number => {
      const ball = document.createElement('span');
      ball.textContent = number;
      numbers.appendChild(ball);
    });

    const actions = document.createElement('div');
    actions.className = 'book-actions';

    const favorite = document.createElement('button');
    favorite.textContent = item.favorite ? '♥ お気に入り解除' : '♡ お気に入り';
    favorite.addEventListener('click', () => {
      const all = readBook();
      const target = all.find(entry => entry.id === item.id);
      if (target) target.favorite = !target.favorite;
      writeBook(all);
    });

    const restore = document.createElement('button');
    restore.textContent = 'この数字を表示';
    restore.addEventListener('click', () => {
      selectLottery(item.lottery);
      displayNumbers(item.numbers, item.lottery);
      updateShareButtons(item.lottery, item.numbers);
      $('generatorMessage').textContent = '✦ 保存した数字を表示中です！';
    });

    const check = document.createElement('button');
    check.textContent = '当せん照合';
    check.addEventListener('click', () => {
      let result = card.querySelector('.book-winning-result');
      if (!result) {
        result = document.createElement('p');
        result.className = 'book-winning-result';
        card.appendChild(result);
      }
      const report = checkBookWinning(item);
      result.textContent = report;

      const historyKey = 'lumina-winning-check-history-v1';
      let history = [];

      try {
        history = JSON.parse(localStorage.getItem(historyKey) || '[]');
        if (!Array.isArray(history)) history = [];
      } catch {
        history = [];
      }

      history.unshift({
        bookId: item.id,
        lottery: item.lottery,
        numbers: item.numbers,
        checkedAt: new Date().toISOString(),
        report
      });

      localStorage.setItem(historyKey, JSON.stringify(history.slice(0, 200)));
      renderWinningCheckHistory();

      let saved = card.querySelector('.book-winning-saved');
      if (!saved) {
        saved = document.createElement('small');
        saved.className = 'book-winning-saved';
        card.appendChild(saved);
      }
      saved.textContent = '✓ 照合結果を履歴に保存しました';
    });

    const remove = document.createElement('button');
    remove.textContent = '削除';
    remove.addEventListener('click', () => {
      if (!confirm('この記録を削除しますか？')) return;
      writeBook(readBook().filter(entry => entry.id !== item.id));
    });

    actions.append(restore, favorite, check, remove);
    info.append(title, date);
    card.append(info, numbers, actions);
    list.appendChild(card);
  });
}

document.querySelectorAll('.book-tab').forEach(button => {
  button.addEventListener('click', () => {
    bookTab = button.dataset.tab;

    document.querySelectorAll('.book-tab').forEach(tab => {
      tab.classList.toggle('active', tab === button);
    });

    renderBook();
  });
});

renderBook();


/* ===== LUMINA NUMBER ANALYSIS ===== */

function renderNumberAnalysis() {
  const lottery = $('analysisLottery');
  const summary = $('analysisSummary');
  const results = $('analysisResults');
  const ranking = $('analysisRanking');
  const period = $('analysisPeriod');

  if (!lottery || !summary || !results) return;

  const name = lottery.value;
  const game = games[name];
  const allRecords = window.LUMINA_WINNING_RESULTS?.lotteries?.[name] || [];
  const limit = period?.value === 'all' ? allRecords.length : Number(period.value);
  const records = allRecords.slice(0, limit);
  const counts = new Map();
  let total = 0;

  records.forEach(item => {
    (item.numbers || []).forEach(value => {
      const values = game.digits ? String(value).split('') : [String(value)];
      values.forEach(number => {
        counts.set(number, (counts.get(number) || 0) + 1);
        total++;
      });
    });
  });

  let labels = [];

  if (game.ranges) {
    labels = game.ranges.flatMap(([min, max]) =>
      Array.from({length: max - min + 1}, (_, i) => String(min + i))
    );
  } else if (game.digits) {
    labels = Array.from({length: 10}, (_, i) => String(i));
  } else {
    labels = Array.from({length: game.max}, (_, i) => String(i + 1));
  }

  summary.textContent =
    `公式当せんデータ：${records.length}回分 ／ 数字の記録：${total}個`;

  results.innerHTML = '';

  if (!records.length) {
    results.textContent = '公式当せんデータがありません。';
    if (ranking) ranking.innerHTML = '';
    return;
  }

  const sorted = labels
    .map(number => ({number, count: counts.get(number) || 0}))
    .sort((a, b) => b.count - a.count || Number(a.number) - Number(b.number));

  if (ranking) {
    ranking.innerHTML = '<h3>出現回数ランキング</h3>';

    sorted.forEach((item, index) => {
      const row = document.createElement('div');
      row.className = 'analysis-rank-row';

      const rank = document.createElement('span');
      rank.className = 'analysis-rank-position';
      rank.textContent = `${index + 1}位`;

      const number = document.createElement('strong');
      number.className = 'analysis-rank-number';
      number.textContent = item.number;

      const count = document.createElement('span');
      count.className = 'analysis-rank-count';
      count.textContent = `${item.count}回`;

      row.append(rank, number, count);
      ranking.appendChild(row);
    });
  }


  const bonusSummary = $('bonusAnalysisSummary');
  const bonusResults = $('bonusAnalysisResults');

  if (bonusSummary && bonusResults) {
    bonusResults.innerHTML = '';

    const bonusRecords = records.filter(item =>
      Array.isArray(item.bonus) && item.bonus.length
    );
    const bonusCounts = new Map();
    let bonusTotal = 0;

    bonusRecords.forEach(item => {
      item.bonus.forEach(value => {
        const number = String(value);
        bonusCounts.set(number, (bonusCounts.get(number) || 0) + 1);
        bonusTotal++;
      });
    });

    if (!bonusRecords.length) {
      bonusSummary.textContent = 'この宝くじにはボーナス数字がありません。';
    } else {
      bonusSummary.textContent =
        `ボーナス数字：${bonusRecords.length}回分 ／ 記録：${bonusTotal}個`;

      const bonusLabels = labels;
      const maxBonusCount = Math.max(
        1, ...bonusLabels.map(label => bonusCounts.get(label) || 0)
      );

      bonusLabels.forEach(label => {
        const count = bonusCounts.get(label) || 0;
        const row = document.createElement('div');
        row.className = 'analysis-row';

        const number = document.createElement('span');
        number.className = 'analysis-number';
        number.textContent = label;

        const track = document.createElement('div');
        track.className = 'analysis-track';

        const bar = document.createElement('div');
        bar.className = 'analysis-bar';
        bar.style.width = `${count / maxBonusCount * 100}%`;

        const value = document.createElement('span');
        value.className = 'analysis-count';
        value.textContent = `${count}回`;

        track.appendChild(bar);
        row.append(number, track, value);
        bonusResults.appendChild(row);
      });
    }
  }


  const paritySummary = $('parityAnalysisSummary');
  const parityResults = $('parityAnalysisResults');

  if (paritySummary && parityResults) {
    let odd = 0;
    let even = 0;

    records.forEach(item => {
      (item.numbers || []).forEach(value => {
        const values = game.digits ? String(value).split('') : [value];
        values.forEach(number => {
          if (Number(number) % 2 === 0) even++;
          else odd++;
        });
      });
    });

    const parityTotal = odd + even;
    const oddRate = parityTotal ? (odd / parityTotal * 100).toFixed(1) : '0.0';
    const evenRate = parityTotal ? (even / parityTotal * 100).toFixed(1) : '0.0';

    paritySummary.textContent =
      `対象数字：${parityTotal}個 ／ 奇数 ${oddRate}% ／ 偶数 ${evenRate}%`;

    parityResults.innerHTML = '';

    [
      {label: '奇数', count: odd, rate: oddRate},
      {label: '偶数', count: even, rate: evenRate}
    ].forEach(item => {
      const row = document.createElement('div');
      row.className = 'analysis-row';

      const label = document.createElement('span');
      label.className = 'analysis-number';
      label.textContent = item.label;

      const track = document.createElement('div');
      track.className = 'analysis-track';

      const bar = document.createElement('div');
      bar.className = 'analysis-bar';
      bar.style.width = `${item.rate}%`;

      const value = document.createElement('span');
      value.className = 'analysis-count';
      value.textContent = `${item.count}個 (${item.rate}%)`;

      track.appendChild(bar);
      row.append(label, track, value);
      parityResults.appendChild(row);
    });
  }


  const sumSummary = $('sumAnalysisSummary');
  const sumResults = $('sumAnalysisResults');

  if (sumSummary && sumResults) {
    const sums = records.map(item =>
      (item.numbers || []).reduce((total, value) => {
        const values = game.digits ? String(value).split('') : [value];
        return total + values.reduce((subtotal, number) => subtotal + Number(number), 0);
      }, 0)
    );

    if (!sums.length) {
      sumSummary.textContent = '集計できるデータがありません。';
      sumResults.innerHTML = '';
    } else {
      const total = sums.reduce((a, b) => a + b, 0);
      const average = total / sums.length;
      const minimum = Math.min(...sums);
      const maximum = Math.max(...sums);

      sumSummary.textContent =
        `平均：${average.toFixed(1)} ／ 最小：${minimum} ／ 最大：${maximum}`;

      const distribution = new Map();
      sums.forEach(value => {
        distribution.set(value, (distribution.get(value) || 0) + 1);
      });

      sumResults.innerHTML = '';

      [...distribution.entries()]
        .sort((a, b) => a[0] - b[0])
        .forEach(([value, count]) => {
          const row = document.createElement('div');
          row.className = 'analysis-row';

          const number = document.createElement('span');
          number.className = 'analysis-number';
          number.textContent = String(value);

          const track = document.createElement('div');
          track.className = 'analysis-track';

          const bar = document.createElement('div');
          bar.className = 'analysis-bar';
          bar.style.width = `${count / Math.max(...distribution.values()) * 100}%`;

          const label = document.createElement('span');
          label.className = 'analysis-count';
          label.textContent = `${count}回`;

          track.appendChild(bar);
          row.append(number, track, label);
          sumResults.appendChild(row);
        });
    }
  }


  const recommendButton = $('recommendNumberButton');
  const recommendResult = $('recommendNumberResult');
  const recommendHistoryList = $('recommendHistoryList');
  const recommendHistoryKey = 'lumina-recommend-history-v1';

  const renderRecommendHistory = () => {
    if (!recommendHistoryList) return;

    let history = [];
    try {
      history = JSON.parse(localStorage.getItem(recommendHistoryKey) || '[]');
      if (!Array.isArray(history)) history = [];
    } catch {
      history = [];
    }

    recommendHistoryList.innerHTML = '';

    history.slice(0, 10).forEach(item => {
      const entry = document.createElement('div');
      entry.className = 'recommend-history-item';

      const title = document.createElement('strong');
      title.textContent = item.lottery;

      const numbers = document.createElement('span');
      numbers.textContent = item.numbers.join('・');

      const date = document.createElement('small');
      date.textContent = new Date(item.createdAt).toLocaleString('ja-JP');

      const actions = document.createElement('div');
      actions.className = 'recommend-history-actions';

      const restore = document.createElement('button');
      restore.textContent = 'この数字を表示';
      restore.addEventListener('click', () => {
        selectLottery(item.lottery);
        displayNumbers(item.numbers, item.lottery);
        updateShareButtons(item.lottery, item.numbers);
        $('generatorMessage').textContent = '✦ おすすめ履歴の数字を表示中です！';
      });

      const remove = document.createElement('button');
      remove.textContent = '履歴から削除';
      remove.addEventListener('click', () => {
        const updated = history.filter(record => record !== item);
        localStorage.setItem(recommendHistoryKey, JSON.stringify(updated));
        renderRecommendHistory();


      });

      const save = document.createElement('button');
      save.textContent = 'マイ数字帳に保存';
      save.addEventListener('click', () => {
        saveGeneratedNumbers(item.lottery, item.numbers);
        alert('マイ数字帳に保存しました！');
      });

      actions.append(restore, save, remove);
      entry.append(title, numbers, date, actions);
      recommendHistoryList.appendChild(entry);
    });
  };

  renderRecommendHistory();

  const clearRecommendHistoryButton = $('clearRecommendHistory');
  if (clearRecommendHistoryButton) {
    clearRecommendHistoryButton.onclick = () => {
      if (!confirm('おすすめ生成履歴をすべて削除しますか？')) return;
      localStorage.removeItem(recommendHistoryKey);
      renderRecommendHistory();
    };
  }

  if (recommendButton && recommendResult) {
    recommendButton.onclick = () => {
      const pickWeighted = candidates => {
        const weighted = candidates.map(value => ({
          value,
          weight: (counts.get(String(value)) || 0) + 1
        }));
        const total = weighted.reduce((sum, item) => sum + item.weight, 0);
        let target = Math.random() * total;

        for (const item of weighted) {
          target -= item.weight;
          if (target <= 0) return item.value;
        }
        return weighted[weighted.length - 1].value;
      };

      const pickCount = {
        'ロト7': 7,
        'ロト6': 6,
        'ミニロト': 5,
        'ビンゴ5': 8,
        'ナンバーズ3': 3,
        'ナンバーズ4': 4
      }[name];

      let result = [];

      if (name === 'ナンバーズ3' || name === 'ナンバーズ4') {
        const digits = Array.from({length: 10}, (_, i) => String(i));
        for (let i = 0; i < pickCount; i++) {
          result.push(pickWeighted(digits));
        }
      } else if (name === 'ビンゴ5') {
        for (let group = 0; group < 8; group++) {
          const start = group * 5 + 1;
          const candidates = Array.from({length: 5}, (_, i) => start + i)
            .filter(value => labels.includes(String(value)));
          if (candidates.length) result.push(pickWeighted(candidates));
        }
      } else {
        const candidates = labels.map(Number);
        while (result.length < pickCount && candidates.length) {
          const selected = pickWeighted(candidates);
          result.push(selected);
          candidates.splice(candidates.indexOf(selected), 1);
        }
        result.sort((a, b) => a - b);
      }

      recommendResult.textContent = result.join('・');
      const history = JSON.parse(
        localStorage.getItem(recommendHistoryKey) || '[]'
      );

      history.unshift({
        lottery: name,
        numbers: result.map(String),
        createdAt: new Date().toISOString()
      });

      localStorage.setItem(
        recommendHistoryKey,
        JSON.stringify(history.slice(0, 10))
      );

      renderRecommendHistory();

    };
  }

  const maxCount = Math.max(1, ...labels.map(label => counts.get(label) || 0));

  labels.forEach(label => {
    const count = counts.get(label) || 0;
    const row = document.createElement('div');
    row.className = 'analysis-row';

    const number = document.createElement('span');
    number.className = 'analysis-number';
    number.textContent = label;

    const track = document.createElement('div');
    track.className = 'analysis-track';

    const bar = document.createElement('div');
    bar.className = 'analysis-bar';
    bar.style.width = `${count / maxCount * 100}%`;

    const value = document.createElement('span');
    value.className = 'analysis-count';
    value.textContent = `${count}回`;

    track.appendChild(bar);
    row.append(number, track, value);
    results.appendChild(row);
  });
}

if ($('analysisLottery')) {
  $('analysisLottery').addEventListener('change', renderNumberAnalysis);
  $('analysisPeriod')?.addEventListener('change', renderNumberAnalysis);
  renderNumberAnalysis();
}

/* ===== END LUMINA NUMBER ANALYSIS ===== */

/* ===== MOBILE NAVIGATION ===== */

const menuButton = document.getElementById('menuButton');
const navigation = document.getElementById('navigation');

if (menuButton && navigation) {
  menuButton.addEventListener('click', () => {
    const isOpen = navigation.classList.toggle('menu-open');
    menuButton.setAttribute('aria-expanded', String(isOpen));
    menuButton.textContent = isOpen ? '✕' : '☰';
  });

  navigation.querySelectorAll('a').forEach(link => {
    link.addEventListener('click', () => {
      navigation.classList.remove('menu-open');
      menuButton.setAttribute('aria-expanded', 'false');
      menuButton.textContent = '☰';
    });
  });
}

/* ===== LUMINA NUMBER SHARE ===== */

let latestShareText = '';

function updateShareButtons(name, numbers) {
  latestShareText =
    `宝くじ数字ラボ LUMINA\n${name}\n${numbers.join(' ・ ')}\nルミナと楽しむ数字選び ✦`;

  const buttons = $('shareButtons');
  if (buttons) buttons.hidden = false;
}

$('shareX')?.addEventListener('click', () => {
  const url = 'https://twitter.com/intent/tweet?text=' +
    encodeURIComponent(latestShareText);
  window.open(url, '_blank', 'noopener,noreferrer');
});

$('shareLine')?.addEventListener('click', () => {
  const url = 'https://social-plugins.line.me/lineit/share?text=' +
    encodeURIComponent(latestShareText);
  window.open(url, '_blank', 'noopener,noreferrer');
});

$('shareCopy')?.addEventListener('click', async () => {
  try {
    await navigator.clipboard.writeText(latestShareText);
    $('generatorMessage').textContent = '✦ 数字をコピーしました！';
  } catch {
    $('generatorMessage').textContent =
      'コピーできませんでした。ブラウザの権限を確認してください。';
  }
});

/* ===== ADDITIONAL SNS SHARING ===== */

function openLuminaShare(url) {
  if (!latestShareText) return;
  window.open(url, '_blank', 'noopener,noreferrer');
}

$('shareThreads')?.addEventListener('click', () => {
  openLuminaShare(
    'https://www.threads.com/intent/post?text=' +
    encodeURIComponent(latestShareText)
  );
});

$('shareBluesky')?.addEventListener('click', () => {
  openLuminaShare(
    'https://bsky.app/intent/compose?text=' +
    encodeURIComponent(latestShareText)
  );
});

$('shareWhatsApp')?.addEventListener('click', () => {
  openLuminaShare(
    'https://wa.me/?text=' +
    encodeURIComponent(latestShareText)
  );
});

$('shareOther')?.addEventListener('click', async () => {
  if (!latestShareText) return;

  if (navigator.share) {
    try {
      await navigator.share({
        title: 'LUMINA NUMBER LAB',
        text: latestShareText
      });
    } catch (error) {
      if (error.name !== 'AbortError') {
        $('generatorMessage').textContent =
          '共有を開始できませんでした。';
      }
    }
  } else {
    try {
      await navigator.clipboard.writeText(latestShareText);
      $('generatorMessage').textContent =
        '✦ 共有用の数字をコピーしました！';
    } catch {
      $('generatorMessage').textContent =
        'コピーできませんでした。';
    }
  }
});

/* ===== MAIN SNS SHARE ===== */

$('shareInstagram')?.addEventListener('click', async () => {
  if (!latestShareText) return;

  try {
    await navigator.clipboard.writeText(latestShareText);
    $('generatorMessage').textContent =
      '✦ 共有文をコピーしました！Instagramに貼り付けてね。';
    window.open('https://www.instagram.com/', '_blank', 'noopener,noreferrer');
  } catch {
    $('generatorMessage').textContent =
      '共有文をコピーできませんでした。';
  }
});

$('shareFacebook')?.addEventListener('click', () => {
  if (!latestShareText) return;

  const url = 'https://www.facebook.com/sharer/sharer.php?u=' +
    encodeURIComponent(location.href);

  window.open(url, '_blank', 'noopener,noreferrer');
});

$('shareEmail')?.addEventListener('click', () => {
  if (!latestShareText) return;

  const url = 'mailto:?subject=' +
    encodeURIComponent('LUMINAで数字を生成したよ！') +
    '&body=' + encodeURIComponent(latestShareText);

  location.href = url;
});

$('shareTelegram')?.addEventListener('click', () => {
  openLuminaShare(
    'https://t.me/share/url?url=' +
    encodeURIComponent(location.href) +
    '&text=' + encodeURIComponent(latestShareText)
  );
});

$('shareReddit')?.addEventListener('click', () => {
  openLuminaShare(
    'https://www.reddit.com/submit?title=' +
    encodeURIComponent('LUMINAで数字を生成！') +
    '&url=' + encodeURIComponent(location.href)
  );
});

/* ===== CLOSE SHARE MENU ON OUTSIDE TAP ===== */

document.addEventListener('click', event => {
  document.querySelectorAll('.share-more[open]').forEach(menu => {
    if (!menu.contains(event.target)) {
      menu.removeAttribute('open');
    }
  });
});

/* ===== LUMINA WINNING NUMBER SEARCH ===== */
(() => {
  const lotterySelect = $('winningLottery');
  const issueInput = $('winningIssue');
  const searchButton = $('winningSearchButton');
  const resultArea = $('winningSearchResult');

  if (!lotterySelect || !searchButton || !resultArea) return;

  let currentIndex = 0;

  const renderRecord = (index) => {
    const lottery = lotterySelect.value;
    const records = window.LUMINA_WINNING_RESULTS?.lotteries?.[lottery] || [];

    resultArea.replaceChildren();

    if (!records.length || index < 0 || index >= records.length) {
      resultArea.textContent = '該当する当せん番号データがありません。';
      return;
    }

    currentIndex = index;
    const record = records[currentIndex];

    const card = document.createElement('div');
    card.className = 'winning-search-card';

    const heading = document.createElement('h4');
    heading.textContent = `${lottery} 第${record.issue}回`;

    const date = document.createElement('p');
    date.textContent = `抽せん日：${record.date}`;

    const numbers = document.createElement('div');
    numbers.className = 'winning-search-numbers';

    (record.numbers || []).forEach(number => {
      const ball = document.createElement('span');
      ball.className = 'winning-number-ball';
      ball.textContent = String(number);
      numbers.appendChild(ball);
    });

    card.append(heading, date, numbers);

    if (record.bonus?.length) {
      const bonus = document.createElement('p');
      bonus.textContent = `ボーナス数字：${record.bonus.join('・')}`;
      card.appendChild(bonus);
    }

    const navigation = document.createElement('div');
    navigation.className = 'winning-history-navigation';

    const previous = document.createElement('button');
    previous.textContent = '← 前の回';
    previous.disabled = currentIndex >= records.length - 1;
    previous.addEventListener('click', () => renderRecord(currentIndex + 1));

    const next = document.createElement('button');
    next.textContent = '次の回 →';
    next.disabled = currentIndex <= 0;
    next.addEventListener('click', () => renderRecord(currentIndex - 1));

    navigation.append(previous, next);
    card.appendChild(navigation);
    resultArea.appendChild(card);

    issueInput.value = record.issue;
  };

  searchButton.addEventListener('click', () => {
    const records = window.LUMINA_WINNING_RESULTS?.lotteries?.[lotterySelect.value] || [];
    const issue = issueInput.value.trim();

    if (!issue) {
      renderRecord(0);
      return;
    }

    const index = records.findIndex(item => String(item.issue) === issue);

    if (index === -1) {
      resultArea.textContent = `${lotterySelect.value} 第${issue}回のデータが見つかりません。`;
      return;
    }

    renderRecord(index);
  });

  lotterySelect.addEventListener('change', () => {
    issueInput.value = '';
    renderRecord(0);
  });

  renderRecord(0);
})();

/* ===== LUMINA WINNING CHECK HISTORY ===== */

function renderWinningCheckHistory() {
  const list = $('winningCheckHistoryList');
  if (!list) return;

  const key = 'lumina-winning-check-history-v1';
  let history = [];

  try {
    history = JSON.parse(localStorage.getItem(key) || '[]');
    if (!Array.isArray(history)) history = [];
  } catch {
    history = [];
  }

  let clearButton = list.parentElement.querySelector('.winning-check-history-clear');

  if (!clearButton) {
    clearButton = document.createElement('button');
    clearButton.className = 'winning-check-history-clear';
    clearButton.textContent = '全履歴を削除';
    list.parentElement.insertBefore(clearButton, list);
  }

  clearButton.disabled = history.length === 0;
  clearButton.onclick = () => {
    if (!history.length) return;
    if (!confirm('当せん照合履歴をすべて削除しますか？')) return;
    localStorage.removeItem(key);
    renderWinningCheckHistory();
  };

  list.replaceChildren();

  if (!history.length) {
    const empty = document.createElement('p');
    empty.textContent = 'まだ照合履歴はありません。';
    list.appendChild(empty);
    return;
  }

  history.forEach((item, index) => {
    const entry = document.createElement('article');
    entry.className = 'winning-check-history-item';

    const title = document.createElement('strong');
    title.textContent = `${item.lottery}：${(item.numbers || []).join('・')}`;

    const date = document.createElement('small');
    date.textContent = new Date(item.checkedAt).toLocaleString('ja-JP');

    const report = document.createElement('p');
    report.textContent = item.report;

    const remove = document.createElement('button');
    remove.textContent = 'この履歴を削除';
    remove.addEventListener('click', () => {
      const latest = JSON.parse(localStorage.getItem(key) || '[]');
      latest.splice(index, 1);
      localStorage.setItem(key, JSON.stringify(latest));
      renderWinningCheckHistory();
    });

    entry.append(title, date, report, remove);
    list.appendChild(entry);
  });
}

renderWinningCheckHistory();
