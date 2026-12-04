#!/usr/bin/env node
// aj — AutoJs6 / AutoX.js 원격 개발 CLI (VSCode 확장 프로토콜 구현, 외부 의존성 없음)
//
// 프로토콜 요약
//   AutoJs6 : 원시 TCP. 프레임 = [int32BE 길이][int32BE 타입(1=JSON, 2=BYTES)][payload]
//             폰 서버(Server mode) 포트 7347 / PC 서버(Client mode, 폰이 접속) 포트 6347
//   AutoX.js: WebSocket. 텍스트 프레임 = JSON, 바이너리 프레임 = zip. 폰 포트 9317
//   공통    : 연결 직후 폰이 {type:'hello'} 를 보내고 PC 가 hello 로 응답하면 연결 완료.
//             명령 = {type:'command', data:{command, id, name, script}}
//             프로젝트 = zip 바이트 전송 후 {type:'bytes_command', md5, data:{command, id, name}}

import { spawnSync } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs';
import { createRequire } from 'node:module';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import zlib from 'node:zlib';

const AJ6_SERVER_PORT = 7347;
const AJ6_LISTEN_PORT = 6347;
const AUTOX_PORT = 9317;
const HANDSHAKE_TIMEOUT = 10_000;
// 폰(Client mode)이 PC 확장 버전을 최소 요구 버전과 비교하므로 충분히 큰 값을 보낸다.
const EXT_VERSION = '99.0.0';
const DEFAULT_IGNORE = ['.git', 'node_modules', '.vscode', '.idea', 'Images/Test/Out'];

// ---------------------------------------------------------------- utils

const c = process.stdout.isTTY
    ? { dim: s => `\x1b[2m${s}\x1b[0m`, red: s => `\x1b[31m${s}\x1b[0m`, green: s => `\x1b[32m${s}\x1b[0m`, yellow: s => `\x1b[33m${s}\x1b[0m` }
    : { dim: s => s, red: s => s, green: s => s, yellow: s => s };

const info = msg => console.error(c.dim(`[aj] ${msg}`));

class CliError extends Error {}

function die(msg) {
    console.error(c.red(`[aj] ${msg}`));
    process.exit(1);
}

function adb(args, { check = true } = {}) {
    const res = spawnSync(process.env.ADB || 'adb', args, { encoding: 'utf8' });
    if (res.error) throw new CliError(`adb 실행 실패: ${res.error.message}`);
    if (check && res.status !== 0) throw new CliError(`adb ${args.join(' ')} 실패: ${(res.stderr || res.stdout).trim()}`);
    return res.stdout;
}

function listAdbDevices() {
    return adb(['devices', '-l']).split('\n').slice(1)
        .map(line => line.trim()).filter(Boolean)
        .map(line => {
            const [serial, state, ...rest] = line.split(/\s+/);
            const props = Object.fromEntries(rest.map(kv => kv.split(':')));
            return { serial, state, model: props.model || '', product: props.product || '' };
        });
}

function pickAdbDevice(serial) {
    const devices = listAdbDevices().filter(d => d.state === 'device');
    if (serial) {
        if (!devices.some(d => d.serial === serial)) throw new CliError(`adb 기기 '${serial}' 를 찾을 수 없음`);
        return serial;
    }
    if (devices.length === 0) throw new CliError('연결된 adb 기기가 없음 (adb devices 확인)');
    if (devices.length > 1) throw new CliError(`adb 기기가 여러 대임. -s 로 지정: ${devices.map(d => d.serial).join(', ')}`);
    return devices[0].serial;
}

// 이미 같은 remote 로 포워딩된 포트가 있으면 재사용, 없으면 새로 할당
function adbForward(serial, remotePort) {
    const existing = adb(['forward', '--list']).split('\n')
        .map(l => l.trim().split(/\s+/))
        .find(([s, , remote]) => s === serial && remote === `tcp:${remotePort}`);
    if (existing) return Number(existing[1].replace('tcp:', ''));
    return Number(adb(['-s', serial, 'forward', 'tcp:0', `tcp:${remotePort}`]).trim());
}

function localIPs() {
    return Object.values(os.networkInterfaces()).flat()
        .filter(i => i && i.family === 'IPv4' && !i.internal).map(i => i.address);
}

// ---------------------------------------------------------------- zip

function walkFiles(root, ignore) {
    const out = [];
    const ignored = rel => ignore.some(p => rel === p || rel.startsWith(p + '/'));
    (function walk(dir) {
        for (const ent of fs.readdirSync(dir, { withFileTypes: true })) {
            const abs = path.join(dir, ent.name);
            const rel = path.relative(root, abs).split(path.sep).join('/');
            if (ignored(rel)) continue;
            if (ent.isDirectory()) walk(abs);
            else if (ent.isFile()) out.push(rel);
        }
    })(root);
    return out;
}

// 최소 zip 작성기 (deflate). entries: [{ name, data: Buffer }]
function buildZip(entries) {
    const locals = [];
    const centrals = [];
    let offset = 0;
    for (const { name, data } of entries) {
        const nameBuf = Buffer.from(name, 'utf8');
        const deflated = zlib.deflateRawSync(data);
        const useDeflate = deflated.length < data.length;
        const body = useDeflate ? deflated : data;
        const crc = zlib.crc32(data);
        const method = useDeflate ? 8 : 0;

        const local = Buffer.alloc(30);
        local.writeUInt32LE(0x04034b50, 0);
        local.writeUInt16LE(20, 4);
        local.writeUInt16LE(0x0800, 6); // UTF-8 파일명
        local.writeUInt16LE(method, 8);
        local.writeUInt32LE(crc, 14);
        local.writeUInt32LE(body.length, 18);
        local.writeUInt32LE(data.length, 22);
        local.writeUInt16LE(nameBuf.length, 26);
        locals.push(local, nameBuf, body);

        const central = Buffer.alloc(46);
        central.writeUInt32LE(0x02014b50, 0);
        central.writeUInt16LE(20, 4);
        central.writeUInt16LE(20, 6);
        central.writeUInt16LE(0x0800, 8);
        central.writeUInt16LE(method, 10);
        central.writeUInt32LE(crc, 16);
        central.writeUInt32LE(body.length, 20);
        central.writeUInt32LE(data.length, 24);
        central.writeUInt16LE(nameBuf.length, 28);
        central.writeUInt32LE(offset, 42);
        centrals.push(central, nameBuf);

        offset += local.length + nameBuf.length + body.length;
    }
    const centralBuf = Buffer.concat(centrals);
    const end = Buffer.alloc(22);
    end.writeUInt32LE(0x06054b50, 0);
    end.writeUInt16LE(entries.length, 8);
    end.writeUInt16LE(entries.length, 10);
    end.writeUInt32LE(centralBuf.length, 12);
    end.writeUInt32LE(offset, 16);
    return Buffer.concat([...locals, centralBuf, end]);
}

// zip -> [{ name, data }] (stored / deflate entries, directories skipped)
function readZip(buf) {
    const eocd = buf.lastIndexOf(Buffer.from([0x50, 0x4b, 0x05, 0x06]));
    if (eocd < 0) throw new CliError('zip 파일이 아님');
    const count = buf.readUInt16LE(eocd + 10);
    let off = buf.readUInt32LE(eocd + 16);
    const entries = [];
    for (let i = 0; i < count; i++) {
        if (buf.readUInt32LE(off) !== 0x02014b50) throw new CliError('손상된 zip (central directory)');
        const method = buf.readUInt16LE(off + 10);
        const csize = buf.readUInt32LE(off + 20);
        const nlen = buf.readUInt16LE(off + 28), elen = buf.readUInt16LE(off + 30), clen = buf.readUInt16LE(off + 32);
        const lho = buf.readUInt32LE(off + 42);
        const name = buf.toString('utf8', off + 46, off + 46 + nlen);
        off += 46 + nlen + elen + clen;
        if (name.endsWith('/')) continue;
        const start = lho + 30 + buf.readUInt16LE(lho + 26) + buf.readUInt16LE(lho + 28);
        const raw = buf.subarray(start, start + csize);
        if (method !== 0 && method !== 8) throw new CliError(`지원하지 않는 압축 방식 (${method}): ${name}`);
        entries.push({ name, data: method === 8 ? zlib.inflateRawSync(raw) : raw });
    }
    return entries;
}

function readProjectConfig(dir) {
    const p = path.join(dir, 'project.json');
    return fs.existsSync(p) ? JSON.parse(fs.readFileSync(p, 'utf8')) : null;
}

// main 을 지정하면 project.json 을 생성/덮어써서 해당 파일을 진입점으로 실행하게 한다.
function packProject(dir, { main } = {}) {
    const config = readProjectConfig(dir);
    const ignore = [...DEFAULT_IGNORE, ...((config && config.ignore) || [])];
    const files = walkFiles(dir, ignore);
    const entries = files
        .filter(rel => !(main && rel === 'project.json'))
        .map(rel => ({ name: rel, data: fs.readFileSync(path.join(dir, rel)) }));
    if (main) {
        const launch = {
            name: path.basename(dir),
            packageName: 'org.autojs.cli',
            versionName: '1.0.0',
            versionCode: 1,
            ...(config || {}),
            main,
        };
        entries.push({ name: 'project.json', data: Buffer.from(JSON.stringify(launch, null, 2)) });
    }
    const buffer = buildZip(entries);
    return { buffer, md5: crypto.createHash('md5').update(buffer).digest('hex'), count: entries.length };
}

function findProjectRoot(file) {
    let dir = path.dirname(file);
    while (true) {
        if (fs.existsSync(path.join(dir, 'project.json'))) return dir;
        const parent = path.dirname(dir);
        if (parent === dir) return path.dirname(file);
        dir = parent;
    }
}

// ---------------------------------------------------------------- transports

// AutoJs6: 8바이트 헤더 프레이밍
class Aj6Connection {
    constructor(socket) {
        this.socket = socket;
        this.handlers = { json: () => {}, close: () => {} };
        let buf = Buffer.alloc(0);
        socket.on('data', chunk => {
            buf = Buffer.concat([buf, chunk]);
            while (buf.length >= 8) {
                const len = buf.readInt32BE(0);
                const type = buf.readInt32BE(4);
                if (len < 0 || (type !== 1 && type !== 2)) {
                    socket.destroy(new Error(`잘못된 프레임 헤더 (len=${len}, type=${type})`));
                    return;
                }
                if (buf.length < 8 + len) break;
                const payload = buf.subarray(8, 8 + len);
                buf = buf.subarray(8 + len);
                if (type === 1) this.#dispatch(payload.toString('utf8'));
            }
        });
        socket.on('close', () => this.handlers.close());
        socket.on('error', e => info(`소켓 오류: ${e.message}`));
    }

    #dispatch(text) {
        try {
            this.handlers.json(JSON.parse(text));
        } catch {
            info(`JSON 파싱 실패: ${text.slice(0, 200)}`);
        }
    }

    #frame(type, payload) {
        const header = Buffer.alloc(8);
        header.writeInt32BE(payload.length, 0);
        header.writeInt32BE(type, 4);
        this.socket.write(Buffer.concat([header, payload]));
    }

    sendJson(obj) { this.#frame(1, Buffer.from(JSON.stringify(obj), 'utf8')); }
    sendBytes(buf) { this.#frame(2, buf); }
    helloReply() { return { type: 'hello', data: { extensionVersion: EXT_VERSION } }; }
    close() { return new Promise(r => this.socket.end(r)); }
}

// AutoX.js: WebSocket (Node 내장 WebSocket 클라이언트 사용)
class AutoxConnection {
    constructor(ws) {
        this.ws = ws;
        this.handlers = { json: () => {}, close: () => {} };
        ws.binaryType = 'arraybuffer';
        ws.addEventListener('message', ev => {
            if (typeof ev.data !== 'string') return;
            try {
                this.handlers.json(JSON.parse(ev.data));
            } catch {
                info(`JSON 파싱 실패: ${ev.data.slice(0, 200)}`);
            }
        });
        ws.addEventListener('close', () => this.handlers.close());
    }

    sendJson(obj) { this.ws.send(JSON.stringify({ message_id: `${Date.now()}_${Math.random()}`, ...obj })); }
    sendBytes(buf) { this.ws.send(buf); }
    helloReply() { return { type: 'hello', data: 'ok', version: '1.110.0', debug: false }; }
    close() {
        return new Promise(r => {
            this.ws.addEventListener('close', r);
            this.ws.close();
            setTimeout(r, 1000);
        });
    }
}

function connectTcp(host, port) {
    return new Promise((resolve, reject) => {
        const socket = net.connect(port, host, () => resolve(new Aj6Connection(socket)));
        socket.once('error', reject);
    });
}

function connectWs(url) {
    if (typeof WebSocket === 'undefined') throw new CliError('AutoX 모드는 Node 22+ (내장 WebSocket) 필요');
    return new Promise((resolve, reject) => {
        const ws = new WebSocket(url);
        ws.addEventListener('open', () => resolve(new AutoxConnection(ws)), { once: true });
        ws.addEventListener('error', () => reject(new CliError(`WebSocket 연결 실패: ${url}`)), { once: true });
    });
}

// 폰이 PC 로 접속해 오길 기다림 (AutoJs6 Client mode)
function listenTcp(port) {
    return new Promise((resolve, reject) => {
        const server = net.createServer(socket => {
            server.close();
            resolve(new Aj6Connection(socket));
        });
        server.once('error', reject);
        server.listen(port, '0.0.0.0', () => {
            info(`포트 ${port} 대기 중. AutoJs6 에서 Client mode 로 다음 주소에 접속: ${localIPs().join(', ') || '127.0.0.1'}`);
        });
    });
}

// ---------------------------------------------------------------- device session

class Device {
    constructor(conn) {
        this.conn = conn;
        this.name = null;
        this.closed = false;
        this.onLog = line => console.log(line);
        this.onClose = () => {};
    }

    // 폰이 먼저 hello 를 보내고 PC 가 응답하는 흐름
    handshake() {
        return new Promise((resolve, reject) => {
            const timer = setTimeout(() => reject(new CliError('핸드셰이크 시간 초과 (앱의 원격 개발 서버/클라이언트 설정 확인)')), HANDSHAKE_TIMEOUT);
            this.conn.handlers.close = () => {
                this.closed = true;
                clearTimeout(timer);
                reject(new CliError('핸드셰이크 전에 연결이 끊김. 앱이 해당 포트에서 대기 중인지 확인 '
                    + '(AutoJs6: 설정 → 서버 모드(Server mode) 켜기 / AutoX: 원격 디버그 서버 켜기)'));
            };
            this.conn.handlers.json = msg => {
                if (msg.type !== 'hello') return;
                clearTimeout(timer);
                const d = msg.data || {};
                this.name = d.device_name || 'unknown';
                this.version = d.app_version ? `${d.app_version} (${d.app_version_code})` : '?';
                this.conn.sendJson(this.conn.helloReply());
                this.conn.handlers.json = m => this.#onMessage(m);
                this.conn.handlers.close = () => {
                    this.closed = true;
                    this.onClose();
                };
                resolve(this);
            };
        });
    }

    #onMessage(msg) {
        if (msg.type === 'log') this.onLog(msg.data && msg.data.log);
        else if (msg.type === 'ping') this.conn.sendJson({ type: 'pong', data: msg.data });
    }

    command(command, data = {}) {
        this.conn.sendJson({ type: 'command', data: { ...data, command } });
    }

    bytesCommand(command, { buffer, md5 }, data) {
        this.conn.sendBytes(buffer);
        this.conn.sendJson({ type: 'bytes_command', md5, data: { ...data, command } });
    }

    close() { return this.conn.close(); }
}

async function connect(opts) {
    let conn;
    if (opts.lan) {
        if (opts.autox) throw new CliError('--lan 은 AutoJs6 전용');
        conn = await listenTcp(opts.port || AJ6_LISTEN_PORT);
    } else if (opts.host) {
        const [host, port] = opts.host.split(':');
        conn = opts.autox
            ? await connectWs(`ws://${host}:${port || AUTOX_PORT}/`)
            : await connectTcp(host, Number(port || AJ6_SERVER_PORT));
    } else {
        const serial = pickAdbDevice(opts.serial);
        const remote = opts.autox ? AUTOX_PORT : AJ6_SERVER_PORT;
        const local = adbForward(serial, remote);
        info(`adb ${serial}: localhost:${local} -> device:${remote}`);
        conn = opts.autox ? await connectWs(`ws://127.0.0.1:${local}/`) : await connectTcp('127.0.0.1', local);
    }
    const device = await new Device(conn).handshake();
    info(`연결됨: ${device.name} / ${opts.autox ? 'AutoX.js' : 'AutoJs6'} ${device.version}`);
    return device;
}

// 로그를 계속 출력. Ctrl+C 시 onInterrupt 실행 후 종료.
function follow(device, onInterrupt) {
    return new Promise(resolve => {
        let interrupted = false;
        device.onClose = () => {
            info('기기 연결 끊김');
            resolve(1);
        };
        process.on('SIGINT', async () => {
            if (interrupted) process.exit(130);
            interrupted = true;
            if (onInterrupt) await onInterrupt();
            await device.close();
            resolve(0);
        });
    });
}

// ---------------------------------------------------------------- commands

const HELP = `aj — AutoJs6 / AutoX.js 원격 개발 CLI

사용법: aj <명령> [옵션]

명령:
  devices                 adb 기기 목록
  run <file.js>           프로젝트 폴더 전체를 보내고 <file.js> 를 진입점으로 실행 (로그 follow)
  run-project [dir]       project.json 의 main 으로 프로젝트 실행
  push [dir]              프로젝트 폴더를 기기 작업 디렉터리에 저장 (save_project)
  save <file>             단일 파일을 기기 작업 디렉터리에 저장
  stop-all                실행 중인 모든 스크립트 중지
  log                     기기 로그 스트리밍
  se-new <이름>           템플릿으로 새 특별 이벤트 폴더 만들기 (templates/special-event)
  se-import <file.zip>    특별 이벤트 패키지를 Scripts/Images/SpecialEvents/ 에 가져오기 (검사 포함)
  se-export <이름>        특별 이벤트를 공유용 zip 으로 내보내기

연결 옵션 (기본: adb 포워딩 → AutoJs6 Server mode, 포트 ${AJ6_SERVER_PORT}):
  -s, --serial <id>       adb 기기 지정
  --host <ip[:port]>      LAN 으로 기기에 직접 접속
  --lan [--port <n>]      PC 가 ${AJ6_LISTEN_PORT} 포트에서 대기, 폰이 Client mode 로 접속
  --autox                 AutoX.js 프로토콜 (WebSocket, 포트 ${AUTOX_PORT})

run 옵션:
  --project <dir>         프로젝트 루트 (기본: project.json 이 있는 상위 폴더, 없으면 파일 폴더)
  --single                프로젝트 없이 스크립트 텍스트만 전송 (require/이미지 상대경로 불가)
  -d, --detach            전송 후 바로 종료 (로그 follow 안 함)
  -k, --keep              Ctrl+C 시 스크립트를 중지하지 않음

se-new / se-import / se-export 옵션:
  --scripts <dir>         Scripts 폴더 (기본: cli/../Scripts)
  --name <이름>           가져올 이벤트 이름 (기본: zip 안 폴더 이름 또는 zip 파일 이름)
  --force                 같은 이름의 이벤트가 있으면 덮어쓰기
  -o, --out <file>        내보낼 zip 경로 (기본: <이름>.zip)

환경변수: ADB (adb 실행 파일 경로)
`;

function parseArgs(argv) {
    const opts = { _: [] };
    const takesValue = { '-s': 'serial', '--serial': 'serial', '--host': 'host', '--port': 'port', '--project': 'project',
        '--scripts': 'scripts', '--name': 'name', '-o': 'out', '--out': 'out' };
    const flags = { '--lan': 'lan', '--autox': 'autox', '--single': 'single', '-d': 'detach', '--detach': 'detach', '-k': 'keep', '--keep': 'keep',
        '--force': 'force', '-h': 'help', '--help': 'help' };
    for (let i = 0; i < argv.length; i++) {
        const a = argv[i];
        if (takesValue[a]) {
            if (i + 1 >= argv.length) throw new CliError(`${a} 에 값이 필요함`);
            opts[takesValue[a]] = argv[++i];
        } else if (flags[a]) opts[flags[a]] = true;
        else if (a.startsWith('-')) throw new CliError(`알 수 없는 옵션: ${a}`);
        else opts._.push(a);
    }
    return opts;
}

function requireFile(p, what = '파일') {
    if (!p) throw new CliError(`${what} 경로가 필요함`);
    const abs = path.resolve(p);
    if (!fs.existsSync(abs)) throw new CliError(`${what} 없음: ${abs}`);
    return abs;
}

async function cmdRun(opts) {
    const file = requireFile(opts._[1]);
    const device = await connect(opts);
    const stop = opts.keep ? null : async () => {
        info('스크립트 중지 (stopAll)');
        device.command('stopAll');
    };

    if (opts.single) {
        device.command('run', { id: file, name: file, script: fs.readFileSync(file, 'utf8') });
        info(`실행: ${path.basename(file)} (단일 스크립트)`);
    } else {
        const root = opts.project ? requireFile(opts.project, '프로젝트 폴더') : findProjectRoot(file);
        const main = path.relative(root, file).split(path.sep).join('/');
        if (main.startsWith('..')) throw new CliError(`${file} 이 프로젝트 ${root} 밖에 있음`);
        const zip = packProject(root, { main });
        // push 와 기기 측 캐시 폴더(md5(id))가 섞이지 않도록 id 를 구분
        device.bytesCommand('run_project', zip, { id: `${root}#run`, name: path.basename(root) });
        info(`실행: ${main} (프로젝트 ${root}, 파일 ${zip.count}개, ${(zip.buffer.length / 1024).toFixed(0)}KB)`);
    }

    if (opts.detach) return device.close();
    return follow(device, stop);
}

async function cmdRunProject(opts) {
    const root = requireFile(opts._[1] || '.', '프로젝트 폴더');
    const config = readProjectConfig(root);
    if (!config || !config.main) throw new CliError(`${root}/project.json 에 main 이 없음. 'aj run <file>' 사용`);
    const zip = packProject(root);
    const device = await connect(opts);
    device.bytesCommand('run_project', zip, { id: `${root}#run`, name: path.basename(root) });
    info(`실행: ${config.main} (파일 ${zip.count}개)`);
    if (opts.detach) return device.close();
    return follow(device, opts.keep ? null : async () => device.command('stopAll'));
}

async function cmdPush(opts) {
    const root = requireFile(opts._[1] || '.', '프로젝트 폴더');
    const zip = packProject(root);
    const device = await connect(opts);
    device.bytesCommand('save_project', zip, { id: root, name: path.basename(root) });
    info(`저장: ${path.basename(root)}/ (파일 ${zip.count}개, ${(zip.buffer.length / 1024).toFixed(0)}KB) → 기기 작업 디렉터리`);
    // 기기가 수신을 끝낼 시간을 둔 뒤 종료
    await new Promise(r => setTimeout(r, 1500));
    return device.close();
}

async function cmdSave(opts) {
    const file = requireFile(opts._[1]);
    const device = await connect(opts);
    device.command('save', { id: file, name: file, script: fs.readFileSync(file, 'utf8') });
    info(`저장: ${path.basename(file)} → 기기 작업 디렉터리`);
    await new Promise(r => setTimeout(r, 500));
    return device.close();
}

async function cmdStopAll(opts) {
    const device = await connect(opts);
    device.command('stopAll');
    info('stopAll 전송');
    await new Promise(r => setTimeout(r, 300));
    return device.close();
}

async function cmdLog(opts) {
    const device = await connect(opts);
    info('로그 수신 중 (Ctrl+C 로 종료)');
    return follow(device, null);
}

// ---------------------------------------------------------------- special event packages
//
// 패키지 = zip 안의 <이름>/ 폴더: event.json (profile 항목) + event_selector.png, event_lobby.png, <stage>.png ...
// 가져오면 Scripts/Images/SpecialEvents/<이름>/ 에 풀리고, core.js 가 event.json 을 profile.<이름> 으로 읽는다.

const SE_REQUIRED = ['event.json', 'event_selector.png', 'event_lobby.png'];

// path for messages: relative to cwd when it's inside it
function shown(p) {
    const r = path.relative(process.cwd(), p);
    return r.startsWith('..') ? p : r;
}

function scriptsDir(opts) {
    const dir = path.resolve(opts.scripts || path.join(path.dirname(new URL(import.meta.url).pathname), '..', 'Scripts'));
    if (!fs.existsSync(path.join(dir, 'Images', 'SpecialEvents'))) throw new CliError(`Scripts 폴더가 아님: ${dir} (--scripts 로 지정)`);
    return dir;
}

// 문제 목록을 돌려준다 (치명적이면 error, 아니면 warning)
function checkEventPackage(files, scripts) {
    const errors = [], warnings = [];
    for (const f of SE_REQUIRED) if (!files.has(f)) errors.push(`${f} 없음`);
    if (!files.has('event.json')) return { errors, warnings };
    let cfg;
    try {
        cfg = JSON.parse(files.get('event.json').toString('utf8'));
    } catch (e) {
        errors.push(`event.json 문법 오류: ${e.message}`);
        return { errors, warnings };
    }
    if (typeof cfg.stage !== 'string') errors.push('event.json 에 stage (예: "stage6") 없음');
    else if (!files.has(cfg.stage + '.png')) errors.push(`${cfg.stage}.png 없음 (event.json 의 stage)`);
    // navigation: 이름 / 명령 배열 / 스테이지별 { "stage5": 이름 또는 배열 }
    const nav = cfg.navigation;
    const names = [];
    if (typeof nav === 'string') names.push(nav);
    else if (nav && typeof nav === 'object' && !Array.isArray(nav)) {
        for (const [stage, v] of Object.entries(nav)) {
            if (!/^stage\d+$/.test(stage)) errors.push(`navigation 의 키는 "stageN" 이어야 함: "${stage}"`);
            else if (!files.has(stage + '.png')) warnings.push(`navigation 에 ${stage} 가 있지만 ${stage}.png 없음`);
            if (typeof v === 'string') names.push(v);
        }
    }
    // "KEY" = Navs/navigations.js, "file/KEY" = Navs/file.js (core.js resolveNavigation 과 같은 규칙)
    const req = createRequire(import.meta.url);
    for (const n of names) {
        const slash = n.indexOf('/');
        const file = slash < 0 ? 'navigations' : n.slice(0, slash);
        const key = slash < 0 ? n : n.slice(slash + 1);
        try {
            if (!req(path.join(scripts, 'Navs', file + '.js'))[key])
                warnings.push(`navigation "${n}": Navs/${file}.js 에 ${key} 없음 (경로 없이 달림)`);
        } catch (e) {
            warnings.push(`navigation "${n}": Navs/${file}.js 를 읽지 못함 (${e.message.split('\n')[0]})`);
        }
    }
    return { errors, warnings };
}

function cmdSeNew(opts) {
    const name = opts._[1];
    if (!name || !/^[A-Za-z0-9_-]+$/.test(name)) throw new CliError('이벤트 이름이 필요함 (영문/숫자/_/-)');
    const scripts = scriptsDir(opts);
    const template = path.join(path.dirname(new URL(import.meta.url).pathname), '..', 'templates', 'special-event');
    const target = path.join(scripts, 'Images', 'SpecialEvents', name);
    if (fs.existsSync(target)) throw new CliError(`이미 있음: ${target}`);
    fs.mkdirSync(target, { recursive: true });
    fs.copyFileSync(path.join(template, 'event.json'), path.join(target, 'event.json'));
    console.log(c.green(`[aj] ${name} 만듦 → ${shown(target)}`));
    console.log(`다음 이미지를 넣고 event.json 을 고치세요 (설명/가이드: ${shown(template)}/README.md):
  - event_selector.png   특별 이벤트 탭 목록의 배너 이름
  - event_lobby.png      이벤트 화면 왼쪽 위 이름
  - stage1.png           달릴 스테이지 카드의 숫자 + 별 (event.json 의 stage 와 같은 이름)`);
}

function cmdSeImport(opts) {
    const zipPath = requireFile(opts._[1], 'zip');
    const scripts = scriptsDir(opts);
    let entries = readZip(fs.readFileSync(zipPath));

    // zip 안에 <이름>/ 폴더 하나가 있으면 그 이름, 아니면 zip 파일 이름
    const tops = new Set(entries.map(e => e.name.split('/')[0]));
    let name = path.basename(zipPath, path.extname(zipPath));
    if (tops.size === 1 && entries.every(e => e.name.includes('/'))) {
        name = [...tops][0];
        entries = entries.map(e => ({ ...e, name: e.name.slice(name.length + 1) }));
    }
    if (opts.name) name = opts.name;
    if (!/^[A-Za-z0-9_-]+$/.test(name)) throw new CliError(`이벤트 이름은 영문/숫자/_/- 만: "${name}"`);

    const files = new Map();
    for (const e of entries) {
        if (e.name.includes('/') || !/^[A-Za-z0-9_.@!-]+\.(png|json)$/.test(e.name))
            throw new CliError(`패키지에 허용되지 않는 파일: ${e.name} (png/json, 하위 폴더 없음)`);
        files.set(e.name, e.data);
    }
    const { errors, warnings } = checkEventPackage(files, scripts);
    warnings.forEach(w => console.error(c.yellow(`[aj] 경고: ${w}`)));
    if (errors.length) throw new CliError(`잘못된 패키지:\n  - ${errors.join('\n  - ')}`);

    const target = path.join(scripts, 'Images', 'SpecialEvents', name);
    if (fs.existsSync(target)) {
        if (!opts.force) throw new CliError(`${name} 이(가) 이미 있음: ${target} (--force 로 덮어쓰기)`);
        fs.rmSync(target, { recursive: true });
    }
    fs.mkdirSync(target, { recursive: true });
    for (const [f, data] of files) fs.writeFileSync(path.join(target, f), data);
    console.log(c.green(`[aj] ${name} 가져옴 (파일 ${files.size}개) → ${shown(target)}`));
}

function cmdSeExport(opts) {
    const name = opts._[1];
    if (!name) throw new CliError('이벤트 이름이 필요함 (Images/SpecialEvents/<이름>)');
    const scripts = scriptsDir(opts);
    const dir = path.join(scripts, 'Images', 'SpecialEvents', name);
    if (!fs.existsSync(dir)) throw new CliError(`이벤트 없음: ${dir}`);
    const files = new Map(fs.readdirSync(dir)
        .filter(f => fs.statSync(path.join(dir, f)).isFile())
        .map(f => [f, fs.readFileSync(path.join(dir, f))]));
    const { errors, warnings } = checkEventPackage(files, scripts);
    warnings.forEach(w => console.error(c.yellow(`[aj] 경고: ${w}`)));
    if (errors.length) throw new CliError(`내보낼 수 없음:\n  - ${errors.join('\n  - ')}`);
    const out = path.resolve(opts.out || `${name}.zip`);
    fs.writeFileSync(out, buildZip([...files].map(([f, data]) => ({ name: `${name}/${f}`, data }))));
    console.log(c.green(`[aj] ${name} 내보냄 (파일 ${files.size}개) → ${shown(out)}`));
}

function cmdDevices() {
    const devices = listAdbDevices();
    if (devices.length === 0) return console.log('(adb 기기 없음)');
    for (const d of devices) console.log(`${d.serial}\t${d.state}\t${d.model}`);
}

const COMMANDS = {
    devices: cmdDevices,
    run: cmdRun,
    'run-project': cmdRunProject,
    push: cmdPush,
    save: cmdSave,
    'stop-all': cmdStopAll,
    log: cmdLog,
    'se-new': cmdSeNew,
    'se-import': cmdSeImport,
    'se-export': cmdSeExport,
};

async function main() {
    const opts = parseArgs(process.argv.slice(2));
    const name = opts._[0];
    if (opts.help || !name) return console.log(HELP);
    const fn = COMMANDS[name];
    if (!fn) throw new CliError(`알 수 없는 명령: ${name} (aj --help)`);
    const code = await fn(opts);
    process.exit(typeof code === 'number' ? code : 0);
}

main().catch(e => die(e instanceof CliError ? e.message : (e.stack || String(e))));
