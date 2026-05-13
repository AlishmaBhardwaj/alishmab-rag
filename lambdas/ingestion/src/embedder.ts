import {
    BedrockRuntimeClient,
    InvokeModelCommand,
} from '@aws-sdk/client-bedrock-runtime';

const bedrockClient = new BedrockRuntimeClient({
    region: process.env.AWS_REGION ?? 'us-east-1',
});

export async function embedText(text: string): Promise<number[]> {
    const command = new InvokeModelCommand({
        modelId:     'amazon.titan-embed-text-v2:0',
        body:        JSON.stringify({ inputText: text }),
        contentType: 'application/json',
        accept:      'application/json',
    });

    const response = await bedrockClient.send(command);
    const body = JSON.parse(new TextDecoder().decode(response.body));
    return body.embedding;
}

export async function embedBatch(
    texts: string[],
    delayMs: number = 100
): Promise<number[][]> {

    const embeddings: number[][] = [];

    for (let i = 0; i < texts.length; i++) {
        console.log(`Embedding chunk ${i + 1}/${texts.length}...`);
        const embedding = await embedText(texts[i]);
        embeddings.push(embedding);

        // Delay between calls to avoid Bedrock rate limiting
        if (i < texts.length - 1) {
            await new Promise(r => setTimeout(r, delayMs));
        }
    }

    return embeddings;
}