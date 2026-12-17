import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { Provider as JotaiProvider } from 'jotai'
import { BrowserRouter } from 'react-router-dom'
import ExhibitionApp from './ExhibitionApp.jsx'

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <JotaiProvider>
      <BrowserRouter>
        <ExhibitionApp />
      </BrowserRouter>
    </JotaiProvider>
  </StrictMode>,
)
