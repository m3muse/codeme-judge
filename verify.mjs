import { execFileSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
import assert from 'node:assert/strict';
import { samples } from './problems.js';
import { normalize } from './judge.js';

const catalog = JSON.parse(readFileSync('catalog.json', 'utf8'));
assert.deepEqual(catalog.map(rows => rows.length), [126, 64]);
for (const [index, rows] of catalog.entries()) {
  assert.equal(new Set(rows.map(row => row.number)).size, rows.length, '과정 내 문제 번호 중복');
  assert.equal(new Set(rows.map(row => row.source)).size, rows.length, '과정 내 원본 키 중복');
  for (const { source, title, number } of rows) {
    assert(Number.isSafeInteger(number) && number > 0, `잘못된 문제 번호 ${index}:${source}`);
    assert(samples[index][source], `문제 미구현 ${index}:${source} (${title})`);
  }
}
assert.equal(normalize('  *  \r\n ***\r\n\r\n'), '  *\n ***');
const wrapper = readFileSync('judge-worker.js', 'utf8').split('String.raw' + String.fromCharCode(96))[1].split(String.fromCharCode(96))[0];
const alternatives = {
  '1:42': "print(*(1 + sum(other > value for other in severity) for value in severity))",
  '1:43': "from math import factorial\nfrom itertools import count\nprint(next(i for i in count(2) if factorial(i) > n) - 1)",
  '1:44': "distance = min(abs(value - target) for value in values)\nprint(min(value for value in values if abs(value - target) == distance))",
  '1:45': "removed = total = 0\nfor token in reversed(commands.split()):\n    if token == \"Z\":\n        removed += 1\n    elif removed:\n        removed -= 1\n    else:\n        total += int(token)\nprint(total)",
  '1:46': "while text:\n    chunk, text = text[:length], text[length:]\n    print(chunk)",
  '1:47': "from math import isqrt\nprint(*(d for d in range(2, n + 1) if n % d == 0 and all(d % k for k in range(2, isqrt(d) + 1))))",
  '1:48': "tokens = expression.split()\nprint(int(tokens[0]) + sum(int(sign + number) for sign, number in zip(tokens[1::2], tokens[2::2])))",
  '1:49': "print(bin(int(left, 2) + int(right, 2))[2:])",
  '1:50': "import re\nnames = \"zero one two three four five six seven eight nine\".split()\nprint(int(\"\".join(str(names.index(name)) for name in re.findall(\"|\".join(names), words))))",
  '1:51': "from math import factorial\nprint(factorial(n) // (factorial(m) * factorial(n - m)))",
  '1:52': "x = y = 0\nfor move in moves:\n    x += (move == \"right\") - (move == \"left\")\n    y += (move == \"up\") - (move == \"down\")\n    x = max(-(width // 2), min(width // 2, x))\n    y = max(-(height // 2), min(height // 2, y))\nprint(x, y)",
  '1:53': "from collections import Counter\nrequired = Counter(letters)\nprint(1 if any(Counter(word) == required for word in dictionary) else 2)",
  '1:54': "result = \"fail\"\nfor name, secret in members:\n    if name == username:\n        result = \"login\" if secret == password else \"wrong pw\"\n        break\nprint(result)",
  '1:55': "xs = sorted({x for x, y in points})\nys = sorted({y for x, y in points})\nprint((xs[1] - xs[0]) * (ys[1] - ys[0]))",
  '1:56': "totals = [first + second for first, second in scores]\nprint(*(1 + sum(other > total for other in totals) for total in totals))",
  '1:57': "from itertools import count, islice\nallowed = (value for value in count(1) if value % 3 and \"3\" not in str(value))\nprint(next(islice(allowed, n - 1, None)))",
  '1:58': "result = -1\nfor steps in range(len(source)):\n    if source == target:\n        result = steps\n        break\n    source = source[-1:] + source[:-1]\nprint(result)",
  '1:59': "from fractions import Fraction\nvalue = Fraction(numerator, denominator).denominator\nprint(1 if 10 ** value.bit_length() % value == 0 else 2)",
  '1:60': "descending = sorted(values, reverse=True)\nprint(*sorted(descending, key=lambda value: abs(value - pivot)))",
  '1:61': "import re\nterms = re.findall(r\"[0-9]*x|[0-9]+\", expression)\ncoefficient = sum(int(term[:-1] or 1) for term in terms if term.endswith(\"x\"))\nconstant = sum(int(term) for term in terms if not term.endswith(\"x\"))\nx = \"\" if not coefficient else \"x\" if coefficient == 1 else str(coefficient) + \"x\"\nprint(\" + \".join(part for part in (x, str(constant) if constant else \"\") if part) or \"0\")",
  '1:62': "counts = {value: values.count(value) for value in set(values)}\nfrequency = max(counts.values())\nwinners = [value for value, count in counts.items() if count == frequency]\nprint(winners[0] if len(winners) == 1 else -1)",
  '1:63': "from operator import add, sub\noperators = {\"+\":add, \"-\":sub}\nprint(*(\"O\" if operators[op](int(a), int(b)) == int(c) else \"X\" for a, op, b, _, c in map(str.split, quizzes)))",
  '1:64': "differences = {sequence[i + 1] - value for i, value in enumerate(sequence[:-1])}\nprint(sequence[-1] + differences.pop() if len(differences) == 1 else sequence[-1] * sequence[1] // sequence[0])",
  '1:65': "start = (2 * total // count - count + 1) // 2\nprint(*(start + offset for offset in range(count)))",
  '1:66': "size = len(board)\nsafe = 0\nfor row in range(size):\n    for col in range(size):\n        adjacent = (line[max(0, col - 1):col + 2] for line in board[max(0, row - 1):row + 2])\n        safe += not any(any(line) for line in adjacent)\nprint(safe)",
  '1:14': "from itertools import repeat\nprint(\"\".join(c for char in text for c in repeat(char, n)))",
  '1:15': "root = 0\nwhile root * root < n:\n    root += 1\nprint(1 if root * root == n else 2)",
  '1:16': "print(\"\".join(char for char in text if char != target))",
  '1:17': "print(text.translate(str.maketrans(\"\", \"\", \"aeiou\")))",
  '1:18': "print(sum(value == target for value in values))",
  '1:19': "from statistics import median\nprint(median(values))",
  '1:21': "w, l, h = dimensions\nprint((w // side) * (l // side) * (h // side))",
  '1:22': "print(*(digit for digit in \"0123456789\" for _ in range(text.count(digit))))",
  '1:23': "from itertools import combinations\nprint(max(a * b for a, b in combinations(values, 2)))",
  '1:24': "print(\"\".join(char for i, char in enumerate(text, 1) if i % step == 0))",
  '1:25': "from math import isqrt\nfactors = set()\nfor d in range(1, isqrt(n) + 1):\n    if n % d == 0:\n        factors.update((d, n // d))\nprint(*sorted(factors))",
  '1:26': "index, largest = max(enumerate(values), key=lambda pair: pair[1])\nprint(largest, index)",
  '1:27': "from string import ascii_lowercase\nlowered = text.lower()\nprint(\"\".join(char * lowered.count(char) for char in ascii_lowercase))",
  '1:28': "print(next((i for i, char in enumerate(str(n), 1) if int(char) == digit), -1))",
  '1:29': "pizzas, left = divmod(people, slices)\nprint(pizzas + bool(left))",
  '1:30': "print(str(age).translate(str.maketrans(\"0123456789\", \"abcdefghij\")))",
  '1:31': "from collections import deque\nresult = deque(values)\nresult.rotate(-1 if direction == \"left\" else 1)\nprint(*result)",
  '1:32': "print(sum(str(n).count(char) for char in \"369\"))",
  '1:33': "composites = {multiple for d in range(2, n + 1) for multiple in range(d * 2, n + 1, d)}\nprint(len(composites))",
  '1:34': "seen = set()\nresult = []\nfor char in text:\n    if char not in seen:\n        seen.add(char)\n        result.append(char)\nprint(\"\".join(result))",
  '1:35': "print(\"\".join(chr(97 + morse.index(code)) for code in codes.split()))",
  '1:36': "rows = [iter(values)] * cols\nfor row in zip(*rows):\n    print(*row)",
  '1:37': "from collections import Counter\nprint(int(Counter(source) == Counter(target)))",
  '1:38': "combined = \"\".join(map(str, range(start, end + 1)))\nprint(combined.count(str(digit)))",
  '1:39': "from string import ascii_lowercase\nprint(\"\".join(char for char in ascii_lowercase if text.count(char) == 1))",
  '1:40': "total = number = 0\nfor char in text:\n    if char.isdigit():\n        number = number * 10 + int(char)\n    else:\n        total += number\n        number = 0\nprint(total + number)",
  '0:81': "text = input()\ncentury = 1900 if int(text[-1]) <= 2 else 2000\nprint(century + int(text[:2]), text[2:4], text[4:6], sep=\"-\")",
  '0:82': "total = 0\nfor value in input().split(\":\"):\n    total = total * 60 + int(value)\nprint(total)",
  '0:83': "print(*range(1, int(input()) + 1), sep=\"\\n\")",
  '0:84': "n = int(input())\nprint(n * (n + 1) // 2)",
  '0:85': "print(sum(int(value) for value in iter(input, \"0\")))",
  '0:88': "print(*(value for value in range(1, int(input()) + 1) if value % 2 == 0))",
  '0:89': "int(input())\ntotal = 0\nfor token in input().split():\n    value = int(token)\n    if value % 2 == 0:\n        total += value\nprint(total)",
  '0:90': "total = 0\nfor _ in range(int(input())):\n    total += int(input())\nprint(total)",
  '0:91': "words = input().split()\nfor index in range(len(words)):\n    print(index + 1, words[index])",
  '0:92': "print(*(value for value in range(1, int(input()) + 1) if value % 3))",
  '0:93': "from math import isqrt\nn = int(input())\nprint((isqrt(8 * n + 1) - 1) // 2 + 1)",
  '0:94': "counts = [0, 0, 0]\nfor char in input():\n    if \"A\" <= char <= \"Z\":\n        counts[0] += 1\n    elif \"a\" <= char <= \"z\":\n        counts[1] += 1\n    elif \"0\" <= char <= \"9\":\n        counts[2] += 1\nprint(*counts)",
  '0:95': "text = input().lower()\nprint(sum(text.count(vowel) for vowel in \"aeiou\"))",
  '0:96': "from math import factorial\nprint(factorial(int(input())))",
  '0:97': "n = int(input())\nprint(\"\\n\".join(\"{} x {} = {}\".format(n, i, n * i) for i in range(1, 10)))",
  '0:98': "from itertools import product\nstart, end = map(int, input().split())\nfor n, i in product(range(start, end + 1), range(1, 10)):\n    print(n, \"x\", i, \"=\", n * i)",
  '0:118': "row = \"\"\nfor i in range(int(input())):\n    row += chr(ord(\"A\") + i)\n    print(row)",
  '0:119': "n = int(input())\nfor i in range(1, n + 1):\n    values = list(range(1, i + 1)) + list(range(i - 1, 0, -1))\n    print(\" \" * (n - i), *values, sep=\"\")",
  '0:120': "rows, cols = map(int, input().split())\nfor row in range(rows):\n    pattern = \"#.\" if row % 2 == 0 else \".#\"\n    print((pattern * cols)[:cols])",
  '0:121': "n = int(input())\nprint(max(n, -n))",
  '0:122': "print(not (int(input()) & 1))",
  '0:123': "from math import gcd\nprint(gcd(*map(int, input().split())))",
  '0:124': "n = int(input())\nprint(n > 1 and not any(n % d == 0 for d in range(2, n)))",
  '0:125': "n = int(input())\nprimes = []\nfor value in range(2, n + 1):\n    if all(value % prime for prime in primes):\n        primes.append(value)\nprint(*primes)",
  '0:126': "text = input()\nprint(all(left == right for left, right in zip(text, reversed(text))))",
  '0:127': "values = list(map(int, input().split()))\ntotal = 0\nfor value in values:\n    total += value\nprint(\"%.2f\" % (total / len(values)))",
  '0:128': "print(*(word[:1].upper() + word[1:].lower() for word in input().split()))",
  '0:129': "line = input()\nfor part in line.split(\",\"):\n    pair = part.split(\":\")\n    print(pair[0].strip() + \" \" + pair[1].strip())",
  '0:130': "print([w.strip() for w in input().split(\",\") if w.strip()])",
  '0:131': "users = [e.strip() for e in input().split(\";\")]\nfound = [e.split(\"@\")[0] for e in users if e.endswith(\"@gmail.com\")]\nfor name in found:\n    print(name)\nprint(f\"Total Gmail users: {len(found)}\")",
  '0:132': "pairs = [p.split(\":\") for p in input().split(\",\")]\nnames = [n.strip() for n, s in pairs]\nscores = [int(s) for n, s in pairs]\nupper_class = [n for n, s in zip(names, scores) if s >= 60]\nprint(\"Passed :\", \" - \".join(upper_class))\nprint(\"Average :\", \"%.1f\" % (sum(scores) / len(scores)))",
  '0:57': "print(input().replace(\",\", \"\\n\"))",
  '0:58': "address = input().split(\"://\", 1)[1]\nfor separator in \"/?#\":\n    address = address.split(separator, 1)[0]\nprint(address.lower().split(\".\")[-1])",
  '0:59': "host = input().split(\"://\", 1)[1]\nfor separator in \"/?#\":\n    host = host.split(separator, 1)[0]\nprint(host[4:].lower())",
  '0:60': "address = input()\nposition = address.index(\"@\")\nprint(address[:position])\nprint(address[position + 1:])",
  '0:61': "print(input().lstrip().rstrip())",
  '0:62': "word, char = input(), input()\nstart, end = 0, len(word)\nwhile start < end and word[start] == char:\n    start += 1\nwhile start < end and word[end - 1] == char:\n    end -= 1\nprint(word[start:end])",
  '0:63': "for word in input().split(\",\"):\n    print(word.lstrip().rstrip())",
  '0:64': "print(*input().split(), sep=\"-\")",
  '0:65': "print(input().replace(\"-\", \"\"))",
  '0:66': "print(*input(), sep=\" \")",
  '0:67': "text = input()\nprint(text.index(input()))",
  '0:68': "text, char = input(), input()\nprint(next((i for i, value in enumerate(text) if value == char), -1))",
  '0:69': "text, char = input(), input()\nindices = [i for i, value in enumerate(text) if value == char]\nprint(indices[1] if len(indices) > 1 else -1)",
  '0:70': "print(\"\".join(char for char in input() if char != \"-\"))",
  '0:71': "print(\"\".join(\"A\" if char == \"a\" else char for char in input()))",
  '0:72': "text = input()\nfirst = text.find(\"a\")\nprint(text if first < 0 else text[:first] + \"A\" + text[first + 1:])",
  '0:73': "print(\"  \", end=\"\")\nprint(*input(), sep=\" \")",
  '0:74': "text = input()\nprint(bool(text) and all(\"0\" <= char <= \"9\" for char in text))",
  '0:75': "import re\nprint(bool(re.fullmatch(\"[A-Za-z0-9]{8,}\", input())))",
  '0:76': "text, word = input(), input()\nprint(text.find(word) >= 0)",
  '0:77': "filename = input().lower().rsplit(\".\", 1)\nprint(len(filename) == 2 and filename[1] == \"jpg\")",
  '0:79': "print(input()[:4] in {\"2020\", \"2021\", \"2022\"})",
  '0:80': "print(*[int(part) for part in input().split(\"-\")])",
  '0:41': "keys, values = input().split(), input().split()\nprint({key: int(values[i]) for i, key in enumerate(keys)})",
  '0:42': "result = {}\nfor _ in range(int(input())):\n    key, value = input().split()\n    result[key] = int(value)\nprint(result)",
  '0:43': "pairs = input().split()\nkey = input() + \":\"\nprint(next(pair[len(key):] for pair in pairs if pair.startswith(key)))",
  '0:44': "data = dict(token.split(\":\") for token in input().split())\nkey = input()\nprint(data[key] if key in data else 0)",
  '0:45': "pairs = [token.split(\":\") for token in input().split()]\nkeys, values = zip(*pairs)\nprint(*keys)\nprint(*values)",
  '0:46': "left, right = [list(map(int, input().split())) for _ in range(2)]\nprint(*[value for value in sorted(set(left)) if value in right])",
  '0:47': "n = int(input())\nprint(\"짝수\" if n // 2 * 2 == n else \"홀수\")",
  '0:48': "n = int(input())\nprint({-1:\"음수\", 0:\"0\", 1:\"양수\"}[(n > 0) - (n < 0)])",
  '0:49': "a, b = map(int, input().split())\nif b > a:\n    a = b\nprint(a)",
  '0:50': "print(\"FFFFFFDCBAA\"[int(input()) // 10])",
  '0:51': "year = int(input())\nif year % 100 == 0:\n    print(int(year % 400 == 0))\nelse:\n    print(int(year % 4 == 0))",
  '0:52': "a, b, c = map(int, input().split())\nif a >= b and a >= c:\n    print(a)\nelif b >= c:\n    print(b)\nelse:\n    print(c)",
  '0:53': "sides = list(map(int, input().split()))\nprint(int(sum(sides) > 2 * max(sides)))",
  '0:54': "name, password = input().split()\nentered_name, entered_password = input().split()\nprint(\"성공\" if name == entered_name and password == entered_password else \"실패\")",
  '0:55': "from operator import add, sub, mul, floordiv\nleft, symbol, right = input().split()\noperations = {\"+\":add, \"-\":sub, \"*\":mul, \"//\":floordiv}\nprint(operations[symbol](int(left), int(right)))",
  '0:56': "menu = dict(pair.split(\":\") for pair in input().split())\nprint(menu.get(input(), \"없는 메뉴\"))",
  '0:25': "print(f\"{int(input()):04d}\")",
  '0:26': "word = input()\nprint(word.upper(), word.lower(), sep=\"\\n\")",
  '0:27': "print(sum(1 for char in input()))",
  '0:28': "text, target = input(), input()\nprint(sum(char == target for char in text))",
  '0:30': "print([int(value) for value in input().split()])",
  '0:31': "values = sorted(map(int, input().split()))\nprint(values[0], values[-1])",
  '0:32': "values = [int(value) for value in input().split()]\ntotal = 0\nfor value in values:\n    total += value\nprint(\"{} {:.2f}\".format(total, total / len(values)))",
  '0:33': "values = list(map(int, input().split()))\nvalues.sort()\nprint(*values)",
  '0:34': "values = sorted(map(int, input().split()))\nprint(*values[::-1])",
  '0:35': "print(*input().split()[::-1])",
  '0:36': "values = [int(value) for value in input().split()]\nprint(values + [int(input())])",
  '0:37': "values = list(map(int, input().split()))\npos = values.index(int(input()))\nprint(values[:pos] + values[pos + 1:])",
  '0:38': "values = list(map(int, input().split()))\ntarget = int(input())\nprint(next(index for index, value in enumerate(values) if value == target))",
  '0:40': "words = input().split()\ntarget = input()\nprint(any(word == target for word in words))",
  '0:1': "text = input()\nprint(text, end=\"\\n\")",
  '0:3': "number = float(input())\nprint(number + number)",
  '0:4': "a,b=map(int,input().split()); print(f'{b+a}')",
  '0:5': "from math import prod\nprint(prod(map(int, input().split())))",
  '0:6': "print(input()[-4:])",
  '0:7': "print(input() + \" \" + input())",
  '0:9': "a,b=map(int,input().split())\nprint(a//b, a%b)",
  '0:10': "a,n=map(int,input().split())\nresult=1\nfor _ in range(n): result *= a\nprint(result)",
  '0:11': "seconds=int(input())\nprint(str(seconds//60) + '분', str(seconds%60) + '초')",
  '0:12': "s=int(input())\nprint(f\"{s//3600}시간 {s//60%60}분 {s%60}초\")",
  '0:13': "n=int(input())\nprint(n*n*3.14)",
  '0:14': "print(int(input())//5*9+32)",
  '0:15': "n=int(input())\nprint(n//100+n//10%10+n%10)",
  '0:16': "word=input()\nprint(f\"{word[0]} {word[-1]}\")",
  '0:17': "a,b,c,*rest=input()\nprint(a+b+c)",
  '0:18': "print(\"\".join(reversed(input())))",
  '0:19': "print(\"\".join(c for i,c in enumerate(input()) if i%2==0))",
  '0:20': "print(input().split(\"-\")[0])",
  '0:21': "name,age=input().split()\nprint(name, \"is\", age, \"years old.\")",
  '0:22': "print(round(float(input()) * 10) / 10)",
  '0:23': "from math import floor\nprint(floor(float(input()) + 0.5))",
  '0:24': "from decimal import Decimal, ROUND_HALF_UP\nprint(Decimal(input()).quantize(Decimal(\"1\"), rounding=ROUND_HALF_UP))",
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
const data = JSON.parse(execFileSync('python', ['-X', 'utf8', '-c', python], {
  input: JSON.stringify(fixtures),
  encoding: 'utf8',
}));
const output = Object.fromEntries(Object.entries(data).map(([key, values]) => [key, values.map(normalize)]));
const json = JSON.stringify(output, null, 2) + '\n';
if (process.argv.includes('--write')) writeFileSync('examples.json', json);
else assert.equal(readFileSync('examples.json', 'utf8').replace(/\r\n/g, '\n'), json);
console.log(fixtures.length + '문제: 모범·대체 풀이, 고정 출력 오답, 반올림, 난수, 입력 오류, 공백 비교 검증 완료');
