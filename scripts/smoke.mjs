const baseUrl = (process.env.API_URL ?? 'http://localhost:4000').replace(/\/$/, '');
const apiUrl = `${baseUrl}/api`;
const login = process.env.SMOKE_LOGIN ?? 'demo@latex.studio';
const password = process.env.SMOKE_PASSWORD ?? 'Demo1234!';

let failures = 0;

function check(name, condition, detail = '') {
  const mark = condition ? 'PASS' : 'FAIL';
  if (!condition) {
    failures += 1;
  }
  console.log(`${mark}  ${name}${detail ? `  (${detail})` : ''}`);
}

async function request(path, options = {}, token) {
  return fetch(`${apiUrl}${path}`, {
    ...options,
    headers: {
      'content-type': 'application/json',
      ...(token ? { authorization: `Bearer ${token}` } : {}),
      ...(options.headers ?? {}),
    },
  });
}

async function json(response) {
  const data = await response.json().catch(() => null);
  return { status: response.status, data };
}

const health = await json(await request('/health'));
check('health endpoint', health.status === 200 && health.data?.status === 'ok', JSON.stringify(health.data));

const auth = await json(
  await request('/auth/login', {
    method: 'POST',
    body: JSON.stringify({ login, password }),
  }),
);
check('login', auth.status === 200 && Boolean(auth.data?.accessToken));
const token = auth.data?.accessToken;

if (token) {
  const projects = await json(await request('/projects', {}, token));
  const project = projects.data?.items?.[0];
  check('project listing', projects.status === 200 && Array.isArray(projects.data?.items), `${projects.data?.items?.length ?? 0} projects`);
  const sorted = await json(await request('/projects?sort=name&order=asc', {}, token));
  const names = (sorted.data?.items ?? []).map((item) => item.name);
  const ordered = names.every((name, index) => index === 0 || names[index - 1].localeCompare(name) <= 0);
  check('project sorting', sorted.status === 200 && ordered, names.join(' < '));
  if (project) {
    const search = await json(await request('/projects?q=wave&sort=name&order=asc', {}, token));
    check('project search', search.status === 200 && Array.isArray(search.data?.items), `q=wave -> ${search.data?.items?.length ?? 0}`);

    const compile = await json(await request(`/projects/${project.id}/compile`, { method: 'POST', body: '{}' }, token));
    check('LaTeX compilation', compile.status === 201 && compile.data?.ok === true, `${compile.data?.durationMs ?? '?'} ms`);

    const pdf = await fetch(`${apiUrl}/projects/${project.id}/pdf`, { headers: { authorization: `Bearer ${token}` } });
    const bytes = (await pdf.arrayBuffer()).byteLength;
    check('PDF generation', pdf.status === 200 && pdf.headers.get('content-type')?.includes('application/pdf'), `${bytes} bytes`);

    const detail = await json(await request(`/projects/${project.id}`, {}, token));
    check('project detail', detail.status === 200 && Array.isArray(detail.data?.files));
  }

  const validation = await request('/auth/register', {
    method: 'POST',
    body: JSON.stringify({ email: `invalid-${Date.now()}@example.com`, username: `invalid${Date.now()}`, name: 'Invalid', password: '123' }),
  });
  check('input validation', validation.status === 400, `HTTP ${validation.status}`);

  if (process.env.SKIP_EXTERNAL !== '1') {
    const crossref = await json(await request('/integrations/crossref/search?q=latex&limit=2', {}, token));
    check('Crossref integration', crossref.status === 200 && Array.isArray(crossref.data?.items), `${crossref.data?.items?.length ?? 0} works`);
  }
}

console.log(failures === 0 ? '\nAll checks passed.' : `\n${failures} check(s) failed.`);
process.exit(failures === 0 ? 0 : 1);
