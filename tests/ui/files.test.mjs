// ui/files.js 시험: 변경 목록의 폴더 트리. 저장소 뿌리에서 `node tests/ui/files.test.mjs` 로 돌린다.
import assert from 'node:assert/strict';
import { buildTree, entryName } from '../../ui/files.js';

const results = [];

function test(name, fn) {
  try {
    fn();
    results.push([name, null]);
  } catch (error) {
    results.push([name, error]);
  }
}

const at = (root, ...names) => names.reduce((node, name) => node.folders.get(name), root);

test('tree_PutsFilesUnderTheirFolders', () => {
  const root = buildTree([{ path: 'a/b/c.txt' }, { path: 'd.txt' }]);
  assert.deepEqual(at(root, 'a', 'b').files.map((e) => e.path), ['a/b/c.txt']);
  assert.deepEqual(root.files.map((e) => e.path), ['d.txt']);
  assert.equal(entryName('a/b/c.txt'), 'c.txt');
});

// 레포지토리 안의 다른 worktree·저장소는 status 에 `w/` 한 줄로 나온다. 폴더 w 와 그 안의 이름 없는 파일로 쪼개지 않는다.
test('tree_KeepsNestedRepositoryAsOneRow', () => {
  const root = buildTree([{ path: '.claude/worktrees/w/' }]);
  const worktrees = at(root, '.claude', 'worktrees');
  assert.deepEqual([...worktrees.folders.keys()], []);
  assert.deepEqual(worktrees.files.map((e) => e.path), ['.claude/worktrees/w/']);
  assert.equal(entryName('.claude/worktrees/w/'), 'w/');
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
