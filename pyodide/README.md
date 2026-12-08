# Pyodide 0.27.7 (채점용 파이썬)

채점 워커([judge-worker.js](../judge-worker.js))가 이 폴더에서 먼저 파이썬을 불러오고, 실패하면 jsdelivr CDN으로 한 번 더 시도한다.
외부 CDN이 느리거나 막혀도 앱과 같은 서버에서 받을 수 있게 넣어 두었다.

- 출처: https://cdn.jsdelivr.net/npm/pyodide@0.27.7/ (npm `pyodide@0.27.7`의 핵심 파일 5개)
- 라이선스: Mozilla Public License 2.0 — https://github.com/pyodide/pyodide/blob/main/LICENSE
- 버전을 바꿀 때는 judge-worker.js의 CDN 주소 버전과 이 폴더의 파일을 함께 바꾼다.
