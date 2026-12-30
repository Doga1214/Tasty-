import React from 'react';
import ReactDOM from 'react-dom/client';
import App from './App';
import ErrorBoundary, { reportClientError } from './components/ErrorBoundary';
import './index.css';

window.addEventListener('error', (event) => {
  reportClientError({
    message: event.message || 'Unhandled window error',
    stack: event.error?.stack || `${event.filename || ''}:${event.lineno || 0}`,
    source: 'window_error',
  });
});

window.addEventListener('unhandledrejection', (event) => {
  const reason = event.reason;
  reportClientError({
    message: reason?.message || String(reason || 'Unhandled promise rejection'),
    stack: reason?.stack || '',
    source: 'unhandled_rejection',
  });
});

ReactDOM.createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <ErrorBoundary>
      <App />
    </ErrorBoundary>
  </React.StrictMode>
);
