# 특별 이벤트 템플릿

특별 이벤트(Special Hunt / Special Event) 하나 = 폴더 하나입니다.

```
Scripts/Images/SpecialEvents/<이름>/
├── event.json           설정 (이 폴더의 event.json 이 기본값)
├── event_selector.png   특별 이벤트 탭 목록에서 이벤트 배너
├── event_lobby.png      이벤트에 들어간 화면의 이벤트 이름
└── stageN.png           달릴 스테이지 카드 (event.json 의 stage 와 같은 이름)
```

## 새 이벤트 만들기

1. `node cli/aj.mjs se-new <이름>` → 이 템플릿의 event.json 으로 폴더를 만듭니다 (이름은 영문/숫자/_/-).
2. 게임 화면을 캡처해서 아래 세 이미지를 잘라 넣습니다 (해상도 2340x1080 그대로, 축소 금지).
3. event.json 을 이벤트에 맞게 고칩니다.
4. `se.js` 를 실행하면 목록에 나옵니다. 공유는 `node cli/aj.mjs se-export <이름>` → zip.

캡처는 `adb exec-out screencap -p > screen.png` 로 하면 원본 해상도로 받을 수 있습니다.

## 이미지

| 파일 | 화면 | 자를 곳 | 가이드 |
|---|---|---|---|
| `event_selector.png` | 특별 이벤트 탭 (왼쪽 목록) | 배너의 이벤트 이름 글자 부분. 자동차 그림은 빼기 | `guide_event_selector.png` |
| `event_lobby.png` | 이벤트에 들어간 화면 (스테이지 카드들) | 왼쪽 위 이벤트 이름 | `guide_event_lobby.png` |
| `stageN.png` | 같은 화면의 스테이지 카드 | **숫자 + 별** 부분만. `STAGE` 글자와 배경 그림은 빼기 | `guide_stage.png` |

- `stageN.png` 는 카드끼리 구분돼야 합니다. `STAGE` 글자는 모든 카드에 똑같이 있어서, 넣으면 옆 카드(예: 5 ↔ 6)와 헷갈립니다.
- 카드가 화면 끝에 걸려도 찾을 수 있게 작게 자르는 게 좋습니다 (가로 100px 안팎).
- 배너/이름은 선택 여부와 상관없이 같은 부분을 고르세요 (선택된 배너는 테두리가 생김).

## event.json

`profile.js` 의 이벤트 항목과 같은 키를 씁니다. 자주 쓰는 것:

| 키 | 값 | 설명 |
|---|---|---|
| `stage` | `"stage6"` | 달릴 스테이지. `stage6.png` 가 있어야 함 |
| `navigation` | `"BUENOS_AIRES_TO_THE_DOCKS"` / `["5%\|flash", ...]` / `{ "stage5": ..., "stage6": ... }` / `null` | 경로. 이름(`"KEY"` = `Navs/navigations.js`, `"파일/KEY"` = `Navs/파일.js`, 예: `"nav-se-ultima/ULTIMA_STAGE_5"`)이나 명령 배열. 스테이지마다 다르면 `stageN` 별로 (아래 예시). 없는 스테이지와 `null` 은 표지판 + 자동 니트로로만 달림 |
| `sign_set` | `"ramp, ramp_left, ramp_right"` | 누를 표지판 (`Images/TrafficSigns`). 경로에 `signs` 명령이 있으면 `""` |
| `sign_set_click_limiter` | `1300` | 표지판 누른 뒤 다음 표지판까지 최소 간격 (ms) |
| `auto_nitro` | `"PERFECT_NITRO"` / `null` | `presets.js` 의 니트로 프리셋 이름. 경로가 니트로를 관리하면 `null` |
| `auto_nitro_enable_at_msec` | `2000` | 레이스 시작 후 자동 니트로를 켜는 시점 (ms) |
| `auto_drift` | `"MEDIUM_DRIFT"` / `null` | `presets.js` 의 드리프트 프리셋 이름 |
| `preset` | `["A6"]` | 차고에서 고를 차 등급 (차가 여러 대인 이벤트). 차가 정해진 헌트는 빼기 |
| `forceMode` | `true` | 레이스 전 팝업에 광고 보기 버튼이 있으면 광고를 보고 계속 진행 (티켓/연료 부족 등) |
| `watchAds` | `true` | 레이스 후 보상 화면에서 광고를 보고 추가 보상 받기 |
| `prc_record` | `true` | 레이스 중 퍼센트 영역을 `/sdcard/Download/a9-prc/` 에 저장 (퍼센트 인식 템플릿 추가용) |

`se.js` 에서 스테이지를 고를 수 있습니다 (폴더의 `stageN.png` 목록, `stage` 가 기본값).
스테이지마다 트랙이 다르니 경로도 스테이지별로 적으면 고른 스테이지의 경로를 씁니다:

```json
"navigation": {
    "stage5": "nav-se-ultima/ULTIMA_STAGE_5",
    "stage6": ["0%|signs|", "5%|flash", "12%|choose|13"]
}
```

예시: 경로가 있는 이벤트 (porsche935)

```json
{
    "preset": ["A6"],
    "stage": "stage6",
    "navigation": "Shanghai_REACH_FOR_THE_SKY",
    "sign_set": "",
    "auto_nitro": null,
    "auto_drift": null,
    "forceMode": true,
    "watchAds": true
}
```
