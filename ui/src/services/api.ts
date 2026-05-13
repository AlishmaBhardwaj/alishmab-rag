import type { AskResponse } from '../types';

const API_BASE = import.meta.env.VITE_API_URL as string;

if (!API_BASE) {
    console.error('VITE_API_URL is not set! Check your .env.local file');
}

export async function askQuestion(question: string): Promise<AskResponse> {
    const response = await fetch(`${API_BASE}/ask`, {
        method:  'POST',
        headers: { 'Content-Type': 'application/json' },
        body:    JSON.stringify({ question }),
    });

    if (!response.ok) {
        const error = await response.json().catch(() => ({}));
        throw new Error(error.error ?? `HTTP ${response.status}`);
    }

    return response.json();
}

export async function healthCheck(): Promise<boolean> {
    try {
        const response = await fetch(`${API_BASE}/health`);
        return response.ok;
    } catch {
        return false;
    }
}