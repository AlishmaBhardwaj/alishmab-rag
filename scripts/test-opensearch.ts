import { fromIni } from '@aws-sdk/credential-providers';
import { BedrockRuntimeClient, InvokeModelCommand } from '@aws-sdk/client-bedrock-runtime';
import https from 'https';
import aws4 from 'aws4';

const CONFIG = {
    endpoint:  'search-career-rag-kwv7jrhpd3s5nqgntpgkoboqve.us-east-1.es.amazonaws.com',
    region:    'us-east-1',
    profile:   'personal',
    index:     'career-docs',
};

async function request(
    method: string,
    path: string,
    body?: object
): Promise<{ status: number; data: any }> {

    const credentials = await fromIni({ profile: CONFIG.profile })();
    const bodyStr = body ? JSON.stringify(body) : '';

    const req = {
        host:    CONFIG.endpoint,
        path,
        method,
        service: 'es',
        region:  CONFIG.region,
        headers: {
            'Content-Type': 'application/json',
            'host':         CONFIG.endpoint,
        } as Record<string, string>,
        body: bodyStr || undefined,
    };

    aws4.sign(req, {
        accessKeyId:     credentials.accessKeyId,
        secretAccessKey: credentials.secretAccessKey,
        sessionToken:    credentials.sessionToken,
    });

    return new Promise((resolve, reject) => {
        const options = {
            hostname: CONFIG.endpoint,
            port:     443,
            path,
            method,
            headers:  req.headers,
        };

        const httpReq = https.request(options, (res) => {
            let data = '';
            res.on('data', c => data += c);
            res.on('end', () => {
                try {
                    resolve({ status: res.statusCode ?? 0, data: JSON.parse(data) });
                } catch {
                    resolve({ status: res.statusCode ?? 0, data });
                }
            });
        });

        httpReq.on('error', reject);
        if (bodyStr) httpReq.write(bodyStr);
        httpReq.end();
    });
}

async function embedText(text: string): Promise<number[]> {
    const client = new BedrockRuntimeClient({ region: CONFIG.region });
    const command = new InvokeModelCommand({
        modelId:     'amazon.titan-embed-text-v2:0',
        body:        JSON.stringify({ inputText: text }),
        contentType: 'application/json',
        accept:      'application/json',
    });
    const response = await client.send(command);
    const body = JSON.parse(new TextDecoder().decode(response.body));
    return body.embedding;
}

async function main() {
    console.log('OpenSearch Vector Store + Search Test\n');

    console.log('1. Embedding and storing a test chunk...');
    const testChunk = 'To get promoted to SDE-2, you need to demonstrate ownership of features, handle ambiguity, and deliver end-to-end without constant guidance.';

    const vector = await embedText(testChunk);
    console.log(`   Embedded: ${vector.length} dimensions`);

    const storeResponse = await request(
        'POST',
        `/${CONFIG.index}/_doc/test-001`,
        {
            text:       testChunk,
            source:     'test',
            chunkIndex: 0,
            vector:     vector,
        }
    );

    console.log(`   Store status: ${storeResponse.status}`);
    if (storeResponse.status !== 200 && storeResponse.status !== 201) {
        console.error('Failed to store document:', storeResponse.data);
        process.exit(1);
    }
    console.log('   Document stored\n');

    console.log('2. Waiting for indexing...');
    await new Promise(r => setTimeout(r, 2000));
    console.log('   Done\n');

    console.log('3. Searching with similar question...');
    const question = 'How do I get promoted?';
    const questionVector = await embedText(question);
    console.log(`   Question: "${question}"`);

    const searchResponse = await request(
        'POST',
        `/${CONFIG.index}/_search`,
        {
            size: 3,
            query: {
                knn: {
                    vector: {
                        vector: questionVector,
                        k: 3,
                    },
                },
            },
            _source: ['text', 'source', 'chunkIndex'],
        }
    );

    console.log(`   Search status: ${searchResponse.status}`);

    const hits = searchResponse.data?.hits?.hits ?? [];
    console.log(`   Results found: ${hits.length}\n`);

    if (hits.length === 0) {
        console.error('No results returned');
        process.exit(1);
    }

    hits.forEach((hit: any, i: number) => {
        console.log(`   Result ${i + 1}:`);
        console.log(`     Score : ${hit._score}`);
        console.log(`     Text  : ${hit._source.text.substring(0, 100)}...`);
        console.log();
    });

    console.log('4. Cleaning up test document...');
    await request('DELETE', `/${CONFIG.index}/_doc/test-001`);
    console.log('   Test document deleted\n');

    console.log('All checks passed.');
    console.log('   Store vectors: working');
    console.log('   Search vectors: working');
}

main().catch(console.error);