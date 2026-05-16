/**
 * 일정이 특정 날짜에 활성인지 판정.
 *
 * Calendar.js / HomeV2Route.jsx 가 공유. 로직 변경 시 두 화면 모두 영향을 받으므로
 * 추출 시점(2026-05) 의 Calendar.js 동작과 100% 일치하도록 유지한다.
 *
 * @param {Object} sch         - schedule 객체 (repeatDays | routineRule.daysOfWeek | arrivalTime | startDate | endDate 사용)
 * @param {number} year
 * @param {number} month       - 0-indexed
 * @param {number} day
 * @returns {boolean}
 */

const DAY_NUM = { SUN: 0, MON: 1, TUE: 2, WED: 3, THU: 4, FRI: 5, SAT: 6 };

export function scheduleActiveOnDate(sch, year, month, day) {
  const days = sch.repeatDays ?? sch.routineRule?.daysOfWeek ?? [];
  const target = new Date(year, month, day);

  // 루틴 일정: 시작일 이후 + daysOfWeek 요일 매칭
  if (days.length > 0) {
    // 시작일 결정: startDate 필드 우선, 없으면 arrivalTime의 yyyy-mm-dd
    let startDate = null;
    if (sch.startDate) {
      const [sy, sm, sd] = sch.startDate.split('-').map(Number);
      startDate = new Date(sy, sm - 1, sd);
    } else if (sch.arrivalTime) {
      const arr = new Date(sch.arrivalTime);
      startDate = new Date(arr.getFullYear(), arr.getMonth(), arr.getDate());
    }
    if (startDate && target < startDate) return false;

    if (sch.endDate) {
      const [ey, em, ed] = sch.endDate.split('-').map(Number);
      if (target > new Date(ey, em - 1, ed)) return false;
    }
    const dow = target.getDay();
    return days.some(d => DAY_NUM[d] === dow);
  }

  // 단발성 일정: arrivalTime 날짜와 일치하는 날에만 표시
  if (!sch.arrivalTime) return false;
  const arr = new Date(sch.arrivalTime);
  return (
    arr.getFullYear() === year &&
    arr.getMonth() === month &&
    arr.getDate() === day
  );
}

export function getSchedulesForDate(schedules, year, month, day) {
  return schedules.filter(s => scheduleActiveOnDate(s, year, month, day));
}
