import {
    BedrockRuntimeClient,
    InvokeModelCommand,
} from '@aws-sdk/client-bedrock-runtime';

const bedrockClient = new BedrockRuntimeClient({
    region: process.env.AWS_REGION ?? 'us-east-1',
});

export async function generateAnswer(
    question: string,
    contextChunks: string[]
): Promise<string> {

    const context = contextChunks
        .map((chunk, i) => `[Context ${i + 1}]:\n${chunk}`)
        .join('\n\n');

    const prompt = `You are an expert career coach for software engineers with deep knowledge of the tech industry.

Use the provided context to answer the question naturally and conversationally, like a knowledgeable mentor would.

Guidelines:
- Answer directly and confidently
- Be specific and practical
- Use "Based on your experience..." or "Given that you're at Amazon..." type framing
- If the context has relevant info, use it naturally without saying "the context states"
- If something is partially in context, supplement with logical career advice
- Keep it conversational, not robotic
- Format with clear paragraphs, not excessive bullet points

Context from career knowledge base:
${context}

Question: ${question}

Answer as a helpful career mentor:`;

    const command = new InvokeModelCommand({
        modelId: 'anthropic.claude-3-haiku-20240307-v1:0',
        body: JSON.stringify({
            anthropic_version: 'bedrock-2023-05-31',
            max_tokens: 2048,
            messages: [
                {
                    role: 'user',
                    content: prompt,
                },
            ],
        }),
        contentType: 'application/json',
        accept:      'application/json',
    });

    const response = await bedrockClient.send(command);
    const body = JSON.parse(new TextDecoder().decode(response.body));

    return body.content?.[0]?.text ?? 'No answer generated';
}