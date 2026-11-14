/**
 * 실제 응답으로 확인한 사실을 고정하는 테스트.
 *
 * 2026-11-09 발급받은 인증키로 국토교통부 아파트 매매 실거래가 API 를 직접 호출해
 * 얻은 응답을 기준으로 만들었다 (서울 송파구 11710, 2026-09, 322건).
 * 여기서는 네트워크를 타지 않는다 — 그때 받은 본문을 fixture 로 옮겨 두고 쓴다.
 *
 * 지키는 것
 * 1. `FIELDS` 15개가 실제 응답 태그와 같다.
 * 2. 빈값이 공백 한 칸(`<cdealDay> </cdealDay>`)으로 와도 해제 거래로 오판하지 않는다.
 * 3. 인증키 오류는 `HTTP 403` + `returnReasonCode` 로 오므로, 본문을 먼저 읽어야
 *    코드별 한국어 안내를 고를 수 있다.
 */

import { describe, expect, it } from 'vitest';

import {
  FIELDS,
  거래목록파싱,
  응답오류판정,
  전체건수,
  정상코드,
  포털오류메시지,
  헤더읽기,
} from '../housing';
import { authErrorXml, emptyXml, fixtureXml, limitErrorXml, 실제응답item } from '../housing-fixture';

/** 실제 응답 `<item>` 에 들어 있던 태그 전체 (2026-11-09 확인) */
const 실제태그 = [
  'aptDong', 'aptNm', 'aptSeq', 'bonbun', 'bubun', 'buildYear', 'buyerGbn',
  'cdealDay', 'cdealType', 'dealAmount', 'dealDay', 'dealMonth', 'dealYear',
  'dealingGbn', 'estateAgentSggNm', 'excluUseAr', 'floor', 'jibun', 'landCd',
  'landLeaseholdGbn', 'rgstDate', 'roadNm', 'roadNmBonbun', 'roadNmBubun',
  'roadNmCd', 'roadNmSeq', 'roadNmSggCd', 'roadNmbCd', 'sggCd', 'slerGbn',
  'umdCd', 'umdNm',
];

describe('FIELDS — 실제 응답 대조 (2026-11-09)', () => {
  it('FIELDS 의 필드명 15개가 모두 실제 응답 태그에 있다', () => {
    const 이름들 = Object.values(FIELDS);
    expect(이름들).toHaveLength(15);
    for (const 이름 of 이름들) {
      expect(실제태그, `${이름} 가 실제 응답에 없다`).toContain(이름);
    }
  });

  it('필드명을 하나라도 바꾸면 알아차린다 — 이름을 그대로 고정한다', () => {
    expect(FIELDS).toEqual({
      단지: 'aptNm',
      법정동: 'umdNm',
      지번: 'jibun',
      시군구코드: 'sggCd',
      전용면적: 'excluUseAr',
      층: 'floor',
      건축연도: 'buildYear',
      거래금액: 'dealAmount',
      연: 'dealYear',
      월: 'dealMonth',
      일: 'dealDay',
      해제여부: 'cdealType',
      해제일: 'cdealDay',
      거래유형: 'dealingGbn',
      도로명: 'roadNm',
    });
  });

  it('실제 응답 한 건을 값까지 그대로 읽는다', () => {
    const [거래] = 거래목록파싱(실제응답item);
    expect(거래).toEqual({
      단지: '팰리스힐',
      법정동: '거여동',
      지번: '127-1',
      전용면적: 84.29,
      층: 6,
      건축연도: 2009,
      // 응답은 만 원 단위에 쉼표가 섞인 '80,000' → 8억 원
      거래금액: 800_000_000,
      거래일: '2026-09-08',
      거래유형: '중개거래',
      해제됨: false,
      해제일: '',
    });
  });

  it('빈값이 공백 한 칸으로 와도 해제 거래로 보지 않는다', () => {
    // 실제 응답은 <cdealType> </cdealType> 처럼 공백 한 칸을 넣는다.
    expect(실제응답item).toContain('<cdealType> </cdealType>');
    expect(실제응답item).toContain('<cdealDay> </cdealDay>');
    expect(거래목록파싱(실제응답item)[0]!.해제됨).toBe(false);
  });

  it('totalCount 를 읽는다 — 페이지 상한 판단에 쓴다', () => {
    expect(전체건수(실제응답item)).toBe(322);
  });

  it('정상 응답 코드는 000 이다', () => {
    expect(헤더읽기(실제응답item).코드).toBe('000');
    expect(정상코드).toContain('000');
  });
});

describe('응답오류판정 — 본문의 코드를 HTTP 상태보다 먼저 본다', () => {
  it('인증키 오류: HTTP 403 이어도 포털 코드 30 으로 판정한다', () => {
    // 이것이 이 수정의 핵심이다. res.ok 만 보고 먼저 던지면
    // 「네트워크 상태를 확인해 주세요」 로 뭉개져 원인을 알 수 없었다.
    expect(응답오류판정(authErrorXml, false, 403)).toEqual({
      kind: 'portal',
      코드: '30',
      원문: '등록되지 않은 서비스키',
    });
  });

  it('한도 초과: 코드 22 로 판정한다', () => {
    const r = 응답오류판정(limitErrorXml, false, 403);
    expect(r).toMatchObject({ kind: 'portal', 코드: '22' });
  });

  it('정상 응답은 오류가 아니다', () => {
    expect(응답오류판정(실제응답item, true, 200)).toBeNull();
    expect(응답오류판정(fixtureXml(), true, 200)).toBeNull();
    expect(응답오류판정(emptyXml, true, 200)).toBeNull();
  });

  it('본문에 코드가 없는 HTTP 오류는 상태 코드로 판정한다', () => {
    expect(응답오류판정('<html>502 Bad Gateway</html>', false, 502)).toEqual({ kind: 'http', 상태: 502 });
    expect(응답오류판정('', false, 500)).toEqual({ kind: 'http', 상태: 500 });
  });

  it('HTTP 200 으로 와도 본문 코드가 오류면 오류로 본다', () => {
    // 포털 서비스에 따라 200 + 오류 코드로 오는 경우가 있다.
    const xml = '<response><header><resultCode>20</resultCode><resultMsg>SERVICE_ACCESS_DENIED_ERROR</resultMsg></header></response>';
    expect(응답오류판정(xml, true, 200)).toMatchObject({ kind: 'portal', 코드: '20' });
  });
});

describe('포털오류메시지 — 코드별 한국어 안내', () => {
  it('인증키 관련 코드는 다음에 할 일을 알려준다', () => {
    // 고객이 읽는 글이다 — 코드·설정 이름 대신 「다음에 할 수 있는 일」을 적는다
    const 미등록 = 포털오류메시지('30', '등록되지 않은 서비스키');
    expect(미등록).toContain('조회 설정');
    expect(미등록).toContain('직접 입력');
    expect(미등록).not.toMatch(/인증\s?키|활용신청/);
    expect(포털오류메시지('31', '')).toContain('만료');
    expect(포털오류메시지('20', '')).toContain('조회할 수 없습니다');
  });

  it('한도 초과와 서비스 없음도 한국어로 안내한다', () => {
    expect(포털오류메시지('22', '')).toContain('조회 한도');
    expect(포털오류메시지('04', '')).toContain('서비스를 찾을 수 없다');
    expect(포털오류메시지('12', '')).toContain('서비스를 찾을 수 없다');
  });

  it('모르는 코드는 원문을 괄호로 덧붙인다', () => {
    expect(포털오류메시지('99', 'SOME_NEW_ERROR')).toContain('SOME_NEW_ERROR');
    expect(포털오류메시지('99', '')).not.toContain('()');
  });

  it('안내 문구에 영문 상수만 남는 경우는 없다', () => {
    for (const 코드 of ['30', '31', '22', '20', '04', '12']) {
      expect(포털오류메시지(코드, 'SERVICE_KEY_IS_NOT_REGISTERED_ERROR')).toMatch(/[가-힣]/);
    }
  });
});
