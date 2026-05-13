export interface Chunk {
    text: string;
    chunkIndex: number;
    wordCount: number;
}

export function chunkDocument(
    text: string,
    chunkSize: number = 200,
    overlap: number = 50
): Chunk[] {

    const cleaned = text
        .replace(/\r\n/g, '\n')
        .replace(/\n{3,}/g, '\n\n')
        .trim();

    const words = cleaned.split(/\s+/);
    console.log(`Total words in document: ${words.length}`);

    const chunks: Chunk[] = [];
    let i = 0;
    let chunkIndex = 0;

    while (i < words.length) {
        const chunkWords = words.slice(i, i + chunkSize);

        if (chunkWords.length >= 20) {
            chunks.push({
                text: chunkWords.join(' '),
                chunkIndex,
                wordCount: chunkWords.length,
            });
            chunkIndex++;
        }

        i += chunkSize - overlap;
    }

    console.log(`Created ${chunks.length} chunks`);
    return chunks;
}