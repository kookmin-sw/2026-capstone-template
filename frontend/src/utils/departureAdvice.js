/**
 * Schedule 의 departureAdvice / departureAdviceReliable 두 값을 받아
 * UI 칩에 쓸 { label, variant } 를 반환. 칩을 그리지 않을 케이스는 null.
 *
 * - advice === null → null (칩 미표시)
 * - reliable === false → variant 'muted' (사용자가 userDepartureTime 미입력 →
 *   BE 가 권장 출발 시각으로 자동 채움 → user==recommended 라 비교 의미 X)
 * - 그 외 advice 별 색 variant:
 *   EARLIER → warning (서두름)
 *   ON_TIME → ontime  (제때)
 *   LATER   → safe    (여유)
 *
 * @param {'EARLIER'|'ON_TIME'|'LATER'|null|undefined} advice
 * @param {boolean|undefined} reliable
 * @returns {{ label: string, variant: 'warning'|'ontime'|'safe'|'muted' } | null}
 */
export function getDepartureAdviceChip(advice, reliable) {
  let label;
  switch (advice) {
    case 'EARLIER': label = '서둘러야 해요'; break;
    case 'ON_TIME': label = '제때 출발하세요'; break;
    case 'LATER':   label = '천천히 가도 OK'; break;
    default: return null;
  }

  if (reliable === false) return { label, variant: 'muted' };

  const variant =
    advice === 'EARLIER' ? 'warning' :
    advice === 'ON_TIME' ? 'ontime'  :
    /* LATER */            'safe';
  return { label, variant };
}
