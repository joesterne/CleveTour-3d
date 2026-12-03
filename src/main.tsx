import {createRoot} from 'react-dom/client';
import App from './App.tsx';
import './index.css';

// Maps JavaScript API Quota & Auth Listeners
(window as any).gm_authFailure = () => {
  (window as any).__gmpAuthFailureDetected = true;
  window.dispatchEvent(new CustomEvent('gmp-auth-failure'));
};
const origError = console.error;
console.error = (...args: unknown[]) => {
  const msg = args.map((a) => String(a)).join(' ');
  if (msg.includes('OverQuotaMapError') || msg.includes('QuotaExceededError')) {
    window.dispatchEvent(new CustomEvent('gmp-quota-exceeded'));
  }
  if (
    msg.includes('RefererNotAllowedMapError') ||
    msg.includes('ApiNotActivatedMapError') ||
    msg.includes('InvalidKeyMapError') ||
    msg.includes('You must enable Billing on the Google Cloud Project') ||
    msg.includes('BillingNotEnabledMapError')
  ) {
    (window as any).__gmpAuthFailureDetected = true;
    window.dispatchEvent(new CustomEvent('gmp-auth-failure'));
  }
  origError.apply(console, args);
};

createRoot(document.getElementById('root')!).render(<App />);


