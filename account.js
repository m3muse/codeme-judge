import { supabaseUrl, supabasePublishableKey } from './config.js';

export const connected = Boolean(supabaseUrl && supabasePublishableKey);
export const schools = ['BIBA','BSB','BWYA','DULWICH','ISB','KISB','WAB','YCIS','LOCAL','NONE'];
export const schoolName = school => school === 'NONE' ? '학생 아님' : school;
export const cleanName = name => name.normalize('NFKC').trim().replace(/\s+/g, ' ');
// 로그인은 이메일로 한다. 이메일 인증은 하지 않고 아이디로만 쓴다(선생님 결정).
export const cleanEmail = email => email.normalize('NFKC').trim().toLowerCase();
export const validEmail = email => email.length <= 254 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
// 비밀번호는 4자 이상이면 된다. Supabase 최소 길이(6자)를 맞추려고 해시해서 보낸다.
export const passwordMin = 4;
const storageKey = 'codeme-auth';
let token = connected ? JSON.parse(sessionStorage.getItem(storageKey) ?? 'null') : null;
let refreshTask;

async function secret(password) {
  const bytes = await crypto.subtle.digest('SHA-256', new TextEncoder().encode('codeme-judge:' + password));
  return Array.from(new Uint8Array(bytes), byte => byte.toString(16).padStart(2, '0')).join('');
}

function session(value) {
  token = value;
  if (token) sessionStorage.setItem(storageKey, JSON.stringify(token));
  else sessionStorage.removeItem(storageKey);
}

export async function accessToken() {
  const previous = token;
  if (previous?.expires_at < Date.now() / 1000 + 30) {
    refreshTask ??= request('/auth/v1/token?grant_type=refresh_token', {
      method: 'POST', body: { refresh_token: previous.refresh_token }, authenticated: false
    }).then(refreshed => {
      if (token === previous) session(refreshed);
    }).finally(() => { refreshTask = undefined; });
    await refreshTask;
  }
  return token?.access_token;
}

export async function request(path, { method = 'GET', body, authenticated = true, prefer } = {}) {
  if (!connected) throw new Error('Supabase 연결이 필요해요.');
  const access = authenticated ? await accessToken() : null;
  const headers = { apikey: supabasePublishableKey, 'Content-Type': 'application/json' };
  if (access) headers.Authorization = 'Bearer ' + access;
  if (prefer) headers.Prefer = prefer;
  const response = await fetch(supabaseUrl.replace(/\/$/, '') + path, {
    method, headers, cache: 'no-store', body: body === undefined ? undefined : JSON.stringify(body)
  });
  const text = await response.text();
  const data = text ? JSON.parse(text) : null;
  if (!response.ok) throw Object.assign(new Error(data?.message ?? data?.msg ?? '요청을 처리하지 못했어요.'), { code: data?.error_code ?? data?.code });
  return data;
}

export async function currentUser() {
  if (!token) return null;
  const profiles = await request('/rest/v1/rpc/account_state', { method: 'POST', body: {} });
  return profiles[0] ?? null;
}

export async function login(email, password) {
  const body = { email: cleanEmail(email), password: await secret(password) };
  const result = await request('/auth/v1/token?grant_type=password', { method: 'POST', body, authenticated: false });
  session(result);
  return currentUser();
}

export async function signup({ email, name, birthday, school, password }) {
  try {
    await request('/auth/v1/signup', {
      method: 'POST', authenticated: false,
      body: { email: cleanEmail(email), password: await secret(password), data: { name: cleanName(name), birthday, school } }
    });
  } catch (error) {
    if (error.code === 'user_already_exists' || error.code === 'email_exists') return { taken: true };
    throw error;
  }
  return {};
}

export async function logout() {
  if (token) {
    try { await request('/auth/v1/logout', { method: 'POST' }); }
    finally { session(null); }
  }
}
