import {
    BedrockRuntimeClient,
    InvokeModelCommand,
} from '@aws-sdk/client-bedrock-runtime';

const bedrockClient = new BedrockRuntimeClient({
    region: 'us-east-1',
});

async function embedText(text: string): Promise<number[]> {
    console.log(`\nEmbedding: "${text}"`);

    const command = new InvokeModelCommand({
        modelId: 'amazon.titan-embed-text-v2:0',
        body: JSON.stringify({ inputText: text }),
        contentType: 'application/json',
        accept: 'application/json',
    });

    const response = await bedrockClient.send(command);
    const responseBody = JSON.parse(
        new TextDecoder().decode(response.body)
    );

    return responseBody.embedding;
}

function cosineSimilarity(vecA: number[], vecB: number[]): number {
    const dotProduct = vecA.reduce((sum, a, i) => sum + a * vecB[i], 0);
    const magnitudeA = Math.sqrt(vecA.reduce((sum, a) => sum + a * a, 0));
    const magnitudeB = Math.sqrt(vecB.reduce((sum, b) => sum + b * b, 0));
    return dotProduct / (magnitudeA * magnitudeB);
}

async function main() {
    console.log('Bedrock Embeddings Test\n');

    const sentences = [
        'How do I get promoted to SDE-2?',
        'Tips for career growth and promotion',
        'What skills does a senior engineer need?',
        'Best pizza restaurants in Mumbai',
    ];

    const embeddings: number[][] = [];
    for (const sentence of sentences) {
        const embedding = await embedText(sentence);
        embeddings.push(embedding);
        console.log(`  Dimensions: ${embedding.length}`);
        console.log(`  First 5: [${embedding.slice(0, 5).map(n => n.toFixed(4)).join(', ')}...]`);
    }

    console.log('\nSimilarity Scores\n');
    console.log('Comparing: "How do I get promoted to SDE-2?" vs...\n');

    for (let i = 1; i < sentences.length; i++) {
        const similarity = cosineSimilarity(embeddings[0], embeddings[i]);
        console.log(`"${sentences[i]}"`);
        console.log(`  Similarity: ${similarity.toFixed(4)}\n`);
    }
}

main().catch(console.error);