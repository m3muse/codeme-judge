import { supabaseUrl, supabasePublishableKey } from './config.js';

export const connected = Boolean(supabaseUrl && supabasePublishableKey);
export const schools = ['BIBA','BSB','BWYA','DULWICH','ISB','KISB','WAB','YCIS','LOCAL'];
export const cleanName = name => name.normalize('NFKC').trim().replace(/\s+/g, ' ');
// 로그인 아이디: 영문 소문자·숫자·_ 4~20자. 대문자로 써도 소문자로 받는다.
export const cleanId = loginId => loginId.normalize('NFKC').trim().toLowerCase();
export const validId = loginId => /^[a-z0-9_]{4,20}$/.test(loginId);
const storageKey = 'codeme-auth';
let token = connected ? JSON.parse(sessionStorage.getItem(storageKey) ?? 'null') : null;
let refreshTask;

async function identity(loginId) {
  const bytes = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(cleanId(loginId)));
  const id = Array.from(new Uint8Array(bytes).slice(0, 28), byte => byte.toString(16).padStart(2, '0')).join('');
  return id + '@login.codeme.invalid';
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
    method, headers, body: body === undefined ? undefined : JSON.stringify(body)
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

export async function login(loginId, password) {
  const body = { email: await identity(loginId), password };
  const result = await request('/auth/v1/token?grant_type=password', { method: 'POST', body, authenticated: false });
  session(result);
  return currentUser();
}

export async function suggestions(loginId) {
  const choices = [];
  const base = cleanId(loginId).slice(0, 16);
  for (let start = 1; choices.length < 2 && start < 101; start += 10) {
    const names = Array.from({ length: 10 }, (_, index) => base + '_' + (start + index));
    const emails = await Promise.all(names.map(identity));
    const taken = new Set(await request('/rest/v1/rpc/taken_names', { method: 'POST', authenticated: false, body: { candidates: emails } }));
    for (const [index, email] of emails.entries()) {
      if (!taken.has(email) && choices.length < 2) choices.push(names[index]);
    }
  }
  return choices;
}

export async function signup({ loginId, name, birthday, school, password }) {
  const email = await identity(loginId);
  const taken = await request('/rest/v1/rpc/taken_names', { method: 'POST', authenticated: false, body: { candidates: [email] } });
  if (taken.length) return { suggestions: await suggestions(loginId) };
  try {
    await request('/auth/v1/signup', {
      method: 'POST', authenticated: false,
      body: { email, password, data: { login_id: cleanId(loginId), name: cleanName(name), birthday, school } }
    });
  } catch (error) {
    if (error.code === 'user_already_exists') return { suggestions: await suggestions(loginId) };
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
