export interface ContextChunk {
    text:       string;
    source:     string;
    chunkIndex: number;
    score:      number;
}

export interface Message {
    id:        string;
    role:      'user' | 'assistant';
    content:   string;
    context?:  ContextChunk[];   // only on assistant messages
    loading?:  boolean;          // true while waiting for response
    error?:    boolean;          // true if request failed
    timing?:   { totalMs: number };
}

export interface AskResponse {
    question: string;
    answer:   string;
    context:  ContextChunk[];
    timing:   { totalMs: number };
}