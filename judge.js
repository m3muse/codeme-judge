export function normalize(output) {
  return output.replace(/\r\n?/g, '\n').split('\n')
    .map(line => line.replace(/[ \t]+$/g, '')).join('\n').replace(/\n+$/, '');
}

let worker;
function reset() {
  worker?.terminate();
  worker = undefined;
}

function request(payload, timeout, kind) {
  return new Promise(resolve => {
    const current = worker;
    function finish(result, broken = false) {
      clearTimeout(timer);
      current.onmessage = null;
      current.onerror = null;
      if (broken) reset();
      resolve(result);
    }
    const timer = setTimeout(() => finish({ status: kind }, true), timeout);
    current.onmessage = ({ data }) => finish(data.system ? { status: 'system' } : data, data.system);
    current.onerror = () => finish({ status: 'system' }, true);
    current.postMessage(payload);
  });
}

async function execute(code, test) {
  return request({ ...test, code }, 3000, 'timeout');
}

export async function grade(problem, code, submit, onProgress = () => {}) {
  const random = problem.random;
  const cases = submit
    ? (random ? Array(random.count).fill(problem.cases[0]) : problem.cases)
    : problem.cases.slice(0, problem.examples ?? 1);
  const count = cases.length;
  const values = new Set();
  let last;
  try {
    onProgress({ phase: 'loading', count });
    worker = new Worker(new URL('./judge-worker.js', import.meta.url), { type: 'module' });
    if (!(await request('load', 45000, 'system')).ready) return { status: 'system' };
    onProgress({ phase: 'ready', count });
    for (const [index, test] of cases.entries()) {
      onProgress({ phase: 'testing', count, current: index + 1 });
      let expected;
      if (random) {
        expected = random.minimum + '~' + random.maximum + ' 사이의 정수';
      } else {
        const reference = await execute(problem.answer, test);
        if (reference.status || reference.error) return { status: 'system' };
        expected = normalize(reference.output);
      }
      const actual = await execute(code, test);
      last = { ...actual, test, expected, output: normalize(actual.output ?? ''), passed: index, count };
      if (actual.status) return last;
      if (actual.error) return { ...last, status: 'error' };
      const value = Number(last.output);
      const validRandom = /^-?\d+$/.test(last.output) && value >= random?.minimum && value <= random?.maximum;
      if (random ? !validRandom : last.output !== expected) return { ...last, status: 'wrong' };
      values.add(value);
      onProgress({ phase: 'passed', count, current: index + 1 });
    }
    if (submit && random && values.size < random.distinct) {
      return { ...last, status: 'wrong', error: '출력된 숫자의 종류가 너무 적어요.' };
    }
    return { ...last, passed: count, status: 'accepted' };
  } finally {
    reset();
  }
}
