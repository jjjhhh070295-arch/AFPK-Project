'use client';

/**
 * 토지거래허가구역(토허제) 안내.
 *
 * 금액·판정을 바꾸지 않는다 — **허가가 필요하다는 사실만** 알린다.
 * 임차(전세·반전세·월세)는 「해당 없음」을 분명히 보여준다.
 *
 * 규정표는 1차 출처로 확인하지 못했으므로 늘 '확인 필요' 배지와 토지이음 링크를
 * 함께 띄운다 (`lib/data/land-permit-zones.ts` 주석 참고).
 */

import { 시군구찾기 } from '@/lib/market/lawd';
import { 배지문구, 토허제판정, type 거래유형, type 판정 } from '@/lib/land-permit';
import u from './ui.module.css';

/**
 * 자유 입력 지역 문자열에서 시군구 코드를 뽑는다.
 *
 * 「서울특별시 성동구 성수동1가」처럼 법정동까지 적어도 시군구를 찾을 수 있게
 * 앞에서부터 조각을 붙여 가며 맞춰 본다. 후보가 하나로 좁혀지지 않으면 null —
 * 임의로 하나를 고르지 않는다.
 */
export function 지역코드추정(지역: string | null | undefined): string | null {
  const 원문 = (지역 ?? '').trim();
  if (원문 === '') return null;
  if (/^\d{5}$/.test(원문)) return 원문;

  const 조각 = 원문.split(/\s+/).filter(Boolean);
  // 「서울특별시 성동구」처럼 시도+시군구 두 조각이 가장 잘 맞는다. 긴 조합부터 본다.
  for (let 길이 = Math.min(3, 조각.length); 길이 >= 1; 길이 -= 1) {
    for (let 시작 = 0; 시작 + 길이 <= 조각.length; 시작 += 1) {
      const 후보 = 시군구찾기(조각.slice(시작, 시작 + 길이).join(' '));
      if (후보.length === 1) return 후보[0]!.코드;
    }
  }
  return null;
}

export function 판정하기(지역: string | null | undefined, 유형: 거래유형, 오늘?: Date): 판정 {
  return 토허제판정(지역코드추정(지역), 유형, 오늘, 지역);
}

/** 배지만 — 목표 카드·조회 결과 머리에 붙인다. */
export function LandPermitBadge({ 지역, 유형, 오늘 }: { 지역: string | null | undefined; 유형: 거래유형; 오늘?: Date }) {
  const 결과 = 판정하기(지역, 유형, 오늘);
  const 문구 = 배지문구(결과);
  if (!문구) return null;
  return (
    <span className={결과.해당 ? u.permitBadge : u.permitBadgeOff} title={결과.요약}>
      {문구}
      {결과.해당 && <i className={u.permitVerify}>확인 필요</i>}
    </span>
  );
}

/** 안내 전문 — 목표 상세와 4단계 규제 패널에 넣는다. */
export default function LandPermitNotice({
  지역, 유형, 오늘, 제목 = '토지거래허가구역 (토허제)',
}: {
  지역: string | null | undefined;
  유형: 거래유형;
  오늘?: Date;
  제목?: string;
}) {
  const 결과 = 판정하기(지역, 유형, 오늘);

  return (
    <div className={결과.해당 ? u.permitBox : u.permitBoxOff}>
      <b>
        {제목}
        {결과.해당 && <span className={u.permitVerify}>1차 출처 확인 필요</span>}
      </b>
      <p>{결과.요약}</p>
      {결과.안내.length > 0 && (
        <ul>
          {결과.안내.map(문장 => (
            <li key={문장}>{문장.replace(/\*\*/g, '')}</li>
          ))}
        </ul>
      )}
      <p className={u.permitFoot}>
        <a href={결과.링크.url} target="_blank" rel="noreferrer noopener">
          {결과.링크.이름} 열기 ↗
        </a>
        {결과.구역 && <> · 근거: {결과.구역.근거} · 확인일 {결과.구역.확인일}</>}
      </p>
      {결과.확인필요 && (
        <p className={u.permitFoot}>
          이 표는 언론 보도로 모은 값이며 국토교통부·지자체 고시로 확인하지 못했습니다.
          실제 지정 여부와 기간은 반드시 토지이음과 해당 시·군·구청에서 확인하세요.
          허가 가능·불가를 판정하지 않습니다.
        </p>
      )}
    </div>
  );
}
