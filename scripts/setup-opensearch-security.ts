import https from 'https';
import { fromIni } from '@aws-sdk/credential-providers';
import aws4 from 'aws4';

const CONFIG = {
    endpoint:   'search-career-rag-kwv7jrhpd3s5nqgntpgkoboqve.us-east-1.es.amazonaws.com',
    region:     'us-east-1',
    profile:    'personal',
    backendRoles: [
        'arn:aws:iam::594161136461:user/cdk-user',
        'arn:aws:iam::594161136461:role/CareerRagLambdaStack-IngestionLambdaServiceRole447B-jXAFoVAmGPQk',
        'arn:aws:iam::594161136461:role/CareerRagLambdaStack-IngestionLambdaServiceRole447B-jXAFoVAmGPQk',
        'arn:aws:iam::594161136461:role/CareerRagLambdaStack-QueryLambdaServiceRole0A274106-CSfZeBphRcTh',
    ],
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
    console.log('OpenSearch Security Setup\n');

    console.log('Checking cluster health...');
    const health = await request('GET', '/_cluster/health');
    console.log(`   Status: ${health.data?.status}`);
    if (health.status !== 200) {
        console.error('Cannot reach cluster');
        process.exit(1);
    }
    console.log('   Reachable\n');

    console.log('Mapping all roles to all_access...');
    console.log('   Roles:', CONFIG.backendRoles);

    const mapping = await request(
        'PUT',
        '/_plugins/_security/api/rolesmapping/all_access',
        {
            backend_roles: CONFIG.backendRoles,
            hosts: [],
            users: ['admin'],
        }
    );

    console.log(`   Status: ${mapping.status}`);
    console.log('   Response:', JSON.stringify(mapping.data, null, 2));

    if (mapping.status === 200 || mapping.status === 201) {
        console.log('\nAll roles mapped successfully.');
    } else {
        console.error('\nMapping failed');
    }
}

main().catch(console.error);