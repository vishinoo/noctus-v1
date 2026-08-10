import React from 'react';
import ReactDOM from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
import { Toaster } from 'react-hot-toast';
import App from './App.jsx';
import './styles/index.css';

ReactDOM.createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <BrowserRouter>
      <App />
      <Toaster
        position="bottom-right"
        toastOptions={{
          style: { background: '#1e1e2a', color: '#fff', border: '1px solid #2a2a3a', fontSize: '13px' },
          success: { iconTheme: { primary: '#4cd97a', secondary: '#1e1e2a' } },
          error: { iconTheme: { primary: '#f06060', secondary: '#1e1e2a' } },
        }}
      />
    </BrowserRouter>
  </React.StrictMode>
);
