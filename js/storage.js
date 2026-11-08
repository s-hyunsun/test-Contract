/**
 * 대구광역시 보건환경연구원 약품화학과 - 위수탁계약서 자동 생성 및 관리 시스템
 * 데이터 스토리지 및 영속성 관리 모듈 (Storage.js)
 * - 의약품(MED) / 화장품(COS) 2종 계약서 양식 개별 업로드 및 다중 마커·수기입력 맵핑 지원
 * - 임시저장/맵핑완료 계약서 양식 보관함(등록·불러오기·파일 내보내기/가져오기) 지원
 * - 민원인 최종 계약서 1회 발급(다운로드/인쇄) 상태 영구 기록 지원
 */

(function (window) {
  'use strict';

  const STORAGE_KEYS = {
    APPLICATIONS: 'dghe_contract_applications',
    ADMIN_CONFIG: 'dghe_admin_config',
    AUDIT_LOGS: 'dghe_audit_logs',
    SERIAL_SEQUENCE: 'dghe_serial_sequence',
    FORM_LIBRARY: 'dghe_saved_form_library'
  };

  // SHA-256 해시 함수 (Web Crypto API)
  async function sha256(message) {
    const msgBuffer = new TextEncoder().encode(message);
    const hashBuffer = await crypto.subtle.digest('SHA-256', msgBuffer);
    const hashArray = Array.from(new Uint8Array(hashBuffer));
    return hashArray.map(b => b.toString(16).padStart(2, '0')).join('');
  }

  // 기본 다중 맵핑 항목 생성기 (700x960 A4 캔버스 기준)
  function createDefaultMappingItems() {
    return [
      {
        id: 'm_directorSeal_1',
        fieldKey: 'directorSeal',
        name: '기관장 관인(직인)',
        type: 'seal',
        x: 242,
        y: 745,
        w: 72,
        h: 72,
        fontSize: 12,
        enabled: true
      },
      {
        id: 'm_applicantSeal_1',
        fieldKey: 'applicantSeal',
        name: '민원인(대표자) 도장',
        type: 'seal',
        x: 572,
        y: 745,
        w: 64,
        h: 64,
        fontSize: 12,
        enabled: true
      },
      {
        id: 'm_companyName_1',
        fieldKey: 'companyName',
        name: '상호명(업소명) #1 [서명란]',
        type: 'text',
        x: 452,
        y: 658,
        w: 195,
        h: 26,
        fontSize: 13,
        enabled: true
      },
      {
        id: 'm_companyName_2',
        fieldKey: 'companyName',
        name: '상호명(업소명) #2 [상단 전문]',
        type: 'text',
        x: 345,
        y: 150,
        w: 165,
        h: 24,
        fontSize: 13,
        enabled: true
      },
      {
        id: 'm_repName_1',
        fieldKey: 'repName',
        name: '대표자 성명 #1 [서명란]',
        type: 'text',
        x: 452,
        y: 774,
        w: 130,
        h: 26,
        fontSize: 13,
        enabled: true
      },
      {
        id: 'm_bizRegNumber_1',
        fieldKey: 'bizRegNumber',
        name: '사업자등록번호',
        type: 'text',
        x: 452,
        y: 686,
        w: 170,
        h: 26,
        fontSize: 13,
        enabled: true
      },
      {
        id: 'm_fullAddress_1',
        fieldKey: 'fullAddress',
        name: '사업장 소재지 주소',
        type: 'text',
        x: 452,
        y: 714,
        w: 205,
        h: 26,
        fontSize: 11.5,
        enabled: true
      },
      {
        id: 'm_phoneNumber_1',
        fieldKey: 'phoneNumber',
        name: '연락처(전화/핸드폰)',
        type: 'text',
        x: 452,
        y: 742,
        w: 185,
        h: 26,
        fontSize: 12,
        enabled: true
      },
      {
        id: 'm_contractPeriod_1',
        fieldKey: 'contractPeriod',
        name: '계약 유효기간(1년)',
        type: 'text',
        x: 185,
        y: 318,
        w: 255,
        h: 26,
        fontSize: 13,
        enabled: true
      },
      {
        id: 'm_contractDate_1',
        fieldKey: 'contractDate',
        name: '계약 체결일자',
        type: 'text',
        x: 280,
        y: 582,
        w: 160,
        h: 28,
        fontSize: 15,
        enabled: true
      }
    ];
  }

  function createDefaultTemplateConfig(contractType) {
    const isMed = contractType !== 'COS';
    return {
      contractType: isMed ? 'MED' : 'COS',
      label: isMed ? '의약품 위수탁계약서' : '화장품 위수탁계약서',
      baseTemplateImageData: null,
      baseTemplateRawPdf: null,
      baseTemplateType: 'default', // 'default' | 'pdf' | 'image'
      baseTemplatePageNum: 1,
      baseTemplateTotalPages: 1,
      baseTemplateName: isMed
        ? '표준 의약품 위수탁계약서 (연구원 기본 내장 양식)'
        : '표준 화장품 위수탁계약서 (연구원 기본 내장 양식)',
      mappingItems: createDefaultMappingItems(),
      ganinConfig: {
        enabled: true,
        y: 410,
        size: 62
      },
      mappingVerified: true,
      mappingVerifiedAt: null
    };
  }

  // 초기 관리자 기본 설정
  const DEFAULT_ADMIN = {
    username: 'admin',
    passwordHash: '8c6976e5b5410415bde908bd4dee15dfb167a9c873fc4bb8a81f6f2ab448a918', // 'admin'의 sha-256
    isFirstLogin: true,
    failCount: 0,
    lockedUntil: null,
    masterPasswordHint: '관리자 마스터 키',
    activeEditType: 'MED',
    templates: {
      MED: createDefaultTemplateConfig('MED'),
      COS: createDefaultTemplateConfig('COS')
    },
    institutionSealData: null
  };

  const Storage = {
    getDefaultMappingItems: function () {
      return createDefaultMappingItems();
    },

    getDefaultTemplateConfig: function (contractType) {
      return createDefaultTemplateConfig(contractType);
    },

    // -------------------------------------------------------------
    // 관리자 계정 & 양식/맵핑 설정 조회 및 저장 (용량 초과 자동 방어 포함)
    // -------------------------------------------------------------
    getAdminConfig: function () {
      const data = localStorage.getItem(STORAGE_KEYS.ADMIN_CONFIG);
      if (!data) {
        const initCfg = JSON.parse(JSON.stringify(DEFAULT_ADMIN));
        this.saveAdminConfig(initCfg);
        return initCfg;
      }
      try {
        const parsed = JSON.parse(data);
        const merged = {
          ...JSON.parse(JSON.stringify(DEFAULT_ADMIN)),
          ...parsed
        };

        if (!parsed.templates) {
          merged.templates = {
            MED: createDefaultTemplateConfig('MED'),
            COS: createDefaultTemplateConfig('COS')
          };
          if (parsed.baseTemplateImageData) {
            merged.templates.MED.baseTemplateImageData = parsed.baseTemplateImageData;
            merged.templates.MED.baseTemplateType = parsed.baseTemplateType || 'image';
            merged.templates.MED.baseTemplateName = parsed.baseTemplateName || '사용자 업로드 양식';
          }
        } else {
          ['MED', 'COS'].forEach(typeKey => {
            const defTpl = createDefaultTemplateConfig(typeKey);
            const curTpl = parsed.templates[typeKey] || {};
            merged.templates[typeKey] = {
              ...defTpl,
              ...curTpl,
              mappingItems: Array.isArray(curTpl.mappingItems) && curTpl.mappingItems.length > 0
                ? curTpl.mappingItems
                : createDefaultMappingItems(),
              ganinConfig: { ...defTpl.ganinConfig, ...(curTpl.ganinConfig || {}) }
            };
          });
        }

        return merged;
      } catch (e) {
        return JSON.parse(JSON.stringify(DEFAULT_ADMIN));
      }
    },

    saveAdminConfig: function (config) {
      try {
        localStorage.setItem(STORAGE_KEYS.ADMIN_CONFIG, JSON.stringify(config));
      } catch (quotaErr) {
        // LocalStorage 5MB 초과 시 원본 PDF 바이너리 제거 후 재시도
        try {
          const slim = JSON.parse(JSON.stringify(config));
          if (slim.templates) {
            if (slim.templates.MED) slim.templates.MED.baseTemplateRawPdf = null;
            if (slim.templates.COS) slim.templates.COS.baseTemplateRawPdf = null;
          }
          localStorage.setItem(STORAGE_KEYS.ADMIN_CONFIG, JSON.stringify(slim));
        } catch (err2) {
          console.error('설정 저장 용량 초과:', err2);
        }
      }
    },

    // -------------------------------------------------------------
    // ★ 맵핑 완료(임시저장) 계약서 양식 보관함 (양식 등록 및 재사용 불러오기)
    // -------------------------------------------------------------
    getSavedFormTemplates: function () {
      const raw = localStorage.getItem(STORAGE_KEYS.FORM_LIBRARY);
      if (!raw) return [];
      try {
        const list = JSON.parse(raw);
        return Array.isArray(list) ? list : [];
      } catch (e) {
        return [];
      }
    },

    saveFormTemplateToLibrary: function (entry) {
      const list = this.getSavedFormTemplates();
      const nowIso = new Date().toISOString();
      const tplClone = JSON.parse(JSON.stringify(entry.templateConfig || {}));
      // 용량 절약을 위해 원본 rawPdf는 제외하고 렌더링된 배경 이미지와 마커 정보만 보관
      tplClone.baseTemplateRawPdf = null;

      const newRecord = {
        id: entry.id || ('FORM-' + Date.now() + '-' + Math.floor(Math.random() * 1000)),
        title: (entry.title || '').trim() || `${tplClone.contractType === 'COS' ? '[화장품]' : '[의약품]'} 맵핑 양식`,
        contractType: tplClone.contractType === 'COS' ? 'COS' : 'MED',
        baseTemplateName: tplClone.baseTemplateName || '표준 양식',
        markerCount: Array.isArray(tplClone.mappingItems) ? tplClone.mappingItems.length : 0,
        savedAt: nowIso,
        templateConfig: tplClone,
        institutionSealData: entry.institutionSealData || null
      };

      // 동일 이름·유형 양식이 있으면 덮어쓰기 또는 맨 앞에 추가
      const existingIdx = list.findIndex(item => item.id === newRecord.id || (item.title === newRecord.title && item.contractType === newRecord.contractType));
      if (existingIdx >= 0) {
        newRecord.id = list[existingIdx].id;
        list[existingIdx] = newRecord;
      } else {
        list.unshift(newRecord);
      }

      // 최대 15개까지 보관하며 용량 초과 시 오래된 항목 정리
      while (list.length > 15) {
        list.pop();
      }

      try {
        localStorage.setItem(STORAGE_KEYS.FORM_LIBRARY, JSON.stringify(list));
      } catch (quotaErr) {
        // 용량 부족 시 가장 오래된 항목부터 줄여서 저장
        while (list.length > 1) {
          list.pop();
          try {
            localStorage.setItem(STORAGE_KEYS.FORM_LIBRARY, JSON.stringify(list));
            break;
          } catch (e) {}
        }
      }

      this.addAuditLog('FORM_TEMPLATE_REGISTERED', `재사용 계약서 양식 등록 저장: [${newRecord.title}] (${newRecord.markerCount}개 마커)`, 'admin');
      return newRecord;
    },

    getFormTemplateFromLibrary: function (id) {
      const list = this.getSavedFormTemplates();
      return list.find(item => item.id === id) || null;
    },

    deleteFormTemplateFromLibrary: function (id) {
      const list = this.getSavedFormTemplates();
      const target = list.find(item => item.id === id);
      const filtered = list.filter(item => item.id !== id);
      localStorage.setItem(STORAGE_KEYS.FORM_LIBRARY, JSON.stringify(filtered));
      if (target) {
        this.addAuditLog('FORM_TEMPLATE_DELETED', `저장된 계약서 양식 삭제: [${target.title}]`, 'admin');
      }
      return filtered;
    },

    // 로그인 검증
    verifyAdminLogin: async function (username, password) {
      const config = this.getAdminConfig();
      const now = Date.now();

      if (config.lockedUntil && config.lockedUntil > now) {
        const remainingMinutes = Math.ceil((config.lockedUntil - now) / 60000);
        return {
          success: false,
          locked: true,
          message: `비밀번호 5회 오류로 계정이 잠금되었습니다. ${remainingMinutes}분 후 다시 시도해주세요.`
        };
      }

      const inputHash = await sha256(password);
      if (username === config.username && inputHash === config.passwordHash) {
        config.failCount = 0;
        config.lockedUntil = null;
        this.saveAdminConfig(config);
        this.addAuditLog('LOGIN_SUCCESS', `관리자(${username}) 로그인 성공`, username);
        return {
          success: true,
          isFirstLogin: config.isFirstLogin
        };
      } else {
        config.failCount = (config.failCount || 0) + 1;
        if (config.failCount >= 5) {
          config.lockedUntil = now + (10 * 60 * 1000);
          this.saveAdminConfig(config);
          this.addAuditLog('ACCOUNT_LOCKED', `비밀번호 5회 오류로 계정 10분 잠금 처리됨`, username);
          return {
            success: false,
            locked: true,
            message: '비밀번호 5회 연속 오류로 계정이 10분간 잠금되었습니다.'
          };
        } else {
          this.saveAdminConfig(config);
          this.addAuditLog('LOGIN_FAILED', `로그인 실패 (${config.failCount}/5회)`, username);
          return {
            success: false,
            locked: false,
            message: `아이디 또는 비밀번호가 올바르지 않습니다. (연속 실패: ${config.failCount}/5회)`
          };
        }
      }
    },

    // 관리자 비밀번호 변경
    changeAdminPassword: async function (oldPassword, newPassword) {
      const config = this.getAdminConfig();
      const oldHash = await sha256(oldPassword);

      if (oldHash !== config.passwordHash) {
        return { success: false, message: '현재 비밀번호가 일치하지 않습니다.' };
      }

      const pwRegex = /^(?=.*[A-Za-z])(?=.*\d)(?=.*[@$!%*#?&^])[A-Za-z\d@$!%*#?&^]{8,}$/;
      if (!pwRegex.test(newPassword)) {
        return {
          success: false,
          message: '비밀번호는 영문자, 숫자, 특수문자(@$!%*#?&^)를 포함하여 8자 이상이어야 합니다.'
        };
      }

      config.passwordHash = await sha256(newPassword);
      config.isFirstLogin = false;
      this.saveAdminConfig(config);
      this.addAuditLog('PASSWORD_CHANGED', '관리자 비밀번호가 안전하게 변경되었습니다.', config.username);
      return { success: true, message: '비밀번호가 성공적으로 변경되었습니다.' };
    },

    // -------------------------------------------------------------
    // 계약 신청서 (Applications) 관리
    // -------------------------------------------------------------
    getApplications: function () {
      const data = localStorage.getItem(STORAGE_KEYS.APPLICATIONS);
      if (!data) {
        const sampleList = [
          {
            id: 'APP-2026-MED-001',
            contractType: 'MED',
            companyName: '(주)대구팜바이오',
            repName: '김대구',
            phoneOffice: '053-760-1234',
            phoneMobile: '010-1234-5678',
            bizRegNumber: '502-81-12345',
            baseAddress: '대구광역시 수성구 고모로 136',
            detailAddress: '대구바이오벤처센터 3층',
            buildingFloor: '302호',
            fullAddress: '대구광역시 수성구 고모로 136 대구바이오벤처센터 3층 302호',
            bizRegDocFile: { name: '사업자등록증_대구팜바이오.pdf', type: 'application/pdf', data: 'data:text/plain;base64,VGVzdERvYw==' },
            sealImage: '',
            status: 'APPROVED',
            serialNumber: 'DGHE-MED-2026-0001',
            submittedAt: '2026-10-15T09:30:00.000Z',
            reviewedAt: '2026-10-15T14:20:00.000Z',
            rejectReason: '',
            contractStartDate: '2026.10.15',
            contractEndDate: '2027.10.14',
            isDownloaded: false,
            downloadedAt: null
          },
          {
            id: 'APP-2026-COS-002',
            contractType: 'COS',
            companyName: '수성화장품연구소',
            repName: '이수성',
            phoneOffice: '053-755-8899',
            phoneMobile: '010-9876-5432',
            bizRegNumber: '504-82-67890',
            baseAddress: '대구광역시 수성구 들안로 200',
            detailAddress: '수성코스메틱빌딩',
            buildingFloor: '2층',
            fullAddress: '대구광역시 수성구 들안로 200 수성코스메틱빌딩 2층',
            bizRegDocFile: { name: '사업자등록증_수성화장품.pdf', type: 'application/pdf', data: 'data:text/plain;base64,VGVzdERvYw==' },
            sealImage: '',
            status: 'REJECTED',
            serialNumber: null,
            submittedAt: '2026-10-16T08:15:00.000Z',
            reviewedAt: '2026-10-16T09:10:00.000Z',
            rejectReason: '첨부하신 사업자등록증 상의 업태/종목에 화장품책임판매업 또는 제조업 표기가 확인되지 않아 반려합니다. 보완 서류를 첨부하여 재신청 바랍니다.',
            contractStartDate: '2026.10.16',
            contractEndDate: '2027.10.15',
            isDownloaded: false,
            downloadedAt: null
          },
          {
            id: 'APP-2026-MED-003',
            contractType: 'MED',
            companyName: '영남생명약품(주)',
            repName: '박영남',
            phoneOffice: '053-420-5566',
            phoneMobile: '010-3344-7788',
            bizRegNumber: '514-85-99881',
            baseAddress: '대구광역시 북구 연암로 40',
            detailAddress: '대구제약협동화단지 1동',
            buildingFloor: '101호',
            fullAddress: '대구광역시 북구 연암로 40 대구제약협동화단지 1동 101호',
            bizRegDocFile: { name: '사업자등록증_영남생명약품.png', type: 'image/png', data: 'data:image/svg+xml;utf8,<svg xmlns="http://www.w3.org/2000/svg" width="200" height="100"><rect width="200" height="100" fill="%23f1f5f9"/><text x="20" y="55" font-family="sans-serif" font-size="14" fill="%231e40af">사업자등록증 사본</text></svg>' },
            sealImage: '',
            status: 'PENDING',
            serialNumber: null,
            submittedAt: '2026-10-16T10:10:00.000Z',
            reviewedAt: null,
            rejectReason: '',
            contractStartDate: '2026.10.16',
            contractEndDate: '2027.10.15',
            isDownloaded: false,
            downloadedAt: null
          }
        ];
        localStorage.setItem(STORAGE_KEYS.APPLICATIONS, JSON.stringify(sampleList));
        return sampleList;
      }
      try {
        return JSON.parse(data);
      } catch (e) {
        return [];
      }
    },

    saveApplications: function (list) {
      localStorage.setItem(STORAGE_KEYS.APPLICATIONS, JSON.stringify(list));
    },

    getApplicationById: function (id) {
      const list = this.getApplications();
      return list.find(app => app.id === id) || null;
    },

    submitApplication: function (appData) {
      const list = this.getApplications();
      const now = new Date();

      const newApp = {
        id: appData.id || 'APP-' + now.getTime().toString(36).toUpperCase() + '-' + Math.floor(Math.random() * 1000),
        contractType: appData.contractType,
        repName: appData.repName,
        companyName: appData.companyName,
        phoneOffice: appData.phoneOffice,
        phoneMobile: appData.phoneMobile,
        bizRegNumber: appData.bizRegNumber,
        baseAddress: appData.baseAddress,
        detailAddress: appData.detailAddress,
        buildingFloor: appData.buildingFloor || '',
        fullAddress: `${appData.baseAddress} ${appData.detailAddress} ${appData.buildingFloor}`.trim(),
        bizRegDocFile: appData.bizRegDocFile || null,
        sealImage: appData.sealImage || null,
        extraDocFile: appData.extraDocFile || null,
        status: 'PENDING',
        rejectReason: '',
        serialNumber: null,
        submittedAt: appData.submittedAt || now.toISOString(),
        reviewedAt: null,
        contractStartDate: appData.contractStartDate || this.formatDate(now),
        contractEndDate: appData.contractEndDate || this.calculateEndDate(now),
        isDownloaded: false,
        downloadedAt: null
      };

      const existingIdx = list.findIndex(a => a.id === newApp.id);
      if (existingIdx >= 0) {
        list[existingIdx] = newApp;
      } else {
        list.unshift(newApp);
      }

      this.saveApplications(list);
      this.addAuditLog('APPLICATION_SUBMITTED', `계약 신청 접수: [${newApp.contractType === 'MED' ? '의약품' : '화장품'}] ${newApp.companyName} (${newApp.repName})`, newApp.repName);
      return newApp;
    },

    approveApplication: function (appId) {
      const list = this.getApplications();
      const app = list.find(a => a.id === appId);
      if (!app) return { success: false, message: '신청 내역을 찾을 수 없습니다.' };

      if (app.status === 'APPROVED') {
        return { success: false, message: '이미 승인된 건입니다.' };
      }

      const serial = this.generateSerialNumber(app.contractType);
      const now = new Date();

      app.status = 'APPROVED';
      app.serialNumber = serial;
      app.reviewedAt = now.toISOString();
      app.rejectReason = '';
      app.isDownloaded = false;
      app.downloadedAt = null;

      this.saveApplications(list);
      this.addAuditLog('APPLICATION_APPROVED', `계약서 승인 완료: ${app.companyName} / 일련번호 [${serial}]`, 'admin');
      return { success: true, application: app };
    },

    // ★ 민원인 최종 계약서(위탁자 보관용) 1회 발급(다운로드/인쇄) 완료 처리
    markApplicationDownloaded: function (appId) {
      const list = this.getApplications();
      const app = list.find(a => a.id === appId);
      if (!app) return null;

      app.isDownloaded = true;
      app.downloadedAt = new Date().toISOString();
      this.saveApplications(list);
      this.addAuditLog(
        'CONTRACT_ISSUED_ONCE',
        `민원인 최종 계약서(위탁자 보관용) 1회 발급 완료 (재다운로드 잠금): ${app.companyName} [${app.serialNumber || app.id}]`,
        app.repName || 'user'
      );
      return app;
    },

    // 관리자용: 프린터 오류 등 민원인 요청 시 1회 다운로드 제한 초기화 기능
    resetApplicationDownloadStatus: function (appId) {
      const list = this.getApplications();
      const app = list.find(a => a.id === appId);
      if (!app) return null;

      app.isDownloaded = false;
      app.downloadedAt = null;
      this.saveApplications(list);
      this.addAuditLog(
        'CONTRACT_DOWNLOAD_RESET',
        `관리자에 의한 민원인 계약서 1회 발급 제한 초기화(재발급 허용): ${app.companyName} [${app.serialNumber || app.id}]`,
        'admin'
      );
      return app;
    },

    rejectApplication: function (appId, reason) {
      const list = this.getApplications();
      const app = list.find(a => a.id === appId);
      if (!app) return { success: false, message: '신청 내역을 찾을 수 없습니다.' };

      app.status = 'REJECTED';
      app.rejectReason = reason || '제출 서류 또는 입력 정보가 미비하여 반려되었습니다.';
      app.reviewedAt = new Date().toISOString();

      this.saveApplications(list);
      this.addAuditLog('APPLICATION_REJECTED', `계약 신청 반려: ${app.companyName} (사유: ${app.rejectReason})`, 'admin');
      return { success: true, application: app };
    },

    generateSerialNumber: function (contractType) {
      const year = new Date().getFullYear();
      const typeCode = contractType === 'COS' ? 'COS' : 'MED';
      const key = `${year}_${typeCode}`;

      let seqMap = {};
      const raw = localStorage.getItem(STORAGE_KEYS.SERIAL_SEQUENCE);
      if (raw) {
        try { seqMap = JSON.parse(raw); } catch (e) { seqMap = {}; }
      }

      const nextNum = (seqMap[key] || 0) + 1;
      seqMap[key] = nextNum;
      localStorage.setItem(STORAGE_KEYS.SERIAL_SEQUENCE, JSON.stringify(seqMap));

      const numStr = String(nextNum).padStart(4, '0');
      return `DGHE-${typeCode}-${year}-${numStr}`;
    },

    findApplication: function (bizRegNumber, phoneMobile) {
      const cleanBiz = (bizRegNumber || '').replace(/[^0-9]/g, '');
      const cleanPhone = (phoneMobile || '').replace(/[^0-9]/g, '');
      const list = this.getApplications();

      return list.find(a => {
        const aBiz = (a.bizRegNumber || '').replace(/[^0-9]/g, '');
        const aPhone = (a.phoneMobile || '').replace(/[^0-9]/g, '');
        return aBiz === cleanBiz && aPhone === cleanPhone;
      }) || null;
    },

    // -------------------------------------------------------------
    // 감사 로그 (Audit Logs)
    // -------------------------------------------------------------
    getAuditLogs: function () {
      const data = localStorage.getItem(STORAGE_KEYS.AUDIT_LOGS);
      if (!data) return [];
      try {
        return JSON.parse(data);
      } catch (e) {
        return [];
      }
    },

    addAuditLog: function (action, details, actor) {
      const logs = this.getAuditLogs();
      logs.unshift({
        id: 'LOG-' + Date.now(),
        action: action,
        details: details,
        actor: actor || 'system',
        timestamp: new Date().toISOString()
      });
      if (logs.length > 500) logs.pop();
      localStorage.setItem(STORAGE_KEYS.AUDIT_LOGS, JSON.stringify(logs));
    },

    // -------------------------------------------------------------
    // 날짜 헬퍼
    // -------------------------------------------------------------
    formatDate: function (date) {
      const d = new Date(date);
      const y = d.getFullYear();
      const m = String(d.getMonth() + 1).padStart(2, '0');
      const day = String(d.getDate()).padStart(2, '0');
      return `${y}.${m}.${day}`;
    },

    calculateEndDate: function (startDate) {
      const d = new Date(startDate);
      d.setFullYear(d.getFullYear() + 1);
      d.setDate(d.getDate() - 1);
      return this.formatDate(d);
    }
  };

  window.DGHEStorage = Storage;
})(window);
