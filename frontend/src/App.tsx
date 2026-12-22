import { useEffect } from 'react';
import { BrowserRouter, useLocation } from 'react-router-dom';
import AppRoutes from './routes/AppRoutes';
import { Toaster } from 'react-hot-toast';
import { SettingsProvider } from './contexts/SettingsContext';
import {
  DEFAULT_FAVICON,
  DEFAULT_TITLE,
  SHOP_FAVICON,
  SHOP_TITLE,
  isShopPathname,
  setPageBranding,
} from './utils/branding';

import UpiRedirect from './pages/UpiRedirect';

function RouteBranding() {
  const { pathname } = useLocation();

  useEffect(() => {
    if (!isShopPathname(pathname)) {
      setPageBranding(DEFAULT_TITLE, DEFAULT_FAVICON);
    } else if (document.title !== SHOP_TITLE) {
      setPageBranding(SHOP_TITLE, SHOP_FAVICON);
    }
  }, [pathname]);

  return null;
}

function App() {
  const isPayRoute = window.location.search.includes('pa=') && window.location.search.includes('pn=');
  
  if (isPayRoute) {
    return (
      <BrowserRouter>
        <UpiRedirect />
      </BrowserRouter>
    );
  }

  return (
    <BrowserRouter>
      <RouteBranding />
      <Toaster position="top-right" containerClassName="print:hidden" />
      <SettingsProvider>
        <AppRoutes />
      </SettingsProvider>
    </BrowserRouter>
  );
}

export default App;
