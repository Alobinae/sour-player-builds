// Stand-in for Navidrome/Hermes on plain http (the test runner itself), for the bundled-UI test:
// JSON with and without CORS, a picture, a tone with Range support (like a song stream), SSE, and a
// place for the page to report to. Every request is logged.
const http = require('http');

const png = Buffer.from(
    'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8DwHwAFBQIAX8jx0gAAAABJRU5ErkJggg==',
    'base64',
);
// 3 s of a 440 Hz tone, 16-bit mono 8 kHz WAV
const rate = 8000;
const n = rate * 3;
const wav = Buffer.alloc(44 + n * 2);
wav.write('RIFF', 0); wav.writeUInt32LE(36 + n * 2, 4); wav.write('WAVE', 8); wav.write('fmt ', 12);
wav.writeUInt32LE(16, 16); wav.writeUInt16LE(1, 20); wav.writeUInt16LE(1, 22); wav.writeUInt32LE(rate, 24);
wav.writeUInt32LE(rate * 2, 28); wav.writeUInt16LE(2, 32); wav.writeUInt16LE(16, 34); wav.write('data', 36);
wav.writeUInt32LE(n * 2, 40);
for (let i = 0; i < n; i++) wav.writeInt16LE(Math.round(Math.sin((2 * Math.PI * 440 * i) / rate) * 8000), 44 + i * 2);

const cors = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*' };

http.createServer((req, res) => {
    console.log(new Date().toISOString(), req.method, req.url.slice(0, 300), 'origin=' + (req.headers.origin || '-'), 'range=' + (req.headers.range || '-'), 'ua=' + (req.headers['user-agent'] || '').slice(0, 60));
    const url = new URL(req.url, 'http://x');
    if (req.method === 'OPTIONS') { res.writeHead(204, cors); return res.end(); }
    if (url.pathname === '/api/ping') { res.writeHead(200, { ...cors, 'content-type': 'application/json' }); return res.end('{"ok":true}'); }
    if (url.pathname === '/api/nocors') { res.writeHead(200, { 'content-type': 'application/json' }); return res.end('{"ok":true}'); }
    if (url.pathname === '/pic.png') { res.writeHead(200, { 'content-type': 'image/png' }); return res.end(png); }
    if (url.pathname === '/tone.wav') {
        const m = /bytes=(\d*)-(\d*)/.exec(req.headers.range || '');
        if (m) {
            const start = m[1] ? +m[1] : 0;
            const end = m[2] ? Math.min(+m[2], wav.length - 1) : wav.length - 1;
            res.writeHead(206, { 'content-type': 'audio/wav', 'accept-ranges': 'bytes', 'content-range': `bytes ${start}-${end}/${wav.length}`, 'content-length': end - start + 1 });
            return res.end(wav.subarray(start, end + 1));
        }
        res.writeHead(200, { 'content-type': 'audio/wav', 'accept-ranges': 'bytes', 'content-length': wav.length });
        return res.end(wav);
    }
    if (url.pathname === '/sse') {
        res.writeHead(200, { ...cors, 'content-type': 'text/event-stream', 'cache-control': 'no-cache' });
        res.write('data: hi\n\n');
        return setTimeout(() => res.end(), 3000);
    }
    if (url.pathname === '/report' || url.pathname === '/beacon') {
        let body = '';
        req.on('data', (c) => (body += c));
        req.on('end', () => {
            console.log('REPORT', url.searchParams.get('d') || body);
            res.writeHead(200, cors);
            res.end('ok');
        });
        return;
    }
    res.writeHead(404, cors);
    res.end();
}).listen(8099, '0.0.0.0', () => console.log('listening 8099'));
