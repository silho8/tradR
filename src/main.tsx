import './pwaRegistration'
import React from 'react'
import ReactDOM from 'react-dom/client'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { BrowserRouter } from 'react-router-dom'
import App from './App'
import PWAUpdatePrompt from './PWAUpdatePrompt'
import './styles.css'
import '../design/figcraft/figcraft-ui-overrides.css'

const queryClient = new QueryClient({
  defaultOptions: {
    queries: { staleTime: 0, retry: 1, refetchOnWindowFocus: true, refetchOnReconnect: true }
  }
})

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <QueryClientProvider client={queryClient}>
      <BrowserRouter>
        <App />
        <PWAUpdatePrompt />
      </BrowserRouter>
    </QueryClientProvider>
  </React.StrictMode>
)
