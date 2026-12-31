import '@fontsource-variable/inter/wght.css';
import './styles/tokens.css';
import './styles/app.css';

import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { createBrowserRouter, RouterProvider, ScrollRestoration } from 'react-router';

import { sampleMode, whenSignedOut } from './api/client.ts';
import { ApiError } from './api/errors.ts';
import { useAdmin } from './components/hooks.ts';
import { Toasts } from './components/overlay.tsx';
import { Shell } from './components/shell.tsx';
import { Empty, Failed, Page } from './components/ui.tsx';
import { Advertising } from './screens/advertising.tsx';
import { Challenges } from './screens/challenges.tsx';
import { Coins } from './screens/coins.tsx';
import { Commissions } from './screens/commissions.tsx';
import { Content } from './screens/content.tsx';
import { Deposits } from './screens/deposits.tsx';
import { Design } from './screens/design.tsx';
import { Finance } from './screens/finance.tsx';
import { Overview } from './screens/overview.tsx';
import { Referrals } from './screens/referrals.tsx';
import { BusinessReview, KycReview } from './screens/review.tsx';
import { PlatformRules } from './screens/rules.tsx';
import { SignIn } from './screens/sign-in.tsx';
import { Subscriptions } from './screens/subscriptions.tsx';
import { Users } from './screens/users.tsx';

const client = new QueryClient({
  defaultOptions: { queries: { staleTime: 15_000, retry: (times, error) => !(error instanceof ApiError && error.status > 0) && times < 2 } },
});
whenSignedOut(() => { void client.invalidateQueries({ queryKey: ['me'] }); });

/** Shows the sign-in page to anyone the API doesn't recognise as an admin. */
function Gate() {
  const admin = useAdmin();
  const denied = admin.error instanceof ApiError && (admin.error.status === 401 || admin.error.status === 403);
  return (
    <>
      <ScrollRestoration getKey={(location) => location.pathname} />
      {denied ? <SignIn /> : admin.data ? <Shell admin={admin.data} /> : admin.error ? <main className="door"><Failed error={admin.error} retry={() => admin.refetch()} /></main> : <main className="door" aria-busy="true" />}
      <Toasts />
    </>
  );
}

const Missing = () => <Page title="Page not found"><section className="card"><Empty title="There is nothing at this address">Choose a page from the menu.</Empty></section></Page>;

const router = createBrowserRouter([{
  element: <Gate />,
  children: [
    { path: '/', element: <Overview /> },
    { path: '/users', element: <Users /> },
    { path: '/kyc', element: <KycReview /> },
    { path: '/business', element: <BusinessReview /> },
    { path: '/referrals', element: <Referrals /> },
    { path: '/content', element: <Content /> },
    { path: '/challenges', element: <Challenges /> },
    { path: '/advertising', element: <Advertising /> },
    { path: '/subscriptions', element: <Subscriptions /> },
    { path: '/deposits', element: <Deposits /> },
    { path: '/coins', element: <Coins /> },
    { path: '/commissions', element: <Commissions /> },
    { path: '/finance', element: <Finance /> },
    { path: '/rules', element: <PlatformRules /> },
    ...(sampleMode ? [{ path: '/design', element: <Design /> }] : []),
    { path: '*', element: <Missing /> },
  ],
}]);

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <QueryClientProvider client={client}><RouterProvider router={router} /></QueryClientProvider>
  </StrictMode>,
);
