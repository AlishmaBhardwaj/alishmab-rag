import https from 'https';
import aws4 from 'aws4';
import { defaultProvider } from '@aws-sdk/credential-provider-node';

const OPENSEARCH_ENDPOINT = process.env.OPENSEARCH_ENDPOINT ?? '';
const REGION = process.env.AWS_REGION ?? 'us-east-1';
const INDEX = process.env.OPENSEARCH_INDEX ?? 'career-docs';

export interface SearchResult {
    text: string;
    source: string;
    chunkIndex: number;
    score: number;
}

async function signedRequest(
    method: string,
    path: string,
    body?: object
): Promise<{ status: number; data: any }> {

    const credentials = await defaultProvider()();
    const bodyStr = body ? JSON.stringify(body) : '';

    const req = {
        host:    OPENSEARCH_ENDPOINT,
        path,
        method,
        service: 'es',
        region:  REGION,
        headers: {
            'Content-Type': 'application/json',
            'host':         OPENSEARCH_ENDPOINT,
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
            hostname: OPENSEARCH_ENDPOINT,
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

export async function searchSimilar(
    questionVector: number[],
    k: number = 5
): Promise<SearchResult[]> {

    const response = await signedRequest(
        'POST',
        `/${INDEX}/_search`,
        {
            size: k,
            query: {
                knn: {
                    vector: {
                        vector: questionVector,
                        k,
                    },
                },
            },
            _source: ['text', 'source', 'chunkIndex'],
        }
    );

    if (response.status !== 200) {
        throw new Error(`OpenSearch search failed: ${JSON.stringify(response.data)}`);
    }

    const hits = response.data?.hits?.hits ?? [];

    return hits.map((hit: any) => ({
        text:       hit._source.text,
        source:     hit._source.source,
        chunkIndex: hit._source.chunkIndex,
        score:      hit._score,
    }));
}