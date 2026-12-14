// ui/merge.js 시험: 병합 편집기의 줄 모델(A·B·출력 칸에 그릴 줄). 저장소 뿌리에서 `node tests/ui/merge.test.mjs` 로 돌린다.
// 칸은 보이는 줄만 그리므로(가상 목록) 줄 번호·덩어리 범위·자리 표시는 모두 이 모델이 정한다.
import assert from 'node:assert/strict';
import { paneRows, outputRows, buildOutput } from '../../ui/merge.js';

const results = [];

function test(name, fn) {
  try {
    fn();
    results.push([name, null]);
  } catch (error) {
    results.push([name, error]);
  }
}

/** top · 충돌 0(A 두 줄, B 한 줄) · mid · 충돌 1(A 비움, B 한 줄) · end */
const FILE = {
  segments: [
    { kind: 'common', lines: ['top'] },
    { kind: 'conflict', a: ['a1', 'a2'], base: [], b: ['b1'] },
    { kind: 'common', lines: ['mid'] },
    { kind: 'conflict', a: [], base: [], b: ['b2'] },
    { kind: 'common', lines: ['end'] },
  ],
  aLabel: 'HEAD',
  bLabel: 'feature',
  newline: '\n',
  endsWithNewline: true,
};

const undecided = () => [
  { order: [], a: [true, true], b: [true] },
  { order: [], a: [], b: [true] },
];

const texts = (rows) => rows.map((r) => r.text);

test('A 칸: 줄 번호는 A 판 기준으로 이어진다', () => {
  const { rows } = paneRows(FILE, undecided(), 'a');
  assert.deepEqual(texts(rows), ['top', 'a1', 'a2', 'mid', '(이 쪽은 이 줄들을 지웠습니다)', 'end']);
  assert.deepEqual(rows.map((r) => r.number ?? null), [1, 2, 3, 4, null, 5]);
  assert.deepEqual(rows.map((r) => r.conflict), [-1, 0, 0, -1, 1, -1]);
});

test('B 칸: 줄 번호는 B 판 기준이다', () => {
  const { rows } = paneRows(FILE, undecided(), 'b');
  assert.deepEqual(texts(rows), ['top', 'b1', 'mid', 'b2', 'end']);
  assert.deepEqual(rows.map((r) => r.number), [1, 2, 3, 4, 5]);
});

test('덩어리 범위는 [start, end) 행 번호다', () => {
  assert.deepEqual(paneRows(FILE, undecided(), 'a').blocks, [{ conflict: 0, start: 1, end: 3 }, { conflict: 1, start: 4, end: 5 }]);
  assert.deepEqual(paneRows(FILE, undecided(), 'b').blocks, [{ conflict: 0, start: 1, end: 2 }, { conflict: 1, start: 3, end: 4 }]);
});

test('줄 체크: 고르지 않은 쪽은 꺼짐, 고른 쪽은 켠 줄만', () => {
  const choices = undecided();
  choices[0] = { order: ['a'], a: [true, false], b: [true] };
  const a = paneRows(FILE, choices, 'a').rows;
  assert.deepEqual([a[1].check, a[2].check], [true, false]);
  assert.deepEqual([a[1].line, a[2].line], [0, 1]);
  const b = paneRows(FILE, choices, 'b').rows;
  assert.equal(b[1].check, false);
});

test('지운 쪽 자리 표시는 고르면 그 쪽 색을 띤다', () => {
  const choices = undecided();
  assert.equal(paneRows(FILE, choices, 'a').rows[4].side, null);
  assert.equal(paneRows(FILE, choices, 'a').rows[4].placeholder, true);
  choices[1] = { order: ['a'], a: [], b: [true] };
  assert.equal(paneRows(FILE, choices, 'a').rows[4].side, 'a');
});

test('출력: 고르지 않은 덩어리는 안내 줄 하나', () => {
  const rows = outputRows(FILE, undecided());
  assert.deepEqual(texts(rows), ['top', '── 충돌 1: 위에서 A 나 B 를 고르세요 ──', 'mid', '── 충돌 2: 위에서 A 나 B 를 고르세요 ──', 'end']);
  assert.deepEqual(rows.map((r) => r.unresolved ?? false), [false, true, false, true, false]);
  assert.deepEqual(rows.map((r) => r.number ?? null), [1, null, 2, null, 3]);
});

test('출력: 고른 차례대로 켠 줄만 잇고, 다 끄면 빈 자리 표시', () => {
  const choices = [
    { order: ['b', 'a'], a: [false, true], b: [true] },
    { order: ['a'], a: [], b: [true] },
  ];
  const rows = outputRows(FILE, choices);
  assert.deepEqual(texts(rows), ['top', 'b1', 'a2', 'mid', '(지운 쪽을 골라 이 자리는 비웁니다)', 'end']);
  assert.deepEqual(rows.map((r) => r.side ?? null), [null, 'b', 'a', null, 'a', null]);
  assert.deepEqual(rows.map((r) => r.number ?? null), [1, 2, 3, 4, null, 5]);
  assert.equal(buildOutput(FILE, choices, false), 'top\nb1\na2\nmid\nend\n');
});

test('충돌 6000개도 모델은 금방 만든다', () => {
  const segments = [];
  for (let i = 0; i < 6000; i++) segments.push({ kind: 'common', lines: [`c${i}`, `d${i}`] }, { kind: 'conflict', a: [`a${i}`], base: [], b: [`b${i}`] });
  const file = { ...FILE, segments };
  const choices = segments.filter((s) => s.kind === 'conflict').map(() => ({ order: ['a'], a: [true], b: [true] }));
  const start = performance.now();
  const { rows, blocks } = paneRows(file, choices, 'a');
  outputRows(file, choices);
  assert.equal(rows.length, 18000);
  assert.equal(blocks.length, 6000);
  assert.ok(performance.now() - start < 200, `${Math.round(performance.now() - start)}ms`);
});

let failed = 0;
for (const [name, error] of results) {
  if (error) {
    failed++;
    console.log(`FAIL ${name}\n  ${String(error.message).split('\n').join('\n  ')}`);
  } else {
    console.log(`ok   ${name}`);
  }
}
console.log(`\n${results.length - failed}/${results.length} 통과`);
if (failed) process.exitCode = 1;
