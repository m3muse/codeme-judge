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
    current.onmessage = ({ data }) => finish(data.system ? { status: 'system', load: data.load, message: data.message } : data, data.system);
    current.onerror = event => finish({ status: 'system', load: payload === 'load', message: event?.message }, true);
    current.postMessage(payload);
  });
}

async function execute(code, test) {
  return request({ ...test, code }, 3000, 'timeout');
}

const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));

// 파이썬은 한 번 띄우면 계속 쓴다. 시간 초과·오류로 워커를 버렸을 때만 새로 띄운다.
// 느린 인터넷에서는 처음 받는 데(약 6MB) 몇 분 걸릴 수 있어서 넉넉히 기다린다.
// 불러오기 오류가 나면 새 워커로 한 번 더 시도한다. 실패 이유는 loadError에 남긴다.
const LOAD_LIMIT = 600000;
let loadError = '';
let loading;
function start(onRetry = () => {}) {
  if (worker && !loading) return Promise.resolve(true);
  loading ??= (async () => {
    for (let attempt = 1; attempt <= 2; attempt++) {
      if (attempt > 1) onRetry();
      worker = new Worker(new URL('./judge-worker.js', import.meta.url), { type: 'module' });
      const result = await request('load', LOAD_LIMIT, 'system');
      if (result.ready) return true;
      loadError = result.message || (result.status === 'system' && !result.load ? '시간 초과' : '알 수 없는 이유');
      reset();
    }
    return false;
  })().finally(() => { loading = undefined; });
  return loading;
}
// 문제 화면에 들어오면 뒤에서 미리 받아 둔다.
export function preload() {
  start().catch(() => {});
}
export const isReady = () => Boolean(worker && !loading);
const loadFailure = () => ({ status: 'system', load: true, error: loadError });

// 제출이면 틀려도 모든 케이스를 돌리고 케이스별 결과를 cases에 담는다.
// 시간 초과가 나면 남은 케이스는 skipped로 두고 멈춘다(무한 반복 코드가 케이스마다 3초씩 붙잡지 않게).
export async function grade(problem, code, submit, onProgress = () => {}, pace = 0) {
  const random = problem.random;
  const cases = submit
    ? (random ? Array(random.count).fill(problem.cases[0]) : problem.cases)
    : problem.cases.slice(0, problem.examples ?? 1);
  const count = cases.length;
  const values = new Set();
  const results = [];
  try {
    onProgress({ phase: 'loading', count, slow: !isReady() });
    if (!(await start(() => onProgress({ phase: 'retry', count })))) return loadFailure();
    onProgress({ phase: 'ready', count });
    for (const [index, test] of cases.entries()) {
      if (results.some(result => result.status === 'timeout')) {
        const result = { test, index, status: 'skipped', output: '' };
        results.push(result);
        onProgress({ phase: 'case', count, current: index + 1, result });
        continue;
      }
      onProgress({ phase: 'testing', count, current: index + 1 });
      if (pace) await sleep(pace);
      if (!worker && !(await start())) return loadFailure();
      let expected;
      if (random) {
        expected = random.minimum + '~' + random.maximum + ' 사이의 정수';
      } else {
        const reference = await execute(problem.answer, test);
        if (reference.status || reference.error) return { status: 'system' };
        expected = normalize(reference.output);
      }
      const actual = await execute(code, test);
      if (actual.status === 'system') return { status: 'system' };
      const output = normalize(actual.output ?? '');
      const value = Number(output);
      const validRandom = /^-?\d+$/.test(output) && value >= random?.minimum && value <= random?.maximum;
      const status = actual.status ?? (actual.error ? 'error' : (random ? !validRandom : output !== expected) ? 'wrong' : 'accepted');
      if (status === 'accepted') values.add(value);
      const result = { ...actual, test, index, expected, output, status };
      results.push(result);
      onProgress({ phase: 'case', count, current: index + 1, result });
    }
    const passed = results.filter(result => result.status === 'accepted').length;
    const summary = { cases: results, passed, count };
    const failed = results.find(result => result.status !== 'accepted');
    if (failed) return { ...failed, ...summary };
    if (submit && random && values.size < random.distinct) {
      return { ...results.at(-1), ...summary, status: 'wrong', error: '출력된 숫자의 종류가 너무 적어요.' };
    }
    return { ...results.at(-1), ...summary, status: 'accepted' };
  } catch {
    reset();
    return { status: 'system' };
  }
}
