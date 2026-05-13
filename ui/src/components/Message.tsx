import type { Message as MessageType } from '../types';
import ContextPanel from './ContextPanel';

interface Props {
    message: MessageType;
}

export default function Message({ message }: Props) {
    const isUser = message.role === 'user';

    return (
        <div className={`message ${isUser ? 'message-user' : 'message-assistant'}`}>

            <div className="message-role">
                {isUser ? 'You' : 'Career Assistant'}
            </div>

            <div className={`message-bubble ${message.error ? 'message-error' : ''}`}>
                {message.loading ? (
                    <div className="loading-dots">
                        <span>.</span><span>.</span><span>.</span>
                    </div>
                ) : (
                    <div className="message-content">
                        {message.content.split('\n').map((line, i) => (
                            <p key={i}>{line}</p>
                        ))}
                    </div>
                )}
            </div>

            {!isUser && message.timing && !message.loading && (
                <div className="message-timing">
                    {message.timing.totalMs}ms
                </div>
            )}

            {!isUser && message.context && !message.loading && (
                <ContextPanel context={message.context} />
            )}
        </div>
    );
}