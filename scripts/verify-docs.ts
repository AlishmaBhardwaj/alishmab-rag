import { fromIni } from '@aws-sdk/credential-providers';
import https from 'https';
import aws4 from 'aws4';

const CONFIG = {
    endpoint: 'search-career-rag-kwv7jrhpd3s5nqgntpgkoboqve.us-east-1.es.amazonaws.com',
    region:   'us-east-1',
    profile:  'personal',
    index:    'career-docs',
};

async function request(method: string, path: string): Promise<any> {
    const credentials = await fromIni({ profile: CONFIG.profile })();

    const req = {
        host: CONFIG.endpoint, path, method,
        service: 'es', region: CONFIG.region,
        headers: {
            'Content-Type': 'application/json',
            'host': CONFIG.endpoint,
        } as Record<string, string>,
    };

    aws4.sign(req, {
        accessKeyId:     credentials.accessKeyId,
        secretAccessKey: credentials.secretAccessKey,
        sessionToken:    credentials.sessionToken,
    });

    return new Promise((resolve, reject) => {
        const httpReq = https.request(
            { hostname: CONFIG.endpoint, port: 443, path, method, headers: req.headers },
            (res) => {
                let data = '';
                res.on('data', c => data += c);
                res.on('end', () => resolve(JSON.parse(data)));
            }
        );
        httpReq.on('error', reject);
        httpReq.end();
    });
}

async function main() {
    // Force refresh first
    await request('POST', `/${CONFIG.index}/_refresh`);

    // Count
    const count = await request('GET', `/${CONFIG.index}/_count`);
    console.log('Raw count response:', JSON.stringify(count));

    // Sample docs
    const search = await request('GET', `/${CONFIG.index}/_search?size=3&_source=text,chunkIndex`);
    console.log('\nTotal hits:', search.hits?.total?.value);
    search.hits?.hits?.forEach((h: any) => {
        console.log(`  [${h._source.chunkIndex}] ${h._source.text.substring(0, 80)}...`);
    });
}

main().catch(console.error);