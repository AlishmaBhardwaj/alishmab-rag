import { useState } from 'react';
import type { ContextChunk } from '../types';

interface Props {
    context: ContextChunk[];
}

export default function ContextPanel({ context }: Props) {
    const [isOpen, setIsOpen] = useState(false);

    if (!context || context.length === 0) return null;

    return (
        <div className="context-panel">
            <button
                className="context-toggle"
                onClick={() => setIsOpen(!isOpen)}
            >
                {isOpen ? '▲ Hide Sources' : '▼ Show Sources'}
                <span className="context-count">{context.length} chunks</span>
            </button>

            {isOpen && (
                <div className="context-list">
                    {context.map((chunk, i) => (
                        <div key={i} className="context-chunk">
                            <div className="context-meta">
                                <span className="chunk-label">
                                    Chunk {chunk.chunkIndex}
                                </span>
                                <span className="chunk-score">
                                    score: {chunk.score.toFixed(4)}
                                </span>
                                <span className="chunk-source">
                                    {chunk.source}
                                </span>
                            </div>
                            <p className="chunk-text">{chunk.text}</p>
                        </div>
                    ))}
                </div>
            )}
        </div>
    );
}