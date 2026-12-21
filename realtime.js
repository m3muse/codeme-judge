export function watchClassroom(key, onChange, options) {
  return watchTable({ name: 'codeme-classroom:' + (key ?? 'all'), table: 'classroom_updates',
    filter: key ? 'problem_key=eq.' + key : undefined }, onChange, options);
}

// 입장 허락 변경 알림. filter가 없으면 (선생님) 모든 학생의 요청을 받는다.
export function watchAccess(userId, onChange, options) {
  return watchTable({ name: 'codeme-access:' + (userId ?? 'all'), table: 'class_access',
    filter: userId ? 'user_id=eq.' + userId : undefined }, onChange, options);
}

function watchTable({ name, table, filter }, onChange, { url, publishableKey, accessToken, onDisconnect }) {
  const endpoint = new URL('/realtime/v1/websocket', url);
  endpoint.protocol = endpoint.protocol === 'https:' ? 'wss:' : 'ws:';
  endpoint.search = new URLSearchParams({ apikey: publishableKey, vsn: '1.0.0' });
  const socket = new WebSocket(endpoint);
  const topic = 'realtime:' + name;
  const join = '1';
  let sequence = 1;
  let heartbeat;
  let pendingHeartbeat;
  let lastToken;
  let subscription;
  let stopped = false;
  const joinTimeout = setTimeout(close, 10000);

  function send(event, payload, ref = String(++sequence), channel = topic) {
    socket.send(JSON.stringify({ topic: channel, event, payload, ref, join_ref: channel === topic ? join : null }));
    return ref;
  }

  function close() {
    clearTimeout(joinTimeout);
    clearInterval(heartbeat);
    if (socket.readyState < WebSocket.CLOSING) socket.close();
  }

  socket.addEventListener('open', async () => {
    try {
      lastToken = await accessToken();
      if (!lastToken || socket.readyState !== WebSocket.OPEN) return close();
      send('phx_join', {
        access_token: lastToken,
        config: { postgres_changes: [{ event: '*', schema: 'public', table, ...(filter ? { filter } : {}) }] }
      }, join);
    } catch {
      close();
    }
  });

  socket.addEventListener('message', ({ data }) => {
    if (stopped) return;
    let message;
    try { message = JSON.parse(data); } catch { return; }
    const { event, ref, topic: channel, payload } = message;
    if (channel === 'phoenix' && event === 'phx_reply' && ref === pendingHeartbeat) {
      pendingHeartbeat = undefined;
      return;
    }
    if (channel !== topic) return;
    if (event === 'phx_close' || event === 'phx_error') return close();
    if (event === 'phx_reply' && ref === join) {
      subscription = payload?.response?.postgres_changes?.[0]?.id;
      if (payload?.status !== 'ok' || subscription == null) return close();
      clearTimeout(joinTimeout);
      onChange();
      heartbeat = setInterval(async () => {
        if (pendingHeartbeat || socket.readyState !== WebSocket.OPEN) return close();
        try {
          pendingHeartbeat = send('heartbeat', {}, undefined, 'phoenix');
          const current = await accessToken();
          if (!current || socket.readyState !== WebSocket.OPEN) return close();
          if (current !== lastToken) {
            send('access_token', { access_token: current });
            lastToken = current;
          }
        } catch {
          close();
        }
      }, 20000);
    }
    if (event === 'postgres_changes' && payload?.ids?.includes(subscription)) onChange();
  });
  socket.addEventListener('error', close);
  socket.addEventListener('close', () => {
    close();
    if (!stopped) onDisconnect?.();
  }, { once: true });
  return () => {
    stopped = true;
    close();
  };
}
