# LoreLink (로어링크)

[![License: MIT](https://img.shields.io/badge/License-MIT-0F172A.svg)](./LICENSE)
![Release](https://img.shields.io/badge/Release-r40--20261231-10B981.svg)

A lightweight, single-file web app for managing your personal library and building free-form character relationship maps across books, games, comics, anime, and other media — synced across devices via Firebase Cloud.

🔗 **Live App:** https://renoir27.github.io/LoreLink/

---

## Key Features

- **Editorial 2-Tab Library (`지금 감상 중` & `내 서재`)**
  - **Now Watching/Reading Carousel:** Full-height poster cards with quick access to notes, logs, and relationship maps.
  - **Bookshelf & List Views:** Media category filters, automatic series stacking (2+ volumes with the same series group), and drag-and-drop / keyboard shelf reordering.
  - **Custom Cover Studio:** 3 cover styles — *Collection (`전집`)*, *Full Image (`풀 이미지`)*, and *Note (`노트`)* — with free-aspect cropping, clipboard image paste, and custom typography placement.
- **Interactive Character Relationship Canvas**
  - **Free-Form Nodes & Edges:** Drag-and-drop character cards, directional or mutual arrows, solid/dashed lines, custom relationship labels, and circular portrait cropping.
  - **Per-Work Canvas & Card Skins:** 5 selectable themes — *Editorial (Default)*, *Cork Board (`수사 보드`)*, *Parchment (`양피지`)*, *Blueprint (`청사진`)*, and *Grid Notebook (`모눈 수첩`)* — mix-and-match canvas backgrounds and character card styles per work in Work Settings (`작품 설정`).
  - **Faction Color Coding:** Assign up to 5 faction colors per character (top color bar unified across all skins) and filter networks instantly via the faction legend strip.
  - **Reading/Watching Logs & Radar Minimap:** Collapsible radar minimap, bottom-right subtitle-style log stream, and work duplication for multi-volume series.
- **Cloud Sync & Data Safety**
  - **Firebase Cloud Sync:** Google Sign-In + Cloud Firestore real-time synchronization across devices with transaction-based conflict detection and an interactive relationship-map login backdrop.
  - **Trash & Undo:** 30-day automatic Trash retention with restore support and in-session Undo history.
  - **Portable JSON Backup:** Full v4 JSON export/import with image integrity verification and pre-restore snapshot protection.
- **Zero-Build PWA Architecture**
  - Static single-HTML architecture (`index.html`) with bundled Tailwind utilities (no runtime CSS CDN dependency), Auto/Light/Dark themes, and release-isolated Service Worker (`sw.js`) with SHA-256 shell verification.

---

## Repository Structure

```text
LoreLink/
├── index.html                   # Complete single-file web app (HTML + CSS + JS)
├── sw.js                        # Release-isolated App-Shell Service Worker (SHA-256 verified)
├── manifest.r40-20261231.json   # PWA Web App Manifest for current release
├── LICENSE                      # MIT License
└── README.md
```

---

## Self-Hosting / Forking

Because LoreLink runs as a static web app backed by Firebase, you can fork and host your own private instance on GitHub Pages in minutes:

1. **Fork** this repository and enable **GitHub Pages** (`Settings → Pages → Branch: main / (root)`).
2. Create a free Firebase project (Spark plan) and enable **Authentication (Google Sign-In)** and **Cloud Firestore**.
3. Replace the `FIREBASE_CONFIG` object inside `index.html` with your own Firebase project credentials.
4. Add your GitHub Pages domain (e.g., `your-id.github.io`) to **Firebase Authentication → Settings → Authorized domains**.
5. Configure Firestore security rules so each user can only read/write their own `users/{uid}` documents:

```javascript
rules_version = '2';
service cloud.firestore {
  match /databases/{database}/documents {
    match /users/{userId}/{document=**} {
      allow read, write: if request.auth != null && request.auth.uid == userId;
    }
  }
}
```

> **Note on Service Worker Hash (`sw.js`):** If you modify `index.html`, update `EXPECTED_SHELL_SHA256` in `sw.js` to match the new SHA-256 hash of `index.html` so offline caching validates cleanly.

---

## 한국어 안내

책, 게임, 만화, 애니, 드라마 등 다양한 작품의 **등장인물, 소속 세력, 인물 간 관계와 감상 기록**을 한눈에 정리하고, Firebase 클라우드로 기기 간 자동 동기화하는 개인용 서재·인물관계도 웹앱입니다.

🔗 **웹앱 바로가기:** https://renoir27.github.io/LoreLink/

### 주요 기능
- **2탭 서재 (`지금 감상 중` / `내 서재`):** 대형 스와이프 포스터 캐러셀, 선반/리스트 전환, 시리즈 묶음 스택, 작품 순서 드래그 재배치
- **표지 커스텀 스튜디오:** 전집·풀 이미지·노트 3가지 스타일, 자유 비율 크롭, 클립보드 이미지 붙여넣기, 단색 커버 글자 드래그 배치
- **자유 배치 인물관계도 & 작품별 스킨 5종:**
  - 드래그 앤 드롭 인물 카드, 단방향/상호·실선/점선 관계선, 인물당 다중 세력 색상 및 세력 필터, 원형 초상화 크롭, 접이식 레이더 미니맵, 캔버스 자막형 기록 로그
  - **작품 설정(⚙️)**에서 작품마다 **에디토리얼(기본)·수사 보드·양피지·청사진·모눈 수첩** 5가지 캔버스 배경과 인물카드 스킨을 개별 조합·적용 가능
- **클라우드 동기화 및 데이터 안전:** Google 로그인 기반 Cloud Firestore 실시간 동기화, 동시 편집 충돌 방지, 30일 휴지통 및 실행 취소(Undo), 이미지 무결성 검증을 포함한 v4 JSON 전체 백업·복구
- **설치형 PWA:** 별도 빌드 도구 없이 정적 파일 3개(`index.html`, `sw.js`, `manifest.r40-20261231.json`)로 동작하며, 라이트/다크/자동 테마와 홈 화면 추가를 지원합니다.

### 안내 및 기여
- 개인적인 창작·감상 기록을 위해 **AI 협업(Vibe Coding)**으로 제작한 프로젝트입니다.
- 소규모 개인/테스트 웹앱이므로 민감한 개인정보는 기록하지 마시고, 중요한 기록은 설정 메뉴의 **JSON 백업**을 권장합니다.
- 버그 제보나 기능 개선 제안은 **Issues** 또는 **Pull Request**로 편하게 남겨주세요.

---

## License

This project is licensed under the **MIT License** — see the [LICENSE](./LICENSE) file for details.
