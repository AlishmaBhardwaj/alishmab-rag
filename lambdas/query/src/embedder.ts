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