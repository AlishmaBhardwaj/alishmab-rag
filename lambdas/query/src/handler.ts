import { APIGatewayProxyEventV2, APIGatewayProxyResultV2 } from 'aws-lambda';
import { embedText } from './embedder.js';
import { searchSimilar } from './searcher.js';
import { generateAnswer } from './llm.js';

export const handler = async (
    event: APIGatewayProxyEventV2
): Promise<APIGatewayProxyResultV2> => {

    const method = event.requestContext.http.method;
    const path   = event.requestContext.http.path;

    if (method === 'GET' && path === '/health') {
        return buildResponse(200, {
            status:    'healthy',
            timestamp: new Date().toISOString(),
        });
    }

    if (method === 'POST' && path === '/ask') {
        return handleAsk(event);
    }

    return buildResponse(404, {
        error:           'Route not found',
        availableRoutes: ['GET /health', 'POST /ask'],
    });
};

async function handleAsk(
    event: APIGatewayProxyEventV2
): Promise<APIGatewayProxyResultV2> {

    const startTime = Date.now();

    let question: string | undefined;

    if (event.body) {
        try {
            const body = JSON.parse(event.body);
            question = body.question?.trim();
        } catch {
            return buildResponse(400, { error: 'Invalid JSON in request body' });
        }
    }

    if (!question) {
        return buildResponse(400, {
            error: 'Missing required field: question',
            usage: 'POST /ask with body: { "question": "your question" }',
        });
    }

    console.log('Question:', question);

    try {
        const questionVector = await embedText(question);
        const results = await searchSimilar(questionVector, 5);

        if (results.length === 0) {
            return buildResponse(200, {
                question,
                answer:  'No relevant information found in the knowledge base.',
                context: [],
            });
        }

        const contextTexts = results.map(r => r.text);
        const answer = await generateAnswer(question, contextTexts);

        return buildResponse(200, {
            question,
            answer,
            context: results.map(r => ({
                text:       r.text,
                source:     r.source,
                chunkIndex: r.chunkIndex,
                score:      r.score,
            })),
            timing: {
                totalMs: Date.now() - startTime,
            },
        });

    } catch (error: any) {
        console.error('RAG pipeline error:', error.message);
        return buildResponse(500, {
            error:   'Failed to generate answer',
            details: error.message,
        });
    }
}

function buildResponse(
    statusCode: number,
    body: object
): APIGatewayProxyResultV2 {
    return {
        statusCode,
        headers: {
            'Content-Type':                 'application/json',
            'Access-Control-Allow-Origin':  '*',
            'Access-Control-Allow-Headers': 'Content-Type',
            'Access-Control-Allow-Methods': 'POST, GET, OPTIONS',
        },
        body: JSON.stringify(body, null, 2),
    };
}