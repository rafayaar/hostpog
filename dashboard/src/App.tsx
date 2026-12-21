import { lazy, Suspense, useEffect, useState } from 'react';
import { Route, Routes } from 'react-router-dom';
import { api, type User } from './lib/api';
import { AppProvider } from './lib/store';
import Layout from './components/Layout';
import Auth from './pages/Auth';
import Overview from './pages/Overview';

const Inbox = lazy(() => import('./pages/Inbox'));
const Replays = lazy(() => import('./pages/Replays'));
const Replay = lazy(() => import('./pages/Replay'));
const Events = lazy(() => import('./pages/Events'));
const Funnels = lazy(() => import('./pages/Funnels'));
const People = lazy(() => import('./pages/People'));
const Person = lazy(() => import('./pages/Person'));
const WidgetSettings = lazy(() => import('./pages/WidgetSettings'));
const Install = lazy(() => import('./pages/Install'));
const Team = lazy(() => import('./pages/Team'));
const Storage = lazy(() => import('./pages/Storage'));
const Phone = lazy(() => import('./pages/Phone'));
const Account = lazy(() => import('./pages/Account'));

export default function App() {
  const [state, setState] = useState<{ loading: boolean; user: User | null; needsSetup: boolean }>({ loading: true, user: null, needsSetup: false });

  const refresh = () =>
    api('/api/auth/status')
      .then((d) => setState({ loading: false, user: d.user, needsSetup: d.needsSetup }))
      .catch(() => setState({ loading: false, user: null, needsSetup: false }));

  useEffect(() => {
    refresh();
    const h = () => setState((s) => ({ ...s, user: null }));
    window.addEventListener('hostpog:unauthorized', h);
    return () => window.removeEventListener('hostpog:unauthorized', h);
  }, []);

  if (state.loading) return null;
  if (!state.user) return <Auth setup={state.needsSetup} onDone={refresh} />;

  return (
    <AppProvider user={state.user}>
      <Suspense fallback={null}>
        <Routes>
          <Route element={<Layout />}>
            <Route index element={<Overview />} />
            <Route path="inbox" element={<Inbox />} />
            <Route path="inbox/:id" element={<Inbox />} />
            <Route path="replays" element={<Replays />} />
            <Route path="replays/:id" element={<Replay />} />
            <Route path="events" element={<Events />} />
            <Route path="funnels" element={<Funnels />} />
            <Route path="people" element={<People />} />
            <Route path="people/:id" element={<Person />} />
            <Route path="widget" element={<WidgetSettings />} />
            <Route path="install" element={<Install />} />
            <Route path="team" element={<Team />} />
            <Route path="storage" element={<Storage />} />
            <Route path="storage" element={<Storage />} />
            <Route path="phone" element={<Phone />} />
            <Route path="account" element={<Account />} />
            <Route path="*" element={<Overview />} />
          </Route>
        </Routes>
      </Suspense>
    </AppProvider>
  );
}
