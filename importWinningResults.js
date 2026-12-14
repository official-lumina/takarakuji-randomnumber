'use strict';

const fs = require('node:fs/promises');
const path = require('node:path');

const BASE = 'https://www.mizuhobank.co.jp/retail/takarakuji/';
const OUTPUT = path.join(__dirname, '..', 'data', 'winning-results.json');

const games = {
  'ロト7': { path: 'loto/loto7/csv/', file: 'loto7.csv', prefix: '3', type: 'loto7' },
  'ロト6': { path: 'loto/loto6/csv/', file: 'loto6.csv', prefix: '2', type: 'loto6' },
  'ミニロト': { path: 'loto/miniloto/csv/', file: 'miniloto.csv', prefix: '1', type: 'miniloto' },
  'ビンゴ5': { path: 'bingo/bingo5/csv/', file: 'bingo5.csv', prefix: '4', type: 'bingo5' },
  'ナンバーズ3': { path: 'numbers/csv/', file: 'numbers.csv', prefix: '0', type: 'numbers3' },
  'ナンバーズ4': { path: 'numbers/csv/', file: 'numbers.csv', prefix: '0', type: 'numbers4' }
};

const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));

async function fetchText(url) {
  const response = await fetch(url);
  if (!response.ok) throw new Error(`HTTP ${response.status}: ${url}`);
  const buffer = Buffer.from(await response.arrayBuffer());
  return new TextDecoder('shift_jis').decode(buffer);
}

function normalize(text) {
  return text
    .replace(/[Ａ-Ｚａ-ｚ０-９]/g, c =>
      String.fromCharCode(c.charCodeAt(0) - 65248)
    )
    .replace(/　/g, '')
    .trim();
}

function parseDate(text) {
  const match = text.match(/令和(\d+)年(\d+)月(\d+)日/);
  if (!match) throw new Error(`日付を解析できません: ${text}`);
  return `${2018 + Number(match[1])}-${String(match[2]).padStart(2, '0')}-${String(match[3]).padStart(2, '0')}`;
}

function parseAnnual(csv, prefix) {
  return csv.split(new RegExp(`(?=A5${prefix}\\s)`))
    .filter(block => block.startsWith(`A5${prefix}`))
    .map(block => {
      const match = block.match(/第(\d+)回[^,\r\n]*,[^,\r\n]*,(令和\d+年\d+月\d+日)/);
      if (!match) return null;
      return {
        issue: match[1],
        date: parseDate(match[2])
      };
    })
    .filter(Boolean);
}

function parseDetail(csv, gameType, issue, date) {
  const rows = normalize(csv).split(/\r?\n/)
    .map(line => line.split(/\s*,\s*/));

  const findRow = label => rows.find(row => normalize(row[0] || '') === normalize(label));

  if (gameType === 'numbers3' || gameType === 'numbers4') {
    const label = gameType === 'numbers3'
      ? 'ナンバーズ３抽せん数字'
      : 'ナンバーズ４抽せん数字';
    const row = findRow(label);
    if (!row || !/^\d+$/.test(row[1] || '')) {
      throw new Error(`${label}が見つかりません: 第${issue}回`);
    }
    return {
      issue: Number(issue),
      date,
      numbers: (row[1] || '').split('').map(Number),
      bonus: []
    };
  }

  const label = gameType === 'bingo5'
    ? 'ビンゴ５抽せん数字'
    : '本数字';
  const row = findRow(label);

  if (!row) throw new Error(`${label}が見つかりません: 第${issue}回`);

  const values = row.slice(1).filter(value => /^\d+$/.test(value));
  const bonusIndex = values.length - (
    gameType === 'loto7' ? 2 :
    gameType === 'loto6' || gameType === 'miniloto' ? 1 : 0
  );

  const numbers = gameType === 'bingo5'
    ? values.map(Number)
    : values.slice(0, bonusIndex).map(Number);

  const bonus = gameType === 'bingo5'
    ? []
    : values.slice(bonusIndex).map(Number);

  return { issue: Number(issue), date, numbers, bonus };
}

async function mapLimit(items, limit, callback) {
  const output = new Array(items.length);
  let next = 0;

  async function worker() {
    while (true) {
      const index = next++;
      if (index >= items.length) return;
      output[index] = await callback(items[index], index);
    }
  }

  await Promise.all(
    Array.from({ length: Math.min(limit, items.length) }, worker)
  );

  return output;
}

async function main() {
  const result = {
    source: 'みずほ銀行公式',
    updatedAt: new Date().toISOString(),
    lotteries: {}
  };

  const annualCache = new Map();

  for (const [name, config] of Object.entries(games)) {
    console.log(`取得中: ${name}`);

    const annualKey = config.path + config.file;
    if (!annualCache.has(annualKey)) {
      annualCache.set(
        annualKey,
        await fetchText(BASE + annualKey)
      );
    }

    const issues = parseAnnual(
      annualCache.get(annualKey),
      config.prefix
    );

    const records = await mapLimit(issues, 4, async item => {
      const filename = `A10${config.prefix}${item.issue}.CSV`;
      const detail = await fetchText(BASE + config.path + filename);
      await sleep(80);
      return parseDetail(detail, config.type, item.issue, item.date);
    });

    result.lotteries[name] = records;
    console.log(`  ${records.length}件取得`);
  }

  await fs.mkdir(path.dirname(OUTPUT), { recursive: true });
  await fs.writeFile(OUTPUT, JSON.stringify(result, null, 2) + '\n');

  const jsOutput = path.join(__dirname, '..', 'data', 'winning-results.js');
  await fs.writeFile(
    jsOutput,
    'window.LUMINA_WINNING_RESULTS = ' + JSON.stringify(result) + ';\n'
  );

  console.log('\n取り込み完了:', OUTPUT);
  console.log(
    '合計:',
    Object.values(result.lotteries).reduce((sum, rows) => sum + rows.length, 0),
    '件'
  );
}

main().catch(error => {
  console.error('\n取り込み失敗:', error.message);
  process.exitCode = 1;
});
