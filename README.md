# 한글 슬라이드 스킬

Claude Code나 Codex에서 “○○ 수업 발표 자료 만들어줘” 같은 짧은 요청으로 한국어 발표 자료를 만드는 스킬 두 개입니다. 결과물은 인터넷 없이 열리는 HTML 파일 하나이고, 브라우저에서 문구·사진·도형을 마우스로 고칠 수 있습니다.

실제 수업·연수 자료를 만들며 다듬고 있는 베타입니다. 소넷 시험과 PDF 렌더로 확인한 범위까지만 검증되어 있습니다.

## 들어 있는 것

| 스킬 | 하는 일 |
|---|---|
| `korean-html-slides` | 한글 배치 법칙, 테마 14종, 장 틀, 편집기를 갖춘 HTML 발표 자료 제작·수정 |
| `presentation-content-design` | 청중·목적·순서·무게를 정하는 내용 설계(형식과 무관) |

`korean-html-slides`가 내용 설계 스킬의 문서를 참조하므로 두 폴더를 함께 설치합니다.

## 만드는 방식

- **내용 먼저.** 장마다 할 말 한 문장, 보여 줄 것, 무게를 적은 개요를 쓰고 나서 틀을 고릅니다. 장 수는 단계마다 고르게가 아니라 내용의 무게대로 나눕니다.
- **그림 먼저.** 사진 가득, 그림 나란히, 변화 도식, 순환 도식, 이름표 붙은 그림 틀이 있습니다. 사진이 없으면 “넣을 사진: …” 자리를 남깁니다.
- **지어내지 않기.** 자료 없이 주제만 받으면 규정·날짜·수치는 `[확인 필요]`로 비워 두고 확인할 곳을 알립니다.
- **보는 자리에 맞춘 크기.** 교실 투사, 회의실, 강당, 배포 자료마다 글씨 크기와 한 장의 양이 다릅니다.
- **화면 검사.** `deckCheck()`가 잘림·겹침·작은 글씨·강조 두 곳 이상·글만 있는 자료를 알려 줍니다.

## 설치

1. 이 저장소를 내려받습니다.
2. `skills` 폴더 안의 두 폴더를 스킬 폴더에 복사합니다.
   - Claude Code: `%USERPROFILE%\.claude\skills\`
   - Codex: `%USERPROFILE%\.codex\skills\`
3. Python 3.10 이상이 필요합니다. 추가 패키지는 필요 없습니다.
4. PDF로 내보내려면 Edge나 Chrome이 설치되어 있어야 합니다.

Windows에서 만들고 시험했습니다. 다른 운영체제에서는 확인하지 않았습니다.

## 쓰는 법

```text
4학년 과학 '물의 상태 변화' 수업 발표 자료 만들어줘
```

교과서 차시, 공문, 원고 같은 자료를 함께 주면 그 내용으로 채웁니다. 직접 빌드하려면 다음과 같이 합니다.

```powershell
python skills/korean-html-slides/scripts/build_deck.py --input 원고.html --output 완성.html --title "발표 제목"
python skills/korean-html-slides/scripts/verify_deck.py 완성.html
python skills/korean-html-slides/scripts/export_pdf.py 완성.html --output 완성.pdf
```

틀의 견본은 `skills/korean-html-slides/assets/templates/`의 `visuals.html`·`classroom.html`·`general.html`에 있습니다. 견본은 틀을 보여 주는 것이고 발표 순서가 아닙니다.

## 라이선스와 출처

이 저장소의 코드와 문서는 [Apache-2.0](LICENSE)입니다. 뷰어는 Jim Liu의 baoyu-design(MIT), 디자인 테마 6종은 Zara Zhang의 beautiful-html-templates(MIT)를 바탕으로 했고, 글꼴 14종은 SIL OFL 1.1입니다. 자세한 내용은 [NOTICE](NOTICE)와 [출처 문서](skills/korean-html-slides/references/provenance.md)에 있습니다.

PowerPoint나 Canva의 공식 제품이 아니며 PPTX 파일을 만들지 않습니다.
