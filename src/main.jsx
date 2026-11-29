import './style.css';
import React from 'react';
import ReactDOM from 'react-dom/client';

function App() {
  return (
    <div>
      <h1>Welcome to GreenGrocer 🥬</h1>
      <p>Fresh groceries delivered to your home!</p>
    </div>
  );
}

ReactDOM.createRoot(document.getElementById('root')).render(<App />);
