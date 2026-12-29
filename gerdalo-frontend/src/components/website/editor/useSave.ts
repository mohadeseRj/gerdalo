import { useEffect, useRef, useState } from 'react';
import { ApiError } from '@/lib/api-client';
import { buildSignInUrl, withLocalePrefix } from '@/lib/redirects';
import { useLocale } from 'next-intl';
import { clearPending, keep, persist, request, serialize, type Draft, type Project } from './projects';

type Status = 'dirty' | 'saving' | 'saved' | 'failed' | 'capacity' | 'conflict' | 'session';
export function useSave(draft: Draft, owner: boolean, initial?: Project, resume = false) {
  const locale = useLocale();
  const project = useRef(initial);
  const latest = useRef(draft);
  latest.current = draft;
  const last = useRef(initial && !resume ? draft : undefined);
  const queue = useRef<Promise<Project | undefined>>(Promise.resolve(undefined));
  const [status, setStatus] = useState<Status>(last.current ? 'saved' : 'dirty');
  const [copy, setCopy] = useState(false);
  const [permission, setPermission] = useState(false);
  const [dismissed, setDismissed] = useState(false);
  const stopped = useRef(false);
  const stop = () => { stopped.current = true; };
  function save(forLogin = false, forceCopy = false) {
    const job = queue.current.then(async () => {
      const current = latest.current;
      if (stopped.current) return project.current;
      if (!forceCopy && last.current === current && project.current && !forLogin) return project.current;
      setStatus('saving');
      setDismissed(false);
      setPermission(false);
      try {
        const snapshot = await serialize(current);
        if (forLogin || owner) await keep(project.current, snapshot);
        if (forceCopy) project.current = undefined;
        if (!project.current) {
          project.current = await request<Project>('', 'POST', { name: current.designs[0].model.name });
          if (forLogin || owner) await keep(project.current, snapshot);
        }
        let p = project.current;
        if (owner && p.guest) {
          p = await request<Project>('/' + p.id + '/claim', 'POST');
          project.current = p;
        }
        const saved = await persist(p, snapshot);
        project.current = saved;
        last.current = current;
        if (owner) {
          await clearPending();
          const url = new URL(location.href);
          // The cart line being edited stays in the address.
          const line = url.searchParams.get('line');
          const order = url.searchParams.get('order');
          url.search = '?project=' + saved.id + (line ? '&line=' + encodeURIComponent(line) : '') + (order ? '&order=' + encodeURIComponent(order) : '');
          history.replaceState(history.state, '', url);
        }
        setStatus(latest.current === current ? 'saved' : 'dirty');
        return saved;
      } catch (error) {
        const reason = error instanceof ApiError ? error : undefined;
        setStatus(reason?.status === 401 || (owner && reason?.status === 404 && !project.current?.guest) ? 'session' : reason?.code === 'capacity' ? 'capacity' :
          reason?.code === 'conflict' ? 'conflict' : 'failed');
        return undefined;
      }
    });
    queue.current = job;
    return job;
  }
  useEffect(() => {
    if (last.current !== draft && status === 'saved') setStatus('dirty');
    if (stopped.current || !owner || last.current === draft || status === 'conflict' || status === 'capacity') return;
    if (!draft.designs.some(d => d.pages.some(page => page.length)) && !project.current) return;
    const run = () => {
      if (navigator.onLine) void save();
      else {
        setStatus('dirty');
        void serialize(draft).then(snapshot => keep(project.current, snapshot)).catch(() => setStatus('failed'));
      }
    };
    const timer = setTimeout(run, 650);
    window.addEventListener('online', run);
    return () => { clearTimeout(timer); window.removeEventListener('online', run); };
  }, [draft, owner]);
  async function login() {
    const saved = await save(true);
    if (!saved) { setPermission(true); return; }
    continueLogin();
  }
  function continueLogin() {
    const from = new URLSearchParams(location.search).get('from') === 'product' ? '&from=product' : '';
    const line = new URLSearchParams(location.search).get('line');
    const target = '/editor/?resume=1' + (project.current ? '&project=' + project.current.id : '') + from
      + (line ? '&line=' + encodeURIComponent(line) : '');
    location.assign(withLocalePrefix(buildSignInUrl(target), locale));
  }
  function newCopy() {
    setCopy(true);
    void save(false, true).finally(() => setCopy(false));
  }
  return { status, stop, save, login, continueLogin, permission, copy, newCopy, project: project.current, dismissed, setDismissed };
}
