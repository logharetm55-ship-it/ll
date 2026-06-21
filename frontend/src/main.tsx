import React from 'react'
import ReactDOM from 'react-dom/client'
import { BrowserRouter } from 'react-router-dom'
import { Toaster } from 'react-hot-toast'
import App from './App'
import { AuthProvider } from './lib/auth-context'
import { NotificationsProvider } from './lib/notifications-context'
import { ErrorBoundary } from './components/ErrorBoundary'
import './styles/globals.css'

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <ErrorBoundary>
      <BrowserRouter future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
        <AuthProvider>
          <NotificationsProvider>
            <App />
            <Toaster
              position="top-center"
              toastOptions={{
                duration: 4000,
                style: {
                  fontFamily: 'Cairo, sans-serif',
                  direction: 'rtl',
                  borderRadius: '12px',
                  padding: '12px 16px',
                  fontSize: '14px',
                },
                success: {
                  style: { background: '#10b981', color: '#fff' },
                  iconTheme: { primary: '#fff', secondary: '#10b981' },
                },
                error: {
                  style: { background: '#ef4444', color: '#fff' },
                  iconTheme: { primary: '#fff', secondary: '#ef4444' },
                },
              }}
            />
          </NotificationsProvider>
        </AuthProvider>
      </BrowserRouter>
    </ErrorBoundary>
  </React.StrictMode>
)
