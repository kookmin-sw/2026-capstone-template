# Frontend ↔ Backend Cross-Check Audit

작성일: 2026-05-16 (v1.1.37 baseline), 2026-05-17 정정/확장 (v1.1.39 정정 → v1.1.40 + v1.1.40.1 audit 추가)
대상 브랜치: backend `feat/backend` (v1.1.40.1-MVP, HEAD `f021745`) ↔ frontend `main` 의 `frontend/` (HEAD `a29ac0f6`, PR #57 머지) — **2026-05-17 FE SSoT 정정**: FE 활성 작업은 PR #38 monorepo 재구조화 (2026-05-12) 이후 `main` 직접 PR (#42~#57), 옛 `feat/frontend` 는 dormant. 본 audit 의 §1~§11 baseline 은 v1.1.37 시점 (`feat/frontend` HEAD `111069e`) 기준이었으나, §13 v1.1.40 audit 는 `main` 의 frontend/ 기준으로 재검증.
범위: **이번 PR 범위 외** + **본인 담당(route/push/map/geocode) 외** 모든 도메인 전체 (auth, members, schedules, route, push, main, map, geocode, common)

> **목적**: 프론트엔드 코드와 백엔드 코드를 한 줄씩 대조하여 백엔드 측에서 고쳐야 할 모든 항목을 추출. 프론트 측 결함은 (제외) 표기로 명시만 하고 본 문서의 fix 목록에는 포함하지 않음.
>
> **전제**: 프론트는 v1.1.x 백엔드 피드백 (v1.1.34~v1.1.37) 을 아직 반영하지 않은 상태. 명세 (`api-spec.md`) 가 정합 기준 (single source of truth).
>
> **분류**: P1 (Blocker, 데모 실동작 차단 가능) / P2 (운영/안정성/관측성) / Nit (개선)

---

## 0. 요약

### v1.1.37 baseline (2026-05-16)

| 도메인 | 백엔드 fix 필요 | 이미 처리됨 (v1.1.x) | 프론트 fix 영역 (제외) | 결론 |
|--------|----------------|---------------------|----------------------|------|
| Auth (로그인/회원가입/JWT) | **0건** | — | — | ✅ 정합 |
| Members | **0건** | — | 1건 (typedef) | ✅ 정합 |
| Schedules | **1건 (P2)** | 2건 | — | ⚠ scheduleId strict validate 미적용 (Route/Schedule 두 controller 공통) |
| Route | **0건** | 11건 (v1.1.36) | — | ✅ 정합 |
| Push | **0건** | — | 2건 (mock 데이터) | ✅ 정합 |
| Main / Map | **0건** | — | — | ✅ 정합 (3-way diff 검증 완료) |
| Geocode | **0건** | 5건 (v1.1.37) | — | ✅ 정합 |
| Common (envelope/auth/CORS/시간) | **0건** | — | — | ✅ 정합 |

**총 백엔드 fix 후보**: P1 0건, P2 1건 (Route/Schedule `scheduleId` path strict validate — 두 controller 일괄 정비, 황찬우 영역), Nit 0건. **데모 (2026-05-22) 블로커 없음.**

### v1.1.40 + v1.1.40.1 증분 audit (2026-05-17, 황찬우, §13 참조)

| 영역 | BE fix | FE drift / 인계 | 데모 영향 |
|------|--------|-----------------|-----------|
| T1 (ScheduleListItem 풀필드) | 0건 | 0건 — 캘린더 #2 fix 직접 효과 정상 ✅ | ⚪ |
| T4 (routine startDate/endDate) | 0건 | typedef + Calendar.js schema mismatch (`sch.startDate` 평면 vs `routineRule.startDate` nested) + 입력 UI 없음 | ⚪ 낮음 |
| T5 / T5-Q4 (userDepartureTime optional + departureAdviceReliable) | 0건 | typedef drift + `departureAdviceReliable` 미반영 + hero feature 표시 자체 없음 | ⚠ hero 시연 가치 일부 손실 |
| R1~R3 (reminderOffsetMinutes 범위) | 0건 | Settings "출발 알림" 라벨 정합 ✅ | ⚪ |
| R4 / R4-Q2 (reminder clamp/skip 메타) | 0건 | typedef + toast 미반영 | ⚪ 낮음 |
| v1.1.40.1 hotfix 3건 | 0건 | departureAdvice 표시 화면 자체 없음 + routine validation toast 미세분화 | ⚪ |
| **별 발견 5건 (F1, F3~F6)** | 0건 | `PUSH_SUBSCRIBE_CONFLICT` ERROR_MESSAGES 누락 / `/geocode/search` 미적용 / T6 Settings 미연동 / KAKAO_LOCAL 변환 redundant / LogoutDialog dead code | ⚪~⚠ |

**총 v1.1.40 BE fix 후보**: **0건** (forward-compat). FE 인계 5건 (§13.5 참조). BE 측 데모 블로커 없음 — T1 직접 fix 정상 동작이 가장 중요. **단 hero feature `departureAdvice` 표시 UI 부재 (§13.5 #4) 는 데모 narrative 차별화 손실 가능 — FE 측 D-5 안 우선순위 합의 권고**.

> v1.1.40 audit 정정 이력 1차 (2026-05-17, §13.7) 반영. 이전 "별 발견 6건" 의 F2 (`EXTERNAL_TIMEOUT` 누락) 는 사실 오류 — `errors.js:53` 매핑 확인 후 정정 삭제. 본 표는 정정 후 결과.

---

## 1. Auth (로그인 / 회원가입 / JWT) — 황찬우 영역

### 검증 영역
- POST `/auth/login` 요청/응답 envelope
- POST `/auth/signup` 요청 검증 (email, password, nickname)
- JWT bearer 흐름 (issuance → header injection → filter → 401 매핑)
- 프론트 `fetchClient.js` ↔ 백엔드 `JwtAuthenticationFilter` + `SecurityConfig`

### 결과
**백엔드 fix 필요: 0건.** 모든 영역 정합.
- 응답 envelope `{ ok, data | error }` 일치
- 401 매핑 (`AuthenticationException` → 표준 envelope) 정합
- 토큰 헤더 `Authorization: Bearer <jwt>` 키 케이스 일치
- 프론트 `errors.js` 코드 매핑이 백엔드 `ErrorCode` 와 1:1

---

## 2. Members — 황찬우 영역

### 검증 영역
- GET / POST / PATCH / DELETE `/members/*`
- 멤버 동기화 흐름, 권한 (본인만)

### 결과
**백엔드 fix 필요: 0건.** 모든 필드/검증/응답 정합.

### 프론트 fix 영역 (제외)
- `PUSH_SUBSCRIBE_CONFLICT` typedef 가 프론트 `src/api/errors.js` 정의 누락. → 프론트 PR 대상.

---

## 3. Schedules — 황찬우 영역

### 검증 영역
- POST `/schedules` (createSchedule)
- GET `/schedules` (listSchedules)
- DELETE `/schedules/{id}`
- 프론트 `Calendar.js` / `ScheduleCard.js` / `mocks/handlers/schedules.js` ↔ 백엔드 `ScheduleController` + DTO

### 백엔드 fix 후보

#### [P2] scheduleId path strict validate 미적용 (Route/Schedule 두 controller 공통)
- **현상**: `RouteController.java:30` `@PathVariable String scheduleId` 와 `ScheduleController.java:58~78` `@PathVariable String scheduleId` 둘 다 `@Pattern` 등 strict validator 미부착. 두 controller 모두 `IdPrefixes.strip(...)` 으로 silent strip 후 service 까지 흘려보내 형식 위반 입력이 404 (NOT_FOUND) 로 응답.
  - (v1.1.39 정정 — v1.1.37 audit 본문이 "RouteController 만 strict 적용됨, ScheduleController 와 비대칭" 으로 기술했으나 실제 코드 확인 결과 둘 다 미적용. v1.1.35 의 `PushController.unsubscribe` 만 strict — `IdPrefixes.stripAndValidateUlid` 도입.)
- **영향**: 운영/관측 일관성. 데모 동작에는 영향 없음 (실 클라이언트는 유효 ULID 만 송신).
- **권고 fix** (후속 PR 백로그):
  - 공용 `@UlidPath` 메타 어노테이션 신설 (`@Pattern(regexp = "^[0-9A-HJKMNP-TV-Z]{26}$")` 래퍼) 후 RouteController / ScheduleController path variable 에 일괄 적용
  - 또는 `IdPrefixes.stripAndValidateUlid` 호출 패턴 (v1.1.35 push 동일) 을 두 controller 에 확산 — 위반 시 `400 VALIDATION_ERROR` propagate
  - 본 follow-up PR (v1.1.39) 에선 audit 본문 정정만, 코드 fix 는 후속 PR 대상

#### [이미 처리됨] GeocodeResponse provider 변환
- v1.1.30 에서 `KAKAO` 도메인 ENUM 값으로 응답 단계 변환 완료. 프론트가 `kakao` (lower) 사용 시 case-insensitive 비교 또는 toLowerCase 변환은 프론트 PR 대상.

#### [이미 처리됨] /geocode/search size cap valid-only 카운팅
- v1.1.37 P1#11 처리 완료. invalid skip 은 size 미차감.

#### [P2 → 보류] PlaceDto 좌표 타입
- 백엔드: `BigDecimal lat, lng` (정밀도 보존), 프론트: JS `number` (IEEE 754 double)
- 명세 §8.1/§8.2 모두 `number` 로 직렬화 정의 — Jackson `BigDecimalSerializer` 가 number primitive 로 송신하므로 wire-level 정합. fix 불필요. 다만 백엔드 내부 산술 (route 계산 좌표 비교) 시 BigDecimal/double mixed 변환 시점에서 precision drift 가능성은 후속 리뷰 항목 (현재 영향 없음).

---

## 4. Route — 이상진 영역 (본인)

### 검증 영역
- GET `/schedules/{id}/route?forceRefresh={true|false}`
- 캐시 hit / miss / forceRefresh 경로
- `RouteResponse.calculatedAt` non-null 보장
- ODsay 호출 실패 502 매핑, transferCount 의미, in-memory 캐시
- 프론트 `RouteCard.js` / `mocks/handlers/route.js` ↔ 백엔드 `RouteController` + `OdsayRouteService` + `RouteResponse`

### 결과
**백엔드 fix 필요: 0건.** v1.1.36 에서 11건 일괄 처리됨.
- `RouteResponse.of(...)` compact constructor 가 `calculatedAt` non-null 강제 (v1.1.36)
- forceRefresh 디폴트 `false` 와 boolean parse 정합
- 502 응답 envelope (`EXTERNAL_ROUTE_API_FAILED`) 매핑 통과
- 프론트 mock 의 path field `{ path: {}, lane: null }` shape 정합

### 보류 (Step 6 PR #11 follow-up 메모)
- `transferCount` 의미 (도보 환승 포함 여부), in-memory Route 캐시 동시성, `Route.equals` 비교 함정 — 트리거 만족 시 다음 PR 반영 (이번 PR 범위 외).

---

## 5. Push — 이상진 영역 (본인 → 황찬우 위임)

### 검증 영역
- POST `/push/subscribe` (endpoint + p256dh + auth)
- DELETE `/push/subscribe/{subscriptionId}`
- RFC 8030 push gateway 호출
- VAPID 키페어 (`vapid.publicKey` / `vapid.privateKey`) — `application.yml` 환경변수 주입 (frontend 는 빌드 시 env 로 별도 주입, HTTP endpoint 없음)
- 프론트 `mocks/handlers/push.js` / `NotificationPage.jsx` ↔ 백엔드 `PushController` + `WebPushService`

### 결과
**백엔드 fix 필요: 0건.**
- `PUSH_SUBSCRIBE_CONFLICT` 응답 코드 백엔드 매핑 정상 (UPSERT race contention — `upsertWithRetry` 1회 retry 후에도 잡힌 DuplicateKey/Transient → 503 SERVICE_UNAVAILABLE envelope, v1.1.35)
- endpoint 응답 마스킹/보안 정상 (scheme+host[:port] 만 보존, path 절단, v1.1.35)
- (v1.1.39 정정 — v1.1.37 audit 본문이 DELETE path 를 `/push/subscriptions/{id}` 로, `PUSH_SUBSCRIBE_CONFLICT` 를 "UNIQUE INDEX 위반 → 409" 로 기술했으나 실 controller path 는 `/push/subscribe/{subscriptionId}` (singular) 이고, ErrorCode HTTP status 는 503. 검증 영역에 등재했던 "VAPID public key endpoint" 도 실 존재하지 않는 endpoint 였음 — VAPID 는 config 차원이지 HTTP 노출 X.)

### 프론트 fix 영역 (제외)
- 프론트 `errors.js` 에 `PUSH_SUBSCRIBE_CONFLICT` typedef 누락 → 프론트 PR 대상
- 프론트 mock ULID 형식 (Crockford Base32) 일부 lower-case 혼입 → 프론트 PR 대상

### 참고
- 본 도메인은 이슈 #9 / 사용자 메시지로 황찬우 인계 확정 (Step 7 PR 시 §12.3 stale 갱신 동반).

---

## 6. Main — 이상진 영역 (본인)

### 검증 영역
- GET `/main` (홈 카드/요약 응답) ↔ 백엔드 `MapController.main` + `MainResponse`/`NearestScheduleDto`/`MainPlaceDto`
- 프론트 `types/api.js` 의 `NearestSchedule` typedef + `GetMainResponse` typedef
- 프론트 `HomeV2Route.jsx` (실 production 페이지)

### 결과
**백엔드 fix 필요: 0건.** 3-way diff (2026-05-16) 검증 완료.

#### 3-way diff 결과

| 필드 | 명세 §4.1 | 백엔드 `NearestScheduleDto` | 프론트 typedef (`types/api.js:207-216`) | 정합 |
|------|----------|---------------------------|----------------------------------------|------|
| scheduleId | ✅ | ✅ | ✅ | ✅ |
| title | ✅ | ✅ | ✅ | ✅ |
| arrivalTime | ✅ | ✅ | ✅ | ✅ |
| origin (name/lat/lng) | ✅ | ✅ | ✅ | ✅ |
| destination (name/lat/lng) | ✅ | ✅ | ✅ | ✅ |
| hasCalculatedRoute | ✅ | ✅ | ✅ | ✅ |
| recommendedDepartureTime | ✅ | ✅ | ✅ | ✅ |
| reminderAt | ✅ | ✅ | ✅ | ✅ |
| mapCenter (lat/lng) | ✅ | ✅ (`MainResponse`) | ✅ (`GetMainResponse`) | ✅ |

#### 사용처 검증
- 프론트 production 코드에서 `/main` 직접 호출 없음 — `HomeV2Route.jsx` 는 `api.schedules.list()` + `api.route.get()` 으로 동등 데이터 구성
- `mockData.js` / `archive/` 의 `nearestSchedule.reminderOffsetMinutes` / `routineRule.daysOfWeek` 참조는 **stale mock 전용** (production 미참조), `types/api.js` 의 `NearestSchedule` 정식 typedef 와 일치하지 않음 — 프론트 측 정리 대상이지 백엔드 명세/DTO 변경 사유 아님
- `api.main.get()` ([api/index.js:124](/tmp/todayway-frontend/src/api/index.js#L124)) 는 정의만 있고 production 호출처 없음 (향후 게스트 홈 화면 도입 시 활성)

#### /main query fallback
- 현 정책 (게스트 허용, 인증 시 일정 정보 추가, `lat`/`lng` XOR 검증 v1.1.19) 명세 §4.1 와 정합. 프론트 영향 없음.

---

## 7. Map / Kakao Map — 이상진 영역 (본인)

### 검증 영역
- 지도 SDK 호출 / LatLng vs GeoJSON [lng,lat] 순서
- 마커 placement 좌표 송신 형식
- 프론트 `KakaoMap.js` / `MapPage.jsx` ↔ 백엔드 좌표 응답 (Geocode + Route path)

### 결과
**백엔드 fix 필요: 0건.**
- 백엔드 응답이 `{ lat, lng }` 키 분리 (배열 순서 의존 X) → 프론트 SDK 호환 OK
- v1.1.37 에서 NaN/Infinity 가드 추가로 marker placement 폭주 차단

---

## 8. Geocode — 이상진 영역 (본인)

### 검증 영역
- GET `/geocode` (단일, schedule 저장 흐름)
- GET `/geocode/search` (후보 다건)
- TTL eviction (`GeocodeCacheCleanupScheduler`, 30일)
- Kakao Local 호출 실패 매핑
- 프론트 검색 UI ↔ 백엔드 `GeocodeController` + `GeocodeService`

### 결과
**백엔드 fix 필요: 0건.** v1.1.37 에서 5건 일괄 처리됨.
- P1#2: query masking (`queryLength=…`)
- P1#6: NaN/Infinity isFinite 가드
- P1#7: KakaoLocalClient `RuntimeException` → 502 매핑
- P1#10: `CACHE_TTL_DAYS` 단일 출처 (`GeocodeService.CACHE_TTL_DAYS` 참조)
- P1#11: size cap valid 후보 카운팅 (invalid skip 미차감)

---

## 9. Common Infrastructure — 황찬우 영역

### 검증 영역
- 응답 envelope `{ ok, data | error }` shape
- `ErrorCode` enum ↔ 프론트 `errors.js` 코드 매핑
- JWT 인증 필터 + `SecurityConfig` 화이트리스트
- CORS 헤더 (Origin, Authorization preflight)
- 시간대 (`spring.jackson.time-zone: Asia/Seoul` ISO 8601 +09:00)
- Pagination 표준 (`page`, `size`, `totalElements`)
- 글로벌 예외 핸들러 (BusinessException, ValidationException, AuthenticationException)

### 결과
**백엔드 fix 필요: 0건.** 모든 영역 정합.

---

## 10. 결론

### 백엔드 측 actionable 항목 (정렬: 우선순위)

| # | 도메인 | 항목 | 우선순위 | 담당 | 비고 |
|---|--------|------|---------|------|------|
| 1 | Schedules / Route | scheduleId path strict validate (ULID 26자 `@Pattern`) | P2 | 황찬우 | 두 controller 다 미적용 — `@UlidPath` 메타 어노테이션 신설 후 일괄 적용 (후속 PR) |

### 데모 (2026-05-22) 블로커
**없음.** P1 항목 0건. P2 1건은 황찬우 영역 운영/관측 일관성 이슈로, 실 사용자 흐름 (로그인 → 일정 등록 → 경로 조회 → 푸시) 은 모두 정합.

### 프론트 측 후속 작업 (본 문서 범위 외, 참고용)
- `errors.js` 에 `PUSH_SUBSCRIBE_CONFLICT` typedef 추가
- mock 데이터 ULID 형식 Crockford Base32 (대문자 + I/L/O/U 제외) 일관화
- v1.1.x 백엔드 피드백 반영 (envelope 변경분 없음, code 매핑 추가만)

---

## 11. 검증 범위 추적표

| 컨트롤러 | 엔드포인트 | 프론트 호출 위치 | 정합 |
|---------|-----------|----------------|------|
| AuthController | POST /auth/login, /auth/signup | LoginPage.jsx, SignupPage.jsx | ✅ |
| MemberController | /members/* | Settings.js | ✅ |
| ScheduleController | /schedules, /schedules/{id} | Calendar.js | ⚠ (P2 §3) |
| RouteController | /schedules/{id}/route | RouteCard.js | ✅ |
| PushController | /push/subscribe, /push/subscribe/{subscriptionId} | NotificationPage.jsx | ✅ |
| MapController.main | /main | (typedef 정의만, 직접 호출 없음) | ✅ |
| GeocodeController | /geocode, /geocode/search | (검색 UI) | ✅ |
| Kakao Map SDK | — | KakaoMap.js, MapPage.jsx | ✅ |

---

**감사 결론**: 본인 담당 (route/push/map/geocode) v1.1.34~v1.1.37 작업으로 owned 도메인은 모두 정합. 비담당 도메인 (auth/members/schedules/main) 도 큰 결함 없음. 백엔드 fix 후보는 P2 1건 (Route/Schedule path validate 일괄 정비) 으로, 별도 PR 로 분리 가능한 운영성 개선 항목.

---

## 13. v1.1.40 + v1.1.40.1 audit (2026-05-17, 황찬우)

PR #58 (v1.1.40 슬랙 follow-up 통합) + PR #59 (v1.1.40.1 명세 동기화 hotfix) 머지 직후, 옛 `feat/frontend` 기반 audit baseline (§1~§11) 의 baseline 변경 (`main` 의 `frontend/` 가 SSoT) 을 반영한 재검수. **BE 코드 fix 후보 0건** 재확인 (BE 변경 자체는 forward-compat — FE 가 신규 필드 무시해도 동작 OK). FE 인계 5건 + 1 redundant 정리.

### 13.1 v1.1.40 본체 8 task × 최신 FE 매핑

| Task | BE 변경 요지 | FE 현재 상태 (2026-05-17 main HEAD `a29ac0f6`) | 분류 |
|------|------------|-----------------------------------------|------|
| **T1** ScheduleListItem 풀필드 | `GET /schedules` 응답에 `routineRule`/`departureAdvice`/`reminderOffsetMinutes`/`reminderAt`/`userDepartureTime`/`estimatedDurationMinutes`/`routeCalculatedAt`/`createdAt`/`departureAdviceReliable` 추가 | `types/api.js:45-61` `Schedule` typedef 에 풀필드 이미 정의 (`departureAdviceReliable` 만 누락). `pages/Calendar.js:26,825` 가 `sch.routineRule?.daysOfWeek` 사용 — 반복 일정 모든 요일 점 표시 정상 동작 ✅ | ✅ 정합 (T1 직접 fix #2 정상 동작 — 캘린더 반복 일정 표시 회복) |
| **T2** AuthService.login debug logging | BE 로그만, FE 영향 0 | `pages/LoginPage.jsx:17-36` — DevTools Network 캡처 후 4 후보 식별 합동 재현 대기 | ⏳ 합동 재현 대기 (D-3) |
| **T4** routineRule `startDate` / `endDate` 신규 | V6 마이그레이션 + `RoutineCalculator` endDate 가드 + `RoutineRuleDto` validation 3건 (`@AssertTrue` + `ScheduleService.validateRoutineDates`) | `types/api.js:33-37` `RoutineRule` typedef **`startDate`/`endDate` 미반영**. `pages/Calendar.js:33-45` 가 `sch.startDate`/`sch.endDate` **평면 접근** — BE 응답은 `routineRule.startDate`/`routineRule.endDate` **nested** → schema mismatch (drift). `pages/Calendar.js:1053-55` 등록 시 `{ type, daysOfWeek }` 만 전송 — startDate/endDate **미전송** (입력 UI 없음, 사용자가 선택 불가) | ❌ schema drift + 입력 UI 미존재. 데모 영향 ⚪ 낮음 (사용자 미입력 = BE null 처리 = 무한반복 default, 슬랙 정합) |
| **T5 + T5-Q4** `userDepartureTime` optional + `departureAdviceReliable` 메타 | `CreateScheduleRequest.userDepartureTime @NotNull` 제거 + V6_5 마이그레이션 + 응답 `departureAdviceReliable = !autoFilled` 노출 | `types/api.js:50,243` 가 `userDepartureTime` 을 required `string` 으로 정의 (optional 미반영). `Schedule` typedef 에 `departureAdviceReliable` **미반영**. `pages/Calendar.js:1050` 은 항상 채워 전송 (`form.usualDepartureTime \|\| '08:00'` default) → 동작상 무영향. **hero feature `departureAdviceReliable` 신호 활용 X** — FE 가 응답 무시하므로 "자동 계산 vs 명시 입력" 차별화 시연 가치 손실 | ⚠️ typedef drift + hero feature 시연 가치 일부 손실 |
| **T7** `arrivalTime @NotNull` 명세 비고 | BE @NotNull 이미 강제, 명세 §5.1 비고만 추가 ("FE client-side 검증 필수") | `pages/Calendar.js:359,383` `arrivalTime: '09:00'` 폼 default → form.arrivalTime 항상 truthy. L434 client validation 은 `title`/`date` 만 — arrivalTime 누락 검증 없지만 default 보호로 누락 자체 어려움 | ⚪ 영향 낮음, 권고 미적용 |
| **R1~R3** `reminderOffsetMinutes @Min(0) @Max(1440)` + "출발 알림" 도메인 비고 | BE validation + 명세 §5.1 비고 ("본 알림은 출발 알림이며 일정 사전 알림과 구분") | `pages/Settings.js:321` "출발 알림" 라벨 정합 ✅. `BUFFERS=[5,10,20,30]` chip 모두 BE range [0, 1440] 안 ✅. `pages/Calendar.js:1052` `reminderOffsetMinutes: 5` 하드코딩 (T6 별 PR) | ✅ 정합 (도메인 라벨), T6 별 PR 대기 |
| **R4 + R4-Q2** `reminderAt` clamp/skip 가드 + 응답 `reminderClamped`/`reminderSkipped` 메타 | BE `applyReminderAtGuard` 3분기 (정상/clamp/skip) + 응답 메타 노출 | `types/api.js` `Schedule` typedef **두 필드 미반영**. `pages/Calendar.js:1067-69` `routeStatus === 'PENDING_RETRY'` 토스트만 — clamp/skip 토스트 분기 없음 | ⚠️ FE 미반영. 데모 영향 ⚪ 낮음 (clamp 케이스 = 가까운 일정 등록 시. 시연 데이터 미리 등록하면 trigger X) |

### 13.2 v1.1.40.1 hotfix 3건 × FE 영향

| 항목 | BE 변경 | FE 영향 |
|------|---------|---------|
| (1) `reminderSkipped` ceiling = `recommendedDepartureTime - 1min` | BE 동작 정정만 (이전 `arrivalTime - 1min` → 출발 알림 도메인 정합) | ⚪ 무영향 (R4 메타 FE 미반영이라 어차피 안 씀) |
| (2) `departureAdvice = null` (autoFilled=true 시 영속화) | BE 정정 — user==recommended 라 비교 의미 X 케이스 명시 null | `types/api.js:54` `DepartureAdvice|null` 이미 정의 ✅. **`Calendar.js`/`HomeV2Route.jsx` 가 `departureAdvice` 직접 display 안 함** — 화면에 회색/색상 분기 적용 안 됨. 미반영 영향 ⚪ 낮음 (display 없으면 hero feature 신호 자체 노출 X) |
| (3) RoutineRule 검증 3건 (`endDate ≥ startDate` + `endDate ≥ arrivalTime.date(KST)` + `startDate ≤ arrivalTime.date(KST)`, 400 VALIDATION_ERROR) | BE 검증 신규 | `pages/Calendar.js:1074` `err.message` 직접 표시 (generic 400 toast). startDate/endDate 입력 UI 없어서 사용자가 실 trigger 어려움 → 영향 ⚪ 낮음. 권고 (raw message 토스트 → 사용자 친화 메시지) 미적용 |

### 13.3 검수 부산물 (별 발견)

| # | 항목 | 발견 | 분류 |
|---|------|------|------|
| **F1** | `PUSH_SUBSCRIBE_CONFLICT` (v1.1.35 신규) 매핑 누락 | `types/api.js:108-126` `ErrorCode` typedef + `api/errors.js:36-54` `ERROR_MESSAGES` 양쪽 누락. push subscribe UPSERT race 503 발생 시 generic "알 수 없는 오류" 폴백 | FE 인계 (typedef + ERROR_MESSAGES 양쪽 1줄씩) |
| **F3** | `/geocode/search` 마이그레이션 미적용 | `pages/Calendar.js:106` `api.geocode.search({ query: q })` 가 `/geocode` 단일 (§8.1) 호출 중. `data.matched ? [data] : []` 으로 1건만. v1.1.27 의 `/geocode/search` (다중 후보, §8.2) FE 마이그레이션 미적용 → 슬랙 #6 잔존 | FE 인계 (기존 [[project_slack_followup_v1_1_40]] 재확인) |
| **F4** | T6 Settings BE 연동 미적용 | `contexts/SettingsContext.js` 21줄 ultra-minimal 그대로. BE T6 (member default offset + Settings API) 자체가 별 PR 로 분리됨 — 데모 후 별 PR 대상 | 별 PR (변경 없음) |
| **F5** | provider 변환 `KAKAO_LOCAL → KAKAO` FE 측 코드 redundant | `pages/Calendar.js:1001` `normalizeProvider` 가 `KAKAO_LOCAL → KAKAO` 변환. BE v1.1.30 에서 응답 단계 정규화 완료 → FE 코드 redundant. 단 graceful fallback 으로 유지 OK (제거 없어도 무영향) | ⚪ 무영향 (정리 권고) |
| **F6** | LogoutDialog dead code 가능성 | `pages/Settings.js:207,385-389` `showLogout` state 정의되지만 set 호출 path 없음. Profile 영역 "로그아웃" 버튼이 dialog skip 직접 핸들러 호출 (L297). 다이얼로그 컴포넌트 dead | FE 정리 영역 (BE 영향 0) |

> v1.1.40 audit 정정 이력 1차 (2026-05-17, §13.7) — 이전 F2 `EXTERNAL_TIMEOUT` 누락 행은 사실 오류로 정정 삭제. `errors.js:53` 에 매핑 존재 확인됨.

### 13.4 결론 — BE actionable

**BE fix 후보: 0건.** 모든 BE 변경 (T1/T4/T5/T7/R1-R3/R4/v1.1.40.1 1-3) 은 forward-compat (FE 가 신규 응답 필드 무시해도 기존 흐름 유지). T6 (별 PR) 도 BE 영향 0 시점에서 동작 정합.

### 13.5 결론 — FE 인계 (슬랙 메시지 안)

데모 D-5 시점 FE 인계 우선순위 (영향 큰 순):

1. **typedef 갱신** (`types/api.js`) — `Schedule` 에 `departureAdviceReliable`/`reminderClamped`/`reminderSkipped` 추가, `CreateScheduleRequest.userDepartureTime` optional 표기, `RoutineRule` 에 `startDate`/`endDate` 추가, `ErrorCode` 에 `PUSH_SUBSCRIBE_CONFLICT` 추가
2. **`api/errors.js` ERROR_MESSAGES** 보강 — `PUSH_SUBSCRIBE_CONFLICT` 한국어 메시지 1줄
3. **`pages/Calendar.js` routineRule schema 정정** — L33-45 `sch.startDate`/`sch.endDate` 평면 접근 → `sch.routineRule?.startDate`/`sch.routineRule?.endDate` nested
4. **`departureAdviceReliable` UI 처리 권고** (hero feature 보존) — false 시 `departureAdvice` 회색 표시. **단 현 화면에 `departureAdvice` 표시 자체가 없으므로 표시 추가가 선결.** 데모 narrative 의 hero feature 차별화 영향
5. **`reminderClamped`/`reminderSkipped` toast** 표시 권고 — 가까운 일정 등록 시 사용자 인지 (시연 데이터 미리 등록하면 trigger X 라 데모 영향 ⚪)
6. **`/geocode/search` 마이그레이션** — 기존 인계 (슬랙 #6)
7. (선택) routine 입력 UI 에 startDate/endDate 필드 추가 — 데모 narrative 영향 X

### 13.6 데모 (2026-05-22) 블로커

**BE 측 데모 블로커 없음.** v1.1.40 본체 T1 (캘린더 반복 일정 표시 #2 fix) 의 직접 효과 정상 — `routineRule.daysOfWeek` 가 응답에 포함되어 Calendar 가 모든 반복 요일에 점 표시. R4 메타 / `userDepartureTime` 자동 채움 등 응답 측 drift 는 FE 가 신규 필드 무시해도 기존 흐름 보존.

**단 hero feature `departureAdvice` (EARLIER/ON_TIME/LATER) 표시 UI 부재는 데모 narrative 측면 손실 가능** — 본 서비스의 가치 축 ("어떤 경로" → "언제 출발해야 하는가") 차별화 신호가 화면에 노출되지 않는 상태. 시연 narrative 보존을 위해 D-5 안 FE 측 우선순위 합의 권고 (§13.5 #4 = `departureAdvice` 표시 UI 추가 + `departureAdviceReliable=false` 시 회색 처리, [[project_demo_d_day_checklist]] 의 hero feature 3축 중 1축).

→ 데모 자체는 진행 가능 (T1 직접 fix + 나머지 hero feature 2축 = §9.1 발송 시점 ODsay 재호출 + 루틴 advance 정상 동작). 단 평가관 *"어떤 길찾기 앱과 뭐가 다른가요?"* 질문 시 시각적 답 제약.

---

### 13.7 v1.1.40 audit 정정 이력 (2026-05-17, 외부 review 채택)

PR #60 머지 직전 외부 review (claude.ai) 채택 결과. baseline audit (§13.1~§13.6) 의 사실 오류 1건 + 표현 보강 1건 정정. 채택 패턴은 [[feedback_external_review_pattern]] 정합.

| 정정 | 위치 | 수정 전 | 수정 후 |
|---|---|---|---|
| 1 | §13.3 표 / §0 요약표 / §13.5 #2 | "F2 `EXTERNAL_TIMEOUT` ERROR_MESSAGES 누락 — `errors.js:36-54` 매핑 없음" | **행 자체 삭제** — `errors.js:53` 에 매핑 (`EXTERNAL_TIMEOUT: '서버에 일시적인 문제가 있어요...'`) 실존 확인. audit 1차 작성 시 `INTERNAL_SERVER_ERROR` (L52) 와 동일 메시지라 시각적 한 줄로 처리한 cursor stop 오류. 외부 review 사실 검증 채택. |
| 2 | §13.6 / §0 요약표 | "데모 (2026-05-22) 블로커 없음. 나머지 drift 는 hero feature 일부 시연 가치 손실 — 우회 가능" | "**BE 측** 데모 블로커 없음. **단 hero feature `departureAdvice` 표시 UI 부재는 데모 narrative 차별화 손실 가능 — FE 측 D-5 안 우선순위 합의 권고**" — 외부 review 의 "BE 시각만으로 '블로커 없음' 단언은 팀 시각 misleading" 지적 부분 채택. |

#### 외부 review 채택 / 부분 채택 / 반박 트레이스

| # | 외부 review 주장 | 판정 | 처리 |
|---|---|---|---|
| 1 | F2 사실 오류 | ✅ 채택 | 본 §13.7 #1 |
| 2 | T5-Q4 가중치 ⚠⚠ 격상 | △ 부분 반박 (가치 판단 영역) | 가중치 자체는 ⚠ 유지, §13.6 표현 명시화는 채택 (§13.7 #2) |
| 3 | §13.6 "데모 블로커 없음" misleading | △ 부분 채택 | 본 §13.7 #2 |
| 4 | `Calendar.js` schema mismatch = dead code 아닌 latent bug | ✅ 채택 (단 처리 위치 변경) | audit doc 수정 X, FE 인계 이슈 본문에서 "typedef (§13.5 #1) + Calendar schema (§13.5 #3) 한 PR 권고" 명시 — force-push 회피 |
| 5 | PR 제목 baseline 변경 강조 | ✅ 채택 | `gh pr edit 60` 으로 제목 정정 (force-push 없음) |
| 6 | 팀 차원 hero feature UI 우선순위 합의 권고 | ✅ 채택 | §13.6 표현에 흡수 (§13.7 #2). 메모리 [[project_domain_split]] 의 FE 담당자 명시 갱신 — 임채연 (`icy-0720`) FE 단독 |

#### 메타 학습

외부 review 1차 평가 시 본 author 가 #6 ("임채연" 팀원 합의 권고) 을 hallucination 으로 단정한 오판정 1건 발생. 사실은 메모리 부재 (FE 담당자 미등록) → "메모리 부재 = 사실 부재" 추론한 over-confident error. [[feedback_external_review_pattern]] 의 "가설 → 코드 검증" 메타 비판과 같은 카테고리 (소스 신뢰성 검증 누락). 메타 규칙 갱신 후 메모리 반영.

---

## 12. v1.1.39 정정 이력 (2026-05-16)

PR #54 머지 후 follow-up 리뷰에서 본 문서의 사실 오류 4건 정정 — owned 도메인 (push/route) 의 실 코드 좌표 검증 누락. 백엔드 fix 결론 (P1 0건 / P2 1건) 자체는 유지하되 본문 사실성 보강.

| 정정 | 위치 | 수정 전 | 수정 후 |
|---|---|---|---|
| 1 | §5 검증영역 + §11 추적표 | `DELETE /push/subscriptions/{id}` (plural) | `/push/subscribe/{subscriptionId}` (singular, `PushController.java:43`) |
| 2 | §5 결과 bullet | "UNIQUE INDEX 위반 → 409 envelope" | "UPSERT race contention → 503 SERVICE_UNAVAILABLE" (v1.1.35 `ErrorCode.PUSH_SUBSCRIBE_CONFLICT(SERVICE_UNAVAILABLE)`) |
| 3 | §5 검증영역 + §11 추적표 | "VAPID public key endpoint" verified 표기 | endpoint 미존재 — config 차원만 (`vapid.*` application.yml 키, HTTP endpoint X) |
| 4 | §3 P2 본문 + §10 결론표 | "RouteController strict 적용됨, ScheduleController 와 비대칭" | 두 controller 다 strict 미적용, `@UlidPath` 도입 후 일괄 적용 권고 (후속 PR) |
