// 앱과 같은 서버의 pyodide/ 폴더를 먼저 쓰고, 안 되면 CDN에서 받는다.
const sources = [new URL('./pyodide/', import.meta.url).href, 'https://cdn.jsdelivr.net/pyodide/v0.27.7/full/'];
let engine;
const run = String.raw`
import builtins, contextlib, io, json, traceback

def evaluate(payload):
    source, stdin, variables = json.loads(payload)
    iterator = iter(stdin.split('\n') if variables == {} else ())
    class LimitedOutput(io.StringIO):
        def write(self, text):
            if self.tell() + len(text) > 100000:
                raise ValueError('출력이 너무 길어요')
            return super().write(text)
    output = LimitedOutput()
    def input_line(prompt=''):
        if prompt != '':
            raise ValueError('input() 괄호를 비워 주세요')
        try:
            return next(iterator)
        except StopIteration:
            raise EOFError('주어진 입력보다 더 많이 받았어요') from None
    scope = dict(variables, __name__='__main__', __builtins__=dict(vars(builtins), input=input_line))
    try:
        with contextlib.redirect_stdout(output):
            exec(compile(source, '<학생 코드>', 'exec'), scope)
        return json.dumps({'output': output.getvalue()})
    except BaseException as error:
        line = getattr(error, 'lineno', None)
        for frame in traceback.extract_tb(error.__traceback__):
            if frame.filename == '<학생 코드>':
                line = frame.lineno
        return json.dumps({'output': output.getvalue(), 'error': type(error).__name__ + ': ' + str(error), 'line': line})
`;

self.addEventListener('message', async ({ data }) => {
  try {
    if (data === 'load') {
      const reasons = [];
      for (const indexURL of sources) {
        try {
          const { loadPyodide } = await import(indexURL + 'pyodide.mjs');
          engine = await loadPyodide({ indexURL });
          engine.runPython(run);
          self.postMessage({ ready: true, source: indexURL });
          return;
        } catch (error) {
          reasons.push(new URL(indexURL).host + ': ' + (error?.message ?? error));
        }
      }
      self.postMessage({ system: true, load: true, message: reasons.join(' / ') });
      return;
    }
    engine.globals.set('codeme_payload', JSON.stringify([data.code, data.stdin ?? '', data.variables ?? {}]));
    self.postMessage(JSON.parse(engine.runPython('evaluate(codeme_payload)')));
  } catch {
    self.postMessage({ system: true });
  }
});
