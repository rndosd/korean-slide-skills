# CUA 일괄 확인

`cua_repl`이 없는 환경(Claude 등)에서는 이 절차 대신 그 환경의 브라우저 도구로 완성 HTML을 열고 `await deckCheck()` 한 번으로 모든 장의 배치 문제를 모은 뒤, 표시된 장과 새 클릭 단계만 키 입력·캡처로 확인한다.

`scripts/review_deck.mjs`는 **cua_repl 안에서 이미 바인딩한 자기 작업 탭**을 받아 정해진 조작·실제 상태·필요 캡처를 한 호출에서 수집한다. 외부 Playwright·브라우저 프로세스를 실행하지 않는다. 처음 탭을 여는 방식과 API는 현재 CUA 문서를 따른다.

## 준비와 실행

이번 자료의 원고와 현재 AX 상태에서 확인한 제목·현재장 표시·공개할 문구로 단계 계획을 정한다. 예상 문구 없이 클릭을 계속하거나 숨은 상태를 추정하지 않는다. 선택자·접근성 이름은 관찰한 것만 쓰고, 상태 기대값은 현재 장을 식별하는 문구도 포함한다.

`skillRoot`, `evidenceDir`, `tab`은 이번 작업에서 확인한 스킬 절대경로·작업 증거폴더·탭 바인딩이다. 아래 문구·번호는 예시이며 실제 자료 값으로 바꾼다.

```javascript
let {pathToFileURL}=await import('node:url');
let {runReview}=await import(pathToFileURL(skillRoot+'/scripts/review_deck.mjs').href);
let result=await runReview({
  tab, outputDir:evidenceDir, runName:'core-check-1',
  steps:[
    {label:'질문 먼저',expect:['현재 장 제목','1 / 2'],absent:['답 문구']},
    {label:'답 공개',action:{role:'button',name:'Next slide'},
      expect:['현재 장 제목','답 문구','1 / 2'],capture:true},
    {label:'다음 장',action:{role:'button',name:'Next slide'},
      expect:['다음 장 제목','2 / 2'],capture:true}
  ]
});
nodeRepl.write(result);
```

지원 조작은 관찰한 `selector` 클릭, 정확한 `role`+`name` 클릭, 명시적으로 조정한 키 입력이다. 키 입력은 `allowNativeInput:true`를 지정한 경우에만 허용한다. 단축키가 필요 없으면 DOM 클릭을 우선한다. 모든 단계는 전체 AX 상태를 확인한다. 실패 시 상태와 실패 단계를 저장하고 이후 조작은 실행하지 않는다. 도구가 지원하지 않는 조작은 같은 호출을 반복하지 말고 현재 상태와 적용 가능한 API를 확인한다.

## 범위와 병렬 실행

- 새 자료의 전체 장과 설명 흐름은 유지한다. 공개 순서는 새로 만든 단계, 수정 후 재확인은 영향받은 장·전환을 계획에 넣는다. 같은 엔진의 저장·편집·전체화면 전체 시험을 새 내용마다 다시 넣지 않는다.
- 별도 소유 탭의 DOM 단계는 같은 CUA 호출에서 `Promise.allSettled([runReview(...),runReview(...)])`로 실행할 수 있다. 결과를 모두 확인한다. 한 탭을 두 계획이 동시에 조작하지 않는다. 하위 작업의 탭은 그 작업의 접근 범위를 따르고, 공유 네이티브 입력이 있는 짧은 구간만 조정한다. 탭 격리가 실제로 안 되는 환경에서는 해당 구간만 순차 처리한다.
- 한 호출이 길어질 때는 작업별로 약 1분 이내의 자연스러운 묶음으로 나누어 진행을 알린다. 불필요한 슬라이드별 도구 왕복은 늘리지 않는다.
- 보고서는 새 `runName`으로만 생성해 기존 근거를 덮어쓰지 않는다. 단계 소요·상태 기대값·캡처 경로가 기록된다. 화면 품질과 설명 적합성은 실제 캡처를 보고 별도로 판단한다. 이 도구는 자동 레이아웃·교육적 품질 합격 판정기가 아니다.
