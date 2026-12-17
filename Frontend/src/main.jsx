import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import App from './app/App'
import '../src/app/index.css'
import { store }from './app/app.store'
import { Provider } from 'react-redux'
import './features/shared/install' // catches the browser's install event, which fires early

createRoot(document.getElementById('root')).render(
   <Provider store={store}>

     <App />

   </Provider>
  
)
