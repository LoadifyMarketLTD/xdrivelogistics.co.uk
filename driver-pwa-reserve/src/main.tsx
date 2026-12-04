import '../../public/brand/xdrive-typography-v1.css'
import '../../public/brand/xdrive-colour-system-v1.css'
import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './ReserveApp.tsx'
// Universal driver readability is intentionally loaded after the feature styles.
import './DriverReadability.css'
import './MobileCommercial.css'
import './OperationalForms.css'
import { installQaNetworkGuard } from './qaNetworkGuard.ts'

// The official production PWA supports authorised operations by default.
// Local, preview and explicit QA builds remain isolated; server permissions remain authoritative.
const productionLive = import.meta.env.PROD
  && location.origin === 'https://www.xdrivelogistics.co.uk'
  && (location.pathname === '/driver/reserve-pwa/' || location.pathname === '/driver/reserve-pwa/index.html')
  && import.meta.env.VITE_CX4A_QA_MOCK !== '1';
const qaMode = !productionLive;
installQaNetworkGuard({
  origin: location.origin,
  qaMode,
  allowAuthLogin: import.meta.env.VITE_CX4A_QA_MOCK !== '1',
  allowSyntheticLocalWrites: import.meta.env.VITE_QA_SYNTHETIC_LOCAL_WRITES === '1',
});

// Android Driver embeds this page inside Flutter SafeArea. The bridge is used
// here only for geometry, never to grant access or bypass authentication.
const nativeWindow = window as Window & { XDriveNativeSession?: { postMessage?: unknown } };
if (typeof nativeWindow.XDriveNativeSession?.postMessage === 'function') {
  document.documentElement.dataset.xdNativeSafeArea = 'true';
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)

if (import.meta.env.PROD && !qaMode && 'serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    void navigator.serviceWorker.register('/driver/reserve-pwa/sw.js').catch(error => {
      console.error('Local PWA offline registration failed', error)
    })
  })
}
