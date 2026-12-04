// nav-recorder.js — 직접 플레이하는 레이스의 진행률(%)을 시간별로 기록한다.
//
// 사용법
//   1) 안드로이드 화면 녹화를 켠다 (영상은 tools/nav-editor.html 에서 사용).
//   2) 이 스크립트를 실행하고, 게임에서 레이스를 직접 시작해 끝까지 플레이한다.
//   3) 레이스가 끝나면 ./NavRecords/rec-<날짜>.json 이 저장된다. (여러 판 연속 기록 가능)
//   4) 에디터에서 [🎬 영상] + [📈 녹화 로그]를 열고, 영상의 레이스 시작 프레임에서 [⏱ 여기가 시작].
//      더 정확하게 맞추려면 % 숫자가 바뀌는 프레임에서 [📍 여기 = ?%].
//
// 로그 형식: { points: [[레이스 시작 후 ms, 처음 보인 %], ...] }
// 봇(race-framework.js)과 똑같이 core.GetTrackPercentMatrix 로 읽으므로,
// 에디터가 계산하는 "%+ms" 는 봇이 실제로 보는 값과 같다.

const core = require('./core.js');

const OUT_DIR = './NavRecords/';
const END_GRACE_MS = 4000;   // 레이스 화면이 이만큼 안 보이면 종료로 판단
const MAX_JUMP = 5;          // 한 번에 이보다 크게 뛰는 값은 두 번 연속 읽혀야 인정 (오인식 방지)

requestScreenCapture();
sleep(1500);
files.ensureDir(OUT_DIR);

let hud = null;
try {
    hud = floaty.rawWindow(
        <frame bg="#99000000" padding="6">
            <text id="t" textColor="#ffd400" textSize="14sp">REC 대기</text>
        </frame>
    );
    hud.setTouchable(false);
    hud.setPosition(20, 200);
} catch (e) {
    console.log('floaty 사용 불가: ' + e);
}
function hudText(s) {
    if (hud) ui.run(() => hud.t.setText(s));
}

events.on('exit', () => { if (hud) hud.close(); });

toastLog('nav-recorder: 레이스를 직접 시작하세요 (종료 = 스크립트 정지)');

let raceNo = 0;
while (true) {
    hudText('REC 대기');
    let rec = recordOneRace();
    if (rec == null) continue;

    raceNo++;
    let name = 'rec-' + formatDate(new Date()) + '.json';
    files.write(OUT_DIR + name, JSON.stringify(rec));
    let last = rec.points[rec.points.length - 1];
    toastLog('저장: ' + name + ' (' + rec.points.length + '개, 마지막 ' + last[1] + '%, ' + (last[0] / 1000).toFixed(1) + 's)');
}

function recordOneRace() {
    // 레이스 화면 대기
    let img;
    while (true) {
        img = captureScreen();
        if (core.A9State(img).CurrentStage == 'race') break;
        sleep(50);
    }

    let t0 = Date.now();
    let points = [[0, 0]];
    let prev = 0, pending = null;
    let lastRaceSeen = t0, frames = 0;
    toast('기록 시작');

    while (true) {
        img = captureScreen();
        let now = Date.now();
        let t = now - t0;

        if (core.A9State(img).CurrentStage != 'race') {
            if (now - lastRaceSeen > END_GRACE_MS) break;
            continue;
        }
        lastRaceSeen = now;
        frames++;

        let p = core.GetTrackPercentMatrix(img);
        if (p > prev && p <= 100) {
            if (p - prev <= MAX_JUMP || (pending && pending.p == p)) {
                // 큰 점프가 확인된 경우, 처음 본 시각을 사용
                let at = (pending && pending.p == p) ? pending.t : t;
                points.push([at, p]);
                prev = p;
                pending = null;
                hudText('REC ' + p + '%  ' + (t / 1000).toFixed(1) + 's');
            } else {
                pending = { p: p, t: t };
            }
        } else if (pending && p != pending.p) {
            pending = null;
        }
    }

    let dur = lastRaceSeen - t0;
    if (points.length < 5) {
        toastLog('기록이 너무 짧아 버림 (' + points.length + '개)');
        return null;
    }
    return {
        version: 1,
        startedAt: t0,
        durationMs: dur,
        fps: Math.round(frames / (dur / 1000) * 10) / 10,
        points: points
    };
}

function formatDate(d) {
    let z = n => (n < 10 ? '0' : '') + n;
    return d.getFullYear() + z(d.getMonth() + 1) + z(d.getDate()) + '-' + z(d.getHours()) + z(d.getMinutes()) + z(d.getSeconds());
}
