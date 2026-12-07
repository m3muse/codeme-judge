import { execFileSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
import assert from 'node:assert/strict';
import { samples } from './problems.js';
import { normalize } from './judge.js';

const catalog = JSON.parse(readFileSync('catalog.json', 'utf8'));
assert.deepEqual(catalog.map(rows => rows.length), [123, 64]);
assert.equal(normalize('  *  \r\n ***\r\n\r\n'), '  *\n ***');
const wrapper = readFileSync('judge-worker.js', 'utf8').split('String.raw' + String.fromCharCode(96))[1].split(String.fromCharCode(96))[0];
const alternatives = {
  '0:1': "text = input()\nprint(text, end=\"\\n\")",
  '0:3': "number = float(input())\nprint(number + number)",
  '0:4': "a,b=map(int,input().split()); print(f'{b+a}')",
  '0:5': "from math import prod\nprint(prod(map(int, input().split())))",
  '0:6': "print(input()[-4:])",
  '0:7': "print(input() + \" \" + input())",
  '0:9': "a,b=map(int,input().split())\nprint(a//b, a%b)",
  '0:10': "a,n=map(int,input().split())\nresult=1\nfor _ in range(n): result *= a\nprint(result)",
  '0:11': "seconds=int(input())\nprint(seconds//60, seconds%60)",
  '0:12': "s=int(input())\nprint(f\"{s//3600}:{s//60%60}:{s%60}\")",
  '0:13': "from decimal import Decimal\nn=int(input())\nprint(format(Decimal(\"3.14\") * n * n, \".2f\"))",
  '0:14': "print(int(input())//5*9+32)",
  '0:15': "n=int(input())\nprint(n//100+n//10%10+n%10)",
  '0:16': "word=input()\nprint(f\"{word[0]} {word[-1]}\")",
  '0:17': "a,b,c,*rest=input()\nprint(a+b+c)",
  '0:18': "print(\"\".join(reversed(input())))",
  '0:19': "print(\"\".join(c for i,c in enumerate(input()) if i%2==0))",
  '0:20': "print(input().split(\"-\")[0])",
  '0:21': "name,age=input().split()\nprint(name, \"is\", age, \"years old.\")",
  '0:22': "print(\"%.2f\" % float(input()))",
  '0:23': "from math import floor\nprint(floor(float(input()) + 0.5))",
  '0:24': "from decimal import Decimal\nprint(int(Decimal(input()) + Decimal(\"0.5\")))",
  '0:99': "n = int(input())\nfor row in range(1, n + 1):\n    print(str(row) * n)",
  '0:100': "n = int(input())\nfor row in range(1, n + 1):\n    print(*range(1, row + 1), sep='')",
  '0:101': "n = int(input())\nfor row in range(1, n + 1):\n    print(*range(row, 0, -1), sep='')",
  '0:102': "n = int(input())\nfor start in range(n, 0, -1):\n    print(*range(start, n + 1), sep='')",
  '0:103': "n = int(input())\nfor start in range(n, 0, -1):\n    print(*range(start, 0, -1), sep='')",
  '0:104': "n = int(input())\nfor row in range(1, n + 1):\n    print(str(row) * (n - row + 1))",
  '0:105': "n = int(input())\nfor row in range(1, n + 1):\n    print(*range(row, 2 * row), sep='')",
  '0:106': "n = int(input())\nfor row in range(1, n + 1):\n    print(*range(row, row + n), sep='')",
  '0:107': "n = int(input())\nfor row in range(n):\n    print(*(1 + (row + column) % n for column in range(n)), sep='')",
  '0:108': "n = int(input())\nfor count in range(1, n+1):\n    print('*' * count)",
  '0:109': "n = int(input())\nfor count in range(n, 0, -1):\n    print('*' * count)",
  '0:110': "n=int(input())\nfor i in range(1, n+1): print((\"*\"*i).rjust(n))",
  '0:111': "n = int(input())\nfor count in range(n, 0, -1):\n    print(' ' * (n-count) + '*' * count)",
  '0:112': "n = int(input())\nfor row in range(n):\n    print(' ' * (n-1-row) + '*' * (2*row+1))",
  '0:113': "n = int(input())\nfor row in range(n):\n    print(' ' * row + '*' * (2*(n-row)-1))",
  '0:114': "n = int(input())\nfor row in range(2*n-1):\n    indent = abs(n-1-row)\n    print(' ' * indent + '*' * (2*(n-indent)-1))",
  '0:115': "n = int(input())\nfor row in range(2*n-1):\n    indent = n-1-abs(n-1-row)\n    print(' ' * indent + '*' * (2*(n-indent)-1))",
  '0:117': "n = int(input())\nfor row in range(1,n+1):\n    print(''.join('*' if col in (0,row-1) or row==n else ' ' for col in range(row)))",
  '1:1': "total=servings*skewer_price\nfor i in range(drinks):\n    if i >= servings//servings_per_free: total += drink_price\nprint(total)",
  '1:2': "from statistics import mean\nprint(float(mean(values)))",
  '1:3': "from math import ceil\nprint(ceil(people/slices))",
  '1:4': "for _ in range(hours): initial*=2\nprint(initial)",
  '1:5': "first=max(values)\nvalues.remove(first)\nprint(first*max(values))",
  '1:6': "pizzas=1\nwhile pizzas*slices%people: pizzas+=1\nprint(pizzas)",
  '1:7': "print({(True,True):1,(False,True):2,(False,False):3,(True,False):4}[x>0,y>0])",
  '1:8': "print(sum(word in right for word in left))",
  '1:9': "print(len([d for d in range(n,0,-1) if n%d==0]))",
  '1:10': "print(\" \".join(str(value) for value in values if not value%d))",
  '1:11': "print(\" \".join(str(len(word)) for word in words))",
  '1:12': "print(budget//price, budget%price)",
  '1:20': "total=0\nfor power in (general,soldier,worker):\n    while hp>=power:\n        hp-=power\n        total+=1\nprint(total)",
};
const fixtures = samples.flatMap((course, index) => Object.entries(course).map(([source, problem]) => {
  assert(catalog[index].some(row => row.source === Number(source)));
  const key = index + ':' + source;
  if (!problem.random) assert(alternatives[key], key + ' 대체 풀이 누락');
  return [key, problem, alternatives[key]];
}));
const python = wrapper + '\n' + String.raw`
import sys
fixtures = json.load(sys.stdin)
results = {}
def normalize_output(output):
    return '\n'.join(line.rstrip(' \t') for line in output.replace('\r\n', '\n').replace('\r', '\n').split('\n')).rstrip('\n')
for key, problem, alternative in fixtures:
    tests, reference = problem['cases'], problem['answer']
    def run(code, test):
        variables = dict(problem.get('constants', {}), **test.get('variables', {}))
        return json.loads(evaluate(json.dumps([code, test.get('stdin', ''), variables])))
    if 'random' in problem:
        criteria = problem['random']
        alternative = f'from random import choice\nprint(choice(range({criteria["minimum"]}, {criteria["maximum"] + 1})))'
        for solution in (reference, alternative):
            draws = [run(solution, tests[0]) for _ in range(criteria['count'])]
            assert all('error' not in draw for draw in draws), (key, draws)
            values = [int(draw['output']) for draw in draws]
            assert all(criteria['minimum'] <= value <= criteria['maximum'] for value in values), key
            assert len(set(values)) >= criteria['distinct'], key
        fixed = 'print(' + str(criteria['minimum']) + ')'
        assert len({run(fixed, tests[0])['output'] for _ in range(criteria['count'])}) < criteria['distinct'], key
        results[key] = [str(criteria['minimum']) + '~' + str(criteria['maximum']) + ' 사이의 무작위 정수']
        continue
    results_for_tests = [run(reference, test) for test in tests]
    assert all('error' not in result for result in results_for_tests), (key, results_for_tests)
    output = [normalize_output(result['output']) for result in results_for_tests]
    alternate_results = [run(alternative, test) for test in tests]
    assert all('error' not in result for result in alternate_results), (key, alternate_results)
    assert [normalize_output(result['output']) for result in alternate_results] == output, key
    public_count = problem.get('examples', 1)
    assert any(value not in output[:public_count] for value in output[public_count:]), key
    if key == '0:4':
        assert 'input() 괄호' in run('input("prompt")', tests[0])['error']
        assert '더 많이' in run('input(); input()', tests[0])['error']
    if key == '0:24':
        assert [normalize_output(run('print(round(float(input())))', test)['output']) for test in tests] != output
    results[key] = output[:problem.get('examples', 1)]
print(json.dumps(results, ensure_ascii=True))
`;
const data = JSON.parse(execFileSync('python', ['-c', python], { input: JSON.stringify(fixtures), encoding: 'utf8' }));
const output = Object.fromEntries(Object.entries(data).map(([key, values]) => [key, values.map(normalize)]));
const json = JSON.stringify(output, null, 2) + '\n';
if (process.argv.includes('--write')) writeFileSync('examples.json', json);
else assert.equal(readFileSync('examples.json', 'utf8').replace(/\r\n/g, '\n'), json);
console.log(fixtures.length + '문제: 모범·대체 풀이, 고정 출력 오답, 반올림, 난수, 입력 오류, 공백 비교 검증 완료');
