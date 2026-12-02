# REPORT 261202-aboutux
> mode:autopilot | host:ihaelam-ui-MacBookPro | from:2026-12-02T14:27:44Z | to:2026-12-02T14:50:00Z | push:wip/aboutux

## done

- `/about` 연구 배경 도입부에 펼친 일기에서 기억별이 떠오르는 장면을 넣었다. 좁은 화면에서는 본문 아래에, 넓은 화면에서는 본문 옆에 놓인다. [삽화](../../apps/web/public/landing-theory.webp)
- 연구 카드와 블로그 링크에 기본 밑줄을 적용했다. 카드 다섯 개의 링크 이름은 카드 주제까지 읽는다. 다음 화면 버튼은 누르기 전에는 정지해 있다. 이 링크와 버튼에는 강제 색상 모드에서도 키보드 초점 외곽선이 보인다.
- 웹 툴팁은 포인터가 설명 위에 머무는 동안 읽을 수 있다. Escape는 초점을 유지한 채 설명을 닫는다. 누른 상태로 유지되는 설명과 대화상자 안의 설명도 점검했다.

| 작업 | 독립 검토한 제출 커밋 | 세션에 통합한 커밋 |
| --- | --- | --- |
| T308 소개 페이지 | `7173e53e` | `13ba38bf` |
| T309 웹 툴팁 | `9152474c` | `97ca2e89` |

## decided

- 첫 화면의 실제 우주와 체험 흐름으로 제품을 보여 주고, 이론 도입부의 삽화로 체험에서 읽기로 넘어가는 부분을 연결했다. 카피와 카드, 링크 목적지, 체험과 가입의 순서는 해당 절의 기존 규칙을 이어받았다. [설계 변경](../ssot/MKT.md) · [검토 기록](../review/about-design-261202.md)
- 공유 시스템은 테마마다 색 대비를 검사하고 `/design`에서 실제 프리미티브를 사용한다. 이번 기본 색 조합에서 주 색상 글자는 배경, 표면, 한 단계 높은 표면과 각각 7.25:1, 6.29:1, 4.97:1이었다. 소개 페이지의 링크 글자와 인접 본문 사이의 명도 대비는 1.88:1이므로 밑줄로 구분했다. [W3C 색상 사용 기준](https://www.w3.org/WAI/WCAG22/Understanding/use-of-color.html)
- 내장 ImageGen으로 현재 공유 카드의 어두운 남색과 보랏빛 다면체를 참조했다. 1200×800 WebP는 25,496바이트이며 화면 하단에서 지연 로드한다.

<details>
<summary>삽화 생성 프롬프트</summary>

> Create a NEW in-page editorial illustration for Cosimosi, a diary where written memories become stars and revisiting a feeling lights its corner of a private universe. The attached existing Cosimosi share card is a brand reference ONLY: borrow the near-black indigo night, fine starlight, and amethyst faceted luminous forms. Do not reproduce the wordmark or layout. Landscape 3:2. An open unbranded cream-paper diary in an intimate three-quarter view, bottom-left/center of the composition, with abstract, barely visible writing strokes that do not read as text. Just three delicate violet pinpoints rise from the pages, then trail into the upper-right and become one small, unmistakable amethyst faceted memory star in open space; the transition makes the diary-to-star metaphor read instantly. More deep near-black indigo negative space than objects, sparse starlight, no planet, no moon, no people, no hands, no landscape, no scientific symbols, no logo, no lettering, no interface or cards. Meticulous editorial product photography mood, soft shadows, restrained bloom, archival warm ivory as quiet texture, violet monochromatic surroundings and no rainbow. One controlled highlight, keep the book and star visible at a small width, and fit them together into the center 75% of the image so both remain visible. Keep all edges soft and nearly black. The picture supports prose in a calm section about memory and should feel understated and tangible.

</details>

## parked

- F3 웹 메뉴에서 Tab이 메뉴 항목을 순회하고 외부로 이동해도 메뉴가 열린 상태로 남는 것을 재현했다. 메뉴 안은 방향키, 메뉴 밖은 Tab으로 이동하도록 UI-52의 초점 복귀 규칙을 먼저 정해야 한다. [WAI-ARIA 메뉴 키보드 기준](https://www.w3.org/WAI/ARIA/apg/patterns/menubar/)
- F5 Chromium의 강제 색상 모드에서 공용 입력란이 `:focus-visible`이어도 외곽선과 그림자가 그려지지 않았다. 표본 팔레트에서 테두리 색은 변했다. `/design`에서 밝고 어두운 고대비 팔레트와 입력 상태별로 재현할 수 있다.
- F4 라벨 없는 웹 체크박스는 18×18 CSS px로 측정했다. 네이티브는 소스에 20pt 박스가 있고 별도 터치 영역을 선언하지 않는다. 실물 iOS와 Android에서 먼저 누를 수 있는 범위를 관찰한다. [W3C 포인터 대상 크기 기준](https://www.w3.org/WAI/WCAG22/Understanding/target-size-minimum)
- F6 체험 진행 시 교체되는 설명에서 안정적인 라이브 영역이 확인되지 않았다. VoiceOver 또는 NVDA에서 실제로 어떤 문장이 안내되는지 재현한다. F7 언어 선택의 두 버튼은 공용 두 옵션 스위치의 동작과 320px 배치를 기준으로 비교한다. [검토 기록](../review/about-design-261202.md)
- 1440px Chrome에서 연구 카드의 한국어 첫 줄은 공백을 빼고 48–50자였다. 기존 공용 읽기 폭은 40rem이다. UI-6에서 목표로 둔 35–45자로 줄이려면 다른 읽기 화면에서도 한글과 라틴 글줄을 대조한다.

## checks

| 시나리오 | 단계와 기대 | 관찰 및 근거 | 결과 |
| --- | --- | --- | --- |
| T308 소개 페이지 | Chrome에서 320·390·1440px로 한국어와 영어를 선택해 본문과 삽화 배치, 키보드 이동, 링크 이름, 다음 화면 버튼을 확인 | 6개 조합에서 가로 넘침과 페이지 오류가 없었다. 삽화가 온전히 보이고 다섯 연구 링크에 이름과 초점 표시가 있었다. 버튼은 정지 상태를 유지하고 눌렀을 때 각각 다음 화면으로 이동했다. 390px에서 동작 줄이기도 확인했다 | 통과 |
| T308 키보드 초점 | 320·1440px에서 일반 모드와 강제 색상 모드 각각으로 연구 링크, 블로그 링크, 다음 화면 버튼 두 개를 Tab으로 이동 | 16개 조합에서 기존 색상의 포커스 링 또는 강제 색상의 2px 외곽선이 표시됐다 | 통과 |
| T309 공용 툴팁 | `/design#overlay`에서 트리거와 설명 사이를 건너 이동한 뒤 키보드·바깥 누르기·터치를 사용 | 포인터가 8px 간격을 건널 때 설명이 유지됐다. Escape 뒤 초점 유지와 새로운 초점에서 다시 표시를 확인했다. 눌러 여는 설명은 Escape 뒤 같은 초점에서 Enter로 다시 열린다. 390px에서 설명을 탭해 열고 바깥 탭으로 닫았다. 실제 공용 Dialog 안에서 첫 Escape는 설명을 닫고 두 번째 Escape는 대화상자를 닫았다 | 통과 |
| 디자인 검토 범위 | 위 실행 화면의 위계, 타이포그래피, 간격, 대비, 컴포넌트 일관성, 모션, 브랜드 적합성, 플랫폼 동작을 확인 | 변경 범위의 웹 UI를 관찰했다. 소개 페이지는 웹 전용이다. 강제 색상 전체와 실물 네이티브 동작은 후속 점검에 기록했다 | 범위 한정 |

- 브라우저 검토는 시각과 입력 동작의 새 스크린숏 테스트 또는 E2E를 대체했다. JSON과 캡처는 수행 호스트의 `/private/tmp/cosimosi-aboutux`에 있다.
- T308 영향 검사에서 웹 테스트 445개가 통과했다. T309 영향 검사에서는 UI 90개, 웹 445개, 모바일 121개가 통과했다. 두 작업의 린트, 영향 타입 검사와 추가 관문도 통과했다. 설계 문서에는 작업 이전부터 남아 있던 ARCH 변경 요약 길이와 T305 범위 경고가 있다.
- 통합 작업 트리 `44d2530c`의 `pnpm build:site`가 통과했다. 빌드에 포함된 삽화는 원본과 SHA-256이 같다. 이 빌드에서 390·1440px Chrome으로 로그인 화면의 ‘코시모시란?’ 버튼을 눌러 `/about`으로 이동했고, 삽화가 정상 로드됐다. 가로 넘침과 브라우저 예외는 두 조합 모두 없었다.
- 공동 검증 상태는 준비 완료다. GUSTA 공동 관문은 다른 세션의 등록을 기다렸고, 단독 반영은 공용 `spec/STATE.md` 중복이 차단했다. 이 스냅샷을 만든 시점에 고정 후보의 전체 `pnpm check`와 `main` 반영은 대기 중이다. 동기화한 AI r4 문서에 따른 기존 AI 태스크의 신선도 경고 7건도 이번 설계 변경 범위 밖이다.

## next

- 원격 `wip/aboutux`에는 두 승인 작업의 소스, 그림, 감사 및 검토 이력과 이 보고서가 있다. 남은 세션이 준비되면 `aboutux` 공동 관문의 고정 후보에서 `pnpm check`를 실행하고 설정된 `main`으로 반영한다.
- 검토 기록을 기준으로 F3과 F5부터 재현한다. F4와 F6은 실물과 보조기술 검증 결과를 붙인다. 색과 타이포그래피 토큰을 바꿀 때는 다른 화면과 네이티브 카탈로그를 함께 점검한다.
