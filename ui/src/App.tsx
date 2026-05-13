import { useState, useEffect, useRef } from 'react';
import type { Message } from './types';
import MessageComponent from './components/Message';
import ChatInput from './components/ChatInput';
import { askQuestion, healthCheck } from './services/api';
import './index.css';

export default function App() {
  const [messages, setMessages]   = useState<Message[]>([]);
  const [loading, setLoading]     = useState(false);
  const [apiStatus, setApiStatus] = useState<'checking' | 'online' | 'offline'>('checking');
  const bottomRef                 = useRef<HTMLDivElement>(null);

  useEffect(() => {
    healthCheck().then(ok => {
      setApiStatus(ok ? 'online' : 'offline');

      // Add welcome message
      setMessages([{
        id:      'welcome',
        role:    'assistant',
        content: ok
            ? 'Hi! I\'m your Career RAG Assistant. I can answer questions about software engineering careers, interviews, and promotions based on your career guide. What would you like to know?'
            : 'Cannot connect to the backend API. Please check your VITE_API_URL in .env.local.',
      }]);
    });
  }, []);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages]);

  const handleSend = async (question: string) => {
    const userMessage: Message = {
      id:      `user-${Date.now()}`,
      role:    'user',
      content: question,
    };

    const loadingMessage: Message = {
      id:      `loading-${Date.now()}`,
      role:    'assistant',
      content: '',
      loading: true,
    };

    setMessages(prev => [...prev, userMessage, loadingMessage]);
    setLoading(true);

    try {
      const response = await askQuestion(question);

      setMessages(prev => prev.map(msg =>
          msg.loading ? {
            id:      `assistant-${Date.now()}`,
            role:    'assistant' as const,
            content: response.answer,
            context: response.context,
            timing:  response.timing,
          } : msg
      ));

    } catch (error: any) {
      setMessages(prev => prev.map(msg =>
          msg.loading ? {
            id:      `error-${Date.now()}`,
            role:    'assistant' as const,
            content: `Error: ${error.message}`,
            error:   true,
          } : msg
      ));
    }

    setLoading(false);
  };

  return (
      <div className="app">

        <header className="header">
          <h1>Career RAG Assistant</h1>
          <div className={`status-badge status-${apiStatus}`}>
            {apiStatus === 'checking' && 'Connecting...'}
            {apiStatus === 'online'   && 'Online'}
            {apiStatus === 'offline'  && 'Offline'}
          </div>
        </header>

        <main className="messages-container">
          {messages.map(msg => (
              <MessageComponent key={msg.id} message={msg} />
          ))}
          <div ref={bottomRef} />
        </main>

        <footer className="input-footer">
          <ChatInput onSend={handleSend} disabled={loading} />
          <p className="input-hint">
            Press Enter to send · Shift+Enter for new line
          </p>
        </footer>

      </div>
  );
}