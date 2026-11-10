# PPT식 발표와 클릭 애니메이션

기본 조작은 화면 어느 위치에서든 **좌클릭 → 다음 클릭 단계 → 다음 장**이다. Space·→·PageDown도 같은 순서를 따른다. ←·PageUp·이전 버튼은 이전 장으로 이동하며 완성된 내용을 보여 준다. 이전 애니메이션 한 단계씩 되감기는 현재 지원하지 않는다. 슬라이드 목록·숫자 키·Home/End의 직접 이동도 가능하다.

## 원고 작성

발표자가 이야기할 단위 전체에 `data-anim`을 붙인다. 세로로 이어지는 제목+설명은 `.content-stack` 안의 `.content-group`으로 감싸 그룹 사이 여백을 명시한다. 문구와 해당 설명·도형은 같은 상자에 묶고 각 리프 문구의 편집 가능 구조는 유지한다. 제목·배경·사전에 보여 줄 사진·QR은 정적으로 두어도 된다. 모든 장에 효과를 강제하지 않는다. 질문을 먼저 생각하게 하고 예시나 답을 나중에 보여 주는 곳에 우선 적용한다.

```html
<h2>이 물품은 왜 필요할까요?</h2>
<div class="content-stack">
<div class="content-group" data-anim="fade-in" data-anim-trigger="click"
     data-anim-order="1" data-anim-duration="240">
  <h3>주민의 필요</h3><p>누구에게 어떤 도움이 될까요?</p>
</div>
<div class="content-group" data-anim="fade-in" data-anim-trigger="click"
     data-anim-order="2" data-anim-duration="240">
  <p>생각을 나눈 뒤 예시를 확인해요.</p>
</div>
</div>
```

- `data-anim-trigger="click"`: 다음 좌클릭에 재생. 이를 생략하면 기본값은 `after`이므로 클릭으로 나타낼 개체에는 명시한다.
- `with`: 바로 앞 개체와 같은 단계. 관련 그림과 설명을 동시에 나타낼 때 사용한다.
- `after`: 바로 앞 효과가 끝난 뒤 자동 재생. 모든 것이 자동으로 나오는 원고가 되지 않게 구분한다.
- `data-anim-order`: 숫자가 작을수록 먼저. 같은 숫자면 문서 순서다. `with` 개체도 앞 click 뒤에 정렬되도록 번호를 준다.
- `data-anim-duration`·`data-anim-delay`: **밀리초**. 기본은 180–300ms 정도의 `fade-in` 또는 즉시 표시 `appear`를 우선한다. 사라짐·강조 효과는 필요한 경우에만 사용한다.

엔진의 기존 `data-anim` 기능을 쓴다. 별도의 CSS `display:none`이나 인라인 스타일로 발표 내용을 숨기지 않는다. 편집·인쇄·썸네일은 완성 상태를 볼 수 있어야 한다. 동작 줄이기 설정에서는 효과가 즉시 끝나지만 클릭 순서는 유지된다.

## 발표 도구

- 상단 화면+▶ 재생 / T: 현재 장 클릭 순서를 다시 시작한다. 편집용 되돌리기 ↶와 구분한다.
- A: 현재 장의 내용을 모두 보여 준다.
- ⛶ / Shift+F5: 현재 장에서 발표 화면. F5: 처음부터 발표 화면.
- B/W: 검정·흰 화면으로 잠시 가리기. Esc 또는 다음 진행 입력으로 화면 복원.
- Esc: 화면 복원 후 발표 화면 종료. 브라우저가 네이티브 전체 화면을 허용하지 않으면 메뉴를 숨긴 뷰포트 발표 화면을 사용한다. 네이티브 전체 화면과 구분해 검증한다.
- 상단 ?: 조작 안내. 링크·버튼·입력·텍스트 편집은 클릭 진행에서 제외한다.

다운로드본은 애니메이션의 작성 속성 `data-anim*`을 보존하고 재생 중에 생긴 `data-deck-anim-*` 상태를 제거한다. 편집 모드에서 저장하더라도 다음 파일은 발표 모드로 열리며, 숨겨진 내용이 영구 누락되어서는 안 된다. HTTP에서 저장본을 재열어 실제 동작을 확인하고 file: 직접 열기 확인 여부는 따로 기록한다.

기준: [Microsoft 발표 단축키](https://support.microsoft.com/en-us/accessibility/powerpoint/use-keyboard-shortcuts-to-deliver-powerpoint-presentations), [텍스트·개체 애니메이션](https://support.microsoft.com/en-us/powerpoint/training/animate-text-or-objects). HTML에서 구현한 범위만 설명하고 PowerPoint 전체 기능이나 네이티브 PPTX 편집을 제공한다고 말하지 않는다.

효과의 삽입·취소·순서 편집은 [편집기 애니메이션 메뉴](editor.md#애니메이션-편집)에서 수행할 수 있다. 원고의 `data-anim` 작성 방식도 유지한다.
