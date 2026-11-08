/**
 * 대구광역시 보건환경연구원 약품화학과 - 위수탁계약서 자동 생성 및 관리 시스템
 * PDF 생성 및 전자계약서 렌더링 엔진 (PDFEngine.js)
 * - 의약품(MED) / 화장품(COS) 2종 계약서 양식 개별 배경 및 다중 마커 렌더링
 * - 대표자/업소명 등 동일 항목 다중 배치 및 수기 직접 입력(customText) 완벽 지원
 * - 디지털 간인: 기관장 관인(상단)과 민원인 도장(하단)이 위·아래로 나란히 반쪽씩 날인
 * - 갑/을 명칭 대신 '수탁자'(연구원)와 '위탁자'(민원인) 표기 적용 및 민원인 위탁자 보관용 1회 인쇄 지원
 */

(function (window) {
  'use strict';

  const FALLBACK_DIRECTOR_SEAL = 'data:image/svg+xml;utf8,<svg xmlns="http://www.w3.org/2000/svg" width="100" height="100"><rect x="4" y="4" width="92" height="92" fill="none" stroke="%23d32f2f" stroke-width="6"/><text x="50" y="32" font-size="16" font-weight="bold" fill="%23d32f2f" text-anchor="middle" font-family="sans-serif">대구광역</text><text x="50" y="52" font-size="16" font-weight="bold" fill="%23d32f2f" text-anchor="middle" font-family="sans-serif">시보건환</text><text x="50" y="72" font-size="16" font-weight="bold" fill="%23d32f2f" text-anchor="middle" font-family="sans-serif">경연구원</text><text x="50" y="90" font-size="15" font-weight="bold" fill="%23d32f2f" text-anchor="middle" font-family="sans-serif">장인</text></svg>';

  const FALLBACK_APPLICANT_SEAL = 'data:image/svg+xml;utf8,<svg xmlns="http://www.w3.org/2000/svg" width="80" height="80"><circle cx="40" cy="40" r="36" fill="none" stroke="%23dc2626" stroke-width="4"/><text x="40" y="35" font-size="14" font-weight="bold" fill="%23dc2626" text-anchor="middle" font-family="sans-serif">대표자</text><text x="40" y="55" font-size="13" font-weight="bold" fill="%23dc2626" text-anchor="middle" font-family="sans-serif">인(印)</text></svg>';

  const PDFEngine = {
    getFallbackDirectorSeal: function () {
      return FALLBACK_DIRECTOR_SEAL;
    },

    getFallbackApplicantSeal: function () {
      return FALLBACK_APPLICANT_SEAL;
    },

    // -------------------------------------------------------------
    // 계약서 텍스트 양식 템플릿 메타데이터 정의 (의약품 MED / 화장품 COS 구분)
    // 갑·을 명칭을 사용하지 않고 '수탁자'와 '위탁자'로 표기
    // -------------------------------------------------------------
    getTemplateData: function (app, isDraft, copyType) {
      const isMed = (app && app.contractType) ? (app.contractType !== 'COS') : true;
      const typeKor = isMed ? '의약품' : '화장품';
      const lawName = isMed
        ? '「약사법」 제31조 및 같은 법 시행규칙'
        : '「화장품법」 제5조 및 같은 법 시행규칙';
      const title = `${typeKor} 제조(품질)관리 위탁 시험·검사 계약서`;

      const copyLabel = copyType === 'GAP'
        ? '수탁자 보관용 (대구광역시보건환경연구원)'
        : (copyType === 'EUL' ? '위탁자 보관용 (위탁사업자)' : '[확인용 가본]');

      const startStr = (app && app.contractStartDate) ? app.contractStartDate : '2026.11.08';
      const endStr = (app && app.contractEndDate) ? app.contractEndDate : '2027.11.07';

      return {
        contractType: isMed ? 'MED' : 'COS',
        title: title,
        typeKor: typeKor,
        lawName: lawName,
        copyLabel: copyLabel,
        isDraft: !!isDraft,
        serialNumber: (app && app.serialNumber) || (isDraft ? `DGHE-DRAFT-${isMed ? 'MED' : 'COS'}-TEMP` : `DGHE-${isMed ? 'MED' : 'COS'}-2026-0001`),
        contractPeriod: (app && app.contractPeriod) ? app.contractPeriod : `${startStr} ~ ${endStr} (1년간)`,
        formalDate: this.getFormalKoreanDate(startStr)
      };
    },

    // -------------------------------------------------------------
    // 기본 내장 표준 계약서 양식 배경 레이어 (700px x 960px A4 규격)
    // 갑/을 명칭 대신 수탁자/위탁자 명칭 사용
    // -------------------------------------------------------------
    renderStandardBackgroundHTML: function (tplOrType) {
      const tpl = (typeof tplOrType === 'string')
        ? this.getTemplateData({ contractType: tplOrType }, true, 'SINGLE')
        : (tplOrType || this.getTemplateData({ contractType: 'MED' }, true, 'SINGLE'));

      const accentHeaderColor = tpl.contractType === 'COS' ? '#0f766e' : '#154687';

      return `
        <div style="width:700px; height:960px; padding:38px 42px; box-sizing:border-box; font-family:'Malgun Gothic', 'Batang', serif; color:#111827; line-height:1.65; background:#ffffff; position:relative; user-select:none;">
          <!-- 상단 문서 헤더 -->
          <div style="display:flex; justify-content:space-between; align-items:flex-end; border-bottom:2px solid #111827; padding-bottom:8px; margin-bottom:20px; font-family:sans-serif; font-size:12px;">
            <div>
              <span style="font-weight:bold; color:${accentHeaderColor};">[대구광역시 보건환경연구원]</span> 식의약연구부 약품화학과 (${tpl.typeKor} 위수탁)
            </div>
            <div style="text-align:right;">
              <div><strong>문서 일련번호 :</strong> <span style="color:#d32f2f; font-family:monospace; font-weight:bold;">${tpl.serialNumber}</span></div>
              <div style="color:#6b7280; font-size:11px;">구분 : ${tpl.copyLabel}</div>
            </div>
          </div>

          <!-- 계약서 대제목 -->
          <h2 style="text-align:center; font-size:21px; font-weight:900; letter-spacing:1.5px; margin:14px 0 22px 0; color:#111;">
            ${tpl.title}
          </h2>

          <!-- 전문 (상단 업소명 #2 배치 영역: X=345, Y=150 부근) -->
          <div style="margin-bottom:16px; text-align:justify; font-size:13.5px; color:#1f2937; line-height:1.8;">
            <strong>대구광역시보건환경연구원</strong>(이하 "수탁자"라 한다)과 위탁의뢰자
            <span style="display:inline-block; min-width:165px; border-bottom:1px dotted #94a3b8; height:20px; vertical-align:bottom;"></span>(이하 "위탁자"라 한다)은
            ${tpl.lawName} 규정에 따라 다음과 같이 ${tpl.typeKor} 위탁 시험·검사 계약을 체결한다.
          </div>

          <!-- 제1조 목적 -->
          <div style="margin-bottom:14px; font-size:13px;">
            <div style="font-weight:bold; color:#111827;">제1조 (목적)</div>
            <div style="text-indent:8px; color:#374151;">
              본 계약은 "위탁자"가 제조 또는 수입·판매하는 ${tpl.typeKor}에 대한 품질검사를 "수탁자"에게 위탁하고, "수탁자"가 이를 수탁·실시함에 있어 필요한 제반 사항과 권리·의무를 정함을 목적으로 한다.
            </div>
          </div>

          <!-- 제2조 계약 기간 (좌표 맵핑 영역: Y=318 부근) -->
          <div style="margin-bottom:14px; font-size:13px;">
            <div style="font-weight:bold; color:#111827;">제2조 (계약 기간)</div>
            <div style="text-indent:8px; color:#374151; min-height:26px; display:flex; align-items:center;">
              <span>본 계약의 유효기간은&nbsp;</span>
              <span style="display:inline-block; min-width:255px; border-bottom:1px dotted #94a3b8; height:22px;"></span>
              <span>&nbsp;까지로 한다.</span>
            </div>
          </div>

          <!-- 제3조 검사 의뢰 및 수수료 -->
          <div style="margin-bottom:14px; font-size:13px;">
            <div style="font-weight:bold; color:#111827;">제3조 (검사 의뢰 및 수수료)</div>
            <div style="text-indent:8px; color:#374151;">
              1. "위탁자"는 품질검사를 의뢰할 때 소정의 시험·검사의뢰서 및 검체에 필요한 시료를 "수탁자"에게 제출한다.<br>
              2. 수수료는 대구광역시 보건환경연구원 시험·검사등에 관한 조례 및 관계 법령에 규정된 수수료를 적용한다. (무료 위수탁 지원 사업의 경우 감면 규정 준용)
            </div>
          </div>

          <!-- 제4조 성적서 발급 및 비밀유지 -->
          <div style="margin-bottom:18px; font-size:13px;">
            <div style="font-weight:bold; color:#111827;">제4조 (성적서 발급 및 비밀유지)</div>
            <div style="text-indent:8px; color:#374151;">
              "수탁자"는 시험·검사가 완료된 후 지체 없이 성적서를 "위탁자"에게 발급하며, 본 계약과 관련하여 취득한 "위탁자"의 기업 정보 및 검사 결과에 대하여 외부에 누설하지 아니한다.
            </div>
          </div>

          <div style="text-align:center; font-weight:bold; margin:20px 0 14px 0; font-size:13.5px; color:#111827;">
            위 계약 체결을 증명하기 위하여 본 계약서 2통을 작성하고, "수탁자"와 "위탁자"가 각각 서명(또는 날인)한 후 각 1통씩 보관한다.
          </div>

          <!-- 계약 체결일자 영역 (좌표 맵핑 영역: Y=582 부근) -->
          <div style="height:32px; margin-bottom:18px;"></div>

          <!-- 계약 당사자 서명/날인 테이블 영역 (Y=620 ~ 845) -->
          <div style="display:grid; grid-template-columns:1fr 1fr; gap:16px; border-top:1.5px solid #334155; padding-top:16px; font-size:12.5px; font-family:sans-serif;">
            
            <!-- 수탁자(보건환경연구원) 박스 -->
            <div style="border:1px solid #cbd5e1; padding:14px 16px; background:#f8fafc; border-radius:4px; position:relative; height:210px;">
              <div style="font-weight:bold; color:${accentHeaderColor}; margin-bottom:10px; font-size:13.5px; border-bottom:1px solid #e2e8f0; padding-bottom:4px;">
                수탁자 (시험·검사 수탁기관)
              </div>
              <div style="margin-bottom:6px;"><strong>기 관 명 :</strong> 대구광역시 보건환경연구원</div>
              <div style="margin-bottom:6px;"><strong>소 재 지 :</strong> 대구광역시 수성구 고모로 136</div>
              <div style="margin-bottom:6px;"><strong>담당부서 :</strong> 식의약연구부 약품화학과</div>
              <div style="margin-top:26px; font-size:13.5px;">
                <strong>대구광역시보건환경연구원장</strong> <span style="color:#94a3b8; font-size:11px; margin-left:6px;">(관인)</span>
              </div>
            </div>

            <!-- 위탁자(민원인 사업자) 박스 -->
            <div style="border:1px solid #cbd5e1; padding:14px 16px; background:#f8fafc; border-radius:4px; position:relative; height:210px;">
              <div style="font-weight:bold; color:#00877a; margin-bottom:10px; font-size:13.5px; border-bottom:1px solid #e2e8f0; padding-bottom:4px;">
                위탁자 (위탁의뢰 사업자)
              </div>
              <div style="height:28px; display:flex; align-items:center;"><strong style="width:92px; display:inline-block; color:#334155;">상 호 명 :</strong></div>
              <div style="height:28px; display:flex; align-items:center;"><strong style="width:92px; display:inline-block; color:#334155;">사업자번호 :</strong></div>
              <div style="height:28px; display:flex; align-items:center;"><strong style="width:92px; display:inline-block; color:#334155;">소 재 지 :</strong></div>
              <div style="height:28px; display:flex; align-items:center;"><strong style="width:92px; display:inline-block; color:#334155;">연 락 처 :</strong></div>
              <div style="height:32px; display:flex; align-items:center; margin-top:2px;">
                <strong style="width:92px; display:inline-block; color:#334155;">대 표 자 :</strong>
                <span style="margin-left:auto; color:#94a3b8; font-size:11px; padding-right:8px;">(인)</span>
              </div>
            </div>

          </div>

          <!-- 하단 진위확인 각인 바 -->
          <div style="position:absolute; left:42px; right:42px; bottom:24px; padding-top:8px; border-top:1px dashed #cbd5e1; display:flex; justify-content:space-between; align-items:center; font-size:10.5px; color:#6b7280; font-family:sans-serif;">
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
    // ★ 상·하 2단 병렬 디지털 간인 생성 (위: 수탁자 관인 반쪽 / 아래: 위탁자 도장 반쪽)
    // 수탁자(GAP) 보관용은 우측 가장자리에 좌반부가 찍히고, 위탁자(EUL) 보관용은 좌측 가장자리에 우반부가 찍힘
    // -------------------------------------------------------------
    renderDualStackedGaninHTML: function (copyType, directorSealSrc, applicantSealSrc, ganinConfig) {
      if (copyType !== 'GAP' && copyType !== 'EUL') return '';
      if (ganinConfig && ganinConfig.enabled === false) return '';

      const stampSize = (ganinConfig && Number(ganinConfig.size)) ? Number(ganinConfig.size) : 62;
      const halfWidth = Math.round(stampSize / 2);
      const topPos = (ganinConfig && Number(ganinConfig.y)) ? Number(ganinConfig.y) : 410;
      const dSrc = directorSealSrc || FALLBACK_DIRECTOR_SEAL;
      const aSrc = applicantSealSrc || FALLBACK_APPLICANT_SEAL;

      if (copyType === 'GAP') {
        // 수탁자 보관용: 우측 가장자리에 수탁자 관인(위)과 위탁자 도장(아래)의 왼쪽 절반이 나란히 찍힘
        return `
          <div class="dual-ganin-container ganin-right" title="디지털 간인 (상: 수탁자 관인 / 하: 위탁자 도장)"
               style="position:absolute; right:0px; top:${topPos}px; width:${halfWidth}px; display:flex; flex-direction:column; align-items:flex-end; gap:10px; z-index:30; pointer-events:none;">
            <!-- 상단: 수탁자(기관장) 관인 반쪽(좌반부) -->
            <div style="width:${halfWidth}px; height:${stampSize}px; overflow:hidden; position:relative; border-left:1px dashed rgba(220,38,38,0.25);">
              <img src="${dSrc}" alt="수탁자 관인 간인"
                   style="position:absolute; left:0; top:0; width:${stampSize}px; height:${stampSize}px; max-width:none; object-fit:contain; opacity:0.92;"
                   onerror="this.src='${FALLBACK_DIRECTOR_SEAL}'" />
            </div>
            <!-- 하단: 위탁자(민원인) 도장 반쪽(좌반부) -->
            <div style="width:${halfWidth}px; height:${stampSize}px; overflow:hidden; position:relative; border-left:1px dashed rgba(220,38,38,0.25);">
              <img src="${aSrc}" alt="위탁자 도장 간인"
                   style="position:absolute; left:0; top:0; width:${stampSize}px; height:${stampSize}px; max-width:none; object-fit:contain; opacity:0.92;"
                   onerror="this.src='${FALLBACK_APPLICANT_SEAL}'" />
            </div>
          </div>
        `;
      } else {
        // 위탁자 보관용: 좌측 가장자리에 수탁자 관인(위)과 위탁자 도장(아래)의 오른쪽 절반이 나란히 찍힘
        return `
          <div class="dual-ganin-container ganin-left" title="디지털 간인 (상: 수탁자 관인 / 하: 위탁자 도장)"
               style="position:absolute; left:0px; top:${topPos}px; width:${halfWidth}px; display:flex; flex-direction:column; align-items:flex-start; gap:10px; z-index:30; pointer-events:none;">
            <!-- 상단: 수탁자(기관장) 관인 반쪽(우반부) -->
            <div style="width:${halfWidth}px; height:${stampSize}px; overflow:hidden; position:relative; border-right:1px dashed rgba(220,38,38,0.25);">
              <img src="${dSrc}" alt="수탁자 관인 간인"
                   style="position:absolute; left:-${halfWidth}px; top:0; width:${stampSize}px; height:${stampSize}px; max-width:none; object-fit:contain; opacity:0.92;"
                   onerror="this.src='${FALLBACK_DIRECTOR_SEAL}'" />
            </div>
            <!-- 하단: 위탁자(민원인) 도장 반쪽(우반부) -->
            <div style="width:${halfWidth}px; height:${stampSize}px; overflow:hidden; position:relative; border-right:1px dashed rgba(220,38,38,0.25);">
              <img src="${aSrc}" alt="위탁자 도장 간인"
                   style="position:absolute; left:-${halfWidth}px; top:0; width:${stampSize}px; height:${stampSize}px; max-width:none; object-fit:contain; opacity:0.92;"
                   onerror="this.src='${FALLBACK_APPLICANT_SEAL}'" />
            </div>
          </div>
        `;
      }
    },

    // -------------------------------------------------------------
    // 민원인 신청 객체(app)로부터 특정 fieldKey의 실제 출력 문자열 반환
    // -------------------------------------------------------------
    resolveFieldTextValue: function (item, app, tpl) {
      if (!item) return '';
      if (item.fieldKey === 'customText') {
        return item.customValue || '';
      }

      const phoneCombined = (app && (app.phoneMobile || app.phoneOffice))
        ? `${app.phoneMobile || ''}${app.phoneOffice ? ' (' + app.phoneOffice + ')' : ''}`.trim()
        : '-';

      const map = {
        companyName: (app && app.companyName) ? app.companyName : '-',
        repName: (app && app.repName) ? app.repName : '-',
        bizRegNumber: (app && app.bizRegNumber) ? app.bizRegNumber : '-',
        fullAddress: (app && app.fullAddress) ? app.fullAddress : '-',
        baseAddress: (app && app.baseAddress) ? app.baseAddress : '-',
        detailAddress: (app && app.detailAddress) ? `${app.detailAddress} ${app.buildingFloor || ''}`.trim() : '-',
        phoneNumber: phoneCombined,
        phoneMobile: (app && app.phoneMobile) ? app.phoneMobile : '-',
        phoneOffice: (app && app.phoneOffice) ? app.phoneOffice : '-',
        contractPeriod: tpl.contractPeriod,
        contractDate: tpl.formalDate,
        serialNumber: tpl.serialNumber
      };

      return map[item.fieldKey] !== undefined ? map[item.fieldKey] : (item.customValue || '');
    },

    // -------------------------------------------------------------
    // HTML 형태의 계약서 본문 DOM 생성
    // -------------------------------------------------------------
    renderContractHTML: function (app, options = {}) {
      const isDraft = options.isDraft !== undefined ? options.isDraft : (app.status !== 'APPROVED');
      const copyType = options.copyType || 'SINGLE'; // 'SINGLE', 'GAP' (수탁자 보관용), 'EUL' (위탁자 보관용)
      const adminConfig = options.adminConfigOverride || (window.DGHEStorage ? window.DGHEStorage.getAdminConfig() : {});
      const contractType = (app && app.contractType === 'COS') ? 'COS' : 'MED';

      const tplConfig = (adminConfig.templates && adminConfig.templates[contractType])
        ? adminConfig.templates[contractType]
        : (window.DGHEStorage ? window.DGHEStorage.getDefaultTemplateConfig(contractType) : { mappingItems: [] });

      const mappingItems = Array.isArray(tplConfig.mappingItems) ? tplConfig.mappingItems : [];
      const tpl = this.getTemplateData(app, isDraft, copyType);

      const directorSealSrc = adminConfig.institutionSealData || './assets/default_seal.png';
      const applicantSealSrc = (app && app.sealImage) ? app.sealImage : '';

      // 1) 상·하 병렬 디지털 간인 (수탁자 관인 + 위탁자 도장 위·아래 나란히)
      const ganinHTML = this.renderDualStackedGaninHTML(
        copyType,
        directorSealSrc,
        applicantSealSrc,
        tplConfig.ganinConfig
      );

      // 2) 가본 워터마크
      const watermarkHTML = isDraft ? `
        <div class="watermark-draft" style="z-index:25;">
          가 본<br><span style="font-size:24px; font-weight:normal;">(사전 심사용)</span>
        </div>
      ` : '';

      // 3) 배경 레이어 (업로드된 PDF 고화질 이미지 / 그림파일 / 기본 내장 양식)
      const hasCustomBg = !!(tplConfig.baseTemplateImageData && String(tplConfig.baseTemplateImageData).startsWith('data:image/'));
      let backgroundLayerHTML = '';

      if (hasCustomBg) {
        backgroundLayerHTML = `
          <img src="${tplConfig.baseTemplateImageData}" alt="업로드된 계약서 베이스 양식"
               style="position:absolute; inset:0; width:700px; height:960px; object-fit:fill; pointer-events:none; z-index:1;" />
          <!-- 업로드 양식 상단 진위 일련번호 오버레이 -->
          <div style="position:absolute; top:10px; left:24px; right:24px; display:flex; justify-content:space-between; align-items:center; font-family:sans-serif; font-size:11px; color:#334155; z-index:15; background:rgba(255,255,255,0.82); padding:3px 8px; border-radius:3px;">
            <span><strong style="color:#154687;">[대구광역시 보건환경연구원]</strong> ${tpl.copyLabel}</span>
            <span><strong>문서 일련번호:</strong> <strong style="color:#d32f2f; font-family:monospace;">${tpl.serialNumber}</strong></span>
          </div>
          <!-- 업로드 양식 하단 진위확인 각인 바 -->
          <div style="position:absolute; bottom:10px; left:24px; right:24px; display:flex; justify-content:space-between; align-items:center; font-family:sans-serif; font-size:10px; color:#475569; z-index:15; background:rgba(255,255,255,0.85); padding:3px 8px; border-top:1px dashed #cbd5e1;">
            <span>★ 본 계약서는 대구광역시 보건환경연구원 전자계약 시스템에 의해 진위가 인증된 정규 전자문서입니다.</span>
            <span>발급일: ${new Date().toLocaleDateString('ko-KR')} | ${tpl.serialNumber}</span>
          </div>
        `;
      } else {
        backgroundLayerHTML = `
          <div style="position:absolute; inset:0; width:700px; height:960px; z-index:1; pointer-events:none;">
            ${this.renderStandardBackgroundHTML(tpl)}
          </div>
        `;
      }

      // 4) 다중 마커 항목 렌더링
      let mappedFieldsHTML = '';
      mappingItems.forEach(item => {
        if (!item || item.enabled === false) return;
        const x = Number(item.x) || 0;
        const y = Number(item.y) || 0;
        const w = Number(item.w) || (item.type === 'seal' ? 68 : 180);
        const h = Number(item.h) || (item.type === 'seal' ? w : 26);
        const fontSize = Number(item.fontSize) || 13;

        if (item.fieldKey === 'directorSeal') {
          mappedFieldsHTML += `
            <img src="${directorSealSrc}" alt="보건환경연구원장 관인"
                 style="position:absolute; left:${x}px; top:${y}px; width:${w}px; height:${h}px; object-fit:contain; opacity:0.95; z-index:12; pointer-events:none;"
                 onerror="this.src='${FALLBACK_DIRECTOR_SEAL}'" />
          `;
        } else if (item.fieldKey === 'applicantSeal') {
          if (applicantSealSrc) {
            mappedFieldsHTML += `
              <img src="${applicantSealSrc}" alt="위탁자 대표자 도장"
                   style="position:absolute; left:${x}px; top:${y}px; width:${w}px; height:${h}px; object-fit:contain; opacity:0.92; z-index:12; pointer-events:none;" />
            `;
          } else {
            mappedFieldsHTML += `
              <div style="position:absolute; left:${x}px; top:${y}px; width:${w}px; height:${h}px; border:1.5px dashed #ef4444; border-radius:50%; display:flex; align-items:center; justify-content:center; color:#ef4444; font-size:11px; font-weight:bold; z-index:12; background:rgba(254,242,242,0.5);">
                (도장 날인)
              </div>
            `;
          }
        } else {
          const textVal = this.resolveFieldTextValue(item, app, tpl);
          mappedFieldsHTML += `
            <div class="mapped-field-item" data-id="${item.id}" data-field="${item.fieldKey}"
                 style="position:absolute; left:${x}px; top:${y}px; width:${w}px; min-height:${h}px; font-size:${fontSize}px; font-weight:700; color:#111827; font-family:'Malgun Gothic', sans-serif; line-height:1.25; word-break:keep-all; overflow-wrap:break-word; display:flex; align-items:center; z-index:10;">
              ${this.escapeHtml(textVal)}
            </div>
          `;
        }
      });

      return `
        <div class="contract-paper official-doc" id="contractDoc"
             style="position:relative; width:700px; height:960px; background:#ffffff; border:1px solid #d1d5db; box-shadow:0 2px 10px rgba(0,0,0,0.08); margin:0 auto; overflow:hidden; box-sizing:border-box;">
          ${backgroundLayerHTML}
          ${mappedFieldsHTML}
          ${watermarkHTML}
          ${ganinHTML}
        </div>
      `;
    },

    escapeHtml: function (str) {
      if (!str) return '';
      return String(str)
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;');
    },

    getFormalKoreanDate: function (dotDate) {
      if (!dotDate) {
        const now = new Date();
        return `${now.getFullYear()}년 ${now.getMonth() + 1}월 ${now.getDate()}일`;
      }
      const parts = String(dotDate).split(/[.\-/]/);
      if (parts.length >= 3) {
        return `${parts[0].trim()}년 ${parseInt(parts[1], 10)}월 ${parseInt(parts[2], 10)}일`;
      }
      return dotDate;
    },

    // -------------------------------------------------------------
    // 인쇄 및 PDF 다운로드 실행
    // - 민원인 발급 시(options.civilianOnlyEul = true): 위탁자 보관용(EUL) 1부만 출력 및 1회 인쇄 제한 적용
    // - 관리자 출력 시: 수탁자 보관용(GAP) + 위탁자 보관용(EUL) 2부 복본 출력
    // -------------------------------------------------------------
    exportContractPackage: function (app, isDualCopy = true, adminConfigOverride = null, options = {}) {
      const self = this;
      const isCivilianOnlyEul = !!(options && options.civilianOnlyEul);

      const printWin = window.open('', '_blank', 'width=900,height=980');
      if (!printWin) {
        alert('팝업 차단을 해제해주세요.');
        return false;
      }

      let pagesHTML = '';
      if (isCivilianOnlyEul) {
        // ★ 민원인 다운로드: 오직 위탁자 보관용(기존 [을]지) 1부만 렌더링
        pagesHTML = `
          <div class="print-page">
            ${self.renderContractHTML(app, { isDraft: false, copyType: 'EUL', adminConfigOverride: adminConfigOverride })}
          </div>
        `;
      } else if (isDualCopy && app.status === 'APPROVED') {
        pagesHTML = `
          <div class="print-page">
            ${self.renderContractHTML(app, { isDraft: false, copyType: 'GAP', adminConfigOverride: adminConfigOverride })}
          </div>
          <div class="page-break" style="page-break-after: always; height: 1px;"></div>
          <div class="print-page">
            ${self.renderContractHTML(app, { isDraft: false, copyType: 'EUL', adminConfigOverride: adminConfigOverride })}
          </div>
        `;
      } else {
        pagesHTML = `
          <div class="print-page">
            ${self.renderContractHTML(app, { isDraft: (app.status !== 'APPROVED'), copyType: 'SINGLE', adminConfigOverride: adminConfigOverride })}
          </div>
        `;
      }

      const styles = `
        <style>
          @page { size: A4 portrait; margin: 10mm; }
          body { margin: 0; padding: 0; background: #e2e8f0; font-family: 'Malgun Gothic', 'Batang', serif; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
          .print-page { margin: 20px auto; position: relative; width: 700px; }
          .contract-paper { border: none !important; box-shadow: 0 4px 16px rgba(0,0,0,0.12) !important; }
          @media print {
            body { background: #ffffff !important; }
            .print-page { margin: 0 auto !important; }
            .contract-paper { box-shadow: none !important; }
            .page-break { page-break-after: always !important; }
            .no-print { display: none !important; }
            body.print-exhausted .print-page { display: none !important; }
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

      const headerSubText = isCivilianOnlyEul
        ? '[위탁자 보관용 최종본 · 1회 인쇄/다운로드 전용]'
        : '[수탁자·위탁자 보관용 인쇄 미리보기 및 PDF 저장]';

      const oneTimeNoticeBar = isCivilianOnlyEul ? `
        <div class="no-print" style="background:#fef2f2; border-bottom:1px solid #fecaca; color:#991b1b; padding:10px 20px; font-size:13px; text-align:center; font-weight:bold;">
          ⚠️ [1회 인쇄 안내] 본 최종 위수탁계약서(위탁자 보관용)는 보안상 1회만 인쇄(또는 PDF 저장)하실 수 있으며, 창을 닫거나 인쇄 완료 후에는 재다운로드가 불가합니다.
        </div>
      ` : '';

      const printScript = isCivilianOnlyEul ? `
        <script>
          var hasPrintedOnce = false;
          function triggerOneTimePrint() {
            if (hasPrintedOnce) {
              alert('본 계약서는 1회만 인쇄(다운로드)할 수 있습니다. 이미 1회 인쇄가 실행되었습니다.');
              return;
            }
            hasPrintedOnce = true;
            var btn = document.getElementById('btnWinPrint');
            if (btn) {
              btn.disabled = true;
              btn.style.background = '#94a3b8';
              btn.style.color = '#ffffff';
              btn.style.cursor = 'not-allowed';
              btn.textContent = '✓ 1회 인쇄/다운로드 완료됨';
            }
            window.print();
            document.body.classList.add('print-exhausted');
          }
          window.addEventListener('keydown', function(e) {
            if ((e.ctrlKey || e.metaKey) && (e.key === 'p' || e.key === 'P')) {
              e.preventDefault();
              triggerOneTimePrint();
            }
          });
          window.onload = function() {
            setTimeout(function() {
              triggerOneTimePrint();
            }, 500);
          };
        <\/script>
      ` : `
        <script>
          window.onload = function() {
            setTimeout(function() {
              window.print();
            }, 500);
          };
        <\/script>
      `;

      printWin.document.write(`
        <!DOCTYPE html>
        <html lang="ko">
        <head>
          <meta charset="UTF-8">
          <title>${app.companyName || '대구보건환경연구원'}_위수탁계약서_${isCivilianOnlyEul ? '위탁자보관용_' : ''}${app.serialNumber || '가본'}</title>
          ${styles}
        </head>
        <body>
          <div class="no-print" style="background:#154687; color:#fff; padding:12px 20px; display:flex; justify-content:space-between; align-items:center; position:sticky; top:0; z-index:100;">
            <div>
              <strong>대구광역시 보건환경연구원 전자계약서</strong> ${headerSubText}
            </div>
            <div>
              <button id="btnWinPrint" onclick="${isCivilianOnlyEul ? 'triggerOneTimePrint()' : 'window.print()'}" style="background:#ffbc00; color:#111; font-weight:bold; border:none; padding:8px 18px; border-radius:4px; cursor:pointer; margin-right:8px;">
                🖨️ ${isCivilianOnlyEul ? '위탁자 보관용 인쇄 / PDF 저장 (1회 한정)' : '인쇄 / PDF로 저장하기'}
              </button>
              <button onclick="window.close()" style="background:#64748b; color:#fff; border:none; padding:8px 14px; border-radius:4px; cursor:pointer;">닫기</button>
            </div>
          </div>
          ${oneTimeNoticeBar}
          <div style="padding: 10px;">
            ${pagesHTML}
          </div>
          ${printScript}
        </body>
        </html>
      `);

      printWin.document.close();
      printWin.focus();

      if (window.DGHEStorage) {
        window.DGHEStorage.addAuditLog(
          'CONTRACT_EXPORTED',
          `계약서 ${isCivilianOnlyEul ? '[위탁자 보관용 1회 한정]' : '[수탁자·위탁자 복본]'} 다운로드/인쇄 실행: ${app.companyName} (${app.serialNumber || '가본'})`,
          isCivilianOnlyEul ? (app.repName || 'user') : 'admin'
        );
      }
      return true;
    }
  };

  window.DGHEPDFEngine = PDFEngine;
})(window);
