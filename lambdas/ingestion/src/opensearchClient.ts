import https from 'https';
import aws4 from 'aws4';
import { defaultProvider } from '@aws-sdk/credential-provider-node';

const OPENSEARCH_ENDPOINT = process.env.OPENSEARCH_ENDPOINT ?? '';
const REGION = process.env.AWS_REGION ?? 'us-east-1';
const INDEX = process.env.OPENSEARCH_INDEX ?? 'career-docs';

async function signedRequest(
    method: string,
    path: string,
    body: string,           // always a string — caller decides format
    contentType: string,    // 'application/json' or 'application/x-ndjson'
): Promise<{ status: number; data: any }> {

    const credentials = await defaultProvider()();

    const req = {
        host:    OPENSEARCH_ENDPOINT,
        path,
        method,
        service: 'es',
        region:  REGION,
        headers: {
            'Content-Type': contentType,
            'host':         OPENSEARCH_ENDPOINT,
        } as Record<string, string>,
        body: body || undefined,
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
        if (body) httpReq.write(body);
        httpReq.end();
    });
}

export async function bulkStore(docs: Array<{
    id: string;
    text: string;
    vector: number[];
    source: string;
    chunkIndex: number;
}>): Promise<void> {

    const lines: string[] = [];

    for (const doc of docs) {
        lines.push(JSON.stringify({
            index: { _index: INDEX, _id: doc.id }
        }));

        lines.push(JSON.stringify({
            text:       doc.text,
            vector:     doc.vector,
            source:     doc.source,
            chunkIndex: doc.chunkIndex,
        }));
    }

    const bulkBody = lines.join('\n') + '\n';

    console.log(`Sending bulk request with ${docs.length} documents...`);
    console.log(`Body size: ${bulkBody.length} bytes`);

    const result = await signedRequest(
        'POST',
        '/_bulk',
        bulkBody,
        'application/x-ndjson',
    );

    console.log(`Bulk response status: ${result.status}`);

    if (result.status !== 200) {
        throw new Error(`Bulk store failed: ${JSON.stringify(result.data)}`);
    }

    if (result.data?.errors === true) {
        const errors = result.data.items
            ?.filter((item: any) => item.index?.error)
            ?.map((item: any) => item.index.error);
        if (errors?.length > 0) {
            throw new Error(`Bulk errors: ${JSON.stringify(errors)}`);
        }
    }

    console.log(`Bulk stored ${docs.length} documents successfully`);
}

export async function countDocuments(): Promise<number> {
    await signedRequest('POST', `/${INDEX}/_refresh`, '', 'application/json');

    const response = await signedRequest(
        'GET',
        `/${INDEX}/_count`,
        '',
        'application/json',
    );
    return response.data?.count ?? 0;
}

export async function deleteBySource(source: string): Promise<void> {
    const body = JSON.stringify({
        query: {
            term: { source },
        },
    });

    const result = await signedRequest(
        'POST',
        `/${INDEX}/_delete_by_query`,
        body,
        'application/json',
    );

    console.log(`  Deleted existing vectors for source="${source}", status=${result.status}`);
}