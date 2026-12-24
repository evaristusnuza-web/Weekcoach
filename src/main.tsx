import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { HashRouter } from 'react-router-dom';

// Fonts are bundled, so the app looks right with no internet.
// Latin subsets only - smaller files, and the app supports English and French.
import '@fontsource/poppins/latin-500.css';
import '@fontsource/poppins/latin-600.css';
import '@fontsource/poppins/latin-700.css';
import '@fontsource/inter/latin-400.css';
import '@fontsource/inter/latin-500.css';
import '@fontsource/inter/latin-600.css';
import './index.css';

import App from './App';
import { ErrorBoundary } from './components/ErrorBoundary';
import { AuthProvider } from './state/AuthContext';
import { WeekProvider } from './state/WeekContext';
import { UIProvider } from './state/UIContext';
import { I18nProvider } from './i18n';
import { registerServiceWorker } from './lib/pwa';

// The offline file lives next to index.html, so a folder on the same host is enough.
registerServiceWorker();

createRoot(document.getElementById('root') as HTMLElement).render(
  <StrictMode>
    <ErrorBoundary>
      {/* Order matters: words and theme first, then the account, then the week. */}
      <I18nProvider>
        <UIProvider>
          <AuthProvider>
            <HashRouter>
              <WeekProvider>
                <App />
              </WeekProvider>
            </HashRouter>
          </AuthProvider>
        </UIProvider>
      </I18nProvider>
    </ErrorBoundary>
  </StrictMode>,
);
