import { APIGatewayProxyEventV2, APIGatewayProxyResultV2 } from 'aws-lambda';
import {
    S3Client,
    GetObjectCommand,
    ListObjectsV2Command,
} from '@aws-sdk/client-s3';
import { chunkDocument }                        from './chunker.js';
import { embedBatch }                           from './embedder.js';
import { bulkStore, countDocuments, deleteBySource } from './opensearchClient.js';
import { fetchUrl }                             from './urlFetcher.js';

const s3Client = new S3Client({
    region: process.env.AWS_REGION ?? 'us-east-1',
});

const BUCKET           = process.env.DOCUMENT_BUCKET ?? '';
const DOCUMENTS_PREFIX = 'documents/';

export const handler = async (
    event: APIGatewayProxyEventV2 | any
): Promise<APIGatewayProxyResultV2 | any> => {

    console.log('Ingestion lambda invoked');

    const path      = event.requestContext?.http?.path ?? '';
    const startTime = Date.now();

    try {
        if (path === '/ingest-url') {
            return await handleUrlIngestion(event, startTime);
        }
        return await handleS3Ingestion(event, startTime);

    } catch (error: any) {
        console.error('Ingestion failed:', error.message);

        if (event.requestContext) {
            return {
                statusCode: 500,
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ error: error.message }),
            };
        }
        throw error;
    }
};

async function handleUrlIngestion(
    event:     any,
    startTime: number
): Promise<any> {

    let url: string | undefined;
    if (event.body) {
        try {
            const body = JSON.parse(event.body);
            url = body.url?.trim();
        } catch {
            return response(400, { error: 'Invalid JSON body' });
        }
    }

    if (!url) {
        return response(400, {
            error: 'Missing required field: url',
            usage: 'POST /ingest-url with body: { "url": "https://..." }',
        });
    }

    console.log(`Ingesting URL: ${url}`);

    const { text, title } = await fetchUrl(url);

    const sourceId = url
        .replace('https://', '')
        .replace('http://', '')
        .replace(/\/$/, '')
        .substring(0, 80);

    await deleteBySource(sourceId);

    const chunks = chunkDocument(text, 200, 50);
    console.log(`Created ${chunks.length} chunks`);

    const texts      = chunks.map(c => c.text);
    const embeddings = await embedBatch(texts, 100);

    const docs = chunks.map((chunk, i) => ({
        id:         `url-${sourceId.replace(/[^a-z0-9]/gi, '-')}-${chunk.chunkIndex}`,
        text:       chunk.text,
        vector:     embeddings[i],
        source:     sourceId,
        chunkIndex: chunk.chunkIndex,
    }));

    await bulkStore(docs);

    const count  = await countDocuments();
    const result = {
        success:          true,
        url,
        title,
        sourceId,
        chunksCreated:    chunks.length,
        vectorsStored:    docs.length,
        totalDocsInIndex: count,
        durationMs:       Date.now() - startTime,
    };

    console.log('URL ingestion complete:', JSON.stringify(result, null, 2));
    return response(200, result);
}

async function handleS3Ingestion(
    event:     any,
    startTime: number
): Promise<any> {

    console.log('Bucket:', BUCKET);

    const files = await listDocuments(BUCKET, DOCUMENTS_PREFIX);
    console.log(`Found ${files.length} files:`, files);

    if (files.length === 0) {
        throw new Error(`No documents found in s3://${BUCKET}/${DOCUMENTS_PREFIX}`);
    }

    interface FileResult {
        fileName:      string;
        chunksCreated: number;
        vectorsStored: number;
    }

    const results: FileResult[] = [];
    let   totalChunks = 0;

    for (const fileKey of files) {
        console.log(`\nProcessing: ${fileKey}`);

        const fileName = fileKey.replace(DOCUMENTS_PREFIX, '');

        await deleteBySource(fileName);

        const text = await readFromS3(BUCKET, fileKey);
        console.log(`  Read ${text.length} chars`);

        const chunks = chunkDocument(text, 200, 50);
        console.log(`  Created ${chunks.length} chunks`);

        const texts      = chunks.map(c => c.text);
        const embeddings = await embedBatch(texts, 100);

        const docs = chunks.map((chunk, i) => ({
            id:         `${fileName.replace('.txt', '')}-${chunk.chunkIndex}`,
            text:       chunk.text,
            vector:     embeddings[i],
            source:     fileName,
            chunkIndex: chunk.chunkIndex,
        }));

        await bulkStore(docs);

        results.push({
            fileName,
            chunksCreated: chunks.length,
            vectorsStored: docs.length,
        });

        totalChunks += chunks.length;
        console.log(`  Done: ${fileName} (${chunks.length} chunks)`);
    }

    const count   = await countDocuments();
    const summary = {
        success:          true,
        filesProcessed:   files.length,
        totalChunks,
        totalDocsInIndex: count,
        durationMs:       Date.now() - startTime,
        files:            results,
    };

    console.log('Ingestion complete:', JSON.stringify(summary, null, 2));

    return event.requestContext
        ? response(200, summary)
        : summary;
}

function response(statusCode: number, body: object): any {
    return {
        statusCode,
        headers: { 'Content-Type': 'application/json' },
        body:    JSON.stringify(body),
    };
}

async function listDocuments(bucket: string, prefix: string): Promise<string[]> {
    const command  = new ListObjectsV2Command({ Bucket: bucket, Prefix: prefix });
    const response = await s3Client.send(command);

    return (response.Contents ?? [])
        .map(obj => obj.Key ?? '')
        .filter(key =>
            key.endsWith('.txt') ||
            key.endsWith('.pdf') ||
            key.endsWith('.md')
        );
}

async function readFromS3(bucket: string, key: string): Promise<string> {
    const command  = new GetObjectCommand({ Bucket: bucket, Key: key });
    const res      = await s3Client.send(command);

    if (!res.Body) throw new Error(`Empty S3 response: ${key}`);

    const chunks: Uint8Array[] = [];
    for await (const chunk of res.Body as any) {
        chunks.push(chunk);
    }

    return Buffer.concat(chunks).toString('utf-8');
}