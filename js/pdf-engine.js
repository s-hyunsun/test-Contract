/**
 * 대구광역시 보건환경연구원 약품화학과 - 위수탁계약서 자동 생성 및 관리 시스템
 * PDF 생성 및 전자계약서 렌더링 엔진 (PDFEngine.js)
 */

(function (window) {
  'use strict';

  const PDFEngine = {
    // -------------------------------------------------------------
    // 계약서 텍스트 양식 템플릿 정의
    // -------------------------------------------------------------
    getTemplateData: function (app, isDraft, copyType) {
      const isMed = app.contractType === 'MED';
      const typeKor = isMed ? '의약품' : '화장품';
      const lawName = isMed 
        ? '「약사법」 제31조 및 같은 법 시행규칙' 
        : '「화장품법」 제5조 및 같은 법 시행규칙';
      const title = `${typeKor} 제조(품질)관리 위탁 시험·검사 계약서`;
      
      const copyLabel = copyType === 'GAP' 
        ? '[갑] 보관용 (대구광역시보건환경연구원)' 
        : (copyType === 'EUL' ? '[을] 보관용 (위탁사업자)' : '[확인용 가본]');

      return {
        title: title,
        typeKor: typeKor,
        lawName: lawName,
        copyLabel: copyLabel,
        isDraft: !!isDraft,
        serialNumber: app.serialNumber || (isDraft ? 'DGHE-DRAFT-2026-TEMP' : 'DGHE-MED-2026-0001'),
        contractPeriod: `${app.contractStartDate} ~ ${app.contractEndDate} (1년간)`
      };
    },

    // -------------------------------------------------------------
    // HTML 형태의 계약서 본문 DOM 생성 (미리보기 및 Canvas/PDF 변환용)
    // -------------------------------------------------------------
    renderContractHTML: function (app, options = {}) {
      const isDraft = options.isDraft !== undefined ? options.isDraft : (app.status !== 'APPROVED');
      const copyType = options.copyType || 'SINGLE'; // 'SINGLE', 'GAP', 'EUL'
      const tpl = this.getTemplateData(app, isDraft, copyType);
      const fallbackSeal = 'data:image/svg+xml;utf8,<svg xmlns="http://www.w3.org/2000/svg" width="100" height="100"><rect x="4" y="4" width="92" height="92" fill="none" stroke="%23d32f2f" stroke-width="6"/><text x="50" y="32" font-size="16" font-weight="bold" fill="%23d32f2f" text-anchor="middle" font-family="sans-serif">대구광역</text><text x="50" y="52" font-size="16" font-weight="bold" fill="%23d32f2f" text-anchor="middle" font-family="sans-serif">시보건환</text><text x="50" y="72" font-size="16" font-weight="bold" fill="%23d32f2f" text-anchor="middle" font-family="sans-serif">경연구원</text><text x="50" y="90" font-size="15" font-weight="bold" fill="%23d32f2f" text-anchor="middle" font-family="sans-serif">장인</text></svg>';
      const directorSealSrc = adminConfig.institutionSealData || './assets/default_seal.png';
      const applicantSealSrc = app.sealImage || '';

      // 디지털 간인 클래스
      let ganinHTML = '';
      if (copyType === 'GAP') {
        ganinHTML = `
          <div class="ganin-stamp-right" title="디지털 간인 (갑)">
            <div class="ganin-half-circle right-half">
              <span>간인(갑)</span>
            </div>
          </div>
        `;
      } else if (copyType === 'EUL') {
        ganinHTML = `
          <div class="ganin-stamp-left" title="디지털 간인 (을)">
            <div class="ganin-half-circle left-half">
              <span>간인(을)</span>
            </div>
          </div>
        `;
      }

      const watermarkHTML = isDraft ? `
        <div class="watermark-draft">
          가 본<br><span style="font-size:24px; font-weight:normal;">(사전 심사용)</span>
        </div>
      ` : '';

      return `
        <div class="contract-paper official-doc" id="contractDoc" style="position:relative; background:#ffffff; padding:45px 50px; font-family:'Malgun Gothic', 'Batang', serif; color:#111827; line-height:1.7; border:1px solid #d1d5db; box-shadow:0 2px 8px rgba(0,0,0,0.06); max-width:800px; margin:0 auto;">
          ${watermarkHTML}
          ${ganinHTML}

          <!-- 상단 문서 정보 & 일련번호 -->
          <div style="display:flex; justify-content:space-between; align-items:flex-end; border-bottom:2px solid #000; padding-bottom:8px; margin-bottom:24px; font-family:sans-serif; font-size:12px;">
            <div>
              <span style="font-weight:bold; color:#154687;">[대구광역시 보건환경연구원]</span> 약품화학과
            </div>
            <div style="text-align:right;">
              <div><strong>문서 일련번호 :</strong> <span style="color:#d32f2f; font-family:monospace; font-weight:bold;">${tpl.serialNumber}</span></div>
              <div style="color:#6b7280; font-size:11px;">구분 : ${tpl.copyLabel}</div>
            </div>
          </div>

          <!-- 계약서 대제목 -->
          <h2 style="text-align:center; font-size:22px; font-weight:900; letter-spacing:2px; margin-bottom:24px; color:#111;">
            ${tpl.title}
          </h2>

          <!-- 전문 -->
          <div style="margin-bottom:18px; text-align:justify; font-size:14px;">
            <strong>대구광역시보건환경연구원</strong>(이하 "갑"이라 한다)과 위탁의뢰자 <strong>${app.companyName || '(상호명)'}</strong>(이하 "을"이라 한다)은 
            ${tpl.lawName} 규정에 따라 다음과 같이 위탁 시험·검사 계약을 체결한다.
          </div>

          <!-- 제1조 목적 -->
          <div style="margin-bottom:12px; font-size:13.5px;">
            <div style="font-weight:bold;">제1조 (목적)</div>
            <div style="text-indent:10px; color:#374151;">
              본 계약은 "을"이 제조 또는 수입하는 ${tpl.typeKor}에 대한 자가품질검사를 "갑"에게 위탁하고, "갑"이 이를 수탁·실시함에 있어 필요한 제반 사항과 권리·의무를 정함을 목적으로 한다.
            </div>
          </div>

          <!-- 제2조 계약 기간 -->
          <div style="margin-bottom:12px; font-size:13.5px;">
            <div style="font-weight:bold;">제2조 (계약 기간)</div>
            <div style="text-indent:10px; color:#374151;">
              본 계약의 유효기간은 <strong>${tpl.contractPeriod}</strong>까지로 한다.
            </div>
          </div>

          <!-- 제3조 위수탁 시험검사 품목 및 수수료 -->
          <div style="margin-bottom:12px; font-size:13.5px;">
            <div style="font-weight:bold;">제3조 (검사 의뢰 및 수수료)</div>
            <div style="text-indent:10px; color:#374151;">
              1. "을"은 품질검사를 의뢰할 때 소정의 시험·검사의뢰서 및 검체에 필요한 시료를 "갑"에게 제출한다.<br>
              2. 수수료는 대구광역시 보건환경연구원 시험·검사등에 관한 조례 및 관계 법령에 규정된 수수료를 적용한다. (무료 위수탁 지원 사업의 경우 감면 규정 준용)
            </div>
          </div>

          <!-- 제4조 성적서 발급 및 비밀유지 -->
          <div style="margin-bottom:16px; font-size:13.5px;">
            <div style="font-weight:bold;">제4조 (성적서 발급 및 비밀유지)</div>
            <div style="text-indent:10px; color:#374151;">
              "갑"은 시험·검사가 완료된 후 지체 없이 성적서를 "을"에게 발급하며, 본 계약과 관련하여 취득한 "을"의 기업 정보 및 검사 결과에 대하여 외부에 누설하지 아니한다.
            </div>
          </div>

          <div style="text-align:center; font-weight:bold; margin:24px 0 16px 0; font-size:14px;">
            위 계약 체결을 증명하기 위하여 본 계약서 2통을 작성하고, "갑"과 "을"이 각각 서명(또는 날인)한 후 각 1통씩 보관한다.
          </div>

          <div style="text-align:center; font-weight:bold; margin-bottom:28px; font-size:15px; color:#1f2937;">
            ${this.getFormalKoreanDate(app.contractStartDate)}
          </div>

          <!-- 계약 당사자 서명/날인 영역 -->
          <div style="display:grid; grid-template-columns:1fr 1fr; gap:16px; border-top:1px solid #4b5563; padding-top:20px; font-size:13px; font-family:sans-serif;">
            
            <!-- [갑] 수탁자: 대구광역시보건환경연구원 -->
            <div style="border:1px solid #cbd5e1; padding:14px; background:#f8fafc; border-radius:4px; position:relative; min-height:165px;">
              <div style="font-weight:bold; color:#154687; margin-bottom:8px; font-size:14px;">[갑] 수탁기관</div>
              <div style="margin-bottom:4px;"><strong>기 관 명 :</strong> 대구광역시 보건환경연구원</div>
              <div style="margin-bottom:4px;"><strong>소 재 지 :</strong> 대구광역시 수성구 고모로 136</div>
              <div style="margin-bottom:4px;"><strong>담당부서 :</strong> 식의약연구부 약품화학과</div>
              <div style="margin-bottom:4px; margin-top:10px;">
                <strong>대구광역시보건환경연구원장</strong>
              </div>
              
              <!-- 연구원장 직인 날인 -->
              <img src="${directorSealSrc}" alt="보건환경연구원장인" 
                   style="position:absolute; right:12px; bottom:12px; width:72px; height:72px; object-fit:contain; opacity:0.95;" 
                   onerror="this.src='${fallbackSeal}'" />
            </div>

            <!-- [을] 위탁자: 신청 업체 -->
            <div style="border:1px solid #cbd5e1; padding:14px; background:#f8fafc; border-radius:4px; position:relative; min-height:165px;">
              <div style="font-weight:bold; color:#00877a; margin-bottom:8px; font-size:14px;">[을] 위탁사업자</div>
              <div style="margin-bottom:4px;"><strong>상 호 명 :</strong> ${app.companyName || '-'}</div>
              <div style="margin-bottom:4px;"><strong>사업자등록번호 :</strong> ${app.bizRegNumber || '-'}</div>
              <div style="margin-bottom:4px;"><strong>소 재 지 :</strong> ${app.fullAddress || '-'}</div>
              <div style="margin-bottom:4px; margin-top:10px;">
                <strong>대 표 자 :</strong> ${app.repName || '-'} (인)
              </div>

              <!-- 대표자 도장 날인 -->
              ${applicantSealSrc ? `
                <img src="${applicantSealSrc}" alt="대표자 도장" 
                     style="position:absolute; right:16px; bottom:12px; width:64px; height:64px; object-fit:contain; opacity:0.92;" />
              ` : `
                <div style="position:absolute; right:18px; bottom:18px; width:54px; height:54px; border:1px dashed #ef4444; border-radius:50%; display:flex; align-items:center; justify-content:center; color:#ef4444; font-size:11px;">
                  (인)
                </div>
              `}
            </div>

          </div>

          <!-- 하단 진위확인 각인 바코드/바 -->
          <div style="margin-top:28px; padding-top:10px; border-top:1px dashed #cbd5e1; display:flex; justify-content:space-between; align-items:center; font-size:11px; color:#6b7280; font-family:sans-serif;">
            <div>
              <span>★ 본 계약서는 대구광역시 보건환경연구원 전자계약 시스템에 의해 진위가 인증된 정규 전자문서입니다.</span>
            </div>
            <div style="text-align:right;">
              발급일시: ${new Date().toLocaleDateString('ko-KR')} | 진위번호: ${tpl.serialNumber}
            </div>
          </div>
        </div>
      `;
    },

    // -------------------------------------------------------------
    // 날짜 포맷 변환 (2026.10.16 -> 2026년 10월 16일)
    // -------------------------------------------------------------
    getFormalKoreanDate: function (dotDate) {
      if (!dotDate) return '2026년 10월 16일';
      const parts = dotDate.split('.');
      if (parts.length >= 3) {
        return `${parts[0].trim()}년 ${parseInt(parts[1], 10)}월 ${parseInt(parts[2], 10)}일`;
      }
      return dotDate;
    },

    // -------------------------------------------------------------
    // 복본(2부: 갑/을) 통합 인쇄 및 PDF 다운로드 실행
    // -------------------------------------------------------------
    exportContractPackage: function (app, isDualCopy = true) {
      const self = this;
      
      // 인쇄 창 생성 (프린트 to PDF 기능으로 원클릭 완벽 저장 지원)
      const printWin = window.open('', '_blank', 'width=900,height=950');
      if (!printWin) {
        alert('팝업 차단을 해제해주세요.');
        return;
      }

      let pagesHTML = '';
      if (isDualCopy && app.status === 'APPROVED') {
        // 1부: 갑 보관용
        pagesHTML += `
          <div class="print-page">
            ${self.renderContractHTML(app, { isDraft: false, copyType: 'GAP' })}
          </div>
          <div class="page-break" style="page-break-after: always; height: 1px;"></div>
          <!-- 2부: 을 보관용 -->
          <div class="print-page">
            ${self.renderContractHTML(app, { isDraft: false, copyType: 'EUL' })}
          </div>
        `;
      } else {
        pagesHTML += `
          <div class="print-page">
            ${self.renderContractHTML(app, { isDraft: (app.status !== 'APPROVED'), copyType: 'SINGLE' })}
          </div>
        `;
      }

      const styles = `
        <style>
          @page { size: A4 portrait; margin: 15mm 12mm; }
          body { margin: 0; padding: 0; background: #fff; font-family: 'Malgun Gothic', 'Batang', serif; }
          .print-page { margin-bottom: 20px; position: relative; }
          .contract-paper { border: none !important; box-shadow: none !important; }
          @media print {
            .page-break { page-break-after: always !important; }
            .no-print { display: none !important; }
          }
          /* 디지털 간인 스타일 */
          .ganin-stamp-right {
            position: absolute;
            top: 50%;
            right: -25px;
            transform: translateY(-50%);
            width: 50px;
            height: 100px;
            pointer-events: none;
          }
          .ganin-stamp-left {
            position: absolute;
            top: 50%;
            left: -25px;
            transform: translateY(-50%);
            width: 50px;
            height: 100px;
            pointer-events: none;
          }
          .ganin-half-circle {
            width: 50px;
            height: 100px;
            border: 3px solid #d32f2f;
            display: flex;
            align-items: center;
            justify-content: center;
            font-size: 11px;
            color: #d32f2f;
            font-weight: bold;
            background: rgba(211, 47, 47, 0.05);
          }
          .right-half {
            border-top-left-radius: 50px;
            border-bottom-left-radius: 50px;
            border-right: none;
          }
          .left-half {
            border-top-right-radius: 50px;
            border-bottom-right-radius: 50px;
            border-left: none;
          }
          .watermark-draft {
            position: absolute;
            top: 40%;
            left: 50%;
            transform: translate(-50%, -50%) rotate(-30deg);
            font-size: 64px;
            color: rgba(220, 38, 38, 0.12);
            font-weight: 900;
            border: 5px dashed rgba(220, 38, 38, 0.18);
            padding: 10px 30px;
            pointer-events: none;
            z-index: 10;
            text-align: center;
          }
        </style>
      `;

      printWin.document.write(`
        <!DOCTYPE html>
        <html lang="ko">
        <head>
          <meta charset="UTF-8">
          <title>${app.companyName || '대구보건환경연구원'}_위수탁계약서_${app.serialNumber || '가본'}</title>
          ${styles}
        </head>
        <body>
          <div class="no-print" style="background:#154687; color:#fff; padding:12px 20px; display:flex; justify-content:space-between; align-items:center;">
            <div>
              <strong>대구광역시 보건환경연구원 전자계약서</strong> [인쇄 미리보기 및 PDF 저장]
            </div>
            <div>
              <button onclick="window.print()" style="background:#ffbc00; color:#111; font-weight:bold; border:none; padding:8px 18px; border-radius:4px; cursor:pointer; margin-right:8px;">인쇄 / PDF로 저장하기</button>
              <button onclick="window.close()" style="background:#64748b; color:#fff; border:none; padding:8px 14px; border-radius:4px; cursor:pointer;">닫기</button>
            </div>
          </div>
          <div style="padding: 20px;">
            ${pagesHTML}
          </div>
        </body>
        </html>
      `);

      printWin.document.close();
      printWin.focus();

      // 인쇄 다이얼로그 호출
      setTimeout(() => {
        printWin.print();
      }, 500);

      // 감사 로그 기록
      if (window.DGHEStorage) {
        window.DGHEStorage.addAuditLog('CONTRACT_EXPORTED', `계약서 다운로드/인쇄 생성: ${app.companyName} (${app.serialNumber || '가본'})`, 'user');
      }
    }
  };

  window.DGHEPDFEngine = PDFEngine;
})(window);
