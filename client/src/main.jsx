import React from'react';
import ReactDOM from'react-dom/client';
import {HashRouter} from'react-router-dom';
import App from'./App.jsx';
import ErrorBoundary from'./components/ErrorBoundary.jsx';
import'./index.css';
import './liquid-glass.css';

// Global error handling for debugging in WebView
window.addEventListener('error', (e) => {
 console.error('[Global Error]', e.message,'at', e.filename,':', e.lineno);
});
window.addEventListener('unhandledrejection', (e) => {
 console.error('[Unhandled Rejection]', e.reason);
});

ReactDOM.createRoot(document.getElementById('root')).render(
 <React.StrictMode>
 <HashRouter>
 <ErrorBoundary>
 <App />
 </ErrorBoundary>
 </HashRouter>
 </React.StrictMode>
);
