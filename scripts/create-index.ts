import https from 'https';
import { fromIni } from '@aws-sdk/credential-providers';
import aws4 from 'aws4';

const CONFIG = {
    endpoint: 'search-career-rag-kwv7jrhpd3s5nqgntpgkoboqve.us-east-1.es.amazonaws.com',
    region:   'us-east-1',
    profile:  'personal',
    index:    'career-docs',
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

async function main() {
    console.log('OpenSearch Index Setup');
    console.log(`Endpoint: ${CONFIG.endpoint}`);
    console.log(`Index: ${CONFIG.index}\n`);

    console.log('Checking cluster health...');
    const health = await request('GET', '/_cluster/health');
    console.log(`Status: ${health.data?.status}`);

    if (health.status !== 200) {
        console.error('Cannot reach cluster. Check endpoint + credentials.');
        console.error(health.data);
        process.exit(1);
    }

    console.log(`Deleting index '${CONFIG.index}' if exists...`);
    const del = await request('DELETE', `/${CONFIG.index}`);
    if (del.status === 200) {
        console.log('Deleted existing index');
    } else {
        console.log('No existing index found');
    }

    console.log(`Creating index '${CONFIG.index}'...`);

    const mapping = {
        settings: {
            index: {
                'knn': true,
                'number_of_shards': 1,
                'number_of_replicas': 0,
            },
        },
        mappings: {
            properties: {
                text: {
                    type: 'text',
                },
                source: {
                    type: 'keyword',
                },
                chunkIndex: {
                    type: 'integer',
                },
                vector: {
                    type: 'knn_vector',
                    dimension: 1024,
                    method: {
                        name: 'hnsw',
                        space_type: 'l2',
                        engine: 'nmslib',
                        parameters: {
                            ef_construction: 128,
                            m: 16,
                        },
                    },
                },
            },
        },
    };

    const create = await request('PUT', `/${CONFIG.index}`, mapping);
    console.log('Response:', JSON.stringify(create.data));

    if (create.status !== 200) {
        console.error('Failed to create index');
        process.exit(1);
    }
    console.log('Index created\n');

    console.log('Verifying mapping...');
    const verify = await request('GET', `/${CONFIG.index}/_mapping`);
    const vectorField = verify.data?.[CONFIG.index]?.mappings?.properties?.vector;

    console.log('Vector field type:', vectorField?.type);
    console.log('Vector field dimension:', vectorField?.dimension);

    if (vectorField?.type === 'knn_vector' && vectorField?.dimension === 1024) {
        console.log('\nDone. Index is ready for vectors.');
        console.log(`Index: ${CONFIG.index}, Dimension: 1024, Fields: text, source, chunkIndex, vector`);
    } else {
        console.error('Vector field not set up correctly');
    }
}

main().catch(console.error);