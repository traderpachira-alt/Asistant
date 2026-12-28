import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { StoreProvider } from './store';
import { App } from './App';
import { UpdateProvider } from './update';
import './styles.css';

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <UpdateProvider>
      <StoreProvider>
        <App />
      </StoreProvider>
    </UpdateProvider>
  </StrictMode>,
);
