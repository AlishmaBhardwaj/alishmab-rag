import { useState } from 'react';
import type { KeyboardEvent } from 'react';

interface Props {
    onSend:   (question: string) => void;
    disabled: boolean;
}

export default function ChatInput({ onSend, disabled }: Props) {
    const [value, setValue] = useState('');

    const handleSend = () => {
        const trimmed = value.trim();
        if (!trimmed || disabled) return;
        onSend(trimmed);
        setValue('');
    };

    const handleKeyDown = (e: KeyboardEvent<HTMLTextAreaElement>) => {
        if (e.key === 'Enter' && !e.shiftKey) {
            e.preventDefault();
            handleSend();
        }
    };

    return (
        <div className="chat-input-container">
            <textarea
                className="chat-input"
                value={value}
                onChange={e => setValue(e.target.value)}
                onKeyDown={handleKeyDown}
                placeholder="Ask something about your software engineering career..."
                disabled={disabled}
                rows={2}
            />
            <button
                className="send-button"
                onClick={handleSend}
                disabled={disabled || !value.trim()}
            >
                {disabled ? '...' : 'Send'}
            </button>
        </div>
    );
}