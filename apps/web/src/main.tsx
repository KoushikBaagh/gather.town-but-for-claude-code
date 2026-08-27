import '@fontsource/press-start-2p';
import React from 'react';
import ReactDOM from 'react-dom/client';
import App from './App';
import './index.css';
import { connect } from './socket';

connect();

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>,
);
