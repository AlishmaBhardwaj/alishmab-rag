import https from 'https';
import http from 'http';
import { parse } from 'node-html-parser';

export async function fetchUrl(url: string): Promise<{
    text:  string;
    title: string;
    url:   string;
}> {
    console.log(`Fetching URL: ${url}`);

    const html = await downloadHtml(url);
    console.log(`Downloaded ${html.length} bytes of HTML`);

    const { text, title } = extractText(html);
    console.log(`Extracted ${text.length} chars of clean text`);
    console.log(`Title: ${title}`);

    if (text.length < 100) {
        throw new Error(`Could not extract meaningful text from: ${url}`);
    }

    return { text, title, url };
}

function downloadHtml(url: string): Promise<string> {
    return new Promise((resolve, reject) => {
        const client = url.startsWith('https') ? https : http;

        const req = client.get(url, {
            headers: {
                'User-Agent': 'Mozilla/5.0 (compatible; CareerRAGBot/1.0)',
                'Accept':     'text/html,application/xhtml+xml',
            },
        }, (res) => {

            if (res.statusCode === 301 || res.statusCode === 302) {
                const redirect = res.headers.location;
                if (redirect) {
                    console.log(`Redirecting to: ${redirect}`);
                    downloadHtml(redirect).then(resolve).catch(reject);
                    return;
                }
            }

            if (res.statusCode !== 200) {
                reject(new Error(`HTTP ${res.statusCode} for ${url}`));
                return;
            }

            let data = '';
            res.on('data', chunk => data += chunk);
            res.on('end',  ()    => resolve(data));
            res.on('error', reject);
        });

        req.on('error', reject);

        req.setTimeout(15000, () => {
            req.destroy();
            reject(new Error(`Timeout fetching ${url}`));
        });
    });
}

function extractText(html: string): { text: string; title: string } {

    const root = parse(html);

    const title = root.querySelector('title')?.text?.trim() ?? 'Unknown';

    const noiseSelectors = [
        'script', 'style', 'nav', 'header', 'footer',
        'aside', '.nav', '.header', '.footer', '.sidebar',
        '.menu', '.cookie', '.banner', '.ad', '.advertisement',
        '[role="navigation"]', '[role="banner"]', '[role="contentinfo"]',
    ];

    for (const selector of noiseSelectors) {
        root.querySelectorAll(selector).forEach(el => el.remove());
    }

    const contentSelectors = [
        'main', 'article', '.content', '#content',
        '.main-content', '#main', '.post', '.readme',
        '.markdown-body',
        '[role="main"]',
    ];

    let contentEl = null;
    for (const selector of contentSelectors) {
        contentEl = root.querySelector(selector);
        if (contentEl) {
            console.log(`Found content area: ${selector}`);
            break;
        }
    }

    const element = contentEl
        ?? root.querySelector('body')
        ?? root;

    const rawText = element.text;

    const cleanText = rawText
        .replace(/\t/g, ' ')
        .replace(/ {2,}/g, ' ')
        .replace(/\n{3,}/g, '\n\n')
        .split('\n')
        .map(line => line.trim())
        .filter(line => line.length > 0)
        .join('\n')
        .trim();

    return { text: cleanText, title };
}